// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_CACHE_NAME, cacheAndDownloadAudio } from '../src/lib/cache';

/**
 * الجولة ٤، الجزء ١ — cache.ts:
 * 2-7 فحص الوصول لا يعدّ صفحة خطأ (404/500) نجاحاً،
 * 2-10 cache.put داخل مهلة التجمّد والإلغاء مع حذف الإدخال
 * المتأخر، 3-2 لا ادعاء تنزيل <a download> في WebView الأصلي.
 */

const AUDIO_URL = 'https://example.com/001.mp3';

/** عنصر صوت وهمي: يطلق loadedmetadata أو error عند ضبط src. */
function stubAudio(mode: 'ok' | 'error') {
  const instances: Array<{ src: string }> = [];
  class FakeAudio {
    preload = '';
    private listeners = new Map<string, Array<() => void>>();
    private _src = '';
    constructor() {
      instances.push(this as unknown as { src: string });
    }
    addEventListener(name: string, fn: () => void) {
      this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]);
    }
    removeEventListener() {}
    removeAttribute() {
      this._src = '';
    }
    load() {}
    set src(value: string) {
      this._src = value;
      const event = mode === 'ok' ? 'loadedmetadata' : 'error';
      queueMicrotask(() =>
        (this.listeners.get(event) ?? []).forEach((fn) => fn())
      );
    }
    get src() {
      return this._src;
    }
  }
  vi.stubGlobal('Audio', FakeAudio);
  return instances;
}

function stubCaches(put: (url: string, res: unknown) => Promise<void>) {
  const deleteSpy = vi.fn(async (_url: string) => true);
  const caches = {
    open: vi.fn(async (_name: string) => ({
      put,
      delete: deleteSpy,
      match: async () => undefined,
    })),
  };
  vi.stubGlobal('caches', caches);
  return { caches, deleteSpy };
}

function okFetch() {
  return vi.fn(async () => ({
    type: 'cors',
    ok: true,
    status: 200,
    body: null,
    headers: { get: () => 'audio/mpeg' },
    blob: async () =>
      new NodeBlob(['mp3-data'], { type: 'audio/mpeg' }) as unknown as Blob,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (window as unknown as { Capacitor?: unknown }).Capacitor;
});

describe('round4 2-7 - CORS probe verdict is honest', () => {
  it('error page (audio probe fails) is NOT downloaded:true and no anchor fires', async () => {
    stubCaches(async () => {});
    stubAudio('error');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    await expect(
      cacheAndDownloadAudio(AUDIO_URL, '001.mp3', true)
    ).rejects.toThrow(/تعذّر تنزيل الصوت/);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('CORS-blocked but valid audio file downloads via anchor in a browser', async () => {
    stubCaches(async () => {});
    stubAudio('ok');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    const result = await cacheAndDownloadAudio(AUDIO_URL, '001.mp3', true);
    expect(result).toEqual({ cached: false, downloaded: true });
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});

describe('round4 2-10 - cache.put respects stall timeout and abort', () => {
  it('hanging put times out, and a late-completing put is deleted', async () => {
    const putGate: { resolve: (() => void) | null } = { resolve: null };
    const { deleteSpy } = stubCaches(
      () =>
        new Promise<void>((resolve) => {
          putGate.resolve = resolve;
        })
    );
    vi.stubGlobal('fetch', okFetch());

    await expect(
      cacheAndDownloadAudio(AUDIO_URL, '001.mp3', false, undefined, {
        timeoutMs: 20,
      })
    ).rejects.toThrow(/انتهت مهلة تنزيل الصوت/);

    // الحفظ المتأخر يكتمل بعد حكم المهلة: إدخاله يُحذف حتى لا
    // يبقى «محفوظاً» خلاف الحكم المعلن.
    putGate.resolve?.();
    await vi.waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(AUDIO_URL);
    });
  });

  it('external abort during put rejects AbortError and late put is deleted', async () => {
    const putGate: { resolve: (() => void) | null } = { resolve: null };
    let putStarted: (() => void) | null = null;
    const started = new Promise<void>((resolve) => {
      putStarted = resolve;
    });
    const { deleteSpy } = stubCaches(() => {
      putStarted?.();
      return new Promise<void>((resolve) => {
        putGate.resolve = resolve;
      });
    });
    vi.stubGlobal('fetch', okFetch());

    const controller = new AbortController();
    const promise = cacheAndDownloadAudio(
      AUDIO_URL,
      '001.mp3',
      false,
      controller.signal
    );
    await started;
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });

    putGate.resolve?.();
    await vi.waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(AUDIO_URL);
    });
    expect(AUDIO_CACHE_NAME).toBe('sadiq-audio-v1');
  });
});

describe('round4 3-2 - no fake anchor download in native WebView', () => {
  it('cache failure in native WebView throws honestly, anchor never fires', async () => {
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
    };
    stubCaches(async () => {
      throw new Error('QuotaExceededError');
    });
    vi.stubGlobal('fetch', okFetch());
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    await expect(
      cacheAndDownloadAudio(AUDIO_URL, '001.mp3', true)
    ).rejects.toThrow(/تنزيل الملف غير متاح داخل التطبيق/);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('successful cache in native WebView reports cached only, not downloaded', async () => {
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
    };
    stubCaches(async () => {});
    vi.stubGlobal('fetch', okFetch());
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    const result = await cacheAndDownloadAudio(AUDIO_URL, '001.mp3', true);
    expect(result).toEqual({ cached: true, downloaded: false });
    expect(clickSpy).not.toHaveBeenCalled();
  });
});
