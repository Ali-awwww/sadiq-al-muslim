// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UnderstandingView } from '../src/components/UnderstandingView';
import type { QuranMeta } from '../src/types/quran';

vi.mock('../src/context/AudioContext', () => ({
  useAudio: () => ({
    playAyahSample: vi.fn(),
  }),
}));

const META: QuranMeta = {
  surahs: {
    count: 1,
    references: [
      {
        number: 1,
        name: 'الفاتحة',
        englishName: 'Al-Faatiha',
        englishNameTranslation: 'The Opening',
        numberOfAyahs: 7,
        revelationType: 'Meccan',
      },
    ],
  },
  juzs: { count: 30, references: [] },
  pages: { count: 604, references: [] },
};

function installFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes('/surah/1/quran-uthmani')) {
        return {
          ok: true,
          json: async () => ({
            code: 200,
            data: {
              number: 1,
              name: 'سُورَةُ ٱلْفَاتِحَةِ',
              numberOfAyahs: 7,
              ayahs: [
                { number: 1, text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', numberInSurah: 1, page: 1 },
                { number: 2, text: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ', numberInSurah: 2, page: 1 },
              ],
            },
          }),
        };
      }
      if (u.includes('api.quran.com/api/v4/tafsirs/14/by_ayah/')) {
        return {
          ok: true,
          json: async () => ({
            tafsir: { resource_id: 14, resource_name: 'ابن كثير', text: '<p>تفسير الفاتحة</p>' },
          }),
        };
      }
      if (u.includes('/surah/1/en.sahih')) {
        return {
          ok: true,
          json: async () => ({
            code: 200,
            status: 'OK',
            data: {
              number: 1,
              name: 'سُورَةُ ٱلْفَاتِحَةِ',
              numberOfAyahs: 7,
              ayahs: [
                {
                  number: 1,
                  text: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
                  numberInSurah: 1,
                  page: 1,
                },
              ],
              edition: {
                identifier: 'en.sahih',
                language: 'en',
                name: 'Saheeh International',
                format: 'text',
                type: 'translation',
              },
            },
          }),
        };
      }
      throw new Error(`unexpected fetch ${u}`);
    })
  );
}

/**
 * 143 remainder (1.4.18) — RED first: the edition picker offers the
 * English translation labelled «ترجمة» (never «تفسير»), and choosing
 * it shows the English text of the selected ayah.
 */
describe('143 - en.sahih translation option in UnderstandingView', () => {
  beforeEach(() => {
    window.localStorage.clear();
    installFetch();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('offers «ترجمة صحيح الدولية» under a «ترجمة» group and shows the English text', async () => {
    render(
      <UnderstandingView meta={META} initialSurah={1} initialAyah={1} isDark={false} />
    );
    // Tafsir (Ibn Kathir) loads by default.
    await waitFor(() => {
      expect(screen.getByText('تفسير الفاتحة')).toBeTruthy();
    });

    const select = screen.getByLabelText('اختيار التفسير أو الترجمة');
    const translationOption = screen.getByRole('option', {
      name: /ترجمة صحيح الدولية/,
    });
    expect(translationOption).toBeTruthy();
    expect(translationOption.parentElement?.tagName).toBe('OPTGROUP');
    expect(translationOption.parentElement?.getAttribute('label')).toBe('ترجمة');

    fireEvent.change(select, { target: { value: 'en.sahih' } });
    await waitFor(() => {
      expect(
        screen.getByText(
          'In the name of Allah, the Entirely Merciful, the Especially Merciful.'
        )
      ).toBeTruthy();
    });
    // Labelled as translation, never as tafsir.
    expect(
      screen.getByRole('heading', { name: /ترجمة صحيح الدولية/ })
    ).toBeTruthy();
  });
});
