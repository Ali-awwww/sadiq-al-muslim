/**
 * منطق تشغيل الصوت: السرعة، مؤقت النوم، وتكرار الآيات.
 *
 * دوال خالصة (pure) بلا اعتماد على React حتى تُختبر بوحدة vitest.
 * التخزين الدائم هنا عبر localStorage بمفاتيح مستقلة لا تتعارض مع
 * مفاتيح الختمة (sadiq_khatma_v1) ولا آخر قراءة (sadiq_last_read_v1).
 */
import { toArabicDigits } from './arabic';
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
/** خيارات فاصل الصمت بين التكرارات بالثواني. */
export const REPEAT_GAP_OPTIONS_SECONDS = [0, 2, 5, 10] as const;

export const PLAYBACK_SPEED_KEY = 'sadiq_playback_speed_v1';
/** يخزن لحظة انتهاء المؤقت (epoch ms) أو يُحذف عند الإلغاء. */
export const SLEEP_TIMER_KEY = 'sadiq_sleep_timer_v1';
/** وضع مؤقت النوم (175): دقائق أو «عند نهاية السورة». */
export const SLEEP_MODE_KEY = 'sadiq_sleep_mode_v1';
/** عدد مرات التكرار المختار (174): 0 تعني «مستمر ∞» بلا حد. */
export const REPEAT_COUNT_KEY = 'sadiq_repeat_count_v1';
/** هل يُكرَّر كل قائمة التشغيل عند بلوغ آخرها (176)؟ */
export const REPEAT_QUEUE_KEY = 'sadiq_repeat_queue_v1';
/** عدد مرات تكرار النطاق المتبقية — يُحفظ عند كل تكرار. */
export const REPEAT_LEFT_KEY = 'sadiq_repeat_left_v1';
/** قيمة التكرار التي تعني التكرار بلا نهاية (174). */
export const REPEAT_INFINITE_COUNT = 0;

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

/** هل قيمة التكرار هذه تعني تكراراً بلا نهاية (174)؟ */
export function isInfiniteRepeat(count: number): boolean {
  return count === REPEAT_INFINITE_COUNT;
}

/** يحلل عدد مرات التكرار المخزّن: 0 = ∞، وإلا القيمة الصالحة، و1 عند الغياب. */
export function parseRepeatCount(value: unknown): number {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : NaN;
  if (n === REPEAT_INFINITE_COUNT) return REPEAT_INFINITE_COUNT;
  if ((REPEAT_COUNT_OPTIONS as readonly number[]).includes(n)) return n;
  return 1;
}

/** يحلل مفتاح تكرار القائمة: '1' = مفعّل، وغيرها معطّل (176). */
export function parseRepeatQueue(value: unknown): boolean {
  return value === '1' || value === true;
}

export type SleepMode = { kind: 'minutes'; minutes: number } | { kind: 'surahEnd' };

/** يحلل وضع النوم المخزّن (175): 'surahEnd' أو دقائق صالحة، وnull عند الغياب. */
export function parseSleepMode(value: unknown): SleepMode | null {
  if (value === 'surahEnd') return { kind: 'surahEnd' };
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : NaN;
  if ((SLEEP_TIMER_OPTIONS_MINUTES as readonly number[]).includes(n)) {
    return { kind: 'minutes', minutes: n };
  }
  return null;
}

/** يحسب لحظة انتهاء مؤقت نوم من الآن (دقائق) — null تعني بلا مؤقت. */
export function sleepTimerEndsAtFromMinutes(
  minutes: number | null,
  nowMs: number = Date.now()
): number | null {
  if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) return null;
  return nowMs + Math.round(minutes * 60_000);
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

/** نص عربي قصير للمتبقي، مثل «متبقٍ ١٤ دقيقة». */
export function formatSleepRemaining(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins <= 0) {
    return `متبقٍ ${toArabicDigits(secs)} ثانية`;
  }
  if (secs === 0) {
    return `متبقٍ ${toArabicDigits(mins)} دقيقة`;
  }
  return `متبقٍ ${toArabicDigits(mins)} دقيقة و${toArabicDigits(secs)} ثانية`;
}

/**
 * يحوّل لحظة انتهاء مؤقت النوم بعد إيقاف التشغيل (164):
 * عند الإيقاف تُحفَظ اللحظة الجديدة = الآن + المتبقي، فيبقى
 * المؤقت متوقفاً لا يتقدم، وعند الاستئناف يُحسَب المتبقي منها.
 */
export function shiftSleepTimerEndsAt(
  endsAt: number | null,
  remainingMs: number,
  nowMs: number = Date.now()
): number | null {
  if (endsAt === null || remainingMs <= 0) return endsAt;
  return nowMs + Math.max(0, Math.round(remainingMs));
}

/**
 * ما الذي يفعله عنصر الصوت عند انتهائه؟
 * خالصة تماماً حتى تُختبر بوحدة vitest.
 *
 * القواعد:
 * - تكرار النطاق مفعّل (repeatOn + repeatEndAyah !== null):
 *   أعِد التشغيل من repeatStartAyah ما دام التكرار المتبقي > 0
 *   (أو بلا حد عند ∞)، وإلا امضِ للآية التالية (بعد فاصل الصمت إن وُجد).
 * - بلا تكرار نطاق: إن كان هناك حدّ نهاية السورة للنوم (175) أو
 *   مؤقت نوم بالدقائق انتهى أثناء هذا المقطع، توقف.
 * - تشغيل سورة كاملة: انتقل للآية التالية، وإن بلغت آخرها
 *   (176) فأعد من أول القائمة إن كان تكرار القائمة مفعّلاً،
 *   وإلا توقف عند آخر آية.
 */
export type RepeatCheckOutcome =
  | { action: 'repeat-range'; fromAyah: number; delayMs: number }
  | { action: 'next'; delayMs: number }
  | { action: 'stop' };

export interface RepeatCheckInput {
  repeatOn: boolean;
  repeatStartAyah: number | null;
  repeatEndAyah: number | null;
  repeatLeft: number | null;
  repeatInfinite: boolean;
  repeatGapSeconds: number;
  currentAyah: number;
  isLastAyahInQueue: boolean;
  sleepSurahEnd: boolean;
  sleepTimerExpired: boolean;
}

export function repeatCheckOutcome(input: RepeatCheckInput): RepeatCheckOutcome {
  const {
    repeatOn,
    repeatStartAyah,
    repeatEndAyah,
    repeatLeft,
    repeatInfinite,
    repeatGapSeconds,
    currentAyah,
    isLastAyahInQueue,
    sleepSurahEnd,
    sleepTimerExpired,
  } = input;
  const gapMs = Math.max(0, Math.round(repeatGapSeconds * 1000));

  // تكرار النطاق: أعد من البداية ما دام هناك تكرار متبقٍ (أو ∞).
  if (
    repeatOn &&
    repeatStartAyah !== null &&
    repeatEndAyah !== null &&
    currentAyah >= repeatEndAyah &&
    (repeatInfinite || (repeatLeft !== null && repeatLeft > 0))
  ) {
    return { action: 'repeat-range', fromAyah: repeatStartAyah, delayMs: gapMs };
  }

  // نهاية النطاق بلا تكرار متبقٍ: امضِ للآية التالية (بعد فاصل الصمت).
  if (repeatOn && repeatEndAyah !== null && currentAyah >= repeatEndAyah) {
    return { action: 'next', delayMs: gapMs };
  }

  // مؤقت النوم: توقف عند انتهاء الدقائق أو عند نهاية السورة (175).
  if (sleepTimerExpired || sleepSurahEnd) {
    return { action: 'stop' };
  }

  // آخر آية في القائمة: أعد من الأول إن كان تكرار القائمة مفعّلاً (176).
  if (isLastAyahInQueue) {
    return { action: 'stop' };
  }

  return { action: 'next', delayMs: 0 };
}

/**
 * الفهرس التالي في قائمة التشغيل (176): يلتفّ إلى 0 عند النهاية
 * إن كان تكرار القائمة مفعّلاً، وإلا null.
 */
export function nextQueueIndex(
  currentIndex: number,
  queueLength: number,
  repeatQueue: boolean
): number | null {
  if (queueLength <= 0) return null;
  const next = currentIndex + 1;
  if (next < queueLength) return next;
  return repeatQueue ? 0 : null;
}

export type EndedDecision =
  | { action: 'repeat-range'; fromAyah: number; delayMs: number; nextRepeatLeft: number | null }
  | { action: 'next'; delayMs: number }
  | { action: 'stop'; reason: 'sleep-timer' | 'surah-end' | 'queue-end' | 'ended' };

export interface DecideOnEndedInput extends RepeatCheckInput {
  repeatLeftTotal: number | null;
}

export function decideOnEnded(input: DecideOnEndedInput): EndedDecision {
  const outcome = repeatCheckOutcome(input);
  if (outcome.action === 'repeat-range') {
    // عند التكرار ∞ يبقى المتبقي null (بلا حد)؛ وإلا ينقص واحداً.
    const nextRepeatLeft =
      input.repeatInfinite || input.repeatLeft === null ? null : Math.max(0, input.repeatLeft - 1);
    return { ...outcome, nextRepeatLeft };
  }
  if (outcome.action === 'next') {
    return outcome;
  }
  const reason = input.sleepTimerExpired
    ? 'sleep-timer'
    : input.sleepSurahEnd
      ? 'surah-end'
      : input.isLastAyahInQueue
        ? 'queue-end'
        : 'ended';
  return { action: 'stop', reason };
}

export interface QueuedAyah {
  globalAyahNumber: number;
  surahNumber: number;
  ayahNumber: number;
}

export interface QueueProgress {
  currentIndex: number;
  queue: QueuedAyah[];
  completed: boolean;
}

export function buildQueueFromAyahs(ayahs: QueuedAyah[], startIndex = 0): QueueProgress {
  const queue = ayahs.filter((a) => a.globalAyahNumber > 0);
  const clamped = Math.max(0, Math.min(startIndex, Math.max(0, queue.length - 1)));
  return { currentIndex: queue.length ? clamped : 0, queue, completed: queue.length === 0 };
}

export function advanceQueue(progress: QueueProgress): QueueProgress {
  const nextIndex = progress.currentIndex + 1;
  if (nextIndex >= progress.queue.length) {
    return { ...progress, completed: true };
  }
  return { ...progress, currentIndex: nextIndex };
}

export function getCurrentAyah(progress: QueueProgress): QueuedAyah | null {
  return progress.queue[progress.currentIndex] ?? null;
}

export function isLastAyahInQueue(progress: QueueProgress): boolean {
  return progress.queue.length > 0 && progress.currentIndex >= progress.queue.length - 1;
}

export interface RepeatSettings {
  repeatOn: boolean;
  repeatStartAyah: number | null;
  repeatEndAyah: number | null;
  repeatCount: number;
  repeatGapSeconds: number;
}

export function normalizeRepeatSettings(value: unknown): RepeatSettings {
  const fallback: RepeatSettings = {
    repeatOn: false,
    repeatStartAyah: null,
    repeatEndAyah: null,
    repeatCount: 1,
    repeatGapSeconds: 0,
  };
  if (!value || typeof value !== 'object') return fallback;
  const v = value as Record<string, unknown>;
  const start = typeof v.repeatStartAyah === 'number' ? v.repeatStartAyah : null;
  const end = typeof v.repeatEndAyah === 'number' ? v.repeatEndAyah : null;
  return {
    repeatOn: v.repeatOn === true,
    repeatStartAyah: start !== null && start > 0 ? start : null,
    repeatEndAyah: end !== null && end > 0 ? end : null,
    repeatCount: parseRepeatCount(v.repeatCount),
    repeatGapSeconds:
      typeof v.repeatGapSeconds === 'number' &&
      (REPEAT_GAP_OPTIONS_SECONDS as readonly number[]).includes(v.repeatGapSeconds)
        ? v.repeatGapSeconds
        : 0,
  };
}

export function getSeekForAyah(
  ayahNumber: number,
  timings: AyahTimingSegment[] | null,
  surahWeights: SurahWeightEntry[] | null,
  durationSeconds: number
): number | null {
  return getSeekTimeSecondsForAyah(ayahNumber, timings, surahWeights, durationSeconds);
}
