// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { AudioProvider } from '../src/context/AudioContext';
import { MiniPlayer } from '../src/components/MiniPlayer';
import {
  FakeAudio,
  SURAH2_TIMINGS,
  deferredResponse,
  flush,
  installAudioFetch,
  makeProbe,
} from './audio-harness';
import { MINSHAWI_MOSHAF, MINSHAWI_RECITER } from './audio-harness';

/**
 * 5 (1.4.16) — visible progress while ayah timings are being fetched.
 * The 30s ceiling (TIMINGS_FETCH_TIMEOUT_MS) is NOT shortened: on a
 * slow E/2G connection a shorter timeout would break the user. Instead
 * the MiniPlayer shows «جارٍ تحميل توقيتات الآيات…» while the fetch
 * is in flight, so the wait is legible.
 */
describe('timings progress - visible loading state (1.4.16)', () => {
  beforeEach(() => {
    FakeAudio.instances.length = 0;
    vi.stubGlobal('Audio', FakeAudio);
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the timings loading line while the fetch hangs, then hides it', async () => {
    const deferred = deferredResponse();
    vi.stubGlobal('fetch', installAudioFetch({ timingsDeferred: deferred }));
    const { holder, Probe } = makeProbe();
    render(
      <AudioProvider>
        <Probe />
        <MiniPlayer />
      </AudioProvider>
    );

    await act(async () => {
      await holder.current!.playSurahFromReciter(MINSHAWI_RECITER, MINSHAWI_MOSHAF, 2, 'البقرة');
    });
    await flush();

    // Audio is playing but the timings fetch is still open.
    expect(holder.current!.isSyncLoading).toBe(true);
    expect(holder.current!.isPlaying).toBe(true);
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('جارٍ تحميل توقيتات الآيات');
    });

    // The timings arrive: the line disappears, sync data is ready.
    await act(async () => {
      deferred.resolve(
        new Response(JSON.stringify(SURAH2_TIMINGS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    });
    await flush();
    await waitFor(() => {
      expect(holder.current!.isSyncLoading).toBe(false);
    });
    expect(screen.queryByText(/جارٍ تحميل توقيتات الآيات/)).toBeNull();
  });

  it('does not show the line once sync data is already loaded', async () => {
    vi.stubGlobal('fetch', installAudioFetch());
    const { holder, Probe } = makeProbe();
    render(
      <AudioProvider>
        <Probe />
        <MiniPlayer />
      </AudioProvider>
    );

    await act(async () => {
      await holder.current!.playSurahFromReciter(MINSHAWI_RECITER, MINSHAWI_MOSHAF, 2, 'البقرة');
    });
    await flush();
    await waitFor(() => {
      expect(holder.current!.isSyncLoading).toBe(false);
    });
    expect(screen.queryByText(/جارٍ تحميل توقيتات الآيات/)).toBeNull();
    expect(screen.getByText(/البقرة/)).toBeTruthy();
  });
});
