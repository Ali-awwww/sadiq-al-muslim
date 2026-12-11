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
 * خطوط اخرى الشكل لا يعجبني»): أربعة خطوط مضمّنة محلياً
 * بتراخيص حرة موثقة، الافتراضي خط المجمع بلا تغيير صامت،
 * اختيار يُفعَّل فوراً ويُحفظ ويشمله النسخ الاحتياطي، وكل
 * خط بعينة حية بخطه في الإعدادات.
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
  it('offers four fonts, defaulting to KFGQPC (no silent change)', () => {
    expect(QURAN_FONTS.map((f) => f.id)).toEqual([
      'kfgqpc',
      'amiri-quran',
      'scheherazade',
      'lateef',
    ]);
    expect(DEFAULT_QURAN_FONT_ID).toBe('kfgqpc');
    expect(resolveQuranFont(undefined).id).toBe('kfgqpc');
    expect(resolveQuranFont(null).id).toBe('kfgqpc');
    // معرّف مجهول (نسخة أحدث) يحلّ للافتراضي لا يكسر العرض.
    expect(resolveQuranFont('future-font').id).toBe('kfgqpc');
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
      'Amiri Quran',
      'Scheherazade New',
      'Lateef',
    ]) {
      expect(css).toContain(`font-family: '${family}'`);
    }
    expect(css).toContain("url('/fonts/AmiriQuran-Regular.woff2')");
    expect(css).toContain("url('/fonts/ScheherazadeNew-Regular.woff2')");
    expect(css).toContain("url('/fonts/Lateef-Regular.woff2')");
    // لا اعتماد CDN لأي خط آيات.
    expect(css).not.toMatch(/@font-face[^}]*https?:/);
    // الاختيار يسري عبر متغير ينشره App، واحتياطيه خط المجمع.
    expect(css).toMatch(/\.font-quran\s*\{\s*font-family:\s*var\(/);
    expect(css).toContain('--quran-font-family');
    const app = read('src/App.tsx');
    expect(app).toContain("setProperty(\n      '--quran-font-family'");
    expect(app).toContain('resolveQuranFont(settings.quranFontId)');
  });
});

describe('quran font choices - SettingsView section', () => {
  const baseSettings: AppSettings = {
    theme: 'light',
    fontSize: 30,
    defaultReciterId: 112,
    tajweedEnabled: false,
  };

  it('lists the four fonts with a live ayah sample in each font', () => {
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
    expect(samples.length).toBe(4);
    const families = samples.map(
      (el) => (el as HTMLElement).style.fontFamily
    );
    expect(families.some((f) => f.includes('KFGQPC'))).toBe(true);
    expect(families.some((f) => f.includes('Amiri Quran'))).toBe(true);
    expect(families.some((f) => f.includes('Scheherazade New'))).toBe(true);
    expect(families.some((f) => f.includes('Lateef'))).toBe(true);
  });

  it('defaults to KFGQPC marked when nothing was chosen', () => {
    render(
      <SettingsView
        settings={baseSettings}
        onUpdateSettings={() => {}}
        reciters={[]}
      />
    );
    expect(
      screen
        .getByRole('button', { name: /خط مجمع الملك فهد/ })
        .getAttribute('aria-pressed')
    ).toBe('true');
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
  });
});

describe('quran font choices - backup', () => {
  it('the chosen font round-trips through backup export/import', () => {
    for (const fontId of ['kfgqpc', 'amiri-quran', 'scheherazade', 'lateef']) {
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
