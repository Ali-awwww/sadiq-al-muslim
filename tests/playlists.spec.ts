import { describe, expect, it } from 'vitest';
import {
  addSurahsToPlaylist,
  cleanSurahList,
  createSurahPlaylist,
  deleteSurahPlaylist,
  isFavouriteSurah,
  parseSurahPlaylists,
  removeSurahFromPlaylist,
  toggleFavouriteSurah,
} from '../src/lib/playlists';

describe('179 - favourite surahs', () => {
  it('toggles a favourite on and off', () => {
    let favs: number[] = [];
    favs = toggleFavouriteSurah(favs, 2);
    expect(favs).toEqual([2]);
    expect(isFavouriteSurah(favs, 2)).toBe(true);
    favs = toggleFavouriteSurah(favs, 36);
    expect(favs).toEqual([2, 36]);
    favs = toggleFavouriteSurah(favs, 2);
    expect(favs).toEqual([36]);
    expect(isFavouriteSurah(favs, 2)).toBe(false);
  });

  it('ignores invalid surah numbers', () => {
    expect(toggleFavouriteSurah([], 0)).toEqual([]);
    expect(toggleFavouriteSurah([], 115)).toEqual([]);
    expect(isFavouriteSurah([], 115)).toBe(false);
  });
});

describe('179 - surah playlists', () => {
  it('cleanSurahList dedupes, sorts and drops invalid numbers', () => {
    expect(cleanSurahList([36, 2, 36, 0, 115, 2, 18])).toEqual([2, 18, 36]);
    expect(cleanSurahList([])).toEqual([]);
  });

  it('creates a playlist and rejects empty names/lists', () => {
    const created = createSurahPlaylist([], 'صباحي', [36, 18, 67]);
    expect(created).not.toBeNull();
    expect(created).toHaveLength(1);
    expect(created![0].name).toBe('صباحي');
    expect(created![0].surahNumbers).toEqual([18, 36, 67]);
    expect(created![0].id).toMatch(/^pl_/);

    expect(createSurahPlaylist([], '   ', [36])).toBeNull();
    expect(createSurahPlaylist([], 'فارغة', [])).toBeNull();
    expect(createSurahPlaylist([], 'كلها باطلة', [0, 999])).toBeNull();
  });

  it('trims and caps long names', () => {
    const created = createSurahPlaylist([], `  ${'ق'.repeat(80)}  `, [1]);
    expect(created).not.toBeNull();
    expect(created![0].name.length).toBe(60);
  });

  it('deletes and edits playlists', () => {
    let list = createSurahPlaylist([], 'أ', [1, 2])!;
    list = createSurahPlaylist(list, 'ب', [36])!;
    expect(list).toHaveLength(2);
    list = deleteSurahPlaylist(list, list[0].id);
    expect(list.map((p) => p.name)).toEqual(['ب']);
    list = addSurahsToPlaylist(list, list[0].id, [18, 36, 114]);
    expect(list[0].surahNumbers).toEqual([18, 36, 114]);
    list = removeSurahFromPlaylist(list, list[0].id, 36);
    expect(list[0].surahNumbers).toEqual([18, 114]);
  });

  it('parseSurahPlaylists drops malformed entries instead of crashing', () => {
    expect(parseSurahPlaylists('not json')).toEqual([]);
    expect(parseSurahPlaylists('null')).toEqual([]);
    expect(
      parseSurahPlaylists(
        JSON.parse(
          JSON.stringify([
            { id: 'pl_x', name: 'صالحة', surahNumbers: [1, 2] },
            { id: 'pl_y', name: '', surahNumbers: [1] },
            { id: 'pl_z', name: 'بلا سور', surahNumbers: [] },
            'junk',
          ])
        )
      )
    ).toEqual([{ id: 'pl_x', name: 'صالحة', surahNumbers: [1, 2] }]);
  });
});
