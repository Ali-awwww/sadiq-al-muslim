/**
 * آية اليوم دون اتصال (169): آخر آية يوم عُرضت تُحفَظ في
 * localStorage، فعند فشل جلب آية اليوم يُعرض المحفوظ مع وسم
 * صادق بتاريخه (K3: «آية الأمس» إن كان من أمس فعلاً، وإلا
 * «آخر آية محفوظة» مع تاريخها) بدل صفحة خطأ فارغة.
 * (fetchAyahByNumber يخزّن كل آية في IndexedDB أصلاً، لكن رقم آية
 * الأمس غير معروف من رقم آية اليوم — لذلك يُحفَظ العرض نفسه.)
 */
import { toArabicDigits } from './arabic';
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

/**
 * وسم الآية المحفوظة المعروضة دون اتصال (K3): «آية الأمس» فقط إن
 * كان تاريخها أمس فعلاً؛ الأقدم يُوسم «آخر آية محفوظة» مع تاريخ
 * عرضها الفعلي، فلا يجزم الوسم بما ليس صحيحاً بعد انقطاع طويل.
 * يرجع null إن لم تكن قديمة (آية اليوم أو بلا تاريخ).
 */
export function staleAyahOfDayLabel(
  stored: StoredAyahOfDay | null,
  today: string
): string | null {
  if (!isStaleAyahOfDay(stored, today) || !stored) return null;
  const d = new Date(`${today}T12:00:00`);
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  if (stored.date === `${y}-${m}-${day}`) return 'آية الأمس (دون اتصال)';
  const parts = stored.date.split('-');
  if (parts.length === 3) {
    const [yy, mm, dd] = parts;
    return `آخر آية محفوظة — ${toArabicDigits(dd)}/${toArabicDigits(mm)}/${toArabicDigits(yy)} (دون اتصال)`;
  }
  return 'آخر آية محفوظة (دون اتصال)';
}
