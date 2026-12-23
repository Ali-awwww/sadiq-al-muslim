package com.sadiqalmuslim.data.util

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import com.sadiqalmuslim.data.model.AyahStudyBundle
import com.sadiqalmuslim.data.model.StudyTab

data class StudySection(
    val title: String?,
    val body: String,
)

/**
 * Formats raw scholarly Quranic reference texts (Al-Jadwal I'rab, Asbab Al-Nuzul, Tafsir)
 * into clean, structured sections with highlighted Quranic words and quotes — without
 * altering or dropping a single Arabic letter of the underlying source text.
 */
object StudyTextFormatter {
    private val ASBAB_BLOCK_REGEX = Regex("""【([^】]+)】""")
    private val IRAB_HEADER_REGEX = Regex(
        """(?<=^|[\s.:»﴿﴾\]\d])(الإعراب|اللغة|الصرف|البلاغة|الفوائد)(?=\s*[:：]|\s|$|[^\s\u064B-\u065F])""",
    )
    private val IRAB_WORD_TOKEN_REGEX = Regex("""\(([^()]{1,42})\)""")
    private val QUOTE_BRACKET_REGEX = Regex("""(﴿[^﴾]+﴾|«[^»]+»)""")
    private val SURAH_TAG_REGEX = Regex("""\[سورة[^\]]+]""")
    private val NUMBERED_ITEM_REGEX = Regex("""(?<!\n)\s*([١٢٣٤٥٦٧٨٩٠]+\s*-\s*)""")
    private val DOUBLE_DOT_BREAK_REGEX = Regex("""\.\.(?=[^\s.])""")
    private val AFTER_REF_BREAK_REGEX = Regex("""(\]\s*\.)(?=\S)""")
    private val GLUED_HEADING_PREFIX_REGEX = Regex(
        """(الجزء\s+\S+\s*سورة\s+[^\[]+)""",
    )

    fun availableTabs(bundle: AyahStudyBundle): Set<StudyTab> = buildSet {
        if (!bundle.muyassar.isNullOrBlank() || !bundle.jalalayn.isNullOrBlank() || !bundle.mukhtasar.isNullOrBlank()) {
            add(StudyTab.TAFSIR)
        }
        if (bundle.morphology.isNotEmpty() || !bundle.irab.isNullOrBlank()) {
            add(StudyTab.IRAB)
        }
        if (bundle.meanings.isNotEmpty()) {
            add(StudyTab.MEANINGS)
        }
        if (!bundle.asbab.isNullOrBlank()) {
            add(StudyTab.ASBAB)
        }
        if (bundle.topics.isNotEmpty() || bundle.notes.isNotEmpty()) {
            add(StudyTab.TADABBUR)
        }
        // Tajweed is computed live on-device for every ayah
        add(StudyTab.TAJWEED)
        if (!bundle.translationEn.isNullOrBlank() || bundle.qiraat.isNotEmpty()) {
            add(StudyTab.QIRAAT)
        }
    }

    /**
     * Truncates text strictly at a word boundary so Arabic words are never sliced in half.
     */
    fun truncateAtWordBoundary(annotated: AnnotatedString, maxChars: Int): AnnotatedString {
        if (annotated.length <= maxChars) return annotated
        val raw = annotated.text
        var cut = maxChars
        while (cut > maxChars / 2 && !raw[cut].isWhitespace()) {
            cut--
        }
        if (cut <= maxChars / 2) cut = maxChars
        val trimmed = annotated.subSequence(0, cut)
        return buildAnnotatedString {
            append(trimmed)
            append("…")
        }
    }

    /**
     * Splits Al-Jadwal I'rab entries into structured sections (الإعراب / اللغة / الصرف / البلاغة / الفوائد).
     */
    fun parseIrabSections(raw: String): List<StudySection> {
        val cleaned = raw
            .replace("\r\n", "\n")
            .let { text ->
                // Put surah/ayah metadata marker on its own subtle header line if present
                GLUED_HEADING_PREFIX_REGEX.replace(text) { it.value.trim() + "\n" }
            }
            .let { text -> SURAH_TAG_REGEX.replace(text) { "\n" + it.value.trim() + "\n" } }
            .let { text -> DOUBLE_DOT_BREAK_REGEX.replace(text, "..\n") }
            .trim()

        val headingKeywords = listOf("الإعراب", "اللغة", "الصرف", "البلاغة", "الفوائد")
        val markerRegex = Regex(
            """(?<![\u0621-\u064A])(${headingKeywords.joinToString("|")})(?=\s*[:：]|\s|[\u0621-\u064A]{2,})""",
        )

        val hits = markerRegex.findAll(cleaned)
            .filter { m ->
                // Only treat glued keyword as a heading if followed by ':' OR preceded by sentence/bracket boundary
                val after = cleaned.substring(m.range.last + 1).trimStart()
                val beforeChar = if (m.range.first > 0) cleaned[m.range.first - 1] else '\n'
                val isColonHeading = after.startsWith(":") || after.startsWith("：")
                val isGluedBoundary = beforeChar in listOf('\n', '.', ')', ']', '»', '﴾', '،', ' ') ||
                    beforeChar.isDigit() || m.range.first == 0
                isColonHeading || (isGluedBoundary && (m.value == "الفوائد" || m.value == "الإعراب" || m.value == "البلاغة" || m.value == "الصرف"))
            }
            .toList()

        if (hits.isEmpty()) {
            return listOf(StudySection(title = null, body = normalizeParagraphs(cleaned)))
        }

        val sections = mutableListOf<StudySection>()
        val intro = cleaned.substring(0, hits.first().range.first).trim()
        if (intro.isNotBlank() && intro.length > 6) {
            sections.add(StudySection(title = null, body = normalizeParagraphs(intro)))
        }

        hits.forEachIndexed { idx, match ->
            val endIdx = if (idx + 1 < hits.size) hits[idx + 1].range.first else cleaned.length
            val bodyRaw = cleaned.substring(match.range.last + 1)
                .take((endIdx - (match.range.last + 1)).coerceAtLeast(0))
                .trimStart(' ', ':', '：', '-', '—')
                .trim()
            if (bodyRaw.isNotBlank()) {
                sections.add(StudySection(title = match.value, body = normalizeParagraphs(bodyRaw)))
            }
        }
        return if (sections.isEmpty()) {
            listOf(StudySection(title = null, body = normalizeParagraphs(cleaned)))
        } else {
            sections
        }
    }

    /**
     * Splits Asbab Al-Nuzul text by source book markers 【...】 into distinct heritage source cards.
     */
    fun parseAsbabSections(raw: String): List<StudySection> {
        val cleaned = raw.replace("\r\n", "\n").trim()
        val matches = ASBAB_BLOCK_REGEX.findAll(cleaned).toList()
        if (matches.isEmpty()) {
            return listOf(StudySection(title = "أسباب النزول والسياق", body = cleanAsbabBody(cleaned)))
        }

        val sections = mutableListOf<StudySection>()
        val lead = cleaned.substring(0, matches.first().range.first).trim()
        if (lead.isNotBlank()) {
            sections.add(StudySection(title = null, body = cleanAsbabBody(lead)))
        }

        matches.forEachIndexed { idx, match ->
            val title = match.groupValues[1].trim()
            val start = match.range.last + 1
            val end = if (idx + 1 < matches.size) matches[idx + 1].range.first else cleaned.length
            val body = cleanAsbabBody(cleaned.substring(start, end))
            if (body.isNotBlank()) {
                sections.add(StudySection(title = title, body = body))
            }
        }
        return sections
    }

    private fun cleanAsbabBody(raw: String): String =
        AFTER_REF_BREAK_REGEX.replace(raw.trim(), "$1\n\n")
            .replace(Regex("""\n{3,}"""), "\n\n")
            .trim()

    private fun normalizeParagraphs(text: String): String =
        NUMBERED_ITEM_REGEX.replace(text, "\n\n$1")
            .replace(Regex("""\n{3,}"""), "\n\n")
            .trim()

    /**
     * Highlights analyzed Quranic words in parentheses and quoted Quran/Hadith spans.
     */
    fun formatIrabBody(
        body: String,
        wordHighlightColor: Color,
        quoteColor: Color,
        quranFontFamily: FontFamily?,
    ): AnnotatedString = buildAnnotatedString {
        append(body)
        IRAB_WORD_TOKEN_REGEX.findAll(body).forEach { m ->
            val inner = m.groupValues[1]
            // Avoid highlighting pure numbers like (١)
            if (inner.any { it.isLetter() }) {
                addStyle(
                    style = SpanStyle(
                        color = wordHighlightColor,
                        fontWeight = FontWeight.SemiBold,
                    ),
                    start = m.range.first,
                    end = m.range.last + 1,
                )
            }
        }
        QUOTE_BRACKET_REGEX.findAll(body).forEach { m ->
            addStyle(
                style = SpanStyle(
                    color = quoteColor,
                    fontFamily = quranFontFamily,
                    fontWeight = FontWeight.Medium,
                ),
                start = m.range.first,
                end = m.range.last + 1,
            )
        }
    }

    /**
     * Highlights Quranic verses ﴿...﴾ and quoted speech «...» inside Asbab Al-Nuzul & Tadabbur prose.
     */
    fun formatQuotedProse(
        body: String,
        quoteColor: Color,
        quranFontFamily: FontFamily?,
    ): AnnotatedString = buildAnnotatedString {
        append(body)
        QUOTE_BRACKET_REGEX.findAll(body).forEach { m ->
            addStyle(
                style = SpanStyle(
                    color = quoteColor,
                    fontFamily = quranFontFamily,
                    fontWeight = FontWeight.Medium,
                ),
                start = m.range.first,
                end = m.range.last + 1,
            )
        }
    }
}
