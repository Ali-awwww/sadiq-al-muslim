import { describe, expect, it } from 'vitest';
import {
  ayahsLabel,
  cleanSurahName,
  countLabel,
  normalizeArabicSearch,
  userErrorMessage,
} from '../src/lib/arabic';
import { getTajweedDecoration, TAJWEED_LEGEND } from '../src/lib/tajweed';

describe('round3 2-2 - countLabel follows the last two digits above 100', () => {
  const pages = (n: number) =>
    countLabel(n, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة');

  it('keeps 1/2/3-10/11-99 forms', () => {
    expect(ayahsLabel(1)).toBe('آية واحدة');
    expect(ayahsLabel(2)).toBe('آيتان');
    expect(ayahsLabel(3)).toBe('٣ آيات');
    expect(ayahsLabel(10)).toBe('١٠ آيات');
    expect(ayahsLabel(11)).toBe('١١ آية');
    expect(ayahsLabel(99)).toBe('٩٩ آية');
  });

  it('uses plural when the last two digits are 3..10 above 100', () => {
    expect(ayahsLabel(103)).toBe('١٠٣ آيات');
    expect(ayahsLabel(109)).toBe('١٠٩ آيات');
    expect(ayahsLabel(110)).toBe('١١٠ آيات');
    expect(pages(604)).toBe('٦٠٤ صفحات');
    expect(pages(203)).toBe('٢٠٣ صفحات');
  });

  it('uses singular accusative for 100/101/102/111 and 200', () => {
    expect(ayahsLabel(100)).toBe('١٠٠ آية');
    expect(ayahsLabel(101)).toBe('١٠١ آية');
    expect(ayahsLabel(102)).toBe('١٠٢ آية');
    expect(ayahsLabel(111)).toBe('١١١ آية');
    expect(pages(200)).toBe('٢٠٠ صفحة');
    expect(ayahsLabel(0)).toBe('٠ آية');
  });
});

describe('round3 - userErrorMessage direct tests', () => {
  it('keeps an Arabic error message with useful detail', () => {
    expect(
      userErrorMessage(new Error('تعذر تحميل الصفحة ٥'), 'بديل')
    ).toBe('تعذر تحميل الصفحة ٥');
  });

  it('falls back for raw English network errors and non-Errors', () => {
    expect(userErrorMessage(new Error('Failed to fetch'), 'بديل عربي')).toBe(
      'بديل عربي'
    );
    expect(userErrorMessage('Failed to fetch', 'بديل عربي')).toBe('بديل عربي');
    expect(userErrorMessage(null, 'بديل عربي')).toBe('بديل عربي');
    expect(userErrorMessage(undefined, 'بديل عربي')).toBe('بديل عربي');
  });
});

describe('round3 4-12 - cleanSurahName strips diacritised «سُورَةُ»', () => {
  it('strips plain and diacritised prefixes', () => {
    expect(cleanSurahName('سورة البقرة')).toBe('البقرة');
    expect(cleanSurahName('سُورَةُ ٱلْفَاتِحَةِ')).toBe('ٱلْفَاتِحَةِ');
    expect(cleanSurahName('سُورَة البقرة')).toBe('البقرة');
    expect(cleanSurahName('سورةُ آل عمران')).toBe('آل عمران');
    expect(cleanSurahName('  سُورَةُ يس')).toBe('يس');
  });

  it('leaves names without the prefix untouched', () => {
    expect(cleanSurahName('البقرة')).toBe('البقرة');
    expect(cleanSurahName('ٱلْفَاتِحَةِ')).toBe('ٱلْفَاتِحَةِ');
    expect(cleanSurahName('')).toBe('');
  });
});

describe('round3 4-13 - normalizeArabicSearch', () => {
  it('matches unvowelled user input against vowelled source names', () => {
    expect(normalizeArabicSearch('البقرة')).toBe(
      normalizeArabicSearch('ٱلْبَقَرَةِ')
    );
    expect(normalizeArabicSearch('الفاتحة')).toBe(
      normalizeArabicSearch('ٱلْفَاتِحَةِ')
    );
    expect(normalizeArabicSearch('الإخلاص')).toBe(
      normalizeArabicSearch('الاخلاص')
    );
    expect(normalizeArabicSearch('آل عمران')).toBe(
      normalizeArabicSearch('ال عمران')
    );
  });

  it('strips tatweel/diacritics and unifies hamzas, ya and ta marbuta', () => {
    expect(normalizeArabicSearch('الرحمـــن')).toBe('الرحمن');
    expect(normalizeArabicSearch('مؤمن')).toBe('مومن');
    expect(normalizeArabicSearch('سائل')).toBe('سايل');
    expect(normalizeArabicSearch('موسى')).toBe('موسي');
    expect(normalizeArabicSearch('قرآن')).toBe(normalizeArabicSearch('قرءان'));
    expect(normalizeArabicSearch('  البقرة   ')).toBe('البقره');
    expect(normalizeArabicSearch('')).toBe('');
  });
});

describe('round3 4-19 - tajweed rules have distinct non-colour decoration', () => {
  it('every rule has a unique underline style and an Arabic label', () => {
    const styles = TAJWEED_LEGEND.map((i) => i.decoration.textDecorationStyle);
    expect(new Set(styles).size).toBe(TAJWEED_LEGEND.length);
    for (const item of TAJWEED_LEGEND) {
      expect(item.decoration.textDecorationLine).toBe('underline');
      expect(item.decorationLabel).toMatch(/خط سفلي/);
      expect(getTajweedDecoration(item.rule)).toBe(item.decoration);
    }
    expect(getTajweedDecoration('none')).toBeUndefined();
  });
});
