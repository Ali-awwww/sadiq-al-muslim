// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import {
  FakeAudio,
  flush,
  installAudioFetch,
  makeProbe,
  renderProvider,
  startSurah2,
} from './audio-harness';
import { repeatCheckOutcome } from '../src/lib/audioPlayback';
import type { AyahTimingSegment } from '../src/lib/audioSync';

const TIMINGS: AyahTimingSegment[] = [
  { ayah: 1, startTimeMs: 0, endTimeMs: 10_000 },
  { ayah: 2, startTimeMs: 10_000, endTimeMs: 25_000 },
  { ayah: 3, startTimeMs: 25_000, endTimeMs: 40_000 },
];

function finiteRepeat(playsDone: number, count = 2) {
  return {
    settings: {
      surahNumber: 2,
      fromAyah: 1,
      toAyah: 3,
      count,
      gapSeconds: 0,
    },
    playsDone,
  };
}

/**
 * (1.4.17) حافة N2: repeatCheckOutcome كان يرجع 'inactive' كلما
 * تعذّر حساب حدود النطاق (بلا توقيتات ولا أوزان عند نهاية المسار)،
 * فبقي تكرار محدود مسلَّحاً في فرع إيقاف النوم. الآن: «بلا حدود
 * عند ended + تكرار محدود مسلَّح» = مستنفَد فيُلغى.
 */
describe('N2 edge - no bounds at track end (1.4.17)', () => {
  it('pure: finite repeat + no bounds + atTrackEnd -> exhausted', () => {
    expect(
      repeatCheckOutcome({
        repeat: finiteRepeat(0),
        timings: [],
        weights: [],
        durationSeconds: 0,
        currentTimeSec: 0,
        atTrackEnd: true,
      })
    ).toBe('exhausted');
  });

  it('pure: same inputs WITHOUT atTrackEnd stay inactive (data may still arrive mid-track)', () => {
    expect(
      repeatCheckOutcome({
        repeat: finiteRepeat(0),
        timings: [],
        weights: [],
        durationSeconds: 60,
        currentTimeSec: 30,
      })
    ).toBe('inactive');
    expect(
      repeatCheckOutcome({
        repeat: finiteRepeat(0),
        timings: [],
        weights: [],
        durationSeconds: 60,
        currentTimeSec: 30,
        atTrackEnd: false,
      })
    ).toBe('inactive');
  });

  it('pure: infinite repeat is untouched even at track end with no bounds', () => {
    expect(
      repeatCheckOutcome({
        repeat: finiteRepeat(5, 0),
        timings: [],
        weights: [],
        durationSeconds: 0,
        currentTimeSec: 0,
        atTrackEnd: true,
      })
    ).toBe('inactive');
  });

  it('pure: no repeat armed -> no change at track end', () => {
    expect(
      repeatCheckOutcome({
        repeat: null,
        timings: [],
        weights: [],
        durationSeconds: 0,
        currentTimeSec: 0,
        atTrackEnd: true,
      })
    ).toBe('inactive');
  });

  it('pure: with bounds, atTrackEnd does not disturb loop/exhausted', () => {
    const base = {
      timings: TIMINGS,
      weights: [],
      durationSeconds: 60,
      currentTimeSec: 60,
      atTrackEnd: true,
    };
    expect(
      repeatCheckOutcome({ ...base, repeat: finiteRepeat(0) })
    ).toBe('loop');
    expect(
      repeatCheckOutcome({ ...base, repeat: finiteRepeat(1) })
    ).toBe('exhausted');
  });
});

describe('N2 edge - provider: stop-sleep branch clears the boundless finite repeat', () => {
  beforeEach(() => {
    FakeAudio.instances.length = 0;
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('fetch', installAudioFetch());
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('finite repeat armed + no bounds at ended (duration 0) -> cleared', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startSurah2(holder);

    act(() => {
      holder.current!.setRepeat({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 3,
        count: 2,
        gapSeconds: 0,
      });
    });
    expect(holder.current!.repeatSettings).not.toBeNull();

    // No bounds at the end: the track reports no usable duration,
    // so getAyahRangeBounds returns null (the exact N2 edge).
    audio.duration = 0;
    act(() => {
      holder.current!.setSleepEndOfSurah(true);
    });
    act(() => {
      audio.dispatch('ended');
    });
    await flush();

    expect(holder.current!.isPlaying).toBe(false);
    expect(holder.current!.sleepEndOfSurah).toBe(false);
    expect(holder.current!.repeatSettings).toBeNull();
    expect(holder.current!.repeatPlaysDone).toBe(0);
  });

  it('infinite repeat untouched by the same ended-without-bounds', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startSurah2(holder);

    act(() => {
      holder.current!.setRepeat({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 3,
        count: 0,
        gapSeconds: 0,
      });
    });
    audio.duration = 0;
    act(() => {
      holder.current!.setSleepEndOfSurah(true);
    });
    act(() => {
      audio.dispatch('ended');
    });
    await flush();

    expect(holder.current!.isPlaying).toBe(false);
    expect(holder.current!.repeatSettings).not.toBeNull();
    expect(holder.current!.repeatSettings!.count).toBe(0);
  });

  it('no repeat armed -> ended with sleep just stops playback', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startSurah2(holder);

    audio.duration = 0;
    act(() => {
      holder.current!.setSleepEndOfSurah(true);
    });
    act(() => {
      audio.dispatch('ended');
    });
    await flush();

    expect(holder.current!.isPlaying).toBe(false);
    expect(holder.current!.repeatSettings).toBeNull();
  });
});
