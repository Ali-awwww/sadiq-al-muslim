// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ListenButton } from '../src/components/ListenButton';
import { TextReader } from '../src/components/TextReader';
import { MushafReader } from '../src/components/MushafReader';
import { MINSHAWI_MOSHAF, MINSHAWI_RECITER, SURAH2_AYAH_TEXTS } from './audio-harness';
import type { QuranMeta } from '../src/types/quran';

const mockJumpToSurahAyah = vi.fn();
const mockTogglePlayPause = vi.fn();

vi.mock('../src/context/AudioContext', () => ({
  useAudio: () => ({
    activeTrack: null,
    isPlaying: false,
    activeAyahGlobalNumber: null,
    jumpToSurahAyah: mockJumpToSurahAyah,
    togglePlayPause: mockTogglePlayPause,
  }),
}));

/**
 * 1 (1.4.16) — زر «استمع» المباشر.
 * - ListenButton وحده: يعرض «استمع» + اسم القارئ، هدف لمس 44px،
 *   والنقر يستدعي المعالج الواحد.
 * - TextReader: لا زر استماع في بطاقة الترويسة — الشريط العلوي
 *   في MushafReader هو الموضع الواحد (لا تكرار للفعل نفسه).
 * - MushafReader: الزر في شريط الأدوات يشغّل السورة الحالية
 *   بالقارئ الافتراضي (المنشاوي 112) عبر المعالج الواحد
 *   handlePlayPageSurah — بلا محرك ثانٍ.
 * قسم القرّاء لم يُمسّ (انظر wiring-1.4.16: App ما زال يعرض
 * RecitersView، وMushafReader ما زال يستخدم ReciterSheet).
 */
describe('ListenButton unit', () => {
  afterEach(cleanup);

  it('renders «استمع» with the default reciter name and a 44px target', () => {
    const onListen = vi.fn();
    render(
      <ListenButton
        surahName="البقرة"
        reciterName="محمد صديق المنشاوي"
        isPlaying={false}
        onListen={onListen}
      />
    );
    const btn = screen.getByRole('button', { name: 'استمع إلى سورة البقرة' });
    expect(btn.textContent).toContain('استمع');
    expect(btn.textContent).toContain('محمد صديق المنشاوي');
    expect(btn.className).toContain('min-h-[44px]');
    fireEvent.click(btn);
    expect(onListen).toHaveBeenCalledTimes(1);
  });

  it('shows «إيقاف مؤقت» while this surah is playing', () => {
    render(
      <ListenButton
        surahName="البقرة"
        reciterName="محمد صديق المنشاوي"
        isPlaying
        onListen={() => {}}
      />
    );
    expect(
      screen.getByRole('button', { name: 'إيقاف مؤقت لتلاوة سورة البقرة' })
    ).toBeTruthy();
    expect(screen.getByRole('button').textContent).toContain('إيقاف مؤقت');
  });

  it('renders without a reciter name while the list is still loading', () => {
    render(
      <ListenButton surahName="الفاتحة" reciterName={null} isPlaying={false} onListen={() => {}} />
    );
    expect(screen.getByRole('button', { name: 'استمع إلى سورة الفاتحة' })).toBeTruthy();
  });
});

describe('ListenButton in TextReader (text mode)', () => {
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
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            code: 200,
            data: {
              number: 2,
              name: 'سورة البقرة',
              englishName: 'Al-Baqara',
              numberOfAyahs: 3,
              revelationType: 'Medinan',
              ayahs: SURAH2_AYAH_TEXTS,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders the surah header without a duplicate listen button', async () => {
    render(
      <TextReader
        surahNumber={2}
        surahName="البقرة"
        meta={null}
        anchorGlobalAyah={8}
        audioGlobalAyah={null}
        isAudioPlaying={false}
        hasActiveAudio={false}
        textSizePercent={100}
        onVisiblePageChange={() => {}}
        onToggleControls={() => {}}
      />
    );
    // Header card renders (surah name + revelation label + ayah count)…
    await waitFor(() => {
      expect(screen.getByText('البقرة')).toBeTruthy();
    });
    expect(screen.getByText(/مدنية/)).toBeTruthy();
    // …but carries no listen button: the MushafReader top bar is
    // the single place for that action, in text mode too.
    expect(
      screen.queryByRole('button', { name: 'استمع إلى سورة البقرة' })
    ).toBeNull();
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
  const pages = Array.from({ length: 604 }, (_, i) => ({
    surah: i === 0 ? 1 : 2,
    ayah: 1,
  }));
  const juzs = Array.from({ length: 30 }, (_, i) => ({
    surah: 2,
    ayah: 1,
  }));
  return { surahs: { references: surahs }, pages: { references: pages }, juzs: { references: juzs } } as unknown as QuranMeta;
}

describe('ListenButton in MushafReader (page mode)', () => {
  // عناصر التحكم مخفية ابتداءً، ومنذ الجولة ٣ (4-3) الترويسة
  // المخفية inert وaria-hidden فلا يصلها قارئ الشاشة ولا الاختبار
  // — لمسة على الصفحة تُظهرها كما يفعل المستخدم.
  function tapPageToShowControls(container: HTMLElement) {
    expect(
      screen.queryByRole('button', { name: 'استمع إلى سورة الفاتحة' })
    ).toBeNull();
    const main = container.querySelector('main');
    expect(main).toBeTruthy();
    const tap = { pointerId: 1, clientX: 100, clientY: 100, button: 0, pointerType: 'mouse' };
    fireEvent.pointerDown(main as HTMLElement, tap);
    fireEvent.pointerUp(main as HTMLElement, tap);
  }

  beforeEach(() => {
    mockJumpToSurahAyah.mockClear();
    mockTogglePlayPause.mockClear();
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

  it('starts the current surah with the default reciter (Minshawi 112)', async () => {
    const { container } = render(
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
        pageZoom={100}
        onChangePageZoom={() => {}}
        fontSize={30}
        isDark={false}
        onToggleDark={() => {}}
        tajweedEnabled={false}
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

    tapPageToShowControls(container);
    const btn = await waitFor(() =>
      screen.getByRole('button', { name: 'استمع إلى سورة الفاتحة' })
    );
    expect(btn.textContent).toContain('محمد صديق المنشاوي');
    fireEvent.click(btn);

    await waitFor(() => {
      expect(mockJumpToSurahAyah).toHaveBeenCalledTimes(1);
    });
    const args = mockJumpToSurahAyah.mock.calls[0];
    // (reciter, moshaf, surahNumber, surahName, queue, ayah, globalAyah)
    expect(args[0].id).toBe(112);
    expect(args[1].id).toBe(112);
    expect(args[2]).toBe(1);
    expect(args[3]).toBe('الفاتحة');
    expect(mockTogglePlayPause).not.toHaveBeenCalled();
  });

  it('falls back to the reciter sheet (no crash) when no reciter is loaded', async () => {
    const { container } = render(
      <MushafReader
        currentPage={1}
        onChangePage={() => {}}
        meta={metaFixture()}
        metaLoading={false}
        metaError={null}
        onRetryMeta={() => {}}
        reciters={[]}
        recitersLoading={false}
        recitersError={null}
        onRetryReciters={() => {}}
        selectedReciterId={112}
        onSelectReciter={() => {}}
        pageZoom={100}
        onChangePageZoom={() => {}}
        fontSize={30}
        isDark={false}
        onToggleDark={() => {}}
        tajweedEnabled={false}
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
    tapPageToShowControls(container);
    const btn = await waitFor(() =>
      screen.getByRole('button', { name: 'استمع إلى سورة الفاتحة' })
    );
    fireEvent.click(btn);
    await waitFor(() => {
      expect(mockJumpToSurahAyah).not.toHaveBeenCalled();
    });
  });
});
