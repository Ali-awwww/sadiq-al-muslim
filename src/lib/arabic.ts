import type { PageOrJuzRef } from '../types/quran';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(num: number | string): string {
  return String(num).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

/**
 * صيغة عدد عربية صحيحة: ١ مفرد، ٢ مثنى، ٣-١٠ جمع، ١١+ مفرد منصوب.
 * one/two عبارتان كاملتان («آية واحدة»/«آيتان»)، وfew/many اسم
 * المعدود وحده («آيات»/«آية») ويُسبق بالرقم عربياً.
 * (الجولة ٣، 2-2) فوق ١٠٠ تتبع الصيغة آخر رقمين: «١٠٩ آيات»
 * و«٦٠٤ صفحات» و«١١٠ آيات» جمع، بينما «١٠٠ آية» و«١٠١ آية»
 * و«١١١ آية» مفرد منصوب — فالمفرد/المثنى للعددين ١ و٢ وحدهما.
 */
export function countLabel(
  n: number,
  one: string,
  two: string,
  few: string,
  many: string
): string {
  if (n === 1) return one;
  if (n === 2) return two;
  const lastTwo = Math.abs(Math.trunc(n)) % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${toArabicDigits(n)} ${few}`;
  return `${toArabicDigits(n)} ${many}`;
}

export const ayahsLabel = (n: number): string =>
  countLabel(n, 'آية واحدة', 'آيتان', 'آيات', 'آية');
export const surahsLabel = (n: number): string =>
  countLabel(n, 'سورة واحدة', 'سورتان', 'سور', 'سورة');
export const minutesLabel = (n: number): string =>
  countLabel(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
export const secondsLabel = (n: number): string =>
  countLabel(n, 'ثانية واحدة', 'ثانيتان', 'ثوانٍ', 'ثانية');
export const timesLabel = (n: number): string =>
  countLabel(n, 'مرة واحدة', 'مرتان', 'مرات', 'مرة');

/**
 * اسم السورة بلا بادئة «سورة» حتى لا يتكرر في «سورة سورة البقرة».
 * (الجولة ٣، 4-12) أسماء المصدر مشكّلة («سُورَةُ ٱلْفَاتِحَةِ»)
 * فتُنزع البادئة بكل صيغ تشكيلها (وأيضاً «سوره»)، لا غير المشكّلة فقط.
 */
export function cleanSurahName(name: string): string {
  const diacritics = '[\\u064B-\\u065F\\u0670]*';
  const prefix = new RegExp(
    `^\\s*س${diacritics}و${diacritics}ر${diacritics}[ةه]${diacritics}\\s+`
  );
  return (name ?? '').replace(prefix, '').trim();
}

/**
 * تطبيع نص عربي للبحث (الجولة ٣، 4-13): ينزع التشكيل وعلامات
 * الضبط القرآنية والتطويل، ويوحّد الألفات (آ أ إ ٱ ← ا) والهمزات
 * (ؤ ← و، ئ ← ي، وتُحذف الهمزة المفردة ء) والياء/الألف المقصورة
 * (ى ← ي) والتاء المربوطة (ة ← ه)، فيطابق بحث المستخدم غير
 * المشكّل («البقرة») الاسم المشكّل من المصدر («ٱلْبَقَرَةِ»).
 * يُطبَّق على طرفي المقارنة (نص البحث والاسم) لا على طرف واحد.
 * (الجولة ٤، بقية §1) الأرقام العربية المشرقية تُحوَّل إلى
 * لاتينية أيضاً، فبحث «٢» يطابق رقم السورة 2 كما يطابق «2».
 */
export function normalizeArabicSearch(text: string): string {
  return toLatinDigits(text ?? '')
    .replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u0610-\u061A]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ئىی]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ء/g, '')
    .replace(/ک/g, 'ك')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * رسالة خطأ صالحة للعرض: تُبقي رسالة الخطأ إن كانت عربية (فيها
 * تفصيل مفيد من طبقة API)، وإلا ترجع للبديل العربي — فلا تصل
 * رسائل الشبكة الخام بالإنجليزية («Failed to fetch») للمستخدم.
 */
export function userErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && /[\u0600-\u06FF]/.test(err.message)
    ? err.message
    : fallback;
}

const LATIN_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  // الأرقام المشرقية الممتدة (الفارسية/الأردية)
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

/**
 * يحوّل الأرقام العربية (٠-٩) والمشرقية الممتدة (۰-۹) في نص إلى
 * أرقام لاتينية (0-9) — لوحة المفاتيح العربية تكتب أرقاماً عربية
 * افتراضياً، و`Number('١٢')` يساوي NaN فيفشل الإدخال بصمت.
 * الأحرف الأخرى (بما فيها الفراغات) تُترك كما هي.
 */
export function toLatinDigits(input: string): string {
  return String(input ?? '').replace(/[٠-٩۰-۹]/g, (d) => LATIN_DIGITS[d] ?? d);
}

/**
 * يحلّل رقم صفحة مُدخلاً (لاتيني أو عربي) إلى عدد صحيح، أو null
 * عند أي إدخال غير رقمي. لا يقيد النطاق — المتصل يتحقق من 1..604.
 * صارم (N1): يقبل أرقاماً صحيحة فقط — '1e2' (كان 100) و'1.5'
 * (كان يُقتطع إلى 1) مرفوضان، لأن Number() يقبلهما بصمت.
 */
export function parsePageNumber(input: string): number | null {
  const cleaned = toLatinDigits(input).trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function getRevelationLabel(type?: string): string {
  // قيمة غير معروفة لا تُعرض «مدنية» خطأً — تُخفى التسمية كلها،
  // وعلى العارض ألا يضع فاصل «·» معلّقاً عند فراغها.
  const normalized = type?.trim().toLowerCase();
  if (normalized === 'meccan') return 'مكية';
  if (normalized === 'medinan') return 'مدنية';
  return '';
}

export const BASMALA_UTHMANI = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

/**
 * AlQuran Cloud quran-uthmani often prepends the Basmala to Ayah 1 of surahs 2..114 (except 9).
 * This strips the leading Basmala for clean separate display above Ayah 1.
 */
export function stripLeadingBasmala(text: string, surahNumber: number, ayahNumberInSurah: number): string {
  const cleanRaw = text.replace(/^\uFEFF+/, '').trim();
  if (surahNumber === 1 || surahNumber === 9 || ayahNumberInSurah !== 1) {
    return cleanRaw;
  }

  // Match Basmala with various Uthmani alef/shadda combinations at the start of Ayah 1
  const normalizedPrefixes = [
    'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  ];

  const trimmed = cleanRaw;
  for (const prefix of normalizedPrefixes) {
    if (trimmed.startsWith(prefix)) {
      const rest = trimmed.slice(prefix.length).trim();
      return rest.length > 0 ? rest : trimmed;
    }
  }

  // Fallback regex matching any diacritic variant of Bismillah at index 0
  const bismillahRegex = /^بِسْمِ\s+[ٱا]لل[ََّ]+هِ\s+[ٱا]لر[ََّ]+حْم[َٰ]+نِ\s+[ٱا]لر[ََّ]+حِيمِ\s*/u;
  if (bismillahRegex.test(trimmed)) {
    const rest = trimmed.replace(bismillahRegex, '').trim();
    return rest.length > 0 ? rest : trimmed;
  }

  return text;
}

/**
 * Given meta page references (604 items of {surah, ayah}), resolve the exact Mushaf page (1..604)
 * for any (surahNumber, ayahNumber).
 */
export function resolvePageFromMeta(
  pageRefs: PageOrJuzRef[] | undefined,
  surahNumber: number,
  ayahNumber: number
): number {
  if (!pageRefs || pageRefs.length === 0) return 1;
  let matchedPage = 1;
  for (let i = 0; i < pageRefs.length; i++) {
    const ref = pageRefs[i];
    if (
      ref.surah < surahNumber ||
      (ref.surah === surahNumber && ref.ayah <= ayahNumber)
    ) {
      matchedPage = i + 1;
    } else {
      break;
    }
  }
  return matchedPage;
}

/**
 * Given meta juz references (30 items of {surah, ayah}), resolve which Juz (1..30)
 * a surah starts in (or a specific ayah belongs to).
 */
export function resolveJuzFromMeta(
  juzRefs: PageOrJuzRef[] | undefined,
  surahNumber: number,
  ayahNumber = 1
): number {
  if (!juzRefs || juzRefs.length === 0) return 1;
  let matchedJuz = 1;
  for (let i = 0; i < juzRefs.length; i++) {
    const ref = juzRefs[i];
    if (
      ref.surah < surahNumber ||
      (ref.surah === surahNumber && ref.ayah <= ayahNumber)
    ) {
      matchedJuz = i + 1;
    } else {
      break;
    }
  }
  return matchedJuz;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * (1.4.17) رقم اليوم لمفتاح تاريخ YYYY-MM-DD — عدد الأيام منذ
 * 1970-01-01 (UTC)، لحساب الفروق بين التواريخ بالتقويم لا
 * بالمللي ثانية. يرجع null لأي مفتاح غير صالح (شهر/يوم وهمي
 * أيضاً، عبر فحص الذهاب والإياب بـ Date.UTC).
 */
export function dateKeyToDayNumber(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey ?? '');
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return Math.floor(ms / 86_400_000);
}

/**
 * Deterministic global Ayah number (1..6236) based on the current calendar date.
 */
export function getDeterministicAyahOfDayNumber(dateStr = getTodayDateString()): number {
  let hash = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    hash ^= dateStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) % 6236) + 1;
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '٠٠:٠٠';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return toArabicDigits(
      `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    );
  }
  return toArabicDigits(
    `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  );
}
