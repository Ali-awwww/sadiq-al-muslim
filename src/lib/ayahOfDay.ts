/**
 * آية اليوم دون اتصال (169): آخر آية يوم عُرضت تُحفَظ في
 * localStorage، فعند فشل جلب آية اليوم يُعرض المحفوظ مع وسم
 * «آية الأمس (دون اتصال)» بدل صفحة خطأ فارغة.
 * (fetchAyahByNumber يخزّن كل آية في IndexedDB أصلاً، لكن رقم آية
 * الأمس غير معروف من رقم آية اليوم — لذلك يُحفَظ العرض نفسه.)
 */
import type { Ayah } from '../types/quran';

export const LAST_AYAH_OF_DAY_KEY = 'sadiq_ayah_of_day_v1';

export interface StoredAyahOfDay {
  ayah: Ayah;
  /** تاريخ عرضها YYYY-MM-DD. */
  date: string;
}

export function saveLastAyahOfDay(ayah: Ayah, date: string): void {
  try {
    window.localStorage.setItem(
      LAST_AYAH_OF_DAY_KEY,
      JSON.stringify({ ayah, date })
    );
  } catch {
    // التخزين غير متاح: تبقى آية اليوم للجلسة فقط.
  }
}

export function loadLastAyahOfDay(): StoredAyahOfDay | null {
  try {
    const raw = window.localStorage.getItem(LAST_AYAH_OF_DAY_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    const ayah = rec.ayah as Ayah | undefined;
    if (!ayah || typeof ayah.text !== 'string' || !ayah.text) return null;
    if (typeof ayah.number !== 'number' || typeof ayah.numberInSurah !== 'number') {
      return null;
    }
    return {
      ayah,
      date: typeof rec.date === 'string' ? rec.date : '',
    };
  } catch {
    return null;
  }
}

/** هل الآية المحفوظة من يوم سابق (وليست آية اليوم نفسه)؟ */
export function isStaleAyahOfDay(stored: StoredAyahOfDay | null, today: string): boolean {
  if (!stored) return false;
  return stored.date !== '' && stored.date !== today;
}
