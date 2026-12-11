// @vitest-environment jsdom
/**
 * الجولة ٣ — بنود الموثوقية لملفات الصوت/التخزين/التذكيرات:
 * 2-1 تنبيه فشل الحفظ، 3-7 توقف البث، 3-8 Wake Lock،
 * 3-9 التذكيرات الأصلية، 3-10 شكل localStorage، 3-13 Object URL،
 * 3-14 مؤقت النوم أثناء التوقف، 3-18 حقول التكرار،
 * 3-19 AbortError وفاصل التكرار، 4-7/4-14 شريط التقدم والرقائق.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderHook, screen } from '@testing-library/react';

const cachedUrl = vi.hoisted(() => ({
  impl: async (_url: string): Promise<string | null> => null,
}));
vi.mock('../src/lib/cache', () => ({
  getCachedAudioObjectUrl: (url: string) => cachedUrl.impl(url),
  // api.ts/audioSync.ts يستوردانهما — بلا كاش في هذه الاختبارات.
  idbGet: async () => null,
  idbSet: async () => {},
}));

import {
  STORAGE_SAVE_FAILED_EVENT,
  notifyStorageSaveFailed,
  useLocalStorage,
} from '../src/hooks/useLocalStorage';
import { useWakeLock } from '../src/hooks/useWakeLock';
import {
  scheduleEveningNudge,
  syncWirdReminder,
} from '../src/lib/nativeReminders';
import { MiniPlayer } from '../src/components/MiniPlayer';
import {
  FakeAudio,
  MINSHAWI_MOSHAF,
  MINSHAWI_RECITER,
  flush,
  installAudioFetch,
  makeProbe,
  microFlush,
  renderProvider,
  startSurah2,
} from './audio-harness';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.localStorage.clear();
  cachedUrl.impl = async () => null;
  delete (window as unknown as { Capacitor?: unknown }).Capacitor;
  delete (window.navigator as unknown as { wakeLock?: unknown }).wakeLock;
});

describe('3-10 + 2-1 - useLocalStorage shape validation and save-failed notify', () => {
  it('falls back to the default when the stored shape fails isValid', () => {
    window.localStorage.setItem('k_arr', JSON.stringify('not-an-array'));
    const { result } = renderHook(() =>
      useLocalStorage<number[]>('k_arr', [1, 2], Array.isArray)
    );
    expect(result.current[0]).toEqual([1, 2]);
  });

  it('merges stored objects over defaults, then validates the merge', () => {
    window.localStorage.setItem('k_obj', JSON.stringify({ a: 5 }));
    const ok = renderHook(() =>
      useLocalStorage('k_obj', { a: 1, b: 2 }, (v) =>
        Boolean(
          v &&
            typeof v === 'object' &&
            typeof (v as { a: unknown }).a === 'number' &&
            typeof (v as { b: unknown }).b === 'number'
        )
      )
    );
    expect(ok.result.current[0]).toEqual({ a: 5, b: 2 });

    window.localStorage.setItem('k_obj2', JSON.stringify({ a: 'x' }));
    const bad = renderHook(() =>
      useLocalStorage('k_obj2', { a: 1, b: 2 }, (v) =>
        Boolean(v && typeof (v as { a: unknown }).a === 'number')
      )
    );
    expect(bad.result.current[0]).toEqual({ a: 1, b: 2 });
  });

  it('a storage event with an invalid shape returns to the default', () => {
    window.localStorage.setItem('k_ev', JSON.stringify([3]));
    const { result } = renderHook(() =>
      useLocalStorage<number[]>('k_ev', [9], Array.isArray)
    );
    expect(result.current[0]).toEqual([3]);
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'k_ev', newValue: '"bad"' })
      );
    });
    expect(result.current[0]).toEqual([9]);
  });

  it('notifyStorageSaveFailed is exported and throttled to once per 30s', () => {
    const seen: string[] = [];
    const listener = () => seen.push('fired');
    window.addEventListener(STORAGE_SAVE_FAILED_EVENT, listener);
    const base = Date.now() + 120_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
    notifyStorageSaveFailed();
    notifyStorageSaveFailed();
    expect(seen).toHaveLength(1);
    nowSpy.mockReturnValue(base + 31_000);
    notifyStorageSaveFailed();
    expect(seen).toHaveLength(2);
    window.removeEventListener(STORAGE_SAVE_FAILED_EVENT, listener);
  });
});

describe('3-8 - useWakeLock acquisition races', () => {
  function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((res) => {
      resolve = res;
    });
    return { promise, resolve };
  }

  beforeEach(() => {
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
  });

  it('releases a sentinel that arrives after unmount instead of leaking it', async () => {
    const gate = deferred<{ release: () => Promise<void> }>();
    Object.defineProperty(window.navigator, 'wakeLock', {
      value: { request: () => gate.promise },
      configurable: true,
    });
    const release = vi.fn(async () => {});
    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    gate.resolve({ release });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('two concurrent acquisitions keep one sentinel and release the extra', async () => {
    const gates = [
      deferred<{ release: () => Promise<void> }>(),
      deferred<{ release: () => Promise<void> }>(),
    ];
    let call = 0;
    Object.defineProperty(window.navigator, 'wakeLock', {
      value: { request: () => gates[call++].promise },
      configurable: true,
    });
    const releases = [vi.fn(async () => {}), vi.fn(async () => {})];
    const { unmount } = renderHook(() => useWakeLock(true));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(call).toBe(2);
    gates[0].resolve({ release: releases[0] });
    gates[1].resolve({ release: releases[1] });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    // الأقدم أُهمل وحُرّر، والأحدث مخزّن وحده.
    expect(releases[0]).toHaveBeenCalledTimes(1);
    expect(releases[1]).not.toHaveBeenCalled();
    unmount();
    expect(releases[1]).toHaveBeenCalledTimes(1);
  });
});

describe('3-9 - native reminders never cancel the old before the new succeeds', () => {
  function installLN(overrides: Record<string, unknown> = {}) {
    const ln = {
      getPending: vi.fn(async () => ({ notifications: [{ id: 1 }] })),
      cancel: vi.fn(async () => {}),
      requestPermissions: vi.fn(async () => ({ display: 'granted' })),
      schedule: vi.fn(async () => {}),
      ...overrides,
    };
    (window as unknown as { Capacitor: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: { LocalNotifications: ln },
    };
    return ln;
  }

  it('permission denied: returns false and the old schedule is untouched', async () => {
    const ln = installLN({
      requestPermissions: vi.fn(async () => ({ display: 'denied' })),
    });
    await expect(syncWirdReminder(true, '08:00')).resolves.toBe(false);
    expect(ln.cancel).not.toHaveBeenCalled();
    expect(ln.schedule).not.toHaveBeenCalled();
  });

  it('successful reschedule replaces by id without cancelling first', async () => {
    const ln = installLN();
    await expect(syncWirdReminder(true, '09:30')).resolves.toBe(true);
    expect(ln.schedule).toHaveBeenCalledTimes(1);
    expect(ln.cancel).not.toHaveBeenCalled();
  });

  it('evening nudge moved to a past time cancels the old one honestly', async () => {
    const ln = installLN();
    const noon = new Date(2026, 0, 1, 12, 0, 0);
    await expect(scheduleEveningNudge('00:01', 0, noon)).resolves.toBe(true);
    expect(ln.schedule).not.toHaveBeenCalled();
    expect(ln.cancel).toHaveBeenCalledWith({
      notifications: [{ id: 4 }],
    });
  });

  it('rapid toggle is serialized: disable runs only after enable settles', async () => {
    const order: string[] = [];
    let resolveSchedule!: () => void;
    const ln = installLN({
      schedule: vi.fn(
        () =>
          new Promise<void>((res) => {
            resolveSchedule = () => {
              order.push('scheduled');
              res();
            };
          })
      ),
      cancel: vi.fn(async () => {
        order.push('cancelled');
      }),
    });
    const p1 = syncWirdReminder(true, '08:00');
    const p2 = syncWirdReminder(false, '08:00');
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(ln.cancel).not.toHaveBeenCalled();
    resolveSchedule();
    await expect(p1).resolves.toBe(true);
    await expect(p2).resolves.toBe(true);
    expect(order).toEqual(['scheduled', 'cancelled']);
  });
});

describe('audio provider - stall, AbortError, gap, sleep, object URL', () => {
  beforeEach(() => {
    FakeAudio.instances.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('fetch', installAudioFetch());
  });

  async function startPlaying(
    holder: ReturnType<typeof makeProbe>['holder']
  ): Promise<FakeAudio> {
    await act(async () => {
      await holder.current!.playSurahFromReciter(
        MINSHAWI_RECITER,
        MINSHAWI_MOSHAF,
        2,
        'البقرة'
      );
    });
    await microFlush();
    const audio = FakeAudio.instances[FakeAudio.instances.length - 1];
    await act(async () => {
      audio.dispatch('loadedmetadata');
      audio.dispatch('canplay');
    });
    await microFlush();
    expect(holder.current!.isPlaying).toBe(true);
    return audio;
  }

  it('3-7: waiting/stalled surface a stalled state, playing clears it', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(
      <>
        <Probe />
        <MiniPlayer />
      </>
    );
    const audio = await startPlaying(holder);
    act(() => audio.dispatch('waiting'));
    expect(holder.current!.isStalled).toBe(true);
    expect(screen.getByText(/توقف البث مؤقتاً/)).toBeTruthy();
    act(() => audio.dispatch('playing'));
    expect(holder.current!.isStalled).toBe(false);
    act(() => audio.dispatch('stalled'));
    expect(holder.current!.isStalled).toBe(true);
    act(() => audio.pause());
    expect(holder.current!.isStalled).toBe(false);
  });

  it('3-19: AbortError from a later pause is not shown as an error', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startPlaying(holder);
    act(() => audio.pause());
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    audio.play = () => Promise.reject(abort);
    act(() => holder.current!.togglePlayPause());
    await microFlush();
    expect(holder.current!.error).toBeNull();
  });

  it('3-19: an explicit pause during the repeat gap is not undone by the gap', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startPlaying(holder);
    act(() => {
      holder.current!.setRepeat({
        surahNumber: 2,
        fromAyah: 1,
        toAyah: 3,
        count: 3,
        gapSeconds: 5,
      });
    });
    act(() => {
      audio.currentTime = 60;
      audio.dispatch('timeupdate');
    });
    await microFlush();
    expect(holder.current!.repeatPlaysDone).toBe(1);
    expect(audio.paused).toBe(true);
    // المستخدم يشغّل ثم يوقف صراحة أثناء الفاصل.
    act(() => holder.current!.togglePlayPause());
    await microFlush();
    expect(audio.paused).toBe(false);
    act(() => holder.current!.togglePlayPause());
    expect(audio.paused).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(audio.paused).toBe(true);
  });

  it('3-14: a sleep timer set while paused counts only from actual playback', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    const audio = await startPlaying(holder);
    act(() => audio.pause());
    act(() => holder.current!.setSleepTimer(5));
    // عشر دقائق توقف: لا انقضاء ولا استهلاك من الخمس.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600_000);
    });
    expect(holder.current!.sleepTimerEndsAt).not.toBeNull();
    const playAt = Date.now();
    await act(async () => {
      await audio.play();
    });
    await microFlush();
    const endsAt = holder.current!.sleepTimerEndsAt!;
    expect(endsAt - playAt).toBeGreaterThanOrEqual(290_000);
    expect(endsAt - playAt).toBeLessThanOrEqual(310_000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(240_000);
    });
    expect(holder.current!.sleepTimerEndsAt).not.toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(70_000);
    });
    expect(holder.current!.sleepTimerEndsAt).toBeNull();
    expect(audio.paused).toBe(true);
  });

  it('3-13: a cached object URL arriving after stop is revoked, not leaked', async () => {
    const revoke = vi.fn();
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revoke,
      configurable: true,
    });
    let resolveUrl!: (v: string | null) => void;
    cachedUrl.impl = () =>
      new Promise<string | null>((res) => {
        resolveUrl = res;
      });
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);
    let playPromise!: Promise<void>;
    act(() => {
      playPromise = holder.current!.playSurahFromReciter(
        MINSHAWI_RECITER,
        MINSHAWI_MOSHAF,
        2,
        'البقرة'
      );
    });
    await microFlush();
    act(() => holder.current!.stop());
    resolveUrl('blob:stale-url');
    await act(async () => {
      await playPromise;
    });
    expect(revoke).toHaveBeenCalledWith('blob:stale-url');
  });
});

describe('MiniPlayer - repeat fields, sleep chips, progress slider', () => {
  beforeEach(() => {
    FakeAudio.instances.length = 0;
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('fetch', installAudioFetch());
  });

  it('3-18: repeat fields are not reset while the panel is open', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(
      <>
        <Probe />
        <MiniPlayer />
      </>
    );
    const audio = await startSurah2(holder);
    fireEvent.click(screen.getByLabelText('تكرار الآيات'));
    const fromInput = screen.getByLabelText('تكرار من الآية') as HTMLInputElement;
    fireEvent.change(fromInput, { target: { value: '3' } });
    expect(fromInput.value).toBe('3');
    // انتقال الآية النشطة أثناء فتح اللوحة لا يمحو التحرير.
    await act(async () => {
      audio.currentTime = 15;
      audio.dispatch('timeupdate');
    });
    await flush();
    expect(holder.current!.activeAyahInSurah).toBe(2);
    expect(
      (screen.getByLabelText('تكرار من الآية') as HTMLInputElement).value
    ).toBe('3');
  });

  it('4-14 + 4-7: sleep chips use minutesLabel; slider has a 24px touch target', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(
      <>
        <Probe />
        <MiniPlayer />
      </>
    );
    await startSurah2(holder);
    fireEvent.click(screen.getByLabelText('مؤقت النوم'));
    expect(screen.getByText('٥ دقائق')).toBeTruthy();
    expect(screen.queryByText('٥ دقيقة')).toBeNull();
    const slider = screen.getByLabelText('شريط تقدم التلاوة');
    expect(slider.className).toContain('sadiq-progress');
    expect(slider.className).toContain('min-h-[24px]');
  });
});
