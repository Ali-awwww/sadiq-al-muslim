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

import { toArabicDigits } from './arabic';

/**
 * نص تذكير الورد الموحّد (3-9): مصدر واحد لنسختي الويب
 * (App.tsx) والأندرويد (هنا)، ورقم الصفحة بأرقام عربية في
 * الاثنين. في الأندرويد يُقرأ رقم الصفحة من آخر قراءة محفوظة
 * لحظة الجدولة، ويُحدَّث عند كل تشغيل للتطبيق.
 */
export function wirdReminderText(page: number): { title: string; body: string } {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  return {
    title: 'صديق المسلم — حان وقت وردك اليومي',
    body: `ابدأ قراءة وردك اليومي من الصفحة ${toArabicDigits(safePage)}.`,
  };
}

/** صفحة آخر قراءة محفوظة (sadiq_last_read_v1) أو ١ عند غيابها. */
function lastReadPageFromStorage(): number {
  try {
    const raw = window.localStorage.getItem('sadiq_last_read_v1');
    if (!raw) return 1;
    const page = (JSON.parse(raw) as { page?: unknown }).page;
    return typeof page === 'number' && Number.isFinite(page) && page >= 1
      ? Math.floor(page)
      : 1;
  } catch {
    return 1;
  }
}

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
/** معرّف وقت التذكير الثاني (181): 1 للتذكير اليومي، 2 للتجريبي. */
export const SECOND_REMINDER_NOTIFICATION_ID = 3;
/** معرّف تذكير الفوات المسائي «لم تقرأ وردك بعد» (181). */
export const EVENING_NUDGE_NOTIFICATION_ID = 4;
const STORAGE_KEY = 'sadiq_khatma_v1';

interface KhatmaReminderState {
  pagesReadToday?: number;
  todayDate?: string;
  reminderEnabled?: boolean;
  reminderTime?: string;
  reminderEnabled2?: boolean;
  reminderTime2?: string;
  eveningNudgeEnabled?: boolean;
  eveningNudgeTime?: string;
}

/**
 * هل يُجدوَل تذكير الفوات المسائي؟ (181، قرار المنسق): «قُرئ الورد»
 * تعني أي صفحة أُتممت اليوم (pagesReadToday > 0) — لا بلوغ الهدف
 * كاملاً. إن قُرئت أي صفحة فلا نudge.
 */
export function shouldScheduleEveningNudge(pagesReadToday: number): boolean {
  return !(Number.isFinite(pagesReadToday) && pagesReadToday > 0);
}

/**
 * لحظة تذكير الفوات لهذا اليوم (HH:MM): تاريخ اليوم بالوقت
 * المحدد، أو null إن مرّ الوقت أصلاً (لا جدولة للماضي).
 */
export function eveningNudgeDateForToday(
  time: string,
  now: Date = new Date()
): Date | null {
  const [hour, minute] = time.split(':').map((v) => Number(v) || 0);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  if (!Number.isFinite(minute) || minute < 0 || minute > 59) return null;
  const at = new Date(now);
  at.setHours(hour, minute, 0, 0);
  return at.getTime() > now.getTime() ? at : null;
}

/** يتحقق من وقت HH:MM صالح. */
export function isValidTimeHHMM(time: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(time.trim());
}

/**
 * تسلسل داخلي ضد التبديل السريع (الجولة ٣، 3-9): كل عمليات
 * الجدولة/الإلغاء تمر في طابور واحد بالترتيب الذي طُلبت به، فلا
 * يتجاوز إلغاءٌ جدولةً سابقة ولا تصل جدولة قديمة بعد أحدث منها
 * فتُحيي وقتاً غيّره المستخدم. لا يُستدعى الطابور متداخلاً أبداً
 * (الداخليات لا تنادي العموميات).
 */
let reminderQueue: Promise<unknown> | null = null;

function enqueueReminderOp<T>(op: () => Promise<T>): Promise<T> {
  // الطابور خامل: تبدأ العملية فوراً لا في مهمة دقيقة لاحقة —
  // تأجيل بدء إلغاء معلّق كان يترك نافذة يبدو فيها الإيقاف
  // لم يبدأ أصلاً (إصلاح فشل CI الجولة ٤). الترتيب محفوظ:
  // أي عملية تالية تنتظر ذيل الحالية كما قبل.
  let run: Promise<T>;
  if (reminderQueue === null) {
    try {
      run = Promise.resolve(op());
    } catch (err) {
      run = Promise.reject(err);
    }
  } else {
    run = reminderQueue.then(op, op);
  }
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  reminderQueue = tail;
  void tail.then(() => {
    if (reminderQueue === tail) reminderQueue = null;
  });
  return run;
}

/**
 * جدولة يومية بمعرّف ثابت دون إلغاء القديم أولاً (3-9): الإذن
 * يُطلب والجدولة تتم بنفس المعرّف — إضافة LocalNotifications
 * تستبدل المجدول ذا المعرّف نفسه — فلا يبقى المستخدم بلا تذكير
 * إن رُفض الإذن أو فشلت الجدولة، ويبقى القديم عاملاً بصدق مع
 * إرجاع false لتعرض الواجهة التحذير. الإلغاء الصريح وحده يمسّ
 * المجدول، ولا يحدث إلا عند التعطيل.
 */
async function syncDailyReminder(
  id: number,
  enabled: boolean,
  time: string
): Promise<boolean> {
  const ln = getLN();
  if (!ln) return false;
  try {
    if (!enabled) {
      await ln.cancel({ notifications: [{ id }] });
      return true;
    }
    if (!isValidTimeHHMM(time)) return false;
    const [hour, minute] = time.split(':').map((v) => Number(v) || 0);
    const permission = await ln.requestPermissions();
    if (permission.display !== 'granted') return false;
    await ln.schedule({
      notifications: [
        {
          id,
          ...wirdReminderText(lastReadPageFromStorage()),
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
    // تجاهل أخطاء الإشعارات — والمجدول القديم لم يُمسّ.
    return false;
  }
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
    await syncSecondReminder(
      state.reminderEnabled2 === true,
      state.reminderTime2 ?? '20:00'
    );
    // (كونان 1.6.2) المسائي يُزامَن أيضاً: معطّلاً يُلغى معرّف ٤
    // صراحة (استيراد نسخة معطّلة فوق مجدول قائم)، ومفعّلاً
    // يُجدوَل إن لم تُقرأ صفحة اليوم.
    if (state.eveningNudgeEnabled === true) {
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const pagesToday =
        state.todayDate === todayKey && typeof state.pagesReadToday === 'number'
          ? state.pagesReadToday
          : 0;
      await scheduleEveningNudge(state.eveningNudgeTime ?? '21:00', pagesToday);
    } else {
      await cancelEveningNudge();
    }
  } catch {
    // التذكير ميزة إضافية؛ تجاهل الأخطاء حتى لا يمنع تشغيل التطبيق
  }
}

/**
 * يجدول التذكير اليومي أو يلغيه حسب `enabled`.
 * يرجع true عند نجاح الجدولة/الإلغاء، و false عند رفض الإذن
 * أو غياب الإضافة الأصلية أو أي فشل آخر — وعند الفشل يبقى
 * المجدول السابق كما هو (3-9).
 */
export function syncWirdReminder(enabled: boolean, time: string): Promise<boolean> {
  return enqueueReminderOp(() => syncDailyReminder(NOTIFICATION_ID, enabled, time));
}

/** إشعار تجريبي فوري (بعد ثانيتين) للتحقق من أن الإشعارات تعمل على الجهاز. */
export function sendTestWirdNotification(): Promise<boolean> {
  return enqueueReminderOp(async () => {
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
  });
}

/**
 * وقت تذكير ثانٍ (181): نفس نمط التذكير اليومي تماماً، بمعرّف
 * إشعار مستقل (3) وحقلي إعدادات مستقلين. يُجدوَل يومياً متكرراً
 * أو يُلغى حسب `enabled`.
 */
export function syncSecondReminder(
  enabled: boolean,
  time: string
): Promise<boolean> {
  return enqueueReminderOp(() =>
    syncDailyReminder(SECOND_REMINDER_NOTIFICATION_ID, enabled, time)
  );
}

/**
 * تذكير الفوات المسائي «لم تقرأ وردك بعد» (181): يُجدوَل مرة واحدة
 * لهذا اليوم فقط عند فتح التطبيق (أو عند التذكير الصباحي)
 * إن لم تُقرأ أي صفحة اليوم بعد.
 *
 * الجولة ٣ (3-9): إن قُرئ الورد أو مرّ وقت اليوم (ومنها تغيير
 * الوقت إلى وقت مضى) يُلغى أي مجدول سابق بصدق بدل بقائه ليصل في
 * الوقت القديم، والإرجاع يعكس نجاح الإلغاء فعلاً. وعند الجدولة
 * لا يُلغى القديم قبل نجاح الجديد (نفس المعرّف يستبدله).
 *
 * حدّ أصيل موثّق: إن لم يُفتح التطبيق إطلاقاً في ذلك اليوم، لا
 * يُجدوَل التذكير أصلاً — لا آلية داخل التطبيق تستطيع تقييم
 * الشرط دون تشغيله.
 */
export function scheduleEveningNudge(
  time: string,
  pagesReadToday: number,
  now: Date = new Date()
): Promise<boolean> {
  return enqueueReminderOp(async () => {
    const ln = getLN();
    if (!ln) return false;
    const at = shouldScheduleEveningNudge(pagesReadToday)
      ? eveningNudgeDateForToday(time, now)
      : null;
    try {
      if (!at) {
        // لا تذكير اليوم: ألغِ المجدول القديم إن وُجد (وقت مضى/
        // ورد مقروء) حتى لا يصل في وقت لم يعد مختاراً.
        await ln.cancel({
          notifications: [{ id: EVENING_NUDGE_NOTIFICATION_ID }],
        });
        return true;
      }
      const permission = await ln.requestPermissions();
      if (permission.display !== 'granted') return false;
      await ln.schedule({
        notifications: [
          {
            id: EVENING_NUDGE_NOTIFICATION_ID,
            title: 'صديق المسلم — لم تقرأ وردك بعد',
            body: 'لم تُكمل وردك اليوم بعد — صفحة واحدة تكفي لتبدأ.',
            schedule: { at, allowWhileIdle: true },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  });
}

/** يلغي تذكير الفوات المسائي — يُستدعى فور إتمام أي صفحة اليوم. */
export function cancelEveningNudge(): Promise<boolean> {
  return enqueueReminderOp(async () => {
    const ln = getLN();
    if (!ln) return false;
    try {
      await ln.cancel({
        notifications: [{ id: EVENING_NUDGE_NOTIFICATION_ID }],
      });
      return true;
    } catch {
      return false;
    }
  });
}
