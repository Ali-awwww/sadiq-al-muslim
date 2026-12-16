// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { KhatmaView } from '../src/components/KhatmaView';
import { getTodayDateString } from '../src/lib/arabic';
import { applyKhatmaPlan, getKhatmaPlanStatus } from '../src/lib/khatmaPlan';
import type { KhatmaState, LastReadPosition } from '../src/types/quran';

/**
 * عيب الخطة المنتهية (1.6.3): بعد انتهاء مدة الخطة كان العدّاد
 * يعرض «اليوم ٤١ من ٣٠ · بقي ٠ يوماً» — رقم يتجاوز المدة و«بقي»
 * عالق عند الصفر. الحالة الصادقة: انتهت المدة منذ كذا يوم،
 * وبقي كذا صفحة، مع توجيه لاختيار مدة جديدة أو إلغاء الخطة.
 */

function daysAgo(n: number): string {
  const d = new Date(`${getTodayDateString()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function state(overrides: Partial<KhatmaState> = {}): KhatmaState {
  return {
    dailyGoalPages: 4,
    completedPages: [],
    todayDate: getTodayDateString(),
    pagesReadToday: 0,
    reminderEnabled: false,
    reminderTime: '08:00',
    ...overrides,
  };
}

const done500 = Array.from({ length: 500 }, (_, i) => i + 1);

describe('khatma plan overdue (pure)', () => {
  it('reports how many days past the plan end, never negative daysLeft', () => {
    // 30-day plan started 40 days ago, 104 pages remain.
    const planned = applyKhatmaPlan(state(), 30, daysAgo(40));
    const s = getKhatmaPlanStatus(
      { ...planned, completedPages: done500 },
      getTodayDateString()
    )!;
    expect(s.isOverdue).toBe(true);
    expect(s.daysLeft).toBe(0);
    expect(s.daysOverdue).toBe(10);
  });

  it('the first day past the end is overdue by 0 (ended today)', () => {
    const planned = applyKhatmaPlan(state(), 30, daysAgo(30));
    const s = getKhatmaPlanStatus(
      { ...planned, completedPages: done500 },
      getTodayDateString()
    )!;
    expect(s.isOverdue).toBe(true);
    expect(s.daysOverdue).toBe(0);
  });

  it('the last plan day is not overdue; a completed khatma is never overdue', () => {
    const lastDay = applyKhatmaPlan(state(), 30, daysAgo(29));
    const s1 = getKhatmaPlanStatus(
      { ...lastDay, completedPages: done500 },
      getTodayDateString()
    )!;
    expect(s1.isOverdue).toBe(false);
    expect(s1.daysLeft).toBe(1);
    expect(s1.daysOverdue).toBe(0);

    const longAgo = applyKhatmaPlan(state(), 30, daysAgo(90));
    const s2 = getKhatmaPlanStatus(
      {
        ...longAgo,
        completedPages: Array.from({ length: 604 }, (_, i) => i + 1),
      },
      getTodayDateString()
    )!;
    expect(s2.isComplete).toBe(true);
    expect(s2.isOverdue).toBe(false);
    expect(s2.daysOverdue).toBe(0);
  });
});

describe('khatma plan overdue (KhatmaView)', () => {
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
    return render(
      <KhatmaView
        khatma={initial}
        onUpdateKhatma={vi.fn()}
        lastRead={LAST_READ}
        onJumpToPage={vi.fn()}
        isDark={false}
      />
    );
  }

  it('shows an honest ended state instead of day 41 of 30 / 0 left', () => {
    const planned = applyKhatmaPlan(state(), 30, daysAgo(40));
    const { container } = renderView({ ...planned, completedPages: done500 });
    expect(screen.getByText(/انتهت مدة الخطة منذ ١٠ أيام/)).toBeTruthy();
    expect(screen.getByText(/بقي ١٠٤ صفحات/)).toBeTruthy();
    expect(screen.getByText(/اختر مدة جديدة/)).toBeTruthy();
    expect(container.textContent).not.toContain('اليوم ٤١ من ٣٠');
    expect(container.textContent).not.toContain('بقي ٠');
  });

  it('on the first day past the end it says the plan ended today', () => {
    const planned = applyKhatmaPlan(state(), 30, daysAgo(30));
    renderView({ ...planned, completedPages: done500 });
    expect(screen.getByText(/انتهت مدة الخطة اليوم/)).toBeTruthy();
  });
});

describe('release on push (1.6.3)', () => {
  it('push to main publishes the version release once, guarded by existence', () => {
    const wf = readFileSync(
      join(process.cwd(), '.github/workflows/android-release.yml'),
      'utf8'
    );
    expect(wf).toContain("github.event_name == 'push'");
    expect(wf).toContain('gh release view "${RELEASE_TAG}"');
    expect(wf).toContain('already exists; skipping');
    expect(wf).toContain('group: android-release');
  });
});
