package com.sadiqalmuslim.data.util

import com.sadiqalmuslim.data.model.Ayah
import com.sadiqalmuslim.data.model.AyahTimingSegment
import com.sadiqalmuslim.data.model.QuranMeta
import kotlin.math.max
import kotlin.math.min

data class AyahLocation(
    val globalAyahNumber: Int,
    val surahNumber: Int,
    val ayahNumberInSurah: Int,
    val page: Int,
)

data class SurahWeightEntry(
    val globalNumber: Int,
    val ayahNumberInSurah: Int,
    val endRatio: Double,
)

object AudioSyncUtils {
    fun getSurahStartGlobalAyah(meta: QuranMeta?, surahNumber: Int): Int {
        val safe = surahNumber.coerceIn(1, 114)
        val refs = meta?.surahs?.references
        if (refs.isNullOrEmpty()) return if (safe == 1) 1 else if (safe == 2) 8 else 1
        var offset = 1
        for (s in refs) {
            if (s.number < safe) offset += s.numberOfAyahs
        }
        return offset
    }

    fun toGlobalAyahNumber(meta: QuranMeta?, surahNumber: Int, ayahNumberInSurah: Int): Int {
        val safeSurah = surahNumber.coerceIn(1, 114)
        val safeAyah = ayahNumberInSurah.coerceAtLeast(1)
        val refs = meta?.surahs?.references
        if (refs.isNullOrEmpty()) {
            return if (safeSurah == 1) safeAyah.coerceAtMost(7) else (7 + safeAyah).coerceAtLeast(1)
        }
        val ref = refs.firstOrNull { it.number == safeSurah }
        val clamped = if (ref != null) safeAyah.coerceAtMost(ref.numberOfAyahs) else safeAyah
        return (getSurahStartGlobalAyah(meta, safeSurah) + clamped - 1).coerceIn(1, 6236)
    }

    fun fromGlobalAyahNumber(meta: QuranMeta?, globalAyahNumber: Int): Pair<Int, Int>? {
        val refs = meta?.surahs?.references?.sortedBy { it.number } ?: return null
        if (refs.isEmpty() || globalAyahNumber < 1) return null
        var remaining = globalAyahNumber.coerceIn(1, 6236)
        for (s in refs) {
            if (remaining <= s.numberOfAyahs) {
                return s.number to remaining
            }
            remaining -= s.numberOfAyahs
        }
        val last = refs.last()
        return last.number to last.numberOfAyahs
    }

    fun getLocationForGlobalAyah(meta: QuranMeta?, globalAyahNumber: Int?): AyahLocation? {
        if (meta == null || globalAyahNumber == null) return null
        val (surah, ayah) = fromGlobalAyahNumber(meta, globalAyahNumber) ?: return null
        val page = ArabicUtils.resolvePageFromMeta(meta.pages.references, surah, ayah)
        return AyahLocation(
            globalAyahNumber = toGlobalAyahNumber(meta, surah, ayah),
            surahNumber = surah,
            ayahNumberInSurah = ayah,
            page = page,
        )
    }

    fun getFirstAyahForPage(meta: QuranMeta?, page: Int): AyahLocation {
        val safePage = page.coerceIn(1, 604)
        val ref = meta?.pages?.references?.getOrNull(safePage - 1)
        return if (ref == null) {
            val s = if (safePage == 1) 1 else 2
            AyahLocation(toGlobalAyahNumber(meta, s, 1), s, 1, safePage)
        } else {
            AyahLocation(toGlobalAyahNumber(meta, ref.surah, ref.ayah), ref.surah, ref.ayah, safePage)
        }
    }

    fun buildWeights(ayahs: List<Ayah>): List<SurahWeightEntry> {
        if (ayahs.isEmpty()) return emptyList()
        val weights = ayahs.map { max(12, it.text.length) }
        val total = weights.sum().toDouble().coerceAtLeast(1.0)
        var cumulative = 0.0
        return ayahs.mapIndexed { idx, ayah ->
            cumulative += weights[idx]
            SurahWeightEntry(ayah.number, ayah.numberInSurah, cumulative / total)
        }
    }

    fun resolveActiveAyah(
        currentTimeMs: Long,
        durationMs: Long,
        surahNumber: Int,
        timings: List<AyahTimingSegment>,
        weights: List<SurahWeightEntry>,
        firstGlobalAyahOfSurah: Int?,
    ): Pair<Int, Int>? {
        val baseGlobal = firstGlobalAyahOfSurah ?: weights.firstOrNull()?.globalNumber
        val positive = timings.filter { it.ayah >= 1 }
        if (positive.isNotEmpty() && baseGlobal != null) {
            if (currentTimeMs < positive.first().startTimeMs) {
                val a = positive.first().ayah
                return a to (baseGlobal + a - 1)
            }
            var matched = positive.first()
            for (seg in positive) {
                if (currentTimeMs >= seg.startTimeMs) matched = seg else break
            }
            return matched.ayah to (baseGlobal + matched.ayah - 1)
        }
        if (weights.isEmpty() || durationMs <= 0L) return null
        val introOffsetMs = if (surahNumber != 1 && surahNumber != 9) {
            min(2500.0, durationMs * 0.05)
        } else {
            0.0
        }
        val elapsed = max(0.0, currentTimeMs - introOffsetMs)
        val effDuration = max(1.0, durationMs - introOffsetMs)
        val ratio = min(1.0, elapsed / effDuration)
        val entry = weights.firstOrNull { ratio <= it.endRatio } ?: weights.last()
        return entry.ayahNumberInSurah to entry.globalNumber
    }

    fun getSeekTimeMsForAyah(
        surahNumber: Int,
        ayahNumberInSurah: Int,
        timings: List<AyahTimingSegment>,
        durationMs: Long,
        weights: List<SurahWeightEntry>,
    ): Long? {
        if (ayahNumberInSurah <= 1) return 0L
        val seg = timings.firstOrNull { it.ayah == ayahNumberInSurah }
        if (seg != null) {
            return if (durationMs > 0) seg.startTimeMs.coerceIn(0L, (durationMs - 100L).coerceAtLeast(0L))
            else seg.startTimeMs.coerceAtLeast(0L)
        }
        if (weights.isNotEmpty() && durationMs > 0L) {
            val idx = weights.indexOfFirst { it.ayahNumberInSurah == ayahNumberInSurah }
            if (idx >= 0) {
                val startRatio = if (idx == 0) 0.0 else weights[idx - 1].endRatio
                val introMs = if (surahNumber != 1 && surahNumber != 9) min(2500.0, durationMs * 0.05) else 0.0
                val eff = max(1.0, durationMs - introMs)
                return (introMs + startRatio * eff).toLong().coerceIn(0L, (durationMs - 100L).coerceAtLeast(0L))
            }
        }
        return null
    }
}
