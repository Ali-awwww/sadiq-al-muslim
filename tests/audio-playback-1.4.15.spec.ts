import { describe, expect, it } from 'vitest';
import {
  REPEAT_COUNT_OPTIONS,
  REPEAT_INFINITE_COUNT,
  decideOnEnded,
  isInfiniteRepeat,
  nextQueueIndex,
  normalizeRepeatSettings,
  parseSleepMode,
  repeatCheckOutcome,
  shiftSleepTimerEndsAt,
  shouldRepeatAgain,
} from '../src/lib/audioPlayback';
import type { AyahTimingSegment } from '../src/lib/audioSync';

describe('174 - repeat without end (∞)', () => {
  it('count 0 is the infinite sentinel, never a finite count', () => {
    expect(REPEAT_INFINITE_COUNT).toBe(0);
    expect(isInfiniteRepeat(0)).toBe(true);
    expect(isInfiniteRepeat(2)).toBe(false);
    expect(isInfiniteRepeat(10)).toBe(false);
  });

  it('normalizeRepeatSettings keeps 0 instead of clamping it to 2..10', () => {
    const settings = normalizeRepeatSettings(
      { surahNumber: 2, fromAyah: 1, toAyah: 3, count: 0, gapSeconds: 0 },
      286
    );
    expect(settings.count).toBe(0);
  });

  it('finite counts still normalize as before', () => {
    expect(
      normalizeRepeatSettings(
        { surahNumber: 2, fromAyah: 1, toAyah: 1, count: 3, gapSeconds: 0 },
        286
      ).count
    ).toBe(3);
    expect(
      normalizeRepeatSettings(
        { surahNumber: 2, fromAyah: 1, toAyah: 1, count: 99, gapSeconds: 0 },
        286
      ).count
    ).toBe(10);
  });

  it('shouldRepeatAgain never stops an infinite repeat', () => {
    expect(shouldRepeatAgain(1, 0)).toBe(true);
    expect(shouldRepeatAgain(1000, 0)).toBe(true);
  });

  it('shouldRepeatAgain stops a finite repeat exactly at its count', () => {
    expect(shouldRepeatAgain(1, 3)).toBe(true);
    expect(shouldRepeatAgain(2, 3)).toBe(true);
    expect(shouldRepeatAgain(3, 3)).toBe(false);
    expect(shouldRepeatAgain(4, 3)).toBe(false);
  });

  it('REPEAT_COUNT_OPTIONS is unchanged (the ∞ chip is separate)', () => {
    expect([...REPEAT_COUNT_OPTIONS]).toEqual([2, 3, 5, 10]);
  });
});

describe('175 - sleep timer: end-of-surah mode validation', () => {
  it('accepts only the two exact mode strings', () => {
    expect(parseSleepMode('endOfSurah')).toBe('endOfSurah');
    expect(parseSleepMode('minutes')).toBe('minutes');
  });

  it('rejects anything else (Quran Central lesson: no startup crash from a bad saved value)', () => {
    for (const bad of [
      null,
      undefined,
      '',
      'endofsurah',
      'EndOfSurah',
      'end-of-surah',
      0,
      {},
      [],
      '60',
    ]) {
      expect(parseSleepMode(bad)).toBeNull();
    }
  });
});

describe('164 - sleep timer pauses while playback is paused', () => {
  it('shifts the end instant forward by the paused duration', () => {
    expect(shiftSleepTimerEndsAt(1_000_000, 60_000)).toBe(1_060_000);
    expect(shiftSleepTimerEndsAt(1_000_000, 0)).toBe(1_000_000);
    expect(shiftSleepTimerEndsAt(1_000_000, -5_000)).toBe(1_000_000);
  });

  it('returns null when there is no timer', () => {
    expect(shiftSleepTimerEndsAt(null, 60_000)).toBeNull();
  });
});

describe('176 - repeat the whole queue', () => {
  it('advances normally inside the queue', () => {
    expect(nextQueueIndex(0, 3, false)).toBe(1);
    expect(nextQueueIndex(1, 3, true)).toBe(2);
  });

  it('stops at the last track when repeat is off', () => {
    expect(nextQueueIndex(2, 3, false)).toBe(-1);
  });

  it('wraps to the first track when repeat is on', () => {
    expect(nextQueueIndex(2, 3, true)).toBe(0);
    expect(nextQueueIndex(113, 114, true)).toBe(0);
  });

  it('returns -1 for an empty queue or an invalid index', () => {
    expect(nextQueueIndex(0, 0, true)).toBe(-1);
    expect(nextQueueIndex(-1, 3, true)).toBe(-1);
  });
});

describe('175/F1 - sleep at end of surah wins over repeat ∞ (onEnded)', () => {
  // سورة من 3 آيات: توقيتاتها تنتهي عند 40 ثانية، ومدة الملف 60.
  const timings: AyahTimingSegment[] = [
    { ayah: 1, startTimeMs: 0, endTimeMs: 10_000 },
    { ayah: 2, startTimeMs: 10_000, endTimeMs: 25_000 },
    { ayah: 3, startTimeMs: 25_000, endTimeMs: 40_000 },
  ];
  const infiniteRepeat = {
    settings: { surahNumber: 2, fromAyah: 1, toAyah: 3, count: 0, gapSeconds: 0 },
    playsDone: 1000,
  };
  const atEnd = {
    repeat: infiniteRepeat,
    timings,
    weights: [],
    durationSeconds: 60,
    currentTimeSec: 60,
  };

  it('repeat ∞ at the surah end would loop on its own', () => {
    expect(repeatCheckOutcome(atEnd)).toBe('loop');
  });

  it('repeat ∞ + sleep at end of surah → playback stops (no loop)', () => {
    expect(
      decideOnEnded({
        sleepEndOfSurah: true,
        repeatOutcome: repeatCheckOutcome(atEnd),
        nextIndex: 1,
      })
    ).toBe('stop-sleep');
  });

  it('repeat ∞ without sleep still loops at the surah end', () => {
    expect(
      decideOnEnded({
        sleepEndOfSurah: false,
        repeatOutcome: repeatCheckOutcome(atEnd),
        nextIndex: 1,
      })
    ).toBe('repeat');
  });

  it('sleep at end of surah also beats a finite repeat that would loop', () => {
    const finite = {
      ...atEnd,
      repeat: {
        settings: { surahNumber: 2, fromAyah: 1, toAyah: 3, count: 3, gapSeconds: 0 },
        playsDone: 1,
      },
    };
    expect(repeatCheckOutcome(finite)).toBe('loop');
    expect(
      decideOnEnded({ sleepEndOfSurah: true, repeatOutcome: 'loop', nextIndex: 1 })
    ).toBe('stop-sleep');
  });

  it('finite repeat exhausted at the end advances instead of looping', () => {
    const exhausted = {
      ...atEnd,
      repeat: {
        settings: { surahNumber: 2, fromAyah: 1, toAyah: 3, count: 3, gapSeconds: 0 },
        playsDone: 2,
      },
    };
    expect(repeatCheckOutcome(exhausted)).toBe('exhausted');
    expect(
      decideOnEnded({ sleepEndOfSurah: false, repeatOutcome: 'exhausted', nextIndex: 1 })
    ).toBe('next');
    expect(
      decideOnEnded({ sleepEndOfSurah: false, repeatOutcome: 'exhausted', nextIndex: -1 })
    ).toBe('stop-end');
  });

  it('no repeat armed and no next track → stops at the end', () => {
    expect(
      repeatCheckOutcome({ ...atEnd, repeat: null })
    ).toBe('inactive');
    expect(
      decideOnEnded({ sleepEndOfSurah: false, repeatOutcome: 'inactive', nextIndex: -1 })
    ).toBe('stop-end');
  });

  it('range not reached yet → no loop even with repeat ∞', () => {
    expect(repeatCheckOutcome({ ...atEnd, currentTimeSec: 30 })).toBe('inactive');
  });
});
