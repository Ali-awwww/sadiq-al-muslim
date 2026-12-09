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
 * N2 (1.4.16) — reproduce first: an exhausted finite repeat is never
 * cleared when sleep-at-end-of-surah stops playback.
 *
 * Exact stale state: repeat count 2, one loop already done (playsDone 1),
 * sleep-at-end-of-surah ON, surah ends again → repeatOutcome is
 * 'exhausted', decideOnEnded is 'stop-sleep', and the onEnded handler
 * returns early WITHOUT calling handleRepeatCheck — so the repeat stays
 * armed with stale playsDone (MiniPlayer still shows it as active).
 * The fix must clear it in the stop-sleep branch.
 */
describe('N2 - exhausted repeat cleared on sleep stop at surah end', () => {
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

  it('clears the exhausted repeat when sleep stops playback at the end', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startSurah2(holder);

    // Arm a finite repeat: surah 2, ayahs 1..3, count 2.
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
    expect(holder.current!.repeatPlaysDone).toBe(0);

    // First loop: reach the range end via timeupdate → repeat loops once.
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('timeupdate');
    });
    await flush();
    expect(holder.current!.repeatPlaysDone).toBe(1);
    expect(holder.current!.repeatSettings).not.toBeNull();
    expect(holder.current!.isPlaying).toBe(true);

    // Sleep at end of surah ON, then the surah ends again: the repeat
    // is now exhausted (2 of 2 plays done) AND sleep stops playback.
    act(() => {
      holder.current!.setSleepEndOfSurah(true);
    });
    expect(holder.current!.sleepEndOfSurah).toBe(true);
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('ended');
    });
    await flush();

    // Playback stopped by sleep…
    expect(holder.current!.isPlaying).toBe(false);
    expect(holder.current!.sleepEndOfSurah).toBe(false);
    // …and the exhausted repeat is cleared instead of staying armed
    // with stale playsDone.
    expect(holder.current!.repeatSettings).toBeNull();
    expect(holder.current!.repeatPlaysDone).toBe(0);
  });

  // (1.4.18 N3 — SUPERSEDES the old expectation below: a live repeat
  // no longer survives a sleep stop; the stop-sleep branch now clears
  // 'loop' exactly like 'exhausted', so resuming does NOT continue it.)
  it('a live (non-exhausted) repeat is cleared by the sleep stop (N3, 1.4.18)', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startSurah2(holder);

    // Repeat count 3, no loop done yet: at the end the outcome is 'loop',
    // so sleep stops playback and the repeat itself is cleared too.
    act(() => {
      holder.current!.setRepeat({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 3,
        count: 3,
        gapSeconds: 0,
      });
    });
    act(() => {
      holder.current!.setSleepEndOfSurah(true);
    });
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('ended');
    });
    await flush();

    expect(holder.current!.isPlaying).toBe(false);
    // N3: loop cleared — the sleep stop leaves no repeat armed.
    expect(holder.current!.repeatSettings).toBeNull();
    expect(holder.current!.repeatPlaysDone).toBe(0);
  });
});
