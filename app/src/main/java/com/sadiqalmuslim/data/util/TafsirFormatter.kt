package com.sadiqalmuslim.data.util

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight

/**
 * Safely parses Quran.com tafsir HTML into clean Compose AnnotatedString
 * or plain text without any WebView or raw HTML injection.
 */
object TafsirFormatter {
    private val SCRIPT_STYLE_REGEX = Regex("<(script|style)[^>]*>.*?</\\1>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
    private val BR_P_REGEX = Regex("<(br|/p|/div|/li|/h[1-6])\\s*/?>", RegexOption.IGNORE_CASE)
    private val OPEN_BLOCK_REGEX = Regex("<(p|div|h[1-6]|blockquote|li)[^>]*>", RegexOption.IGNORE_CASE)
    private val SPAN_REGEX = Regex("<span\\s+class=[\"']([^\"']*)[\"'][^>]*>(.*?)</span>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
    private val TAG_REGEX = Regex("<[^>]+>")

    fun decodeEntities(input: String): String =
        input
            .replace("&nbsp;", " ")
            .replace("&quot;", "\"")
            .replace("&apos;", "'")
            .replace("&#39;", "'")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&amp;", "&")
            .replace(Regex("&#(\\d+);")) { m ->
                m.groupValues[1].toIntOrNull()?.toChar()?.toString() ?: m.value
            }

    fun toPlainText(htmlOrText: String): String {
        val cleaned = htmlOrText
            .replace(SCRIPT_STYLE_REGEX, "")
            .replace(BR_P_REGEX, "\n\n")
            .replace(OPEN_BLOCK_REGEX, "")
            .replace(TAG_REGEX, "")
        return decodeEntities(cleaned)
            .replace(Regex("[ \\t]+"), " ")
            .replace(Regex("\\n{3,}"), "\n\n")
            .trim()
    }

    fun toAnnotatedString(
        rawText: String,
        quoteColor: Color,
        hadithColor: Color,
        quranFontFamily: FontFamily? = null,
    ): AnnotatedString {
        val normalized = rawText
            .replace(SCRIPT_STYLE_REGEX, "")
            .replace(Regex("<br\\s*/?>", RegexOption.IGNORE_CASE), "\n")
            .replace(Regex("</(p|div|h[1-6]|blockquote)>", RegexOption.IGNORE_CASE), "\n\n")
            .replace(Regex("<(p|div|blockquote)[^>]*>", RegexOption.IGNORE_CASE), "")
            .replace(Regex("<h[1-6][^>]*>(.*?)</h[1-6]>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))) { m ->
                "§H§${m.groupValues[1]}§/H§\n"
            }
            .replace(Regex("<(b|strong)[^>]*>(.*?)</\\1>", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))) { m ->
                "§B§${m.groupValues[2]}§/B§"
            }
            .replace(SPAN_REGEX) { m ->
                val cls = m.groupValues[1].lowercase()
                val inner = m.groupValues[2]
                when {
                    cls.contains("arabic") || cls.contains("qpc") || cls.contains("quran") || cls.contains("green") ->
                        "§Q§$inner§/Q§"
                    cls.contains("brown") || cls.contains("hadith") || cls.contains("red") ->
                        "§D§$inner§/D§"
                    else -> inner
                }
            }
            .replace(TAG_REGEX, "")

        val decoded = decodeEntities(normalized)
            .replace(Regex("\\n{3,}"), "\n\n")
            .trim()

        return buildAnnotatedString {
            var idx = 0
            while (idx < decoded.length) {
                val nextMarker = decoded.indexOf('§', idx)
                if (nextMarker == -1) {
                    append(decoded.substring(idx))
                    break
                }
                if (nextMarker > idx) {
                    append(decoded.substring(idx, nextMarker))
                }
                when {
                    decoded.startsWith("§H§", nextMarker) -> {
                        val end = decoded.indexOf("§/H§", nextMarker + 3)
                        if (end != -1) {
                            pushStyle(SpanStyle(fontWeight = FontWeight.Bold))
                            append(decoded.substring(nextMarker + 3, end).replace(Regex("§/?[HMQBD]§"), ""))
                            pop()
                            idx = end + 4
                        } else {
                            idx = nextMarker + 3
                        }
                    }
                    decoded.startsWith("§B§", nextMarker) -> {
                        val end = decoded.indexOf("§/B§", nextMarker + 3)
                        if (end != -1) {
                            pushStyle(SpanStyle(fontWeight = FontWeight.Bold))
                            append(decoded.substring(nextMarker + 3, end).replace(Regex("§/?[HMQBD]§"), ""))
                            pop()
                            idx = end + 4
                        } else {
                            idx = nextMarker + 3
                        }
                    }
                    decoded.startsWith("§Q§", nextMarker) -> {
                        val end = decoded.indexOf("§/Q§", nextMarker + 3)
                        if (end != -1) {
                            pushStyle(SpanStyle(color = quoteColor, fontFamily = quranFontFamily))
                            append(decoded.substring(nextMarker + 3, end).replace(Regex("§/?[HMQBD]§"), ""))
                            pop()
                            idx = end + 4
                        } else {
                            idx = nextMarker + 3
                        }
                    }
                    decoded.startsWith("§D§", nextMarker) -> {
                        val end = decoded.indexOf("§/D§", nextMarker + 3)
                        if (end != -1) {
                            pushStyle(SpanStyle(color = hadithColor))
                            append(decoded.substring(nextMarker + 3, end).replace(Regex("§/?[HMQBD]§"), ""))
                            pop()
                            idx = end + 4
                        } else {
                            idx = nextMarker + 3
                        }
                    }
                    else -> {
                        append('§')
                        idx = nextMarker + 1
                    }
                }
            }
        }
    }
}
