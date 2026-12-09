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

/**
 * N3 (REVIEW-1.4.17) — RED first: a 'loop' repeat outcome must be
 * cleared in onEnded's stop-sleep branch, exactly as 'exhausted' is
 * (N2, 1.4.16). Otherwise the loop-armed repeat survives a sleep stop
 * the user asked for and resumes afterwards.
 *
 * NOTE: this deliberately supersedes the second test in
 * n2-sleep-repeat-1.4.16.spec.tsx ("a live repeat survives the sleep
 * stop"), which encoded the pre-N3 behaviour; that test is updated
 * in this cycle to the new expectation.
 */
describe('N3 - loop repeat cleared on sleep stop at surah end', () => {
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

  it('sleep stop clears a live (loop) repeat instead of leaving it armed', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startSurah2(holder);

    // Repeat count 3, no loop done yet: at the end the outcome is 'loop'.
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

    act(() => {
      holder.current!.setSleepEndOfSurah(true);
    });
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('ended');
    });
    await flush();

    // Playback stopped by sleep…
    expect(holder.current!.isPlaying).toBe(false);
    expect(holder.current!.sleepEndOfSurah).toBe(false);
    // …and the loop repeat is cleared, not left armed.
    expect(holder.current!.repeatSettings).toBeNull();
    expect(holder.current!.repeatPlaysDone).toBe(0);
  });

  it('a normal end-of-surah stop (no sleep) does NOT clear a live repeat', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startSurah2(holder);

    act(() => {
      holder.current!.setRepeat({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 3,
        count: 3,
        gapSeconds: 0,
      });
    });

    // No sleep armed: the surah ends and the repeat loops as intended.
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('ended');
    });
    await flush();

    expect(holder.current!.repeatSettings).not.toBeNull();
    expect(holder.current!.repeatPlaysDone).toBe(1);
    expect(holder.current!.isPlaying).toBe(true);
  });
});
