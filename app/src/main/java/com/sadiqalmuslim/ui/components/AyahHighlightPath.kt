package com.sadiqalmuslim.ui.components

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import com.sadiqalmuslim.data.util.SvgRect
import com.sadiqalmuslim.data.util.SvgViewBox
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

private data class PxRect(
    val left: Float,
    val top: Float,
    val right: Float,
    val bottom: Float,
)

/**
 * Converts a list of per-line SVG hit/highlight rectangles into one or more seamless,
 * closed [Path] silhouettes with rounded outer AND inner corners.
 *
 * Adjacent rows of a multi-line ayah are merged with zero internal seams or overlapping alpha,
 * producing an editorial highlighter ribbon matching modern Mushaf apps.
 */
fun buildUnifiedAyahHighlightPaths(
    rects: List<SvgRect>,
    viewBox: SvgViewBox,
    drawLeft: Float,
    drawTop: Float,
    fitScale: Float,
    cornerRadiusPx: Float,
    horizontalPadPx: Float = 0f,
    verticalTrimPx: Float = 0f,
): List<Path> {
    if (rects.isEmpty() || fitScale <= 0f) return emptyList()

    val pxRects = rects
        .map { r ->
            PxRect(
                left = drawLeft + (r.left - viewBox.minX) * fitScale - horizontalPadPx,
                top = drawTop + (r.top - viewBox.minY) * fitScale,
                right = drawLeft + (r.right - viewBox.minX) * fitScale + horizontalPadPx,
                bottom = drawTop + (r.bottom - viewBox.minY) * fitScale,
            )
        }
        .filter { it.right - it.left > 1f && it.bottom - it.top > 1f }
        .sortedBy { it.top }

    if (pxRects.isEmpty()) return emptyList()

    // Group vertically touching & horizontally overlapping lines into connected bands
    val bands = ArrayList<MutableList<PxRect>>()
    for (rect in pxRects) {
        val currentBand = bands.lastOrNull()
        val prev = currentBand?.lastOrNull()
        val touchesVertically = prev != null && rect.top <= prev.bottom + 2.5f
        val overlapsHorizontally = prev != null &&
            max(prev.left, rect.left) < min(prev.right, rect.right) + 2f
        if (currentBand != null && touchesVertically && overlapsHorizontally) {
            currentBand.add(rect)
        } else {
            bands.add(mutableListOf(rect))
        }
    }

    return bands.mapNotNull { band ->
        buildBandContourPath(
            rows = band,
            cornerRadiusPx = cornerRadiusPx,
            verticalTrimPx = verticalTrimPx,
        )
    }
}

private fun buildBandContourPath(
    rows: List<PxRect>,
    cornerRadiusPx: Float,
    verticalTrimPx: Float,
): Path? {
    if (rows.isEmpty()) return null
    val n = rows.size

    // Snap vertical seam coordinates so adjacent rows share exact boundary Y values
    val ys = FloatArray(n + 1)
    ys[0] = rows[0].top + verticalTrimPx
    for (i in 1 until n) {
        ys[i] = (rows[i - 1].bottom + rows[i].top) / 2f
    }
    ys[n] = rows[n - 1].bottom - verticalTrimPx
    if (ys[n] - ys[0] <= 2f) return null

    // Lightly snap nearly-aligned side edges to avoid tiny micro-steps on stacked lines
    val lefts = FloatArray(n) { rows[it].left }
    val rights = FloatArray(n) { rows[it].right }
    for (i in 1 until n) {
        if (abs(lefts[i] - lefts[i - 1]) < 3f) {
            val snapped = min(lefts[i], lefts[i - 1])
            lefts[i - 1] = snapped
            lefts[i] = snapped
        }
        if (abs(rights[i] - rights[i - 1]) < 3f) {
            val snapped = max(rights[i], rights[i - 1])
            rights[i - 1] = snapped
            rights[i] = snapped
        }
    }

    // Walk clockwise around the rectilinear outer perimeter
    val raw = ArrayList<Offset>(n * 4 + 2)
    raw.add(Offset(lefts[0], ys[0]))
    raw.add(Offset(rights[0], ys[0]))
    for (i in 0 until n) {
        raw.add(Offset(rights[i], ys[i + 1]))
        if (i < n - 1 && abs(rights[i + 1] - rights[i]) > 0.5f) {
            raw.add(Offset(rights[i + 1], ys[i + 1]))
        }
    }
    raw.add(Offset(lefts[n - 1], ys[n]))
    for (i in n - 1 downTo 0) {
        raw.add(Offset(lefts[i], ys[i]))
        if (i > 0 && abs(lefts[i - 1] - lefts[i]) > 0.5f) {
            raw.add(Offset(lefts[i - 1], ys[i]))
        }
    }

    val cleaned = simplifyOrthogonalPolygon(raw)
    if (cleaned.size < 3) return null

    val path = Path()
    val count = cleaned.size
    for (i in 0 until count) {
        val prev = cleaned[(i - 1 + count) % count]
        val curr = cleaned[i]
        val next = cleaned[(i + 1) % count]

        val dxIn = curr.x - prev.x
        val dyIn = curr.y - prev.y
        val lenIn = hypot(dxIn, dyIn)

        val dxOut = next.x - curr.x
        val dyOut = next.y - curr.y
        val lenOut = hypot(dxOut, dyOut)

        if (lenIn < 0.01f || lenOut < 0.01f) continue

        val radius = minOf(cornerRadiusPx, lenIn * 0.46f, lenOut * 0.46f)
        val startX = curr.x - (dxIn / lenIn) * radius
        val startY = curr.y - (dyIn / lenIn) * radius
        val endX = curr.x + (dxOut / lenOut) * radius
        val endY = curr.y + (dyOut / lenOut) * radius

        if (i == 0) {
            path.moveTo(startX, startY)
        } else {
            path.lineTo(startX, startY)
        }
        path.quadraticTo(curr.x, curr.y, endX, endY)
    }
    path.close()
    return path
}

private fun simplifyOrthogonalPolygon(points: List<Offset>): List<Offset> {
    if (points.size < 3) return points

    // Remove consecutive near-duplicate vertices
    val dedup = ArrayList<Offset>(points.size)
    for (pt in points) {
        val last = dedup.lastOrNull()
        if (last == null || hypot(pt.x - last.x, pt.y - last.y) > 0.5f) {
            dedup.add(pt)
        }
    }
    if (dedup.size > 1 && hypot(dedup.first().x - dedup.last().x, dedup.first().y - dedup.last().y) <= 0.5f) {
        dedup.removeAt(dedup.lastIndex)
    }
    if (dedup.size < 3) return dedup

    // Iteratively drop collinear midpoints so straight vertical/horizontal runs stay razor clean
    var current = dedup
    var changed = true
    while (changed && current.size >= 3) {
        changed = false
        val nextList = ArrayList<Offset>(current.size)
        val sz = current.size
        for (i in 0 until sz) {
            val prev = current[(i - 1 + sz) % sz]
            val curr = current[i]
            val next = current[(i + 1) % sz]
            val sameX = abs(prev.x - curr.x) <= 0.5f && abs(curr.x - next.x) <= 0.5f
            val sameY = abs(prev.y - curr.y) <= 0.5f && abs(curr.y - next.y) <= 0.5f
            if (sameX || sameY) {
                changed = true
            } else {
                nextList.add(curr)
            }
        }
        current = nextList
    }
    return current
}
