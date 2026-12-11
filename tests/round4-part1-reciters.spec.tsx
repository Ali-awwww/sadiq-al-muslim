// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecitersView } from '../src/components/RecitersView';
import {
  cacheAndDownloadAudio,
  deleteCachedAudio,
  isAudioUrlCached,
} from '../src/lib/cache';
import type { QuranMeta, Reciter } from '../src/types/quran';

vi.mock('../src/context/AudioContext', () => ({
  useAudio: () => ({
    activeTrack: null,
    isPlaying: false,
    isLoading: false,
    duration: 0,
    playSurahFromReciter: vi.fn(),
    togglePlayPause: vi.fn(),
  }),
}));

vi.mock('../src/lib/cache', () => ({
  cacheAndDownloadAudio: vi.fn(),
  deleteCachedAudio: vi.fn(async () => true),
  isAudioUrlCached: vi.fn(async () => false),
}));

const cacheMock = vi.mocked(cacheAndDownloadAudio);
const deleteMock = vi.mocked(deleteCachedAudio);
const isCachedMock = vi.mocked(isAudioUrlCached);

const META: QuranMeta = {
  surahs: {
    count: 2,
    references: [
      {
        number: 1,
        name: 'سُورَةُ ٱلْفَاتِحَةِ',
        englishName: 'Al-Faatiha',
        englishNameTranslation: 'The Opening',
        numberOfAyahs: 7,
        revelationType: 'Meccan',
      },
      {
        number: 2,
        name: 'سُورَةُ ٱلْبَقَرَةِ',
        englishName: 'Al-Baqara',
        englishNameTranslation: 'The Cow',
        numberOfAyahs: 286,
        revelationType: 'Medinan',
      },
    ],
  },
  juzs: { count: 30, references: [] },
  pages: { count: 604, references: [] },
};

const RECITERS: Reciter[] = [
  {
    id: 112,
    name: 'محمد صديق المنشاوي',
    moshaf: [
      {
        id: 112,
        name: 'حفص عن عاصم - مرتل',
        server: 'https://server.example/minsh/',
        surah_total: 114,
        moshaf_type: 1,
        surah_list: '1,2',
      },
      {
        id: 113,
        name: 'المصحف المجود',
        server: 'https://server.example/mujawwad/',
        surah_total: 114,
        moshaf_type: 2,
        surah_list: '1,2',
      },
    ],
  },
];

function renderAndOpen() {
  render(
    <RecitersView
      reciters={RECITERS}
      loading={false}
      error={null}
      onRetry={() => {}}
      meta={META}
      selectedDefaultReciterId={112}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /محمد صديق المنشاوي/ }));
}

describe('round4 part1 - RecitersView', () => {
  beforeEach(() => {
    window.localStorage.clear();
    cacheMock.mockReset();
    deleteMock.mockReset().mockResolvedValue(true);
    isCachedMock.mockReset().mockResolvedValue(false);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('§1 remainder: Eastern Arabic digit search «٢» finds Al-Baqara', () => {
    renderAndOpen();
    fireEvent.change(screen.getByLabelText(/بحث السور/), {
      target: { value: '٢' },
    });
    expect(screen.getByText('سُورَةُ ٱلْبَقَرَةِ')).toBeTruthy();
    expect(screen.queryByText('سُورَةُ ٱلْفَاتِحَةِ')).toBeNull();
  });

  it('3-2: single download that only downloaded a file says so, no «محفوظ» badge', async () => {
    cacheMock.mockResolvedValue({ cached: false, downloaded: true });
    renderAndOpen();
    fireEvent.click(
      screen.getAllByRole('button', { name: /حفظ سُورَةُ ٱلْفَاتِحَةِ للاستماع/ })[0]
    );
    await waitFor(() => {
      expect(screen.getByText(/نُزّل ملف سورة/)).toBeTruthy();
    });
    expect(screen.getByText(/تعذّر حفظها داخل التطبيق/)).toBeTruthy();
    expect(screen.queryByText('محفوظ')).toBeNull();
  });

  it('3-13: failed delete of a cached surah is announced and badge stays truthful', async () => {
    isCachedMock.mockResolvedValue(true);
    deleteMock.mockResolvedValue(false);
    renderAndOpen();
    await waitFor(() => {
      expect(screen.getAllByText('محفوظ').length).toBeGreaterThan(0);
    });
    fireEvent.click(
      screen.getAllByRole('button', { name: /حذف النسخة المحفوظة من سورة/ })[0]
    );
    fireEvent.click(
      screen.getByRole('button', { name: /تأكيد حذف النسخة المحفوظة/ })
    );
    await waitFor(() => {
      expect(screen.getByText(/تعذّر حذف النسخة المحفوظة/)).toBeTruthy();
    });
    expect(screen.getByText(/ما زالت محفوظة/)).toBeTruthy();
    expect(screen.getAllByText('محفوظ').length).toBeGreaterThan(0);
  });

  it('2-11: initial cachedUrls scan resolving late does not overwrite a newer local save', async () => {
    const scanResolvers: Array<(v: boolean) => void> = [];
    isCachedMock.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          scanResolvers.push(resolve);
        })
    );
    cacheMock.mockResolvedValue({ cached: true, downloaded: false });
    renderAndOpen();

    // حفظ محلي يكتمل أثناء مسح أولي لم يحلّ بعد.
    fireEvent.click(
      screen.getAllByRole('button', { name: /حفظ سُورَةُ ٱلْفَاتِحَةِ للاستماع/ })[0]
    );
    await waitFor(() => {
      expect(screen.getByText('محفوظ')).toBeTruthy();
    });

    // المسح القديم يحلّ الآن بقيمة false للكل — لا يطمس الحفظ.
    await act(async () => {
      scanResolvers.forEach((resolve) => resolve(false));
    });
    expect(screen.getByText('محفوظ')).toBeTruthy();
  });

  it('2-1 + 4-5: album progress is a labelled progressbar; summary stays in its own moshaf context and retry uses it', async () => {
    let rejectSecond: ((e: Error) => void) | null = null;
    cacheMock
      .mockResolvedValueOnce({ cached: true, downloaded: false })
      .mockImplementationOnce(
        () =>
          new Promise<{ cached: boolean; downloaded: boolean }>(
            (_resolve, reject) => {
              rejectSecond = reject;
            }
          )
      );
    renderAndOpen();
    fireEvent.click(screen.getByRole('button', { name: /حفظ السور المتوفرة/ }));

    const bar = await screen.findByRole('progressbar', {
      name: /تقدم حفظ السور/,
    });
    await waitFor(() => {
      expect(bar.getAttribute('aria-valuenow')).toBe('1');
    });
    expect(bar.getAttribute('aria-valuemax')).toBe('2');
    expect(screen.getByText(/جارٍ حفظ السور للاستماع دون اتصال: حُفظت ١ من ٢/)).toBeTruthy();

    // السورة الثانية تفشل: ملخص في سياق المصحف الأول.
    await act(async () => {
      rejectSecond?.(new Error('تعذّر الحفظ دون اتصال'));
    });
    await waitFor(() => {
      expect(screen.getByText(/تعذّر حفظ سورة واحدة/)).toBeTruthy();
    });

    // تبديل المصحف: الملخص لا يبعث في السياق الآخر.
    fireEvent.click(screen.getByRole('button', { name: 'المصحف المجود' }));
    expect(screen.queryByText(/تعذّر حفظ سورة واحدة/)).toBeNull();
    expect(
      screen.queryByRole('button', { name: /إعادة محاولة حفظ السور الفاشلة/ })
    ).toBeNull();

    // العودة لسياقه: يظهر، وإعادته تنزّل من خادم المصحف الأول.
    fireEvent.click(screen.getByRole('button', { name: 'حفص عن عاصم - مرتل' }));
    const retry = await screen.findByRole('button', {
      name: /إعادة محاولة حفظ السور الفاشلة/,
    });
    cacheMock.mockResolvedValue({ cached: true, downloaded: false });
    fireEvent.click(retry);
    await waitFor(() => {
      expect(cacheMock).toHaveBeenCalledTimes(3);
    });
    expect(cacheMock.mock.calls[2][0]).toBe(
      'https://server.example/minsh/002.mp3'
    );
  });

  it('2-1: cancelling by switching moshaf does not resurrect the summary in the new context', async () => {
    cacheMock.mockImplementation(
      (_url: string, _name: string, _dl: boolean, signal?: AbortSignal) =>
        new Promise<{ cached: boolean; downloaded: boolean }>((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        })
    );
    renderAndOpen();
    fireEvent.click(screen.getByRole('button', { name: /حفظ السور المتوفرة/ }));
    await screen.findByRole('progressbar', { name: /تقدم حفظ السور/ });

    fireEvent.click(screen.getByRole('button', { name: 'المصحف المجود' }));
    // الحلقة انتهت بالإلغاء وكتبت ملخصها مربوطاً بسياقه الأصلي.
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /حفظ السور المتوفرة/ })
      ).toBeTruthy();
    });
    expect(screen.queryByText(/أُلغي الحفظ/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'حفص عن عاصم - مرتل' }));
    expect(await screen.findByText(/أُلغي الحفظ/)).toBeTruthy();
  });

  it('3-11: durations are probed only for rows actually displayed (IntersectionObserver), not eagerly on open/search', async () => {
    const audioSrcs: string[] = [];
    class FakeAudio {
      preload = '';
      duration = 123;
      private listeners = new Map<string, Array<() => void>>();
      addEventListener(name: string, fn: () => void) {
        this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]);
      }
      removeEventListener() {}
      removeAttribute() {}
      load() {}
      set src(value: string) {
        audioSrcs.push(value);
        queueMicrotask(() =>
          (this.listeners.get('loadedmetadata') ?? []).forEach((fn) => fn())
        );
      }
    }
    vi.stubGlobal('Audio', FakeAudio);

    let ioCallback: IntersectionObserverCallback | null = null;
    const observed: Element[] = [];
    class FakeIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCallback = cb;
      }
      observe(el: Element) {
        observed.push(el);
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', FakeIO);

    renderAndOpen();
    // فتح الألبوم وحده لا يفحص شيئاً قبل ظهور الصفوف فعلاً.
    expect(audioSrcs).toHaveLength(0);
    expect(observed.length).toBeGreaterThan(0);

    // تغيير البحث أيضاً لا يطلق فحصاً استباقياً.
    fireEvent.change(screen.getByLabelText(/بحث السور/), {
      target: { value: 'البقرة' },
    });
    expect(audioSrcs).toHaveLength(0);

    // صف البقرة ظهر فعلاً في الشاشة: يُفحص وحده وتُعرض مدته.
    const baqaraRow = observed[observed.length - 1];
    await act(async () => {
      ioCallback?.(
        [{ isIntersecting: true, target: baqaraRow } as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
    });
    expect(audioSrcs).toEqual(['https://server.example/minsh/002.mp3']);
    await waitFor(() => {
      expect(screen.getByText('٠٢:٠٣')).toBeTruthy();
    });
  });

  it('4-14: favourite chip carries an explicit visible «إزالة» affordance', async () => {
    window.localStorage.setItem('sadiq_favourite_surahs_v1', JSON.stringify([2]));
    render(
      <RecitersView
        reciters={RECITERS}
        loading={false}
        error={null}
        onRetry={() => {}}
        meta={META}
        selectedDefaultReciterId={112}
      />
    );
    fireEvent.click(
      screen.getByRole('button', { name: /المفضلة وقوائم التشغيل/ })
    );
    const chip = await screen.findByRole('button', {
      name: /إزالة سُورَةُ ٱلْبَقَرَةِ من المفضلة/,
    });
    expect(chip.textContent).toContain('إزالة');
    // السلوك نفسه لم يتغير: النقر يزيل من المفضلة.
    fireEvent.click(chip);
    await waitFor(() => {
      expect(
        screen.queryByRole('button', {
          name: /إزالة سُورَةُ ٱلْبَقَرَةِ من المفضلة/,
        })
      ).toBeNull();
    });
  });
});
