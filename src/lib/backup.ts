/**
 * نسخة احتياطية للعلامات والتقدم (187): تصدير/استيراد JSON.
 *
 * الدرس من iQuran (تحديث حذف العلامات، 88 صوتاً) وTrivio (تقدم
 * عاد للمستوى 1): لا نسخة احتياطية عندنا إطلاقاً — وهذا أولها.
 *
 * الحراس:
 * - التصدير عبر navigator.share مع ملف File — أبداً عبر
 *   <a download> (البند 166 أثبت أنه لا يحفظ شيئاً في WebView).
 * - الاستيراد بتحقق صارم من المخطط والإصدار + تأكيد قبل الكتابة
 *   فوق بيانات قائمة + إعادة مزامنة التذكير بعد الاستيراد.
 * - المجموعة المصدَّرة: كل مفاتيح localStorage التي تحمل بيانات
 *   أنشأها المستخدم أو إعداداته (الإعدادات، العلامات، آخر قراءة،
 *   الختمة، تكبير المصحف، قوائم التشغيل، السور المفضلة، سرعة
 *   التشغيل، قائمة التكرار، الاستئناف حسب السورة، وضع النوم
 *   ومؤقته). المستثنى عمداً: حالة فحص التحديث (آخر فحص/«لا
 *   تذكرني اليوم»)، علم إتمام الإعداد الأولي، وآية اليوم
 *   المحفوظة — حالة عابرة أو ذاكرة قابلة لإعادة التوليد،
 *   وكذلك IndexedDB (صوت/آيات). لا أسرار في أي منها.
 * - توافق النسخ القديمة: النسخة بلا المفاتيح الأحدث تُستعاد
 *   كما هي (الاستيراد يقرأ المفاتيح الحاضرة فقط)، وإصدار
 *   المخطط يبقى 1.
 */
import {
  PLAYBACK_SPEED_KEY,
  resolveRestoredSleep,
  SLEEP_MODE_KEY,
  SLEEP_TIMER_KEY,
  SLEEP_TIMER_MINUTES_KEY,
} from './audioPlayback';
import { clampPageZoom } from './mushafLayout';
import { FAVOURITE_SURAHS_KEY, SURAH_PLAYLISTS_KEY } from './playlists';
import { RESUME_BY_SURAH_KEY } from './resumeReading';

/** مفتاح تكبير المصحف — قيمته تُقصّ 60..130 عند الاستيراد. */
const MUSHAF_ZOOM_KEY = 'sadiq_mushaf_zoom_v1';

export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_FILENAME = 'sadiq-al-muslim-backup.json';

/** مفاتيح localStorage المضمَّنة في النسخة الاحتياطية. */
export const BACKUP_KEYS = [
  'sadiq_settings_v1',
  'sadiq_bookmarks_v1',
  'sadiq_last_read_v1',
  'sadiq_khatma_v1',
  MUSHAF_ZOOM_KEY,
  SURAH_PLAYLISTS_KEY,
  FAVOURITE_SURAHS_KEY,
  PLAYBACK_SPEED_KEY,
  // قائمة التكرار: لا ثابت مُصدَّر لها (سلسلة حرفية في
  // AudioContext) فتُكتب حرفياً هنا.
  'sadiq_repeat_queue_v1',
  RESUME_BY_SURAH_KEY,
  SLEEP_MODE_KEY,
  SLEEP_TIMER_KEY,
  SLEEP_TIMER_MINUTES_KEY,
] as const;

export interface BackupFile {
  formatVersion: number;
  app: 'sadiq-al-muslim';
  exportedAt: string;
  data: Record<string, unknown>;
}

type StorageLike = Pick<Storage, 'getItem'>;

/** يبني نص JSON للنسخة الاحتياطية من التخزين الحالي. */
export function buildBackupJson(storage: StorageLike): string {
  const data: Record<string, unknown> = {};
  for (const key of BACKUP_KEYS) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    try {
      data[key] = JSON.parse(raw);
    } catch {
      data[key] = raw;
    }
  }
  const file: BackupFile = {
    formatVersion: BACKUP_FORMAT_VERSION,
    app: 'sadiq-al-muslim',
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(file, null, 2);
}

/** يتحقق من شكل قيمة واحدة محفوظة (يكفي أن تكون JSON صالحة). */
function isJsonValue(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return true;
  }
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).every(isJsonValue);
  }
  return false;
}

/**
 * يتحقق من ملف نسخة احتياطية ويعيد بياناته، أو يرمي خطأ عربياً
 * واضحاً. يرفض: JSON تالف، إصدار مخطط غير مدعوم، تطبيق آخر،
 * مفاتيح خارج المجموعة المسموحة، أو قيمة ختمة بشكل غير صالح
 * (completedPages ليست مصفوفة أرقام 1..604).
 */
export function parseBackupJson(text: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('ملف النسخة الاحتياطية تالف — ليس ملف JSON صالحاً');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('ملف النسخة الاحتياطية بشكل غير صالح');
  }
  const rec = parsed as Record<string, unknown>;
  if (rec.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new Error(
      `إصدار النسخة الاحتياطية غير مدعوم (الإصدار ${String(rec.formatVersion ?? '؟')})`
    );
  }
  if (rec.app !== 'sadiq-al-muslim') {
    throw new Error('هذا الملف ليس نسخة احتياطية من تطبيق صديق المسلم');
  }
  if (!rec.data || typeof rec.data !== 'object' || Array.isArray(rec.data)) {
    throw new Error('ملف النسخة الاحتياطية بلا بيانات');
  }
  const data = rec.data as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!(BACKUP_KEYS as readonly string[]).includes(key)) {
      throw new Error(`مفتاح غير معروف في النسخة الاحتياطية: ${key}`);
    }
    if (!isJsonValue(value)) {
      throw new Error(`قيمة غير صالحة للمفتاح ${key}`);
    }
    if (key === 'sadiq_khatma_v1') {
      validateKhatmaValue(value);
    }
    if (key === 'sadiq_settings_v1') {
      validateSettingsValue(value);
    }
    // (كونان 1.6.2) زوم خارج 60..130 (100000٪ مثلاً) يُقصّ عند
    // الاستيراد بدل استعادته خاماً فيعلّق أزرار خطوة الزوم.
    out[key] = key === MUSHAF_ZOOM_KEY ? clampPageZoom(value) : value;
  }
  normalizeSleepBackup(out);
  if (Object.keys(out).length === 0) {
    throw new Error('ملف النسخة الاحتياطية فارغ — لا بيانات فيه');
  }
  return out;
}

function validateKhatmaValue(value: unknown): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('بيانات الختمة في النسخة الاحتياطية بشكل غير صالح');
  }
  const rec = value as Record<string, unknown>;
  if (!Array.isArray(rec.completedPages)) {
    throw new Error('بيانات الختمة في النسخة الاحتياطية بشكل غير صالح');
  }
  // (كونان 1.6.2) صفحات فريدة ١..٦٠٤ بسقف طول: صفحة واحدة
  // مكررة ٦٠٤ مرات كانت تظهر ختمة مكتملة ١٠٠٪.
  if (rec.completedPages.length > 604) {
    throw new Error('بيانات الختمة في النسخة الاحتياطية تحوي صفحات أكثر من المصحف');
  }
  const seenPages = new Set<number>();
  for (const p of rec.completedPages) {
    if (typeof p !== 'number' || !Number.isInteger(p) || p < 1 || p > 604) {
      throw new Error('بيانات الختمة في النسخة الاحتياطية تحوي صفحة غير صالحة');
    }
    if (seenPages.has(p)) {
      throw new Error('بيانات الختمة في النسخة الاحتياطية تحوي صفحة مكررة');
    }
    seenPages.add(p);
  }
  // (الجولة ٢، 2-9) صفحات اليوم: عدد صحيح ضمن صفحات المصحف —
  // قيمة مصنوعة فوق 604 كانت تُستعاد وتُعرض كما هي.
  if (rec.pagesReadToday !== undefined) {
    const p = rec.pagesReadToday;
    if (typeof p !== 'number' || !Number.isInteger(p) || p < 0 || p > 604) {
      throw new Error(
        'بيانات الختمة في النسخة الاحتياطية تحوي صفحات اليوم غير صالحة'
      );
    }
  }
  if (rec.dailyGoalPages !== undefined) {
    const g = rec.dailyGoalPages;
    if (typeof g !== 'number' || !Number.isFinite(g) || g < 1 || g > 100) {
      throw new Error('بيانات الختمة في النسخة الاحتياطية تحوي هدفاً يومياً غير صالح');
    }
  }
  // (1.4.17) حقول خطة الختمة — تُرفَض القيم خارج النطاق بدل
  // استعادتها صامتة كخطة وهمية.
  if (rec.khatmaPlanDays !== undefined) {
    const d = rec.khatmaPlanDays;
    if (
      typeof d !== 'number' ||
      ![30, 60, 90, 180, 365].includes(d)
    ) {
      throw new Error('بيانات الختمة في النسخة الاحتياطية تحوي مدة خطة غير صالحة');
    }
  }
  if (rec.khatmaPlanStartedOn !== undefined) {
    const s = rec.khatmaPlanStartedOn;
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      throw new Error('بيانات الختمة في النسخة الاحتياطية تحوي تاريخ بدء خطة غير صالح');
    }
  }
  if (rec.khatmaPlanStartCompleted !== undefined) {
    const c = rec.khatmaPlanStartCompleted;
    if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c > 604) {
      throw new Error('بيانات الختمة في النسخة الاحتياطية تحوي أساس خطة غير صالح');
    }
  }
}

/** (كونان 1.6.2) وضع نوم واحد فقط ومؤقت مقصوص إلى ٦٠ دقيقة. */
function normalizeSleepBackup(out: Record<string, unknown>): void {
  const hasMode = SLEEP_MODE_KEY in out;
  const hasTimer = SLEEP_TIMER_KEY in out;
  const hasMinutes = SLEEP_TIMER_MINUTES_KEY in out;
  if (!hasMode && !hasTimer && !hasMinutes) return;
  let modeRaw: unknown = out[SLEEP_MODE_KEY];
  if (typeof modeRaw === 'string') {
    try {
      const unquoted: unknown = JSON.parse(modeRaw);
      if (typeof unquoted === 'string') modeRaw = unquoted;
    } catch {
      // نص خام أصلاً.
    }
  }
  const resolved = resolveRestoredSleep(
    modeRaw,
    out[SLEEP_TIMER_KEY],
    Date.now(),
    out[SLEEP_TIMER_MINUTES_KEY]
  );
  if (resolved.endOfSurah) {
    out[SLEEP_MODE_KEY] = 'endOfSurah';
    delete out[SLEEP_TIMER_KEY];
    delete out[SLEEP_TIMER_MINUTES_KEY];
  } else {
    delete out[SLEEP_MODE_KEY];
    if (resolved.endsAt === null) {
      delete out[SLEEP_TIMER_KEY];
      delete out[SLEEP_TIMER_MINUTES_KEY];
    } else {
      out[SLEEP_TIMER_KEY] = resolved.endsAt;
      // المدة المختارة تبقى فقط إن كانت خياراً صحيحاً لمؤقت حي.
      if (resolved.minutes === null) delete out[SLEEP_TIMER_MINUTES_KEY];
      else out[SLEEP_TIMER_MINUTES_KEY] = resolved.minutes;
    }
  }
}

function validateSettingsValue(value: unknown): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('بيانات الإعدادات في النسخة الاحتياطية بشكل غير صالح');
  }
  const rec = value as Record<string, unknown>;
  if (rec.theme !== undefined && !['light', 'sepia', 'dark', 'system'].includes(String(rec.theme))) {
    throw new Error('بيانات الإعدادات في النسخة الاحتياطية تحوي مظهراً غير صالح');
  }
  if (rec.fontSize !== undefined) {
    const f = rec.fontSize;
    if (typeof f !== 'number' || !Number.isFinite(f) || f < 18 || f > 38) {
      throw new Error('بيانات الإعدادات في النسخة الاحتياطية تحوي حجم خط غير صالح');
    }
  }
  // كتاب التفسير المختار: عدد صحيح إن وُجد — المعرّف المجهول
  // (نسخة من إصدار أحدث مثلاً) لا يُفشل الاستيراد كله، بل
  // يحلّه resolveTafsirBook للافتراضي وتعرض الواجهة المحلول.
  if (rec.tafsirBookId !== undefined) {
    const b = rec.tafsirBookId;
    if (typeof b !== 'number' || !Number.isInteger(b) || b < 1) {
      throw new Error('بيانات الإعدادات في النسخة الاحتياطية تحوي كتاب تفسير غير صالح');
    }
  }
  // خط الآيات المختار: نص غير فارغ إن وُجد — المعرّف
  // المجهول (نسخة من إصدار أحدث مثلاً) لا يُفشل الاستيراد
  // كله، بل يحلّه resolveQuranFont للافتراضي وتعرض الواجهة
  // المحلول (كمنهج كتاب التفسير أعلاه).
  if (rec.quranFontId !== undefined) {
    const q = rec.quranFontId;
    if (typeof q !== 'string' || q.trim() === '') {
      throw new Error('بيانات الإعدادات في النسخة الاحتياطية تحوي خط مصحف غير صالح');
    }
  }
  // علم اختيار الخط الصريح: قيمة منطقية إن وُجد.
  if (
    rec.quranFontChosen !== undefined &&
    typeof rec.quranFontChosen !== 'boolean'
  ) {
    throw new Error('بيانات الإعدادات في النسخة الاحتياطية تحوي علم اختيار خط غير صالح');
  }
  // وضع الصفحة النصية: قيمة منطقية إن وُجد.
  if (
    rec.textPageMode !== undefined &&
    typeof rec.textPageMode !== 'boolean'
  ) {
    throw new Error('بيانات الإعدادات في النسخة الاحتياطية تحوي وضع صفحة نصية غير صالح');
  }
  // حجم خط التفسير: ضمن نطاق التحكم (16..26) إن وُجد — قيمة
  // خارج النطاق تُرفض بدل استعادتها خطاً مكسوراً.
  if (rec.tafsirFontSize !== undefined) {
    const f = rec.tafsirFontSize;
    if (typeof f !== 'number' || !Number.isFinite(f) || f < 16 || f > 26) {
      throw new Error('بيانات الإعدادات في النسخة الاحتياطية تحوي حجم خط تفسير غير صالح');
    }
  }
}

/**
 * يكتب بيانات نسخة مستوردة في localStorage (الجولة ٢، 2-1).
 *
 * أغلب المفاتيح محفوظة JSON فيُكتب `JSON.stringify(value)`، لكن
 * وضع النوم محفوظ نصاً خاماً ('endOfSurah' بلا اقتباس — انظر
 * AudioContext) و`parseSleepMode` يقبل الحرفي فقط: كتابته
 * بـJSON.stringify كانت تجعله `'"endOfSurah"'` فيضيع الوضع بصمت
 * بعد الاستيراد. لذلك يُكتب خاماً كما كان، مع فكّ اقتباس واحد إن
 * وصل مقتبساً من نسخة صُنعت بعد استيراد قديم معطوب.
 * (الجولة ٣، 3-16) الكتابة ذرّية عملياً: القيم القديمة تُحفظ
 * أولاً، وعند فشل أي كتابة (امتلاء) يُتراجع عن كل ما كُتب
 * ويُرمى خطأ عربي — لا استيراد جزئي مخلوط.
 */
export function writeBackupDataToStorage(
  data: Record<string, unknown>,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
): void {
  // تجهيز كل القيم قبل أي كتابة، وحفظ القيم القديمة للتراجع.
  const entries: Array<[string, string]> = Object.entries(data).map(
    ([key, value]): [string, string] => {
      if (key === SLEEP_MODE_KEY && typeof value === 'string') {
        let raw = value;
        try {
          const unquoted: unknown = JSON.parse(value);
          if (typeof unquoted === 'string') raw = unquoted;
        } catch {
          // نص خام أصلاً ('endOfSurah') — يُكتب كما هو.
        }
        return [key, raw];
      }
      // (كونان 1.6.2) دفاع ثانٍ: حتى لو وصلت البيانات خاماً دون
      // parseBackupJson، لا يُكتب زوم خارج 60..130 في التخزين.
      if (key === MUSHAF_ZOOM_KEY) {
        return [key, JSON.stringify(clampPageZoom(value))];
      }
      return [key, JSON.stringify(value)];
    }
  );
  // (كونان 1.6.2) استيراد وضع نوم واحد يزيل منافسه القائم في
  // التخزين، فلا يجتمع الوضعان بعد الاستيراد.
  const removals: string[] = [];
  if (SLEEP_MODE_KEY in data && !(SLEEP_TIMER_KEY in data)) {
    removals.push(SLEEP_TIMER_KEY, SLEEP_TIMER_MINUTES_KEY);
  }
  if (SLEEP_TIMER_KEY in data && !(SLEEP_MODE_KEY in data)) {
    removals.push(SLEEP_MODE_KEY);
  }
  // مؤقت مستورد بلا مدة مختارة: مدة المؤقت القديم لا تلتصق به.
  if (SLEEP_TIMER_KEY in data && !(SLEEP_TIMER_MINUTES_KEY in data)) {
    removals.push(SLEEP_TIMER_MINUTES_KEY);
  }
  const previous = new Map<string, string | null>(
    [...entries.map(([key]) => key), ...removals].map((key) => [
      key,
      storage.getItem(key),
    ])
  );

  const written: string[] = [];
  try {
    for (const [key, raw] of entries) {
      storage.setItem(key, raw);
      written.push(key);
    }
    for (const key of removals) {
      storage.removeItem(key);
      written.push(key);
    }
  } catch {
    // (الجولة ٣، 3-16) امتلاء التخزين في المنتصف كان يترك
    // بيانات مخلوطة (بعضها مستورد وبعضها قديم). تراجع كامل عن
    // ما كُتب فعلاً، ثم خطأ عربي واضح.
    let rolledBack = true;
    for (const key of written.reverse()) {
      const old = previous.get(key) ?? null;
      try {
        if (old === null) storage.removeItem(key);
        else storage.setItem(key, old);
      } catch {
        try {
          storage.removeItem(key);
          if (old !== null) storage.setItem(key, old);
        } catch {
          rolledBack = false;
        }
      }
    }
    throw new Error(
      rolledBack
        ? 'تعذّر استيراد النسخة الاحتياطية — امتلأت مساحة التخزين، وأُعيدت بياناتك السابقة كما كانت'
        : 'تعذّر استيراد النسخة الاحتياطية — امتلأت مساحة التخزين أثناء الاستيراد، وقد تكون بعض البيانات غير مكتملة'
    );
  }
}

/** نتيجة مشاركة النسخة الاحتياطية — الإلغاء ليس «غير مدعومة» (3-33). */
export type ShareBackupResult = 'shared' | 'unsupported' | 'cancelled';

/**
 * يشارك ملف النسخة الاحتياطية عبر مشاركة النظام (navigator.share
 * مع File) — الطريقة الوحيدة الموثوقة في WebView أندرويد. يرجع
 * 'unsupported' إن كانت المشاركة بالملفات غير مدعومة، و'cancelled'
 * إن ألغى المستخدم النافذة بنفسه (AbortError) — ولا يلجأ أبداً
 * إلى <a download>.
 */
export async function shareBackupFile(
  jsonText: string
): Promise<ShareBackupResult> {
  const file = new File([jsonText], BACKUP_FILENAME, {
    type: 'application/json',
  });
  if (
    typeof navigator === 'undefined' ||
    !navigator.canShare ||
    !navigator.canShare({ files: [file] })
  ) {
    return 'unsupported';
  }
  try {
    await navigator.share({
      title: 'نسخة احتياطية — صديق المسلم',
      text: 'نسخة احتياطية من العلامات والتقدم والإعدادات',
      files: [file],
    });
    return 'shared';
  } catch (err) {
    if ((err as { name?: string } | null)?.name === 'AbortError') {
      return 'cancelled';
    }
    throw err;
  }
}
