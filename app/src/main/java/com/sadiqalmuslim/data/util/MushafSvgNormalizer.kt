package com.sadiqalmuslim.data.util

/**
 * Normalizes alfurqan.online Mushaf SVGs by cropping strictly to the main Mushaf frame
 * (removing asymmetric print-binding margins and outer Hizb/Juz margin markers) so every
 * page renders centered, uniform, and full-width on mobile screens.
 */
object MushafSvgNormalizer {
    private const val ORIG_WIDTH_PREFIX = "510.23"
    private const val ORIG_HEIGHT_PREFIX = "729.44"
    private const val PREV_NORM_TAG_V2 = "data-sadiq-norm=\"v2\""
    private const val MARKER_NORM_TAG = "data-sadiq-norm=\"v3\""

    private val VIEW_BOX_ATTR_REGEX = Regex("""viewBox\s*=\s*"[^"]*"(?:\s+data-sadiq-norm="v\d+")?""")
    private val VIEW_BOX_VALUE_REGEX = Regex("""viewBox\s*=\s*"([^"]+)"""")
    private val WIDTH_REGEX = Regex("""(<svg\b[^>]*?\bwidth\s*=\s*")[^"]+(")""")
    private val HEIGHT_REGEX = Regex("""(<svg\b[^>]*?\bheight\s*=\s*")[^"]+(")""")
    private val SVG_OPEN_REGEX = Regex("""<svg\b""")

    fun isNormalized(svgText: String): Boolean = svgText.contains(MARKER_NORM_TAG)

    fun normalize(svgText: String, pageNumber: Int): String {
        if (svgText.isBlank() || isNormalized(svgText)) return svgText
        val vbMatch = VIEW_BOX_VALUE_REGEX.find(svgText) ?: return svgText
        val parts = vbMatch.groupValues[1].trim().split(Regex("""[\s,]+"""))
        if (parts.size != 4) return svgText

        val isPrevV2 = svgText.contains(PREV_NORM_TAG_V2)
        val isOriginalAlfurqan = parts[0].toDoubleOrNull() == 0.0 &&
            parts[1].toDoubleOrNull() == 0.0 &&
            parts[2].startsWith(ORIG_WIDTH_PREFIX) &&
            parts[3].startsWith(ORIG_HEIGHT_PREFIX)

        if (!isOriginalAlfurqan && !isPrevV2) {
            return svgText
        }

        val (targetX, targetY, targetW, targetH) = computeCenteredBox(pageNumber)

        var updated = VIEW_BOX_ATTR_REGEX.replaceFirst(
            svgText,
            """viewBox="$targetX $targetY $targetW $targetH" $MARKER_NORM_TAG""",
        )
        updated = WIDTH_REGEX.replaceFirst(updated, "$1$targetW$2")
        updated = HEIGHT_REGEX.replaceFirst(updated, "$1$targetH$2")

        if (!updated.contains("preserveAspectRatio")) {
            updated = SVG_OPEN_REGEX.replaceFirst(updated, """<svg preserveAspectRatio="xMidYMid meet"""")
        }
        return updated
    }

    private data class Box(val x: Int, val y: Int, val w: Int, val h: Int)

    private fun computeCenteredBox(pageNumber: Int): Box {
        // Pages 1 & 2 (Al-Fatihah & opening Al-Baqarah) centered tightly on their ornate frame.
        if (pageNumber == 1 || pageNumber == 2) {
            return Box(x = 102, y = 150, w = 272, h = 430)
        }

        // Standard pages 3..604 cropped strictly to the main green frame [w=391],
        // excluding outer Hizb/Juz margin markers (which sit at x>430.6 odd / x<79.6 even).
        // Odd frame: x=[28.6..419.6]  -> [22..426] leaves 6.6 left / 6.4 right.
        // Even frame: x=[90.6..481.6] -> [84..488] leaves 6.6 left / 6.4 right.
        val isOdd = pageNumber % 2 == 1
        return if (isOdd) {
            Box(x = 22, y = 28, w = 404, h = 666)
        } else {
            Box(x = 84, y = 28, w = 404, h = 666)
        }
    }
}
