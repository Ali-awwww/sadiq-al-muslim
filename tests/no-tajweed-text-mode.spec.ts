import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

/**
 * إلغاء تلوين التجويد من الوضع النصي (أمر علي 2026-12-11 17:38:
 * «الغي التجويد من الوضع النصي»): الآيات في الوضع النصي نص عثماني
 * عادي بلون واحد، وورقة الآية كذلك. التلوين باقٍ في موضعه المخصص
 * وحده — الوضع الفرعي «تلوين أحكام التجويد» في تبويب التفسير —
 * لأن أمر علي عن الوضع النصي تحديداً، وإعداد الإعدادات صار موسوماً
 * بنطاقه الصادق (تبويب التفسير) فلا يخدع المستخدم.
 */
describe('no tajweed colouring in text mode', () => {
  it('TextReader renders plain ayah text with no tajweed machinery', () => {
    const reader = read('src/components/TextReader.tsx');
    expect(reader).not.toContain('TajweedText');
    expect(reader).not.toContain('tajweedEnabled');
    expect(reader).not.toContain('tokenizeTajweed');
    // النص المتدفق وورقة الآية يعرضان النص نفسه مباشرة، بلا لفّ ملوّن.
    expect(reader).toContain('{displayText}');
    expect(reader).toContain('{getDisplayText(selectedAyah)}');
  });

  it('ayah text source is untouched: display text is the Uthmani text itself', () => {
    const reader = read('src/components/TextReader.tsx');
    expect(reader).toContain('cleanAyahText(ayah.text)');
    expect(reader).toContain('const displayText = getDisplayText(ayah);');
  });

  it('MushafReader and App no longer plumb tajweed into text mode', () => {
    const mushaf = read('src/components/MushafReader.tsx');
    expect(mushaf).not.toContain('tajweedEnabled');
    const app = read('src/App.tsx');
    // تمرير واحد فقط باقٍ: بذرة حالة تبويب التفسير.
    expect(app.match(/tajweedEnabled=\{settings\.tajweedEnabled\}/g)).toHaveLength(1);
  });

  it('settings toggle is honestly scoped to the Understanding tab', () => {
    const settings = read('src/components/SettingsView.tsx');
    expect(settings).toContain('ألوان التجويد في تبويب التفسير (إرشادية)');
    expect(settings).not.toContain('<span>ألوان التجويد (إرشادية)</span>');
  });

  it('dedicated tajweed view in the Understanding tab remains', () => {
    const view = read('src/components/UnderstandingView.tsx');
    expect(view).toContain('TajweedText');
    expect(view).toContain('TajweedLegend');
    expect(view).toContain('تلوين أحكام التجويد');
  });
});
