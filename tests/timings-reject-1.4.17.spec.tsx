// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { AudioProvider } from '../src/context/AudioContext';
import { MiniPlayer } from '../src/components/MiniPlayer';
import { fetchSurahAyahTimings } from '../src/lib/audioSync';
import {
  FakeAudio,
  MINSHAWI_MOSHAF,
  MINSHAWI_RECITER,
  flush,
  installAudioFetch,
  makeProbe,
} from './audio-harness';

/**
 * (1.4.17) تغطية مسار الرفض: المراجعة أثبتت سلامته بالقراءة
 * (fetchSurahAyahTimings يرجع [] عند أي خطأ) لكن بلا اختبار.
 * هنا يُثبَت بالتنفيذ: الرفض آمن في كل طبقة.
 */
describe('timings fetch-reject path is safe (1.4.17)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fetchSurahAyahTimings returns [] when fetch rejects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    await expect(fetchSurahAyahTimings(901, 2)).resolves.toEqual([]);
  });

  it('fetchSurahAyahTimings returns [] on a non-OK response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500 }) as Response)
    );
    await expect(fetchSurahAyahTimings(902, 2)).resolves.toEqual([]);
  });

  it('fetchSurahAyahTimings returns [] when the body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => {
          throw new Error('bad json');
        },
      }) as unknown as Response)
    );
    await expect(fetchSurahAyahTimings(903, 2)).resolves.toEqual([]);
  });
});

describe('timings reject - provider clears isSyncLoading, MiniPlayer hides the line', () => {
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

  it('timings reject: loading clears, playback continues on weights, no loading line', async () => {
    vi.stubGlobal('fetch', installAudioFetch({ timingsReject: true }));
    const { holder, Probe } = makeProbe();
    render(
      <AudioProvider>
        <Probe />
        <MiniPlayer />
      </AudioProvider>
    );

    await act(async () => {
      await holder.current!.playSurahFromReciter(
        MINSHAWI_RECITER,
        MINSHAWI_MOSHAF,
        2,
        'البقرة'
      );
    });
    await flush();
    await waitFor(() => {
      expect(holder.current!.isSyncLoading).toBe(false);
    });
    // Timings are ready-empty; the weights fallback loaded instead.
    expect(holder.current!.currentSurahAyahCount).toBe(3);
    expect(holder.current!.isPlaying).toBe(true);
    expect(screen.queryByText(/جارٍ تحميل توقيتات الآيات/)).toBeNull();
  });

  it('both sync sources reject: loading still clears, no line, audio still plays', async () => {
    vi.stubGlobal(
      'fetch',
      installAudioFetch({ timingsReject: true, surahReject: true })
    );
    const { holder, Probe } = makeProbe();
    render(
      <AudioProvider>
        <Probe />
        <MiniPlayer />
      </AudioProvider>
    );

    await act(async () => {
      await holder.current!.playSurahFromReciter(
        MINSHAWI_RECITER,
        MINSHAWI_MOSHAF,
        2,
        'البقرة'
      );
    });
    await flush();
    await waitFor(() => {
      expect(holder.current!.isSyncLoading).toBe(false);
    });
    expect(holder.current!.isPlaying).toBe(true);
    expect(screen.queryByText(/جارٍ تحميل توقيتات الآيات/)).toBeNull();
  });
});
