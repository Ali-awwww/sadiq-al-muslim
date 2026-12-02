import { describe, expect, it } from 'vitest';
import { parsePageNumber, toLatinDigits } from '../src/lib/arabic';

describe('172 - Arabic/Mashriq digits to Latin (page-jump input)', () => {
  it('converts Arabic-Indic digits ٠-٩', () => {
    expect(toLatinDigits('١٢٣')).toBe('123');
    expect(toLatinDigits('٦٠٤')).toBe('604');
    expect(toLatinDigits('١')).toBe('1');
  });

  it('converts Extended Arabic-Indic (Persian/Urdu) digits ۰-۹', () => {
    expect(toLatinDigits('۱۲۳')).toBe('123');
    expect(toLatinDigits('۶۰۴')).toBe('604');
  });

  it('converts mixed Arabic + Latin digits and leaves other text alone', () => {
    expect(toLatinDigits('١2٣')).toBe('123');
    expect(toLatinDigits('صفحة ١٢')).toBe('صفحة 12');
    expect(toLatinDigits('123')).toBe('123');
    expect(toLatinDigits('')).toBe('');
  });

  it('parses page numbers typed in Arabic digits', () => {
    expect(parsePageNumber('١٢')).toBe(12);
    expect(parsePageNumber('٦٠٤')).toBe(604);
    expect(parsePageNumber('12')).toBe(12);
    expect(parsePageNumber('  ٤٢  ')).toBe(42);
  });

  it('returns null for non-numeric input (was silent NaN before)', () => {
    expect(parsePageNumber('abc')).toBeNull();
    expect(parsePageNumber('')).toBeNull();
    expect(parsePageNumber('١٢a')).toBeNull();
  });
});
