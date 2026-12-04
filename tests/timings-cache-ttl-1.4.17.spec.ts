import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TIMINGS_MEMORY_CACHE_TTL_MS,
  fetchSurahAyahTimings,
} from '../src/lib/audioSync';

/**
 * (1.4.17) ذاكرة توقيتات الآيات تنتهي بعد 24 ساعة: إدخال
 * ضمن المهلة يُرجَع بلا شبكة؛ بعدها يُسقَط ويُعاد الجلب.
 * التوقيتات ثابتة، فالمهلة 24 ساعة كسابقة قائمة القراء
 * (RECITER_CACHE_TTL_MS) — لا إعادة جلب كل دقيقة، ولا بقاء
 * إلى الأبد داخل الجلسة.
 */
describe('timings in-memory cache TTL (1.4.17)', () => {
  const START = new Date('2026-12-03T10:00:00Z').getTime();
  let fetchCalls = 0;
  let payloadVersion = 1;

  const payload = () => [
    { ayah: 1, start_time: 0, end_time: 10_000 },
    { ayah: 2, start_time: 10_000, end_time: 25_000 },
    // الإصدار 2 يغيّر نهاية الآية 2 — ليثبت أن إعادة الجلب بعد
    // الانتهاء ترجع الجديد فعلاً لا نسخة قديمة من الذاكرة.
    ...(payloadVersion === 2
      ? [{ ayah: 3, start_time: 25_000, end_time: 40_000 }]
      : []),
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    fetchCalls = 0;
    payloadVersion = 1;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        fetchCalls++;
        return {
          ok: true,
          json: async () => payload(),
        } as Response;
      })
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('TTL is 24h, same as the reciter-list cache precedent', () => {
    expect(TIMINGS_MEMORY_CACHE_TTL_MS).toBe(24 * 60 * 60 * 1000);
  });

  it('second call within the TTL hits memory: no second fetch', async () => {
    const first = await fetchSurahAyahTimings(901, 2);
    expect(first).toHaveLength(2);
    expect(fetchCalls).toBe(1);
    const second = await fetchSurahAyahTimings(901, 2);
    expect(second).toEqual(first);
    expect(fetchCalls).toBe(1);
  });

  it('after the TTL the entry is dropped and the fetch runs again with fresh data', async () => {
    const first = await fetchSurahAyahTimings(902, 2);
    expect(first).toHaveLength(2);
    expect(fetchCalls).toBe(1);

    payloadVersion = 2;
    vi.setSystemTime(START + TIMINGS_MEMORY_CACHE_TTL_MS + 1000);
    const second = await fetchSurahAyahTimings(902, 2);
    expect(fetchCalls).toBe(2);
    expect(second).toHaveLength(3);
    expect(second[2].ayah).toBe(3);
  });

  it('just before the TTL the entry still hits; just after it, it refetches', async () => {
    await fetchSurahAyahTimings(903, 2);
    expect(fetchCalls).toBe(1);

    vi.setSystemTime(START + TIMINGS_MEMORY_CACHE_TTL_MS - 1000);
    await fetchSurahAyahTimings(903, 2);
    expect(fetchCalls).toBe(1);

    vi.setSystemTime(START + TIMINGS_MEMORY_CACHE_TTL_MS + 1000);
    await fetchSurahAyahTimings(903, 2);
    expect(fetchCalls).toBe(2);
  });
});
