import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isRepeatDataReady } from '../src/lib/audioPlayback';
import { computeTextFontSizePx } from '../src/components/TextReader';

/**
 * Static wiring guards for the v1.4.14 UI fixes. This repo has no DOM
 * test harness (no jsdom / testing-library — all specs are pure-logic),
 * so a button that "opens a modal" cannot be click-tested here. These
 * guards assert the exact wiring that was missing before (the 153 bug
 * class: a fully-built modal with zero callers), and fail the moment a
 * tile, handler or gate is removed. True render tests need jsdom +
 * @testing-library/react (not installed in this version); on-device
 * verification stays with Ali / the QA tester.
 */
function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('153 - search / bookmarks / page-complete are reachable from the reader', () => {
  const reader = read('src/components/MushafReader.tsx');

  it('the page menu has a search tile that opens the search modal', () => {
    expect(reader).toContain("onClick={() => setActiveModal('search')}");
    expect(reader).toContain('aria-label="البحث في القرآن الكريم"');
  });

  it('the page menu has a bookmarks tile that opens the bookmarks modal', () => {
    expect(reader).toContain("onClick={() => setActiveModal('bookmarks')}");
    expect(reader).toContain('aria-label="العلامات المرجعية"');
  });

  it('the page menu has bookmark-the-page + mark-complete buttons that show current-page state', () => {
    expect(reader).toContain('handleToggleCurrentPageBookmark');
    expect(reader).toContain('onClick={() => onTogglePageCompleted(currentPage)}');
    // State is rendered (not just computed): pressed + label change.
    expect(reader).toContain('aria-pressed={isPageBookmarked}');
    expect(reader).toContain('aria-pressed={isPageCompleted}');
    expect(reader).toContain("isPageBookmarked ? 'محفوظة' : 'حفظ الصفحة'");
    expect(reader).toContain("isPageCompleted ? 'أُتممت' : 'إتمام الصفحة'");
  });

  it('search results are paged with a show-more button (171), not hard-capped at 60', () => {
    expect(reader).toContain('slice(0, searchVisibleCount)');
    expect(reader).not.toContain('slice(0, 60)');
    expect(reader).toContain('عرض المزيد');
    expect(reader).toContain('setSearchVisibleCount((prev) => prev + 60)');
  });
});

describe('154 - settings fontSize drives the text-mode base size', () => {
  it('computeTextFontSizePx: settings base x zoom percent', () => {
    expect(computeTextFontSizePx(26, 100)).toBe(26);
    expect(computeTextFontSizePx(26, 130)).toBe(34);
    expect(computeTextFontSizePx(38, 60)).toBe(23);
    // Default base is 34px (Ali's larger-text order) when no setting is passed.
    expect(computeTextFontSizePx()).toBe(34);
    expect(computeTextFontSizePx(30, 100)).toBe(30);
  });

  it('the setting is wired App -> MushafReader -> TextReader', () => {
    expect(read('src/App.tsx')).toContain('fontSize={settings.fontSize}');
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).toContain('baseFontSizePx={fontSize}');
    expect(reader).toContain('fontSize: number;');
    expect(read('src/components/TextReader.tsx')).toContain('baseFontSizePx?: number');
  });
});

describe('155 - settings tajweed toggle seeds the Understanding tab', () => {
  it('the setting is wired App -> UnderstandingView as the initial switch state', () => {
    expect(read('src/App.tsx')).toContain('tajweedEnabled={settings.tajweedEnabled}');
    const view = read('src/components/UnderstandingView.tsx');
    expect(view).toContain('tajweedEnabled?: boolean');
    expect(view).toContain('useState(tajweedEnabled ?? true)');
  });
});

describe('161 - khatma reset is gated behind a confirm dialog', () => {
  const khatma = read('src/components/KhatmaView.tsx');

  it('the reset button only opens the confirm dialog', () => {
    expect(khatma).toContain('onClick={() => setConfirmResetOpen(true)}');
    expect(khatma).toContain('سيُمسح تقدم الختمة كله: الصفحات المنجزة وسجل القراءة');
    expect(khatma).toContain('pageLog: [],');
    expect(khatma).toContain('role="dialog"');
  });

  it('the wipe exists exactly once, inside the confirm button', () => {
    expect(countOccurrences(khatma, 'completedPages: [],')).toBe(1);
    expect(khatma).toContain('نعم، امسح السجل');
    expect(khatma).toContain('إلغاء');
  });
});

describe('163 - repeat start is disabled until timing/weight data is ready', () => {
  it('isRepeatDataReady matches the setRepeat guard (ayahCount < 1)', () => {
    expect(isRepeatDataReady(0)).toBe(false);
    expect(isRepeatDataReady(NaN)).toBe(false);
    expect(isRepeatDataReady(1)).toBe(true);
    expect(isRepeatDataReady(7)).toBe(true);
    expect(isRepeatDataReady(286)).toBe(true);
  });

  it('MiniPlayer disables the start button with a "preparing" label', () => {
    const player = read('src/components/MiniPlayer.tsx');
    expect(player).toContain('disabled={!isRepeatDataReady(currentSurahAyahCount)}');
    expect(player).toContain('جارٍ تجهيز التكرار…');
  });
});

describe('157/158 - wiring sanity', () => {
  it('timings fetch goes through the 30s timeout wrapper', () => {
    const sync = read('src/lib/audioSync.ts');
    // الجولة ٤ (4-11): المهلة موحّدة في fetchTimeout.ts — الحارس
    // يثبت الاستيراد والاستدعاء وقيمة ٣٠ ثانية الممرَّرة فعلاً،
    // وأن الوحدة نفسها تلغي بـAbortController.
    expect(sync).toContain("import { discardResponseBody, fetchWithTimeout } from './fetchTimeout';");
    expect(sync).toContain('const TIMINGS_FETCH_TIMEOUT_MS = 30000;');
    expect(sync).toContain('await fetchWithTimeout(');
    expect(sync).toContain('TIMINGS_FETCH_TIMEOUT_MS\n    );');
    const timeoutModule = read('src/lib/fetchTimeout.ts');
    expect(timeoutModule).toContain('new AbortController()');
    expect(timeoutModule).toContain('export const FETCH_TIMEOUT_MS = 30000;');
  });

  it('AudioContext wires MediaSession metadata, handlers and position', () => {
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain("from '../lib/mediaSession'");
    expect(ctx).toContain('setMediaSessionMetadata');
    expect(ctx).toContain('setMediaSessionHandlers');
    expect(ctx).toContain('updateMediaSessionPosition');
    expect(ctx).toContain('clearMediaSession');
  });

  it('no new native plugin was added for MediaSession (web API only)', () => {
    expect(read('package.json')).not.toContain('@capacitor-community');
    expect(read('package.json')).not.toContain('capacitor-media');
  });
});
