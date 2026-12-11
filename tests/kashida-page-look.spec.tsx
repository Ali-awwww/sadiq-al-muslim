// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  breakLines,
  distributeSteppedAxes,
  groupTextPages,
  layoutKashidaLines,
  probeKashidaEngine,
  solveLineAxis,
  TEXT_PAGE_LINES,
  type LayoutToken,
  type MeasureFn,
} from '../src/lib/kashidaLayout';
import { resolveQuranFont } from '../src/lib/quranFonts';
import { buildBackupJson, parseBackupJson } from '../src/lib/backup';
import { SettingsView } from '../src/components/SettingsView';
import type { AppSettings } from '../src/types/quran';

/**
 * بلوغ مستوى مرجع علي في الوضع النصي (أمره 2026-12-11
 * 20:01: «نفّذ الكل: كشيدة وحجم أكبر وترويسة أغنى»):
 * كشيدة حقيقية بمحوري LTAT/RTAT في DigitalKhatt مقاسة
 * حياً، حجم افتراضي أكبر ووزن أثقل، هوامش أضيق، ترويسة
 * وعلامات أغنى، ووضع صفحة نصية ١٥ سطراً اختياري — بلا
 * تمديد محاذاة وبلا مساس بنص الآيات وبلا تلوين تجويد.
 */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

function word(text: string, width: number, ayah = 1): LayoutToken {
  return { kind: 'word', text, ayahGlobal: ayah, ayahInSurah: ayah, width };
}
function marker(width: number, ayah = 1): LayoutToken {
  return {
    kind: 'marker',
    text: String(ayah),
    ayahGlobal: ayah,
    ayahInSurah: ayah,
    width,
  };
}

/** مقياس مستمر وهمي: كل وحدة محور تضيف ٣٠٪ من العرض. */
const continuousMeasure: MeasureFn = (text, axis) =>
  text.length * 10 * (1 + axis * 0.3);
/** مقياس متدرج وهمي: لا استجابة إلا لقيم صحيحة. */
const steppedMeasure: MeasureFn = (text, axis) =>
  text.length * 10 * (1 + Math.floor(axis) * 0.3);

describe('kashida engine probe', () => {
  it('classifies continuous, stepped and unsupported engines by measurement', () => {
    expect(probeKashidaEngine(continuousMeasure)).toBe('continuous');
    expect(probeKashidaEngine(steppedMeasure)).toBe('stepped');
    expect(probeKashidaEngine((text) => text.length * 10)).toBe('none');
    expect(probeKashidaEngine(() => Number.NaN)).toBe('none');
  });
});

describe('kashida line breaking', () => {
  it('breaks greedily within the column width', () => {
    const tokens = [word('أ', 40), word('ب', 40), word('ج', 40), word('د', 40)];
    const lines = breakLines(tokens, 100, 10);
    expect(lines.map((l) => l.tokens.length)).toEqual([2, 2]);
    for (const line of lines) {
      expect(line.naturalWidth).toBeLessThanOrEqual(100);
    }
  });

  it('an ayah marker never opens a line alone', () => {
    // العلامة وحدها فائضة: تنتقل مع آخر كلمة لآيتها.
    const tokens = [word('أ', 45), word('ب', 45), marker(20), word('ج', 45, 2)];
    const lines = breakLines(tokens, 100, 5);
    for (const line of lines) {
      expect(line.tokens[0].kind).toBe('word');
    }
    // ب+العلامة+ج = ١٢٠ > ١٠٠ فلا يجتمع الثلاثة في سطر؛
    // العلامة تنتقل مع آخر كلمة لآيتها (ب) وج في سطرها.
    expect(lines.map((l) => l.tokens.map((t) => t.kind))).toEqual([
      ['word'],
      ['word', 'marker'],
      ['word'],
    ]);
    for (const line of lines) {
      expect(line.naturalWidth).toBeLessThanOrEqual(100);
    }
    // كلمة وحيدة عريضة ثم علامة فائضة: لا تفتح العلامة سطراً.
    const single = breakLines([word('أ', 90), marker(20)], 100, 5);
    expect(single).toHaveLength(1);
    expect(single[0].tokens.map((t) => t.kind)).toEqual(['word', 'marker']);
  });
});

describe('kashida solving', () => {
  it('continuous solver stretches the line to the column width', () => {
    const tokens = [word('كلمة', 40), word('أخرى', 40), marker(20)];
    const [line] = breakLines(tokens, 130, 10);
    const solved = solveLineAxis(line, 130, 10, continuousMeasure, false);
    expect(solved.justified).toBe(true);
    expect(solved.axis).toBeGreaterThan(0);
    const stretched =
      continuousMeasure('كلمة أخرى', solved.axis) + 20 + 10;
    expect(stretched).toBeLessThanOrEqual(130);
    expect(stretched).toBeGreaterThan(124);
  });

  it('last line and over-empty lines are never stretched', () => {
    const tokens = [word('كلمة', 40), word('أخرى', 40)];
    const [line] = breakLines(tokens, 130, 10);
    expect(solveLineAxis(line, 130, 10, continuousMeasure, true).axis).toBe(0);
    const sparse = breakLines([word('كلمة', 30)], 130, 10)[0];
    expect(solveLineAxis(sparse, 130, 10, continuousMeasure, false).axis).toBe(0);
  });

  it('stepped solver distributes integer axis steps across words', () => {
    const tokens = [word('كلمة', 40), word('أخرى', 40), word('ثالثة', 40)];
    const [line] = breakLines(tokens, 170, 10);
    const solved = distributeSteppedAxes(line, 170, 10, steppedMeasure, false);
    expect(solved.justified).toBe(true);
    expect(solved.tokenAxes).toBeTruthy();
    for (const axis of solved.tokenAxes!) {
      expect(Number.isInteger(axis)).toBe(true);
    }
    const total =
      solved.tokens.reduce(
        (sum, t, i) => sum + steppedMeasure(t.text, solved.tokenAxes![i]),
        0
      ) +
      10 * (solved.tokens.length - 1);
    expect(total).toBeLessThanOrEqual(170);
    expect(total).toBeGreaterThan(line.naturalWidth);
  });

  it('full layout justifies every line but the last', () => {
    const tokens = Array.from({ length: 12 }, (_, i) =>
      word(`كلمة${i}`, 40, Math.floor(i / 4) + 1)
    );
    const lines = layoutKashidaLines(tokens, 130, 10, continuousMeasure, 'continuous');
    expect(lines.length).toBeGreaterThan(2);
    expect(lines[lines.length - 1].justified).toBe(false);
    expect(lines[0].justified).toBe(true);
  });

  it('unsupported engine leaves lines natural', () => {
    const tokens = [word('كلمة', 40), word('أخرى', 40)];
    const lines = layoutKashidaLines(tokens, 130, 10, continuousMeasure, 'none');
    expect(lines.every((l) => !l.justified && l.axis === 0)).toBe(true);
  });
});

describe('text page mode grouping', () => {
  it('groups lines into pages of 15 like the printed mushaf', () => {
    const tokens = Array.from({ length: 80 }, (_, i) => word(`ك${i}`, 40));
    const lines = breakLines(tokens, 100, 10);
    const pages = groupTextPages(lines);
    expect(TEXT_PAGE_LINES).toBe(15);
    for (const page of pages.slice(0, -1)) {
      expect(page.length).toBe(15);
    }
    expect(pages.flat().length).toBe(lines.length);
  });
});

describe('kashida order guards', () => {
  it('DigitalKhatt fonts carry kashida axes, bigger scale, heavier stroke', () => {
    for (const id of ['digitalkhatt-new', 'digitalkhatt-old']) {
      const font = resolveQuranFont(id);
      expect(font.kashidaAxes).toBe(true);
      expect(font.sizeScale).toBeGreaterThan(1.15);
      expect(font.strokePx).toBeGreaterThan(0);
    }
    expect(resolveQuranFont('kfgqpc').kashidaAxes).toBeFalsy();
  });

  it('text mode never uses text-justify and never inserts tatweel', () => {
    const reader = read('src/components/TextReader.tsx');
    expect(reader).not.toMatch(/text-justify/);
    expect(reader).not.toContain('\\u0640');
    expect(reader).not.toContain('ـ');
    const engine = read('src/lib/kashidaLayout.ts');
    expect(engine).not.toContain('ـ');
    // الكشيدة بمحاور الخط نفسه.
    expect(reader).toContain('fontVariationSettings');
    expect(reader).toContain('LTAT');
  });

  it('narrower margins and richer ornament classes exist', () => {
    const reader = read('src/components/TextReader.tsx');
    expect(reader).toContain('max-w-2xl px-3');
    const css = read('src/index.css');
    expect(css).toContain('.kashida-line');
    expect(css).toContain('.text-page-frame');
    expect(css).toContain('--quran-text-stroke');
  });

  it('settings offer the text page mode toggle and write it', () => {
    const base: AppSettings = {
      theme: 'light',
      fontSize: 34,
      defaultReciterId: 112,
      tajweedEnabled: false,
    };
    const holder: { next: AppSettings | null } = { next: null };
    render(
      <SettingsView
        settings={base}
        onUpdateSettings={(updater) => {
          holder.next = updater(base);
        }}
        reciters={[]}
      />
    );
    const toggle = screen.getByRole('button', {
      name: /وضع الصفحة النصية/,
    });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(holder.next?.textPageMode).toBe(true);
  });

  it('backup round-trips textPageMode and rejects a non-boolean', () => {
    const settings: AppSettings = {
      theme: 'sepia',
      fontSize: 34,
      defaultReciterId: 112,
      tajweedEnabled: false,
      textPageMode: true,
    };
    const store = {
      getItem: (key: string) =>
        key === 'sadiq_settings_v1' ? JSON.stringify(settings) : null,
    };
    const restored = parseBackupJson(buildBackupJson(store));
    const restoredSettings = restored['sadiq_settings_v1'] as AppSettings;
    expect(restoredSettings.textPageMode).toBe(true);
    const bad = JSON.stringify({
      formatVersion: 1,
      app: 'sadiq-al-muslim',
      exportedAt: new Date().toISOString(),
      data: {
        sadiq_settings_v1: { ...settings, textPageMode: 'نعم' },
      },
    });
    expect(() => parseBackupJson(bad)).toThrow(/صفحة نصية/);
  });
});
