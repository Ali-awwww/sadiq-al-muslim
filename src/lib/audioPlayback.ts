/**
 * منطق تشغيل الصوت: السرعة، مؤقت النوم، وتكرار الآيات.
 *
 * دوال خالصة (pure) بلا اعتماد على React حتى تُختبر بوحدة vitest.
 * التخزين الدائم هنا عبر localStorage بمفاتيح مستقلة لا تتعارض مع
 * مفاتيح الختمة (sadiq_khatma_v1) ولا آخر قراءة (sadiq_last_read_v1).
 */
import { minutesLabel } from './arabic';
import {
  getSeekTimeSecondsForAyah,
  type AyahTimingSegment,
  type SurahWeightEntry,
} from './audioSync';

/** سرعات التشغيل المتاحة في المشغل (حتى 2x). */
export const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

/** خيارات مؤقت النوم بالدقائق. */
export const SLEEP_TIMER_OPTIONS_MINUTES = [5, 10, 15, 30, 60] as const;

/** خيارات عدد مرات تكرار النطاق (إجمالي عدد مرات التشغيل). */
export const REPEAT_COUNT_OPTIONS = [2, 3, 5, 10] as const;

/**
 * تكرار بلا نهاية (174): القيمة الحارسة 0 تعني «مستمر حتى الإيقاف».
 * ليست في REPEAT_COUNT_OPTIONS لأنها ليست عدداً — الواجهة تعرضها
 * كشريحة «مستمر ∞» منفصلة.
 */
export const REPEAT_INFINITE_COUNT = 0;

/** هل هذا العدد تكرار بلا نهاية؟ */
export function isInfiniteRepeat(count: number): boolean {
  return count === REPEAT_INFINITE_COUNT;
}

/**
 * هل يعيد محرك التكرار التشغيل مرة أخرى بعد إكمال `playsDone` مرة؟
 * التكرار المحدود يتوقف عند بلوغ العدد؛ اللانهائي لا يتوقف أبداً
 * (حتى يوقفه المستخدم أو يغيّر المسار).
 */
export function shouldRepeatAgain(playsDone: number, count: number): boolean {
  if (isInfiniteRepeat(count)) return true;
  return playsDone < count;
}

/** وضع مؤقت النوم: زمني بالدقائق، أو حدثي عند نهاية السورة (175). */
export type SleepMode = 'minutes' | 'endOfSurah';
export const SLEEP_MODE_KEY = 'sadiq_sleep_mode_v1';

/**
 * يتحقق من وضع نوم محفوظ قبل استخدامه — أي قيمة غير هاتين
 * السلسلتين حرفياً تُرفض (درس Quran Central 2.10.0: عطل تشغيل
 * بسبب إعداد مؤقت نوم محفوظ غير صالح).
 */
export function parseSleepMode(value: unknown): SleepMode | null {
  if (value === 'minutes' || value === 'endOfSurah') return value;
  return null;
}

/**
 * يزيح لحظة انتهاء مؤقت النوم بمقدار مدة الإيقاف المؤقت (164):
 * المؤقت لا يعدّ أثناء التوقف، فيُحفَظ المتبقي ويُستأنف مع التشغيل.
 */
export function shiftSleepTimerEndsAt(
  endsAt: number | null,
  pausedMs: number
): number | null {
  if (endsAt === null) return null;
  if (!Number.isFinite(pausedMs) || pausedMs <= 0) return endsAt;
  return endsAt + Math.round(pausedMs);
}

/**
 * مؤشر المسار التالي في قائمة التشغيل (176): يلتفّ إلى البداية
 * عند آخر عنصر إن كان تكرار القائمة مفعّلاً، وإلا -1 (توقف).
 */
export function nextQueueIndex(
  queueIndex: number,
  queueLength: number,
  repeatQueue: boolean
): number {
  if (queueLength <= 0 || queueIndex < 0) return -1;
  if (queueIndex + 1 < queueLength) return queueIndex + 1;
  return repeatQueue ? 0 : -1;
}

/**
 * نتيجة فحص التكرار عند لحظة معينة — الجزء الخالص من محرك
 * التكرار في AudioContext (بلا آثار جانبية): يعيد التشغيل، أو
 * اكتمل العدد المضبوط، أو لا تكرار نشط/لم يبلغ النطاق نهايته بعد.
 * يستخدمه `handleRepeatCheck` نفسه و`decideOnEnded`، فلا يتكرر
 * منطق الفحص في مكانين.
 */
export type RepeatCheckOutcome = 'loop' | 'exhausted' | 'inactive';

export function repeatCheckOutcome(params: {
  repeat: { settings: RepeatSettings; playsDone: number } | null;
  timings: AyahTimingSegment[];
  weights: SurahWeightEntry[];
  durationSeconds: number;
  currentTimeSec: number;
  /**
   * (1.4.17) حافة N2: true عند `ended` فقط — المسار انتهى فلا حدود
   * توقيت/أوزان ستظهر بعد الآن. تكرار محدود مسلَّح بلا حدود ميتٌ
   * عملياً (لا يمكن أن يعيد التشغيل أبداً لهذا المسار) فيُعامل
   * كمستنفَد ليُلغى بدل بقائه مسلَّحاً بـ playsDone قديمة.
   * اللانهائي لا يُلغى أبداً، وبلا تكرار لا شيء يتغير.
   */
  atTrackEnd?: boolean;
}): RepeatCheckOutcome {
  if (!params.repeat) return 'inactive';
  const bounds = getAyahRangeBounds({
    surahNumber: params.repeat.settings.surahNumber,
    fromAyah: params.repeat.settings.fromAyah,
    toAyah: params.repeat.settings.toAyah,
    timings: params.timings,
    weights: params.weights,
    durationSeconds: params.durationSeconds,
  });
  if (!bounds) {
    // أثناء التشغيل (لا atTrackEnd) تبقى 'inactive': قد تصل
    // التوقيتات/الأوزان بعد — إلغاء التكرار حينها سابق لأوانه.
    if (params.atTrackEnd && !isInfiniteRepeat(params.repeat.settings.count)) {
      return 'exhausted';
    }
    return 'inactive';
  }
  if (!hasReachedRangeEnd(params.currentTimeSec, bounds.endSec)) return 'inactive';
  const done = params.repeat.playsDone + 1;
  return shouldRepeatAgain(done, params.repeat.settings.count) ? 'loop' : 'exhausted';
}

/**
 * قرار `ended` في AudioContext: النوم عند نهاية السورة يسبق
 * التكرار — مع تكرار ∞ كان التكرار يعيد التشغيل دائماً فيُهزَم
 * النوم صامتاً فيدور التشغيل بلا نهاية. مؤقت الدقائق غير معنيّ
 * هنا: يُفحص أولاً في timeupdate ويبقى كما هو.
 */
export type OnEndedDecision = 'stop-sleep' | 'repeat' | 'next' | 'stop-end';

export function decideOnEnded(params: {
  sleepEndOfSurah: boolean;
  repeatOutcome: RepeatCheckOutcome;
  nextIndex: number;
}): OnEndedDecision {
  if (params.sleepEndOfSurah) return 'stop-sleep';
  if (params.repeatOutcome === 'loop') return 'repeat';
  return params.nextIndex >= 0 ? 'next' : 'stop-end';
}

/** خيارات فاصل الصمت بين التكرارات بالثواني. */
export const REPEAT_GAP_OPTIONS_SECONDS = [0, 2, 5, 10] as const;

export const PLAYBACK_SPEED_KEY = 'sadiq_playback_speed_v1';
/** يخزن لحظة انتهاء المؤقت (epoch ms) أو يُحذف عند الإلغاء. */
export const SLEEP_TIMER_KEY = 'sadiq_sleep_timer_v1';
/**
 * يخزن المدة المختارة بالدقائق (كونان 1.6.2): شريحة المؤقت
 * تُظهر المدة المختارة لا المتبقي — اختيار ٣٠ ثم مرور ١٥ كان
 * يُضيء شريحة ١٥. يُحذف مع المؤقت عند الإلغاء.
 */
export const SLEEP_TIMER_MINUTES_KEY = 'sadiq_sleep_timer_minutes_v1';

/** يتحقق من مدة مختارة محفوظة — خيار واجهة حرفي فقط، وإلا null. */
export function parseSleepTimerMinutes(value: unknown): number | null {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN;
  return (SLEEP_TIMER_OPTIONS_MINUTES as readonly number[]).includes(n)
    ? n
    : null;
}

/** يتحقق من سرعة مخزنة ويعيد 1 عند أي قيمة غير صالحة. */
export function parsePlaybackSpeed(value: unknown): number {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : NaN;
  if ((PLAYBACK_SPEEDS as readonly number[]).includes(n)) return n;
  return 1;
}

/** يحسب لحظة انتهاء مؤقت نوم من الآن (دقائق) — null تعني بلا مؤقت. */
export function sleepTimerEndsAtFromMinutes(
  minutes: number | null,
  nowMs: number = Date.now()
): number | null {
  if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) return null;
  return nowMs + Math.round(minutes * 60_000);
}

/** أقصى مؤقت نوم بالدقائق (أكبر خيار في الواجهة). */
export const SLEEP_TIMER_MAX_MINUTES = 60;

/**
 * استعادة وضع النوم المحفوظ/المستورد (كونان 1.6.2): وضعا النوم
 * متنافيان فلا يُستعادان معاً — نهاية السورة تسبق المؤقت — وموعد
 * المؤقت يُقصّ إلى ٦٠ دقيقة كحد أقصى فلا يبقى موعد بعد سنوات
 * «متبقياً» لا يوقف التلاوة أبداً.
 */
export function resolveRestoredSleep(
  modeRaw: unknown,
  timerRaw: unknown,
  nowMs: number = Date.now(),
  minutesRaw?: unknown
): { endOfSurah: boolean; endsAt: number | null; minutes: number | null } {
  if (parseSleepMode(modeRaw) === 'endOfSurah') {
    return { endOfSurah: true, endsAt: null, minutes: null };
  }
  const endsAt =
    typeof timerRaw === 'number'
      ? timerRaw
      : typeof timerRaw === 'string' && timerRaw.trim() !== ''
        ? Number(timerRaw)
        : NaN;
  if (!Number.isFinite(endsAt) || endsAt <= nowMs) {
    return { endOfSurah: false, endsAt: null, minutes: null };
  }
  return {
    endOfSurah: false,
    endsAt: Math.min(endsAt, nowMs + SLEEP_TIMER_MAX_MINUTES * 60_000),
    // المدة المختارة تبقى كما اختيرت ولو نقص المتبقي عنها؛
    // غيابها (مؤقت من إصدار أقدم) يعني لا شريحة مضيئة، لا تخمين
    // من المتبقي.
    minutes: parseSleepTimerMinutes(minutesRaw),
  };
}

/** هل انتهى مؤقت النوم؟ */
export function isSleepTimerExpired(endsAt: number | null, nowMs: number = Date.now()): boolean {
  return endsAt !== null && nowMs >= endsAt;
}

/** المتبقي من مؤقت النوم بالمللي ثانية (0 عند الانتهاء أو الغياب). */
export function sleepTimerRemainingMs(endsAt: number | null, nowMs: number = Date.now()): number {
  if (endsAt === null) return 0;
  return Math.max(0, endsAt - nowMs);
}

/** نص عربي قصير للمتبقي بصيغة عدد صحيحة، مثل «متبقٍ دقيقتان». */
export function formatSleepRemaining(remainingMs: number): string {
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `متبقٍ ${minutesLabel(minutes)}`;
}

/**
 * إعدادات تكرار الاستماع (أداة مراجعة بالاستماع — ليست اختبار حفظ).
 * count = إجمالي عدد مرات تشغيل النطاق؛ بعدها يستمر التشغيل طبيعياً
 * إلى الآية التالية بدل التوقف المفاجئ.
 */
export interface RepeatSettings {
  surahNumber: number;
  fromAyah: number;
  toAyah: number;
  count: number;
  gapSeconds: number;
}

/**
 * هل بيانات التكرار جاهزة؟ عدد آيات السورة > 0 يعني أن التوقيتات أو
 * الأوزان وصلت. الشرط نفسه الذي يرفضه `setRepeat` بصمت في
 * AudioContext — الواجهة تشاركه التعريف نفسه بدل تكرار الرقم.
 */
export function isRepeatDataReady(ayahCount: number): boolean {
  return Number.isFinite(ayahCount) && ayahCount >= 1;
}

/**
 * يطبّع نطاق التكرار: يقيد الآيتين بعدد آيات السورة ويبدلهما إن عُكستا،
 * ويقيد العدد والفاصل ضمن الخيارات المتاحة.
 */
export function normalizeRepeatSettings(
  input: Omit<RepeatSettings, 'surahNumber'> & { surahNumber: number },
  ayahCount: number
): RepeatSettings {
  const max = Math.max(1, Math.floor(ayahCount) || 1);
  const clampAyah = (n: number) => Math.max(1, Math.min(max, Math.floor(n) || 1));
  const from = clampAyah(input.fromAyah);
  const to = clampAyah(input.toAyah);
  // 0 = تكرار بلا نهاية (174) — يُقبل كما هو، لا يُقيد إلى 2..10.
  const count = isInfiniteRepeat(input.count)
    ? REPEAT_INFINITE_COUNT
    : (REPEAT_COUNT_OPTIONS as readonly number[]).includes(input.count)
      ? input.count
      : Math.max(2, Math.min(10, Math.floor(input.count) || 2));
  const gapSeconds = (REPEAT_GAP_OPTIONS_SECONDS as readonly number[]).includes(input.gapSeconds)
    ? input.gapSeconds
    : Math.max(0, Math.min(10, Math.floor(input.gapSeconds) || 0));
  return {
    surahNumber: Math.max(1, Math.min(114, Math.floor(input.surahNumber) || 1)),
    fromAyah: Math.min(from, to),
    toAyah: Math.max(from, to),
    count,
    gapSeconds,
  };
}

/**
 * حدود نطاق التكرار بالثواني داخل ملف صوت السورة.
 * البداية = بداية الآية الأولى، والنهاية = بداية الآية بعد الأخيرة
 * أو نهاية الملف إن كان النطاق يصل إلى آخر آية.
 * يرجع null عندما لا تتوفر بيانات توقيت ولا أوزان ولا مدة.
 */
export function getAyahRangeBounds(params: {
  surahNumber: number;
  fromAyah: number;
  toAyah: number;
  timings?: AyahTimingSegment[];
  weights?: SurahWeightEntry[];
  durationSeconds?: number;
}): { startSec: number; endSec: number } | null {
  const { surahNumber, fromAyah, toAyah, timings, weights } = params;
  const durationSeconds = params.durationSeconds ?? 0;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
  // بلا توقيتات ولا أوزان لا نعرف أين تنتهي الآية: بداية الآية 1 (0)
  // وحدها لا تكفي، وإلا كررنا السورة كلها ظناً أنها آية واحدة.
  if ((!timings || timings.length === 0) && (!weights || weights.length === 0)) {
    return null;
  }

  const startSec = getSeekTimeSecondsForAyah({
    surahNumber,
    ayahNumberInSurah: fromAyah,
    timings,
    durationSeconds,
    weights,
  });
  if (startSec === null) return null;

  // نهاية النطاق = بداية الآية التالية؛ إن لم توجد (آخر آية) فنهاية الملف.
  const nextStart = getSeekTimeSecondsForAyah({
    surahNumber,
    ayahNumberInSurah: toAyah + 1,
    timings,
    durationSeconds,
    weights,
  });
  const endSec = nextStart === null ? durationSeconds : nextStart;

  if (!Number.isFinite(endSec) || endSec - startSec < 0.5) return null;
  return { startSec, endSec: Math.min(endSec, durationSeconds) };
}

/**
 * هل بلغ التشغيل نهاية نطاق التكرار؟ (مع هامش صغير لتذبذب timeupdate).
 */
export function hasReachedRangeEnd(currentTimeSec: number, rangeEndSec: number): boolean {
  return currentTimeSec >= rangeEndSec - 0.05;
}
