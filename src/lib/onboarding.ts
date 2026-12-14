/**
 * معالج الإعداد الأولي (180): يُعرض مرة واحدة عند أول فتح،
 * 3 خطوات قابلة للتخطي بالكامل، ولا يمنع الوصول للقارئ أبداً.
 * الخطوات تكتب في مفاتيح موجودة أصلاً (الإعدادات والختمة)؛
 * المفتاح الجديد الوحيد هو «شوهد» نفسه.
 */

export const ONBOARDING_DONE_KEY = 'sadiq_onboarding_done_v1';

/** هل أُكمل المعالج أو تُخطّى من قبل؟ أي قيمة مخزنة تعني «شوهد». */
export function isOnboardingDone(raw: string | null | undefined): boolean {
  return raw !== null && raw !== undefined && raw !== '';
}

/** خطوات المعالج بالترتيب (للعرض والاختبار). */
export const ONBOARDING_STEPS = ['reciter', 'theme', 'goal'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** الخطوة التالية، أو null بعد الأخيرة. */
export function nextOnboardingStep(step: OnboardingStep): OnboardingStep | null {
  const idx = ONBOARDING_STEPS.indexOf(step);
  if (idx < 0 || idx + 1 >= ONBOARDING_STEPS.length) return null;
  return ONBOARDING_STEPS[idx + 1];
}

/** يتحقق من وقت تذكير HH:MM قبل حفظه من المعالج. */
export function isValidReminderTime(value: string): boolean {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  return m !== null;
}

/** يتحقق من هدف يومي (صفحات 1..100) قبل حفظه من المعالج. */
export function isValidDailyGoal(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 100;
}

/**
 * يصحّح هدفاً يومياً مدخلاً إلى عدد صحيح صالح للحفظ (كونان 6):
 * يُقرَّب لأقرب عدد صحيح ثم يُقصّ بين 1 و100، فلا يبقى عشري
 * مثل 4.5 تعلن رسالة التصحيح بقاءه ثم يُستبدل بالافتراضي عند
 * الإنهاء. القيمة غير العددية تصبح 1. الناتج دائماً يحقق
 * isValidDailyGoal، فما يُعرض في الرسالة هو ما يُحفظ فعلاً.
 */
export function correctDailyGoal(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(100, Math.round(value)));
}
