import { describe, expect, it } from 'vitest';
import {
  computePrayerTimes,
  countdownLabel,
  DEFAULT_PRAYER_SETTINGS,
  formatPrayerClock,
  isValidPrayerSettings,
  nextPrayer,
  prayerDisplayTzOffset,
  SYRIAN_CITIES,
} from '../src/lib/prayerTimes';
import type { PrayerId } from '../src/lib/prayerTimes';

/** دقائق اليوم في منطقة زمنية بإزاحة معطاة — لاختبار لا يعتمد على توقيت الجهاز. */
function minutesInTz(date: Date, tzOffsetHours: number): number {
  const shifted = new Date(date.getTime() + tzOffsetHours * 3_600_000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes() + shifted.getUTCSeconds() / 60;
}

const DAMASCUS = { latitude: 33.5138, longitude: 36.2765 };

describe('prayer times - Damascus reference (MWL, Shafi Asr)', () => {
  // مرجع: prayertime.info لدمشق بطريقة رابطة العالم الإسلامي،
  // الأحد 2026-12-13: الفجر 06:01 الشروق 07:30 الظهر 12:30
  // العصر 15:10 المغرب 17:28 العشاء 18:52 (UTC+3).
  // التسامح ±دقيقتان لاختلاف الإحداثيات الدقيقة والتقريب.
  it('matches the published Damascus times within two minutes', () => {
    const day = computePrayerTimes(
      new Date(2026, 11, 13),
      DAMASCUS.latitude,
      DAMASCUS.longitude,
      'mwl',
      'shafi',
      3
    );
    const expected: Record<PrayerId, number> = {
      fajr: 6 * 60 + 1,
      sunrise: 7 * 60 + 30,
      dhuhr: 12 * 60 + 30,
      asr: 15 * 60 + 10,
      maghrib: 17 * 60 + 28,
      isha: 18 * 60 + 52,
    };
    for (const id of Object.keys(expected) as PrayerId[]) {
      const actual = minutesInTz(day.times[id], 3);
      expect(
        Math.abs(actual - expected[id]),
        `${id}: got ${actual.toFixed(1)} expected ~${expected[id]}`
      ).toBeLessThanOrEqual(2);
    }
  });

  it('orders the six times ascending across seasons', () => {
    for (const date of [
      new Date(2026, 0, 15),
      new Date(2026, 5, 21),
      new Date(2026, 8, 23),
      new Date(2026, 11, 21),
    ]) {
      const day = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'mwl', 'shafi', 3);
      const order: PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
      for (let i = 1; i < order.length; i++) {
        expect(day.times[order[i]].getTime()).toBeGreaterThan(day.times[order[i - 1]].getTime());
      }
    }
  });

  it('Hanafi Asr is later than Shafi Asr, other times unchanged', () => {
    const date = new Date(2026, 11, 13);
    const shafi = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'mwl', 'shafi', 3);
    const hanafi = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'mwl', 'hanafi', 3);
    expect(hanafi.times.asr.getTime()).toBeGreaterThan(shafi.times.asr.getTime() + 20 * 60_000);
    expect(hanafi.times.fajr.getTime()).toBe(shafi.times.fajr.getTime());
    expect(hanafi.times.maghrib.getTime()).toBe(shafi.times.maghrib.getTime());
  });

  it('Umm al-Qura Isha is 90 minutes after Maghrib', () => {
    const day = computePrayerTimes(new Date(2026, 11, 13), 21.4225, 39.8262, 'ummAlQura', 'shafi', 3);
    expect(day.times.isha.getTime() - day.times.maghrib.getTime()).toBe(90 * 60_000);
  });

  it('Egyptian Fajr is earlier than MWL Fajr and ISNA later', () => {
    const date = new Date(2026, 11, 13);
    const mwl = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'mwl', 'shafi', 3);
    const egypt = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'egypt', 'shafi', 3);
    const isna = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'isna', 'shafi', 3);
    expect(egypt.times.fajr.getTime()).toBeLessThan(mwl.times.fajr.getTime());
    expect(isna.times.fajr.getTime()).toBeGreaterThan(mwl.times.fajr.getTime());
  });

  it('high latitude summer still yields finite ordered times (angle-based fallback)', () => {
    const day = computePrayerTimes(new Date(2026, 5, 21), 59.33, 18.07, 'mwl', 'shafi', 2);
    for (const id of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerId[]) {
      expect(Number.isFinite(day.times[id].getTime()), id).toBe(true);
    }
    expect(day.times.fajr.getTime()).toBeLessThan(day.times.sunrise.getTime());
    expect(day.times.isha.getTime()).toBeGreaterThan(day.times.maghrib.getTime());
  });
});

describe('next prayer', () => {
  const settings = { ...DEFAULT_PRAYER_SETTINGS };
  // نبني «الآن» من أوقات محسوبة نفسها حتى لا يعتمد الاختبار على توقيت الجهاز:
  // computePrayerTimes بلا إزاحة صريحة يستخدم إزاحة الجهاز، وnextPrayer كذلك.
  const today = computePrayerTimes(
    new Date(2026, 11, 13),
    settings.latitude,
    settings.longitude,
    settings.method,
    settings.asrMadhab
  );

  it('before Fajr the next prayer is Fajr today', () => {
    const now = new Date(today.times.fajr.getTime() - 30 * 60_000);
    const next = nextPrayer(now, settings);
    expect(next.id).toBe('fajr');
    expect(next.isTomorrow).toBe(false);
  });

  it('between Dhuhr and Asr the next prayer is Asr (sunrise is not a prayer)', () => {
    const now = new Date(today.times.dhuhr.getTime() + 10 * 60_000);
    expect(nextPrayer(now, settings).id).toBe('asr');
    const afterSunrise = new Date(today.times.sunrise.getTime() + 10 * 60_000);
    expect(nextPrayer(afterSunrise, settings).id).toBe('dhuhr');
  });

  it('after Isha the next prayer is tomorrow Fajr', () => {
    const now = new Date(today.times.isha.getTime() + 60 * 60_000);
    const next = nextPrayer(now, settings);
    expect(next.id).toBe('fajr');
    expect(next.isTomorrow).toBe(true);
    expect(next.at.getTime()).toBeGreaterThan(now.getTime());
  });
});

describe('prayer settings validation', () => {
  it('accepts the default and every Syrian city', () => {
    expect(isValidPrayerSettings(DEFAULT_PRAYER_SETTINGS)).toBe(true);
    expect(SYRIAN_CITIES.length).toBeGreaterThanOrEqual(10);
    for (const city of SYRIAN_CITIES) {
      expect(city.latitude).toBeGreaterThan(32);
      expect(city.latitude).toBeLessThan(38);
      expect(city.longitude).toBeGreaterThan(35);
      expect(city.longitude).toBeLessThan(43);
    }
  });

  it('rejects malformed stored settings', () => {
    expect(isValidPrayerSettings(null)).toBe(false);
    expect(isValidPrayerSettings({ ...DEFAULT_PRAYER_SETTINGS, method: 'nope' })).toBe(false);
    expect(isValidPrayerSettings({ ...DEFAULT_PRAYER_SETTINGS, asrMadhab: 'x' })).toBe(false);
    expect(isValidPrayerSettings({ ...DEFAULT_PRAYER_SETTINGS, latitude: 999 })).toBe(false);
    expect(isValidPrayerSettings({ ...DEFAULT_PRAYER_SETTINGS, longitude: '36' })).toBe(false);
    expect(isValidPrayerSettings({ ...DEFAULT_PRAYER_SETTINGS, notificationsEnabled: 'yes' })).toBe(false);
  });
});

describe('countdown label', () => {
  it('formats hours, minutes and seconds in Arabic', () => {
    expect(countdownLabel(2 * 3_600_000 + 14 * 60_000)).toContain('ساعتين');
    expect(countdownLabel(45_000)).toContain('٤٥');
    expect(countdownLabel(60_000)).toContain('دقيقة واحدة');
    expect(countdownLabel(0)).toContain('الآن');
  });
});

describe('polar latitudes', () => {
  it('produces valid times at latitude 78 in June and December', () => {
    for (const date of [new Date(2026, 5, 21), new Date(2026, 11, 21)]) {
      const day = computePrayerTimes(date, 78, 15, 'mwl', 'shafi', 1);
      for (const id of Object.keys(day.times) as PrayerId[]) {
        expect(Number.isFinite(day.times[id].getTime()), `${date} ${id}`).toBe(true);
      }
    }
  });
});

describe('device timezone differs from city (Vegeta 2026-12-17)', () => {
  it('instants are identical whatever tz offset is passed', () => {
    const date = new Date(2026, 11, 17);
    const damascus = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'mwl', 'shafi', 3);
    const losAngeles = computePrayerTimes(date, DAMASCUS.latitude, DAMASCUS.longitude, 'mwl', 'shafi', -8);
    for (const id of Object.keys(damascus.times) as PrayerId[]) {
      expect(losAngeles.times[id].getTime(), id).toBe(damascus.times[id].getTime());
    }
    // الفجر لحظة اليوم نفسه لا الغد: قبل الظهر لا بعده بيوم.
    expect(damascus.times.fajr.getTime()).toBeLessThan(damascus.times.dhuhr.getTime());
  });

  it('after Dhuhr in Damascus the next prayer is Asr, not tomorrow Fajr', () => {
    // 10:37 UTC = 13:37 دمشق: بعد الظهر وقبل العصر، وهي لحظة
    // تقرير فيجيتا التي قالت «الفجر بعد 16 ساعة و25 دقيقة».
    const now = new Date('2026-12-17T10:37:00Z');
    const next = nextPrayer(now, { ...DEFAULT_PRAYER_SETTINGS });
    expect(next.id).toBe('asr');
    expect(next.isTomorrow).toBe(false);
    expect(next.at.getTime() - now.getTime()).toBeLessThan(2 * 3_600_000);
  });

  it('city times display in Syria time, not device time', () => {
    const settings = { ...DEFAULT_PRAYER_SETTINGS };
    expect(prayerDisplayTzOffset(settings)).toBe(3);
    expect(prayerDisplayTzOffset({ ...settings, source: 'device' as const })).toBeUndefined();
    const day = computePrayerTimes(new Date(2026, 11, 17), DAMASCUS.latitude, DAMASCUS.longitude, 'mwl', 'shafi', 3);
    expect(formatPrayerClock(day.times.fajr, 3)).toContain('ص');
    expect(formatPrayerClock(day.times.dhuhr, 3)).toContain('م');
    expect(formatPrayerClock(day.times.isha, 3)).toContain('م');
  });
});
