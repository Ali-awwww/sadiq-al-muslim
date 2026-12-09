// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TRANSLATION_EDITIONS,
  fetchTranslation,
  getAyahSampleAudio,
} from '../src/lib/api';

/**
 * 143 remainder (1.4.18) — RED first.
 *
 * fetchTranslation('en.sahih'): live-verified 2026-12-09 —
 * GET https://api.alquran.cloud/v1/surah/1/en.sahih returns HTTP 200
 * with the SAME shape as the Arabic tafsir editions
 * ({code, status, data:{number, name, ayahs:[{number, text,
 * numberInSurah, ...}], edition:{identifier:'en.sahih',
 * language:'en', name:'Saheeh International', type:'translation'}}}),
 * only the text is English. The fixture below is that live shape.
 */
const SAHIH_SURAH_1 = {
  code: 200,
  status: 'OK',
  data: {
    number: 1,
    name: 'سُورَةُ ٱلْفَاتِحَةِ',
    englishName: 'Al-Faatiha',
    englishNameTranslation: 'The Opening',
    revelationType: 'Meccan',
    numberOfAyahs: 7,
    ayahs: [
      {
        number: 1,
        text: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
        numberInSurah: 1,
        juz: 1,
        manzil: 1,
        page: 1,
        ruku: 1,
        hizbQuarter: 1,
        sajda: false,
      },
      {
        number: 2,
        text: '[All] praise is [due] to Allah, Lord of the worlds -',
        numberInSurah: 2,
        juz: 1,
        manzil: 1,
        page: 1,
        ruku: 1,
        hizbQuarter: 1,
        sajda: false,
      },
    ],
    edition: {
      identifier: 'en.sahih',
      language: 'en',
      name: 'Saheeh International',
      englishName: 'Saheeh International',
      format: 'text',
      type: 'translation',
    },
  },
};

function stubFetch(payload: unknown, ok = true) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(String(url));
      return {
        ok,
        status: ok ? 200 : 500,
        json: async () => payload,
      };
    })
  );
  return calls;
}

describe('143 - English translation (en.sahih) as a display option', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lists en.sahih as a translation option, labelled as translation', () => {
    expect(TRANSLATION_EDITIONS).toContainEqual(
      expect.objectContaining({ id: 'en.sahih' })
    );
    const entry = TRANSLATION_EDITIONS.find((e) => e.id === 'en.sahih');
    expect(entry?.label).toMatch(/ترجمة/);
    expect(entry?.label).not.toMatch(/تفسير/);
  });

  it('fetchTranslation returns the English text for the chosen ayah', async () => {
    const calls = stubFetch(SAHIH_SURAH_1);
    const res = await fetchTranslation(1, 'en.sahih');
    expect(calls[0]).toBe('https://api.alquran.cloud/v1/surah/1/en.sahih');
    expect(res.data.ayahs[0].text).toBe(
      'In the name of Allah, the Entirely Merciful, the Especially Merciful.'
    );
    expect(res.data.ayahs[1].text).toContain('praise is [due] to Allah');
    expect(res.data.editionName).toMatch(/Saheeh|صحيح الدولية/);
    expect(res.fromCache).toBe(false);
  });

  it('fetchTranslation returns the cached copy on a second call', async () => {
    stubFetch(SAHIH_SURAH_1);
    await fetchTranslation(1, 'en.sahih');
    const calls = stubFetch(SAHIH_SURAH_1);
    const res = await fetchTranslation(1, 'en.sahih');
    expect(res.fromCache).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it('fetchTranslation refuses a non-translation edition instead of showing tafsir as translation', async () => {
    stubFetch({
      code: 200,
      status: 'OK',
      data: {
        number: 1,
        ayahs: [{ number: 1, text: 'تفسير…', numberInSurah: 1 }],
        edition: { identifier: 'ar.muyassar', type: 'tafsir', name: 'التفسير الميسر' },
      },
    });
    await expect(fetchTranslation(1, 'ar.muyassar')).rejects.toThrow();
  });
});

describe('6 remainder (1.4.18) - no new reciter sample proven live', () => {
  it('all six remaining reciters still return the labelled Minshawi fallback', () => {
    // Live re-probe 2026-12-09 (curl, cdn.islamic.network/quran/audio/128):
    // ar.abdurrahmaansudais, ar.abdulbasitmurattal, ar.abdulsamad,
    // ar.yasseraldossari, ar.faresabbad, ar.farisabbad — ayahs 1 and 2,
    // Range AND full GET — ALL 403 application/xml. Controls on the
    // same run: ar.husary / ar.alafasy / ar.minshawi ayah 1 → 206
    // audio/mpeg. Bin Humaid (137) and Ghamdi (30) have no audio
    // edition at all, so no slug exists to probe. Nothing new added.
    for (const reciterId of [92, 137, 81, 51, 30, 54]) {
      const result = getAyahSampleAudio(reciterId, 7);
      expect(result.isFallback).toBe(true);
      expect(result.url).toBe(
        'https://cdn.islamic.network/quran/audio/128/ar.minshawi/7.mp3'
      );
      expect(result.reciterName).toBe('محمد صديق المنشاوي');
    }
  });
});
