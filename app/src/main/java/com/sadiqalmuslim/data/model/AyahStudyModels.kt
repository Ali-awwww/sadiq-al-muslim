package com.sadiqalmuslim.data.model

import kotlinx.serialization.Serializable

enum class StudyTab(val label: String, val shortLabel: String) {
    TAFSIR("التفسير", "التفسير"),
    IRAB("الإعراب", "الإعراب"),
    MEANINGS("المفردات", "المفردات"),
    ASBAB("أسباب النزول", "النزول"),
    TADABBUR("التدبر", "التدبر"),
    TAJWEED("التجويد", "التجويد"),
    QIRAAT("القراءات والترجمة", "القراءات"),
}

enum class OfflineTafsirBook(val label: String, val subtitle: String) {
    MUYASSAR("التفسير الميسر", "نخبة من العلماء — مجمّع الملك فهد"),
    JALALAYN("تفسير الجلالين", "المحلي والسيوطي"),
    MUKHTASAR("المختصر", "المختصر في تفسير القرآن (ملخّص الصفحة)"),
}

data class PageAyahSummary(
    val surah: Int,
    val ayah: Int,
    val page: Int,
    val juz: Int,
    val hizb: Int,
    val text: String,
    val globalAyah: Int,
)

@Serializable
data class MorphSegment(
    val f: String = "",
    val p: String? = null,
    val i: String? = null,
    val d: String? = null,
    val r: String? = null,
    val l: String? = null,
)

@Serializable
data class MorphWord(
    val w: String = "",
    val t: String? = null,
    val s: List<MorphSegment> = emptyList(),
)

@Serializable
data class WordMeaning(
    val w: String = "",
    val m: String = "",
    val b: String? = null,
)

@Serializable
data class QiraaVariant(
    val t: String = "",
    val r: String = "",
)

@Serializable
data class QiraaGroup(
    val w: String = "",
    val q: List<QiraaVariant> = emptyList(),
)

@Serializable
data class TadabburNote(
    val t: String = "",
    val a: String? = null,
    val c: String? = null,
)

data class AyahStudyBundle(
    val surah: Int,
    val ayah: Int,
    val page: Int,
    val juz: Int,
    val hizb: Int,
    val text: String,
    val globalAyah: Int,
    val muyassar: String? = null,
    val jalalayn: String? = null,
    val mukhtasar: String? = null,
    val translationEn: String? = null,
    val irab: String? = null,
    val morphology: List<MorphWord> = emptyList(),
    val meanings: List<WordMeaning> = emptyList(),
    val asbab: String? = null,
    val qiraat: List<QiraaGroup> = emptyList(),
    val topics: List<String> = emptyList(),
    val notes: List<TadabburNote> = emptyList(),
)

enum class SearchScope(val label: String) {
    AYAHS("الآيات"),
    TAFSIR("التفسير"),
    MEANINGS("المفردات"),
    TOPICS("الموضوعات"),
}

data class OfflineSearchResult(
    val surah: Int,
    val ayah: Int,
    val page: Int,
    val juz: Int,
    val text: String,
    val snippet: String? = null,
    val matchedLabel: String? = null,
    val scope: SearchScope,
)

data class AyahRootMatch(
    val surah: Int,
    val ayah: Int,
    val page: Int,
    val text: String,
    val matchedWords: List<String>,
)
