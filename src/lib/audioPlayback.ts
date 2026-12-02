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
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `متبقٍ ${toArabicDigits(minutes)} دقيقة`;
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
  const count = (REPEAT_COUNT_OPTIONS as readonly number[]).includes(input.count)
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
