import { describe, expect, it } from 'vitest';
import {
  applyLogPages,
  countPagesReadToday,
  markPageCompleted,
  nextUnreadPageFrom,
  unmarkPageCompleted,
  type KhatmaStateWithLog,
} from '../src/lib/khatmaLog';

function base(overrides: Partial<KhatmaStateWithLog> = {}): KhatmaStateWithLog {
  return {
    dailyGoalPages: 4,
    completedPages: [],
    todayDate: '2026-12-02',
    pagesReadToday: 0,
    reminderEnabled: false,
    reminderTime: '08:00',
    ...overrides,
  };
}

const TODAY = '2026-12-02';

describe('162 - single source of truth for today\'s reading', () => {
  it('+1 then -1 is symmetric: counter and set both return to start', () => {
    let s = base({ completedPages: [5], pagesReadToday: 1, pageLog: [{ page: 5, date: TODAY }] });
    s = applyLogPages(s, 1, TODAY, 5);
    expect(s.completedPages).toEqual([5, 6]);
    expect(s.pagesReadToday).toBe(2);
    s = applyLogPages(s, -1, TODAY, 6);
    expect(s.completedPages).toEqual([5]);
    expect(s.pagesReadToday).toBe(1);
    // The removed page is the last one added (6), not an arbitrary page.
    expect(s.pageLog).toEqual([{ page: 5, date: TODAY }]);
  });

  it('+1 never auto-fills from page 1 when last-read page is complete', () => {
    // Pages 1..10 all complete; last read is page 10. Old code filled
    // from page 1 (already complete, so it scanned 1..604 and added
    // page 11 — here it must add 11, never re-add 1..10).
    const s = base({
      completedPages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      pagesReadToday: 3,
    });
    const next = applyLogPages(s, 1, TODAY, 10);
    expect(next.completedPages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(next.pagesReadToday).toBe(4);
  });

  it('+1 is a no-op when every page from last-read onward is complete', () => {
    const allFrom600 = Array.from({ length: 5 }, (_, i) => 600 + i);
    const s = base({ completedPages: allFrom600, pagesReadToday: 2 });
    const next = applyLogPages(s, 1, TODAY, 600);
    expect(next.completedPages).toEqual(allFrom600);
    expect(next.pagesReadToday).toBe(2);
  });

  it('date change + no unread page after last-read: +1 resets stale counter to 0', () => {
    // Yesterday: 5 pages read, last read 604, earlier pages remain.
    // Today +1 finds no unread page from 604 onward, so it is a no-op
    // for the set — but it must not carry yesterday's counter into
    // today (KhatmaView would show it as today's reading, -1 enabled).
    const s = base({
      completedPages: [604],
      todayDate: '2026-12-01',
      pagesReadToday: 5,
      pageLog: [{ page: 604, date: '2026-12-01' }],
    });
    const next = applyLogPages(s, 1, TODAY, 604);
    expect(next.completedPages).toEqual([604]);
    expect(next.todayDate).toBe(TODAY);
    expect(next.pagesReadToday).toBe(0);
    // Same for a -1 no-op after the date change.
    const minus = applyLogPages(s, -1, TODAY, 604);
    expect(minus.completedPages).toEqual([604]);
    expect(minus.todayDate).toBe(TODAY);
    expect(minus.pagesReadToday).toBe(0);
  });

  it('-1 removes the last page logged today, not the largest page', () => {
    // Logged today in order 10 then 3 (reader toggles can add out of
    // order); -1 must remove 3 (last added), even though 10 is larger.
    const s = base({
      completedPages: [3, 10],
      pagesReadToday: 2,
      pageLog: [
        { page: 10, date: TODAY },
        { page: 3, date: TODAY },
      ],
    });
    const next = applyLogPages(s, -1, TODAY, 10);
    expect(next.completedPages).toEqual([10]);
    expect(next.pagesReadToday).toBe(1);
  });

  it('-1 is a no-op when nothing was read today', () => {
    const s = base({ completedPages: [7], pagesReadToday: 0 });
    const next = applyLogPages(s, -1, TODAY, 7);
    expect(next.completedPages).toEqual([7]);
    expect(next.pagesReadToday).toBe(0);
  });

  it('-1 on legacy data without a log removes the largest completed page', () => {
    const s = base({ completedPages: [2, 9, 4], pagesReadToday: 2 });
    const next = applyLogPages(s, -1, TODAY, 9);
    expect(next.completedPages).toEqual([2, 4]);
    expect(next.pagesReadToday).toBe(1);
  });

  it('nextUnreadPageFrom scans upward only, never wraps to page 1', () => {
    expect(nextUnreadPageFrom([1, 2, 3], 2)).toBe(4);
    expect(nextUnreadPageFrom([600, 601, 602, 603, 604], 600)).toBeNull();
    expect(nextUnreadPageFrom([], 1)).toBe(1);
    expect(nextUnreadPageFrom([5], 5)).toBe(6);
  });

  it('reader toggle keeps counter and set in sync in both directions', () => {
    let s = base();
    s = markPageCompleted(s, 12, TODAY);
    expect(s.completedPages).toEqual([12]);
    expect(s.pagesReadToday).toBe(1);
    s = markPageCompleted(s, 12, TODAY); // duplicate toggle-on is a no-op
    expect(s.pagesReadToday).toBe(1);
    s = unmarkPageCompleted(s, 12, TODAY);
    expect(s.completedPages).toEqual([]);
    expect(s.pagesReadToday).toBe(0);
    s = unmarkPageCompleted(s, 12, TODAY); // duplicate toggle-off is a no-op
    expect(s.pagesReadToday).toBe(0);
  });

  it('countPagesReadToday resets across dates', () => {
    const s = base({ todayDate: '2026-12-01', pagesReadToday: 3 });
    expect(countPagesReadToday(s, TODAY)).toBe(0);
    expect(countPagesReadToday(s, '2026-12-01')).toBe(3);
  });

  it('(1.4.17) a legacy state without a log gains one on its first +1, so the streak (140) can accrue', () => {
    // Before 1.4.17 nothing ever created pageLog (DEFAULT_KHATMA has
    // none, useLocalStorage does not merge defaults) — the streak
    // would have stayed 0 forever. The log starts here; old pages
    // are never back-dated.
    const s = base({ completedPages: [5], pagesReadToday: 1 });
    expect(s.pageLog).toBeUndefined();
    const next = applyLogPages(s, 1, TODAY, 5);
    expect(next.completedPages).toEqual([5, 6]);
    expect(next.pageLog).toEqual([{ page: 6, date: TODAY }]);
    // And a reader toggle does the same.
    const marked = markPageCompleted(base({ completedPages: [] }), 12, TODAY);
    expect(marked.pageLog).toEqual([{ page: 12, date: TODAY }]);
  });

  it('(1.4.17) -1 on legacy data still removes the largest page, and leaves an empty log behind', () => {
    const s = base({ completedPages: [2, 9, 4], pagesReadToday: 2 });
    const next = applyLogPages(s, -1, TODAY, 9);
    expect(next.completedPages).toEqual([2, 4]);
    expect(next.pagesReadToday).toBe(1);
    expect(next.pageLog).toEqual([]);
  });
});
