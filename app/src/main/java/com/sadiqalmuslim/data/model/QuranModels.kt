package com.sadiqalmuslim.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

enum class AppTab(val route: String, val title: String) {
    MUSHAF("mushaf", "المصحف"),
    DAILY("daily", "يومي"),
    RECITERS("reciters", "القرّاء"),
    UNDERSTANDING("understanding", "التفسير"),
    KHATMA("khatma", "الختمة"),
    SETTINGS("settings", "الإعدادات"),
}

@Serializable
enum class ThemeMode {
    @SerialName("light") LIGHT,
    @SerialName("sepia") SEPIA,
    @SerialName("dark") DARK,
    @SerialName("system") SYSTEM,
}

@Serializable
data class SurahReference(
    val number: Int,
    val name: String,
    val englishName: String = "",
    val englishNameTranslation: String = "",
    val numberOfAyahs: Int = 0,
    val revelationType: String = "",
)

@Serializable
data class PageOrJuzRef(
    val surah: Int,
    val ayah: Int,
)

@Serializable
data class SurahMetaContainer(
    val count: Int = 114,
    val references: List<SurahReference> = emptyList(),
)

@Serializable
data class RefListContainer(
    val count: Int = 0,
    val references: List<PageOrJuzRef> = emptyList(),
)

@Serializable
data class QuranMeta(
    val surahs: SurahMetaContainer = SurahMetaContainer(),
    val juzs: RefListContainer = RefListContainer(),
    val pages: RefListContainer = RefListContainer(),
)

@Serializable
data class Ayah(
    val number: Int,
    val text: String,
    val numberInSurah: Int,
    val juz: Int = 1,
    val page: Int = 1,
    val hizbQuarter: Int? = null,
    val surah: SurahReference? = null,
)

@Serializable
data class MushafPageData(
    val number: Int,
    val ayahs: List<Ayah> = emptyList(),
    val surahs: Map<String, SurahReference> = emptyMap(),
)

@Serializable
data class SurahData(
    val number: Int,
    val name: String = "",
    val englishName: String = "",
    val revelationType: String = "",
    val numberOfAyahs: Int = 0,
    val ayahs: List<Ayah> = emptyList(),
    val editionName: String? = null,
)

@Serializable
data class SearchMatch(
    val number: Int,
    val text: String,
    val numberInSurah: Int,
    val surah: SurahReference,
    val page: Int? = null,
)

@Serializable
data class SearchResponse(
    val count: Int = 0,
    val matches: List<SearchMatch> = emptyList(),
)

@Serializable
data class Moshaf(
    val id: Int,
    val name: String,
    val server: String,
    @SerialName("surah_total") val surahTotal: Int = 0,
    @SerialName("moshaf_type") val moshafType: Int = 0,
    @SerialName("surah_list") val surahList: String = "",
)

@Serializable
data class Reciter(
    val id: Int,
    val name: String,
    val letter: String? = null,
    val moshaf: List<Moshaf> = emptyList(),
)

@Serializable
data class BookmarkItem(
    val id: String,
    val type: String, // "page" or "ayah"
    val page: Int,
    val surahNumber: Int? = null,
    val surahName: String? = null,
    val ayahNumber: Int? = null,
    val ayahText: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
)

@Serializable
data class AyahNote(
    val surah: Int,
    val ayah: Int,
    val page: Int = 1,
    val surahName: String = "",
    val ayahText: String = "",
    val note: String = "",
    val isFavorite: Boolean = false,
    val updatedAt: Long = System.currentTimeMillis(),
) {
    val key: String get() = "$surah:$ayah"
}

@Serializable
data class LastReadPosition(
    val page: Int,
    val surahNumber: Int,
    val surahName: String,
    val ayahNumber: Int,
    val updatedAt: Long = System.currentTimeMillis(),
)

@Serializable
data class PageLogEntry(
    val page: Int,
    val date: String,
)

@Serializable
data class KhatmaState(
    val dailyGoalPages: Int = 4,
    val completedPages: List<Int> = emptyList(),
    val todayDate: String = "",
    val pagesReadToday: Int = 0,
    val reminderEnabled: Boolean = false,
    val reminderTime: String = "08:00",
    val reminderEnabled2: Boolean = false,
    val reminderTime2: String = "20:00",
    val eveningNudgeEnabled: Boolean = false,
    val eveningNudgeTime: String = "21:00",
    val pageLog: List<PageLogEntry> = emptyList(),
    val khatmaPlanDays: Int? = null,
    val khatmaPlanStartedOn: String? = null,
    val khatmaPlanStartCompleted: Int? = null,
)

@Serializable
data class AppSettings(
    val theme: ThemeMode = ThemeMode.SEPIA,
    val fontSize: Int = 30,
    val defaultReciterId: Int = 112,
    val tajweedEnabled: Boolean = false,
    val keepAwake: Boolean = false,
    val autoScrollEnabled: Boolean = false,
    val autoScrollSpeed: Int = 2,
    val spreadEnabled: Boolean = false,
    val tafsirBookId: Int = 14,
    val tafsirFontSize: Int = 16,
    val quranFontId: String = "kfgqpc",
    val textPageMode: Boolean = false,
    val textReaderDefault: Boolean = false,
)

@Serializable
data class SurahPlaylist(
    val id: String,
    val name: String,
    val surahNumbers: List<Int>,
)

@Serializable
data class StoredAyahOfDay(
    val ayah: Ayah,
    val date: String,
)

@Serializable
data class AyahTimingSegment(
    val ayah: Int,
    val startTimeMs: Long,
    val endTimeMs: Long,
    val page: Int? = null,
)

@Serializable
data class TafsirResult(
    val text: String,
    val resourceName: String,
    val surah: Int,
    val ayah: Int,
    val bookId: Int,
)

data class TafsirBook(
    val id: Int,
    val name: String,
    val author: String,
    val source: String = "Quran.com",
)

val TAFSIR_BOOKS: List<TafsirBook> = listOf(
    TafsirBook(14, "تفسير ابن كثير", "الحافظ ابن كثير"),
    TafsirBook(16, "التفسير الميسر", "نخبة من العلماء بإشراف مجمع الملك فهد لطباعة المصحف الشريف"),
    TafsirBook(91, "تفسير السعدي", "عبد الرحمن بن ناصر السعدي"),
    TafsirBook(90, "تفسير القرطبي", "أبو عبد الله محمد بن أحمد القرطبي"),
    TafsirBook(94, "تفسير البغوي", "أبو محمد الحسين بن مسعود البغوي"),
    TafsirBook(93, "التفسير الوسيط", "محمد سيد طنطاوي"),
)

const val DEFAULT_TAFSIR_BOOK_ID = 14
const val TRANSLATION_EDITION_ID = "en.sahih"
const val TRANSLATION_EDITION_LABEL = "ترجمة صحيح الدولية (إنجليزية)"

fun resolveTafsirBook(id: Int?): TafsirBook =
    TAFSIR_BOOKS.firstOrNull { it.id == id } ?: TAFSIR_BOOKS.first()

@Serializable
data class ReciterCacheEntry(
    val data: List<Reciter>,
    val savedAt: Long,
)
