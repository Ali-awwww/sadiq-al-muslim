// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { MushafReader } from '../src/components/MushafReader';
import { useLocalStorage } from '../src/hooks/useLocalStorage';
import {
  parseBackupJson,
  writeBackupDataToStorage,
} from '../src/lib/backup';
import { isValidPageZoom } from '../src/lib/mushafLayout';
import { MINSHAWI_RECITER } from './audio-harness';
import type { QuranMeta } from '../src/types/quran';

vi.mock('../src/context/AudioContext', () => ({
  useAudio: () => ({
    activeTrack: null,
    isPlaying: false,
    activeAyahGlobalNumber: null,
    jumpToSurahAyah: vi.fn(),
    togglePlayPause: vi.fn(),
  }),
}));

/**
 * (كونان 1.6.2) زوم مصحف مستورد من نسخة احتياطية خارج 60..130
 * (مثال 100000٪) كان يبقى كما هو فيعلّق أزرار الخطوة: زر
 * التصغير يحسب max(60, 100000-10) فيبقى خارج النطاق. القصّ
 * عند الاستيراد، والرفض عند التحميل من التخزين، ودفاع أخير
 * في القارئ نفسه حتى لا تعلّق الأزرار مهما وصلها.
 */

function backupWithZoom(zoom: unknown): string {
  return JSON.stringify({
    formatVersion: 1,
    app: 'sadiq-al-muslim',
    exportedAt: new Date().toISOString(),
    data: { sadiq_mushaf_zoom_v1: zoom },
  });
}

describe('mushaf zoom clamp on backup import', () => {
  it('clamps an imported 100000% zoom to 130 and a negative zoom to 60', () => {
    expect(parseBackupJson(backupWithZoom(100000)).sadiq_mushaf_zoom_v1).toBe(130);
    expect(parseBackupJson(backupWithZoom(-500)).sadiq_mushaf_zoom_v1).toBe(60);
    expect(parseBackupJson(backupWithZoom(59)).sadiq_mushaf_zoom_v1).toBe(60);
    expect(parseBackupJson(backupWithZoom(131)).sadiq_mushaf_zoom_v1).toBe(130);
    // داخل النطاق يبقى كما هو.
    expect(parseBackupJson(backupWithZoom(60)).sadiq_mushaf_zoom_v1).toBe(60);
    expect(parseBackupJson(backupWithZoom(100)).sadiq_mushaf_zoom_v1).toBe(100);
    expect(parseBackupJson(backupWithZoom(130)).sadiq_mushaf_zoom_v1).toBe(130);
  });

  it('writes the clamped zoom to storage (full import path)', () => {
    window.localStorage.clear();
    writeBackupDataToStorage(
      parseBackupJson(backupWithZoom(100000)),
      window.localStorage
    );
    expect(window.localStorage.getItem('sadiq_mushaf_zoom_v1')).toBe('130');

    writeBackupDataToStorage(
      parseBackupJson(backupWithZoom(-500)),
      window.localStorage
    );
    expect(window.localStorage.getItem('sadiq_mushaf_zoom_v1')).toBe('60');
    window.localStorage.clear();
  });

  it('clamps even if writeBackupDataToStorage is called with raw data', () => {
    window.localStorage.clear();
    writeBackupDataToStorage(
      { sadiq_mushaf_zoom_v1: 100000 },
      window.localStorage
    );
    expect(window.localStorage.getItem('sadiq_mushaf_zoom_v1')).toBe('130');
    writeBackupDataToStorage(
      { sadiq_mushaf_zoom_v1: -500 },
      window.localStorage
    );
    expect(window.localStorage.getItem('sadiq_mushaf_zoom_v1')).toBe('60');
    window.localStorage.clear();
  });
});

describe('mushaf zoom rejected on load from storage', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('isValidPageZoom accepts only finite 60..130', () => {
    expect(isValidPageZoom(60)).toBe(true);
    expect(isValidPageZoom(100)).toBe(true);
    expect(isValidPageZoom(130)).toBe(true);
    expect(isValidPageZoom(100000)).toBe(false);
    expect(isValidPageZoom(-500)).toBe(false);
    expect(isValidPageZoom(59)).toBe(false);
    expect(isValidPageZoom(131)).toBe(false);
    expect(isValidPageZoom(NaN)).toBe(false);
    expect(isValidPageZoom('100')).toBe(false);
    expect(isValidPageZoom(null)).toBe(false);
  });

  it('a stored 100000% or negative zoom loads as the 100 default, in-range loads as-is', () => {
    window.localStorage.setItem('sadiq_mushaf_zoom_v1', '100000');
    const huge = renderHook(() =>
      useLocalStorage<number>('sadiq_mushaf_zoom_v1', 100, isValidPageZoom)
    );
    expect(huge.result.current[0]).toBe(100);
    huge.unmount();

    window.localStorage.setItem('sadiq_mushaf_zoom_v1', '-500');
    const negative = renderHook(() =>
      useLocalStorage<number>('sadiq_mushaf_zoom_v1', 100, isValidPageZoom)
    );
    expect(negative.result.current[0]).toBe(100);
    negative.unmount();

    window.localStorage.setItem('sadiq_mushaf_zoom_v1', '120');
    const ok = renderHook(() =>
      useLocalStorage<number>('sadiq_mushaf_zoom_v1', 100, isValidPageZoom)
    );
    expect(ok.result.current[0]).toBe(120);
    ok.unmount();
  });

  it('App wires the zoom storage through isValidPageZoom', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain('isValidPageZoom');
    const zoomBlock = app.slice(app.indexOf("'sadiq_mushaf_zoom_v1'"));
    expect(zoomBlock.slice(0, 200)).toContain('isValidPageZoom');
  });
});

function metaFixture(): QuranMeta {
  const surahs = Array.from({ length: 114 }, (_, i) => ({
    number: i + 1,
    name: i === 0 ? 'الفاتحة' : `سورة ${i + 1}`,
    englishName: `Surah ${i + 1}`,
    numberOfAyahs: 7,
    revelationType: 'Meccan',
  }));
  const pages = Array.from({ length: 604 }, () => ({ surah: 1, ayah: 1 }));
  const juzs = Array.from({ length: 30 }, () => ({ surah: 1, ayah: 1 }));
  return {
    surahs: { references: surahs },
    pages: { references: pages },
    juzs: { references: juzs },
  } as unknown as QuranMeta;
}

async function openZoomModal(container: HTMLElement) {
  const main = container.querySelector('main');
  expect(main).toBeTruthy();
  const tap = {
    pointerId: 1,
    clientX: 100,
    clientY: 100,
    button: 0,
    pointerType: 'mouse',
  };
  fireEvent.pointerDown(main as HTMLElement, tap);
  fireEvent.pointerUp(main as HTMLElement, tap);
  const menuBtn = await waitFor(() =>
    screen.getByRole('button', { name: 'القائمة' })
  );
  fireEvent.click(menuBtn);
  const zoomTile = await waitFor(() =>
    screen.getByRole('button', { name: 'حجم عرض الصفحة' })
  );
  fireEvent.click(zoomTile);
  return waitFor(() =>
    screen.getByRole('button', { name: 'تصغير عرض الصفحة' })
  );
}

function renderReader(pageZoom: number, onChangePageZoom: (z: number) => void) {
  return render(
    <MushafReader
      currentPage={1}
      onChangePage={() => {}}
      meta={metaFixture()}
      metaLoading={false}
      metaError={null}
      onRetryMeta={() => {}}
      reciters={[MINSHAWI_RECITER]}
      recitersLoading={false}
      recitersError={null}
      onRetryReciters={() => {}}
      selectedReciterId={112}
      onSelectReciter={() => {}}
      pageZoom={pageZoom}
      onChangePageZoom={onChangePageZoom}
      fontSize={30}
      isDark={false}
      onToggleDark={() => {}}
      keepAwake={false}
      autoScrollEnabled={false}
      autoScrollSpeed={2}
      spreadEnabled={false}
      bookmarks={[]}
      onToggleBookmark={() => {}}
      lastRead={null}
      onUpdateLastRead={() => {}}
      completedPages={[]}
      onTogglePageCompleted={() => {}}
    />
  );
}

describe('zoom step buttons stay working with an out-of-range zoom', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('pageZoom=100000 shows 130 and step-down commits 120 (not 99990)', async () => {
    const onChange = vi.fn();
    const { container } = renderReader(100000, onChange);
    const stepDown = await openZoomModal(container);
    const slider = screen.getByRole('slider', {
      name: 'نسبة عرض الصفحة',
    }) as HTMLInputElement;
    expect(slider.value).toBe('130');
    fireEvent.click(stepDown);
    expect(onChange).toHaveBeenCalledWith(120);
  });

  it('pageZoom=-500 shows 60 and step-up commits 70', async () => {
    const onChange = vi.fn();
    const { container } = renderReader(-500, onChange);
    await openZoomModal(container);
    const slider = screen.getByRole('slider', {
      name: 'نسبة عرض الصفحة',
    }) as HTMLInputElement;
    expect(slider.value).toBe('60');
    fireEvent.click(screen.getByRole('button', { name: 'تكبير عرض الصفحة' }));
    expect(onChange).toHaveBeenCalledWith(70);
  });
});
