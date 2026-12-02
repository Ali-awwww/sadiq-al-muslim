/**
 * السور المفضلة وقوائم التشغيل المخصصة (179).
 *
 * دوال خالصة على قوائم أرقام السور (1..114) — التخزين في
 * localStorage بمفتاحين مستقلين، والتشغيل يعيد استخدام محرك
 * القوائم القائم (playSurahFromReciter مع queueSurahs) فلا محرك
 * جديد. النطاق سور فقط — مفضلات على مستوى الآية خارج النطاق.
 */

export const FAVOURITE_SURAHS_KEY = 'sadiq_favourite_surahs_v1';
export const SURAH_PLAYLISTS_KEY = 'sadiq_surah_playlists_v1';

export interface SurahPlaylist {
  id: string;
  name: string;
  surahNumbers: number[];
}

export function isValidSurahNumber(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 114;
}

/** ينظّف قائمة سور: أرقام صالحة فقط، بلا تكرار، مرتبة تصاعدياً. */
export function cleanSurahList(input: unknown): number[] {
  if (!Array.isArray(input)) return [];
  const out: number[] = [];
  for (const v of input) {
    const n = typeof v === 'number' ? v : Number(v);
    if (isValidSurahNumber(n) && !out.includes(n)) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

/** يقلب سورة في المفضلة (إضافة/إزالة) ويعيد القائمة الجديدة. */
export function toggleFavouriteSurah(
  favourites: number[],
  surahNumber: number
): number[] {
  if (!isValidSurahNumber(surahNumber)) return cleanSurahList(favourites);
  const clean = cleanSurahList(favourites);
  if (clean.includes(surahNumber)) {
    return clean.filter((n) => n !== surahNumber);
  }
  return [...clean, surahNumber].sort((a, b) => a - b);
}

export function isFavouriteSurah(favourites: number[], surahNumber: number): boolean {
  return cleanSurahList(favourites).includes(surahNumber);
}

/** ينشئ قائمة مسماة من سور (اسم غير فارغ وقائمة غير فارغة). */
/** عداد لضمان فرادة معرّفات القوائم حتى عند إنشائها في نفس الميلي ثانية. */
let playlistIdCounter = 0;

export function createSurahPlaylist(
  playlists: SurahPlaylist[],
  name: string,
  surahNumbers: number[],
  id?: string
): SurahPlaylist[] | null {
  const cleanName = name.trim().slice(0, 60);
  const clean = cleanSurahList(surahNumbers);
  if (!cleanName || clean.length === 0) return null;
  const next: SurahPlaylist = {
    // Date.now وحده يتصادم عند إنشاء قائمتين في نفس الميلي ثانية
    // (الحذف بالمعرّف كان يحذف القائمتين معاً) — عداد + عشوائي.
    id:
      id ??
      `pl_${Date.now().toString(36)}_${(playlistIdCounter++).toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 8)}`,
    name: cleanName,
    surahNumbers: clean,
  };
  return [...playlists, next];
}

/** يحذف قائمة بالمعرّف. */
export function deleteSurahPlaylist(
  playlists: SurahPlaylist[],
  id: string
): SurahPlaylist[] {
  return playlists.filter((p) => p.id !== id);
}

/** يضيف سوراً إلى قائمة موجودة (بلا تكرار). */
export function addSurahsToPlaylist(
  playlists: SurahPlaylist[],
  id: string,
  surahNumbers: number[]
): SurahPlaylist[] {
  const clean = cleanSurahList(surahNumbers);
  if (clean.length === 0) return playlists;
  return playlists.map((p) =>
    p.id === id
      ? { ...p, surahNumbers: cleanSurahList([...p.surahNumbers, ...clean]) }
      : p
  );
}

/** يحذف سورة من قائمة موجودة. */
export function removeSurahFromPlaylist(
  playlists: SurahPlaylist[],
  id: string,
  surahNumber: number
): SurahPlaylist[] {
  return playlists.map((p) =>
    p.id === id
      ? { ...p, surahNumbers: p.surahNumbers.filter((n) => n !== surahNumber) }
      : p
  );
}

/** يتحقق من شكل قوائم محفوظة (للاستيراد/التحميل الآمن). */
export function parseSurahPlaylists(input: unknown): SurahPlaylist[] {
  if (!Array.isArray(input)) return [];
  const out: SurahPlaylist[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id) continue;
    if (typeof rec.name !== 'string' || !rec.name.trim()) continue;
    const nums = cleanSurahList(rec.surahNumbers);
    if (nums.length === 0) continue;
    out.push({ id: rec.id, name: rec.name.trim().slice(0, 60), surahNumbers: nums });
  }
  return out;
}
