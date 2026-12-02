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
  const hasLog = prev.pageLog !== undefined;
  const todayCount = prev.todayDate === today ? prev.pagesReadToday : 0;
  const nextSet = new Set(prev.completedPages);

  if (delta > 0) {
    const page = nextUnreadPageFrom(prev.completedPages, lastReadPage);
    // لا صفحة غير مقروءة بعد آخر قراءة: لا ملء من الصفحة 1، ولا تغيير.
    if (page === null) return { ...prev, todayDate: today };
    nextSet.add(page);
    const next: KhatmaStateWithLog = {
      ...prev,
      todayDate: today,
      pagesReadToday: todayCount + 1,
      completedPages: Array.from(nextSet).sort((a, b) => a - b),
    };
    if (hasLog) next.pageLog = [...log, { page, date: today }];
    return next;
  }

  if (delta < 0) {
    if (todayCount <= 0) return { ...prev, todayDate: today };
    // آخر صفحة سُجّلت اليوم (آخر إدخال في السجل بتاريخ اليوم).
    let removePage: number | null = null;
    if (hasLog) {
      for (let i = log.length - 1; i >= 0; i--) {
        if (log[i].date === today) {
          removePage = log[i].page;
          break;
        }
      }
      // سجل موجود ولا صفحة سُجّلت اليوم: احتياطياً تُحذف أكبر صفحة
      // مكتملة (كما في البيانات القديمة) حتى يبقى العداد والمجموعة
      // متناظرين — لا يُنقَص العداد وحده أبداً.
      if (removePage === null) {
        if (nextSet.size === 0) return { ...prev, todayDate: today };
        removePage = Math.max(...nextSet);
      }
    } else {
      // بيانات قديمة بلا سجل: أكبر صفحة مكتملة (الاحتياطي الموثّق).
      if (nextSet.size === 0) return { ...prev, todayDate: today };
      removePage = Math.max(...nextSet);
    }
    nextSet.delete(removePage);
    const next: KhatmaStateWithLog = {
      ...prev,
      todayDate: today,
      pagesReadToday: todayCount - 1,
      completedPages: Array.from(nextSet).sort((a, b) => a - b),
    };
    if (hasLog) {
      // يُحذف إدخال سجل الصفحة المحذوفة نفسها (أيّاً كان تاريخه).
      const idx = log.findIndex((e) => e.page === removePage);
      next.pageLog =
        idx >= 0 ? [...log.slice(0, idx), ...log.slice(idx + 1)] : log;
    }
    return next;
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
  const next: KhatmaStateWithLog = {
    ...prev,
    todayDate: today,
    pagesReadToday: todayCount + 1,
    completedPages: [...prev.completedPages, page].sort((a, b) => a - b),
  };
  if (prev.pageLog !== undefined) {
    next.pageLog = [...getPageLog(prev), { page, date: today }];
  }
  return next;
}

/** يلغي تمييز صفحة كمقروءة (من قارئ المصحف) مع حذف إدخال سجلها. */
export function unmarkPageCompleted(
  prev: KhatmaStateWithLog,
  page: number,
  today: string
): KhatmaStateWithLog {
  if (!prev.completedPages.includes(page)) return prev;
  const todayCount = prev.todayDate === today ? prev.pagesReadToday : 0;
  const next: KhatmaStateWithLog = {
    ...prev,
    todayDate: today,
    pagesReadToday: Math.max(0, todayCount - 1),
    completedPages: prev.completedPages.filter((p) => p !== page),
  };
  if (prev.pageLog !== undefined) {
    const log = getPageLog(prev);
    const idx = log.findIndex((e) => e.page === page);
    next.pageLog =
      idx >= 0 ? [...log.slice(0, idx), ...log.slice(idx + 1)] : log;
  }
  return next;
}
