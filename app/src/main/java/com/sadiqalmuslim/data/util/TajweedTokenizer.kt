package com.sadiqalmuslim.data.util

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration

enum class TajweedRule {
    NONE,
    GHUNNAH,
    QALQALAH,
    MADD,
    NOON_TANWIN,
}

data class TajweedSegment(
    val text: String,
    val rule: TajweedRule,
)

data class TajweedLegendItem(
    val rule: TajweedRule,
    val label: String,
    val description: String,
    val lightColor: Color,
    val darkColor: Color,
    val decorationLabel: String,
)

val TAJWEED_LEGEND: List<TajweedLegendItem> = listOf(
    TajweedLegendItem(
        rule = TajweedRule.NOON_TANWIN,
        label = "النون الساكنة والتنوين",
        description = "ن ساكنة أو تنوين (إظهار / إدغام / إقلاب / إخفاء)",
        lightColor = Color(0xFF15803D),
        darkColor = Color(0xFF4ADE80),
        decorationLabel = "خط سفلي متصل",
    ),
    TajweedLegendItem(
        rule = TajweedRule.MADD,
        label = "المدود",
        description = "حروف المد، وعلامة المد فوق الحرف، وآ، والألف الخنجرية",
        lightColor = Color(0xFFB91C1C),
        darkColor = Color(0xFFF87171),
        decorationLabel = "مميّز باللون وسمك الخط",
    ),
    TajweedLegendItem(
        rule = TajweedRule.QALQALAH,
        label = "القلقلة",
        description = "حروف (ق ط ب ج د) عند السكون",
        lightColor = Color(0xFF1D4ED8),
        darkColor = Color(0xFF60A5FA),
        decorationLabel = "لون أزرق مميّز",
    ),
    TajweedLegendItem(
        rule = TajweedRule.GHUNNAH,
        label = "الغنة",
        description = "النون والميم المشددتان (نّ / مّ)",
        lightColor = Color(0xFF7E22CE),
        darkColor = Color(0xFFC084FC),
        decorationLabel = "لون بنفسجي مع خط سفلي",
    ),
)

object TajweedTokenizer {
    private val ARABIC_DIACRITICS = Regex("[\\u064B-\\u065F\\u0670\\u06D6-\\u06ED]")
    private const val SHADDA = '\u0651'
    private const val SUKUN = '\u0652'
    private const val UTHMANI_SUKUN = '\u06E1'
    private const val MADDAH = '\u0653'
    private const val SUPERSCRIPT_ALEF = '\u0670'
    private val TANWIN_CHARS = setOf('\u064B', '\u064C', '\u064D')
    private val QALQALAH_LETTERS = setOf('ق', 'ط', 'ب', 'ج', 'د')

    fun tokenize(text: String): List<TajweedSegment> {
        val clusters = mutableListOf<String>()
        for (ch in text) {
            if (ARABIC_DIACRITICS.matches(ch.toString()) && clusters.isNotEmpty()) {
                clusters[clusters.lastIndex] = clusters.last() + ch
            } else {
                clusters.add(ch.toString())
            }
        }

        val classified = clusters.mapIndexed { idx, cluster ->
            val base = cluster[0]
            val marks = if (cluster.length > 1) cluster.substring(1) else ""
            val hasShadda = marks.contains(SHADDA)
            val hasSukun = marks.contains(SUKUN) || marks.contains(UTHMANI_SUKUN)
            val hasTanwin = marks.any { it in TANWIN_CHARS }
            val hasMaddMark = marks.contains(MADDAH) ||
                marks.contains(SUPERSCRIPT_ALEF) ||
                base == 'آ' ||
                base == SUPERSCRIPT_ALEF

            val rule = when {
                (base == 'ن' || base == 'م') && hasShadda -> TajweedRule.GHUNNAH
                hasTanwin || (base == 'ن' && (hasSukun || (marks.isEmpty() && idx < clusters.lastIndex && clusters[idx + 1] != " "))) ->
                    TajweedRule.NOON_TANWIN
                base in QALQALAH_LETTERS && hasSukun -> TajweedRule.QALQALAH
                hasMaddMark -> TajweedRule.MADD
                base == 'ا' && marks.isEmpty() && idx > 0 -> {
                    val prev = clusters[idx - 1]
                    if (prev.contains('\u064E') && prev[0] != 'و') TajweedRule.MADD else TajweedRule.NONE
                }
                else -> TajweedRule.NONE
            }
            TajweedSegment(cluster, rule)
        }

        val merged = mutableListOf<TajweedSegment>()
        for (seg in classified) {
            val last = merged.lastOrNull()
            if (last != null && last.rule == seg.rule) {
                merged[merged.lastIndex] = last.copy(text = last.text + seg.text)
            } else {
                merged.add(seg)
            }
        }
        return merged
    }

    fun toAnnotatedString(text: String, isDark: Boolean): AnnotatedString = buildAnnotatedString {
        for (seg in tokenize(text)) {
            if (seg.rule == TajweedRule.NONE) {
                append(seg.text)
            } else {
                val legend = TAJWEED_LEGEND.first { it.rule == seg.rule }
                val color = if (isDark) legend.darkColor else legend.lightColor
                val deco = when (seg.rule) {
                    TajweedRule.NOON_TANWIN, TajweedRule.GHUNNAH -> TextDecoration.Underline
                    else -> TextDecoration.None
                }
                pushStyle(SpanStyle(color = color, textDecoration = deco))
                append(seg.text)
                pop()
            }
        }
    }
}
