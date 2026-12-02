import { describe, expect, it } from 'vitest';
import {
  getSeekTimeSecondsForAyah,
  getSurahIntroOffsetSeconds,
  resolveActiveAyahFromTime,
  type AyahTimingSegment,
  type SurahWeightEntry,
} from '../src/lib/audioSync';

/**
 * 185 - regression test ONLY (preventive): surah transitions must not
 * skip the first ayah after the Basmala. Live bug documented at
 * Quran for Android (Nov 2026): after the Basmala, playback jumped
 * straight to ayah 2. There is no skip path in this code today —
 * the test is the deliverable and guards the transition forever.
 */

const TIMINGS_SURAH_2: AyahTimingSegment[] = [
  { ayah: 0, startTimeMs: 0, endTimeMs: 2600 },
  { ayah: 1, startTimeMs: 2600, endTimeMs: 9100 },
  { ayah: 2, startTimeMs: 9100, endTimeMs: 15400 },
  { ayah: 3, startTimeMs: 15400, endTimeMs: 22000 },
];

const WEIGHTS_SURAH_2: SurahWeightEntry[] = [
  { ayahNumberInSurah: 1, globalNumber: 8, endRatio: 0.02 },
  { ayahNumberInSurah: 2, globalNumber: 9, endRatio: 0.05 },
  { ayahNumberInSurah: 3, globalNumber: 10, endRatio: 0.08 },
];

describe('185 - first ayah after the Basmala is never skipped', () => {
  it('seeking to ayah 1 starts at 0s (Basmala preserved), for every surah', () => {
    for (const surahNumber of [1, 2, 9, 18, 114]) {
      expect(
        getSeekTimeSecondsForAyah({
          surahNumber,
          ayahNumberInSurah: 1,
          timings: TIMINGS_SURAH_2,
          durationSeconds: 3600,
          weights: WEIGHTS_SURAH_2,
        })
      ).toBe(0);
    }
  });

  it('seeking to ayah 1 with only timings still starts at 0s', () => {
    expect(
      getSeekTimeSecondsForAyah({
        surahNumber: 2,
        ayahNumberInSurah: 1,
        timings: TIMINGS_SURAH_2,
        durationSeconds: 3600,
      })
    ).toBe(0);
  });

  it('seeking to ayah 2 does NOT land before ayah 1 ends', () => {
    const t = getSeekTimeSecondsForAyah({
      surahNumber: 2,
      ayahNumberInSurah: 2,
      timings: TIMINGS_SURAH_2,
      durationSeconds: 3600,
    });
    expect(t).not.toBeNull();
    expect(t!).toBeCloseTo(9.1, 6);
  });

  it('during the Basmala intro the active ayah is 1, not 2', () => {
    // Timings: ayah 1 (Al-Fatiha-style first ayah) starts at 2.6s;
    // at 0.5s the reciter is still on the Basmala (segment ayah 0).
    const active = resolveActiveAyahFromTime({
      currentTimeSeconds: 0.5,
      durationSeconds: 3600,
      surahNumber: 2,
      timings: TIMINGS_SURAH_2,
      firstGlobalAyahOfSurah: 8,
    });
    expect(active).not.toBeNull();
    expect(active!.ayahNumberInSurah).toBe(1);
    expect(active!.globalAyahNumber).toBe(8);
  });

  it('surah 1 (no Basmala segment) and surah 9 (no Basmala) have zero intro offset', () => {
    expect(getSurahIntroOffsetSeconds(1, 300)).toBe(0);
    expect(getSurahIntroOffsetSeconds(9, 300)).toBe(0);
    expect(getSurahIntroOffsetSeconds(2, 300)).toBeGreaterThan(0);
  });

  it('weights fallback: ayah 1 seeks to 0, ayah 2 respects the intro offset', () => {
    expect(
      getSeekTimeSecondsForAyah({
        surahNumber: 2,
        ayahNumberInSurah: 1,
        durationSeconds: 300,
        weights: WEIGHTS_SURAH_2,
      })
    ).toBe(0);
    const t2 = getSeekTimeSecondsForAyah({
      surahNumber: 2,
      ayahNumberInSurah: 2,
      durationSeconds: 300,
      weights: WEIGHTS_SURAH_2,
    });
    expect(t2).not.toBeNull();
    // intro 2.5s + startRatio (endRatio of ayah 1 = 0.02) * 297.5s
    expect(t2!).toBeCloseTo(2.5 + 0.02 * 297.5, 6);

    // Surah 9 has no intro: ayah 2 starts earlier, but never before 0.
    const t9 = getSeekTimeSecondsForAyah({
      surahNumber: 9,
      ayahNumberInSurah: 2,
      durationSeconds: 300,
      weights: WEIGHTS_SURAH_2,
    });
    expect(t9).not.toBeNull();
    expect(t9!).toBeCloseTo(0.02 * 300, 6);
  });

  it('weights fallback: at time 0 the active ayah is 1', () => {
    const active = resolveActiveAyahFromTime({
      currentTimeSeconds: 0,
      durationSeconds: 300,
      surahNumber: 2,
      weights: WEIGHTS_SURAH_2,
    });
    expect(active).not.toBeNull();
    expect(active!.ayahNumberInSurah).toBe(1);
  });
});
