import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * خط الآيات محلي: خط مجمع الملك فهد العثماني (KFGQPC HAFS
 * Uthmanic Script) مضمّن في public/fonts/ بلا اعتماد على CDN.
 * كان Amiri Quran يُحمَّل من Google Fonts فيرجع لخط النظام عند
 * الحجب أو التأخر (علي، 2026-12-11). هذه الحراسات تمنع عودة
 * الاعتماد الخارجي لخط الآيات، وتثبت وجود ملف الخط وترخيصه.
 */
function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

describe('quran font is bundled locally (KFGQPC)', () => {
  it('font file and its EULA ship in public/fonts', () => {
    const fontPath = join(
      process.cwd(),
      'public/fonts/KFGQPC-HAFS-Uthmanic-Script.ttf'
    );
    expect(existsSync(fontPath)).toBe(true);
    // ملف الخط الأصلي كاملاً دون تعديل (شرط ترخيص المجمع).
    expect(statSync(fontPath).size).toBe(242368);
    const eula = read('public/fonts/KFGQPC-EULA.txt');
    expect(eula).toContain('King Fahd Glorious Quran Printing Complex');
    expect(eula).toContain('Free of Cost');
  });

  it('@font-face loads it locally with swap, .font-quran defaults to it', () => {
    const css = read('src/index.css');
    expect(css).toContain("@font-face");
    expect(css).toContain("font-family: 'KFGQPC HAFS Uthmanic Script'");
    expect(css).toContain(
      "src: url('/fonts/KFGQPC-HAFS-Uthmanic-Script.ttf') format('truetype')"
    );
    expect(css).toContain('font-display: swap');
    // .font-quran يقرأ متغير الخط المختار في الإعدادات
    // (خيارات الخطوط 2026-12-11) واحتياطيه قبل أول نشر هو
    // الافتراضي الحالي DigitalKhatt New Madina (المقارنة
    // المرجعية 2026-12-11) — خط مضمّن محلياً لا CDN.
    expect(css).toMatch(
      /\.font-quran\s*\{\s*font-family:\s*var\(\s*--quran-font-family,\s*'DigitalKhatt New Madina'/
    );
  });

  it('index.html no longer loads a Quran font from Google Fonts', () => {
    const html = read('index.html');
    expect(html).not.toContain('Amiri');
    // خطا الواجهة يبقيان كما هما (خارج نطاق هذا التغيير).
    expect(html).toContain('family=Cairo');
    expect(html).toContain('family=Tajawal');
  });

  it('share image draws ayah text with the chosen bundled font, loaded first', () => {
    const share = read('src/lib/shareImage.ts');
    // صورة المشاركة ترسم بخط الآيات المختار نفسه (متغير
    // الجذر) واحتياطيه خط المجمع، وتحمّله قبل القياس.
    expect(share).toContain("'--quran-font-family'");
    expect(share).toContain('"KFGQPC HAFS Uthmanic Script"');
    expect(share).toContain('quranFontFamily.split');
  });
});
