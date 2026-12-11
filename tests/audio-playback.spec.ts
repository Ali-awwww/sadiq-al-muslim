import { describe, expect, it } from 'vitest';
import {
  PLAYBACK_SPEEDS,
  formatSleepRemaining,
  getAyahRangeBounds,
  hasReachedRangeEnd,
  isSleepTimerExpired,
  normalizeRepeatSettings,
  parsePlaybackSpeed,
  sleepTimerEndsAtFromMinutes,
  sleepTimerRemainingMs,
} from '../src/lib/audioPlayback';
import type { AyahTimingSegment, SurahWeightEntry } from '../src/lib/audioSync';

describe('playback speed', () => {
  it('passes through every offered speed', () => {
    for (const speed of PLAYBACK_SPEEDS) {
      expect(parsePlaybackSpeed(speed)).toBe(speed);
      expect(parsePlaybackSpeed(String(speed))).toBe(speed);
    }
  });

  it('falls back to 1 for invalid values', () => {
    for (const bad of [0, 3, -1, NaN, 'fast', null, undefined, {}, []]) {
      expect(parsePlaybackSpeed(bad)).toBe(1);
    }
  });
});

describe('sleep timer', () => {
  it('returns null for null/invalid minutes', () => {
    expect(sleepTimerEndsAtFromMinutes(null)).toBeNull();
    expect(sleepTimerEndsAtFromMinutes(0)).toBeNull();
    expect(sleepTimerEndsAtFromMinutes(-5)).toBeNull();
  });

  it('computes the end instant from minutes', () => {
    expect(sleepTimerEndsAtFromMinutes(5, 1_000_000)).toBe(1_300_000);
    expect(sleepTimerEndsAtFromMinutes(60, 0)).toBe(3_600_000);
  });

  it('expiry and remaining are consistent', () => {
    expect(isSleepTimerExpired(1_000, 999)).toBe(false);
    expect(isSleepTimerExpired(1_000, 1_000)).toBe(true);
    expect(isSleepTimerExpired(null, 9_999_999)).toBe(false);
    expect(sleepTimerRemainingMs(1_000, 400)).toBe(600);
    expect(sleepTimerRemainingMs(1_000, 1_500)).toBe(0);
    expect(sleepTimerRemainingMs(null, 500)).toBe(0);
  });

  it('formats the remaining time in Arabic digits', () => {
    expect(formatSleepRemaining(14 * 60_000)).toBe('متبقٍ ١٤ دقيقة');
    expect(formatSleepRemaining(30_000)).toBe('متبقٍ دقيقة واحدة');
    expect(formatSleepRemaining(2 * 60_000)).toBe('متبقٍ دقيقتان');
    expect(formatSleepRemaining(3 * 60_000)).toBe('متبقٍ ٣ دقائق');
    expect(formatSleepRemaining(60 * 60_000)).toBe('متبقٍ ٦٠ دقيقة');
  });
});

describe('repeat settings', () => {
  it('clamps ayahs to the surah and swaps a reversed range', () => {
    expect(
      normalizeRepeatSettings(
        { surahNumber: 2, fromAyah: 300, toAyah: 5, count: 3, gapSeconds: 2 },
        286
      )
    ).toEqual({ surahNumber: 2, fromAyah: 5, toAyah: 286, count: 3, gapSeconds: 2 });
    expect(
      normalizeRepeatSettings(
        { surahNumber: 2, fromAyah: 0, toAyah: -3, count: 3, gapSeconds: 0 },
        286
      )
    ).toEqual({ surahNumber: 2, fromAyah: 1, toAyah: 1, count: 3, gapSeconds: 0 });
  });

  it('falls back to safe count/gap for off-list values', () => {
    const out = normalizeRepeatSettings(
      { surahNumber: 1, fromAyah: 1, toAyah: 2, count: 7, gapSeconds: 99 },
      7
    );
    expect(out.count).toBe(7);
    expect(out.gapSeconds).toBe(10);
  });
});

describe('ayah range bounds', () => {
  const timings: AyahTimingSegment[] = [
    { ayah: 1, startTimeMs: 0, endTimeMs: 10_000 },
    { ayah: 2, startTimeMs: 10_000, endTimeMs: 25_000 },
    { ayah: 3, startTimeMs: 25_000, endTimeMs: 40_000 },
  ];

  it('resolves a single ayah from timings', () => {
    expect(
      getAyahRangeBounds({
        surahNumber: 2,
        fromAyah: 2,
        toAyah: 2,
        timings,
        durationSeconds: 60,
      })
    ).toEqual({ startSec: 10, endSec: 25 });
  });

  it('ends a range at the file duration when it reaches the last ayah', () => {
    expect(
      getAyahRangeBounds({
        surahNumber: 2,
        fromAyah: 2,
        toAyah: 3,
        timings,
        durationSeconds: 60,
      })
    ).toEqual({ startSec: 10, endSec: 60 });
  });

  it('starts ayah 1 at 0 to preserve the Basmala', () => {
    expect(
      getAyahRangeBounds({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 1,
        timings,
        durationSeconds: 60,
      })
    ).toEqual({ startSec: 0, endSec: 10 });
  });

  it('falls back to text weights when no timings exist', () => {
    const weights: SurahWeightEntry[] = [
      { globalNumber: 1, ayahNumberInSurah: 1, endRatio: 0.5 },
      { globalNumber: 2, ayahNumberInSurah: 2, endRatio: 1 },
    ];
    const bounds = getAyahRangeBounds({
      surahNumber: 1,
      fromAyah: 2,
      toAyah: 2,
      weights,
      durationSeconds: 100,
    });
    expect(bounds).not.toBeNull();
    expect(bounds!.startSec).toBeGreaterThan(0);
    expect(bounds!.endSec).toBe(100);
  });

  it('returns null without timings, weights, or duration', () => {
    expect(
      getAyahRangeBounds({ surahNumber: 2, fromAyah: 1, toAyah: 2, durationSeconds: 60 })
    ).toBeNull();
    expect(
      getAyahRangeBounds({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 2,
        timings,
        durationSeconds: 0,
      })
    ).toBeNull();
  });

  it('detects the range end with a small tolerance', () => {
    expect(hasReachedRangeEnd(24.9, 25)).toBe(false);
    expect(hasReachedRangeEnd(24.96, 25)).toBe(true);
    expect(hasReachedRangeEnd(30, 25)).toBe(true);
  });
});
