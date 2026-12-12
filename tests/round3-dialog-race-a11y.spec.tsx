// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { useDialogFocus } from '../src/hooks/useDialogFocus';
import { ReciterSheet } from '../src/components/ReciterSheet';
import { OnboardingWizard } from '../src/components/OnboardingWizard';
import { UpdateInstallButton } from '../src/components/UpdateInstallButton';
import { ListenButton } from '../src/components/ListenButton';
import { TajweedText } from '../src/components/TajweedText';
import { TextReader } from '../src/components/TextReader';
import { UnderstandingView } from '../src/components/UnderstandingView';
import type { QuranMeta } from '../src/types/quran';

vi.mock('../src/context/AudioContext', () => ({
  useAudio: () => ({ playAyahSample: vi.fn() }),
}));

/**
 * الجولة ٣ — بنود 2-3، 3-3، 3-4، 4-1، 4-2، 4-4، 4-5، 4-12، 4-19
 * في ملفات: UnderstandingView، TextReader، ReciterSheet،
 * OnboardingWizard، UpdateInstallButton، ListenButton، TajweedText
 * وخطاف useDialogFocus الجديد.
 */

function DialogHarness() {
  const [open, setOpen] = useState(false);
  const ref = useDialogFocus(open, () => setOpen(false));
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        افتح
      </button>
      {open && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="نافذة">
          <button type="button">الأول</button>
          <button type="button">الأخير</button>
        </div>
      )}
    </div>
  );
}

describe('4-1 useDialogFocus', () => {
  afterEach(cleanup);

  it('focuses the container first (2-6), traps Tab, Escape closes and restores focus', () => {
    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'افتح' });
    opener.focus();
    fireEvent.click(opener);

    const first = screen.getByRole('button', { name: 'الأول' });
    const last = screen.getByRole('button', { name: 'الأخير' });
    // الجولة ٤ (2-6): الحاوية/العنوان أولاً لا أول زر.
    expect(document.activeElement).toBe(screen.getByRole('dialog'));

    // Shift+Tab from the container wraps to the last.
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab from the last wraps to the first.
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    // Shift+Tab from the first wraps to the last.
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Escape closes and focus returns to the opener.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('ReciterSheet: focus moves in, Escape closes, focus returns', () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            اختر قارئاً
          </button>
          <ReciterSheet
            open={open}
            onClose={() => setOpen(false)}
            reciters={[]}
            loading={false}
            error={null}
            onRetry={() => {}}
            selectedReciterId={112}
            onSelectReciter={() => {}}
          />
        </div>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'اختر قارئاً' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'اختيار القارئ' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('OnboardingWizard: focus moves in and Escape does not skip (2-5)', () => {
    const onSkip = vi.fn();
    render(
      <OnboardingWizard
        reciters={[{ id: 112, name: 'محمد صديق المنشاوي', moshaf: [] }]}
        recitersLoading={false}
        recitersError={null}
        onRetryReciters={() => {}}
        initialReciterId={112}
        initialTheme="light"
        initialDailyGoal={4}
        initialReminderTime="08:00"
        initialReminderEnabled={false}
        onDone={() => {}}
        onSkip={onSkip}
      />
    );
    const dialog = screen.getByRole('dialog', { name: 'الإعداد الأولي' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    // الجولة ٤ (2-5): Escape لا ينهي المعالج نهائياً.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onSkip).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'الإعداد الأولي' })).toBeTruthy();
  });
});

describe('2-3 UpdateInstallButton dismiss during the delay', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('dismissing guidance does not re-enable the download button before the delay ends', () => {
    const openSpy = vi.fn(() => null);
    Object.defineProperty(window, 'open', {
      value: openSpy,
      writable: true,
      configurable: true,
    });
    render(<UpdateInstallButton apkUrl="https://github.com/Ali-awwww/sadiq-al-muslim/releases/download/v1.5.10/app-release.apk" />);
    const main = screen.getByRole('button', {
      name: 'تحديث التطبيق',
    }) as HTMLButtonElement;
    fireEvent.click(main);
    expect(main.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'إخفاء إرشاد التحديث' }));
    // Still inside the 6s window: dismiss must not re-enable it.
    expect(main.disabled).toBe(true);
    fireEvent.click(main);
    expect(openSpy).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(main.disabled).toBe(false);
  });
});

describe('4-12 ListenButton surah name prefix', () => {
  afterEach(cleanup);

  it('does not duplicate «سورة» when the source name already carries it', () => {
    render(
      <ListenButton
        surahName="سُورَةُ ٱلْبَقَرَةِ"
        reciterName={null}
        isPlaying={false}
        onListen={() => {}}
      />
    );
    expect(
      screen.getByRole('button', { name: 'استمع إلى سورة ٱلْبَقَرَةِ' })
    ).toBeTruthy();
  });
});

describe('4-19 TajweedText non-colour distinction', () => {
  afterEach(cleanup);

  it('gives each rule a different underline style alongside its colour', () => {
    const { container } = render(
      <TajweedText text="نّ نْ قْ آ" enabled isDark={false} />
    );
    const spans = Array.from(container.querySelectorAll('span')) as HTMLElement[];
    // نقرأ الخاصية نفسها لا cssText: تسلسل jsdom يحذف «solid»
    // من المختصر لأنه القيمة الافتراضية رغم ضبطه صراحة.
    const underlineStyles = spans
      .map((el) => el.style.getPropertyValue('text-decoration-style'))
      .filter(Boolean);
    // ghunnah wavy, noon/tanwin solid, qalqalah dotted, madd double.
    expect(new Set(underlineStyles)).toEqual(
      new Set(['wavy', 'solid', 'dotted', 'double'])
    );
    expect(
      spans.some((el) => el.style.cssText.includes('underline'))
    ).toBe(true);
  });
});

const META: QuranMeta = {
  surahs: {
    count: 2,
    references: [
      {
        number: 1,
        name: 'الفاتحة',
        englishName: 'Al-Faatiha',
        englishNameTranslation: 'The Opening',
        numberOfAyahs: 7,
        revelationType: 'Meccan',
      },
      {
        number: 2,
        name: 'البقرة',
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

function jsonResponse(body: unknown) {
  return { ok: true, json: async () => body };
}

function surahBody(number: number, name: string, ayahText: string) {
  return {
    code: 200,
    data: {
      number,
      name,
      numberOfAyahs: 1,
      revelationType: 'Meccan',
      ayahs: [{ number: number * 10, text: ayahText, numberInSurah: 1, page: 1 }],
    },
  };
}

describe('3-3 UnderstandingView sequence guard', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('a stale surah/tafsir result never overwrites the newer selection', async () => {
    window.localStorage.clear();
    let resolveSurah1!: (v: unknown) => void;
    let resolveTafsir1!: (v: unknown) => void;
    const surah1Pending = new Promise((res) => {
      resolveSurah1 = res;
    });
    const tafsir1Pending = new Promise((res) => {
      resolveTafsir1 = res;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes('/surah/1/quran-uthmani')) return surah1Pending;
        if (u.includes('/surah/2/quran-uthmani'))
          return jsonResponse(surahBody(2, 'سُورَةُ ٱلْبَقَرَةِ', 'نص آية البقرة'));
        if (u.includes('by_ayah/1:1')) return tafsir1Pending;
        if (u.includes('by_ayah/2:1'))
          return jsonResponse({
            tafsir: { resource_id: 14, resource_name: 'ابن كثير', text: '<p>تفسير البقرة</p>' },
          });
        throw new Error(`unexpected fetch ${u}`);
      })
    );

    render(
      <UnderstandingView meta={META} initialSurah={1} initialAyah={1} isDark={false} />
    );
    // Switch to surah 2 while surah 1 is still in flight.
    fireEvent.change(screen.getByLabelText('السورة'), { target: { value: '2' } });
    await waitFor(() => {
      expect(screen.getByText('تفسير البقرة')).toBeTruthy();
    });
    expect(screen.getByText(/نص آية البقرة/)).toBeTruthy();

    // The stale surah-1 responses arrive late: nothing may change.
    await act(async () => {
      resolveSurah1(jsonResponse(surahBody(1, 'سُورَةُ ٱلْفَاتِحَةِ', 'نص آية الفاتحة')));
      resolveTafsir1(
        jsonResponse({
          tafsir: { resource_id: 14, resource_name: 'ابن كثير', text: '<p>تفسير الفاتحة</p>' },
        })
      );
    });
    expect(screen.queryByText('تفسير الفاتحة')).toBeNull();
    expect(screen.queryByText(/نص آية الفاتحة/)).toBeNull();
    expect(screen.getByText('تفسير البقرة')).toBeTruthy();
    expect(screen.getByText(/نص آية البقرة/)).toBeTruthy();

    // 4-4: the tafsir/tajweed switch exposes its pressed state.
    expect(
      screen
        .getByRole('button', { name: 'التفسير' })
        .getAttribute('aria-pressed')
    ).toBe('true');
    expect(
      screen
        .getByRole('button', { name: 'تلوين أحكام التجويد' })
        .getAttribute('aria-pressed')
    ).toBe('false');
  });
});

describe('3-4 + 4-1 + 4-2 TextReader', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    );
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function readerProps(surahNumber: number, surahName: string) {
    return {
      surahNumber,
      surahName,
      meta: null,
      anchorGlobalAyah: surahNumber * 10,
      audioGlobalAyah: null,
      isAudioPlaying: false,
      hasActiveAudio: false,
      textSizePercent: 100,
      onVisiblePageChange: () => {},
      onToggleControls: () => {},
    };
  }

  it('a stale surah load never replaces the newer surah text', async () => {
    let resolveSurah2!: (v: unknown) => void;
    const surah2Pending = new Promise((res) => {
      resolveSurah2 = res;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes('/surah/2/quran-uthmani')) return surah2Pending;
        if (u.includes('/surah/3/quran-uthmani'))
          return jsonResponse(surahBody(3, 'آل عمران', 'نص آية آل عمران'));
        throw new Error(`unexpected fetch ${u}`);
      })
    );
    const { rerender } = render(<TextReader {...readerProps(2, 'البقرة')} />);
    rerender(<TextReader {...readerProps(3, 'آل عمران')} />);
    await waitFor(() => {
      expect(screen.getByText(/نص آية آل عمران/)).toBeTruthy();
    });
    await act(async () => {
      resolveSurah2(jsonResponse(surahBody(2, 'البقرة', 'نص آية البقرة')));
    });
    expect(screen.queryByText(/نص آية البقرة/)).toBeNull();
    expect(screen.getByText(/نص آية آل عمران/)).toBeTruthy();
  });

  it('ayahs are keyboard-focusable, labelled with their text, and the tafsir sheet traps focus', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes('/surah/2/quran-uthmani'))
          return jsonResponse({
            code: 200,
            data: {
              number: 2,
              name: 'البقرة',
              numberOfAyahs: 2,
              revelationType: 'Medinan',
              ayahs: [
                { number: 8, text: 'الم', numberInSurah: 1, page: 2 },
                {
                  number: 9,
                  text: 'ذلك الكتاب لا ريب فيه',
                  numberInSurah: 2,
                  page: 2,
                },
              ],
            },
          });
        if (u.includes('by_ayah/'))
          return jsonResponse({
            tafsir: { resource_id: 14, resource_name: 'ابن كثير', text: '<p>تفسير الآية</p>' },
          });
        throw new Error(`unexpected fetch ${u}`);
      })
    );
    render(<TextReader {...readerProps(2, 'سورة البقرة')} />);

    // 4-2 + 4-12: label carries the ayah text, no duplicated «سورة».
    const ayah = await screen.findByRole('button', {
      name: /الآية ٢ من سورة البقرة: ذلك الكتاب لا ريب فيه/,
    });
    expect((ayah as HTMLElement).tabIndex).toBe(0);

    ayah.focus();
    fireEvent.keyDown(ayah, { key: 'Enter' });
    const sheet = await screen.findByRole('dialog');
    expect(sheet.getAttribute('aria-modal')).toBe('true');
    // Focus moved inside the sheet (4-1).
    expect(sheet.contains(document.activeElement)).toBe(true);
    await waitFor(() => {
      expect(screen.getByText('تفسير الآية')).toBeTruthy();
    });

    // Escape closes the sheet and returns focus to the ayah.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(ayah);

    // Space activates too.
    fireEvent.keyDown(ayah, { key: ' ' });
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});
