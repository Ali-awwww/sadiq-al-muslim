// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import {
  FakeAudio,
  installAudioFetch,
  makeProbe,
  microFlush,
  renderProvider,
} from './audio-harness';
import { MINSHAWI_MOSHAF, MINSHAWI_RECITER } from './audio-harness';

/**
 * N1 (1.4.16) — probe, by execution, of the timeupdate sleep guard:
 * onTimeUpdate checks the minutes sleep timer FIRST (AudioContext
 * ~L876) and the timer shifts on pause (item 164). The v1.4.15
 * reviewer could not reproduce a concrete defect; this probe drives
 * the REAL provider + the real handler logic (FakeAudio events,
 * fake timers) through the three suspicious paths.
 *
 * Verdict (see build report): NOT REPRODUCED — no fix.
 * - Sleep expiry stops playback, clears the timer, and does NOT let
 *   a repeat loop through (sleep wins over repeat, by design).
 * - A user pause shifts the deadline by the paused duration (164),
 *   exactly as designed.
 * - A repeat-gap pause shifts the deadline by at most the gap (≤10s):
 *   the same 164 mechanism as a user pause (the timer does not count
 *   while paused, and the audio is silent during the gap). Overshoot
 *   is bounded by gapSeconds and is not a missed stop — the timer
 *   still fires. Not fixed deliberately.
 */
describe('N1 probe - timeupdate sleep guard (no defect)', () => {
  const SLEEP_KEY = 'sadiq_sleep_timer_v1';

  beforeEach(() => {
    FakeAudio.instances.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('fetch', installAudioFetch());
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function startPlaying(holder: { current: import('../src/context/AudioContext').AudioContextValue | null }) {
    await act(async () => {
      await holder.current!.playSurahFromReciter(MINSHAWI_RECITER, MINSHAWI_MOSHAF, 2, 'البقرة');
    });
    await microFlush();
    const audio = FakeAudio.instances[FakeAudio.instances.length - 1];
    await act(async () => {
      audio.dispatch('loadedmetadata');
      audio.dispatch('canplay');
    });
    await microFlush();
    expect(holder.current!.currentSurahAyahCount).toBe(3);
    expect(holder.current!.isPlaying).toBe(true);
    return audio;
  }

  it('sleep expiry stops playback, clears the timer, and lets no repeat loop through', async () => {
    const endsAt = Date.now() + 5_000;
    window.localStorage.setItem(SLEEP_KEY, String(endsAt));
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    expect(holder.current!.sleepTimerEndsAt).toBe(endsAt);

    const audio = await startPlaying(holder);

    // Arm a live repeat that WOULD loop at the range end.
    act(() => {
      holder.current!.setRepeat({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 3,
        count: 3,
        gapSeconds: 0,
      });
    });
    expect(holder.current!.repeatSettings).not.toBeNull();

    // Before the deadline a timeupdate at the range end loops once
    // (sleep not expired yet — the loop is legitimate).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
    });
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('timeupdate');
    });
    await microFlush();
    expect(holder.current!.repeatPlaysDone).toBe(1);
    expect(holder.current!.isPlaying).toBe(true);

    // Past the deadline the sleep guard stops playback — and no
    // further loop happens (a paused element fires no timeupdate
    // in a real browser, so none is dispatched here either).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    await microFlush();

    expect(holder.current!.isPlaying).toBe(false);
    expect(holder.current!.sleepTimerEndsAt).toBeNull();
    expect(holder.current!.repeatPlaysDone).toBe(1);
    // Repeat stays armed (by design): resuming continues it.
    expect(holder.current!.repeatSettings).not.toBeNull();
  });

  it('a user pause shifts the deadline by the paused duration (item 164)', async () => {
    const endsAt = Date.now() + 300_000;
    window.localStorage.setItem(SLEEP_KEY, String(endsAt));
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startPlaying(holder);

    act(() => {
      audio.dispatch('pause');
    });
    await microFlush();
    expect(holder.current!.isPlaying).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    // Still paused: the timer must NOT have fired while paused.
    expect(holder.current!.sleepTimerEndsAt).toBe(endsAt);

    act(() => {
      audio.dispatch('play');
    });
    await microFlush();
    expect(holder.current!.isPlaying).toBe(true);
    // Shifted forward by (about) the 60s pause.
    const shifted = holder.current!.sleepTimerEndsAt!;
    expect(shifted - endsAt).toBeGreaterThanOrEqual(59_000);
    expect(shifted - endsAt).toBeLessThanOrEqual(61_000);
  });

  it('a repeat-gap pause shifts the deadline by at most the gap (164-consistent)', async () => {
    const endsAt = Date.now() + 300_000;
    window.localStorage.setItem(SLEEP_KEY, String(endsAt));
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startPlaying(holder);

    // Repeat with a 10s silence gap: reaching the range end pauses
    // the audio internally for the gap, then resumes.
    act(() => {
      holder.current!.setRepeat({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 3,
        count: 3,
        gapSeconds: 10,
      });
    });
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('timeupdate');
    });
    await microFlush();
    expect(holder.current!.repeatPlaysDone).toBe(1);
    expect(holder.current!.isPlaying).toBe(false);

    // The gap elapses: playback resumes and the deadline moved by
    // (about) the gap — the timer never misses, it fires ≤10s late.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    await microFlush();
    expect(holder.current!.isPlaying).toBe(true);
    const shifted = holder.current!.sleepTimerEndsAt!;
    expect(shifted - endsAt).toBeGreaterThanOrEqual(9_000);
    expect(shifted - endsAt).toBeLessThanOrEqual(11_000);
  });
});
