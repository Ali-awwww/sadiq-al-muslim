/**
 * خطة ختمة بالمدة (138) — دوال خالصة بلا اعتماد على React.
 *
 * الخطة ليست نظام هدف ثانياً: منتقي المدة يشتق الورد اليومي من
 * الصفحات المتبقية ويضبط `dailyGoalPages` القائم (وآلية الأيام
 * المتبقية نفسها)؛ وتُحفَظ ثلاثة حقول فقط في KhatmaState
 * (المدة + تاريخ البدء + المنجز عند البدء) لعرض التقدم مقابل
 * الخطة وما يلزم يومياً للحاق بها. تعديل الهدف يدوياً بعد ذلك
 * لا يلغي الخطة — الرقم «المطلوب يومياً» يُحسَب حياً من المتبقي
 * والأيام الباقية، لا من الهدف المضبوط.
 */
import { dateKeyToDayNumber } from './arabic';
import { countUniqueCompletedPages } from './khatmaLog';
import type { KhatmaState } from '../types/quran';

/** مدد خطط الختمة بالأيام (138). */
export const KHATMA_PLAN_DAYS = [30, 60, 90, 180, 365] as const;

export type KhatmaPlanDays = (typeof KHATMA_PLAN_DAYS)[number];

/** هل هذا العدد مدة خطة صالحة؟ */
export function isKhatmaPlanDays(value: unknown): value is KhatmaPlanDays {
  return (
    typeof value === 'number' &&
    (KHATMA_PLAN_DAYS as readonly number[]).includes(value)
  );
}

/** يتحقق من مدة خطة مخزنة — أي قيمة غير هاته تُرفَض. */
export function parseKhatmaPlanDays(value: unknown): KhatmaPlanDays | null {
  return isKhatmaPlanDays(value) ? value : null;
}

/**
 * الصفحات اليومية لإنهاء `remainingPages` في `days` يوماً —
 * التقريب دائماً للأعلى (خطة تُنهي في المدة، لا بعدها).
 * 604÷30≈21، ÷60≈11، ÷90≈7، ÷180≈4، ÷365≈2. صفر عند الاكتمال.
 */
export function planDailyPages(remainingPages: number, days: number): number {
  const remaining = Math.floor(remainingPages);
  if (!Number.isFinite(remaining) || remaining <= 0) return 0;
  const safeDays = Math.max(1, Math.floor(days) || 1);
  return Math.max(1, Math.ceil(remaining / safeDays));
}

/**
 * يطبّق خطة: يضبط الهدف اليومي المشتق ويحفظ أساس الخطة
 * (المدة + تاريخ البدء + المنجز لحظتها). اختيار خطة جديدة
 * يعيد أساسها من جديد.
 */
export function applyKhatmaPlan(
  prev: KhatmaState,
  days: KhatmaPlanDays,
  today: string
): KhatmaState {
  const completed = countUniqueCompletedPages(prev.completedPages);
  const remaining = 604 - completed;
  // N2 (REVIEW-1.4.17, 1.4.18): on an already-completed khatma the
  // derived goal would be 0 — keep the previous daily goal instead
  // of storing 0; the plan basis is still recorded (status: complete).
  const dailyGoalPages =
    remaining <= 0 ? prev.dailyGoalPages : planDailyPages(remaining, days);
  return {
    ...prev,
    dailyGoalPages,
    khatmaPlanDays: days,
    khatmaPlanStartedOn: today,
    khatmaPlanStartCompleted: completed,
  };
}

/** يلغي الخطة — الهدف اليومي يبقى كما هو (لا إعادة ضبط). */
export function clearKhatmaPlan(prev: KhatmaState): KhatmaState {
  const next = { ...prev };
  delete next.khatmaPlanDays;
  delete next.khatmaPlanStartedOn;
  delete next.khatmaPlanStartCompleted;
  return next;
}

export interface KhatmaPlanStatus {
  planDays: KhatmaPlanDays;
  startedOn: string;
  /** الأيام المنقضية منذ بدء الخطة (0 في يوم البدء). */
  daysElapsed: number;
  /** الأيام الباقية حتى نهاية المدة (0 عند انتهائها، لا سالبة أبداً). */
  daysLeft: number;
  /**
   * الأيام المنقضية بعد نهاية المدة وبقيت صفحات (0 في أول يوم
   * بعد النهاية، و0 ما دامت الخطة جارية أو اكتملت الختمة).
   */
  daysOverdue: number;
  /** الصفحات المتوقع إنجازها حتى اليوم بخط مستقيم من نقطة البدء. */
  expectedPages: number;
  /** الصفحات المنجزة فعلاً. */
  actualPages: number;
  /** الفرق: موجب = متقدم، سالب = متأخر. */
  pagesDiff: number;
  /** الصفحات اليومية اللازمة من الآن لإنهاء الخطة في موعدها. */
  dailyNeeded: number;
  /** اكتملت الختمة (لا صفحات متبقية). */
  isComplete: boolean;
  /** انتهت المدة وبقيت صفحات. */
  isOverdue: boolean;
}

/**
 * حالة الخطة اليوم: التقدم مقابل الخط المستقيم من نقطة البدء.
 * null عند غياب خطة صالحة (أو تاريخ بدء غير صالح).
 */
export function getKhatmaPlanStatus(
  state: KhatmaState,
  today: string
): KhatmaPlanStatus | null {
  const planDays = parseKhatmaPlanDays(state.khatmaPlanDays);
  const startedOn = state.khatmaPlanStartedOn;
  if (planDays === null || typeof startedOn !== 'string') return null;
  const startDay = dateKeyToDayNumber(startedOn);
  const todayDay = dateKeyToDayNumber(today);
  if (startDay === null || todayDay === null) return null;

  const daysElapsed = Math.max(0, todayDay - startDay);
  const daysLeft = Math.max(0, planDays - daysElapsed);
  const startCompleted = Math.max(
    0,
    Math.min(604, Math.floor(state.khatmaPlanStartCompleted ?? 0))
  );
  const remainingAtStart = 604 - startCompleted;
  const expectedPages = Math.min(
    604,
    startCompleted +
      Math.round(remainingAtStart * Math.min(1, daysElapsed / planDays))
  );
  const actualPages = countUniqueCompletedPages(state.completedPages);
  const remaining = Math.max(0, 604 - actualPages);
  const dailyNeeded =
    remaining === 0
      ? 0
      : daysLeft > 0
        ? Math.ceil(remaining / daysLeft)
        : remaining;
  return {
    planDays,
    startedOn,
    daysElapsed,
    daysLeft,
    // العدّاد لا يتجاوز المدة ولا يعلق عند «بقي ٠»: ما بعد
    // النهاية يُقاس أياماً منقضية منذ الانتهاء (1.6.3).
    daysOverdue:
      remaining > 0 ? Math.max(0, daysElapsed - planDays) : 0,
    expectedPages,
    actualPages,
    pagesDiff: actualPages - expectedPages,
    dailyNeeded,
    isComplete: remaining === 0,
    isOverdue: remaining > 0 && daysLeft === 0,
  };
}
