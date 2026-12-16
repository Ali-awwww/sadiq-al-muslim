// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchQuran } from '../src/lib/api';
import { discardResponseBody, fetchWithTimeout } from '../src/lib/fetchTimeout';
import { fetchLatestRelease } from '../src/lib/updateCheck';

/**
 * عيب كونان (1.6.4): مسارات !ok كانت ترجع/ترمي دون إلغاء جسم رد
 * الخطأ، فيبقى مؤقّت التجمّد ومستمع الإلغاء الخارجي والاتصال
 * أحياءً حتى ٣٠ ثانية لكل رد خطأ. المطلوب: إلغاء الجسم ومسح
 * المؤقّت فوراً، واختبار يثبت الإلغاء والمسح الفوري.
 */

function errorResponse(status: number) {
  const cancel = vi.fn(async () => {});
  const res = {
    ok: false,
    status,
    headers: { get: () => 'application/json' },
    body: { cancel, getReader: undefined },
    json: async () => ({}),
    text: async () => '',
    clone: function () {
      return this;
    },
  };
  return { res, cancel };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('1.6.4 - error response body is cancelled immediately', () => {
  it('discardResponseBody cancels the body and clears the freeze timer at once', async () => {
    vi.useFakeTimers();
    const { res, cancel } = errorResponse(500);
    let seenSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        seenSignal = init.signal ?? undefined;
        return res;
      })
    );
    const external = new AbortController();
    const response = await fetchWithTimeout(
      'https://example.com/x',
      { signal: external.signal },
      30000
    );
    expect(response.ok).toBe(false);
    // المؤقّت حي قبل الإلغاء (مهلة تجمّد الجسم).
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    await discardResponseBody(response);

    expect(cancel).toHaveBeenCalledTimes(1);
    // مسح فوري: لا مؤقّت متبقٍّ، ولا إلغاء خارجي لاحق يصل للطلب.
    expect(vi.getTimerCount()).toBe(0);
    external.abort();
    expect(seenSignal?.aborted).toBe(false);
  });

  it('searchQuran 404 path cancels the error body', async () => {
    vi.useFakeTimers();
    const { res, cancel } = errorResponse(404);
    vi.stubGlobal('fetch', vi.fn(async () => res));
    await expect(searchQuran('الرحمن')).resolves.toEqual({
      count: 0,
      matches: [],
    });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('fetchLatestRelease !ok path cancels the error body', async () => {
    vi.useFakeTimers();
    const { res, cancel } = errorResponse(503);
    vi.stubGlobal('fetch', vi.fn(async () => res));
    await expect(fetchLatestRelease()).resolves.toBeNull();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
