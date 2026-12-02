import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AYAT_TIMINGS_TIMEOUT_MS,
  buildSurahWeightEntries,
  fetchSurahAyahTimings,
  getSeekTimeSecondsForAyah,
} from '../src/lib/audioSync';

describe('157 - ayah-timings fetch has a 30s timeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('resolves [] (ready-empty) when the timings request hangs past 30s', async () => {
    // A fetch that never settles but honours AbortSignal, like a real one.
    const hangingFetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        })
    );
    vi.stubGlobal('fetch', hangingFetch);

    const pending = fetchSurahAyahTimings(1, 2);
    // Not settled before the timeout.
    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(AYAT_TIMINGS_TIMEOUT_MS - 1000);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toEqual([]);
    expect(settled).toBe(true);
    expect(hangingFetch).toHaveBeenCalledTimes(1);
    // The request carried an abort signal (the timeout mechanism itself).
    expect(
      (hangingFetch.mock.calls[0][1] as RequestInit | undefined)?.signal
    ).toBeInstanceOf(AbortSignal);
  });

  it('still returns normalized timings on a fast successful fetch', async () => {
    const payload = [
      { ayah: 0, start_time: 0, end_time: 4852 },
      { ayah: 1, start_time: 4852, end_time: 12792 },
      { ayah: 2, start_time: 12792, end_time: 21500 },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => payload }) as Response)
    );

    await expect(fetchSurahAyahTimings(1, 2)).resolves.toHaveLength(3);
  });

  it('weight fallback applies immediately with ready-empty timings', () => {
    // tryApplyPendingSeek refuses while timings are "not ready"; once the
    // fetch resolves [] (timeout or failure) timings are ready-empty and
    // the weight fallback must produce a seek time instead of null.
    const weights = buildSurahWeightEntries([
      { number: 8, numberInSurah: 1, text: 'الم' },
      { number: 9, numberInSurah: 2, text: 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ فِيهِ هُدًى لِّلْمُتَّقِينَ' },
      { number: 10, numberInSurah: 3, text: 'ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ وَمِمَّا رَزَقْنَٰهُمْ يُنفِقُونَ' },
    ]);

    const seekSec = getSeekTimeSecondsForAyah({
      surahNumber: 2,
      ayahNumberInSurah: 3,
      timings: [],
      durationSeconds: 100,
      weights,
    });

    expect(seekSec).not.toBeNull();
    expect(seekSec!).toBeGreaterThan(20);
    expect(seekSec!).toBeLessThan(80);
  });
});
