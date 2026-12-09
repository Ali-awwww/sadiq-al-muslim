// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecitersView } from '../src/components/RecitersView';
import type { QuranMeta, Reciter } from '../src/types/quran';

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

const SERVER = 'https://server.example/minsh/';
const URL1 = `${SERVER}001.mp3`;
const URL2 = `${SERVER}002.mp3`;

const META: QuranMeta = {
  surahs: {
    count: 2,
    references: [
      {
        number: 1,
        name: 'الفاتحة',
        englishName: 'Al-Faatiha',
        englishNameTranslation: 'The Opening',
        numberOfAyahs: 7,
        revelationType: 'Meccan',
      },
      {
        number: 2,
        name: 'البقرة',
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
        server: SERVER,
        surah_total: 114,
        moshaf_type: 1,
        surah_list: '1,2',
      },
    ],
  },
];

/** Map-backed fake Cache Storage, pre-seeded with surahs 1 and 2. */
function installFakeCaches() {
  const store = new Map<string, string>([
    [URL1, 'audio-1'],
    [URL2, 'audio-2'],
  ]);
  vi.stubGlobal('caches', {
    open: async (name: string) => {
      if (name !== 'sadiq-audio-v1') throw new Error(`unexpected cache ${name}`);
      return {
        match: async (url: string) => (store.has(url) ? { url } : undefined),
        put: async (url: string) => {
          store.set(url, 'audio');
        },
        delete: async (url: string) => store.delete(url),
        keys: async () => [...store.keys()].map((url) => ({ url })),
      };
    },
  });
  return store;
}

/**
 * 132 (1.4.18) — RED first: a saved surah has a «حذف النسخة
 * المحفوظة» button; deleting it (after confirmation) removes only
 * that surah from the audio cache and from the UI, and keeps the
 * other saved surahs.
 */
describe('132 - delete one saved surah (render)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deleting surah 1 removes only surah 1 from cache and UI', async () => {
    const store = installFakeCaches();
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

    // Open the reciter album.
    fireEvent.click(screen.getByRole('button', { name: /محمد صديق المنشاوي/ }));
    // Both surahs show as saved.
    await waitFor(() => {
      expect(screen.getAllByText('محفوظ')).toHaveLength(2);
    });

    // Delete surah 1: first click asks for confirmation…
    fireEvent.click(
      screen.getByRole('button', { name: 'حذف النسخة المحفوظة من سورة الفاتحة' })
    );
    expect(
      screen.getByRole('button', { name: 'تأكيد حذف النسخة المحفوظة من سورة الفاتحة' })
    ).toBeTruthy();
    // …second click confirms the delete.
    fireEvent.click(
      screen.getByRole('button', { name: 'تأكيد حذف النسخة المحفوظة من سورة الفاتحة' })
    );
    await waitFor(() => {
      expect(store.has(URL1)).toBe(false);
    });
    expect(store.has(URL2)).toBe(true);
    // UI: only surah 2 still shows as saved.
    await waitFor(() => {
      expect(screen.getAllByText('محفوظ')).toHaveLength(1);
    });
    expect(
      screen.queryByRole('button', { name: 'حذف النسخة المحفوظة من سورة الفاتحة' })
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'حذف النسخة المحفوظة من سورة البقرة' })
    ).toBeTruthy();
  });

  it('cancelling the confirmation deletes nothing', async () => {
    const store = installFakeCaches();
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
    await waitFor(() => {
      expect(screen.getAllByText('محفوظ')).toHaveLength(2);
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'حذف النسخة المحفوظة من سورة الفاتحة' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(store.has(URL1)).toBe(true);
    expect(store.has(URL2)).toBe(true);
    expect(screen.getAllByText('محفوظ')).toHaveLength(2);
  });
});
