// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { applyKhatmaPlan, planDailyPages } from '../src/lib/khatmaPlan';
import type { KhatmaState } from '../src/types/quran';

const TODAY = '2026-12-09';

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
 * N2 (REVIEW-1.4.17) — RED first: applying a plan to an already
 * completed khatma must NOT zero the stored daily goal.
 * planDailyPages(0, days) is still 0 (pure math, unchanged); the guard
 * lives in applyKhatmaPlan, which keeps the previous goal instead.
 */
describe('N2 (1.4.18) - plan on a completed khatma keeps the daily goal', () => {
  it('applyKhatmaPlan on 604/604 completed keeps the previous dailyGoalPages', () => {
    const prev = state({
      dailyGoalPages: 7,
      completedPages: Array.from({ length: 604 }, (_, i) => i + 1),
    });
    const next = applyKhatmaPlan(prev, 30, TODAY);
    expect(next.dailyGoalPages).toBe(7);
    expect(next.khatmaPlanDays).toBe(30);
    expect(next.khatmaPlanStartedOn).toBe(TODAY);
    expect(next.khatmaPlanStartCompleted).toBe(604);
  });

  it('applyKhatmaPlan on a nearly-complete khatma still derives the goal', () => {
    // 603 done, 1 remains: 30-day plan -> 1/day (not the old goal).
    const prev = state({
      dailyGoalPages: 7,
      completedPages: Array.from({ length: 603 }, (_, i) => i + 1),
    });
    const next = applyKhatmaPlan(prev, 30, TODAY);
    expect(next.dailyGoalPages).toBe(1);
  });

  it('ordinary plans are unchanged (no regression)', () => {
    expect(planDailyPages(604, 30)).toBe(21);
    const next = applyKhatmaPlan(state({ dailyGoalPages: 4 }), 30, TODAY);
    expect(next.dailyGoalPages).toBe(21);
  });
});
