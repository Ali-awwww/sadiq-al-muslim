// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SettingsView } from '../src/components/SettingsView';
import { buildBackupJson, parseBackupJson } from '../src/lib/backup';
import {
  DEFAULT_QURAN_FONT_ID,
  QURAN_FONTS,
  resolveQuranFont,
} from '../src/lib/quranFonts';
import type { AppSettings } from '../src/types/quran';

/**
 * خيارات خطوط آيات المصحف (أمر علي 2026-12-11: «قم باضافة
 * خطوط اخرى الشكل لا يعجبني»): ثلاثة عشر خطاً مضمّناً محلياً
 * بتراخيص حرة موثقة، اختيار يُفعَّل فوراً ويُحفظ ويشمله
 * النسخ الاحتياطي، وكل خط بعينة حية بخطه في الإعدادات.
 * الافتراضي لمن لم يختر صار DigitalKhatt New Madina بتوصية
 * المقارنة المرجعية 2026-12-11 — ومن اختار صراحة لا يُمس.
 */
// بلا cleanup يتراكم DOM بين التصييرات فتتعدد الأزرار المطابقة
// (فشل CI 48810245075) — نمط tafsir-display/tafsir-library نفسه.
afterEach(() => {
  cleanup();
});

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

describe('quran font choices - definitions', () => {
  it('offers thirteen fonts, defaulting to DigitalKhatt New Madina', () => {
    expect(QURAN_FONTS.map((f) => f.id)).toEqual([
      'kfgqpc',
      'digitalkhatt-new',
      'digitalkhatt-old',
      'scheherazade',
      'amiri-quran',
      'kitab',
      'harmattan',
      'noto-naskh',
      'amiri',
      'mada',
      'noto-sans',
      'plex-sans',
      'lateef',
    ]);
    expect(DEFAULT_QURAN_FONT_ID).toBe('digitalkhatt-new');
    expect(resolveQuranFont(undefined).id).toBe('digitalkhatt-new');
    expect(resolveQuranFont(null).id).toBe('digitalkhatt-new');
    // معرّف مجهول (نسخة أحدث) يحلّ للافتراضي لا يكسر العرض.
    expect(resolveQuranFont('future-font').id).toBe('digitalkhatt-new');
    // خط المجمع باقٍ في القائمة لمن يريده.
    expect(resolveQuranFont('kfgqpc').name).toContain('مجمع الملك فهد');
    expect(resolveQuranFont('scheherazade').name).toContain('شهرزاد');
  });

  it('every font carries a size scale and a safe line height', () => {
    for (const font of QURAN_FONTS) {
      expect(font.sizeScale).toBeGreaterThan(0.5);
      expect(font.sizeScale).toBeLessThan(2);
      // ارتفاع سطر لا يقصّ التشكيل العثماني.
      expect(font.lineHeight).toBeGreaterThanOrEqual(2.1);
      expect(font.family).toContain('serif');
    }
    // Lateef أصغر بكثير عند البكسل نفسه فيحتاج معاملاً أكبر.
    expect(resolveQuranFont('lateef').sizeScale).toBeGreaterThan(1.2);
  });
});

describe('quran font choices - bundled locally with licenses', () => {
  const files: Array<[string, string, string]> = [
    // [ملف الخط, ملف الترخيص, نص يثبت الترخيص]
    [
      'public/fonts/KFGQPC-HAFS-Uthmanic-Script.ttf',
      'public/fonts/KFGQPC-EULA.txt',
      'King Fahd Glorious Quran Printing Complex',
    ],
    [
      'public/fonts/AmiriQuran-Regular.woff2',
      'public/fonts/AmiriQuran-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/ScheherazadeNew-Regular.woff2',
      'public/fonts/ScheherazadeNew-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/Lateef-Regular.woff2',
      'public/fonts/Lateef-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/DigitalKhattNewMadina-Regular.woff2',
      'public/fonts/DigitalKhattNewMadina-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/DigitalKhattOldMadina-Regular.woff2',
      'public/fonts/DigitalKhattOldMadina-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/Kitab-Regular.woff2',
      'public/fonts/Kitab-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/Harmattan-Regular.ttf',
      'public/fonts/Harmattan-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/NotoNaskhArabic-Regular.woff2',
      'public/fonts/NotoNaskhArabic-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/Amiri-Regular.woff2',
      'public/fonts/Amiri-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/Mada-Regular.woff2',
      'public/fonts/Mada-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/NotoSansArabic-Regular.woff2',
      'public/fonts/NotoSansArabic-OFL.txt',
      'SIL Open Font License',
    ],
    [
      'public/fonts/IBMPlexSansArabic-Regular.ttf',
      'public/fonts/IBMPlexSansArabic-OFL.txt',
      'SIL Open Font License',
    ],
  ];

  it('font files and license texts ship in public/fonts', () => {
    for (const [font, license, marker] of files) {
      expect(existsSync(join(process.cwd(), font))).toBe(true);
      expect(read(license)).toContain(marker);
    }
  });

  it('@font-face loads each locally; .font-quran reads the chosen-font variable', () => {
    const css = read('src/index.css');
    for (const family of [
      'KFGQPC HAFS Uthmanic Script',
      'DigitalKhatt New Madina',
      'DigitalKhatt Old Madina',
      'Amiri Quran',
      'Scheherazade New',
      'Kitab',
      'Harmattan',
      'Noto Naskh Arabic',
      'Amiri',
      'Mada',
      'Noto Sans Arabic',
      'IBM Plex Sans Arabic',
      'Lateef',
    ]) {
      expect(css).toContain(`font-family: '${family}'`);
    }
    expect(css).toContain("url('/fonts/AmiriQuran-Regular.woff2')");
    expect(css).toContain("url('/fonts/ScheherazadeNew-Regular.woff2')");
    expect(css).toContain("url('/fonts/Lateef-Regular.woff2')");
    expect(css).toContain(
      "url('/fonts/DigitalKhattNewMadina-Regular.woff2')"
    );
    expect(css).toContain(
      "url('/fonts/DigitalKhattOldMadina-Regular.woff2')"
    );
    expect(css).toContain("url('/fonts/Kitab-Regular.woff2')");
    expect(css).toContain("url('/fonts/Harmattan-Regular.ttf')");
    expect(css).toContain("url('/fonts/NotoNaskhArabic-Regular.woff2')");
    expect(css).toContain("url('/fonts/Mada-Regular.woff2')");
    expect(css).toContain("url('/fonts/NotoSansArabic-Regular.woff2')");
    expect(css).toContain("url('/fonts/IBMPlexSansArabic-Regular.ttf')");
    // لا اعتماد CDN لأي خط آيات.
    expect(css).not.toMatch(/@font-face[^}]*https?:/);
    // الاختيار يسري عبر متغير ينشره App، واحتياطيه الافتراضي.
    expect(css).toMatch(/\.font-quran\s*\{\s*font-family:\s*var\(/);
    expect(css).toContain('--quran-font-family');
    const app = read('src/App.tsx');
    expect(app).toContain("setProperty(\n      '--quran-font-family'");
    expect(app).toContain('resolveSettingsQuranFont(settings)');
  });
});

describe('quran font choices - SettingsView section', () => {
  const baseSettings: AppSettings = {
    theme: 'light',
    fontSize: 30,
    defaultReciterId: 112,
    tajweedEnabled: false,
  };

  it('lists all fonts with a live ayah sample in each font', () => {
    render(
      <SettingsView
        settings={{ ...baseSettings, quranFontId: 'scheherazade' }}
        onUpdateSettings={() => {}}
        reciters={[]}
      />
    );
    expect(screen.getByRole('heading', { name: 'خط المصحف' })).toBeTruthy();
    const scheherazade = screen.getByRole('button', { name: /شهرزاد الجديد/ });
    expect(scheherazade.getAttribute('aria-pressed')).toBe('true');
    for (const name of [/خط مجمع الملك فهد/, /أميري قرآن/, /لطيف/]) {
      expect(
        screen.getByRole('button', { name }).getAttribute('aria-pressed')
      ).toBe('false');
    }
    // عينة حية من آية داخل كل خيار، بخط الخيار نفسه.
    const samples = screen.getAllByText(/ذَٰلِكَ ٱلْكِتَٰبُ/);
    expect(samples.length).toBe(QURAN_FONTS.length);
    const families = samples.map(
      (el) => (el as HTMLElement).style.fontFamily
    );
    expect(families.some((f) => f.includes('KFGQPC'))).toBe(true);
    expect(families.some((f) => f.includes('Amiri Quran'))).toBe(true);
    expect(families.some((f) => f.includes('Scheherazade New'))).toBe(true);
    expect(families.some((f) => f.includes('Lateef'))).toBe(true);
    expect(families.some((f) => f.includes('DigitalKhatt New Madina'))).toBe(
      true
    );
    expect(families.some((f) => f.includes('DigitalKhatt Old Madina'))).toBe(
      true
    );
    expect(families.some((f) => f.includes('Kitab'))).toBe(true);
    expect(families.some((f) => f.includes('Harmattan'))).toBe(true);
    expect(families.some((f) => f.includes('Noto Naskh Arabic'))).toBe(true);
    expect(families.some((f) => f.includes('Mada'))).toBe(true);
    expect(families.some((f) => f.includes('Noto Sans Arabic'))).toBe(true);
    expect(families.some((f) => f.includes('IBM Plex Sans Arabic'))).toBe(
      true
    );
  });

  it('defaults to DigitalKhatt New Madina marked when nothing was chosen', () => {
    render(
      <SettingsView
        settings={baseSettings}
        onUpdateSettings={() => {}}
        reciters={[]}
      />
    );
    expect(
      screen
        .getByRole('button', { name: /ديجيتال خط — المدينة الجديد/ })
        .getAttribute('aria-pressed')
    ).toBe('true');
    expect(
      screen
        .getByRole('button', { name: /خط مجمع الملك فهد/ })
        .getAttribute('aria-pressed')
    ).toBe('false');
  });

  it('choosing a font writes quranFontId into settings', () => {
    const holder: { next: AppSettings | null } = { next: null };
    render(
      <SettingsView
        settings={baseSettings}
        onUpdateSettings={(updater) => {
          holder.next = updater(baseSettings);
        }}
        reciters={[]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /أميري قرآن/ }));
    expect(holder.next?.quranFontId).toBe('amiri-quran');
    // اختيار صريح بعلمٍ يثبّته ضد أي افتراضي لاحق.
    expect(holder.next?.quranFontChosen).toBe(true);
  });
});

describe('quran font choices - backup', () => {
  it('the chosen font round-trips through backup export/import', () => {
    for (const fontId of QURAN_FONTS.map((f) => f.id)) {
      const settings = JSON.stringify({
        theme: 'dark',
        fontSize: 30,
        defaultReciterId: 112,
        tajweedEnabled: false,
        quranFontId: fontId,
      });
      const store = {
        getItem: (key: string) =>
          key === 'sadiq_settings_v1' ? settings : null,
      };
      const restored = parseBackupJson(buildBackupJson(store));
      const restoredSettings = restored['sadiq_settings_v1'] as {
        quranFontId?: string;
      };
      expect(restoredSettings.quranFontId).toBe(fontId);
      expect(resolveQuranFont(restoredSettings.quranFontId).id).toBe(fontId);
    }
  });

  it('a non-string or empty quranFontId in a backup is rejected', () => {
    for (const bad of [42, '', '   ', null]) {
      const json = JSON.stringify({
        formatVersion: 1,
        app: 'sadiq-al-muslim',
        exportedAt: new Date().toISOString(),
        data: {
          sadiq_settings_v1: {
            theme: 'light',
            fontSize: 30,
            defaultReciterId: 112,
            tajweedEnabled: false,
            quranFontId: bad,
          },
        },
      });
      expect(() => parseBackupJson(json)).toThrow(/خط مصحف غير صالح/);
    }
  });
});
