/**
 * فحص التحديث داخل التطبيق.
 *
 * يجلب أحدث إصدار من معرض التطبيقات ويقارنه بالإصدار الحالي للتطبيق.
 * أي فشل في الجلب (لا إنترنت، انتهاء المهلة، رد سيئ) يفشل بصمت ويرجع
 * null، ولا يوقف التطبيق أبداً.
 */
import { fetchWithTimeout } from './api';
import { discardResponseBody } from './fetchTimeout';

// الإصدار الحالي للتطبيق — يجب رفعه مع كل إصدار جديد، مع
// package.json و android/app/build.gradle (versionName و versionCode).
export const CURRENT_VERSION = '1.6.5';

export interface UpdateInfo {
  /** الإصدار الجديد بدون حرف «v»، مثل «1.4.9». */
  version: string;
  /** الوسم كما جاء من الخادم، مثل «v1.4.9». */
  tag: string;
  /** رابط ملف APK للتحديث. */
  apkUrl: string;
  /** نص «الجديد في هذا الإصدار» كما جاء من الخادم. */
  body: string;
}

// ?repo= يطلب هذا التطبيق وحده بدل قائمة المعرض كاملة؛ شكل
// الاستجابة (عنصر واحد أو قائمة) تتحمله findLatestItem أدناه.
const LATEST_URL =
  'https://apps-showcase.pages.dev/api/latest?repo=sadiq-al-muslim';
const LAST_CHECK_KEY = 'sadiq_update_last_check_v1';
const DISMISSED_KEY = 'sadiq_update_dismissed_v1';

function getTodayKey(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // التخزين غير متاح: تجاهل بصمت ولا توقف التطبيق.
  }
}

/** وسم إصدار رقمي صالح فقط (v1.6.2) — «latest» ونحوه يُرفض. */
export function isValidVersionTag(tag: string): boolean {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag.trim());
  if (!m) return false;
  return m.slice(1).every((part) => part.length <= 6);
}

/** يزيل حرف «v» من البداية والفراغات حول الإصدار. */
export function normalizeVersion(version: string): string {
  return version.trim().replace(/^[vV]/, '');
}

/**
 * يقارن إصدارين رقمياً جزءاً بجزء (1.4.10 أكبر من 1.4.9).
 * يرجع رقماً موجباً إذا كان الأول أحدث، وسالباً إذا كان أقدم، وصفراً عند التساوي.
 * لا يقارن النصوص حرفياً أبداً.
 */
export function compareVersions(a: string, b: string): number {
  const parse = (version: string): number[] =>
    normalizeVersion(version)
      .split(/[-+]/, 1)[0]
      .split('.')
      .map((part) => {
        const num = Number.parseInt(part, 10);
        return Number.isNaN(num) ? 0 : num;
      });
  const partsA = parse(a);
  const partsB = parse(b);
  const length = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < length; i++) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isNewerVersion(latest: string, current: string): boolean {
  return compareVersions(latest, current) > 0;
}

/** أول سطر غير فارغ من نص الجديد، مختصراً إلى 90 حرفاً. */
export function getUpdateSummary(body: string, maxLength = 90): string {
  const firstLine =
    body
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? '';
  if (firstLine.length <= maxLength) return firstLine;
  return `${firstLine.slice(0, maxLength).trimEnd()}…`;
}

/**
 * يتحقق أن رابط APK القادم من الخادم هو فعلاً ملف إصدار هذا
 * التطبيق قبل فتحه: https حصراً، مضيف github.com حصراً، ومسار
 * يبدأ بـ /Ali-awwww/sadiq-al-muslim/releases/download/ — المالك
 * والمستودع مثبّتان معاً، فمستودع بالاسم نفسه عند حساب آخر
 * يُرفض — ثم وسم الإصدار وملف بلاحقة .apk، بلا بيانات اعتماد
 * ولا منفذ غير افتراضي. أي رابط آخر يُرفض كلياً فلا تظهر بطاقة
 * تحديث تقود إلى ملف غريب.
 */
export function isValidApkUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.hostname !== 'github.com') return false;
  if (url.username || url.password || url.port) return false;
  const segments = url.pathname.split('/').filter(Boolean);
  // [المالك، المستودع، releases، download، الوسم، الملف]
  if (segments.length !== 6) return false;
  if (segments[0].toLowerCase() !== 'ali-awwww') return false;
  if (segments[1].toLowerCase() !== 'sadiq-al-muslim') return false;
  if (segments[2] !== 'releases' || segments[3] !== 'download') return false;
  if (!segments[5].toLowerCase().endsWith('.apk')) return false;
  return true;
}

interface LatestApiItem {
  repo?: unknown;
  tag?: unknown;
  apkUrl?: unknown;
  body?: unknown;
}

function findLatestItem(data: unknown): LatestApiItem | null {
  const list: unknown[] = Array.isArray(data)
    ? data
    : Array.isArray((data as { apps?: unknown } | null)?.apps)
      ? (data as { apps: unknown[] }).apps
      : data && typeof data === 'object'
        ? [data]
        : [];
  const item = list.find(
    (entry) =>
      !!entry &&
      typeof entry === 'object' &&
      (entry as LatestApiItem).repo === 'sadiq-al-muslim',
  );
  return (item as LatestApiItem | undefined) ?? null;
}

/**
 * يجلب أحدث إصدار معلن لهذا التطبيق من الخادم، سواء كان أحدث من
 * الإصدار الحالي أم لا. يرجع null عند أي فشل (لا إنترنت، انتهاء
 * المهلة، رد سيئ) — بصمت دائماً.
 */
export async function fetchLatestRelease(): Promise<UpdateInfo | null> {
  try {
    const response = await fetchWithTimeout(LATEST_URL);
    if (!response.ok) {
      await discardResponseBody(response);
      return null;
    }
    const data: unknown = await response.json();
    const item = findLatestItem(data);
    if (!item || typeof item.tag !== 'string' || typeof item.apkUrl !== 'string') {
      return null;
    }
    const version = normalizeVersion(item.tag);
    if (!isValidVersionTag(item.tag)) return null;
    if (!version || !item.apkUrl || !isValidApkUrl(item.apkUrl)) return null;
    // مقطع وسم رابط APK يجب أن يطابق الوسم المعلن نفسه.
    const apkTag = new URL(item.apkUrl).pathname.split('/').filter(Boolean)[4];
    if (apkTag !== item.tag.trim()) return null;
    return {
      version,
      tag: item.tag,
      apkUrl: item.apkUrl,
      body: typeof item.body === 'string' ? item.body : '',
    };
  } catch {
    // لا إنترنت أو انتهاء المهلة أو رد سيئ: فشل صامت.
    return null;
  }
}

/**
 * الفحص التلقائي عند فتح التطبيق: مرة واحدة في اليوم كحد أقصى
 * للفحوص الناجحة. يُكتب مفتاح «آخر فحص» بعد نجاح الجلب فقط،
 * فإذا فشل الجلب (دون إنترنت/بطء) يُعاد الفحص في الفتحة التالية
 * في اليوم نفسه بدل استهلاك اليوم كاملاً.
 * يرجع معلومات التحديث عند وجود تحديث أحدث لم يُضغط «لا تذكرني اليوم»
 * له اليوم، و null في غير ذلك — دون أن يوقف التطبيق أبداً.
 */
export async function checkUpdateForLaunch(): Promise<UpdateInfo | null> {
  try {
    const today = getTodayKey();
    if (readStored(LAST_CHECK_KEY) === today) return null;
    const latest = await fetchLatestRelease();
    if (!latest) return null;
    writeStored(LAST_CHECK_KEY, today);
    if (!isNewerVersion(latest.version, CURRENT_VERSION)) return null;
    if (isDismissedToday(latest.version)) return null;
    return latest;
  } catch {
    return null;
  }
}

/** يخزّن تاريخ اليوم والإصدار عند الضغط على «لا تذكرني اليوم». */
export function dismissUpdateForToday(version: string): void {
  writeStored(
    DISMISSED_KEY,
    JSON.stringify({ date: getTodayKey(), version }),
  );
}

/** هل ضُغط «لا تذكرني اليوم» لهذا الإصدار اليوم؟ */
export function isDismissedToday(version: string): boolean {
  try {
    const raw = readStored(DISMISSED_KEY);
    if (!raw) return false;
    const stored = JSON.parse(raw) as { date?: unknown; version?: unknown };
    return stored.date === getTodayKey() && stored.version === version;
  } catch {
    return false;
  }
}
