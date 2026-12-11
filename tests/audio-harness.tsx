// @vitest-environment jsdom
/**
 * Shared harness for 1.4.16 provider-level tests (N1 probe, N2, timings
 * progress): a FakeAudio stand-in for the HTMLAudioElement that
 * AudioProvider creates with `new Audio()`, plus fetch stubs for the two
 * network calls playback needs (ayah timings + surah text).
 *
 * This file is NOT a spec (no .spec suffix) so vitest does not collect it.
 */
import { act, render } from '@testing-library/react';
import { AudioProvider, useAudio, type AudioContextValue } from '../src/context/AudioContext';
import type { Moshaf, Reciter } from '../src/types/quran';

type Listener = (ev?: unknown) => void;

export class FakeAudio {
  static instances: FakeAudio[] = [];
  src = '';
  currentTime = 0;
  duration = 60;
  paused = true;
  muted = false;
  playbackRate = 1;
  preload = '';
  readyState = 4;
  private listeners = new Map<string, Set<Listener>>();

  constructor() {
    FakeAudio.instances.push(this);
  }

  addEventListener(type: string, fn: Listener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: Listener): void {
    this.listeners.get(type)?.delete(fn);
  }

  dispatch(type: string): void {
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn();
  }

  load(): void {
    // no-op: metadata is already "available" (readyState 4, duration 60)
  }

  play(): Promise<void> {
    this.paused = false;
    this.dispatch('play');
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
    this.dispatch('pause');
  }

  removeAttribute(_name: string): void {
    // no-op
  }
}

export function makeProbe() {
  const holder: { current: AudioContextValue | null } = { current: null };
  function Probe() {
    holder.current = useAudio();
    return null;
  }
  return { holder, Probe };
}

export function renderProvider(ui: React.ReactNode) {
  return render(<AudioProvider>{ui}</AudioProvider>);
}

/** سورة البقرة مصغّرة (3 آيات) لاختبارات التشغيل — أرقام عالمية حقيقية. */
export const SURAH2_AYAH_TEXTS = [
  { number: 8, numberInSurah: 1, page: 2, text: 'الم' },
  { number: 9, numberInSurah: 2, page: 2, text: 'ذلك الكتاب لا ريب فيه هدى للمتقين' },
  { number: 10, numberInSurah: 3, page: 2, text: 'الذين يؤمنون بالغيب ويقيمون الصلاة ومما رزقناهم ينفقون' },
];

export const SURAH2_TIMINGS = [
  { ayah: 1, start_time: 0, end_time: 10_000 },
  { ayah: 2, start_time: 10_000, end_time: 25_000 },
  { ayah: 3, start_time: 25_000, end_time: 40_000 },
];

export const MINSHAWI_MOSHAF: Moshaf = {
  id: 112,
  name: 'حفص عن عاصم - مرتل',
  server: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/',
  surah_total: 114,
  moshaf_type: 1,
  surah_list: Array.from({ length: 114 }, (_, i) => i + 1).join(','),
};

export const MINSHAWI_RECITER: Reciter = {
  id: 112,
  name: 'محمد صديق المنشاوي',
  moshaf: [MINSHAWI_MOSHAF],
};

/**
 * fetch stub for playback tests: timings resolve immediately with the
 * 3-ayah fixture; surah text resolves with the 3-ayah fixture; anything
 * else rejects (offline). Pass `timingsDeferred` to hold the timings
 * request open (timings-progress test), `timingsReject` to make the
 * timings fetch reject (1.4.17 reject-path test), or `surahReject`
 * to make the surah-text fetch reject too (both sync sources dead).
 */
export function installAudioFetch(opts?: {
  timingsDeferred?: { promise: Promise<Response>; resolve: (r: Response) => void };
  timingsReject?: boolean;
  surahReject?: boolean;
}) {
  const fetchMock = async (url: string | URL, _init?: RequestInit): Promise<Response> => {
    const u = String(url);
    if (u.includes('ayat_timing')) {
      if (opts?.timingsReject) throw new Error('timings offline');
      if (opts?.timingsDeferred) return opts.timingsDeferred.promise;
      return new Response(JSON.stringify(SURAH2_TIMINGS), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (u.includes('api.alquran.cloud/v1/surah/2/')) {
      if (opts?.surahReject) throw new Error('surah offline');
      return new Response(
        JSON.stringify({ code: 200, data: { number: 2, name: 'البقرة', englishName: 'Al-Baqara', revelationType: 'Medinan', numberOfAyahs: 286, ayahs: SURAH2_AYAH_TEXTS } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error('offline');
  };
  return fetchMock;
}

export function deferredResponse() {
  let resolve!: (r: Response) => void;
  const promise = new Promise<Response>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Flush pending promises/timers inside act() so provider state settles. */
export async function flush(times = 5): Promise<void> {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

/** Microtask-only flush for fake-timer tests (no setTimeout involved). */
export async function microFlush(times = 8): Promise<void> {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

/**
 * Start surah 2 with Minshawi through the REAL provider and wait until
 * the sync data (weights + timings) is loaded, so setRepeat() accepts.
 */
export async function startSurah2(holder: {
  current: AudioContextValue | null;
}): Promise<FakeAudio> {
  await act(async () => {
    await holder.current!.playSurahFromReciter(MINSHAWI_RECITER, MINSHAWI_MOSHAF, 2, 'البقرة');
  });
  await flush();
  const audio = FakeAudio.instances[FakeAudio.instances.length - 1];
  await act(async () => {
    audio.dispatch('loadedmetadata');
    audio.dispatch('canplay');
  });
  await flush();
  if (holder.current!.currentSurahAyahCount !== 3) {
    throw new Error(
      `sync data not ready: ayahCount=${holder.current!.currentSurahAyahCount}`
    );
  }
  return audio;
}
