package com.sadiqalmuslim.data.local

import android.content.Context
import android.content.SharedPreferences
import com.sadiqalmuslim.data.model.AppSettings
import com.sadiqalmuslim.data.model.AyahNote
import com.sadiqalmuslim.data.model.BookmarkItem
import com.sadiqalmuslim.data.model.KhatmaState
import com.sadiqalmuslim.data.model.LastReadPosition
import com.sadiqalmuslim.data.model.StoredAyahOfDay
import com.sadiqalmuslim.data.model.SurahPlaylist
import com.sadiqalmuslim.data.util.AdhkarProgress
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.PrayerSettings
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.File
import java.security.MessageDigest

data class CacheStats(
    val textEntries: Int = 0,
    val mushafPageEntries: Int = 0,
    val audioEntries: Int = 0,
    val totalBytes: Long = 0L,
)

class LocalStore(private val context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("sadiq_prefs", Context.MODE_PRIVATE)

    val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        isLenient = true
    }

    private val jsonCacheDir: File by lazy { File(context.filesDir, "cache_json").apply { mkdirs() } }
    val mushafSvgDir: File by lazy { File(context.filesDir, "mushaf_svg").apply { mkdirs() } }
    val audioCacheDir: File by lazy { File(context.filesDir, "audio_cache").apply { mkdirs() } }

    companion object {
        private const val KEY_SETTINGS = "sadiq_settings_v1"
        private const val KEY_BOOKMARKS = "sadiq_bookmarks_v1"
        private const val KEY_LAST_READ = "sadiq_last_read_v1"
        private const val KEY_KHATMA = "sadiq_khatma_v1"
        private const val KEY_PRAYER = "sadiq_prayer_settings_v1"
        private const val KEY_ADHKAR = "sadiq_adhkar_progress_v1"
        private const val KEY_ZOOM = "sadiq_mushaf_zoom_v1"
        private const val KEY_FAVOURITES = "sadiq_favourite_surahs_v1"
        private const val KEY_PLAYLISTS = "sadiq_surah_playlists_v1"
        private const val KEY_ONBOARDING_DONE = "sadiq_onboarding_done_v1"
        private const val KEY_AYAH_OF_DAY = "sadiq_ayah_of_day_v1"
        private const val KEY_SPEED = "sadiq_playback_speed_v1"
        private const val KEY_RESUME_MAP = "sadiq_resume_by_surah_v1"
        private const val KEY_AYAH_NOTES = "sadiq_ayah_notes_v1"
        private const val KEY_TASBIH_COUNTS = "sadiq_tasbih_counts_v1"
        const val BACKUP_FORMAT_VERSION = 1
    }

    fun loadSettings(): AppSettings = decodeOrDefault(KEY_SETTINGS, AppSettings())
    fun saveSettings(settings: AppSettings) = encode(KEY_SETTINGS, settings)

    fun loadBookmarks(): List<BookmarkItem> = decodeOrDefault(KEY_BOOKMARKS, emptyList())
    fun saveBookmarks(bookmarks: List<BookmarkItem>) = encode(KEY_BOOKMARKS, bookmarks)

    fun loadAyahNotes(): List<AyahNote> = decodeOrDefault(KEY_AYAH_NOTES, emptyList())
    fun saveAyahNotes(notes: List<AyahNote>) = encode(KEY_AYAH_NOTES, notes)

    fun loadTasbihCounts(): Map<String, Int> = decodeOrDefault(KEY_TASBIH_COUNTS, emptyMap())
    fun saveTasbihCounts(counts: Map<String, Int>) = encode(KEY_TASBIH_COUNTS, counts)

    fun loadLastRead(): LastReadPosition? = decodeOrNull(KEY_LAST_READ)
    fun saveLastRead(pos: LastReadPosition?) {
        if (pos == null) prefs.edit().remove(KEY_LAST_READ).apply() else encode(KEY_LAST_READ, pos)
    }

    fun loadKhatma(): KhatmaState =
        decodeOrDefault(KEY_KHATMA, KhatmaState(todayDate = ArabicUtils.getTodayDateString()))
    fun saveKhatma(state: KhatmaState) = encode(KEY_KHATMA, state)

    fun loadPrayerSettings(): PrayerSettings = decodeOrDefault(KEY_PRAYER, PrayerSettings())
    fun savePrayerSettings(settings: PrayerSettings) = encode(KEY_PRAYER, settings)

    fun loadAdhkarProgress(): AdhkarProgress =
        decodeOrDefault(KEY_ADHKAR, AdhkarProgress(date = ArabicUtils.getTodayDateString()))
    fun saveAdhkarProgress(progress: AdhkarProgress) = encode(KEY_ADHKAR, progress)

    fun loadPageZoom(): Int = prefs.getInt(KEY_ZOOM, 100).coerceIn(60, 130)
    fun savePageZoom(zoom: Int) = prefs.edit().putInt(KEY_ZOOM, zoom.coerceIn(60, 130)).apply()

    fun loadFavouriteSurahs(): List<Int> = decodeOrDefault(KEY_FAVOURITES, emptyList())
    fun saveFavouriteSurahs(favs: List<Int>) = encode(KEY_FAVOURITES, favs.distinct().filter { it in 1..114 }.sorted())

    fun loadPlaylists(): List<SurahPlaylist> = decodeOrDefault(KEY_PLAYLISTS, emptyList())
    fun savePlaylists(playlists: List<SurahPlaylist>) = encode(KEY_PLAYLISTS, playlists)

    fun isOnboardingDone(): Boolean = prefs.getBoolean(KEY_ONBOARDING_DONE, false)
    fun setOnboardingDone(done: Boolean = true) = prefs.edit().putBoolean(KEY_ONBOARDING_DONE, done).apply()

    fun loadLastAyahOfDay(): StoredAyahOfDay? = decodeOrNull(KEY_AYAH_OF_DAY)
    fun saveLastAyahOfDay(stored: StoredAyahOfDay) = encode(KEY_AYAH_OF_DAY, stored)

    fun loadPlaybackSpeed(): Float = prefs.getFloat(KEY_SPEED, 1.0f).coerceIn(0.5f, 2.0f)
    fun savePlaybackSpeed(speed: Float) = prefs.edit().putFloat(KEY_SPEED, speed.coerceIn(0.5f, 2.0f)).apply()

    fun loadResumePageForSurah(surahNumber: Int): Int? {
        val map: Map<String, Int> = decodeOrDefault(KEY_RESUME_MAP, emptyMap())
        return map[surahNumber.toString()]?.takeIf { it in 1..604 }
    }

    fun saveResumePageForSurah(surahNumber: Int, page: Int?) {
        val map: MutableMap<String, Int> = decodeOrDefault<Map<String, Int>>(KEY_RESUME_MAP, emptyMap()).toMutableMap()
        if (page == null || page !in 1..604) {
            map.remove(surahNumber.toString())
        } else {
            map[surahNumber.toString()] = page
        }
        encode(KEY_RESUME_MAP, map)
    }

    // --- File-backed JSON cache ---
    fun readCachedJson(key: String): String? {
        val f = File(jsonCacheDir, "${safeHash(key)}.json")
        return if (f.exists()) runCatching { f.readText() }.getOrNull() else null
    }

    fun writeCachedJson(key: String, content: String) {
        val f = File(jsonCacheDir, "${safeHash(key)}.json")
        runCatching { f.writeText(content) }
    }

    // --- SVG Mushaf page cache ---
    fun mushafSvgFile(page: Int): File = File(mushafSvgDir, "page_${page.coerceIn(1, 604)}.svg")

    // --- Audio cache ---
    fun audioCacheFile(url: String): File = File(audioCacheDir, "${safeHash(url)}.mp3")
    fun isAudioCached(url: String): Boolean {
        val f = audioCacheFile(url)
        return f.exists() && f.length() > 1024L
    }

    fun deleteCachedAudio(url: String): Boolean {
        val f = audioCacheFile(url)
        return if (f.exists()) f.delete() else true
    }

    fun getCacheStats(): CacheStats {
        val textFiles = jsonCacheDir.listFiles().orEmpty()
        val svgFiles = mushafSvgDir.listFiles().orEmpty()
        val audioFiles = audioCacheDir.listFiles().orEmpty()
        val total = textFiles.sumOf { it.length() } + svgFiles.sumOf { it.length() } + audioFiles.sumOf { it.length() }
        return CacheStats(
            textEntries = textFiles.size,
            mushafPageEntries = svgFiles.size,
            audioEntries = audioFiles.size,
            totalBytes = total,
        )
    }

    fun clearAllCaches(): Pair<Int, Int> {
        var cleared = 0
        var failed = 0
        listOf(jsonCacheDir, mushafSvgDir, audioCacheDir).forEach { dir ->
            dir.listFiles().orEmpty().forEach { f ->
                if (f.delete()) cleared++ else failed++
            }
        }
        return cleared to failed
    }

    // --- Backup JSON export / import ---
    fun buildBackupJson(): String {
        val data = buildJsonObject {
            put(KEY_SETTINGS, json.encodeToJsonElement(AppSettings.serializer(), loadSettings()))
            put(KEY_BOOKMARKS, json.encodeToJsonElement(kotlinx.serialization.builtins.ListSerializer(BookmarkItem.serializer()), loadBookmarks()))
            loadLastRead()?.let { put(KEY_LAST_READ, json.encodeToJsonElement(LastReadPosition.serializer(), it)) }
            put(KEY_KHATMA, json.encodeToJsonElement(KhatmaState.serializer(), loadKhatma()))
            put(KEY_PRAYER, json.encodeToJsonElement(PrayerSettings.serializer(), loadPrayerSettings()))
            put(KEY_ADHKAR, json.encodeToJsonElement(AdhkarProgress.serializer(), loadAdhkarProgress()))
            put(KEY_ZOOM, loadPageZoom())
            put(KEY_FAVOURITES, json.encodeToJsonElement(kotlinx.serialization.builtins.ListSerializer(kotlinx.serialization.serializer<Int>()), loadFavouriteSurahs()))
            put(KEY_PLAYLISTS, json.encodeToJsonElement(kotlinx.serialization.builtins.ListSerializer(SurahPlaylist.serializer()), loadPlaylists()))
            put(KEY_AYAH_NOTES, json.encodeToJsonElement(kotlinx.serialization.builtins.ListSerializer(AyahNote.serializer()), loadAyahNotes()))
        }
        val root = buildJsonObject {
            put("formatVersion", BACKUP_FORMAT_VERSION)
            put("app", "sadiq-al-muslim")
            put("exportedAt", ArabicUtils.getTodayDateString())
            put("data", data)
        }
        return json.encodeToString(JsonObject.serializer(), root)
    }

    fun parseBackupJson(raw: String): JsonObject {
        val root = json.parseToJsonElement(raw).jsonObject
        val app = root["app"]?.jsonPrimitive?.content
        if (app != "sadiq-al-muslim") {
            throw IllegalArgumentException("هذا الملف ليس نسخة احتياطية من تطبيق صديق المسلم.")
        }
        val version = root["formatVersion"]?.jsonPrimitive?.int ?: 0
        if (version != BACKUP_FORMAT_VERSION) {
            throw IllegalArgumentException("إصدار النسخة الاحتياطية غير مدعوم.")
        }
        return root["data"]?.jsonObject
            ?: throw IllegalArgumentException("ملف النسخة الاحتياطية لا يحتوي على بيانات صالحة.")
    }

    fun applyBackupData(data: JsonObject) {
        data[KEY_SETTINGS]?.let { runCatching { saveSettings(json.decodeFromJsonElement(AppSettings.serializer(), it)) } }
        data[KEY_BOOKMARKS]?.let { runCatching { saveBookmarks(json.decodeFromJsonElement(kotlinx.serialization.builtins.ListSerializer(BookmarkItem.serializer()), it)) } }
        data[KEY_LAST_READ]?.let { runCatching { saveLastRead(json.decodeFromJsonElement(LastReadPosition.serializer(), it)) } }
        data[KEY_KHATMA]?.let { runCatching { saveKhatma(json.decodeFromJsonElement(KhatmaState.serializer(), it)) } }
        data[KEY_PRAYER]?.let { runCatching { savePrayerSettings(json.decodeFromJsonElement(PrayerSettings.serializer(), it)) } }
        data[KEY_ADHKAR]?.let { runCatching { saveAdhkarProgress(json.decodeFromJsonElement(AdhkarProgress.serializer(), it)) } }
        data[KEY_ZOOM]?.let { runCatching { savePageZoom(it.jsonPrimitive.int.coerceIn(60, 130)) } }
        data[KEY_FAVOURITES]?.let { runCatching { saveFavouriteSurahs(json.decodeFromJsonElement(kotlinx.serialization.builtins.ListSerializer(kotlinx.serialization.serializer<Int>()), it)) } }
        data[KEY_PLAYLISTS]?.let { runCatching { savePlaylists(json.decodeFromJsonElement(kotlinx.serialization.builtins.ListSerializer(SurahPlaylist.serializer()), it)) } }
        data[KEY_AYAH_NOTES]?.let { runCatching { saveAyahNotes(json.decodeFromJsonElement(kotlinx.serialization.builtins.ListSerializer(AyahNote.serializer()), it)) } }
    }

    private inline fun <reified T> encode(key: String, value: T) {
        prefs.edit().putString(key, json.encodeToString(value)).apply()
    }

    private inline fun <reified T> decodeOrDefault(key: String, default: T): T {
        val raw = prefs.getString(key, null) ?: return default
        return runCatching { json.decodeFromString<T>(raw) }.getOrDefault(default)
    }

    private inline fun <reified T> decodeOrNull(key: String): T? {
        val raw = prefs.getString(key, null) ?: return null
        return runCatching { json.decodeFromString<T>(raw) }.getOrNull()
    }

    private fun safeHash(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }.take(32)
    }
}
