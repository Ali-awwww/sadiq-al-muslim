// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SettingsView } from '../src/components/SettingsView';
import { TextReader } from '../src/components/TextReader';
import { UnderstandingView } from '../src/components/UnderstandingView';
import {
  fetchTafsirByAyah,
  resolveTafsirBook,
  TAFSIR_BOOKS,
} from '../src/lib/api';
import { buildBackupJson, parseBackupJson } from '../src/lib/backup';
import type { AppSettings, QuranMeta } from '../src/types/quran';

vi.mock('../src/context/AudioContext', () => ({
  useAudio: () => ({
    playAyahSample: vi.fn(),
  }),
}));

/**
 * مكتبة التفسير القابلة للاختيار (أمر علي 2026-12-11): ابن كثير
 * 14، الميسر 16، السعدي 91 من Quran.com — اختيار يُفعَّل فوراً
 * ويُحفظ، كاش مستقل لكل كتاب، فشل صادق يسمّي الكتاب بلا تبديل
 * صامت، والترجمة الإنجليزية منفصلة عن كتب التفسير.
 */

const META: QuranMeta = {
  surahs: {
    count: 1,
    references: [
      {
        number: 1,
        name: 'الفاتحة',
        englishName: 'Al-Faatiha',
        englishNameTranslation: 'The Opening',
        numberOfAyahs: 7,
        revelationType: 'Meccan',
      },
    ],
  },
  juzs: { count: 30, references: [] },
  pages: { count: 604, references: [] },
};

function tafsirResponse(bookId: number, text: string, resourceName = 'x') {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      tafsir: { resource_id: bookId, resource_name: resourceName, text },
    }),
  };
}

function surahResponse() {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      code: 200,
      data: {
        number: 1,
        name: 'سُورَةُ ٱلْفَاتِحَةِ',
        numberOfAyahs: 7,
        ayahs: [
          {
            number: 1,
            text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
            numberInSurah: 1,
            page: 1,
          },
        ],
      },
    }),
  };
}

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('tafsir library - book definitions', () => {
  it('offers Ibn Kathir, Muyassar and Saadi with Arabic names and authors', () => {
    expect(TAFSIR_BOOKS.map((b) => b.id)).toEqual([14, 16, 91]);
    expect(TAFSIR_BOOKS.map((b) => b.name)).toEqual([
      'تفسير ابن كثير',
      'التفسير الميسر',
      'تفسير السعدي',
    ]);
    for (const book of TAFSIR_BOOKS) {
      expect(book.author.length).toBeGreaterThan(0);
      expect(book.source).toBe('Quran.com');
    }
  });

  it('resolveTafsirBook falls back to Ibn Kathir for unknown/absent ids', () => {
    expect(resolveTafsirBook(undefined).id).toBe(14);
    expect(resolveTafsirBook(null).id).toBe(14);
    expect(resolveTafsirBook(999).id).toBe(14);
    expect(resolveTafsirBook(91).name).toBe('تفسير السعدي');
  });
});

describe('tafsir library - fetchTafsirByAyah', () => {
  it('fetches the chosen book and names it from our definition, not resource_name', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      expect(String(url)).toContain('/tafsirs/91/by_ayah/1:1');
      // المصدر يسمّي السعدي بالإنجليزية — لا تصل للمستخدم.
      return tafsirResponse(91, '<p>تفسير السعدي للفاتحة</p>', 'Arabic Saddi Tafseer');
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchTafsirByAyah(91, 1, 1);
    expect(res.data.bookId).toBe(91);
    expect(res.data.resourceName).toBe('تفسير السعدي');
    expect(res.data.text).toContain('السعدي');
  });

  it('Muyassar display name is Arabic-correct, not the source spelling', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => tafsirResponse(16, '<p>الميسر</p>', 'المیسر'))
    );
    const res = await fetchTafsirByAyah(16, 1, 1);
    expect(res.data.resourceName).toBe('التفسير الميسر');
  });

  it('cache is independent per book; old Ibn Kathir cache stays valid only for Ibn Kathir', async () => {
    // كاش قديم لابن كثير بلا ختم bookId.
    window.localStorage.setItem(
      'idb_fb_tafsir_qurancom_14_1_1',
      JSON.stringify({
        text: '<p>ابن كثير محفوظ</p>',
        resourceName: 'ابن كثير',
        surah: 1,
        ayah: 1,
      })
    );
    const fetchMock = vi.fn(async (url: string) => {
      expect(String(url)).toContain('/tafsirs/91/by_ayah/1:1');
      return tafsirResponse(91, '<p>السعدي من الشبكة</p>');
    });
    vi.stubGlobal('fetch', fetchMock);

    const ibnKathir = await fetchTafsirByAyah(14, 1, 1);
    expect(ibnKathir.fromCache).toBe(true);
    expect(ibnKathir.data.text).toContain('محفوظ');
    expect(fetchMock).not.toHaveBeenCalled();

    // الكاش نفسه لا يُخدم تحت اسم السعدي.
    const saadi = await fetchTafsirByAyah(91, 1, 1);
    expect(saadi.fromCache).toBe(false);
    expect(saadi.data.text).toContain('من الشبكة');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // والآن كاش السعدي مستقل يُخدم دون شبكة.
    const saadiCached = await fetchTafsirByAyah(91, 1, 1);
    expect(saadiCached.fromCache).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a cached entry stamped with another book is refetched', async () => {
    window.localStorage.setItem(
      'idb_fb_tafsir_qurancom_16_1_1',
      JSON.stringify({
        text: '<p>نص كتاب آخر</p>',
        resourceName: 'تفسير السعدي',
        surah: 1,
        ayah: 1,
        bookId: 91,
      })
    );
    const fetchMock = vi.fn(async () =>
      tafsirResponse(16, '<p>الميسر الصحيح</p>')
    );
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchTafsirByAyah(16, 1, 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.data.text).toContain('الصحيح');
  });

  it('failure names the chosen book and never falls back to another book', async () => {
    const fetchMock = vi.fn(async (_url: string) => ({
      ok: false,
      status: 404,
      json: async () => ({}),
    }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchTafsirByAyah(91, 1, 1)).rejects.toThrow(
      /تعذر تحميل تفسير السعدي/
    );
    // طلب واحد للكتاب المختار حصراً — لا تبديل صامت.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/tafsirs/91/');
  });

  it('a response from another book (resource_id mismatch) is refused naming the book', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => tafsirResponse(14, '<p>ابن كثير</p>'))
    );
    await expect(fetchTafsirByAyah(16, 1, 1)).rejects.toThrow(
      /لا يتوفر نص تفسير لهذه الآية في التفسير الميسر/
    );
  });

  it('missing text names the chosen book', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ tafsir: { resource_id: 91, text: '' } }),
      }))
    );
    await expect(fetchTafsirByAyah(91, 1, 1)).rejects.toThrow(
      /لا يتوفر نص تفسير لهذه الآية في تفسير السعدي/
    );
  });
});

describe('tafsir library - UnderstandingView', () => {
  function installFetch() {
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes('/surah/1/quran-uthmani')) return surahResponse();
      if (u.includes('/tafsirs/91/by_ayah/'))
        return tafsirResponse(91, '<p>نص السعدي</p>', 'Arabic Saddi Tafseer');
      if (u.includes('/tafsirs/16/by_ayah/'))
        return tafsirResponse(16, '<p>نص الميسر</p>', 'المیسر');
      if (u.includes('/tafsirs/14/by_ayah/'))
        return tafsirResponse(14, '<p>نص ابن كثير</p>', 'ابن كثير');
      if (u.includes('/surah/1/en.sahih'))
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            data: {
              number: 1,
              name: 'سُورَةُ ٱلْفَاتِحَةِ',
              numberOfAyahs: 7,
              ayahs: [
                { number: 1, text: 'In the name of Allah', numberInSurah: 1, page: 1 },
              ],
              edition: {
                identifier: 'en.sahih',
                language: 'en',
                name: 'Saheeh International',
                format: 'text',
                type: 'translation',
              },
            },
          }),
        };
      throw new Error(`unexpected fetch ${u}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('shows the book chosen in settings, switches instantly and persists the choice', async () => {
    installFetch();
    const onSelect = vi.fn();
    render(
      <UnderstandingView
        meta={META}
        initialSurah={1}
        initialAyah={1}
        isDark={false}
        tafsirBookId={91}
        onSelectTafsirBook={onSelect}
      />
    );
    // الكتاب المختار ظاهر بالاسم ونصه معروض.
    await waitFor(() => {
      expect(screen.getByText('نص السعدي')).toBeTruthy();
    });
    expect(
      screen.getByRole('heading', { name: 'تفسير السعدي' })
    ).toBeTruthy();

    // التبديل من الشاشة نفسها: تفعيل فوري + حفظ عبر الإعدادات.
    fireEvent.change(screen.getByLabelText('اختيار التفسير أو الترجمة'), {
      target: { value: '16' },
    });
    expect(onSelect).toHaveBeenCalledWith(16);
    await waitFor(() => {
      expect(screen.getByText('نص الميسر')).toBeTruthy();
    });
    expect(
      screen.getByRole('heading', { name: 'التفسير الميسر' })
    ).toBeTruthy();

    // الترجمة عرض مؤقت: لا تغيّر الكتاب المحفوظ.
    fireEvent.change(screen.getByLabelText('اختيار التفسير أو الترجمة'), {
      target: { value: 'en.sahih' },
    });
    await waitFor(() => {
      expect(screen.getByText(/In the name of Allah/)).toBeTruthy();
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('defaults to Ibn Kathir when no book was chosen', async () => {
    installFetch();
    render(
      <UnderstandingView meta={META} initialSurah={1} initialAyah={1} isDark={false} />
    );
    await waitFor(() => {
      expect(screen.getByText('نص ابن كثير')).toBeTruthy();
    });
    expect(
      screen.getByRole('heading', { name: 'تفسير ابن كثير' })
    ).toBeTruthy();
  });
});

describe('tafsir library - SettingsView section', () => {
  const baseSettings: AppSettings = {
    theme: 'light',
    fontSize: 26,
    defaultReciterId: 112,
    tajweedEnabled: false,
  };

  it('lists the three books with author and source, marking the chosen one', () => {
    render(
      <SettingsView
        settings={{ ...baseSettings, tafsirBookId: 91 }}
        onUpdateSettings={() => {}}
        reciters={[]}
      />
    );
    expect(screen.getByRole('heading', { name: 'كتاب التفسير' })).toBeTruthy();
    const saadi = screen.getByRole('button', { name: /تفسير السعدي/ });
    expect(saadi.getAttribute('aria-pressed')).toBe('true');
    expect(saadi.textContent).toContain('عبد الرحمن بن ناصر السعدي');
    expect(saadi.textContent).toContain('Quran.com');
    expect(
      screen
        .getByRole('button', { name: /تفسير ابن كثير/ })
        .getAttribute('aria-pressed')
    ).toBe('false');
    expect(screen.getByRole('button', { name: /التفسير الميسر/ })).toBeTruthy();
  });

  it('choosing a book writes tafsirBookId into settings', () => {
    const holder: { next: AppSettings | null } = { next: null };
    render(
      <SettingsView
        settings={baseSettings}
        onUpdateSettings={(updater) => {
          holder.next = updater(baseSettings);
        }}
        reciters={[]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /التفسير الميسر/ }));
    expect(holder.next?.tafsirBookId).toBe(16);
  });
});

describe('tafsir library - backup', () => {
  it('the chosen book round-trips through backup export/import', () => {
    const settings = JSON.stringify({
      theme: 'dark',
      fontSize: 26,
      defaultReciterId: 112,
      tajweedEnabled: true,
      tafsirBookId: 91,
    });
    const store = {
      getItem: (key: string) =>
        key === 'sadiq_settings_v1' ? settings : null,
    };
    const restored = parseBackupJson(buildBackupJson(store));
    const restoredSettings = restored['sadiq_settings_v1'] as {
      tafsirBookId?: number;
    };
    expect(restoredSettings.tafsirBookId).toBe(91);
  });

  it('a non-numeric tafsirBookId in a backup is rejected', () => {
    const json = JSON.stringify({
      formatVersion: 1,
      app: 'sadiq-al-muslim',
      exportedAt: new Date().toISOString(),
      data: {
        sadiq_settings_v1: {
          theme: 'light',
          fontSize: 26,
          defaultReciterId: 112,
          tajweedEnabled: false,
          tafsirBookId: 'saadi',
        },
      },
    });
    expect(() => parseBackupJson(json)).toThrow(/كتاب تفسير غير صالح/);
  });
});

describe('tafsir library - TextReader sheet', () => {
  it('the ayah sheet shows the chosen book by name and fetches it', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    );
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes('/surah/1/quran-uthmani')) return surahResponse();
      if (u.includes('/tafsirs/16/by_ayah/'))
        return tafsirResponse(16, '<p>نص الميسر في الورقة</p>', 'المیسر');
      throw new Error(`unexpected fetch ${u}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <TextReader
        surahNumber={1}
        surahName="الفاتحة"
        meta={null}
        anchorGlobalAyah={1}
        audioGlobalAyah={null}
        isAudioPlaying={false}
        hasActiveAudio={false}
        textSizePercent={100}
        tafsirBookId={16}
        onVisiblePageChange={() => {}}
        onToggleControls={() => {}}
      />
    );
    const ayah = await screen.findByRole('button', {
      name: /الآية ١ من سورة الفاتحة/,
    });
    fireEvent.keyDown(ayah, { key: 'Enter' });
    await screen.findByRole('dialog');
    expect(screen.getByText(/التفسير الميسر · الآية/)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('نص الميسر في الورقة')).toBeTruthy();
    });
  });
});
