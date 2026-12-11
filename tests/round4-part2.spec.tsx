// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';
import { useDialogFocus } from '../src/hooks/useDialogFocus';
import { KhatmaView } from '../src/components/KhatmaView';
import { OnboardingWizard } from '../src/components/OnboardingWizard';
import { ReciterSheet } from '../src/components/ReciterSheet';
import { SettingsView } from '../src/components/SettingsView';
import { getTodayDateString } from '../src/lib/arabic';
import { shareAyahAsImage } from '../src/lib/shareImage';
import type { KhatmaState } from '../src/types/quran';

// محاكاة جزئية: fetchAyahByNumber وحده مُستبدَل (آية اليوم في
// الختمة)؛ بقية الوحدة حقيقية — الثوابت وتعريفات كتب التفسير
// (TAFSIR_BOOKS/resolveTafsirBook) كما في الإنتاج، فلا تنكسر
// المحاكاة كلما أُضيف تصدير جديد تستخدمه الإعدادات.
vi.mock('../src/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/api')>();
  return {
    ...actual,
    fetchAyahByNumber: vi.fn(async () => ({
      data: {
        number: 8,
        text: 'الم ذلك الكتاب',
        numberInSurah: 1,
        page: 2,
        surah: { number: 2, name: 'البقرة' },
      },
      fromCache: false,
    })),
  };
});

vi.mock('../src/lib/shareImage', () => ({
  shareAyahAsImage: vi.fn(async () => undefined),
}));

/**
 * الجولة ٤ — الجزء ٢: 2-2 تركيز التأكيدات المدمّرة، 2-3 واجهة
 * التذكير تطابق المجدول، 2-4 مكدّس النوافذ، 2-5 Escape في
 * المعالج، 2-6 تركيز الحاوية، 3-2 رسالة مشاركة صادقة، 3-4 حد
 * ارتفاع المعالج، 4-4 aria-valuetext، 4-6 أهداف لمس ورقة
 * القرّاء، 4-15 تغذية إشعار الاختبار في الويب.
 */

const shareMock = vi.mocked(shareAyahAsImage) as unknown as {
  mockReset: () => void;
  mockResolvedValue: (value: unknown) => void;
};

beforeEach(() => {
  window.localStorage.clear();
  shareMock.mockReset();
  shareMock.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (window as unknown as { Capacitor?: unknown }).Capacitor;
});

function installLN(overrides: Record<string, unknown> = {}) {
  const ln = {
    getPending: vi.fn(async () => ({ notifications: [{ id: 1 }] })),
    cancel: vi.fn(async () => {}),
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    schedule: vi.fn(async () => {}),
    ...overrides,
  };
  (window as unknown as { Capacitor: unknown }).Capacitor = {
    isNativePlatform: () => true,
    Plugins: { LocalNotifications: ln },
  };
  return ln;
}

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

function renderKhatma(initial: KhatmaState) {
  function Harness() {
    const [khatma, setKhatma] = useState(initial);
    return (
      <KhatmaView
        khatma={khatma}
        onUpdateKhatma={(updater) => setKhatma((prev) => updater(prev))}
        lastRead={null}
        onJumpToPage={() => {}}
        isDark={false}
      />
    );
  }
  return render(<Harness />);
}

describe('2-4 + 2-6 useDialogFocus stack and container focus', () => {
  it('focuses the container (title announced), not the close button', () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      const ref = useDialogFocus(open, () => setOpen(false));
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            افتح
          </button>
          {open && (
            <div ref={ref} role="dialog" aria-modal="true" aria-label="عنوان النافذة">
              <button type="button" aria-label="إغلاق">
                ×
              </button>
              <button type="button">فعل</button>
            </div>
          )}
        </div>
      );
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'افتح' }));
    expect(document.activeElement).toBe(
      screen.getByRole('dialog', { name: 'عنوان النافذة' })
    );
  });

  it('still focuses a leading input (search is the purpose of opening)', () => {
    function Harness() {
      const ref = useDialogFocus(true, () => {});
      return (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="بحث">
          <input aria-label="ابحث" />
          <button type="button">إغلاق</button>
        </div>
      );
    }
    render(<Harness />);
    expect(document.activeElement).toBe(screen.getByLabelText('ابحث'));
  });

  it('Escape closes only the top dialog; a second Escape closes the next', () => {
    function Harness() {
      const [lower, setLower] = useState(true);
      const [upper, setUpper] = useState(true);
      const lowerRef = useDialogFocus(lower, () => setLower(false));
      const upperRef = useDialogFocus(upper, () => setUpper(false));
      return (
        <div>
          {lower && (
            <div ref={lowerRef} role="dialog" aria-modal="true" aria-label="السفلية">
              <button type="button">سفلي</button>
            </div>
          )}
          {upper && (
            <div ref={upperRef} role="dialog" aria-modal="true" aria-label="العلوية">
              <button type="button">علوي</button>
            </div>
          )}
        </div>
      );
    }
    render(<Harness />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'العلوية' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'السفلية' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('safe mode focuses the cancel button, never the destructive one', () => {
    function Harness() {
      const ref = useDialogFocus(true, () => {}, { initialFocus: 'safe' });
      return (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="تأكيد">
          <button type="button">نعم، امسح</button>
          <button type="button" data-dialog-safe>
            إلغاء
          </button>
        </div>
      );
    }
    render(<Harness />);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'إلغاء' })
    );
  });
});

describe('2-2 destructive confirmations focus cancel', () => {
  it('khatma reset dialog focuses «إلغاء», not «نعم، امسح السجل»', async () => {
    renderKhatma(khatmaState());
    fireEvent.click(
      screen.getByRole('button', { name: 'إعادة ضبط سجل الختمة' })
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'إلغاء' })
    );
  });

  it('backup import dialog focuses «إلغاء», not «نعم، استورد»', async () => {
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
    const file = new File(
      [
        JSON.stringify({
          formatVersion: 1,
          app: 'sadiq-al-muslim',
          exportedAt: new Date().toISOString(),
          // بيانات صالحة غير فارغة: parseBackupJson يرفض النسخة
          // الفارغة (data: {}) عمداً فلا يفتح حوار التأكيد أصلاً.
          data: {
            sadiq_settings_v1: {
              theme: 'light',
              fontSize: 26,
              defaultReciterId: 112,
              tajweedEnabled: false,
            },
          },
        }),
      ],
      'backup.json',
      { type: 'application/json' }
    );
    fireEvent.change(screen.getByLabelText('اختيار ملف نسخة احتياطية'), {
      target: { files: [file] },
    });
    await screen.findByRole('dialog', {
      name: 'تأكيد استيراد النسخة الاحتياطية',
    });
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'إلغاء' })
    );
    expect(document.activeElement).not.toBe(
      screen.getByRole('button', { name: 'نعم، استورد' })
    );
  });
});

describe('2-5 + 3-4 onboarding wizard', () => {
  it('Escape does not skip/finish the wizard; the skip button still does', () => {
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
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onSkip).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'الإعداد الأولي' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'تخطي' }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('panel is height-capped with an internal scroll area and nav outside it', () => {
    const { container } = render(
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
        onSkip={() => {}}
      />
    );
    const panel = container.querySelector('[class*="max-h-"]');
    expect(panel).toBeTruthy();
    expect(panel?.className).toContain('flex-col');
    const scroller = container.querySelector('.overflow-y-auto');
    expect(scroller).toBeTruthy();
    // أزرار التنقل خارج منطقة التمرير فتبقى واصلة في الأفقي.
    expect(scroller?.contains(screen.getByRole('button', { name: 'التالي' }))).toBe(false);
    expect(scroller?.contains(screen.getByRole('button', { name: 'تخطي' }))).toBe(false);
  });
});

describe('2-3 reminder UI matches the scheduler', () => {
  it('failed time-change reschedule keeps it enabled at the previous time', async () => {
    // رفض الإذن: الجدولة الجديدة تفشل والقديمة تبقى حية.
    installLN({
      requestPermissions: vi.fn(async () => ({ display: 'denied' })),
    });
    renderKhatma(khatmaState({ reminderEnabled: true, reminderTime: '08:00' }));
    const input = screen.getByLabelText('وقت التذكير') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '09:30' } });
    await screen.findByText(/ما زال تذكير الورد اليومي مفعّلاً بوقته السابق/);
    // الواجهة ما زالت «مفعّل» والوقت المعروض هو وقت المجدول.
    expect(screen.getByRole('button', { name: 'إيقاف التذكير' })).toBeTruthy();
    expect(input.value).toBe('08:00');
  });

  it('time change during a pending disable is ignored — no schedule after cancel', async () => {
    let resolveCancel!: () => void;
    const ln = installLN({
      cancel: vi.fn(
        () =>
          new Promise<void>((res) => {
            resolveCancel = res;
          })
      ),
    });
    renderKhatma(khatmaState({ reminderEnabled: true, reminderTime: '08:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'إيقاف التذكير' }));
    // الإيقاف معلّق: تغيير الوقت الآن كان سيضع جدولة بعد الإلغاء.
    const input = screen.getByLabelText('وقت التذكير') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '09:30' } });
    expect(ln.schedule).not.toHaveBeenCalled();
    expect(input.value).toBe('08:00');
    await act(async () => {
      resolveCancel();
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'تفعيل التذكير' })).toBeTruthy();
    });
    expect(ln.schedule).not.toHaveBeenCalled();
    expect(input.value).toBe('08:00');
  });
});

describe('3-2 + 4-15 honest feedback', () => {
  it('share feedback never claims a download that did not happen', async () => {
    renderKhatma(khatmaState());
    const shareBtn = await screen.findByRole('button', {
      name: /مشاركة كصورة/,
    });
    fireEvent.click(shareBtn);
    const msg = await screen.findByText(/جُهّزت صورة الآية/);
    expect(msg.textContent).not.toContain('نُزّلت إلى جهازك');
    expect(msg.textContent).toContain('إن لم تظهر نافذة مشاركة أو تنزيل');
  });

  it('share feedback follows the actual outcome when reported', async () => {
    shareMock.mockResolvedValue('downloaded');
    renderKhatma(khatmaState());
    fireEvent.click(await screen.findByRole('button', { name: /مشاركة كصورة/ }));
    expect(await screen.findByText('نُزّلت صورة الآية إلى جهازك.')).toBeTruthy();
  });

  it('web test notification shows visible feedback', async () => {
    const created: string[] = [];
    class FakeNotification {
      static permission = 'granted';
      constructor(title: string) {
        created.push(title);
      }
    }
    vi.stubGlobal('Notification', FakeNotification);
    renderKhatma(khatmaState({ reminderEnabled: true }));
    fireEvent.click(screen.getByRole('button', { name: 'تجربة الإشعار' }));
    expect(await screen.findByText(/أُرسل إشعار تجريبي/)).toBeTruthy();
    expect(created).toHaveLength(1);
  });
});

describe('4-4 + 4-6 slider valuetext and touch targets', () => {
  it('font-size slider announces its value with a unit', () => {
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
    expect(
      screen
        .getByLabelText('حجم خط المصحف')
        .getAttribute('aria-valuetext')
    ).toBe('٢٦ بكسل');
  });

  it('reciter sheet retry buttons are at least 44px tall', () => {
    render(
      <ReciterSheet
        open
        onClose={() => {}}
        reciters={[]}
        loading={false}
        error="تعذّر التحميل"
        onRetry={() => {}}
        selectedReciterId={112}
        onSelectReciter={() => {}}
      />
    );
    expect(
      screen.getByRole('button', { name: /إعادة المحاولة/ }).className
    ).toContain('min-h-[44px]');
    cleanup();
    render(
      <ReciterSheet
        open
        onClose={() => {}}
        reciters={[]}
        loading={false}
        error={null}
        onRetry={() => {}}
        selectedReciterId={112}
        onSelectReciter={() => {}}
      />
    );
    expect(
      screen.getByRole('button', { name: /إعادة تحميل قائمة القرّاء/ })
        .className
    ).toContain('min-h-[44px]');
  });
});
