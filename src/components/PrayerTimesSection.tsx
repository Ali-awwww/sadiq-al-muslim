import { Bell, BellOff, LocateFixed, MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toArabicDigits, toLatinDigits } from '../lib/arabic';
import { isNativePlatform } from '../lib/nativeReminders';
import { getDeviceLocation, syncPrayerNotifications } from '../lib/prayerNotifications';
import {
  computePrayerTimes,
  countdownLabel,
  currentPrayerId,
  formatPrayerClock,
  nextPrayer,
  prayerDisplayTzOffset,
  PRAYER_METHODS,
  PRAYER_NAMES,
  PRAYER_ORDER,
  SYRIAN_CITIES,
} from '../lib/prayerTimes';
import type {
  AsrMadhab,
  PrayerMethodId,
  PrayerSettings,
} from '../lib/prayerTimes';

interface PrayerTimesSectionProps {
  settings: PrayerSettings;
  onUpdateSettings: (updater: (prev: PrayerSettings) => PrayerSettings) => void;
}

const selectClassName =
  'min-h-[44px] w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold text-black dark:border-neutral-800 dark:bg-black dark:text-white';
const labelClassName =
  'text-xs font-bold text-neutral-500 dark:text-neutral-400';

function todayLabel(now: Date): string {
  try {
    return toArabicDigits(
      new Intl.DateTimeFormat('ar-SY', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now)
    );
  } catch {
    return '';
  }
}

export function PrayerTimesSection({
  settings,
  onUpdateSettings,
}: PrayerTimesSectionProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [customLat, setCustomLat] = useState('');
  const [customLng, setCustomLng] = useState('');
  const [togglingNotifications, setTogglingNotifications] = useState(false);

  const day = useMemo(
    () =>
      computePrayerTimes(
        now,
        settings.latitude,
        settings.longitude,
        settings.method,
        settings.asrMadhab
      ),
    [now, settings.latitude, settings.longitude, settings.method, settings.asrMadhab]
  );
  const next = useMemo(() => nextPrayer(now, settings), [now, settings]);
  const current = currentPrayerId(now, day);
  const native = isNativePlatform();

  const handleUseDeviceLocation = async () => {
    setLocating(true);
    setNotice(null);
    const location = await getDeviceLocation();
    setLocating(false);
    if (!location) {
      setNotice(
        'تعذّر تحديد موقعك — تأكد من السماح بإذن الموقع، أو اختر مدينتك من القائمة.'
      );
      return;
    }
    onUpdateSettings((prev) => ({
      ...prev,
      locationLabel: 'موقعي الحالي',
      latitude: location.latitude,
      longitude: location.longitude,
      source: 'device',
      cityId: undefined,
    }));
    setNotice('تم ضبط المواقيت على موقعك الحالي.');
  };

  const handleCityChange = (cityId: string) => {
    const city = SYRIAN_CITIES.find((c) => c.id === cityId);
    if (!city) return;
    setNotice(null);
    onUpdateSettings((prev) => ({
      ...prev,
      locationLabel: city.name,
      latitude: city.latitude,
      longitude: city.longitude,
      source: 'city',
      cityId: city.id,
    }));
  };

  const handleCustomApply = () => {
    const latitude = Number(toLatinDigits(customLat).trim());
    const longitude = Number(toLatinDigits(customLng).trim());
    if (
      !customLat.trim() ||
      !customLng.trim() ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      setNotice('أدخل إحداثيات صحيحة: خط العرض بين ‎-٩٠ و٩٠، وخط الطول بين ‎-١٨٠ و١٨٠.');
      return;
    }
    setNotice('تم ضبط المواقيت على الإحداثيات المدخلة.');
    onUpdateSettings((prev) => ({
      ...prev,
      locationLabel: 'موقع يدوي',
      latitude,
      longitude,
      source: 'custom',
      cityId: undefined,
    }));
  };

  const handleToggleNotifications = async () => {
    if (togglingNotifications) return;
    setNotice(null);
    // حارس الانشغال في المسارين (كونان 2026-12-15): الإيقاف
    // بلا حارس كان يتيح تفعيلاً يسبق اكتمال الإلغاء.
    setTogglingNotifications(true);
    if (settings.notificationsEnabled) {
      const off = { ...settings, notificationsEnabled: false };
      onUpdateSettings(() => off);
      await syncPrayerNotifications(off);
      setTogglingNotifications(false);
      setNotice('تم إيقاف تنبيه دخول وقت الصلاة.');
      return;
    }
    const on = { ...settings, notificationsEnabled: true };
    const ok = await syncPrayerNotifications(on, new Date(), true);
    setTogglingNotifications(false);
    if (!ok) {
      setNotice(
        'تعذّر تفعيل التنبيه — تأكد من السماح بإذن الإشعارات للتطبيق.'
      );
      return;
    }
    onUpdateSettings(() => on);
    setNotice('تم تفعيل تنبيه دخول وقت الصلاة.');
  };

  return (
    <div className="space-y-4">
      {/* الصلاة القادمة */}
      <section
        aria-label="الصلاة القادمة"
        className="rounded-2xl bg-black p-5 text-white dark:bg-white dark:text-black"
      >
        <p className="text-xs font-bold opacity-70">
          {todayLabel(now)} · {settings.locationLabel}
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl font-bold">
            {PRAYER_NAMES[next.id]}
            {next.isTomorrow ? ' غداً' : ''}
          </h2>
          <p className="text-3xl font-bold tabular-nums">
            {formatPrayerClock(next.at, prayerDisplayTzOffset(settings))}
          </p>
        </div>
        <p className="mt-1 text-sm font-semibold opacity-80" aria-live="off">
          {countdownLabel(next.at.getTime() - now.getTime())}
        </p>
      </section>

      {/* جدول اليوم */}
      <section
        aria-label="مواقيت اليوم"
        className="overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800"
      >
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {PRAYER_ORDER.map((id) => {
            const isNext = !next.isTomorrow && next.id === id;
            const isCurrent = current === id && !isNext;
            const passed = day.times[id].getTime() <= now.getTime() && !isCurrent;
            return (
              <li
                key={id}
                aria-current={isNext ? 'true' : undefined}
                className={`flex min-h-[52px] items-center justify-between px-5 py-3 ${
                  isNext
                    ? 'bg-neutral-100 font-bold dark:bg-neutral-900'
                    : passed
                      ? 'text-neutral-400 dark:text-neutral-600'
                      : ''
                }`}
              >
                <span className="flex items-center gap-2 text-base font-semibold">
                  {PRAYER_NAMES[id]}
                  {isNext && (
                    <span className="rounded-full bg-black px-2 py-0.5 text-[0.625rem] font-bold text-white dark:bg-white dark:text-black">
                      القادمة
                    </span>
                  )}
                  {isCurrent && (
                    <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[0.625rem] font-bold dark:border-neutral-700">
                      وقتها الآن
                    </span>
                  )}
                </span>
                <span className="text-lg font-bold tabular-nums">
                  {formatPrayerClock(day.times[id], prayerDisplayTzOffset(settings))}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <p className="px-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
        تُحسب المواقيت داخل التطبيق دون اتصال
        {settings.source === 'city'
          ? '، وتُعرض بتوقيت المدينة المختارة ولو اختلف توقيت جهازك'
          : '، وتُعرض بتوقيت جهازك'}
        . قد يختلف مسجد حيّك بدقيقة — اتبع مسجدك عند الاختلاف.
      </p>

      {/* إعدادات المواقيت */}
      <section
        aria-label="إعدادات المواقيت"
        className="space-y-5 rounded-2xl border border-neutral-200 p-5 dark:border-neutral-800"
      >
        <h2 className="text-sm font-bold text-black dark:text-white">
          إعدادات المواقيت
        </h2>

        <div className="space-y-2">
          <span className={labelClassName}>الموقع</span>
          <p className="flex items-center gap-1.5 text-sm font-bold text-black dark:text-white">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden />
            {settings.locationLabel}
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              ({toArabicDigits(settings.latitude.toFixed(4))}،{' '}
              {toArabicDigits(settings.longitude.toFixed(4))})
            </span>
          </p>
          <button
            type="button"
            onClick={() => void handleUseDeviceLocation()}
            disabled={locating}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-black px-4 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-black"
          >
            <LocateFixed className="h-4 w-4" aria-hidden />
            {locating ? 'جارٍ تحديد موقعك…' : 'استخدم موقعي الحالي'}
          </button>
          <label className="block space-y-1.5">
            <span className={labelClassName}>أو اختر مدينة سورية</span>
            <select
              aria-label="اختر مدينة سورية"
              className={selectClassName}
              value={settings.source === 'city' ? (settings.cityId ?? '') : ''}
              onChange={(e) => handleCityChange(e.target.value)}
            >
              <option value="" disabled>
                اختر مدينة…
              </option>
              {SYRIAN_CITIES.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1.5">
            <span className={labelClassName}>أو أدخل الإحداثيات بنفسك</span>
            <div className="flex gap-2">
              <input
                aria-label="خط العرض"
                inputMode="decimal"
                dir="ltr"
                placeholder="33.5138"
                value={customLat}
                onChange={(e) => setCustomLat(e.target.value)}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold text-black dark:border-neutral-800 dark:bg-black dark:text-white"
              />
              <input
                aria-label="خط الطول"
                inputMode="decimal"
                dir="ltr"
                placeholder="36.2765"
                value={customLng}
                onChange={(e) => setCustomLng(e.target.value)}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold text-black dark:border-neutral-800 dark:bg-black dark:text-white"
              />
              <button
                type="button"
                onClick={handleCustomApply}
                className="min-h-[44px] shrink-0 rounded-xl border border-neutral-300 px-4 text-sm font-bold text-black dark:border-neutral-700 dark:text-white"
              >
                تطبيق
              </button>
            </div>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className={labelClassName}>طريقة الحساب</span>
          <select
            aria-label="طريقة الحساب"
            className={selectClassName}
            value={settings.method}
            onChange={(e) =>
              onUpdateSettings((prev) => ({
                ...prev,
                method: e.target.value as PrayerMethodId,
              }))
            }
          >
            {(
              Object.entries(PRAYER_METHODS) as Array<
                [PrayerMethodId, { label: string }]
              >
            ).map(([id, method]) => (
              <option key={id} value={id}>
                {method.label}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-1.5">
          <span className={labelClassName}>وقت العصر</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="وقت العصر">
            {(
              [
                ['shafi', 'الجمهور (شافعي)'],
                ['hanafi', 'حنفي'],
              ] as Array<[AsrMadhab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={settings.asrMadhab === id}
                onClick={() =>
                  onUpdateSettings((prev) => ({ ...prev, asrMadhab: id }))
                }
                className={`min-h-[44px] rounded-xl px-3 text-sm font-bold transition-colors ${
                  settings.asrMadhab === id
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'border border-neutral-200 text-neutral-600 dark:border-neutral-800 dark:text-neutral-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={settings.notificationsEnabled}
            disabled={!native || togglingNotifications}
            onClick={() => void handleToggleNotifications()}
            className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 px-4 text-sm font-bold text-black disabled:opacity-50 dark:border-neutral-800 dark:text-white"
          >
            <span className="flex items-center gap-2">
              {settings.notificationsEnabled ? (
                <Bell className="h-4 w-4" aria-hidden />
              ) : (
                <BellOff className="h-4 w-4" aria-hidden />
              )}
              تنبيه عند دخول وقت الصلاة
            </span>
            <span
              aria-hidden
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.notificationsEnabled
                  ? 'bg-black dark:bg-white'
                  : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all dark:bg-black ${
                  settings.notificationsEnabled ? 'inset-inline-end-0.5' : 'inset-inline-start-0.5'
                }`}
                style={
                  settings.notificationsEnabled
                    ? { insetInlineEnd: '2px' }
                    : { insetInlineStart: '2px' }
                }
              />
            </span>
          </button>
          <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            {native
              ? 'يُجدوَل التنبيه لسبعة أيام ويتجدد كلما فتحت التطبيق.'
              : 'التنبيه يعمل في تطبيق أندرويد، لا في نسخة الويب.'}
          </p>
        </div>

        {notice && (
          <p
            role="status"
            className="rounded-xl bg-neutral-100 px-4 py-3 text-sm font-semibold text-black dark:bg-neutral-900 dark:text-white"
          >
            {notice}
          </p>
        )}
      </section>
    </div>
  );
}
