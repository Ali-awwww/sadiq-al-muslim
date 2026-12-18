/**
 * تسجيل قراءة اليوم — مصدر حقيقة واحد (162).
 *
 * المشكلة: `pagesReadToday` (عداد) و`completedPages` (مجموعة صفحات)
 * كانا يتباعدان — +1 يملأ صفحات من الصفحة 1 إن كانت صفحة آخر قراءة
 * مكتملة أصلاً، و−1 يُنقص العداد فقط دون حذف أي صفحة.
 *
 * الحل: العداد يبقى مصدر «قراءة اليوم» (لا نخمّن تواريخ الصفحات
 * القديمة — اشتقاقه من المجموعة كان سيُسقط عداد مستخدمين قدامى
 * عند أول ضغطة)، لكن كل تغيير فيه يطابق تغييراً في المجموعة
 * تماماً، وسجل اختياري `pageLog` (صفحة + تاريخ، بترتيب الإضافة)
 * يحدد أي صفحة يحذفها −1: آخر صفحة سُجّلت اليوم.
 * +1 تضيف أول صفحة غير مقروءة بدءاً من صفحة آخر قراءة فقط —
 * لا ملء من الصفحة 1 أبداً، ولا إضافة إن لم تبقَ صفحة غير مقروءة
 * بعدها (لا يتغير العداد ولا المجموعة). −1 تحذف آخر صفحة سُجّلت
 * اليوم؛ وبلا سجل (بيانات قديمة) تحذف أكبر صفحة مكتملة — موثّق
 * كاحتياطي للبيانات السابقة على السجل فقط.
 *
 * (1.4.17) السجل يُحافَظ عليه دائماً منذ الآن: أي تغيير (+1/−1
 * أو تبديل من القارئ) ينشئ السجل إن غاب. بدونه لا يمكن اشتقاق
 * سلسلة القراءة (140) أبداً. (تحديث الجولة ٤، 4-16: صار
 * DEFAULT_KHATMA يحمل pageLog فارغاً وuseLocalStorage يدمج
 * الافتراضي في البيانات المخزنة منذ 3-10 في الجولة ٣، فالسجل
 * موجود عادة؛ إنشاؤه هنا عند الغياب يبقى احتياطاً لمسارات لا
 * تمر بالخطاف — استيراد نسخة قديمة أو نداء مباشر.) الصفحات
 * القديمة بلا تواريخ لا تُخمَّن أبداً: السلسلة تُحسب فقط من
 * الأيام ذات الإدخالات، فتبدأ التراكم من أول تسجيل بعد هذا
 * الإصدار.
 */
import type { KhatmaState } from '../types/quran';

export interface PageLogEntry {
  page: number;
  /** تاريخ التسجيل YYYY-MM-DD. */
  date: string;
}

export type KhatmaStateWithLog = KhatmaState & {
  pageLog?: PageLogEntry[];
};

export function getPageLog(state: KhatmaStateWithLog): PageLogEntry[] {
  return Array.isArray(state.pageLog) ? state.pageLog : [];
}

/** (كونان 1.6.2) عدد الصفحات المكتملة الفريدة ضمن ١..٦٠٤ فقط. */
export function countUniqueCompletedPages(completedPages: number[]): number {
  const seen = new Set<number>();
  for (const p of completedPages) {
    if (Number.isInteger(p) && p >= 1 && p <= 604) seen.add(p);
  }
  return seen.size;
}

/** عدد صفحات اليوم من العداد (مع مراعاة تبدّل التاريخ). */
export function countPagesReadToday(
  state: KhatmaStateWithLog,
  today: string
): number {
  return state.todayDate === today ? state.pagesReadToday : 0;
}

/** أول صفحة غير مقروءة بدءاً من `fromPage` صعوداً، أو null. */
export function nextUnreadPageFrom(
  completedPages: number[],
  fromPage: number
): number | null {
  const done = new Set(completedPages);
  for (let p = Math.max(1, Math.floor(fromPage) || 1); p <= 604; p++) {
    if (!done.has(p)) return p;
  }
  return null;
}

/**
 * يطبّق تسجيل (+1) أو إلغاء (−1) صفحة على حالة الختمة، مع بقاء
 * العداد والمجموعة متسقين (+1/−1 متناظران — اختبار يثبت ذلك).
 */
export function applyLogPages(
  prev: KhatmaStateWithLog,
  delta: number,
  today: string,
  lastReadPage: number
): KhatmaStateWithLog {
  const log = getPageLog(prev);
  const todayCount = prev.todayDate === today ? prev.pagesReadToday : 0;
  const nextSet = new Set(prev.completedPages);

  if (delta > 0) {
    const page = nextUnreadPageFrom(prev.completedPages, lastReadPage);
    // لا صفحة غير مقروءة بعد آخر قراءة: لا ملء من الصفحة 1، ولا تغيير
    // في المجموعة — لكن العداد يُضبط على todayCount حتى لا يُرحَّل
    // عدّاد أمس إلى اليوم عند تبدّل التاريخ (كونان 2026-12-18).
    if (page === null) return { ...prev, todayDate: today, pagesReadToday: todayCount };
    nextSet.add(page);
    // (1.4.17) السجل يُنشأ هنا إن غاب — لا انتظار لبيانات قديمة.
    return {
      ...prev,
      todayDate: today,
      pagesReadToday: todayCount + 1,
      completedPages: Array.from(nextSet).sort((a, b) => a - b),
      pageLog: [...log, { page, date: today }],
    };
  }

  if (delta < 0) {
    if (todayCount <= 0) return { ...prev, todayDate: today, pagesReadToday: todayCount };
    // آخر صفحة سُجّلت اليوم (آخر إدخال في السجل بتاريخ اليوم).
    let removePage: number | null = null;
    for (let i = log.length - 1; i >= 0; i--) {
      if (log[i].date === today) {
        removePage = log[i].page;
        break;
      }
    }
    // سجل فارغ (بيانات قديمة بلا سجل): احتياطياً تُحذف أكبر صفحة
    // مكتملة حتى يبقى العداد والمجموعة متناظرين — لا يُنقَص
    // العداد وحده أبداً.
    if (removePage === null) {
      if (nextSet.size === 0) return { ...prev, todayDate: today, pagesReadToday: todayCount };
      removePage = Math.max(...nextSet);
    }
    nextSet.delete(removePage);
    // يُحذف إدخال سجل الصفحة المحذوفة نفسها (أيّاً كان تاريخه)؛
    // وسجلٌ فارغ يُحفَظ فارغاً ليبدأ التراكم من هنا.
    const idx = log.findIndex((e) => e.page === removePage);
    return {
      ...prev,
      todayDate: today,
      pagesReadToday: todayCount - 1,
      completedPages: Array.from(nextSet).sort((a, b) => a - b),
      pageLog: idx >= 0 ? [...log.slice(0, idx), ...log.slice(idx + 1)] : log,
    };
  }

  return prev;
}

/** يسجّل صفحة كمقروءة (من قارئ المصحف) مع إدخال سجل بتاريخ اليوم. */
export function markPageCompleted(
  prev: KhatmaStateWithLog,
  page: number,
  today: string
): KhatmaStateWithLog {
  if (prev.completedPages.includes(page)) return prev;
  const todayCount = prev.todayDate === today ? prev.pagesReadToday : 0;
  return {
    ...prev,
    todayDate: today,
    pagesReadToday: todayCount + 1,
    completedPages: [...prev.completedPages, page].sort((a, b) => a - b),
    // (1.4.17) السجل يُنشأ هنا إن غاب.
    pageLog: [...getPageLog(prev), { page, date: today }],
  };
}

/** يلغي تمييز صفحة كمقروءة (من قارئ المصحف) مع حذف إدخال سجلها. */
export function unmarkPageCompleted(
  prev: KhatmaStateWithLog,
  page: number,
  today: string
): KhatmaStateWithLog {
  if (!prev.completedPages.includes(page)) return prev;
  const todayCount = prev.todayDate === today ? prev.pagesReadToday : 0;
  const log = getPageLog(prev);
  const idx = log.findIndex((e) => e.page === page);
  // (كونان 2026-12-15) إلغاء صفحة سُجّلت في يوم سابق لا ينقص
  // عدّاد اليوم؛ النقص فقط إن كان سجلها بتاريخ اليوم.
  const loggedToday = idx >= 0 && log[idx].date === today;
  return {
    ...prev,
    todayDate: today,
    pagesReadToday: loggedToday ? Math.max(0, todayCount - 1) : todayCount,
    completedPages: prev.completedPages.filter((p) => p !== page),
    pageLog: idx >= 0 ? [...log.slice(0, idx), ...log.slice(idx + 1)] : log,
  };
}
