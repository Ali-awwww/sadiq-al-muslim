import { describe, expect, it } from 'vitest';
import {
  ALLOWED_RECITER_IDS,
  getAvailableSurahsForMoshaf,
  getAyahSampleAudio,
  getSurahAudioUrl,
} from '../src/lib/api';
import type { Moshaf } from '../src/types/quran';

describe('audio api and helper functions', () => {
  it('ALLOWED_RECITER_IDS contains exactly the 10 allowed reciter IDs', () => {
    expect(ALLOWED_RECITER_IDS).toEqual([112, 109, 92, 137, 81, 118, 123, 51, 30, 54]);
    expect(ALLOWED_RECITER_IDS).toHaveLength(10);
  });

  describe('getSurahAudioUrl', () => {
    const moshafWithSlash: Moshaf = {
      id: 1,
      name: 'حفص عن عاصم',
      server: 'https://server.mp3quran.net/minsh/',
      surah_total: 114,
      moshaf_type: 1,
      surah_list: '1,2,3',
    };

    const moshafWithoutSlash: Moshaf = {
      id: 2,
      name: 'حفص عن عاصم',
      server: 'https://server.mp3quran.net/minsh',
      surah_total: 114,
      moshaf_type: 1,
      surah_list: '1,2,3',
    };

    it('builds url with normalized trailing slash and pads surah 1 to 001.mp3', () => {
      expect(getSurahAudioUrl(moshafWithSlash, 1)).toBe('https://server.mp3quran.net/minsh/001.mp3');
      expect(getSurahAudioUrl(moshafWithoutSlash, 1)).toBe('https://server.mp3quran.net/minsh/001.mp3');
    });

    it('builds url with normalized trailing slash and pads surah 114 to 114.mp3', () => {
      expect(getSurahAudioUrl(moshafWithSlash, 114)).toBe('https://server.mp3quran.net/minsh/114.mp3');
      expect(getSurahAudioUrl(moshafWithoutSlash, 114)).toBe('https://server.mp3quran.net/minsh/114.mp3');
    });
  });

  describe('getAyahSampleAudio', () => {
    it('returns Al-Minshawi sample for reciter 112 ayah 1', () => {
      expect(getAyahSampleAudio(112, 1)).toEqual({
        url: 'https://cdn.islamic.network/quran/audio/128/ar.minshawi/1.mp3',
        reciterName: 'محمد صديق المنشاوي',
        isFallback: false,
      });
    });

    it('returns Muhammad Ayoub sample for reciter 109 ayah 6236', () => {
      expect(getAyahSampleAudio(109, 6236)).toEqual({
        url: 'https://cdn.islamic.network/quran/audio/128/ar.muhammadayyoub/6236.mp3',
        reciterName: 'محمد أيوب',
        isFallback: false,
      });
    });

    it('returns Husary (118) and Afasy (123) real samples (1.4.17, probed live)', () => {
      // Probed live 2026-12-03: ayahs 1+2 return 206 audio/mpeg (full
      // GET 200) for ar.husary and ar.alafasy on cdn.islamic.network.
      expect(getAyahSampleAudio(118, 1)).toEqual({
        url: 'https://cdn.islamic.network/quran/audio/128/ar.husary/1.mp3',
        reciterName: 'محمود خليل الحصري',
        isFallback: false,
      });
      expect(getAyahSampleAudio(123, 6236)).toEqual({
        url: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/6236.mp3',
        reciterName: 'مشاري العفاسي',
        isFallback: false,
      });
    });

    it('returns fallback Minshawi sample for reciters 137, 81, 92, and unknown 999', () => {
      for (const reciterId of [137, 81, 92, 999]) {
        const result = getAyahSampleAudio(reciterId, 7);
        expect(result).toEqual({
          url: 'https://cdn.islamic.network/quran/audio/128/ar.minshawi/7.mp3',
          reciterName: 'محمد صديق المنشاوي',
          isFallback: true,
        });
      }
    });

    it('returns fallback Minshawi sample for the remaining sample-less reciters (1.4.17)', () => {
      // Probed live 2026-12-03: Dosari (92), Fares Abbad (81),
      // AbdulBasit (51) and Sudais (54) return 403 on the CDN, and
      // bin Humaid (137) / Ghamdi (30) have no audio edition at all —
      // so all six keep the honest labelled fallback, never a fake URL.
      for (const reciterId of [92, 81, 51, 54, 137, 30]) {
        const result = getAyahSampleAudio(reciterId, 7);
        expect(result.isFallback).toBe(true);
        expect(result.url).toBe(
          'https://cdn.islamic.network/quran/audio/128/ar.minshawi/7.mp3'
        );
        expect(result.reciterName).toBe('محمد صديق المنشاوي');
      }
    });
  });

  describe('getAvailableSurahsForMoshaf', () => {
    it('returns Set with {1, 2, 3, 114} when surah_list is "1,2,3,114"', () => {
      const moshaf: Moshaf = {
        id: 1,
        name: 'مرتل',
        server: 'https://server.com/',
        surah_total: 4,
        moshaf_type: 1,
        surah_list: '1,2,3,114',
      };
      const surahs = getAvailableSurahsForMoshaf(moshaf);
      expect(surahs).toEqual(new Set([1, 2, 3, 114]));
    });

    it('excludes values outside 1..114 and non-numeric values from "0,1,115,abc,114", returning {1, 114}', () => {
      const moshaf: Moshaf = {
        id: 2,
        name: 'مرتل',
        server: 'https://server.com/',
        surah_total: 2,
        moshaf_type: 1,
        surah_list: '0,1,115,abc,114',
      };
      const surahs = getAvailableSurahsForMoshaf(moshaf);
      expect(surahs).toEqual(new Set([1, 114]));
    });

    it('returns empty Set when moshaf is missing or surah_list is missing', () => {
      expect(getAvailableSurahsForMoshaf(undefined)).toEqual(new Set());
      const moshafWithoutList = {
        id: 3,
        name: 'مرتل',
        server: 'https://server.com/',
        surah_total: 0,
        moshaf_type: 1,
      } as Moshaf;
      expect(getAvailableSurahsForMoshaf(moshafWithoutList)).toEqual(new Set());
    });
  });
});
