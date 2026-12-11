// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecitersView } from '../src/components/RecitersView';
import { KhatmaView } from '../src/components/KhatmaView';
import { cacheAndDownloadAudio } from '../src/lib/cache';
import { getTodayDateString } from '../src/lib/arabic';
import type { KhatmaState, QuranMeta, Reciter } from '../src/types/quran';

vi.mock('../src/context/AudioContext', () => ({
  useAudio: () => ({
    activeTrack: null,
    isPlaying: false,
    isLoading: false,
    duration: 0,
    playSurahFromReciter: vi.fn(),
    togglePlayPause: vi.fn(),
  }),
}));

vi.mock('../src/lib/cache', () => ({
  cacheAndDownloadAudio: vi.fn(),
  deleteCachedAudio: vi.fn(async () => true),
  isAudioUrlCached: vi.fn(async () => false),
  idbGet: vi.fn(async () => null),
  idbSet: vi.fn(async () => {}),
}));

const cacheMock = vi.mocked(cacheAndDownloadAudio);

const META: QuranMeta = {
  surahs: {
    count: 2,
    references: [
      {
        number: 1,
        name: 'سُورَةُ ٱلْفَاتِحَةِ',
        englishName: 'Al-Faatiha',
        englishNameTranslation: 'The Opening',
        numberOfAyahs: 7,
        revelationType: 'Meccan',
      },
      {
        number: 2,
        name: 'سُورَةُ ٱلْبَقَرَةِ',
        englishName: 'Al-Baqara',
        englishNameTranslation: 'The Cow',
        numberOfAyahs: 286,
        revelationType: 'Medinan',
      },
    ],
  },
  juzs: { count: 30, references: [] },
  pages: { count: 604, references: [] },
};

const RECITERS: Reciter[] = [
  {
    id: 112,
    name: 'محمد صديق المنشاوي',
    moshaf: [
      {
        id: 112,
        name: 'حفص عن عاصم - مرتل',
        server: 'https://server.example/minsh/',
        surah_total: 114,
        moshaf_type: 1,
        surah_list: '1,2',
      },
    ],
  },
];

function renderReciters() {
  render(
    <RecitersView
      reciters={RECITERS}
      loading={false}
      error={null}
      onRetry={() => {}}
      meta={META}
      selectedDefaultReciterId={112}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /محمد صديق المنشاوي/ }));
}

/**
 * الجولة ٣ — RecitersView/KhatmaView:
 * 3-1 ملخص ألبوم صادق (ناجح/فاشل) مع إعادة للفاشل فقط،
 * 4-13 بحث السور بلا تشكيل يجد الاسم المشكّل،
 * 4-14 «يوم واحد متتالٍ» وعلامة ٪ العربية.
 */
describe('round 3 - reciters album honesty + surah search', () => {
  beforeEach(() => {
    window.localStorage.clear();
    cacheMock.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('album counts cached success and failure, retry only redoes the failed', async () => {
    cacheMock
      .mockResolvedValueOnce({ cached: true, downloaded: false })
      .mockRejectedValueOnce(new Error('تعذّر الحفظ دون اتصال'));
    renderReciters();

    fireEvent.click(
      screen.getByRole('button', { name: /حفظ السور المتوفرة/ })
    );

    await waitFor(() => {
      expect(screen.getByText(/حُفظت سورة واحدة بنجاح/)).toBeTruthy();
    });
    expect(screen.getByText(/تعذّر حفظ سورة واحدة/)).toBeTruthy();
    const retry = screen.getByRole('button', {
      name: /إعادة محاولة حفظ السور الفاشلة/,
    });

    cacheMock.mockResolvedValue({ cached: true, downloaded: false });
    fireEvent.click(retry);
    await waitFor(() => {
      expect(
        screen.getByText(/حُفظت سورة واحدة بنجاح للاستماع دون اتصال/)
      ).toBeTruthy();
    });
    // الإعادة للسورة الفاشلة وحدها: ٣ استدعاءات بالمجموع لا ٤.
    expect(cacheMock).toHaveBeenCalledTimes(3);
  });

  it('unvocalized search finds the vocalized surah name', () => {
    renderReciters();
    const search = screen.getByLabelText(/بحث السور/);
    fireEvent.change(search, { target: { value: 'البقرة' } });
    expect(screen.getByText('سُورَةُ ٱلْبَقَرَةِ')).toBeTruthy();
    expect(screen.queryByText('سُورَةُ ٱلْفَاتِحَةِ')).toBeNull();
  });
});

describe('round 3 - khatma streak grammar + arabic percent', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('one-day streak reads «يوم واحد متتالٍ» and progress uses ٪', () => {
    const today = getTodayDateString();
    const khatma: KhatmaState = {
      dailyGoalPages: 4,
      completedPages: [1],
      todayDate: today,
      pagesReadToday: 1,
      reminderEnabled: false,
      reminderTime: '08:00',
      pageLog: [{ page: 1, date: today }],
    };
    render(
      <KhatmaView
        khatma={khatma}
        onUpdateKhatma={() => {}}
        lastRead={null}
        onJumpToPage={() => {}}
        isDark={false}
      />
    );
    expect(screen.getByText(/سلسلة القراءة: يوم واحد متتالٍ/)).toBeTruthy();
    expect(screen.queryByText(/يوم واحد متتالية/)).toBeNull();
    expect(screen.getByText(/٠٪/)).toBeTruthy();
  });
});
