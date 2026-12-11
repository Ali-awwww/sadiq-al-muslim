// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../src/lib/api';
import {
  fetchAllowedReciters,
  fetchIbnKathirByAyah,
  fetchQuranMeta,
  fetchSurahUthmani,
  fetchWithTimeout,
} from '../src/lib/api';
import { normalizeArabicSearch } from '../src/lib/arabic';
import * as updateCheck from '../src/lib/updateCheck';

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('round4 §1 - surah search by Arabic-Indic digit', () => {
  it('normalizeArabicSearch converts ٢ to 2 (and extended digits)', () => {
    expect(normalizeArabicSearch('٢')).toBe('2');
    expect(normalizeArabicSearch('١١٤')).toBe('114');
    expect(normalizeArabicSearch('۲')).toBe('2');
    expect(normalizeArabicSearch('البقرة')).toBe('البقره');
  });
});

describe('round4 2-9/4-11/4-13 - stall timeout, unified, Arabic digits', () => {
  it('a slow but progressing body survives past the total timeout', async () => {
    // أجزاء كل 15ms، مهلة تجمّد 45ms، مجموع ~90ms > المهلة.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const enc = new TextEncoder();
            let i = 0;
            const parts = ['{"a":', '1,', '"b":', '2,', '"c":3}'];
            const tick = () => {
              if (i < parts.length) {
                controller.enqueue(enc.encode(parts[i++]));
                setTimeout(tick, 15);
              } else {
                controller.close();
              }
            };
            setTimeout(tick, 15);
            init.signal?.addEventListener('abort', () => {
              const err = new Error('aborted');
              err.name = 'AbortError';
              try {
                controller.error(err);
              } catch {
                // مغلق أصلاً
              }
            });
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
    const res = await fetchWithTimeout('https://example.com/slow', undefined, 45);
    await expect(res.json()).resolves.toEqual({ a: 1, b: 2, c: 3 });
  });

  it('a frozen body still aborts, with Arabic-Indic digits in the message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => ({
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
      }))
    );
    const res = await fetchWithTimeout('https://example.com/x', undefined, 20);
    await expect(res.json()).rejects.toThrow(
      /انتهت مهلة الاتصال بالخادم \(٠ ثانية\)/
    );
  });

  it('audioSync uses the unified module (no local copy left)', () => {
    const src = read('src/lib/audioSync.ts');
    expect(src).toContain("from './fetchTimeout'");
    expect(src).not.toContain('fetchTimingsWithTimeout');
    expect(src).not.toContain('(30 ثانية)');
    expect(read('src/lib/api.ts')).not.toContain('(30 ثانية)');
  });
});

const FULL_SURAH_1 = {
  number: 1,
  name: 'الفاتحة',
  englishName: 'Al-Faatiha',
  revelationType: 'Meccan',
  numberOfAyahs: 7,
  ayahs: [{ number: 1, text: 'بسم الله', numberInSurah: 1, page: 1 }],
};

describe('round4 2-12 - cache validators require consumed fields + identity', () => {
  it('cached surah missing numberOfAyahs is refetched, not served forever', async () => {
    window.localStorage.setItem(
      'idb_fb_surah_uthmani_1',
      JSON.stringify({ ...FULL_SURAH_1, numberOfAyahs: undefined })
    );
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ code: 200, data: FULL_SURAH_1 }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchSurahUthmani(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.fromCache).toBe(false);
  });

  it('cached surah of another number is refetched (identity)', async () => {
    window.localStorage.setItem(
      'idb_fb_surah_uthmani_1',
      JSON.stringify({ ...FULL_SURAH_1, number: 2 })
    );
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ code: 200, data: FULL_SURAH_1 }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchSurahUthmani(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.data.number).toBe(1);
  });

  it('cached meta missing englishName is refetched', async () => {
    const ref = {
      number: 1,
      name: 'الفاتحة',
      numberOfAyahs: 7,
      revelationType: 'Meccan',
    };
    window.localStorage.setItem(
      'idb_fb_meta_v1',
      JSON.stringify({
        surahs: { count: 1, references: [ref] },
        juzs: { count: 1, references: [{ surah: 1, ayah: 1 }] },
        pages: { count: 1, references: [{ surah: 1, ayah: 1 }] },
      })
    );
    const goodMeta = {
      surahs: {
        count: 1,
        references: [{ ...ref, englishName: 'Al-Faatiha', englishNameTranslation: 'The Opening' }],
      },
      juzs: { count: 1, references: [{ surah: 1, ayah: 1 }] },
      pages: { count: 1, references: [{ surah: 1, ayah: 1 }] },
    };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ code: 200, data: goodMeta }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchQuranMeta();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.fromCache).toBe(false);
  });

  it('cached reciter list with a server-less moshaf is refetched', async () => {
    window.localStorage.setItem(
      'idb_fb_reciters_allowed_v5_partial',
      JSON.stringify({
        savedAt: Date.now(),
        data: [
          {
            id: 112,
            name: 'المنشاوي',
            moshaf: [{ id: 1, name: 'مرتل', surah_total: 114, surah_list: '1' }],
          },
        ],
      })
    );
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        reciters: [
          {
            id: 112,
            name: 'المنشاوي',
            moshaf: [
              {
                id: 1,
                name: 'مرتل',
                server: 'https://example.com/minsh',
                surah_total: 114,
                surah_list: '1,2',
              },
            ],
          },
        ],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchAllowedReciters();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.data[0].moshaf[0].server).toBe('https://example.com/minsh/');
  });
});

describe('round4 2-8 - Ibn Kathir identity', () => {
  it('cached entry stamped for another ayah is refetched and restamped', async () => {
    window.localStorage.setItem(
      'idb_fb_tafsir_qurancom_14_2_5',
      JSON.stringify({
        text: '<p>تفسير آية أخرى</p>',
        resourceName: 'ابن كثير',
        surah: 2,
        ayah: 6,
      })
    );
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tafsir: {
          resource_id: 14,
          resource_name: 'ابن كثير',
          verse_key: '2:5',
          text: '<p>تفسير الآية المطلوبة</p>',
        },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchIbnKathirByAyah(2, 5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.data).toMatchObject({ surah: 2, ayah: 5 });
    expect(res.data.text).toContain('المطلوبة');
  });

  it('a response whose verse_key mismatches the request is refused', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          tafsir: {
            resource_id: 14,
            resource_name: 'ابن كثير',
            verse_key: '2:6',
            text: '<p>تفسير آية أخرى</p>',
          },
        }),
      }))
    );
    await expect(fetchIbnKathirByAyah(2, 5)).rejects.toThrow(
      /لا يتوفر نص تفسير/
    );
  });

  it('both display sites verify the stamped identity', () => {
    expect(read('src/components/UnderstandingView.tsx')).toContain(
      'res.data.surah !== surahNum'
    );
    expect(read('src/components/TextReader.tsx')).toContain(
      'res.data.surah !== surahNumber'
    );
  });
});

describe('round4 4-9 - dead exports removed', () => {
  it('fetchJuzUthmani and fetchLatestUpdate no longer exist', () => {
    expect(api).not.toHaveProperty('fetchJuzUthmani');
    expect(updateCheck).not.toHaveProperty('fetchLatestUpdate');
  });
});

describe('round4 wiring - reader, manifest, template leftovers, README', () => {
  it('3-4/3-6/3-10/4-4/4-7 MushafReader', () => {
    const src = read('src/components/MushafReader.tsx');
    expect(src).toContain('max-h-[92dvh]');
    expect(src).toContain('overflow-y-auto');
    expect(src).toContain('requestIdleCallback');
    expect(src).toContain('scheduleAdjacentWarm');
    expect(src).toContain('aria-valuetext');
    expect(src).toContain('بالمئة');
    expect(src).toContain('dark:bg-[#14110c]/50');
    expect(src).toContain('commitLiveZoom');
    // لا حفظ عند كل حركة قرص: المعاينة محلية والحفظ عند الانتهاء
    expect(src).toContain('previewZoom(computePinchZoom');
    expect(src).not.toContain('onChangePageZoom(computePinchZoom');
  });

  it('3-7/3-15 TextReader player var + reading anchor', () => {
    const src = read('src/components/TextReader.tsx');
    expect(src).toContain('--sadiq-player-height');
    expect(src).not.toContain('bottom-[136px]');
    expect(src).toContain('restoreReadingAnchor');
    expect(src).toContain('ResizeObserver');
  });

  it('3-9 manifest configChanges includes fontScale|density', () => {
    expect(read('android/app/src/main/AndroidManifest.xml')).toContain(
      'fontScale|density'
    );
  });

  it('4-10 template leftovers cleaned', () => {
    expect(read('vite.config.ts')).not.toContain('src/assets');
    const metadata = read('metadata.json');
    expect(metadata).not.toContain('التحفيظ');
    expect(metadata).not.toContain('GEMINI');
    const env = read('.env.example');
    expect(env).not.toContain('GEMINI_API_KEY=');
    expect(env).not.toContain('APP_URL=');
  });

  it('4-12 README matches the code', () => {
    const readme = read('README.md');
    expect(readme).not.toContain('أخضر مزرقّ');
    expect(readme).not.toContain('نمط تطبيقات آيفون');
    expect(readme).toContain('cdn.islamic.network');
    expect(readme).toContain('ayat_timing');
    expect(readme).toContain('en.sahih');
  });

  it('4-16 khatmaLog comment matches current merge behaviour', () => {
    const src = read('src/lib/khatmaLog.ts');
    expect(src).not.toContain('useLocalStorage لا يدمج الافتراضي');
    expect(src).toContain('يدمج');
  });
});
