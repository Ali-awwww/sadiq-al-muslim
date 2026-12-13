import { describe, expect, it } from 'vitest';
import {
  ADHKAR_CATEGORIES,
  categoryProgress,
  emptyAdhkarProgress,
  incrementDhikr,
  isValidAdhkarProgress,
  resetCategory,
  suggestedCategoryId,
} from '../src/lib/adhkar';

describe('adhkar data', () => {
  it('has the five categories, each with sourced items and sane counts', () => {
    expect(ADHKAR_CATEGORIES.map((c) => c.id)).toEqual([
      'morning',
      'evening',
      'afterPrayer',
      'sleep',
      'waking',
    ]);
    for (const category of ADHKAR_CATEGORIES) {
      expect(category.items.length, category.id).toBeGreaterThanOrEqual(3);
      const ids = new Set<string>();
      for (const item of category.items) {
        expect(item.text.length, item.id).toBeGreaterThan(10);
        expect(item.source.length, item.id).toBeGreaterThan(3);
        expect(item.count).toBeGreaterThanOrEqual(1);
        expect(item.count).toBeLessThanOrEqual(100);
        expect(ids.has(item.id), `duplicate ${item.id}`).toBe(false);
        ids.add(item.id);
      }
    }
  });

  it('morning and evening share the same structure with their own wording', () => {
    const morning = ADHKAR_CATEGORIES.find((c) => c.id === 'morning')!;
    const evening = ADHKAR_CATEGORIES.find((c) => c.id === 'evening')!;
    expect(morning.items.length).toBeGreaterThanOrEqual(15);
    expect(evening.items.length).toBeGreaterThanOrEqual(15);
    expect(morning.items.some((i) => i.text.includes('أَصْبَحْنَا'))).toBe(true);
    expect(evening.items.some((i) => i.text.includes('أَمْسَيْنَا'))).toBe(true);
  });
});

describe('adhkar progress logic', () => {
  const today = '2026-12-14';

  it('increment counts up and stops at the target', () => {
    let progress = emptyAdhkarProgress(today);
    const item = ADHKAR_CATEGORIES[0].items.find((i) => i.count === 3)!;
    for (let n = 0; n < 5; n++) {
      progress = incrementDhikr(progress, 'morning', item.id, today);
    }
    expect(progress.counts.morning?.[item.id]).toBe(3);
  });

  it('a new day resets all counts', () => {
    let progress = emptyAdhkarProgress(today);
    const item = ADHKAR_CATEGORIES[0].items[0];
    progress = incrementDhikr(progress, 'morning', item.id, today);
    expect(progress.counts.morning?.[item.id]).toBe(1);
    progress = incrementDhikr(progress, 'morning', item.id, '2026-12-15');
    expect(progress.date).toBe('2026-12-15');
    expect(progress.counts.morning?.[item.id]).toBe(1);
    // تقدم الأمس لا يظهر اليوم
    expect(categoryProgress(progress, 'evening', '2026-12-15').doneItems).toBe(0);
  });

  it('category progress counts completed items and total repetitions', () => {
    const category = ADHKAR_CATEGORIES.find((c) => c.id === 'waking')!;
    let progress = emptyAdhkarProgress(today);
    for (const item of category.items) {
      for (let n = 0; n < item.count; n++) {
        progress = incrementDhikr(progress, 'waking', item.id, today);
      }
    }
    const result = categoryProgress(progress, 'waking', today);
    expect(result.doneItems).toBe(category.items.length);
    expect(result.totalItems).toBe(category.items.length);
    expect(result.isComplete).toBe(true);
    expect(result.doneRepetitions).toBe(result.totalRepetitions);
  });

  it('reset clears one category only', () => {
    let progress = emptyAdhkarProgress(today);
    progress = incrementDhikr(progress, 'morning', ADHKAR_CATEGORIES[0].items[0].id, today);
    progress = incrementDhikr(progress, 'evening', ADHKAR_CATEGORIES[1].items[0].id, today);
    progress = resetCategory(progress, 'morning', today);
    expect(categoryProgress(progress, 'morning', today).doneRepetitions).toBe(0);
    expect(categoryProgress(progress, 'evening', today).doneRepetitions).toBe(1);
  });

  it('validator accepts good shapes and rejects malformed ones', () => {
    expect(isValidAdhkarProgress(emptyAdhkarProgress(today))).toBe(true);
    expect(isValidAdhkarProgress(null)).toBe(false);
    expect(isValidAdhkarProgress({ date: 5, counts: {} })).toBe(false);
    expect(isValidAdhkarProgress({ date: today, counts: { morning: { x: 'a' } } })).toBe(false);
    expect(isValidAdhkarProgress({ date: today, counts: { bogus: {} } })).toBe(false);
  });

  it('suggests the category whose time it is', () => {
    expect(suggestedCategoryId(6)).toBe('morning');
    expect(suggestedCategoryId(17)).toBe('evening');
    expect(suggestedCategoryId(23)).toBe('sleep');
    expect(suggestedCategoryId(2)).toBe('sleep');
    expect(suggestedCategoryId(13)).toBeNull();
  });
});
