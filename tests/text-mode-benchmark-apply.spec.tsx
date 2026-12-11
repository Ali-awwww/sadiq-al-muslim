// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsView } from '../src/components/SettingsView';
import { TextReader } from '../src/components/TextReader';
import { buildBackupJson, parseBackupJson } from '../src/lib/backup';
import {
  QURAN_FONTS,
  resolveQuranFont,
  resolveSettingsQuranFont,
} from '../src/lib/quranFonts';
import type { AppSettings } from '../src/types/quran';

/**
 * تنفيذ توصيات المقارنة المرجعية لعرض المصحف النصي
 * (text-mode-benchmark.md، أمر علي 2026-12-11) + روح لقطته
 * المرجعية: افتراضي DigitalKhatt New Madina لمن لم يختر،
 * ارتفاع سطر 2.1، وصول سريع للخط والحجم داخل القراءة،
 * ثيم ورقي صريح، وعلامات آية ذهبية وترويسة مزخرفة وشريط
 * علوي — دون إعادة تلوين التجويد في الوضع النصي.
 */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

describe('benchmark apply - default font', () => {
  it('no choice yet resolves to DigitalKhatt New Madina', () => {
    expect(resolveSettingsQuranFont({}).id).toBe('digitalkhatt-new');
    // قيمة الافتراضي السابق المكتوبة تلقائياً بلا علم اختيار
    // لا تعني اختياراً صريحاً فيسري الافتراضي الجديد.
    expect(resolveSettingsQuranFont({ quranFontId: 'kfgqpc' }).id).toBe(
      'digitalkhatt-new'
    );
  });

  it('an explicit choice is never touched, even KFGQPC', () => {
    expect(
      resolveSettingsQuranFont({ quranFontId: 'kfgqpc', quranFontChosen: true })
        .id
    ).toBe('kfgqpc');
    expect(
      resolveSettingsQuranFont({
        quranFontId: 'lateef',
        quranFontChosen: true,
      }).id
    ).toBe('lateef');
    // اختيار قديم لخط غير الافتراضي السابق يُحترم أيضاً.
    expect(resolveSettingsQuranFont({ quranFontId: 'scheherazade' }).id).toBe(
      'scheherazade'
    );
    // خط المجمع باقٍ في القائمة.
    expect(QURAN_FONTS.some((f) => f.id === 'kfgqpc')).toBe(true);
  });

  it('App does not write a default font into settings', () => {
    const app = read('src/App.tsx');
    const defaults = app.match(
      /const DEFAULT_SETTINGS: AppSettings = \{[^}]*\}/s
    )?.[0];
    expect(defaults).toBeTruthy();
    // لا إسناد quranFontId في الافتراضيات (ذكر الاسم في
    // تعليق توثيقي داخل الكتلة لا يعني كتابته في الإعدادات).
    expect(defaults).not.toMatch(/quranFontId\s*:/);
  });
});

describe('benchmark apply - line height 2.1', () => {
  it('flowing line heights sit at 2.1-2.2, never clipping diacritics', () => {
    for (const font of QURAN_FONTS) {
      expect(font.lineHeight).toBeGreaterThanOrEqual(2.1);
      expect(font.lineHeight).toBeLessThanOrEqual(2.2);
    }
    expect(resolveQuranFont('kfgqpc').lineHeight).toBe(2.1);
    // 2.1 بعد أمر الكشيدة 2026-12-11: أسطر أشدّ تقارباً كالمرجع.
    expect(resolveQuranFont('digitalkhatt-new').lineHeight).toBe(2.1);
  });
});

describe('benchmark apply - sepia theme', () => {
  const baseSettings: AppSettings = {
    theme: 'light',
    fontSize: 30,
    defaultReciterId: 112,
    tajweedEnabled: false,
  };

  it('settings offer ورقي beside فاتح/داكن and choosing writes sepia', () => {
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
    for (const label of ['فاتح', 'ورقي', 'داكن', 'النظام']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: 'ورقي' }));
    expect(holder.next?.theme).toBe('sepia');
  });

  it('sepia surfaces in CSS carry readable contrast (>= 7:1)', () => {
    const css = read('src/index.css');
    const surface = (cls: string) => {
      const block = css.match(
        new RegExp(`html\\.sepia \\.${cls} \\{([^}]*)\\}`)
      )?.[1];
      expect(block, cls).toBeTruthy();
      const bg = block!.match(/background-color: (#[0-9a-f]{6})/i)?.[1];
      const fg = block!.match(/(?:^|\n)\s*color: (#[0-9a-f]{6})/i)?.[1];
      expect(bg && fg).toBeTruthy();
      return { bg: bg!, fg: fg! };
    };
    const luminance = (hex: string) => {
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const lin = rgb.map((c) =>
        c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
      );
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };
    for (const cls of ['reading-surface', 'ayah-sheet']) {
      const { bg, fg } = surface(cls);
      const ratio =
        (luminance(bg) + 0.05) / (luminance(fg) + 0.05);
      expect(ratio, cls).toBeGreaterThanOrEqual(7);
    }
    // الأسطح مطبقة فعلاً في الوضع النصي وورقة الآية.
    const reader = read('src/components/TextReader.tsx');
    expect(reader).toContain('reading-surface');
    expect(reader).toContain('ayah-sheet');
    // App يفعّل صنف sepia على الجذر.
    expect(read('src/App.tsx')).toContain("'sepia'");
  });

  it('sepia theme and explicit font choice round-trip through backup', () => {
    const settings = JSON.stringify({
      theme: 'sepia',
      fontSize: 30,
      defaultReciterId: 112,
      tajweedEnabled: false,
      quranFontId: 'kfgqpc',
      quranFontChosen: true,
    });
    const store = {
      getItem: (key: string) => (key === 'sadiq_settings_v1' ? settings : null),
    };
    const restored = parseBackupJson(buildBackupJson(store));
    const restoredSettings = restored['sadiq_settings_v1'] as AppSettings;
    expect(restoredSettings.theme).toBe('sepia');
    expect(restoredSettings.quranFontChosen).toBe(true);
    expect(resolveSettingsQuranFont(restoredSettings).id).toBe('kfgqpc');
  });

  it('a non-boolean quranFontChosen in a backup is rejected', () => {
    const json = JSON.stringify({
      formatVersion: 1,
      app: 'sadiq-al-muslim',
      exportedAt: new Date().toISOString(),
      data: {
        sadiq_settings_v1: {
          theme: 'sepia',
          fontSize: 30,
          defaultReciterId: 112,
          tajweedEnabled: false,
          quranFontChosen: 'yes',
        },
      },
    });
    expect(() => parseBackupJson(json)).toThrow(/علم اختيار خط غير صالح/);
  });
});

describe('benchmark apply - quick font/size access in text mode', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          code: 200,
          data: {
            number: 2,
            name: 'البقرة',
            numberOfAyahs: 2,
            revelationType: 'Medinan',
            ayahs: [
              { number: 8, text: 'الم', numberInSurah: 1, page: 2, hizbQuarter: 1 },
              {
                number: 9,
                text: 'ذَٰلِكَ ٱلْكِتَٰبُ',
                numberInSurah: 2,
                page: 2,
                hizbQuarter: 1,
              },
            ],
          },
        }),
      }))
    );
  });

  it('opens a sheet with font samples and size control, applying instantly', async () => {
    const onChangeQuranFont = vi.fn();
    const onChangeFontSize = vi.fn();
    const { container } = render(
      <TextReader
        surahNumber={2}
        surahName="البقرة"
        meta={null}
        anchorGlobalAyah={8}
        audioGlobalAyah={null}
        isAudioPlaying={false}
        hasActiveAudio={false}
        textSizePercent={100}
        baseFontSizePx={30}
        quranFontId="digitalkhatt-new"
        onChangeQuranFont={onChangeQuranFont}
        onChangeFontSize={onChangeFontSize}
        onVisiblePageChange={() => {}}
        onToggleControls={() => {}}
      />
    );
    await waitFor(() => {
      expect(screen.getByText(/ذَٰلِكَ ٱلْكِتَٰبُ/)).toBeTruthy();
    });

    // روح المرجع: ترويسة مزخرفة وعلامات آية ذهبية وشريط علوي.
    expect(container.querySelector('.surah-banner')).toBeTruthy();
    expect(container.querySelectorAll('.ayah-marker').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'الخط والحجم' }));
    const dialog = screen.getByRole('dialog', { name: 'الخط والحجم' });
    expect(dialog).toBeTruthy();
    // عينة حية لكل خط داخل الورقة.
    expect(screen.getAllByText(/ذَٰلِكَ ٱلْكِتَٰبُ/).length).toBeGreaterThan(
      QURAN_FONTS.length
    );

    fireEvent.click(screen.getByRole('button', { name: /شهرزاد الجديد/ }));
    expect(onChangeQuranFont).toHaveBeenCalledWith('scheherazade');

    fireEvent.click(screen.getByRole('button', { name: 'تكبير حجم الخط' }));
    expect(onChangeFontSize).toHaveBeenCalledWith(32);
    fireEvent.click(screen.getByRole('button', { name: 'تصغير حجم الخط' }));
    expect(onChangeFontSize).toHaveBeenCalledWith(28);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'الخط والحجم' })).toBeNull();
    });
  });

  it('no tajweed coloring returns to text mode', () => {
    const reader = read('src/components/TextReader.tsx');
    expect(reader).not.toContain('TajweedText');
    expect(reader).not.toContain('tajweed');
  });
});
