// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { KhatmaView } from '../src/components/KhatmaView';
import { getTodayDateString } from '../src/lib/arabic';
import {
  JUZ_START_PAGES,
  computeJuzCompletion,
  computeReadingStreak,
  getJuzStartPages,
} from '../src/lib/khatmaStats';
import type { PageOrJuzRef, QuranMeta } from '../src/types/quran';
import type { KhatmaState, LastReadPosition } from '../src/types/quran';

function dateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * (140) سلسلة قراءة + خريطة أجزاء، بلا دقائق (مفصولة لبند لاحق):
 * كلاهما اشتقاق من البيانات القائمة — السلسلة من pageLog،
 * والخريطة من completedPages + بدايات الأجزاء.
 */
describe('140 - reading streak (pure)', () => {
  const today = getTodayDateString();

  it('no log -> streak 0, honestly (old pages are never back-dated)', () => {
    expect(computeReadingStreak(undefined, today)).toEqual({ current: 0, longest: 0 });
    expect(computeReadingStreak([], today)).toEqual({ current: 0, longest: 0 });
  });

  it('three consecutive days ending today -> current 3, longest 3', () => {
    const log = [0, 1, 2].map((ago) => ({ page: ago + 1, date: dateKey(ago) }));
    expect(computeReadingStreak(log, today)).toEqual({ current: 3, longest: 3 });
  });

  it('three days ending yesterday still count: today is not over yet', () => {
    const log = [1, 2, 3].map((ago) => ({ page: ago + 1, date: dateKey(ago) }));
    expect(computeReadingStreak(log, today)).toEqual({ current: 3, longest: 3 });
  });

  it('a missed yesterday breaks the current streak, longest survives', () => {
    const log = [
      { page: 1, date: dateKey(0) },
      { page: 2, date: dateKey(2) },
      { page: 3, date: dateKey(3) },
      { page: 4, date: dateKey(4) },
    ];
    expect(computeReadingStreak(log, today)).toEqual({ current: 1, longest: 3 });
  });

  it('duplicate entries on one day count once; invalid dates are ignored', () => {
    const log = [
      { page: 1, date: dateKey(0) },
      { page: 2, date: dateKey(0) },
      { page: 3, date: dateKey(1) },
      { page: 4, date: '2026-13-40' },
      { page: 5, date: 'not-a-date' },
    ];
    expect(computeReadingStreak(log, today)).toEqual({ current: 2, longest: 2 });
  });
});

describe('140 - juz map (pure)', () => {
  it('the Madani table is 30 starts, 1..582, strictly increasing, covering 604 pages', () => {
    expect(JUZ_START_PAGES).toHaveLength(30);
    expect(JUZ_START_PAGES[0]).toBe(1);
    expect(JUZ_START_PAGES[29]).toBe(582);
    for (let i = 1; i < 30; i++) {
      expect(JUZ_START_PAGES[i]).toBeGreaterThan(JUZ_START_PAGES[i - 1]);
    }
    const map = computeJuzCompletion([]);
    expect(map.reduce((sum, j) => sum + j.totalPages, 0)).toBe(604);
    expect(map[0].totalPages).toBe(21);
    expect(map[29].totalPages).toBe(23);
    expect(map[1].totalPages).toBe(20);
  });

  it('empty progress -> every juz not-started', () => {
    const map = computeJuzCompletion([]);
    expect(map).toHaveLength(30);
    expect(map.every((j) => j.status === 'not-started')).toBe(true);
    expect(map[0]).toEqual({
      juz: 1,
      startPage: 1,
      endPage: 21,
      totalPages: 21,
      donePages: 0,
      status: 'not-started',
    });
  });

  it('pages 1..21 complete juz 1 only; page 604 alone is juz 30 partial 1/23', () => {
    const map = computeJuzCompletion(Array.from({ length: 21 }, (_, i) => i + 1));
    expect(map[0].status).toBe('complete');
    expect(map[0].donePages).toBe(21);
    expect(map[1].status).toBe('not-started');

    const solo = computeJuzCompletion([604]);
    expect(solo[29]).toEqual({
      juz: 30,
      startPage: 582,
      endPage: 604,
      totalPages: 23,
      donePages: 1,
      status: 'partial',
    });
  });

  it('all 604 pages -> all juz complete', () => {
    const map = computeJuzCompletion(Array.from({ length: 604 }, (_, i) => i + 1));
    expect(map.every((j) => j.status === 'complete')).toBe(true);
  });

  it('getJuzStartPages derives from meta when valid, else falls back to the table', () => {
    expect(getJuzStartPages(null)).toEqual([...JUZ_START_PAGES]);
    expect(getJuzStartPages(undefined)).toEqual([...JUZ_START_PAGES]);
    expect(getJuzStartPages({ juzs: { count: 30, references: [] } } as unknown as QuranMeta)).toEqual([
      ...JUZ_START_PAGES,
    ]);

    // Synthetic meta consistent with the table: page p starts at
    // surah 2 ayah p-1 (page 1 starts surah 1 ayah 1); juz n starts
    // at the ayah that opens its first page.
    const pageRefs: PageOrJuzRef[] = [{ surah: 1, ayah: 1 }];
    for (let p = 2; p <= 604; p++) pageRefs.push({ surah: 2, ayah: p - 1 });
    const juzRefs: PageOrJuzRef[] = [{ surah: 1, ayah: 1 }];
    for (let n = 2; n <= 30; n++) {
      juzRefs.push({ surah: 2, ayah: JUZ_START_PAGES[n - 1] - 1 });
    }
    const meta = {
      surahs: { count: 114, references: [] },
      juzs: { count: 30, references: juzRefs },
      pages: { count: 604, references: pageRefs },
    } as unknown as QuranMeta;
    expect(getJuzStartPages(meta)).toEqual([...JUZ_START_PAGES]);
  });
});

describe('140 - streak and juz map in KhatmaView', () => {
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
    page: 5,
    surahNumber: 2,
    surahName: 'البقرة',
    ayahNumber: 1,
    updatedAt: Date.now(),
  };

  it('shows the streak and the juz grid; tapping juz 2 jumps to page 22', () => {
    const today = getTodayDateString();
    const khatma: KhatmaState = {
      dailyGoalPages: 4,
      completedPages: [1, 2, 3, 4, 5],
      todayDate: today,
      pagesReadToday: 1,
      reminderEnabled: false,
      reminderTime: '08:00',
      pageLog: [0, 1, 2].map((ago) => ({ page: ago + 1, date: dateKey(ago) })),
    };
    const onJumpToPage = vi.fn();
    render(
      <KhatmaView
        khatma={khatma}
        onUpdateKhatma={() => {}}
        lastRead={LAST_READ}
        onJumpToPage={onJumpToPage}
        isDark={false}
      />
    );

    expect(screen.getByText(/سلسلة القراءة: ٣ يوماً متتالية/)).toBeTruthy();
    expect(screen.getByText(/أطول سلسلة: ٣ يوماً/)).toBeTruthy();
    expect(screen.getByText('سلسلة القراءة وخريطة الأجزاء')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /الجزء ٢ — لم يبدأ/ }));
    expect(onJumpToPage).toHaveBeenCalledWith(22);
    fireEvent.click(screen.getByRole('button', { name: /الجزء ١ — ٥ من ٢١ صفحة/ }));
    expect(onJumpToPage).toHaveBeenCalledWith(1);
  });

  it('no streak yet -> honest empty state, not a fake 0-day chain', () => {
    const khatma: KhatmaState = {
      dailyGoalPages: 4,
      completedPages: [],
      todayDate: getTodayDateString(),
      pagesReadToday: 0,
      reminderEnabled: false,
      reminderTime: '08:00',
    };
    render(
      <KhatmaView
        khatma={khatma}
        onUpdateKhatma={() => {}}
        lastRead={null}
        onJumpToPage={() => {}}
        isDark={false}
      />
    );
    expect(screen.getByText(/لا سلسلة بعد/)).toBeTruthy();
  });
});
