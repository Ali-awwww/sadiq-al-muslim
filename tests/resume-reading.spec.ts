import { describe, expect, it } from 'vitest';
import {
  getResumeForSurah,
  parseResumeBySurah,
  resolveSurahOpenPage,
  withResumeUpdated,
} from '../src/lib/resumeReading';

describe('parseResumeBySurah', () => {
  it('parses a valid map and drops invalid entries', () => {
    const parsed = parseResumeBySurah(
      JSON.stringify({
        '2': { page: 50, ayahNumber: 10, updatedAt: 123 },
        '999': { page: 1, ayahNumber: 1, updatedAt: 1 },
        '3': { page: 700, ayahNumber: 1, updatedAt: 1 },
        '4': 'not-an-object',
        '5': { page: 100, ayahNumber: 0, updatedAt: 1 },
      })
    );
    expect(parsed).toEqual({
      '2': { page: 50, ayahNumber: 10, updatedAt: 123 },
    });
  });

  it('returns an empty map for null, garbage, or non-object JSON', () => {
    expect(parseResumeBySurah(null)).toEqual({});
    expect(parseResumeBySurah('')).toEqual({});
    expect(parseResumeBySurah('{broken')).toEqual({});
    expect(parseResumeBySurah('[1,2]')).toEqual({});
  });
});

describe('withResumeUpdated', () => {
  it('adds and updates entries without mutating the original', () => {
    const before = { '2': { page: 40, ayahNumber: 5, updatedAt: 1 } };
    const after = withResumeUpdated(before, 2, 50, 10, 999);
    expect(after['2']).toEqual({ page: 50, ayahNumber: 10, updatedAt: 999 });
    expect(before['2'].page).toBe(40);
    const added = withResumeUpdated(after, 36, 500, 1, 1000);
    expect(added['36']).toEqual({ page: 500, ayahNumber: 1, updatedAt: 1000 });
    expect(added['2'].page).toBe(50);
  });

  it('ignores out-of-range surah or page', () => {
    const map = {};
    expect(withResumeUpdated(map, 0, 10, 1)).toBe(map);
    expect(withResumeUpdated(map, 115, 10, 1)).toBe(map);
    expect(withResumeUpdated(map, 2, 605, 1)).toBe(map);
    expect(withResumeUpdated(map, 2, 0, 1)).toBe(map);
  });
});

describe('getResumeForSurah / resolveSurahOpenPage', () => {
  const map = { '2': { page: 50, ayahNumber: 10, updatedAt: 1 } };

  it('returns the saved position or null', () => {
    expect(getResumeForSurah(map, 2)).toEqual({ page: 50, ayahNumber: 10, updatedAt: 1 });
    expect(getResumeForSurah(map, 3)).toBeNull();
  });

  it('reopens a surah at its saved page', () => {
    expect(resolveSurahOpenPage(map, 2, 40)).toBe(50);
    expect(resolveSurahOpenPage(map, 3, 40)).toBe(40);
    // Saved page equals the start page: no special restore needed.
    expect(resolveSurahOpenPage({ '2': { page: 40, ayahNumber: 1, updatedAt: 1 } }, 2, 40)).toBe(40);
  });
});
