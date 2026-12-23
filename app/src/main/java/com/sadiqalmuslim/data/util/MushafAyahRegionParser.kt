package com.sadiqalmuslim.data.util

import com.sadiqalmuslim.data.model.PageAyahSummary
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class SvgViewBox(
    val minX: Float,
    val minY: Float,
    val width: Float,
    val height: Float,
)

data class SvgRect(
    val left: Float,
    val top: Float,
    val right: Float,
    val bottom: Float,
) {
    fun contains(x: Float, y: Float, pad: Float = 0f): Boolean =
        x >= left - pad && x <= right + pad && y >= top - pad && y <= bottom + pad
}

data class AyahHitRegion(
    val surah: Int,
    val ayah: Int,
    val globalAyah: Int,
    val rects: List<SvgRect>,
)

data class MushafPageRegions(
    val pageNumber: Int,
    val viewBox: SvgViewBox,
    val regions: List<AyahHitRegion>,
    val isExact: Boolean,
) {
    fun findAyahAt(svgX: Float, svgY: Float, tolerance: Float = 6f): AyahHitRegion? {
        if (!isExact || regions.isEmpty()) return null
        regions.firstOrNull { region ->
            region.rects.any { it.contains(svgX, svgY, pad = 0f) }
        }?.let { return it }

        if (tolerance <= 0f) return null
        return regions.firstOrNull { region ->
            region.rects.any { it.contains(svgX, svgY, pad = tolerance) }
        }
    }

    fun findRegion(surah: Int, ayah: Int): AyahHitRegion? =
        regions.firstOrNull { it.surah == surah && it.ayah == ayah }
}

/**
 * Offline parser that extracts exact ayah-end green rosette (#bfe8c1) and surah-banner
 * coordinates directly from cached alfurqan.online Mushaf SVGs, mapping every ayah on the
 * page to its multi-line highlight & hit-testing rectangles in SVG viewBox coordinates.
 */
object MushafAyahRegionParser {
    private const val PDF_TO_SVG_SCALE = 1.3333333f
    private const val ORIGINAL_SVG_HEIGHT = 729.448f

    // Standard 15-line page geometry (pages 3..604) in original SVG coordinate space
    private const val STD_LINE_STEP = 35.75f
    private const val STD_DEFAULT_ROW0_Y = 116.5f
    private const val STD_MIN_ROW0_Y = 111f
    private const val STD_MAX_ROW0_Y = 123f
    private const val STD_ODD_TEXT_LEFT = 55f
    private const val STD_ODD_TEXT_RIGHT = 393f
    private const val STD_EVEN_TEXT_LEFT = 117f
    private const val STD_EVEN_TEXT_RIGHT = 455f

    // Ornate opening pages (1 & 2) geometry in original SVG coordinate space
    private const val OPEN_LINE_STEP = 28.55f
    private const val OPEN_DEFAULT_ROW0_Y = 281.2f
    private const val OPEN_TEXT_LEFT = 144f
    private const val OPEN_TEXT_RIGHT = 366f

    private const val ROSETTE_PAD_LEFT = 10.5f
    private const val LINE_WRAP_LEFT_THRESHOLD = 34f
    private const val OPEN_WRAP_LEFT_THRESHOLD = 65f

    private val VIEW_BOX_REGEX = Regex("""viewBox\s*=\s*"([^"]+)"""")
    private val GREEN_GROUP_REGEX = Regex(
        """<g[^>]*transform="translate\(([^,]+),([^)]+)\)"[^>]*>\s*<path[^>]*\bd="([^"]+)"[^>]*style="[^"]*fill:#bfe8c1""",
    )
    private val PATH_TOKEN_REGEX = Regex("""-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[a-zA-Z]""")

    private val cache = ConcurrentHashMap<Int, MushafPageRegions>()

    private data class RosettePoint(val cx: Float, val cy: Float)

    fun parseAndCache(
        pageNumber: Int,
        svgFile: File,
        pageAyahs: List<PageAyahSummary>,
    ): MushafPageRegions {
        cache[pageNumber]?.takeIf { it.isExact }?.let { return it }
        if (!svgFile.exists() || pageAyahs.isEmpty()) {
            return emptyRegions(pageNumber)
        }
        val svgText = runCatching { svgFile.readText(Charsets.UTF_8) }.getOrNull()
            ?: return emptyRegions(pageNumber)
        val parsed = parseFromSvgText(pageNumber, svgText, pageAyahs)
        if (parsed.isExact) {
            cache[pageNumber] = parsed
        }
        return parsed
    }

    fun parseFromSvgText(
        pageNumber: Int,
        svgText: String,
        pageAyahs: List<PageAyahSummary>,
    ): MushafPageRegions {
        val viewBox = parseViewBox(svgText, pageNumber)
        if (pageAyahs.isEmpty()) {
            return MushafPageRegions(pageNumber, viewBox, emptyList(), isExact = false)
        }

        val isOpeningPage = pageNumber == 1 || pageNumber == 2
        val isOdd = pageNumber % 2 == 1
        val textLeft = when {
            isOpeningPage -> OPEN_TEXT_LEFT
            isOdd -> STD_ODD_TEXT_LEFT
            else -> STD_EVEN_TEXT_LEFT
        }
        val textRight = when {
            isOpeningPage -> OPEN_TEXT_RIGHT
            isOdd -> STD_ODD_TEXT_RIGHT
            else -> STD_EVEN_TEXT_RIGHT
        }
        val lineStep = if (isOpeningPage) OPEN_LINE_STEP else STD_LINE_STEP
        val maxRow = if (isOpeningPage) 6 else 14

        val rosettes = mutableListOf<RosettePoint>()
        val bannerCentersY = mutableListOf<Float>()

        for (match in GREEN_GROUP_REGEX.findAll(svgText)) {
            val tx = match.groupValues[1].trim().toFloatOrNull() ?: continue
            val ty = match.groupValues[2].trim().toFloatOrNull() ?: continue
            val d = match.groupValues[3]
            val bbox = computePathBbox(d) ?: continue
            val sw = bbox.width * PDF_TO_SVG_SCALE
            val sh = bbox.height * PDF_TO_SVG_SCALE
            val cx = (tx + (bbox.minX + bbox.maxX) / 2f) * PDF_TO_SVG_SCALE
            val cy = ORIGINAL_SVG_HEIGHT - (ty + (bbox.minY + bbox.maxY) / 2f) * PDF_TO_SVG_SCALE

            if (sw in 8f..32f && sh in 10f..36f) {
                val insideFrame = isOpeningPage ||
                    (isOdd && cx in 35f..415f) ||
                    (!isOdd && cx in 95f..475f)
                if (insideFrame) {
                    rosettes.add(RosettePoint(cx, cy))
                }
            } else if (!isOpeningPage && sw > 250f && sh < 60f) {
                bannerCentersY.add(cy)
            }
        }

        if (rosettes.size != pageAyahs.size) {
            return MushafPageRegions(pageNumber, viewBox, emptyList(), isExact = false)
        }

        // Compute page-specific row-0 baseline Y so highlights sit centered on every glyph line
        val defaultRow0 = if (isOpeningPage) OPEN_DEFAULT_ROW0_Y else STD_DEFAULT_ROW0_Y
        val anchorsY = buildList {
            rosettes.forEach { add(it.cy) }
            bannerCentersY.forEach { add(it) }
        }
        val row0Est = if (anchorsY.isNotEmpty()) {
            val residuals = anchorsY.map { y ->
                val rowIdx = ((y - defaultRow0) / lineStep).roundToInt().coerceIn(0, maxRow)
                y - rowIdx * lineStep
            }
            val avg = residuals.average().toFloat()
            if (isOpeningPage) avg.coerceIn(277f, 285f) else avg.coerceIn(STD_MIN_ROW0_Y, STD_MAX_ROW0_Y)
        } else {
            defaultRow0
        }

        fun rowOf(y: Float): Int = ((y - row0Est) / lineStep).roundToInt().coerceIn(0, maxRow)
        fun rowTop(row: Int): Float = row0Est + row * lineStep - lineStep * 0.50f
        fun rowBottom(row: Int): Float = row0Est + row * lineStep + lineStep * 0.50f

        val sortedRosettes = rosettes.sortedWith(
            compareBy<RosettePoint> { rowOf(it.cy) }
                .thenByDescending { it.cx },
        )
        val bannerRows = bannerCentersY.map { rowOf(it) }.distinct().sorted()

        val regions = ArrayList<AyahHitRegion>(pageAyahs.size)
        var cursorRow = if (pageNumber == 2) 1 else 0
        var cursorRightX = textRight

        for (i in pageAyahs.indices) {
            val ayah = pageAyahs[i]
            val rosette = sortedRosettes[i]
            val rRow = rowOf(rosette.cy)

            if (ayah.ayah == 1 && !isOpeningPage) {
                val bannerRow = bannerRows.lastOrNull { it in cursorRow until rRow }
                if (bannerRow != null) {
                    val afterBannerRow = if (ayah.surah == 9) {
                        bannerRow + 1
                    } else {
                        if (bannerRow + 2 <= rRow) bannerRow + 2 else bannerRow + 1
                    }
                    if (afterBannerRow > cursorRow) {
                        cursorRow = afterBannerRow
                        cursorRightX = textRight
                    }
                }
            }

            if (cursorRow > rRow) {
                cursorRow = rRow
                cursorRightX = textRight
            }

            val endLeftX = (rosette.cx - ROSETTE_PAD_LEFT).coerceIn(textLeft, textRight)
            val rects = ArrayList<SvgRect>(3)

            if (cursorRow == rRow) {
                val safeRight = max(cursorRightX, endLeftX + 12f).coerceAtMost(textRight)
                val safeLeft = min(endLeftX, safeRight - 10f).coerceAtLeast(textLeft)
                rects.add(SvgRect(safeLeft, rowTop(rRow), safeRight, rowBottom(rRow)))
            } else {
                // First line (from right cursor to left margin)
                if (cursorRightX > textLeft + 8f) {
                    rects.add(SvgRect(textLeft, rowTop(cursorRow), cursorRightX, rowBottom(cursorRow)))
                }
                // Full middle lines
                for (midRow in (cursorRow + 1) until rRow) {
                    rects.add(SvgRect(textLeft, rowTop(midRow), textRight, rowBottom(midRow)))
                }
                // Final line (from right margin to ayah-end rosette)
                rects.add(SvgRect(endLeftX, rowTop(rRow), textRight, rowBottom(rRow)))
            }

            regions.add(
                AyahHitRegion(
                    surah = ayah.surah,
                    ayah = ayah.ayah,
                    globalAyah = ayah.globalAyah,
                    rects = rects,
                )
            )

            // Advance cursor for the next ayah on this page
            val wrapThreshold = if (isOpeningPage) OPEN_WRAP_LEFT_THRESHOLD else LINE_WRAP_LEFT_THRESHOLD
            if (endLeftX <= textLeft + wrapThreshold) {
                cursorRow = (rRow + 1).coerceAtMost(maxRow)
                cursorRightX = textRight
            } else {
                cursorRow = rRow
                cursorRightX = (rosette.cx - ROSETTE_PAD_LEFT).coerceIn(textLeft, textRight)
            }
        }

        return MushafPageRegions(
            pageNumber = pageNumber,
            viewBox = viewBox,
            regions = regions,
            isExact = true,
        )
    }

    private fun parseViewBox(svgText: String, pageNumber: Int): SvgViewBox {
        val m = VIEW_BOX_REGEX.find(svgText)
        if (m != null) {
            val parts = m.groupValues[1].trim().split(Regex("""[\s,]+"""))
            if (parts.size == 4) {
                val x = parts[0].toFloatOrNull()
                val y = parts[1].toFloatOrNull()
                val w = parts[2].toFloatOrNull()
                val h = parts[3].toFloatOrNull()
                if (x != null && y != null && w != null && h != null && w > 0f && h > 0f) {
                    return SvgViewBox(x, y, w, h)
                }
            }
        }
        return when {
            pageNumber == 1 || pageNumber == 2 -> SvgViewBox(102f, 150f, 272f, 430f)
            pageNumber % 2 == 1 -> SvgViewBox(22f, 28f, 404f, 666f)
            else -> SvgViewBox(84f, 28f, 404f, 666f)
        }
    }

    private fun emptyRegions(pageNumber: Int): MushafPageRegions {
        val fallbackVb = when {
            pageNumber == 1 || pageNumber == 2 -> SvgViewBox(102f, 150f, 272f, 430f)
            pageNumber % 2 == 1 -> SvgViewBox(22f, 28f, 404f, 666f)
            else -> SvgViewBox(84f, 28f, 404f, 666f)
        }
        return MushafPageRegions(pageNumber, fallbackVb, emptyList(), isExact = false)
    }

    private data class PathBbox(
        val minX: Float,
        val minY: Float,
        val maxX: Float,
        val maxY: Float,
    ) {
        val width: Float get() = maxX - minX
        val height: Float get() = maxY - minY
    }

    private fun computePathBbox(d: String): PathBbox? {
        val tokens = PATH_TOKEN_REGEX.findAll(d).map { it.value }.toList()
        if (tokens.isEmpty()) return null
        var cx = 0f
        var cy = 0f
        var minX = Float.POSITIVE_INFINITY
        var minY = Float.POSITIVE_INFINITY
        var maxX = Float.NEGATIVE_INFINITY
        var maxY = Float.NEGATIVE_INFINITY
        var cmd: Char? = null
        var i = 0

        fun include(x: Float, y: Float) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
        }

        while (i < tokens.size) {
            val tok = tokens[i]
            if (tok.length == 1 && tok[0].isLetter()) {
                cmd = tok[0]
                i++
                if (cmd == 'z' || cmd == 'Z') continue
            }
            when (cmd) {
                'm', 'M', 'l', 'L' -> {
                    if (i + 1 < tokens.size) {
                        val x = tokens[i].toFloatOrNull()
                        val y = tokens[i + 1].toFloatOrNull()
                        i += 2
                        if (x != null && y != null) {
                            if (cmd.isLowerCase()) {
                                cx += x
                                cy += y
                            } else {
                                cx = x
                                cy = y
                            }
                            include(cx, cy)
                            cmd = if (cmd == 'm') 'l' else if (cmd == 'M') 'L' else cmd
                        }
                    } else break
                }
                'h', 'H' -> {
                    val x = tokens[i].toFloatOrNull()
                    i++
                    if (x != null) {
                        cx = if (cmd == 'h') cx + x else x
                        include(cx, cy)
                    }
                }
                'v', 'V' -> {
                    val y = tokens[i].toFloatOrNull()
                    i++
                    if (y != null) {
                        cy = if (cmd == 'v') cy + y else y
                        include(cx, cy)
                    }
                }
                'c', 'C' -> {
                    if (i + 5 < tokens.size) {
                        val x1 = tokens[i].toFloatOrNull()
                        val y1 = tokens[i + 1].toFloatOrNull()
                        val x2 = tokens[i + 2].toFloatOrNull()
                        val y2 = tokens[i + 3].toFloatOrNull()
                        val x = tokens[i + 4].toFloatOrNull()
                        val y = tokens[i + 5].toFloatOrNull()
                        i += 6
                        if (x1 != null && y1 != null && x2 != null && y2 != null && x != null && y != null) {
                            if (cmd.isLowerCase()) {
                                include(cx + x1, cy + y1)
                                include(cx + x2, cy + y2)
                                include(cx + x, cy + y)
                                cx += x
                                cy += y
                            } else {
                                include(x1, y1)
                                include(x2, y2)
                                include(x, y)
                                cx = x
                                cy = y
                            }
                        }
                    } else break
                }
                else -> i++
            }
        }
        return if (minX.isFinite() && minY.isFinite() && maxX.isFinite() && maxY.isFinite()) {
            PathBbox(minX, minY, maxX, maxY)
        } else {
            null
        }
    }
}
