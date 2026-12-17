/**
 * مواقيت الصلاة بحساب فلكي محلي كامل — لا API ولا اتصال.
 *
 * الخوارزمية الشمسية القياسية المعروفة (صيغ موضع الشمس من
 * USNO كما في PrayTimes): ميل الشمس ومعادلة الوقت من اليوم
 * اليولياني، ثم زاوية الساعة لكل وقت. الشروق/المغرب عند
 * انخفاض الشمس 0.833° (نصف قطر القرص + الانكسار الجوي)،
 * والظهر هو الزوال، والعصر بمعامل ظل ١ للجمهور (شافعي)
 * و٢ للحنفية، والفجر/العشاء بزاوية انخفاض حسب الطريقة.
 *
 * الافتراضي رابطة العالم الإسلامي (فجر 18°، عشاء 17°) مع
 * عصر الجمهور: جدول وزارة الأوقاف السورية المنشور يجري على
 * هاتين الزاويتين وعلى عصر الجمهور، فهو الأنسب لسوريا.
 * لا دقائق احتياطية خفية؛ مسجد الحي قد يختلف بدقيقة.
 */
import { countLabel, getTodayDateString, toArabicDigits } from './arabic';

export type PrayerId = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ObligatoryPrayerId = Exclude<PrayerId, 'sunrise'>;

export const PRAYER_ORDER: PrayerId[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
];

export const PRAYER_NAMES: Record<PrayerId, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export type PrayerMethodId = 'mwl' | 'egypt' | 'ummAlQura' | 'isna' | 'karachi';
export type AsrMadhab = 'shafi' | 'hanafi';

interface MethodParams {
  fajrAngle: number;
  /** زاوية العشاء، أو دقائق بعد المغرب إن كانت ishaMinutes معطاة. */
  ishaAngle?: number;
  ishaMinutes?: number;
}

export const PRAYER_METHODS: Record<
  PrayerMethodId,
  { label: string; params: MethodParams }
> = {
  mwl: {
    label: 'رابطة العالم الإسلامي',
    params: { fajrAngle: 18, ishaAngle: 17 },
  },
  egypt: {
    label: 'الهيئة المصرية العامة للمساحة',
    params: { fajrAngle: 19.5, ishaAngle: 17.5 },
  },
  ummAlQura: {
    label: 'أم القرى (مكة المكرمة)',
    params: { fajrAngle: 18.5, ishaMinutes: 90 },
  },
  isna: {
    label: 'ISNA (أمريكا الشمالية)',
    params: { fajrAngle: 15, ishaAngle: 15 },
  },
  karachi: {
    label: 'جامعة العلوم الإسلامية (كراتشي)',
    params: { fajrAngle: 18, ishaAngle: 18 },
  },
};

export interface SyrianCity {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export const SYRIAN_CITIES: SyrianCity[] = [
  { id: 'damascus', name: 'دمشق', latitude: 33.5138, longitude: 36.2765 },
  { id: 'aleppo', name: 'حلب', latitude: 36.2021, longitude: 37.1343 },
  { id: 'homs', name: 'حمص', latitude: 34.7324, longitude: 36.7137 },
  { id: 'hama', name: 'حماة', latitude: 35.1318, longitude: 36.7578 },
  { id: 'latakia', name: 'اللاذقية', latitude: 35.5317, longitude: 35.7901 },
  { id: 'tartus', name: 'طرطوس', latitude: 34.889, longitude: 35.8866 },
  { id: 'idlib', name: 'إدلب', latitude: 35.9306, longitude: 36.6339 },
  { id: 'daraa', name: 'درعا', latitude: 32.6255, longitude: 36.1051 },
  { id: 'suwayda', name: 'السويداء', latitude: 32.7089, longitude: 36.5695 },
  { id: 'deir-ez-zor', name: 'دير الزور', latitude: 35.3359, longitude: 40.1408 },
  { id: 'raqqa', name: 'الرقة', latitude: 35.9528, longitude: 39.0079 },
  { id: 'hasakah', name: 'الحسكة', latitude: 36.5024, longitude: 40.7477 },
  { id: 'qamishli', name: 'القامشلي', latitude: 37.0546, longitude: 41.2188 },
  { id: 'duma', name: 'دوما', latitude: 33.573, longitude: 36.402 },
];

export type LocationSource = 'city' | 'device' | 'custom';

export interface PrayerSettings {
  /** اسم الموقع كما يراه المستخدم: «دمشق» / «موقعي الحالي» / «موقع يدوي». */
  locationLabel: string;
  latitude: number;
  longitude: number;
  source: LocationSource;
  /** معرّف المدينة عند source='city'. */
  cityId?: string;
  method: PrayerMethodId;
  asrMadhab: AsrMadhab;
  notificationsEnabled: boolean;
}

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  locationLabel: 'دمشق',
  latitude: 33.5138,
  longitude: 36.2765,
  source: 'city',
  cityId: 'damascus',
  method: 'mwl',
  asrMadhab: 'shafi',
  notificationsEnabled: false,
};

/** مدقق شكل الإعدادات المحفوظة — بنمط مدققات App.tsx (3-10). */
export function isValidPrayerSettings(v: unknown): boolean {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.locationLabel === 'string' &&
    typeof s.latitude === 'number' &&
    Number.isFinite(s.latitude) &&
    s.latitude >= -90 &&
    s.latitude <= 90 &&
    typeof s.longitude === 'number' &&
    Number.isFinite(s.longitude) &&
    s.longitude >= -180 &&
    s.longitude <= 180 &&
    (s.source === 'city' || s.source === 'device' || s.source === 'custom') &&
    (s.cityId === undefined || typeof s.cityId === 'string') &&
    typeof s.method === 'string' &&
    s.method in PRAYER_METHODS &&
    (s.asrMadhab === 'shafi' || s.asrMadhab === 'hanafi') &&
    typeof s.notificationsEnabled === 'boolean'
  );
}

/* ---------- الحساب الفلكي ---------- */

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const fixAngle = (a: number) => a - 360 * Math.floor(a / 360);
const fixHour = (h: number) => h - 24 * Math.floor(h / 24);

/** اليوم اليولياني لتاريخ تقويمي (عند منتصف النهار UTC تقريباً). */
function julianDate(year: number, month: number, day: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return (
    Math.floor(365.25 * (year + 4716)) +
    Math.floor(30.6001 * (month + 1)) +
    day +
    b -
    1524.5
  );
}

/** ميل الشمس (درجات) ومعادلة الوقت (ساعات) عند لحظة يوليانية. */
function sunPosition(jd: number): { declination: number; equation: number } {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)));
  const e = 23.439 - 0.00000036 * d;
  let ra = deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(l)), Math.cos(rad(l)))) / 15;
  ra = fixHour(ra);
  const declination = deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(l))));
  const equation = q / 15 - ra;
  return { declination, equation };
}

export interface DayPrayerTimes {
  /** YYYY-MM-DD بتقويم الجهاز. */
  dateKey: string;
  times: Record<PrayerId, Date>;
}

/**
 * مواقيت يوم واحد. `date` يحدد اليوم التقويمي بمكوناته المحلية.
 * الأوقات المرجعة لحظات Date حقيقية مستقلة تماماً عن منطقة
 * الجهاز الزمنية: لحظة الصلاة في مدينة ما لا تتغير لأن هاتف
 * المستخدم مضبوط على منطقة أخرى (فيجيتا 2026-12-17: جهاز
 * بمنطقة أمريكية ومدينة دمشق فانزاح الفجر يوماً كاملاً).
 * `tzOffsetHours` باقية للتوافق مع المستدعين القدامى ولا أثر
 * لها في اللحظة؛ العرض وحده يختار منطقة الحائط.
 */
export function computePrayerTimes(
  date: Date,
  latitude: number,
  longitude: number,
  method: PrayerMethodId,
  asrMadhab: AsrMadhab,
  _tzOffsetHours?: number
): DayPrayerTimes {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const params = PRAYER_METHODS[method].params;
  const jd = julianDate(year, month, day) - longitude / (15 * 24);

  const midDay = (portion: number) =>
    fixHour(12 - sunPosition(jd + portion).equation);

  /** ساعة بلوغ الشمس انخفاض `angle` تحت الأفق (قبل الزوال أو بعده). */
  const angleTime = (
    angle: number,
    portion: number,
    beforeNoon: boolean,
    lat: number = latitude
  ) => {
    const { declination } = sunPosition(jd + portion);
    const cosH =
      (-Math.sin(rad(angle)) - Math.sin(rad(declination)) * Math.sin(rad(lat))) /
      (Math.cos(rad(declination)) * Math.cos(rad(lat)));
    if (cosH < -1 || cosH > 1) return Number.NaN;
    const hourAngle = deg(Math.acos(cosH)) / 15;
    return midDay(portion) + (beforeNoon ? -hourAngle : hourAngle);
  };

  const asrTime = (factor: number, portion: number) => {
    const { declination } = sunPosition(jd + portion);
    const angle = -deg(
      Math.atan(1 / (factor + Math.tan(rad(Math.abs(latitude - declination)))))
    );
    return angleTime(angle, portion, false);
  };

  // أجزاء اليوم التقريبية لكل وقت لتقييم موضع الشمس عنده.
  const portions: Record<PrayerId, number> = {
    fajr: 5 / 24,
    sunrise: 6 / 24,
    dhuhr: 12 / 24,
    asr: 13 / 24,
    maghrib: 18 / 24,
    isha: 18 / 24,
  };

  const hours: Record<PrayerId, number> = {
    fajr: angleTime(params.fajrAngle, portions.fajr, true),
    sunrise: angleTime(0.833, portions.sunrise, true),
    dhuhr: midDay(portions.dhuhr),
    asr: asrTime(asrMadhab === 'hanafi' ? 2 : 1, portions.asr),
    maghrib: angleTime(0.833, portions.maghrib, false),
    isha:
      params.ishaMinutes !== undefined
        ? Number.NaN // يُشتق من المغرب أدناه
        : angleTime(params.ishaAngle ?? 17, portions.isha, false),
  };

  // المناطق القطبية: إن لم تشرق الشمس أو لم تغرب أصلاً (نهار أو
  // ليل قطبي) حُسب الشروق والمغرب والعصر بأقرب خط عرض معتدل
  // (48.5°) فلا يظهر وقت غير صالح أبداً.
  const polarLat = latitude >= 0 ? 48.5 : -48.5;
  if (!Number.isFinite(hours.sunrise)) {
    hours.sunrise = angleTime(0.833, portions.sunrise, true, polarLat);
  }
  if (!Number.isFinite(hours.maghrib)) {
    hours.maghrib = angleTime(0.833, portions.maghrib, false, polarLat);
  }
  if (!Number.isFinite(hours.asr)) {
    const { declination } = sunPosition(jd + portions.asr);
    const asrAngle = -deg(
      Math.atan(
        1 /
          ((asrMadhab === 'hanafi' ? 2 : 1) +
            Math.tan(rad(Math.abs(polarLat - declination))))
      )
    );
    hours.asr = angleTime(asrAngle, portions.asr, false, polarLat);
  }

  // خطوط العرض العالية: إن لم تبلغ الشمس الزاوية قُسّم الليل
  // بنسبة الزاوية (angle-based) فلا يظهر وقت فارغ أبداً.
  const nightHours = fixHour(hours.sunrise - hours.maghrib);
  if (!Number.isFinite(hours.fajr)) {
    hours.fajr = hours.sunrise - (params.fajrAngle / 60) * nightHours;
  }
  if (params.ishaMinutes !== undefined) {
    hours.isha = hours.maghrib + params.ishaMinutes / 60;
  } else if (!Number.isFinite(hours.isha)) {
    hours.isha = hours.maghrib + ((params.ishaAngle ?? 17) / 60) * nightHours;
  }

  const times = {} as Record<PrayerId, Date>;
  for (const id of PRAYER_ORDER) {
    // `hours` بالتوقيت الشمسي المحلي عند خط الطول، فاللحظة
    // الحقيقية = منتصف ليل UTC لذلك اليوم + (الساعة الشمسية −
    // خط الطول/١٥). بلا fixHour: اللفّ حول منتصف الليل كان
    // ينقل فجر اليوم إلى الغد كلما اختلفت منطقة الجهاز عن
    // المدينة، فيعود «الفجر القادمة» قبل العصر (فيجيتا).
    times[id] = new Date(
      Date.UTC(year, month - 1, day) + (hours[id] - longitude / 15) * 3_600_000
    );
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  return { dateKey: `${year}-${pad(month)}-${pad(day)}`, times };
}

export interface NextPrayer {
  id: ObligatoryPrayerId;
  at: Date;
  isTomorrow: boolean;
}

const OBLIGATORY: ObligatoryPrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** الصلاة المفروضة القادمة بعد `now` (الشروق ليس صلاة). */
export function nextPrayer(now: Date, settings: PrayerSettings): NextPrayer {
  // مسح أمس واليوم وغداً وبعده واختيار أبكر لحظة مستقبلية:
  // يوم الجهاز التقويمي قد يسبق يوم المدينة أو يتأخر عنه عند
  // اختلاف المنطقتين، والترتيب داخل يوم واحد لا يكفي وحده.
  let best: { id: ObligatoryPrayerId; at: Date } | null = null;
  for (let offset = -1; offset <= 2; offset++) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset
    );
    const day = computePrayerTimes(
      date,
      settings.latitude,
      settings.longitude,
      settings.method,
      settings.asrMadhab
    );
    for (const id of OBLIGATORY) {
      const at = day.times[id];
      if (
        at.getTime() > now.getTime() &&
        (best === null || at.getTime() < best.at.getTime())
      ) {
        best = { id, at };
      }
    }
  }
  // best موجود حتماً: غداً وبعده فيهما صلوات مستقبلية دائماً.
  const chosen = best as { id: ObligatoryPrayerId; at: Date };
  const displayTz = prayerDisplayTzOffset(settings);
  return {
    id: chosen.id,
    at: chosen.at,
    isTomorrow:
      dateKeyInTz(chosen.at, displayTz) > dateKeyInTz(now, displayTz),
  };
}

/** مفتاح يوم تقويمي في إزاحة معطاة، أو بتوقيت الجهاز إن غابت. */
function dateKeyInTz(date: Date, tzOffsetHours?: number): string {
  const d =
    tzOffsetHours === undefined
      ? date
      : new Date(date.getTime() + tzOffsetHours * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return tzOffsetHours === undefined
    ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    : `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * إزاحة عرض ساعة الحائط: المدينة السورية المختارة تُعرض بتوقيت
 * سوريا (UTC+3 ثابتاً منذ 2022) ولو كان الجهاز في بلد آخر،
 * وموقع الجهاز/الإحداثيات اليدوية بتوقيت الجهاز نفسه.
 */
export function prayerDisplayTzOffset(
  settings: PrayerSettings | undefined
): number | undefined {
  return settings?.source === 'city' ? 3 : undefined;
}

/** الوقت الجاري الآن من الستة (آخر وقت دخل)، أو null قبل الفجر. */
export function currentPrayerId(now: Date, day: DayPrayerTimes): PrayerId | null {
  let current: PrayerId | null = null;
  for (const id of PRAYER_ORDER) {
    if (day.times[id].getTime() <= now.getTime()) current = id;
  }
  return current;
}

/* ---------- العرض ---------- */

/** ساعة حائط عربية ١٢ ساعة: «٣:١٠ م» — تقريب لأقرب دقيقة. */
export function formatPrayerClock(
  date: Date,
  tzOffsetHours?: number
): string {
  const rounded = new Date(Math.round(date.getTime() / 60_000) * 60_000);
  const shifted =
    tzOffsetHours === undefined
      ? rounded
      : new Date(rounded.getTime() + tzOffsetHours * 3_600_000);
  const h24 =
    tzOffsetHours === undefined ? shifted.getHours() : shifted.getUTCHours();
  const suffix = h24 < 12 ? 'ص' : 'م';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const minutes = String(
    tzOffsetHours === undefined
      ? shifted.getMinutes()
      : shifted.getUTCMinutes()
  ).padStart(2, '0');
  return toArabicDigits(`${h12}:${minutes}`) + ` ${suffix}`;
}

const hoursLabel = (n: number) =>
  countLabel(n, 'ساعة واحدة', 'ساعتين', 'ساعات', 'ساعة');
const minutesLabel = (n: number) =>
  countLabel(n, 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة');
const secondsLabel = (n: number) =>
  countLabel(n, 'ثانية واحدة', 'ثانيتين', 'ثوانٍ', 'ثانية');

/** «بعد ساعتين و١٤ دقيقة» / «بعد ٤٥ ثانية» / «الآن». */
export function countdownLabel(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  if (totalSeconds <= 0) return 'الآن';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return minutes > 0
      ? `بعد ${hoursLabel(hours)} و${minutesLabel(minutes)}`
      : `بعد ${hoursLabel(hours)}`;
  }
  if (minutes > 0) {
    return seconds > 0 && minutes < 2
      ? `بعد ${minutesLabel(minutes)} و${secondsLabel(seconds)}`
      : `بعد ${minutesLabel(minutes)}`;
  }
  return `بعد ${secondsLabel(seconds)}`;
}

export { getTodayDateString };
