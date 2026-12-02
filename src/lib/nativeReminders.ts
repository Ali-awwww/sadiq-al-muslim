// تذكير يومي بالورد عبر إشعارات أندرويد المحلية (Capacitor LocalNotifications).
// يعمل فقط داخل تطبيق أندرويد، ولا يغيّر شيئاً في نسخة الويب.
// يقرأ إعداد تذكير الختمة المحفوظ في localStorage تحت المفتاح نفسه
// الذي تكتبه App.tsx ('sadiq_khatma_v1') وبالشكل المسطّح نفسه
// {reminderEnabled, reminderTime}، ويجدول إشعاراً يومياً متكرراً
// في الوقت الذي اختاره المستخدم، أو يلغيه عند تعطيل التذكير.
// يُستدعى عند كل تشغيل للتطبيق، وفي كل مرة يغيّر فيها المستخدم
// إعداد التذكير، فيُحدَّث التذكير المجدول فوراً.
// ملاحظة: حزمة @capacitor/local-notifications مثبّتة في package.json
// ويعيد سير عمل الإصدار تثبيتها في كل تشغيل؛ الوصول إليها هنا ديناميكي
// عبر window.Capacitor عمداً حتى لا تُضمَّن شيفرة الإضافة الأصلية
// في حزمة الويب، لا لأنها غير مثبّتة.

interface LocalNotificationsPlugin {
  getPending(): Promise<{ notifications: Array<{ id: number }> }>;
  cancel(options: { notifications: Array<{ id: number }> }): Promise<void>;
  requestPermissions(): Promise<{ display: string }>;
  schedule(options: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule?: {
        on?: { hour: number; minute: number };
        at?: Date;
        every?: string;
        allowWhileIdle?: boolean;
      };
    }>;
  }): Promise<void>;
}

const getLN = (): LocalNotificationsPlugin | null => {
  const c = (window as unknown as { Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: { LocalNotifications?: LocalNotificationsPlugin };
  } }).Capacitor;
  return c && typeof c.isNativePlatform === 'function' && c.isNativePlatform()
    ? (c.Plugins?.LocalNotifications ?? null)
    : null;
};

/** هل يعمل التطبيق داخل غلاف أندرويد الأصلي (Capacitor)؟ */
export function isNativePlatform(): boolean {
  const c = (window as unknown as { Capacitor?: {
    isNativePlatform?: () => boolean;
  } }).Capacitor;
  return Boolean(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform());
}

const NOTIFICATION_ID = 1;
const TEST_NOTIFICATION_ID = 2;
const STORAGE_KEY = 'sadiq_khatma_v1';

interface KhatmaReminderState {
  reminderEnabled?: boolean;
  reminderTime?: string;
}

export async function syncWirdReminderFromStorage(): Promise<void> {
  if (!getLN()) return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const state = JSON.parse(raw) as KhatmaReminderState;
    const enabled = state.reminderEnabled === true;
    const time = state.reminderTime ?? '08:00';
    await syncWirdReminder(enabled, time);
  } catch {
    // التذكير ميزة إضافية؛ تجاهل الأخطاء حتى لا يمنع تشغيل التطبيق
  }
}

/**
 * يجدول التذكير اليومي أو يلغيه حسب `enabled`.
 * يرجع true عند نجاح الجدولة/الإلغاء، و false عند رفض الإذن
 * أو غياب الإضافة الأصلية أو أي فشل آخر.
 */
export async function syncWirdReminder(enabled: boolean, time: string): Promise<boolean> {
  const ln = getLN();
  if (!ln) return false;
  try {
    const pending = await ln.getPending();
    if (pending.notifications.some((n: { id: number }) => n.id === NOTIFICATION_ID)) {
      await ln.cancel({ notifications: [{ id: NOTIFICATION_ID }] });
    }
    if (!enabled) return true;
    const [hour, minute] = time.split(':').map((v) => Number(v) || 0);
    const permission = await ln.requestPermissions();
    if (permission.display !== 'granted') return false;
    await ln.schedule({
      notifications: [
        {
          id: NOTIFICATION_ID,
          title: 'صديق المسلم',
          body: 'حان وقت وردك اليومي من القرآن الكريم',
          schedule: {
            on: { hour, minute },
            every: 'day',
            allowWhileIdle: true,
          },
        },
      ],
    });
    return true;
  } catch {
    // تجاهل أخطاء الإشعارات
    return false;
  }
}

/** إشعار تجريبي فوري (بعد ثانيتين) للتحقق من أن الإشعارات تعمل على الجهاز. */
export async function sendTestWirdNotification(): Promise<boolean> {
  const ln = getLN();
  if (!ln) return false;
  try {
    const permission = await ln.requestPermissions();
    if (permission.display !== 'granted') return false;
    await ln.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title: 'صديق المسلم — وردك اليومي',
          body: 'هذا إشعار تجريبي لتذكير الورد اليومي.',
          schedule: {
            at: new Date(Date.now() + 2000),
            allowWhileIdle: true,
          },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
