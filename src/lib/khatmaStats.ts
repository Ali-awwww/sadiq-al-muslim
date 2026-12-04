/**
 * إحصاءات القراءة (140) — دوال خالصة بلا اعتماد على React.
 *
 * المصدران هما البيانات القائمة نفسها، لا مخزن جديد:
 * - السلسلة تُشتق من `pageLog` (صفحة + تاريخ) — أيام مميزة
 *   بإدخالات، متتالية بالتقويم. بلا سجل (بيانات قبل 1.4.17)
 *   السلسلة 0 بصراحة: لا تُخمَّن تواريخ للصفحات القديمة.
 * - خريطة الأجزاء تُشتق من `completedPages` + بدايات الأجزاء
 *   بالصفحات. بدايات الأجزاء تُشتق من الـ meta (مراجع الأجزاء
 *   والصفحات) عند توفرها، وإلا من جدول المصحف المدني الثابت.
 *
 * الدقائق الحقيقية ليست هنا عمداً: لا أي تتبّع زمن قراءة في
 * التطبيق، فتُفصَل لبند لاحق بأدوات قياس جديدة.
 */
import { dateKeyToDayNumber, resolvePageFromMeta } from './arabic';
import type { PageLogEntry } from './khatmaLog';
import type { QuranMeta } from '../types/quran';

export interface ReadingStreak {
  /** أيام متتالية حتى اليوم (أو الأمس إن لم تُقرأ صفحة اليوم بعد). */
  current: number;
  /** أطول سلسلة متتالية في السجل كله. */
  longest: number;
}

/**
 * سلسلة القراءة من سجل الصفحات. اليوم بلا قراءة لا يقطع
 * السلسلة بعد — تُحسَب حتى الأمس؛ يومان بلا قراءة يقطعانها.
 */
export function computeReadingStreak(
  pageLog: PageLogEntry[] | undefined,
  today: string
): ReadingStreak {
  const days = new Set<number>();
  for (const entry of pageLog ?? []) {
    const n = dateKeyToDayNumber(entry.date);
    if (n !== null) days.add(n);
  }
  const todayDay = dateKeyToDayNumber(today);
  if (todayDay === null || days.size === 0) {
    return { current: 0, longest: 0 };
  }

  let longest = 0;
  for (const d of days) {
    // بداية سلسلة فقط (اليوم السابق غائب) — ثم امشِ للأمام.
    if (!days.has(d - 1)) {
      let run = 1;
      while (days.has(d + run)) run++;
      longest = Math.max(longest, run);
    }
  }

  let cursor = days.has(todayDay) ? todayDay : todayDay - 1;
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, longest };
}

/**
 * بدايات الأجزاء بالصفحات في المصحف المدني (604 صفحات):
 * الجزء 1 من 21 صفحة (1–21)، الأجزاء 2–29 من 20 صفحة،
 * والجزء 30 من 23 صفحة (582–604). المجموع 21+560+23=604.
 */
export const JUZ_START_PAGES: readonly number[] = [
  1, 22, 42, 62, 82, 102, 122, 142, 162, 182, 202, 222, 242, 262, 282, 302,
  322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

/**
 * بدايات الأجزاء من الـ meta (مرجع كل جزء = أول آية فيه،
 * تُحلّ إلى صفحتها)؛ عند أي نقص أو نتيجة غير متزايدة يُرجَع
 * الجدول الثابت أعلاه.
 */
export function getJuzStartPages(meta: QuranMeta | null | undefined): number[] {
  const juzRefs = meta?.juzs?.references;
  const pageRefs = meta?.pages?.references;
  if (juzRefs && juzRefs.length === 30 && pageRefs && pageRefs.length >= 604) {
    const derived = juzRefs.map((r) =>
      resolvePageFromMeta(pageRefs, r.surah, r.ayah)
    );
    const valid =
      derived.length === 30 &&
      derived.every(
        (p, i) =>
          Number.isInteger(p) &&
          p >= 1 &&
          p <= 604 &&
          (i === 0 || p > derived[i - 1])
      );
    if (valid) return derived;
  }
  return [...JUZ_START_PAGES];
}

export type JuzStatus = 'complete' | 'partial' | 'not-started';

export interface JuzCompletion {
  juz: number; // 1..30
  startPage: number;
  endPage: number;
  totalPages: number;
  donePages: number;
  status: JuzStatus;
}

/** حالة كل جزء من الصفحات المنجزة. */
export function computeJuzCompletion(
  completedPages: number[],
  juzStartPages: readonly number[] = JUZ_START_PAGES
): JuzCompletion[] {
  const done = new Set(
    completedPages.filter((p) => Number.isInteger(p) && p >= 1 && p <= 604)
  );
  return juzStartPages.map((start, i) => {
    const end = i + 1 < juzStartPages.length ? juzStartPages[i + 1] - 1 : 604;
    let donePages = 0;
    for (let p = start; p <= end; p++) {
      if (done.has(p)) donePages++;
    }
    const totalPages = end - start + 1;
    return {
      juz: i + 1,
      startPage: start,
      endPage: end,
      totalPages,
      donePages,
      status:
        donePages === 0
          ? 'not-started'
          : donePages >= totalPages
            ? 'complete'
            : 'partial',
    };
  });
}
