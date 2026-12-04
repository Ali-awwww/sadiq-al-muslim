// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { KhatmaView } from '../src/components/KhatmaView';
import { getTodayDateString } from '../src/lib/arabic';
import {
  KHATMA_PLAN_DAYS,
  applyKhatmaPlan,
  clearKhatmaPlan,
  getKhatmaPlanStatus,
  isKhatmaPlanDays,
  parseKhatmaPlanDays,
  planDailyPages,
} from '../src/lib/khatmaPlan';
import type { KhatmaState, LastReadPosition } from '../src/types/quran';

const TODAY = '2026-12-03';

function state(overrides: Partial<KhatmaState> = {}): KhatmaState {
  return {
    dailyGoalPages: 4,
    completedPages: [],
    todayDate: TODAY,
    pagesReadToday: 0,
    reminderEnabled: false,
    reminderTime: '08:00',
    ...overrides,
  };
}

/**
 * (138) خطة ختمة بالمدة: المنتقي يشتق الورد اليومي من المتبقي
 * ويضبط الهدف القائم — لا نظام هدف ثانٍ.
 */
describe('138 - khatma plan by duration (pure)', () => {
  it('planDailyPages is ceil(remaining / days): 604 -> 21/11/7/4/2', () => {
    expect(planDailyPages(604, 30)).toBe(21);
    expect(planDailyPages(604, 60)).toBe(11);
    expect(planDailyPages(604, 90)).toBe(7);
    expect(planDailyPages(604, 180)).toBe(4);
    expect(planDailyPages(604, 365)).toBe(2);
  });

  it('planDailyPages derives from the REMAINING pages, not 604', () => {
    // 100 pages done: 504 remain -> 17/day for 30 days, not 21.
    expect(planDailyPages(504, 30)).toBe(17);
    expect(planDailyPages(1, 365)).toBe(1);
    expect(planDailyPages(0, 30)).toBe(0);
  });

  it('only 30/60/90/180/365 are valid plan durations', () => {
    expect(KHATMA_PLAN_DAYS).toEqual([30, 60, 90, 180, 365]);
    expect(isKhatmaPlanDays(30)).toBe(true);
    expect(isKhatmaPlanDays(45)).toBe(false);
    expect(isKhatmaPlanDays('30')).toBe(false);
    expect(parseKhatmaPlanDays(90)).toBe(90);
    expect(parseKhatmaPlanDays(7)).toBeNull();
  });

  it('applyKhatmaPlan sets the derived daily goal and the plan basis', () => {
    const next = applyKhatmaPlan(state(), 30, TODAY);
    expect(next.dailyGoalPages).toBe(21);
    expect(next.khatmaPlanDays).toBe(30);
    expect(next.khatmaPlanStartedOn).toBe(TODAY);
    expect(next.khatmaPlanStartCompleted).toBe(0);
  });

  it('applyKhatmaPlan from 100 completed pages sets 17/day and records the basis', () => {
    const prev = state({ completedPages: Array.from({ length: 100 }, (_, i) => i + 1) });
    const next = applyKhatmaPlan(prev, 30, TODAY);
    expect(next.dailyGoalPages).toBe(17);
    expect(next.khatmaPlanStartCompleted).toBe(100);
  });

  it('clearKhatmaPlan removes the plan fields and keeps the daily goal', () => {
    const planned = applyKhatmaPlan(state(), 60, TODAY);
    const cleared = clearKhatmaPlan(planned);
    expect(cleared.khatmaPlanDays).toBeUndefined();
    expect(cleared.khatmaPlanStartedOn).toBeUndefined();
    expect(cleared.khatmaPlanStartCompleted).toBeUndefined();
    expect(cleared.dailyGoalPages).toBe(11);
  });

  it('getKhatmaPlanStatus is null without a valid plan', () => {
    expect(getKhatmaPlanStatus(state(), TODAY)).toBeNull();
    expect(
      getKhatmaPlanStatus(state({ khatmaPlanDays: 45, khatmaPlanStartedOn: TODAY }), TODAY)
    ).toBeNull();
    expect(
      getKhatmaPlanStatus(state({ khatmaPlanDays: 30 }), TODAY)
    ).toBeNull();
  });

  it('on the start day the plan is on track with the full daily need', () => {
    const planned = applyKhatmaPlan(state(), 30, TODAY);
    const status = getKhatmaPlanStatus(planned, TODAY)!;
    expect(status.daysElapsed).toBe(0);
    expect(status.daysLeft).toBe(30);
    expect(status.expectedPages).toBe(0);
    expect(status.actualPages).toBe(0);
    expect(status.pagesDiff).toBe(0);
    expect(status.dailyNeeded).toBe(21);
    expect(status.isComplete).toBe(false);
    expect(status.isOverdue).toBe(false);
  });

  it('behind/ahead is measured against the straight line from the plan start', () => {
    // Started 15 days ago at 0 pages, 30-day plan: expected 302.
    const planned = applyKhatmaPlan(state(), 30, '2026-11-18');
    const behind = { ...planned, completedPages: Array.from({ length: 200 }, (_, i) => i + 1) };
    const s1 = getKhatmaPlanStatus(behind, TODAY)!;
    expect(s1.daysElapsed).toBe(15);
    expect(s1.expectedPages).toBe(302);
    expect(s1.pagesDiff).toBe(-102);
    // 404 remain, 15 days left -> 27/day to catch up.
    expect(s1.dailyNeeded).toBe(27);

    const ahead = { ...planned, completedPages: Array.from({ length: 400 }, (_, i) => i + 1) };
    const s2 = getKhatmaPlanStatus(ahead, TODAY)!;
    expect(s2.pagesDiff).toBe(98);
    expect(s2.dailyNeeded).toBe(14);
  });

  it('overdue: duration past with pages remaining', () => {
    const planned = applyKhatmaPlan(state(), 30, '2026-10-24');
    const s = getKhatmaPlanStatus(
      { ...planned, completedPages: Array.from({ length: 500 }, (_, i) => i + 1) },
      TODAY
    )!;
    expect(s.daysLeft).toBe(0);
    expect(s.isOverdue).toBe(true);
    expect(s.dailyNeeded).toBe(104);
  });

  it('complete: 604 pages -> isComplete, dailyNeeded 0', () => {
    const planned = applyKhatmaPlan(state(), 30, '2026-11-18');
    const s = getKhatmaPlanStatus(
      { ...planned, completedPages: Array.from({ length: 604 }, (_, i) => i + 1) },
      TODAY
    )!;
    expect(s.isComplete).toBe(true);
    expect(s.dailyNeeded).toBe(0);
    expect(s.isOverdue).toBe(false);
  });
});

describe('138 - khatma plan picker in KhatmaView', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const LAST_READ: LastReadPosition = {
    page: 1,
    surahNumber: 1,
    surahName: 'الفاتحة',
    ayahNumber: 1,
    updatedAt: Date.now(),
  };

  function renderView(initial: KhatmaState) {
    let current = initial;
    const onUpdateKhatma = vi.fn(
      (updater: (prev: KhatmaState) => KhatmaState) => {
        current = updater(current);
      }
    );
    const onJumpToPage = vi.fn();
    const utils = render(
      <KhatmaView
        khatma={current}
        onUpdateKhatma={onUpdateKhatma}
        lastRead={LAST_READ}
        onJumpToPage={onJumpToPage}
        isDark={false}
      />
    );
    return { ...utils, onUpdateKhatma, getState: () => current };
  }

  it('shows the five durations with derived pages/day; picking 30 sets a 21-page goal', () => {
    const { getState } = renderView(state());
    expect(screen.getByText('خطة الختمة')).toBeTruthy();
    fireEvent.click(screen.getByText('٣٠ يوماً'));
    expect(getState().dailyGoalPages).toBe(21);
    expect(getState().khatmaPlanDays).toBe(30);
    expect(getState().khatmaPlanStartedOn).toBe(getTodayDateString());
  });

  it('derives from remaining pages: 100 done -> 30 days shows 17/day', () => {
    renderView(
      state({ completedPages: Array.from({ length: 100 }, (_, i) => i + 1) })
    );
    expect(screen.getByText('١٧ صفحة/يوم')).toBeTruthy();
  });

  it('an active plan shows its status line', () => {
    const planned = applyKhatmaPlan(state(), 30, getTodayDateString());
    renderView(planned);
    expect(screen.getByText(/اليوم ١ من ٣٠/)).toBeTruthy();
    expect(screen.getByText(/على الخطة تماماً/)).toBeTruthy();
    expect(screen.getByText(/للحاق بالخطة: ٢١ صفحة\/يوم/)).toBeTruthy();
  });
});
