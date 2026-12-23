package com.sadiqalmuslim.data.local

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import com.sadiqalmuslim.data.model.AyahRootMatch
import com.sadiqalmuslim.data.model.AyahStudyBundle
import com.sadiqalmuslim.data.model.MorphWord
import com.sadiqalmuslim.data.model.OfflineSearchResult
import com.sadiqalmuslim.data.model.PageAyahSummary
import com.sadiqalmuslim.data.model.QiraaGroup
import com.sadiqalmuslim.data.model.SearchScope
import com.sadiqalmuslim.data.model.TadabburNote
import com.sadiqalmuslim.data.model.WordMeaning
import com.sadiqalmuslim.data.util.ArabicUtils
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import java.io.File
import java.io.FileOutputStream
import java.util.zip.GZIPInputStream

/**
 * Offline-first repository backed by the pre-bundled, indexed SQLite asset (quran_study.db.gz).
 * Extracts once to app databases directory on first query, then serves all 6,236 ayahs in <10 ms.
 */
class QuranStudyRepository(private val context: Context) {
    companion object {
        private const val ASSET_NAME = "quran_study.dbgz"
        private const val DB_NAME = "quran_study_v1.db"
        private const val MIN_VALID_BYTES = 50L * 1024L * 1024L
        const val ATTRIBUTION_LABEL = "الموسوعة القرآنية (Quranpedia — 2026-12-22) ومدوّنة القرآن الكريم (Quranic Arabic Corpus)"
    }

    private val json = Json { ignoreUnknownKeys = true }
    private val openMutex = Mutex()
    private val indexMutex = Mutex()
    @Volatile
    private var database: SQLiteDatabase? = null

    private data class NormalizedAyahRow(
        val surah: Int,
        val ayah: Int,
        val page: Int,
        val juz: Int,
        val text: String,
        val normalized: String,
    )

    @Volatile
    private var ayahIndex: List<NormalizedAyahRow>? = null
    private val rootCache = mutableMapOf<String, List<AyahRootMatch>>()

    private suspend fun getDb(): SQLiteDatabase = withContext(Dispatchers.IO) {
        database?.takeIf { it.isOpen }?.let { return@withContext it }
        openMutex.withLock {
            database?.takeIf { it.isOpen }?.let { return@withLock it }
            val dbFile = context.getDatabasePath(DB_NAME)
            dbFile.parentFile?.mkdirs()
            if (!dbFile.exists() || dbFile.length() < MIN_VALID_BYTES) {
                val tmp = File(dbFile.parentFile, "$DB_NAME.tmp")
                if (tmp.exists()) tmp.delete()
                context.assets.open(ASSET_NAME).use { rawAsset ->
                    val buffered = java.io.BufferedInputStream(rawAsset, 64 * 1024)
                    buffered.mark(2)
                    val b0 = buffered.read()
                    val b1 = buffered.read()
                    buffered.reset()
                    val isGzip = (b0 == 0x1F && b1 == 0x8B)
                    val input = if (isGzip) GZIPInputStream(buffered, 64 * 1024) else buffered
                    input.use { src ->
                        FileOutputStream(tmp).use { out ->
                            val buf = ByteArray(64 * 1024)
                            while (true) {
                                val read = src.read(buf)
                                if (read == -1) break
                                out.write(buf, 0, read)
                            }
                            out.fd.sync()
                        }
                    }
                }
                if (dbFile.exists()) dbFile.delete()
                if (!tmp.renameTo(dbFile)) {
                    tmp.copyTo(dbFile, overwrite = true)
                    tmp.delete()
                }
            }
            val opened = SQLiteDatabase.openDatabase(
                dbFile.absolutePath,
                null,
                SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS,
            )
            database = opened
            opened
        }
    }

    suspend fun getAyahsForPage(page: Int): List<PageAyahSummary> = withContext(Dispatchers.IO) {
        val db = getDb()
        val safePage = page.coerceIn(1, 604)
        val result = mutableListOf<PageAyahSummary>()
        db.rawQuery(
            "SELECT surah, ayah, page, juz, hizb, text, global_ayah FROM ayahs WHERE page = ? ORDER BY global_ayah ASC",
            arrayOf(safePage.toString()),
        ).use { c ->
            while (c.moveToNext()) {
                result.add(
                    PageAyahSummary(
                        surah = c.getInt(0),
                        ayah = c.getInt(1),
                        page = c.getInt(2),
                        juz = c.getInt(3),
                        hizb = c.getInt(4),
                        text = c.getString(5).orEmpty(),
                        globalAyah = c.getInt(6),
                    )
                )
            }
        }
        result
    }

    suspend fun getAyahText(surah: Int, ayah: Int): PageAyahSummary? = withContext(Dispatchers.IO) {
        val db = getDb()
        db.rawQuery(
            "SELECT surah, ayah, page, juz, hizb, text, global_ayah FROM ayahs WHERE surah = ? AND ayah = ? LIMIT 1",
            arrayOf(surah.toString(), ayah.toString()),
        ).use { c ->
            if (!c.moveToFirst()) return@withContext null
            PageAyahSummary(
                surah = c.getInt(0),
                ayah = c.getInt(1),
                page = c.getInt(2),
                juz = c.getInt(3),
                hizb = c.getInt(4),
                text = c.getString(5).orEmpty(),
                globalAyah = c.getInt(6),
            )
        }
    }

    suspend fun getAdjacentAyah(surah: Int, ayah: Int, delta: Int): Pair<Int, Int>? = withContext(Dispatchers.IO) {
        val db = getDb()
        val currentGlobal = db.rawQuery(
            "SELECT global_ayah FROM ayahs WHERE surah = ? AND ayah = ? LIMIT 1",
            arrayOf(surah.toString(), ayah.toString()),
        ).use { if (it.moveToFirst()) it.getInt(0) else null } ?: return@withContext null

        val targetGlobal = (currentGlobal + delta).coerceIn(1, 6236)
        if (targetGlobal == currentGlobal) return@withContext null
        db.rawQuery(
            "SELECT surah, ayah FROM ayahs WHERE global_ayah = ? LIMIT 1",
            arrayOf(targetGlobal.toString()),
        ).use {
            if (it.moveToFirst()) it.getInt(0) to it.getInt(1) else null
        }
    }

    suspend fun getAyahBundle(surah: Int, ayah: Int): AyahStudyBundle? = withContext(Dispatchers.IO) {
        val db = getDb()
        val base = getAyahText(surah, ayah) ?: return@withContext null
        val key = arrayOf(surah.toString(), ayah.toString())

        var muyassar: String? = null
        var jalalayn: String? = null
        var mukhtasar: String? = null
        var translationEn: String? = null
        db.rawQuery(
            "SELECT muyassar, jalalayn, mukhtasar, translation_en FROM study_tafsir WHERE surah = ? AND ayah = ? LIMIT 1",
            key,
        ).use { c ->
            if (c.moveToFirst()) {
                muyassar = c.getStringOrNull(0)
                jalalayn = c.getStringOrNull(1)
                mukhtasar = c.getStringOrNull(2)
                translationEn = c.getStringOrNull(3)
            }
        }

        var irab: String? = null
        var morphJson: String? = null
        var meaningsJson: String? = null
        db.rawQuery(
            "SELECT irab, morphology, meanings FROM study_language WHERE surah = ? AND ayah = ? LIMIT 1",
            key,
        ).use { c ->
            if (c.moveToFirst()) {
                irab = c.getStringOrNull(0)
                morphJson = c.getStringOrNull(1)
                meaningsJson = c.getStringOrNull(2)
            }
        }

        var asbab: String? = null
        var qiraatJson: String? = null
        var topicsJson: String? = null
        var notesJson: String? = null
        db.rawQuery(
            "SELECT asbab, qiraat, topics, notes FROM study_context WHERE surah = ? AND ayah = ? LIMIT 1",
            key,
        ).use { c ->
            if (c.moveToFirst()) {
                asbab = c.getStringOrNull(0)
                qiraatJson = c.getStringOrNull(1)
                topicsJson = c.getStringOrNull(2)
                notesJson = c.getStringOrNull(3)
            }
        }

        val morphology = morphJson?.let { raw ->
            runCatching { json.decodeFromString(ListSerializer(MorphWord.serializer()), raw) }.getOrDefault(emptyList())
        }.orEmpty()

        val meanings = meaningsJson?.let { raw ->
            runCatching { json.decodeFromString(ListSerializer(WordMeaning.serializer()), raw) }.getOrDefault(emptyList())
        }.orEmpty()

        val qiraat = qiraatJson?.let { raw ->
            runCatching { json.decodeFromString(ListSerializer(QiraaGroup.serializer()), raw) }.getOrDefault(emptyList())
        }.orEmpty()

        val topics = topicsJson?.let { raw ->
            runCatching { json.decodeFromString(ListSerializer(String.serializer()), raw) }.getOrDefault(emptyList())
        }.orEmpty()

        val notes = notesJson?.let { raw ->
            runCatching { json.decodeFromString(ListSerializer(TadabburNote.serializer()), raw) }.getOrDefault(emptyList())
        }.orEmpty()

        AyahStudyBundle(
            surah = base.surah,
            ayah = base.ayah,
            page = base.page,
            juz = base.juz,
            hizb = base.hizb,
            text = base.text,
            globalAyah = base.globalAyah,
            muyassar = muyassar,
            jalalayn = jalalayn,
            mukhtasar = mukhtasar,
            translationEn = translationEn,
            irab = irab,
            morphology = morphology,
            meanings = meanings,
            asbab = asbab,
            qiraat = qiraat,
            topics = topics,
            notes = notes,
        )
    }

    private suspend fun getAyahIndex(): List<NormalizedAyahRow> = withContext(Dispatchers.IO) {
        ayahIndex?.let { return@withContext it }
        val db = getDb()
        indexMutex.withLock {
            ayahIndex?.let { return@withLock it }
            val list = ArrayList<NormalizedAyahRow>(6236)
            db.rawQuery(
                "SELECT surah, ayah, page, juz, text FROM ayahs ORDER BY global_ayah ASC",
                null,
            ).use { c ->
                while (c.moveToNext()) {
                    val text = c.getString(4).orEmpty()
                    list.add(
                        NormalizedAyahRow(
                            surah = c.getInt(0),
                            ayah = c.getInt(1),
                            page = c.getInt(2),
                            juz = c.getInt(3),
                            text = text,
                            normalized = ArabicUtils.normalizeArabicSearch(text),
                        )
                    )
                }
            }
            ayahIndex = list
            list
        }
    }

    suspend fun searchOffline(
        rawQuery: String,
        scope: SearchScope,
        limit: Int = 120,
    ): List<OfflineSearchResult> = withContext(Dispatchers.IO) {
        val normQuery = ArabicUtils.normalizeArabicSearch(rawQuery)
        if (normQuery.length < 2) return@withContext emptyList()
        val tokens = normQuery.split(" ").filter { it.isNotBlank() }
        if (tokens.isEmpty()) return@withContext emptyList()

        val db = getDb()
        when (scope) {
            SearchScope.AYAHS -> {
                val rows = getAyahIndex()
                val matches = ArrayList<OfflineSearchResult>(minOf(limit, 64))
                for (row in rows) {
                    if (tokens.all { row.normalized.contains(it) }) {
                        matches.add(
                            OfflineSearchResult(
                                surah = row.surah,
                                ayah = row.ayah,
                                page = row.page,
                                juz = row.juz,
                                text = row.text,
                                scope = SearchScope.AYAHS,
                            )
                        )
                        if (matches.size >= limit) break
                    }
                }
                matches
            }

            SearchScope.TAFSIR -> {
                val matches = ArrayList<OfflineSearchResult>(minOf(limit, 64))
                db.rawQuery(
                    """
                    SELECT a.surah, a.ayah, a.page, a.juz, a.text, t.muyassar, t.jalalayn
                    FROM study_tafsir t
                    JOIN ayahs a ON a.surah = t.surah AND a.ayah = t.ayah
                    ORDER BY a.global_ayah ASC
                    """.trimIndent(),
                    null,
                ).use { c ->
                    while (c.moveToNext()) {
                        val muyassar = c.getStringOrNull(5)
                        val jalalayn = c.getStringOrNull(6)
                        val hitBook: Pair<String, String>? = when {
                            muyassar != null && tokens.all { ArabicUtils.normalizeArabicSearch(muyassar).contains(it) } ->
                                "التفسير الميسر" to muyassar
                            jalalayn != null && tokens.all { ArabicUtils.normalizeArabicSearch(jalalayn).contains(it) } ->
                                "تفسير الجلالين" to jalalayn
                            else -> null
                        }
                        if (hitBook != null) {
                            matches.add(
                                OfflineSearchResult(
                                    surah = c.getInt(0),
                                    ayah = c.getInt(1),
                                    page = c.getInt(2),
                                    juz = c.getInt(3),
                                    text = c.getString(4).orEmpty(),
                                    snippet = buildSnippet(hitBook.second, tokens.first()),
                                    matchedLabel = hitBook.first,
                                    scope = SearchScope.TAFSIR,
                                )
                            )
                            if (matches.size >= limit) break
                        }
                    }
                }
                matches
            }

            SearchScope.MEANINGS -> {
                val matches = ArrayList<OfflineSearchResult>(minOf(limit, 64))
                db.rawQuery(
                    """
                    SELECT a.surah, a.ayah, a.page, a.juz, a.text, l.meanings
                    FROM study_language l
                    JOIN ayahs a ON a.surah = l.surah AND a.ayah = l.ayah
                    WHERE l.meanings IS NOT NULL AND l.meanings != ''
                    ORDER BY a.global_ayah ASC
                    """.trimIndent(),
                    null,
                ).use { c ->
                    while (c.moveToNext()) {
                        val rawJson = c.getStringOrNull(5) ?: continue
                        val list = runCatching {
                            json.decodeFromString(ListSerializer(WordMeaning.serializer()), rawJson)
                        }.getOrNull() ?: continue
                        val hit = list.firstOrNull { entry ->
                            val combined = ArabicUtils.normalizeArabicSearch("${entry.w} ${entry.m}")
                            tokens.all { combined.contains(it) }
                        }
                        if (hit != null) {
                            matches.add(
                                OfflineSearchResult(
                                    surah = c.getInt(0),
                                    ayah = c.getInt(1),
                                    page = c.getInt(2),
                                    juz = c.getInt(3),
                                    text = c.getString(4).orEmpty(),
                                    snippet = hit.m,
                                    matchedLabel = hit.w,
                                    scope = SearchScope.MEANINGS,
                                )
                            )
                            if (matches.size >= limit) break
                        }
                    }
                }
                matches
            }

            SearchScope.TOPICS -> {
                val matches = ArrayList<OfflineSearchResult>(minOf(limit, 64))
                db.rawQuery(
                    """
                    SELECT a.surah, a.ayah, a.page, a.juz, a.text, ctx.topics
                    FROM study_context ctx
                    JOIN ayahs a ON a.surah = ctx.surah AND a.ayah = ctx.ayah
                    WHERE ctx.topics IS NOT NULL AND ctx.topics != ''
                    ORDER BY a.global_ayah ASC
                    """.trimIndent(),
                    null,
                ).use { c ->
                    while (c.moveToNext()) {
                        val rawJson = c.getStringOrNull(5) ?: continue
                        val list = runCatching {
                            json.decodeFromString(ListSerializer(String.serializer()), rawJson)
                        }.getOrNull() ?: continue
                        val hit = list.firstOrNull { topic ->
                            val norm = ArabicUtils.normalizeArabicSearch(topic)
                            tokens.all { norm.contains(it) }
                        }
                        if (hit != null) {
                            matches.add(
                                OfflineSearchResult(
                                    surah = c.getInt(0),
                                    ayah = c.getInt(1),
                                    page = c.getInt(2),
                                    juz = c.getInt(3),
                                    text = c.getString(4).orEmpty(),
                                    snippet = hit,
                                    matchedLabel = "موضوع",
                                    scope = SearchScope.TOPICS,
                                )
                            )
                            if (matches.size >= limit) break
                        }
                    }
                }
                matches
            }
        }
    }

    suspend fun getAyahsByRoot(rawRoot: String, limit: Int = 200): List<AyahRootMatch> = withContext(Dispatchers.IO) {
        val cleanRoot = rawRoot.trim()
        if (cleanRoot.isEmpty()) return@withContext emptyList()
        synchronized(rootCache) {
            rootCache[cleanRoot]?.let { return@withContext it }
        }
        val db = getDb()
        val pattern = "%\"r\":\"$cleanRoot\"%"
        val matches = ArrayList<AyahRootMatch>(32)
        db.rawQuery(
            """
            SELECT a.surah, a.ayah, a.page, a.text, l.morphology
            FROM study_language l
            JOIN ayahs a ON a.surah = l.surah AND a.ayah = l.ayah
            WHERE l.morphology LIKE ?
            ORDER BY a.global_ayah ASC
            """.trimIndent(),
            arrayOf(pattern),
        ).use { c ->
            while (c.moveToNext()) {
                val morphRaw = c.getStringOrNull(4) ?: continue
                val words = runCatching {
                    json.decodeFromString(ListSerializer(MorphWord.serializer()), morphRaw)
                }.getOrNull() ?: continue
                val matchedWords = words.filter { word ->
                    word.s.any { seg -> seg.r == cleanRoot }
                }.map { it.w }.distinct()
                if (matchedWords.isNotEmpty()) {
                    matches.add(
                        AyahRootMatch(
                            surah = c.getInt(0),
                            ayah = c.getInt(1),
                            page = c.getInt(2),
                            text = c.getString(3).orEmpty(),
                            matchedWords = matchedWords,
                        )
                    )
                    if (matches.size >= limit) break
                }
            }
        }
        synchronized(rootCache) {
            if (rootCache.size > 40) rootCache.clear()
            rootCache[cleanRoot] = matches
        }
        matches
    }

    private fun buildSnippet(text: String, normToken: String, window: Int = 110): String {
        val clean = text.replace(Regex("\\s+"), " ").trim()
        if (clean.length <= window + 20) return clean
        val rawWords = clean.split(" ")
        val matchIdx = rawWords.indexOfFirst { ArabicUtils.normalizeArabicSearch(it).contains(normToken) }
        if (matchIdx < 0) return clean.take(window) + "…"
        val start = (matchIdx - 6).coerceAtLeast(0)
        val end = (matchIdx + 12).coerceAtMost(rawWords.size)
        val prefix = if (start > 0) "…" else ""
        val suffix = if (end < rawWords.size) "…" else ""
        return prefix + rawWords.subList(start, end).joinToString(" ") + suffix
    }

    private fun android.database.Cursor.getStringOrNull(index: Int): String? =
        if (isNull(index)) null else getString(index)?.takeIf { it.isNotBlank() }
}
