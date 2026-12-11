import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeTextFontSizePx } from '../src/components/TextReader';

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

/**
 * تقريب الوضع النصي من شكل صفحة المصحف (أمر علي 2026-12-11):
 * لا تمديد محاذاة يباعد الحروف والكلمات عن نص الآيات، وحجم
 * افتراضي أكبر يقارب حضور الصفحة — دون مساس بإعداد محفوظ.
 */
describe('text mode page look', () => {
  it('no justification stretch on flowing ayah text anywhere', () => {
    for (const rel of [
      'src/components/TextReader.tsx',
      'src/components/UnderstandingView.tsx',
    ]) {
      const src = read(rel);
      expect(src).not.toMatch(/className="[^"]*text-justify/);
    }
  });

  it('default settings font size is the larger page-like 34px (kashida order 2026-12-11)', () => {
    const app = read('src/App.tsx');
    expect(app).toMatch(/const DEFAULT_SETTINGS: AppSettings = \{[^}]*fontSize: 34,/s);
  });

  it('text-mode size at the new default and 100% zoom is 34px', () => {
    expect(computeTextFontSizePx(34, 100)).toBe(34);
    // تحكم المستخدم بالحجم يبقى كما هو: قيم أخرى تمر دون تغيير.
    expect(computeTextFontSizePx(18, 100)).toBe(18);
    expect(computeTextFontSizePx(38, 100)).toBe(38);
  });
});
