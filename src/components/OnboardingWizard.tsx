import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import {
  correctDailyGoal,
  isValidDailyGoal,
  isValidReminderTime,
  nextOnboardingStep,
  ONBOARDING_STEPS,
  type OnboardingStep,
} from '../lib/onboarding';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { toArabicDigits } from '../lib/arabic';
import type { Reciter, ThemeMode } from '../types/quran';

export interface OnboardingChoices {
  defaultReciterId: number;
  theme: ThemeMode;
  dailyGoalPages: number;
  reminderEnabled: boolean;
  reminderTime: string;
}

interface OnboardingWizardProps {
  reciters: Reciter[];
  /** O3: حالة جلب القرّاء عند الأب — الزر يعيد الجلب فعلياً. */
  recitersLoading: boolean;
  recitersError: string | null;
  onRetryReciters: () => void;
  initialReciterId: number;
  initialTheme: ThemeMode;
  initialDailyGoal: number;
  initialReminderTime: string;
  initialReminderEnabled: boolean;
  onDone: (choices: OnboardingChoices) => void;
  onSkip: () => void;
}

const STEP_TITLES: Record<OnboardingStep, string> = {
  reciter: 'القارئ الافتراضي',
  theme: 'المظهر',
  goal: 'الهدف اليومي',
};

/**
 * معالج الإعداد الأولي (180): 3 خطوات قابلة للتخطي بالكامل،
 * يُعرض مرة واحدة عند أول فتح. لا يمنع الوصول للقارئ أبداً —
 * «تخطي» في كل خطوة، وزر «إنهاء» يطبّق الاختيارات.
 */
export function OnboardingWizard({
  reciters,
  recitersLoading,
  recitersError,
  onRetryReciters,
  initialReciterId,
  initialTheme,
  initialDailyGoal,
  initialReminderTime,
  initialReminderEnabled,
  onDone,
  onSkip,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<OnboardingStep>('reciter');
  const [reciterId, setReciterId] = useState(initialReciterId);
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);
  const [dailyGoal, setDailyGoal] = useState(initialDailyGoal);
  const [reminderEnabled, setReminderEnabled] = useState(initialReminderEnabled);
  const [reminderTime, setReminderTime] = useState(initialReminderTime);
  // O3: إن طال غياب قائمة القرّاء نعرض حالة خطأ بدل «جارٍ تحميل» أبدي.
  const [recitersWaitExpired, setRecitersWaitExpired] = useState(false);
  const [recitersRetryTick, setRecitersRetryTick] = useState(0);
  // O3: أُطلقت إعادة جلب من الزر ولم تنتهِ بعد — يبقى الزر ظاهراً
  // معطّلاً مع بيان الحالة بدل أن يختفي أثناء التحميل.
  const [recitersRetrying, setRecitersRetrying] = useState(false);
  // F-O1: إخبار المستخدم بأي تصحيح لقيمة غير صالحة.
  const [goalCorrection, setGoalCorrection] = useState<string | null>(null);

  useEffect(() => {
    if (reciters.length > 0) {
      setRecitersWaitExpired(false);
      return;
    }
    setRecitersWaitExpired(false);
    const id = setTimeout(() => setRecitersWaitExpired(true), 8000);
    return () => clearTimeout(id);
  }, [reciters.length, recitersRetryTick]);

  useEffect(() => {
    if (!recitersLoading) setRecitersRetrying(false);
  }, [recitersLoading]);

  const retryReciters = () => {
    setRecitersRetrying(true);
    setRecitersRetryTick((v) => v + 1);
    onRetryReciters();
  };

  const choices: OnboardingChoices = {
    defaultReciterId: reciterId,
    theme,
    dailyGoalPages: isValidDailyGoal(dailyGoal) ? dailyGoal : 4,
    reminderEnabled,
    reminderTime: isValidReminderTime(reminderTime) ? reminderTime : '08:00',
  };

  const goNext = () => {
    const next = nextOnboardingStep(step);
    if (next) setStep(next);
    else onDone(choices);
  };

  // إدارة تركيز النافذة (4-1): المعالج مفتوح ما دام مركّباً.
  // Escape لا ينهيه (الجولة ٤، 2-5): كان بمثابة «تخطي» دائم يكتب
  // علم الإتمام فلا يعود المعالج أبداً، ولو قصد المستخدم إغلاق
  // قائمة منسدلة داخل خطوة — الإنهاء بزر «تخطي» الصريح فقط.
  const dialogRef = useDialogFocus(true, onSkip, { closeOnEscape: false });

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="الإعداد الأولي"
    >
      {/* حد ارتفاع + تمرير داخلي لمحتوى الخطوة (الجولة ٤، 3-4):
          في الأفقي/الخط الكبير لا تُقصّ الأطراف، وأزرار التنقل
          خارج منطقة التمرير فتبقى واصلة دائماً. */}
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black shadow-2xl">
        <h2 className="mb-1 text-base font-bold text-black dark:text-white">
          أهلاً بك في صديق المسلم
        </h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          يمكنك تغيير كل شيء لاحقاً من الإعدادات.
        </p>
        <p className="mt-2 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
          الخطوة {toArabicDigits(ONBOARDING_STEPS.indexOf(step) + 1)} من{' '}
          {toArabicDigits(ONBOARDING_STEPS.length)}
        </p>

        <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
          {ONBOARDING_STEPS.map((s) => (
            <span
              key={s}
              className={`h-1.5 flex-1 rounded-full ${
                s === step
                  ? 'bg-black dark:bg-white'
                  : 'bg-neutral-200 dark:bg-neutral-800'
              }`}
            />
          ))}
        </div>

        <h3 className="mt-4 text-sm font-bold text-black dark:text-white">
          {STEP_TITLES[step]}
        </h3>

        <div className="min-h-0 flex-1 overflow-y-auto">
        {step === 'reciter' && (
          <div className="mt-3 space-y-2">
            {reciters.length > 0 ? (
              reciters.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setReciterId(r.id)}
                  aria-pressed={reciterId === r.id}
                  className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-4 text-sm font-semibold ${
                    reciterId === r.id
                      ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-200 text-black dark:border-neutral-800 dark:text-white'
                  }`}
                >
                  <span>{r.name}</span>
                  {reciterId === r.id && <Check className="h-4 w-4" />}
                </button>
              ))
            ) : recitersError || recitersWaitExpired || recitersRetrying ? (
              <div className="space-y-2">
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs text-neutral-500 dark:text-neutral-400"
                >
                  {recitersLoading
                    ? 'جارٍ إعادة تحميل قائمة القرّاء…'
                    : `${recitersError ?? 'تعذّر تحميل قائمة القرّاء حتى الآن.'} يمكنك المتابعة وسيبقى القارئ الافتراضي الحالي.`}
                </p>
                <button
                  type="button"
                  onClick={retryReciters}
                  disabled={recitersLoading}
                  className="min-h-[44px] rounded-xl border border-neutral-300 px-4 text-xs font-bold text-black disabled:opacity-50 dark:border-neutral-700 dark:text-white"
                >
                  {recitersLoading ? 'جارٍ إعادة المحاولة…' : 'إعادة المحاولة'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                جارٍ تحميل قائمة القرّاء… يمكنك المتابعة وسيبقى القارئ
                الافتراضي الحالي.
              </p>
            )}
          </div>
        )}

        {step === 'theme' && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'light', label: 'فاتح' },
                { id: 'dark', label: 'داكن' },
                { id: 'system', label: 'النظام' },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                aria-pressed={theme === opt.id}
                className={`min-h-[48px] rounded-xl text-xs font-bold ${
                  theme === opt.id
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {step === 'goal' && (
          <div className="mt-3 space-y-4">
            <div>
              <label
                htmlFor="onboarding-goal"
                className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-400"
              >
                عدد الصفحات يومياً
              </label>
              <div className="flex items-center gap-2">
                {[4, 10, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setDailyGoal(preset);
                      setGoalCorrection(null);
                    }}
                    aria-pressed={dailyGoal === preset}
                    className={`min-h-[44px] rounded-lg px-4 text-xs font-bold tabular-nums ${
                      dailyGoal === preset
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {toArabicDigits(preset)}
                  </button>
                ))}
                <input
                  id="onboarding-goal"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={dailyGoal}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    // كونان 6: تقريب لعدد صحيح قبل العرض والحفظ،
                    // فتطابق رسالة التصحيح ما يُحفظ عند الإنهاء.
                    const corrected = correctDailyGoal(raw);
                    setDailyGoal(corrected);
                    setGoalCorrection(
                      isValidDailyGoal(raw)
                        ? null
                        : `الهدف المسموح من ١ إلى ١٠٠ صفحة، فصُحّح إلى ${toArabicDigits(corrected)}.`
                    );
                  }}
                  className="w-16 min-h-[44px] rounded-lg border border-neutral-200 bg-white px-2 text-center text-xs font-bold tabular-nums dark:border-neutral-800 dark:bg-black"
                />
              </div>
              {(goalCorrection || !isValidDailyGoal(dailyGoal)) && (
                <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {goalCorrection ??
                    `الهدف الحالي غير صالح، فسيُستخدم ${toArabicDigits(4)} صفحات.`}
                </p>
              )}
            </div>
            <div>
              <button
                type="button"
                onClick={() => setReminderEnabled((v) => !v)}
                aria-pressed={reminderEnabled}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-neutral-200 px-4 text-sm font-semibold dark:border-neutral-800"
              >
                <span>تذكير الورد اليومي</span>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                    reminderEnabled
                      ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-300 dark:border-neutral-700'
                  }`}
                >
                  {reminderEnabled && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
              {reminderEnabled && (
                <div className="mt-2 flex items-center gap-2">
                  <label
                    htmlFor="onboarding-reminder-time"
                    className="text-xs text-neutral-600 dark:text-neutral-400"
                  >
                    وقت التذكير
                  </label>
                  <input
                    id="onboarding-reminder-time"
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold tabular-nums dark:border-neutral-800 dark:bg-black"
                  />
                </div>
              )}
              {reminderEnabled && !isValidReminderTime(reminderTime) && (
                <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  الوقت غير مكتمل، فسيُستخدم ٠٨:٠٠ صباحاً.
                </p>
              )}
            </div>
          </div>
        )}

        {step === 'goal' && (
          <p className="mt-4 text-[11px] text-neutral-500 dark:text-neutral-400">
            «إنهاء» يطبّق اختياراتك، و«تخطي» يتجاهلها.
          </p>
        )}
        </div>
        <div className="mt-5 flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={goNext}
            className="min-h-[48px] flex-1 rounded-xl bg-black px-4 text-sm font-bold text-white dark:bg-white dark:text-black"
          >
            {step === 'goal' ? 'إنهاء' : 'التالي'}
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="min-h-[48px] flex-1 rounded-xl border border-neutral-300 px-4 text-sm font-bold text-black dark:border-neutral-700 dark:text-white"
          >
            تخطي
          </button>
        </div>
      </div>
    </div>
  );
}
