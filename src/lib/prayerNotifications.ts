/**
 * تنبيه دخول وقت الصلاة + موقع الجهاز.
 *
 * التنبيهات عبر Capacitor LocalNotifications بنفس نمط
 * nativeReminders.ts (وصول ديناميكي عبر window.Capacitor حتى
 * لا تُضمَّن شيفرة الإضافة في حزمة الويب). تُجدوَل الصلوات
 * الخمس لسبعة أيام قادمة بأوقاتها الدقيقة وتتجدد عند كل فتح
 * للتطبيق وعند كل تغيير في الإعدادات — حدّ صريح: إن لم
 * يُفتح التطبيق أسبوعاً كاملاً توقفت التنبيهات حتى الفتحة
 * التالية. المعرّفات 101–135 بعيدة عن تذكيرات الورد (1–4).
 *
 * موقع الجهاز عبر إضافة Capacitor Geolocation في أندرويد
 * وnavigator.geolocation في الويب؛ الإحداثيات تُحفظ محلياً
 * فقط ولا تغادر الجهاز.
 */
import { isNativePlatform } from './nativeReminders';
import {
  computePrayerTimes,
  formatPrayerClock,
  prayerDisplayTzOffset,
  PRAYER_NAMES,
} from './prayerTimes';
import type { ObligatoryPrayerId, PrayerSettings } from './prayerTimes';

interface LocalNotificationsPlugin {
  cancel(options: { notifications: Array<{ id: number }> }): Promise<void>;
  checkPermissions(): Promise<{ display: string }>;
  requestPermissions(): Promise<{ display: string }>;
  schedule(options: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule?: { at?: Date; allowWhileIdle?: boolean };
    }>;
  }): Promise<void>;
}

interface GeolocationPlugin {
  requestPermissions(): Promise<{ location: string; coarseLocation?: string }>;
  getCurrentPosition(options?: {
    enableHighAccuracy?: boolean;
    timeout?: number;
    maximumAge?: number;
  }): Promise<{ coords: { latitude: number; longitude: number } }>;
}

function getPlugin<T>(name: string): T | null {
  const c = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: Record<string, unknown>;
      };
    }
  ).Capacitor;
  return c && typeof c.isNativePlatform === 'function' && c.isNativePlatform()
    ? ((c.Plugins?.[name] as T | undefined) ?? null)
    : null;
}

export const PRAYER_NOTIFICATION_BASE_ID = 101;
export const PRAYER_NOTIFICATION_DAYS = 7;
const OBLIGATORY: ObligatoryPrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ALL_IDS = Array.from(
  { length: PRAYER_NOTIFICATION_DAYS * OBLIGATORY.length },
  (_, i) => PRAYER_NOTIFICATION_BASE_ID + i
);

/**
 * يزامن تنبيهات الصلاة مع الإعدادات: تفعيلاً يجدول سبعة أيام
 * قادمة، وإيقافاً يلغي الكل. يرجع true عند النجاح، وfalse
 * عند رفض الإذن أو غياب الإضافة (الويب) أو أي فشل — فتعرض
 * الواجهة الحقيقة ولا تدّعي تنبيهاً غير موجود.
 */
// تسلسل ضد سباق المفتاح (كونان 2026-12-15): إيقاف ثم تفعيل
// سريعاً كان يتيح للإلغاء المتأخر أن يدهس الجدولة الجديدة.
let prayerSyncQueue: Promise<unknown> | null = null;

export function syncPrayerNotifications(
  settings: PrayerSettings,
  now: Date = new Date(),
  requestPermission = false
): Promise<boolean> {
  const op = () => syncPrayerNotificationsNow(settings, now, requestPermission);
  let run: Promise<boolean>;
  if (prayerSyncQueue === null) {
    try {
      run = Promise.resolve(op());
    } catch (err) {
      run = Promise.reject(err);
    }
  } else {
    run = prayerSyncQueue.then(op, op);
  }
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  prayerSyncQueue = tail;
  void tail.then(() => {
    if (prayerSyncQueue === tail) prayerSyncQueue = null;
  });
  return run;
}

async function syncPrayerNotificationsNow(
  settings: PrayerSettings,
  now: Date = new Date(),
  requestPermission = false
): Promise<boolean> {
  const ln = getPlugin<LocalNotificationsPlugin>('LocalNotifications');
  if (!ln) return false;
  try {
    if (!settings.notificationsEnabled) {
      await ln.cancel({ notifications: ALL_IDS.map((id) => ({ id })) });
      return true;
    }
    // الإذن يُطلب صراحة عند تفعيل المفتاح فقط؛ المزامنة عند
    // فتح التطبيق تكتفي بفحصه فلا تفاجئ المستخدم بمطالبة.
    const permission = requestPermission
      ? await ln.requestPermissions()
      : await ln.checkPermissions();
    if (permission.display !== 'granted') return false;

    const toSchedule: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle: boolean };
    }> = [];
    const scheduledIds = new Set<number>();
    for (let dayOffset = 0; dayOffset < PRAYER_NOTIFICATION_DAYS; dayOffset++) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + dayOffset
      );
      const day = computePrayerTimes(
        date,
        settings.latitude,
        settings.longitude,
        settings.method,
        settings.asrMadhab
      );
      OBLIGATORY.forEach((prayerId, index) => {
        const at = day.times[prayerId];
        const id = PRAYER_NOTIFICATION_BASE_ID + dayOffset * OBLIGATORY.length + index;
        if (!Number.isFinite(at.getTime()) || at.getTime() <= now.getTime()) return;
        scheduledIds.add(id);
        toSchedule.push({
          id,
          title: `حان وقت صلاة ${PRAYER_NAMES[prayerId]}`,
          body: `${PRAYER_NAMES[prayerId]} — ${formatPrayerClock(at, prayerDisplayTzOffset(settings))} (${settings.locationLabel})`,
          schedule: { at, allowWhileIdle: true },
        });
      });
    }
    // إلغاء المعرّفات التي لم تعد مجدولة (أوقات مضت اليوم أو
    // إعدادات تغيّرت) حتى لا يصل تنبيه بوقت قديم، ثم جدولة
    // الجديد — الجدولة بنفس المعرّف تستبدل القديم.
    const staleIds = ALL_IDS.filter((id) => !scheduledIds.has(id));
    if (staleIds.length > 0) {
      await ln.cancel({ notifications: staleIds.map((id) => ({ id })) });
    }
    if (toSchedule.length > 0) {
      await ln.schedule({ notifications: toSchedule });
    }
    return true;
  } catch {
    return false;
  }
}

export interface DeviceLocation {
  latitude: number;
  longitude: number;
}

/**
 * موقع الجهاز الحالي، أو null عند رفض الإذن/الفشل/المهلة.
 * في أندرويد عبر إضافة Geolocation (تطلب الإذن بنفسها)، وفي
 * الويب عبر navigator.geolocation.
 */
export async function getDeviceLocation(): Promise<DeviceLocation | null> {
  if (isNativePlatform()) {
    const geo = getPlugin<GeolocationPlugin>('Geolocation');
    if (!geo) return null;
    try {
      const permission = await geo.requestPermissions();
      if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
        return null;
      }
      const position = await geo.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 60000,
      });
      const { latitude, longitude } = position.coords;
      return Number.isFinite(latitude) && Number.isFinite(longitude)
        ? { latitude, longitude }
        : null;
    } catch {
      return null;
    }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  });
}
