// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { KhatmaView } from '../src/components/KhatmaView';
import { OnboardingWizard } from '../src/components/OnboardingWizard';
import { SettingsView } from '../src/components/SettingsView';
import { getTodayDateString } from '../src/lib/arabic';
import { saveLastAyahOfDay } from '../src/lib/ayahOfDay';
import type { Ayah, KhatmaState, LastReadPosition } from '../src/types/quran';

/**
 * N4 - real click tests (graduating the static wiring guards of
 * 153/161/163). jsdom + @testing-library/react are devDependencies
 * only; no runtime dependency was added.
 */

beforeEach(() => {
  // No network in tests: the ayah-of-day fetch rejects immediately and
  // KhatmaView falls back to the (empty) local cache path.
  vi.stubGlobal('fetch', vi.fn(async () => {
    throw new Error('offline');
  }));
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function khatmaState(overrides: Partial<KhatmaState> = {}): KhatmaState {
  return {
    dailyGoalPages: 4,
    completedPages: [5],
    todayDate: getTodayDateString(),
    pagesReadToday: 1,
    reminderEnabled: false,
    reminderTime: '08:00',
    ...overrides,
  };
}

const LAST_READ: LastReadPosition = {
  page: 5,
  surahNumber: 2,
  surahName: 'البقرة',
  ayahNumber: 1,
  updatedAt: Date.now(),
};

describe('N4 - KhatmaView +1/-1 clicks (162)', () => {
  it('+1 adds the first unread page after last-read, -1 removes it again', () => {
    let state = khatmaState();
    const onUpdateKhatma = vi.fn(
      (updater: (prev: KhatmaState) => KhatmaState) => {
        state = updater(state);
      }
    );

    const { rerender } = render(
      <KhatmaView
        khatma={state}
        onUpdateKhatma={onUpdateKhatma}
        lastRead={LAST_READ}
        onJumpToPage={() => {}}
        isDark={false}
      />
    );

    fireEvent.click(screen.getByLabelText('إضافة صفحة مقروءة'));
    expect(onUpdateKhatma).toHaveBeenCalledTimes(1);
    expect(state.completedPages).toEqual([5, 6]);
    expect(state.pagesReadToday).toBe(2);

    // Re-render with the new state so -1 sees the updated counter.
    rerender(
      <KhatmaView
        khatma={state}
        onUpdateKhatma={onUpdateKhatma}
        lastRead={LAST_READ}
        onJumpToPage={() => {}}
        isDark={false}
      />
    );

    fireEvent.click(screen.getByLabelText('إنقاص صفحة'));
    expect(onUpdateKhatma).toHaveBeenCalledTimes(2);
    expect(state.completedPages).toEqual([5]);
    expect(state.pagesReadToday).toBe(1);
  });

  it('-1 is disabled when nothing was read today', () => {
    render(
      <KhatmaView
        khatma={khatmaState({ completedPages: [], pagesReadToday: 0 })}
        onUpdateKhatma={() => {}}
        lastRead={null}
        onJumpToPage={() => {}}
        isDark={false}
      />
    );
    expect(screen.getByLabelText('إنقاص صفحة')).toHaveProperty(
      'disabled',
      true
    );
  });
});

describe('169/F2 - stale ayah badge only for a previous day (offline fallback)', () => {
  const cachedAyah: Ayah = {
    number: 2,
    text: 'ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ',
    numberInSurah: 2,
    juz: 1,
    page: 2,
    surah: {
      number: 2,
      name: 'البقرة',
      englishName: 'Al-Baqara',
      englishNameTranslation: 'The Cow',
      numberOfAyahs: 286,
      revelationType: 'Medinan',
    },
  };

  function renderKhatma() {
    render(
      <KhatmaView
        khatma={khatmaState()}
        onUpdateKhatma={() => {}}
        lastRead={LAST_READ}
        onJumpToPage={() => {}}
        isDark={false}
      />
    );
  }

  function yesterdayOf(today: string): string {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  it('cached ayah from TODAY + fetch failure → shown with NO stale badge', async () => {
    saveLastAyahOfDay(cachedAyah, getTodayDateString());
    renderKhatma();
    await screen.findByText(cachedAyah.text);
    expect(screen.queryByText('آية الأمس (دون اتصال)')).toBeNull();
  });

  it('cached ayah from YESTERDAY + fetch failure → shown WITH the stale badge', async () => {
    saveLastAyahOfDay(cachedAyah, yesterdayOf(getTodayDateString()));
    renderKhatma();
    await screen.findByText(cachedAyah.text);
    expect(screen.getByText('آية الأمس (دون اتصال)')).not.toBeNull();
  });
});

describe('N4 - OnboardingWizard clicks (180)', () => {
  const reciters = [
    { id: 112, name: 'محمد صديق المنشاوي', moshaf: [] },
    { id: 92, name: 'ياسر الدوسري', moshaf: [] },
  ];

  function wizardProps() {
    return {
      reciters,
      recitersLoading: false,
      recitersError: null as string | null,
      onRetryReciters: vi.fn(),
      initialReciterId: 112,
      initialTheme: 'light' as const,
      initialDailyGoal: 4,
      initialReminderTime: '08:00',
      initialReminderEnabled: false,
      onDone: vi.fn(),
      onSkip: vi.fn(),
    };
  }

  it('skip calls onSkip without applying anything', () => {
    const props = wizardProps();
    render(<OnboardingWizard {...props} />);
    fireEvent.click(screen.getAllByText('تخطي')[0]);
    expect(props.onSkip).toHaveBeenCalledTimes(1);
    expect(props.onDone).not.toHaveBeenCalled();
  });

  it('walks the three steps and finishes with the chosen values', () => {
    const props = wizardProps();
    render(<OnboardingWizard {...props} />);

    // Step 1: pick the second reciter, then Next.
    fireEvent.click(screen.getByText('ياسر الدوسري'));
    fireEvent.click(screen.getByText('التالي'));

    // Step 2: pick dark theme, then Next.
    screen.getByText('المظهر');
    fireEvent.click(screen.getByText('داكن'));
    fireEvent.click(screen.getByText('التالي'));

    // Step 3: goal preset 10, then Finish.
    screen.getByText('الهدف اليومي');
    fireEvent.click(screen.getByText('١٠'));
    fireEvent.click(screen.getByText('إنهاء'));

    expect(props.onDone).toHaveBeenCalledTimes(1);
    expect(props.onDone).toHaveBeenCalledWith({
      defaultReciterId: 92,
      theme: 'dark',
      dailyGoalPages: 10,
      reminderEnabled: false,
      reminderTime: '08:00',
    });
  });

  it('O3: retry button actually refetches reciters and disables while loading', () => {
    const props = {
      ...wizardProps(),
      reciters: [] as typeof reciters,
      recitersError: 'تعذر تحميل قائمة القرّاء',
    };
    const { rerender } = render(<OnboardingWizard {...props} />);

    // Error state is shown honestly, retry is enabled.
    screen.getByText(/تعذر تحميل قائمة القرّاء/);
    const retry = screen.getByText('إعادة المحاولة') as HTMLButtonElement;
    expect(retry.disabled).toBe(false);
    fireEvent.click(retry);
    expect(props.onRetryReciters).toHaveBeenCalledTimes(1);

    // While the refetch is in flight the button stays, disabled,
    // with a visible loading status.
    rerender(<OnboardingWizard {...props} recitersLoading recitersError={null} />);
    const busy = screen.getByText('جارٍ إعادة المحاولة…') as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    screen.getByText('جارٍ إعادة تحميل قائمة القرّاء…');
    fireEvent.click(busy);
    expect(props.onRetryReciters).toHaveBeenCalledTimes(1);
  });
});

describe('N4 - SettingsView backup export (187)', () => {
  it('shows a clear message when file sharing is unsupported in this environment', async () => {
    render(
      <SettingsView
        settings={{
          theme: 'light',
          fontSize: 26,
          defaultReciterId: 112,
          tajweedEnabled: false,
        }}
        onUpdateSettings={() => {}}
        reciters={[]}
      />
    );
    fireEvent.click(screen.getByText('تصدير نسخة احتياطية'));
    // getByText throws if the message never appears.
    await screen.findByText(
      'مشاركة الملفات غير مدعومة على هذا الجهاز، فلا يمكن تصدير النسخة الاحتياطية منه حالياً.'
    );
  });
});
