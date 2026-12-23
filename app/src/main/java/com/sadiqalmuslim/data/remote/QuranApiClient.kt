package com.sadiqalmuslim.data.remote

import com.sadiqalmuslim.data.local.LocalStore
import com.sadiqalmuslim.data.model.Ayah
import com.sadiqalmuslim.data.model.AyahTimingSegment
import com.sadiqalmuslim.data.model.Moshaf
import com.sadiqalmuslim.data.model.MushafPageData
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.model.ReciterCacheEntry
import com.sadiqalmuslim.data.model.SearchMatch
import com.sadiqalmuslim.data.model.SearchResponse
import com.sadiqalmuslim.data.model.SurahData
import com.sadiqalmuslim.data.model.TafsirResult
import com.sadiqalmuslim.data.model.resolveTafsirBook
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale

data class AyahSampleAudio(
    val url: String,
    val reciterName: String,
    val isFallback: Boolean,
)

class QuranApiClient(private val store: LocalStore) {
    companion object {
        const val ALQURAN_BASE = "https://api.alquran.cloud/v1"
        const val MP3QURAN_RECITERS_URL = "https://www.mp3quran.net/api/v3/reciters?language=ar"
        const val MP3QURAN_AYAT_TIMING_URL = "https://www.mp3quran.net/api/v3/ayat_timing"
        const val QURAN_COM_TAFSIR_BASE = "https://api.quran.com/api/v4/tafsirs"
        const val ALFURQAN_SVG_PAGE_BASE = "https://alfurqan.online/api/v1/quran-text/page"

        val ALLOWED_RECITER_IDS = listOf(112, 109, 92, 137, 81, 118, 123, 51, 30, 54)

        val RECITER_NAMES = mapOf(
            112 to "محمد صديق المنشاوي",
            109 to "محمد أيوب",
            92 to "ياسر الدوسري",
            137 to "أحمد بن حميد بن طالب",
            81 to "فارس عباد",
            118 to "محمود خليل الحصري",
            123 to "مشاري العفاسي",
            51 to "عبدالباسط عبدالصمد",
            30 to "سعد الغامدي",
            54 to "عبدالرحمن السديس",
        )

        private val AYAH_SAMPLE_BASES = mapOf(
            112 to ("https://cdn.islamic.network/quran/audio/128/ar.minshawi" to "محمد صديق المنشاوي"),
            109 to ("https://cdn.islamic.network/quran/audio/128/ar.muhammadayyoub" to "محمد أيوب"),
            118 to ("https://cdn.islamic.network/quran/audio/128/ar.husary" to "محمود خليل الحصري"),
            123 to ("https://cdn.islamic.network/quran/audio/128/ar.alafasy" to "مشاري العفاسي"),
        )

        private const val RECITER_CACHE_TTL_MS = 24L * 60L * 60L * 1000L

        fun getSurahAudioUrl(moshaf: Moshaf, surahNumber: Int): String {
            val server = if (moshaf.server.endsWith("/")) moshaf.server else "${moshaf.server}/"
            return "$server${String.format(Locale.US, "%03d", surahNumber)}.mp3"
        }

        fun getAvailableSurahs(moshaf: Moshaf?): Set<Int> {
            if (moshaf == null || moshaf.surahList.isBlank()) return emptySet()
            return moshaf.surahList.split(",")
                .mapNotNull { it.trim().toIntOrNull() }
                .filter { it in 1..114 }
                .toSet()
        }

        fun getAyahSampleAudio(reciterId: Int, globalAyahNumber: Int): AyahSampleAudio {
            val info = AYAH_SAMPLE_BASES[reciterId]
            return if (info != null) {
                AyahSampleAudio("${info.first}/$globalAyahNumber.mp3", info.second, isFallback = false)
            } else {
                val fallback = AYAH_SAMPLE_BASES.getValue(112)
                AyahSampleAudio("${fallback.first}/$globalAyahNumber.mp3", fallback.second, isFallback = true)
            }
        }

        fun scoreMoshafForReciter(moshaf: Moshaf, reciterId: Int): Int {
            val name = moshaf.name
            return (if (name.contains("مرتل")) 1000 else 0) +
                (if (name.contains("حفص عن عاصم")) 500 else 0) +
                (if (moshaf.surahTotal == 114) 200 else moshaf.surahTotal) +
                (if (moshaf.id == reciterId) 100 else 0)
        }

        fun getUnavailableReciterNames(reciters: List<Reciter>): List<String> {
            val present = reciters.map { it.id }.toSet()
            return ALLOWED_RECITER_IDS.filter { it !in present }.map { RECITER_NAMES[it] ?: "القارئ رقم $it" }
        }
    }

    private val memoryTimings = mutableMapOf<String, Pair<List<AyahTimingSegment>, Long>>()

    suspend fun fetchQuranMeta(): QuranMeta = withContext(Dispatchers.IO) {
        val cacheKey = "meta_v1"
        store.readCachedJson(cacheKey)?.let { raw ->
            runCatching { store.json.decodeFromString(QuranMeta.serializer(), raw) }
                .getOrNull()
                ?.takeIf { it.surahs.references.isNotEmpty() && it.pages.references.isNotEmpty() }
                ?.let { return@withContext it }
        }
        val body = httpGet("$ALQURAN_BASE/meta")
        val dataObj = store.json.parseToJsonElement(body).jsonObject["data"]
            ?: throw IllegalStateException("استجابة غير صالحة لبيانات الفهرس")
        val meta = store.json.decodeFromJsonElement(QuranMeta.serializer(), dataObj)
        if (meta.surahs.references.isEmpty()) throw IllegalStateException("استجابة غير صالحة لبيانات الفهرس")
        store.writeCachedJson(cacheKey, store.json.encodeToString(QuranMeta.serializer(), meta))
        meta
    }

    suspend fun fetchMushafPage(page: Int): MushafPageData = withContext(Dispatchers.IO) {
        val safePage = page.coerceIn(1, 604)
        val cacheKey = "page_uthmani_$safePage"
        store.readCachedJson(cacheKey)?.let { raw ->
            runCatching { store.json.decodeFromString(MushafPageData.serializer(), raw) }
                .getOrNull()
                ?.takeIf { it.number == safePage && it.ayahs.isNotEmpty() }
                ?.let { return@withContext it }
        }
        val body = httpGet("$ALQURAN_BASE/page/$safePage/quran-uthmani")
        val dataObj = store.json.parseToJsonElement(body).jsonObject["data"]
            ?: throw IllegalStateException("تعذر تحميل الصفحة $safePage")
        val pageData = store.json.decodeFromJsonElement(MushafPageData.serializer(), dataObj)
        store.writeCachedJson(cacheKey, store.json.encodeToString(MushafPageData.serializer(), pageData))
        pageData
    }

    suspend fun fetchSurahUthmani(surahNumber: Int): SurahData = withContext(Dispatchers.IO) {
        val safeSurah = surahNumber.coerceIn(1, 114)
        val cacheKey = "surah_uthmani_$safeSurah"
        store.readCachedJson(cacheKey)?.let { raw ->
            runCatching { store.json.decodeFromString(SurahData.serializer(), raw) }
                .getOrNull()
                ?.takeIf { it.number == safeSurah && it.ayahs.isNotEmpty() }
                ?.let { return@withContext it }
        }
        val body = httpGet("$ALQURAN_BASE/surah/$safeSurah/quran-uthmani")
        val dataObj = store.json.parseToJsonElement(body).jsonObject["data"]
            ?: throw IllegalStateException("تعذر تحميل السورة رقم $safeSurah")
        val data = store.json.decodeFromJsonElement(SurahData.serializer(), dataObj)
        store.writeCachedJson(cacheKey, store.json.encodeToString(SurahData.serializer(), data))
        data
    }

    suspend fun fetchTranslation(surahNumber: Int, editionId: String = "en.sahih"): SurahData =
        withContext(Dispatchers.IO) {
            val safeSurah = surahNumber.coerceIn(1, 114)
            val cacheKey = "translation_${editionId}_${safeSurah}_v1"
            store.readCachedJson(cacheKey)?.let { raw ->
                runCatching { store.json.decodeFromString(SurahData.serializer(), raw) }
                    .getOrNull()
                    ?.takeIf { it.number == safeSurah && it.ayahs.isNotEmpty() }
                    ?.let { return@withContext it }
            }
            val body = httpGet("$ALQURAN_BASE/surah/$safeSurah/$editionId")
            val dataObj = store.json.parseToJsonElement(body).jsonObject["data"]?.jsonObject
                ?: throw IllegalStateException("تعذر تحميل الترجمة للسورة $safeSurah")
            val editionType = dataObj["edition"]?.jsonObject?.get("type")?.jsonPrimitive?.content
            if (editionType != "translation") {
                throw IllegalStateException("تعذر تحميل الترجمة للسورة $safeSurah")
            }
            val editionName = dataObj["edition"]?.jsonObject?.get("name")?.jsonPrimitive?.content ?: "Saheeh International"
            val parsed = store.json.decodeFromJsonElement(SurahData.serializer(), dataObj).copy(editionName = editionName)
            store.writeCachedJson(cacheKey, store.json.encodeToString(SurahData.serializer(), parsed))
            parsed
        }

    suspend fun fetchAyahByNumber(globalAyahNumber: Int): Ayah = withContext(Dispatchers.IO) {
        val safeNum = globalAyahNumber.coerceIn(1, 6236)
        val cacheKey = "ayah_uthmani_$safeNum"
        store.readCachedJson(cacheKey)?.let { raw ->
            runCatching { store.json.decodeFromString(Ayah.serializer(), raw) }
                .getOrNull()
                ?.takeIf { it.number == safeNum && it.text.isNotEmpty() }
                ?.let { return@withContext it }
        }
        val body = httpGet("$ALQURAN_BASE/ayah/$safeNum/quran-uthmani")
        val dataObj = store.json.parseToJsonElement(body).jsonObject["data"]
            ?: throw IllegalStateException("تعذر جلب الآية من الخادم")
        val ayah = store.json.decodeFromJsonElement(Ayah.serializer(), dataObj)
        store.writeCachedJson(cacheKey, store.json.encodeToString(Ayah.serializer(), ayah))
        ayah
    }

    suspend fun fetchTafsirByAyah(bookId: Int, surahNumber: Int, ayahNumber: Int): TafsirResult =
        withContext(Dispatchers.IO) {
            val book = resolveTafsirBook(bookId)
            val safeSurah = surahNumber.coerceIn(1, 114)
            val safeAyah = ayahNumber.coerceAtLeast(1)
            val cacheKey = "tafsir_qurancom_${book.id}_${safeSurah}_${safeAyah}"
            store.readCachedJson(cacheKey)?.let { raw ->
                runCatching { store.json.decodeFromString(TafsirResult.serializer(), raw) }
                    .getOrNull()
                    ?.takeIf { it.text.isNotEmpty() && it.surah == safeSurah && it.ayah == safeAyah && it.bookId == book.id }
                    ?.let { return@withContext it.copy(resourceName = book.name) }
            }
            val body = httpGet("$QURAN_COM_TAFSIR_BASE/${book.id}/by_ayah/$safeSurah:$safeAyah")
            val tafsirObj = store.json.parseToJsonElement(body).jsonObject["tafsir"]?.jsonObject
                ?: throw IllegalStateException("لا يتوفر نص تفسير لهذه الآية في ${book.name}")
            val text = tafsirObj["text"]?.jsonPrimitive?.content.orEmpty()
            if (text.isBlank()) throw IllegalStateException("لا يتوفر نص تفسير لهذه الآية في ${book.name}")
            val verseKey = tafsirObj["verse_key"]?.jsonPrimitive?.content
            if (verseKey != null && verseKey != "$safeSurah:$safeAyah") {
                throw IllegalStateException("لا يتوفر نص تفسير لهذه الآية في ${book.name}")
            }
            val result = TafsirResult(
                text = text,
                resourceName = book.name,
                surah = safeSurah,
                ayah = safeAyah,
                bookId = book.id,
            )
            store.writeCachedJson(cacheKey, store.json.encodeToString(TafsirResult.serializer(), result))
            result
        }

    suspend fun searchQuran(query: String): SearchResponse = withContext(Dispatchers.IO) {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return@withContext SearchResponse()
        val encoded = URLEncoder.encode(trimmed, "UTF-8")
        val body = try {
            httpGet("$ALQURAN_BASE/search/$encoded/all/ar", allow404Empty = true)
        } catch (e: Exception) {
            throw IllegalStateException("تعذر إجراء البحث")
        }
        if (body.isBlank()) return@withContext SearchResponse()
        val matchesArr = store.json.parseToJsonElement(body).jsonObject["data"]?.jsonObject?.get("matches")?.jsonArray
            ?: return@withContext SearchResponse()
        val seen = mutableSetOf<String>()
        val results = mutableListOf<SearchMatch>()
        for (item in matchesArr) {
            val obj = item.jsonObject
            val editionType = obj["edition"]?.jsonObject?.get("type")?.jsonPrimitive?.content
            if (editionType != null && editionType != "quran") continue
            val match = runCatching { store.json.decodeFromJsonElement(SearchMatch.serializer(), obj) }.getOrNull() ?: continue
            val key = "${match.surah.number}:${match.numberInSurah}"
            if (seen.add(key)) {
                results.add(match.copy(text = match.text.trimStart('\uFEFF').trim()))
            }
        }
        SearchResponse(results.size, results)
    }

    suspend fun fetchAllowedReciters(): List<Reciter> = withContext(Dispatchers.IO) {
        val cacheKey = "reciters_allowed_v5_partial"
        store.readCachedJson(cacheKey)?.let { raw ->
            runCatching { store.json.decodeFromString(ReciterCacheEntry.serializer(), raw) }
                .getOrNull()
                ?.takeIf { it.data.isNotEmpty() && (System.currentTimeMillis() - it.savedAt) in 0..RECITER_CACHE_TTL_MS }
                ?.let { return@withContext it.data }
        }
        val body = httpGet(MP3QURAN_RECITERS_URL)
        val rawReciters = store.json.parseToJsonElement(body).jsonObject["reciters"]?.jsonArray
            ?: throw IllegalStateException("لم يتم العثور على بيانات القرّاء المعتمدين")
        val filtered = mutableListOf<Reciter>()
        for (id in ALLOWED_RECITER_IDS) {
            val matchObj = rawReciters.firstOrNull {
                it.jsonObject["id"]?.jsonPrimitive?.intOrNull == id
            }?.jsonObject ?: continue
            val name = matchObj["name"]?.jsonPrimitive?.content ?: continue
            val letter = matchObj["letter"]?.jsonPrimitive?.content
            val moshafArr = (matchObj["moshaf"] ?: matchObj["moshef"])?.jsonArray ?: JsonArray(emptyList())
            val moshafs = moshafArr.mapNotNull { el ->
                val m = el.jsonObject
                val mId = m["id"]?.jsonPrimitive?.intOrNull ?: return@mapNotNull null
                val mName = m["name"]?.jsonPrimitive?.content ?: return@mapNotNull null
                val server = m["server"]?.jsonPrimitive?.content ?: return@mapNotNull null
                if (server.isBlank()) return@mapNotNull null
                val normalizedServer = if (server.endsWith("/")) server else "$server/"
                val total = m["surah_total"]?.jsonPrimitive?.intOrNull ?: 0
                val type = m["moshaf_type"]?.jsonPrimitive?.intOrNull ?: 0
                val list = m["surah_list"]?.jsonPrimitive?.content ?: ""
                Moshaf(mId, mName, normalizedServer, total, type, list)
            }.sortedByDescending { scoreMoshafForReciter(it, id) }
            if (moshafs.isNotEmpty()) {
                filtered.add(Reciter(id, name, letter, moshafs))
            }
        }
        if (filtered.isEmpty()) {
            throw IllegalStateException("لم يتم العثور على بيانات القرّاء المعتمدين من الخادم")
        }
        val entry = ReciterCacheEntry(filtered, System.currentTimeMillis())
        store.writeCachedJson(cacheKey, store.json.encodeToString(ReciterCacheEntry.serializer(), entry))
        filtered
    }

    suspend fun fetchSurahAyahTimings(moshafId: Int, surahNumber: Int): List<AyahTimingSegment> =
        withContext(Dispatchers.IO) {
            val cacheKey = "ayat_timing_v1_${moshafId}_${surahNumber}"
            memoryTimings[cacheKey]?.let { (list, savedAt) ->
                if (System.currentTimeMillis() - savedAt in 0..RECITER_CACHE_TTL_MS) return@withContext list
            }
            store.readCachedJson(cacheKey)?.let { raw ->
                runCatching {
                    store.json.decodeFromString(
                        kotlinx.serialization.builtins.ListSerializer(AyahTimingSegment.serializer()),
                        raw,
                    )
                }.getOrNull()?.takeIf { it.isNotEmpty() }?.let {
                    memoryTimings[cacheKey] = it to System.currentTimeMillis()
                    return@withContext it
                }
            }
            runCatching {
                val body = httpGet("$MP3QURAN_AYAT_TIMING_URL?surah=$surahNumber&read=$moshafId", timeoutMs = 20_000)
                val arr = store.json.parseToJsonElement(body).jsonArray
                val list = arr.mapNotNull { el ->
                    val o = el.jsonObject
                    val ayah = o["ayah"]?.jsonPrimitive?.intOrNull ?: o["ayah"]?.jsonPrimitive?.doubleOrNull?.toInt() ?: return@mapNotNull null
                    val start = o["start_time"]?.jsonPrimitive?.longOrNull ?: o["start_time"]?.jsonPrimitive?.doubleOrNull?.toLong() ?: return@mapNotNull null
                    val end = o["end_time"]?.jsonPrimitive?.longOrNull ?: o["end_time"]?.jsonPrimitive?.doubleOrNull?.toLong() ?: start
                    val pageRaw = o["page"]?.jsonPrimitive?.content
                    val page = pageRaw?.let { Regex("(\\d{1,3})").find(it)?.groupValues?.get(1)?.toIntOrNull() }?.takeIf { it in 1..604 }
                    if (ayah < 0 || start < 0) null else AyahTimingSegment(ayah, start, maxOf(start, end), page)
                }.sortedWith(compareBy({ it.startTimeMs }, { it.ayah }))
                if (list.isNotEmpty()) {
                    memoryTimings[cacheKey] = list to System.currentTimeMillis()
                    store.writeCachedJson(
                        cacheKey,
                        store.json.encodeToString(
                            kotlinx.serialization.builtins.ListSerializer(AyahTimingSegment.serializer()),
                            list,
                        ),
                    )
                }
                list
            }.getOrDefault(emptyList())
        }

    suspend fun fetchAndCacheMushafSvg(page: Int): File = withContext(Dispatchers.IO) {
        val safePage = page.coerceIn(1, 604)
        val file = store.mushafSvgFile(safePage)
        if (file.exists() && file.length() > 500L) {
            val cachedText = file.readText(Charsets.UTF_8)
            if (!com.sadiqalmuslim.data.util.MushafSvgNormalizer.isNormalized(cachedText)) {
                val normalized = com.sadiqalmuslim.data.util.MushafSvgNormalizer.normalize(cachedText, safePage)
                if (normalized !== cachedText) {
                    val tmp = File(file.parentFile, "${file.name}.tmp")
                    tmp.writeText(normalized, Charsets.UTF_8)
                    if (!tmp.renameTo(file)) {
                        tmp.copyTo(file, overwrite = true)
                        tmp.delete()
                    }
                }
            }
            return@withContext file
        }
        val svgText = httpGet("$ALFURQAN_SVG_PAGE_BASE/$safePage", timeoutMs = 20_000)
        if (!svgText.contains("<svg", ignoreCase = true)) {
            throw IllegalStateException("تعذر تحميل صورة الصفحة ${safePage}")
        }
        val normalized = com.sadiqalmuslim.data.util.MushafSvgNormalizer.normalize(svgText, safePage)
        val tmp = File(file.parentFile, "${file.name}.tmp")
        tmp.writeText(normalized, Charsets.UTF_8)
        if (!tmp.renameTo(file)) {
            tmp.copyTo(file, overwrite = true)
            tmp.delete()
        }
        file
    }

    suspend fun downloadAudioFile(
        url: String,
        onProgress: (Float) -> Unit,
        isCancelled: () -> Boolean,
    ): File = withContext(Dispatchers.IO) {
        val target = store.audioCacheFile(url)
        if (target.exists() && target.length() > 1024L) {
            onProgress(1f)
            return@withContext target
        }
        val tmp = File(target.parentFile, "${target.name}.tmp")
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 30_000
            requestMethod = "GET"
            setRequestProperty("User-Agent", "SadiqAlMuslim/1.7 Android")
        }
        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("فشل تحميل الملف الصوتي ($code)")
            }
            val totalBytes = conn.contentLengthLong
            conn.inputStream.use { input ->
                FileOutputStream(tmp).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    var downloaded = 0L
                    while (true) {
                        if (isCancelled()) {
                            tmp.delete()
                            throw IllegalStateException("أُلغي التحميل")
                        }
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read)
                        downloaded += read
                        if (totalBytes > 0) {
                            onProgress((downloaded.toFloat() / totalBytes.toFloat()).coerceIn(0f, 1f))
                        }
                    }
                }
            }
            if (!tmp.renameTo(target)) {
                tmp.copyTo(target, overwrite = true)
                tmp.delete()
            }
            onProgress(1f)
            target
        } catch (e: Exception) {
            tmp.delete()
            throw e
        } finally {
            conn.disconnect()
        }
    }

    private fun httpGet(urlStr: String, timeoutMs: Int = 15_000, allow404Empty: Boolean = false): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            requestMethod = "GET"
            setRequestProperty("Accept", "application/json, image/svg+xml, */*")
            setRequestProperty("User-Agent", "SadiqAlMuslim/1.7 Android")
        }
        return try {
            val code = conn.responseCode
            if (allow404Empty && code == 404) return ""
            if (code !in 200..299) {
                throw IllegalStateException("فشل الاتصال بالخادم ($code)")
            }
            conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }
}
