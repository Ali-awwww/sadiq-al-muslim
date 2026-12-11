import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isStaleAyahOfDay,
  loadLastAyahOfDay,
  saveLastAyahOfDay,
  staleAyahOfDayLabel,
} from '../src/lib/ayahOfDay';
import type { Ayah } from '../src/types/quran';

function installWindowStub() {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
  });
  return store;
}

const AYAH: Ayah = {
  number: 255,
  text: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ',
  numberInSurah: 255,
  surah: {
    number: 2,
    name: 'البقرة',
    englishName: 'Al-Baqara',
    englishNameTranslation: 'The Cow',
    numberOfAyahs: 286,
    revelationType: 'Medinan',
  },
  juz: 3,
  page: 42,
};

describe('169 - ayah of the day offline fallback', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installWindowStub();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves and loads the last displayed ayah of the day', () => {
    expect(loadLastAyahOfDay()).toBeNull();
    saveLastAyahOfDay(AYAH, '2026-12-02');
    const loaded = loadLastAyahOfDay();
    expect(loaded).not.toBeNull();
    expect(loaded!.ayah.number).toBe(255);
    expect(loaded!.date).toBe('2026-12-02');
    expect(store.size).toBe(1);
  });

  it('returns null for corrupt or incomplete stored data', () => {
    store.set('sadiq_ayah_of_day_v1', '{broken json');
    expect(loadLastAyahOfDay()).toBeNull();
    store.set('sadiq_ayah_of_day_v1', JSON.stringify({ ayah: { text: '' } }));
    expect(loadLastAyahOfDay()).toBeNull();
    store.set(
      'sadiq_ayah_of_day_v1',
      JSON.stringify({ ayah: { text: 'x', number: 1 } })
    );
    expect(loadLastAyahOfDay()).toBeNull();
  });

  it('isStaleAyahOfDay marks yesterday\'s ayah stale, today\'s fresh', () => {
    const stored = { ayah: AYAH, date: '2026-12-01' };
    expect(isStaleAyahOfDay(stored, '2026-12-02')).toBe(true);
    expect(isStaleAyahOfDay(stored, '2026-12-01')).toBe(false);
    expect(isStaleAyahOfDay(null, '2026-12-02')).toBe(false);
  });

  it('stale label (K3): yesterday says أمس, older shows its real date', () => {
    const yesterday = { ayah: AYAH, date: '2026-12-01' };
    expect(staleAyahOfDayLabel(yesterday, '2026-12-02')).toBe(
      'آية الأمس (دون اتصال)'
    );
    const older = { ayah: AYAH, date: '2026-11-20' };
    expect(staleAyahOfDayLabel(older, '2026-12-02')).toBe(
      'آخر آية محفوظة — ٢٠/١١/٢٠٢٦ (دون اتصال)'
    );
    expect(staleAyahOfDayLabel(yesterday, '2026-12-01')).toBeNull();
    expect(staleAyahOfDayLabel(null, '2026-12-02')).toBeNull();
  });
});
