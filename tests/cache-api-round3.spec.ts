// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSurahUthmani, fetchWithTimeout } from '../src/lib/api';
import {
  AUDIO_CACHE_NAME,
  cacheAndDownloadAudio,
  fetchAndCacheMushafSvg,
  getCacheStats,
  getMushafSvgRemoteUrl,
  isAudioUrlCached,
  MUSHAF_SVG_CACHE_NAME,
} from '../src/lib/cache';

const AUDIO_URL = 'https://example.com/001.mp3';

function fakeCacheStore() {
  const stores = new Map<string, Map<string, unknown>>();
  const opened: string[] = [];
  const caches = {
    has: vi.fn(async (name: string) => stores.has(name)),
    open: vi.fn(async (name: string) => {
      opened.push(name);
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        keys: async () => [...store.keys()].map((url) => ({ url })),
        match: async (url: string) => store.get(url),
        put: async (url: string, res: unknown) => {
          store.set(url, res);
        },
        delete: async (url: string) => store.delete(url),
      };
    }),
    delete: vi.fn(async (name: string) => stores.delete(name)),
  };
  return { stores, opened, caches };
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('round3 2-4 - getCacheStats counts fallback + v1, creates nothing', () => {
  it('counts localStorage fallback entries and old svg v1 cache', async () => {
    const { stores, opened, caches } = fakeCacheStore();
    stores.set('sadiq-mushaf-svg-v1', new Map([['a', 1], ['b', 2]]));
    stores.set(MUSHAF_SVG_CACHE_NAME, new Map([['c', 3]]));
    // audio cache absent entirely
    vi.stubGlobal('caches', caches);
    window.localStorage.setItem('idb_fb_meta_v1', '{}');
    window.localStorage.setItem('idb_fb_page_1', '{}');
    window.localStorage.setItem('sadiq_settings_v1', '{}');

    const stats = await getCacheStats();
    expect(stats.dataEntries).toBe(2);
    expect(stats.mushafPageEntries).toBe(3);
    expect(stats.audioEntries).toBe(0);
    expect(stats.textEntries).toBe(5);
    // الإحصاء لا يعيد إنشاء كاش الصوت الغائب
    expect(opened).not.toContain(AUDIO_CACHE_NAME);
    expect(stores.has(AUDIO_CACHE_NAME)).toBe(false);
  });
});

describe('round3 3-1/3-2 - cacheAndDownloadAudio does not swallow failure', () => {
  it('throws Arabic error when offline and nothing is cached/downloaded', async () => {
    const { stores, caches } = fakeCacheStore();
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));
    // (الجولة ٤، 2-7) بلا طلب تنزيل ملف (حفظ ألبوم) لا فحص
    // وصول لكل سورة: الرفض عربي صريح وملخص الألبوم يعرض
    // السبب العام («تعذّر حفظ… تحقق من الاتصال») بصدق، ولا
    // يُدّعى حفظ أو تنزيل لم يحدث.
    await expect(
      cacheAndDownloadAudio(AUDIO_URL, '001.mp3', false)
    ).rejects.toThrow(/تعذّر حفظ السورة للاستماع دون اتصال/);
    expect(stores.get(AUDIO_CACHE_NAME)?.size ?? 0).toBe(0);
  });

  it('opaque (CORS-blocked) response is NOT cached; album save throws', async () => {
    const { stores, caches } = fakeCacheStore();
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      type: 'opaque',
      ok: false,
      status: 0,
    })));
    await expect(
      cacheAndDownloadAudio(AUDIO_URL, '001.mp3', false)
    ).rejects.toThrow(/لا يسمح بحفظ الصوت/);
    expect(stores.get(AUDIO_CACHE_NAME)?.size ?? 0).toBe(0);
  });

  it('HTTP error throws and is not masked by an anchor download', async () => {
    vi.stubGlobal('caches', fakeCacheStore().caches);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      type: 'cors',
      ok: false,
      status: 404,
    })));
    await expect(
      cacheAndDownloadAudio(AUDIO_URL, '001.mp3', true)
    ).rejects.toThrow(/رمز الاستجابة 404/);
  });

  it('successful fetch caches a playable (non-opaque) response', async () => {
    const { stores, caches } = fakeCacheStore();
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      type: 'cors',
      ok: true,
      status: 200,
      body: null,
      headers: { get: () => 'audio/mpeg' },
      // Blob من Node لا jsdom: Response في بيئة الاختبار (undici)
      // لا يقبل Blob الخاص بـjsdom فيرمي عند بناء الرد المحفوظ،
      // بينما في المتصفح الحقيقي النوعان من نفس البيئة.
      blob: async () =>
        new NodeBlob(['mp3-data'], { type: 'audio/mpeg' }) as unknown as Blob,
    })));
    const result = await cacheAndDownloadAudio(AUDIO_URL, '001.mp3', false);
    expect(result).toEqual({ cached: true, downloaded: false });
    const stored = stores.get(AUDIO_CACHE_NAME)?.get(AUDIO_URL) as Response;
    expect(stored).toBeTruthy();
    expect(stored.type).not.toBe('opaque');
    await expect(stored.text()).resolves.toBe('mp3-data');
  });

  it('isAudioUrlCached does not count an opaque entry as cached', async () => {
    const { stores, caches } = fakeCacheStore();
    stores.set(AUDIO_CACHE_NAME, new Map([[AUDIO_URL, { type: 'opaque' }]]));
    vi.stubGlobal('caches', caches);
    expect(await isAudioUrlCached(AUDIO_URL)).toBe(false);
    stores.get(AUDIO_CACHE_NAME)!.set(AUDIO_URL, { type: 'cors' });
    expect(await isAudioUrlCached(AUDIO_URL)).toBe(true);
  });

  it('external abort is respected and stays AbortError', async () => {
    vi.stubGlobal('caches', fakeCacheStore().caches);
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason)
        );
      })
    ));
    const controller = new AbortController();
    const promise = cacheAndDownloadAudio(
      AUDIO_URL,
      '001.mp3',
      false,
      controller.signal
    );
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('stall timeout aborts a frozen download with an Arabic error', async () => {
    vi.stubGlobal('caches', fakeCacheStore().caches);
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason)
        );
      })
    ));
    await expect(
      cacheAndDownloadAudio(AUDIO_URL, '001.mp3', false, undefined, {
        timeoutMs: 20,
      })
    ).rejects.toThrow(/انتهت مهلة تنزيل الصوت/);
  });
});

describe('round3 3-5 - malformed cache is refetched, truncated SVG not served', () => {
  it('fetchSurahUthmani ignores a malformed cached entry and refetches', async () => {
    // jsdom بلا IndexedDB ← fallback في localStorage
    window.localStorage.setItem(
      'idb_fb_surah_uthmani_1',
      JSON.stringify({ number: 1, ayahs: [{ text: 42 }] })
    );
    const good = {
      number: 1,
      name: 'الفاتحة',
      englishName: 'Al-Faatiha',
      revelationType: 'Meccan',
      numberOfAyahs: 7,
      ayahs: [{ number: 1, text: 'بسم الله', numberInSurah: 1, page: 1 }],
    };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ code: 200, data: good }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchSurahUthmani(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.fromCache).toBe(false);
    expect(result.data.ayahs[0].text).toBe('بسم الله');

    // والإدخال السليم الآن يُخدم من الكاش بلا جلب جديد
    const again = await fetchSurahUthmani(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(again.fromCache).toBe(true);
  });

  it('truncated cached SVG is deleted and refetched', async () => {
    const { stores, caches } = fakeCacheStore();
    const url = getMushafSvgRemoteUrl(1);
    stores.set(
      MUSHAF_SVG_CACHE_NAME,
      new Map([[url, { text: async () => '<svg><path d="M0 0"' }]])
    );
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:svg'),
      revokeObjectURL: vi.fn(),
    });
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      body: null,
      text: async () => '<svg viewBox="0 0 10 10"><path d="M0 0"/></svg>',
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchAndCacheMushafSvg(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.fromCache).toBe(false);
  });
});

describe('round3 3-6 - fetchWithTimeout covers body reading', () => {
  it('aborts a frozen body with the Arabic timeout error', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => ({
      ok: true,
      status: 200,
      body: {},
      json: () =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    })));
    const res = await fetchWithTimeout('https://example.com/x', undefined, 20);
    await expect(res.json()).rejects.toThrow(/انتهت مهلة الاتصال بالخادم/);
  });

  it('external abort during body stays AbortError, not timeout', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => ({
      ok: true,
      status: 200,
      body: {},
      json: () =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason)
          );
        }),
    })));
    const controller = new AbortController();
    const res = await fetchWithTimeout(
      'https://example.com/x',
      { signal: controller.signal },
      60000
    );
    const reading = res.json();
    controller.abort();
    await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
  });
});
