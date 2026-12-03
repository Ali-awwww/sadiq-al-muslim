import { describe, expect, it } from 'vitest';
import {
  ALLOWED_RECITER_IDS,
  RECITER_NAMES,
  getUnavailableReciterNames,
  scoreMoshafForReciter,
} from '../src/lib/api';
import type { Moshaf } from '../src/types/quran';

/**
 * 6 (1.4.16) — 10 reciters, verified live 2026-12-03 (mp3quran API):
 * audio 001+002 → 206 audio/mpeg on each chosen murattal server, and
 * ayah timings for Al-Baqarah (286 ayahs) complete for each chosen
 * moshaf. Moshaf fixtures below are the live API rows (name/id/total).
 *
 * Excluded, with reason: Maher Al-Muaiqly (102) — timings for his
 * murattal moshaf 102 are [] for surahs 1 and 2; Ali Al-Hudhaifi
 * (74) — Baqarah timings miss ayah 286.
 */
function moshaf(id: number, name: string, total: number): Moshaf {
  return {
    id,
    name,
    server: 'https://cdn.mp3quran.net/audio/x/r1/',
    surah_total: total,
    moshaf_type: 1,
    surah_list: '1,2,3',
  };
}

const LIVE_MOSHAFS: Record<number, Moshaf[]> = {
  112: [
    moshaf(10924, 'حفص عن عاصم - تسجيل عام 1387 هـ - 1967م', 110),
    moshaf(114, 'حفص عن عاصم - المصحف المعلم', 114),
    moshaf(113, 'حفص عن عاصم - المصحف المجود', 114),
    moshaf(112, 'حفص عن عاصم - مرتل', 114),
  ],
  109: [
    moshaf(320, 'حفص عن عاصم - تلاوة مميزة', 114),
    moshaf(109, 'حفص عن عاصم - مرتل', 114),
  ],
  102: [
    moshaf(133, 'حفص عن عاصم - المصحف المجود', 114),
    moshaf(103, 'حفص عن عاصم - المصحف المعلم', 38),
    moshaf(102, 'حفص عن عاصم - مرتل', 114),
  ],
  118: [
    moshaf(270, 'قالون عن نافع - مرتل', 114),
    moshaf(269, 'الدوري عن أبي عمرو - مرتل', 114),
    moshaf(120, 'ورش عن نافع - مرتل', 114),
    moshaf(119, 'حفص عن عاصم - المصحف المجود', 114),
    moshaf(118, 'حفص عن عاصم - مرتل', 114),
  ],
  51: [
    moshaf(53, 'حفص عن عاصم - مرتل', 114),
    moshaf(52, 'ورش عن نافع - مرتل', 114),
    moshaf(51, 'حفص عن عاصم - المصحف المجود', 114),
  ],
};

/** The moshaf the app must pick first for each reciter (murattal Hafs). */
const EXPECTED_FIRST_MOSHAF: Record<number, number> = {
  112: 112,
  109: 109,
  102: 102,
  118: 118,
  51: 53, // the trap: id-matching would pick 51 (mujawwad), not 53
};

describe('6 - ten allowed reciters (1.4.16)', () => {
  it('allows exactly the 10 verified reciter IDs, current five first', () => {
    expect([...ALLOWED_RECITER_IDS]).toEqual([112, 109, 92, 137, 81, 118, 123, 51, 30, 54]);
    expect(ALLOWED_RECITER_IDS).toHaveLength(10);
  });

  it('names all ten reciters', () => {
    expect(RECITER_NAMES[118]).toBe('محمود خليل الحصري');
    expect(RECITER_NAMES[123]).toBe('مشاري العفاسي');
    expect(RECITER_NAMES[51]).toBe('عبدالباسط عبدالصمد');
    expect(RECITER_NAMES[30]).toBe('سعد الغامدي');
    expect(RECITER_NAMES[54]).toBe('عبدالرحمن السديس');
  });

  it('reports all ten missing when the list is empty', () => {
    expect(getUnavailableReciterNames([])).toHaveLength(10);
    expect(getUnavailableReciterNames([])).toContain('محمود خليل الحصري');
    expect(getUnavailableReciterNames([])).toContain('عبدالرحمن السديس');
  });
});

describe('6 - moshaf scoring picks murattal Hafs, not id-match', () => {
  it('scores murattal Hafs above mujawwad, muallim and other riwayat', () => {
    const murattalHafs = moshaf(112, 'حفص عن عاصم - مرتل', 114);
    const mujawwad = moshaf(113, 'حفص عن عاصم - المصحف المجود', 114);
    const muallim = moshaf(114, 'حفص عن عاصم - المصحف المعلم', 114);
    const warshMurattal = moshaf(120, 'ورش عن نافع - مرتل', 114);
    expect(scoreMoshafForReciter(murattalHafs, 112)).toBeGreaterThan(
      scoreMoshafForReciter(mujawwad, 112)
    );
    expect(scoreMoshafForReciter(murattalHafs, 112)).toBeGreaterThan(
      scoreMoshafForReciter(muallim, 112)
    );
    expect(scoreMoshafForReciter(murattalHafs, 112)).toBeGreaterThan(
      scoreMoshafForReciter(warshMurattal, 112)
    );
  });

  it('AbdulBasit: moshaf 53 (murattal) beats moshaf 51 (mujawwad, id-match)', () => {
    const murattal = moshaf(53, 'حفص عن عاصم - مرتل', 114);
    const mujawwadIdMatch = moshaf(51, 'حفص عن عاصم - المصحف المجود', 114);
    expect(scoreMoshafForReciter(murattal, 51)).toBeGreaterThan(
      scoreMoshafForReciter(mujawwadIdMatch, 51)
    );
  });

  it('sorts every live moshaf list to the murattal Hafs moshaf first', () => {
    for (const [reciterId, list] of Object.entries(LIVE_MOSHAFS)) {
      const sorted = [...list].sort(
        (a, b) =>
          scoreMoshafForReciter(b, Number(reciterId)) -
          scoreMoshafForReciter(a, Number(reciterId))
      );
      expect(sorted[0].id).toBe(EXPECTED_FIRST_MOSHAF[Number(reciterId)]);
    }
  });

  it('prefers a complete 114-surah moshaf over a partial one', () => {
    const full = moshaf(102, 'حفص عن عاصم - مرتل', 114);
    const partial = moshaf(103, 'حفص عن عاصم - المصحف المعلم', 38);
    expect(scoreMoshafForReciter(full, 102)).toBeGreaterThan(
      scoreMoshafForReciter(partial, 102)
    );
  });
});

