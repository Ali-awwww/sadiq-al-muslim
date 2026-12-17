import {
  Bell,
  BookOpen,
  Image as ImageIcon,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { fetchAyahByNumber } from '../lib/api';
import {
  loadLastAyahOfDay,
  saveLastAyahOfDay,
  staleAyahOfDayLabel,
} from '../lib/ayahOfDay';
import {
  applyLogPages,
  countUniqueCompletedPages,
  getPageLog,
} from '../lib/khatmaLog';
import {
  KHATMA_PLAN_DAYS,
  applyKhatmaPlan,
  clearKhatmaPlan,
  getKhatmaPlanStatus,
  planDailyPages,
} from '../lib/khatmaPlan';
import {
  computeJuzCompletion,
  computeReadingStreak,
  getJuzStartPages,
} from '../lib/khatmaStats';
import {
  cancelEveningNudge,
  eveningNudgeDateForToday,
  isNativePlatform,
  isValidTimeHHMM,
  scheduleEveningNudge,
  sendTestWirdNotification,
  syncSecondReminder,
  syncWirdReminder,
} from '../lib/nativeReminders';
import {
  countLabel,
  getDeterministicAyahOfDayNumber,
  getTodayDateString,
  stripLeadingBasmala,
  toArabicDigits,
} from '../lib/arabic';
import { shareAyahAsImage } from '../lib/shareImage';
import {
  countdownLabel,
  formatPrayerClock,
  nextPrayer,
  prayerDisplayTzOffset,
  PRAYER_NAMES,
} from '../lib/prayerTimes';
import type { PrayerSettings } from '../lib/prayerTimes';
import type { Ayah, KhatmaState, LastReadPosition, QuranMeta } from '../types/quran';

type ReminderNoticeKey = 'daily' | 'second' | 'evening' | 'test';
type ReminderKey = 'daily' | 'second' | 'evening';

/** صيغتا «يوم» و«صفحة» عبر countLabel المشتركة (2-2) —
 * النسختان المحليتان كانتا تكرران خلل الأعداد المركّبة. */
const daysLabel = (n: number): string =>
  countLabel(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const pagesLabel = (n: number): string =>
  countLabel(n, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة');

// نصوص موحّدة لنجاح/فشل التذكيرات الثلاثة (K13).
const reminderOnNotice = (name: string) => `تم تفعيل ${name}.`;
const reminderOffNotice = (name: string) => `تم إيقاف ${name}.`;
const reminderFailNotice = (name: string) =>
  `تعذّر تفعيل ${name} — تأكد من السماح بإذن الإشعارات.`;
const reminderOffFailNotice = (name: string) =>
  `تعذّر إيقاف ${name} — قد يصلك التذكير المجدول، حاول الإيقاف مجدداً.`;

interface KhatmaViewProps {
  khatma: KhatmaState;
  onUpdateKhatma: (updater: (prev: KhatmaState) => KhatmaState) => void;
  lastRead: LastReadPosition | null;
  onJumpToPage: (page: number, highlightAyahGlobal?: number) => void;
  isDark: boolean;
  /** الـ meta لاشتقاق بدايات الأجزاء؛ بلا meta يُستخدم جدول المصحف المدني. */
  meta?: QuranMeta | null;
  /** إعدادات المواقيت لبطاقة الصلاة القادمة (ترابط الأقسام). */
  prayerSettings?: PrayerSettings;
  onOpenDaily?: () => void;
}

export function KhatmaView({
  khatma,
  onUpdateKhatma,
  lastRead,
  onJumpToPage,
  isDark,
  meta,
  prayerSettings,
  onOpenDaily,
}: KhatmaViewProps) {
  // نبضة دقيقة لبطاقة الصلاة القادمة.
  const [prayerNow, setPrayerNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setPrayerNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const upcomingPrayer = prayerSettings
    ? nextPrayer(prayerNow, prayerSettings)
    : null;
  const [ayahOfDay, setAyahOfDay] = useState<Ayah | null>(null);
  const [ayahLoading, setAyahLoading] = useState(true);
  const [ayahError, setAyahError] = useState<string | null>(null);
  // 169: آية محفوظة تُعرض عند فشل الجلب (دون اتصال) مع وسمها.
  const [ayahStaleLabel, setAyahStaleLabel] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (isNativePlatform()) return 'native';
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });
  // إشعار مستقل لكل تذكير حتى لا يمحو أحدها رسالة الآخر (F-K2).
  const [reminderNotices, setReminderNotices] = useState<
    Partial<Record<ReminderNoticeKey, string>>
  >({});
  const setReminderNotice = (key: ReminderNoticeKey, msg: string | null) =>
    setReminderNotices((prev) => ({ ...prev, [key]: msg ?? undefined }));
  // قفل عملية لكل تذكير (الجولة ٤، 2-3): أثناء إيقاف/تفعيل/
  // إعادة جدولة معلّقة تُتجاهل نقرات التبديل وتغييرات الوقت لنفس
  // التذكير، فلا تنتهي جدولة بعد إلغاء في الطابور والواجهة
  // «موقوف» والمجدول حيّ. القفل ref للتجاهل الفوري في نفس
  // النقرة، وحالة لعرض الانشغال.
  const reminderBusyRef = useRef<Set<ReminderKey>>(new Set());
  const [reminderBusy, setReminderBusy] = useState<
    Partial<Record<ReminderKey, boolean>>
  >({});
  const runReminderOp = async (
    key: ReminderKey,
    op: () => Promise<void>
  ): Promise<void> => {
    if (reminderBusyRef.current.has(key)) return;
    reminderBusyRef.current.add(key);
    setReminderBusy((prev) => ({ ...prev, [key]: true }));
    try {
      await op();
    } finally {
      reminderBusyRef.current.delete(key);
      setReminderBusy((prev) => ({ ...prev, [key]: false }));
    }
  };
  // آخر وقت صالح لكل تذكير — يُرجع إليه عند ترك حقل وقت غير
  // مكتمل، فلا تبقى الواجهة بوقت لا يطابق المجدول.
  const lastValidReminderTimesRef = useRef<Record<ReminderKey, string>>({
    daily: isValidTimeHHMM(khatma.reminderTime) ? khatma.reminderTime : '08:00',
    second:
      khatma.reminderTime2 && isValidTimeHHMM(khatma.reminderTime2)
        ? khatma.reminderTime2
        : '20:00',
    evening:
      khatma.eveningNudgeTime && isValidTimeHHMM(khatma.eveningNudgeTime)
        ? khatma.eveningNudgeTime
        : '21:00',
  });
  // تأكيد إعادة ضبط سجل الختمة: المسح بلا رجعة فلا يحدث بنقرة واحدة.
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  // تأكيد مدمّر (الجولة ٤، 2-2): التركيز الأولي على «إلغاء»
  // الموسوم data-dialog-safe لا على «نعم، امسح السجل».
  const confirmResetDialogRef = useDialogFocus(
    confirmResetOpen,
    () => setConfirmResetOpen(false),
    { initialFocus: 'safe' }
  );
  // تذكيرات إضافية (181): قسم قابل للطي — شاشات نظيفة مرتبة.
  const [extraRemindersOpen, setExtraRemindersOpen] = useState(false);

  const today = getTodayDateString();
  const pagesReadToday = khatma.todayDate === today ? khatma.pagesReadToday : 0;
  const totalCompleted = countUniqueCompletedPages(khatma.completedPages);
  const progressPct = Math.min(100, Math.round((totalCompleted / 604) * 100));
  const remainingPages = Math.max(0, 604 - totalCompleted);
  const daysRemaining =
    khatma.dailyGoalPages > 0
      ? Math.ceil(remainingPages / khatma.dailyGoalPages)
      : remainingPages;

  const wirdStartPage = lastRead?.page ?? 1;
  const wirdEndPage = Math.min(604, wirdStartPage + Math.max(1, khatma.dailyGoalPages) - 1);

  // (1.4.17) خطة الختمة (138): المنتقي يضبط الهدف اليومي القائم؛
  // الحالة هنا عرضٌ لخطة محفوظة لا نظام هدف ثانٍ.
  const planStatus = getKhatmaPlanStatus(khatma, today);
  // (1.4.17) السلسلة وخريطة الأجزاء (140): اشتقاق من السجل
  // والصفحات المنجزة — بلا مخزن جديد وبلا تتبّع دقائق.
  const streak = computeReadingStreak(getPageLog(khatma), today);
  const juzMap = computeJuzCompletion(
    khatma.completedPages,
    getJuzStartPages(meta)
  );

  const loadAyahOfDay = useCallback(async () => {
    setAyahLoading(true);
    setAyahError(null);
    setAyahStaleLabel(null);
    try {
      const globalNum = getDeterministicAyahOfDayNumber(today);
      const res = await fetchAyahByNumber(globalNum);
      setAyahOfDay(res.data);
      saveLastAyahOfDay(res.data, today);
    } catch {
      // 169: دون اتصال — آخر آية يوم محفوظة بدل صفحة خطأ فارغة.
      const cached = loadLastAyahOfDay();
      if (cached) {
        setAyahOfDay(cached.ayah);
        setAyahStaleLabel(staleAyahOfDayLabel(cached, today));
        setAyahError(null);
      } else {
        setAyahError('تعذّر تحميل آية اليوم. تحقق من اتصالك وحاول مجدداً.');
      }
    } finally {
      setAyahLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void loadAyahOfDay();
  }, [loadAyahOfDay]);

  // 162: تسجيل من مصدر واحد — +1 أول صفحة غير مقروءة من آخر
  // قراءة فقط (لا ملء من الصفحة 1)، و−1 تحذف آخر صفحة سُجّلت.
  const handleLogPages = (delta: number) => {
    // حد أقصى 604: لا تسجيل بعد اكتمال الصفحات كلها (F-K1).
    if (delta > 0 && (pagesReadToday >= 604 || totalCompleted >= 604)) return;
    onUpdateKhatma((prev) => applyLogPages(prev, delta, today, lastRead?.page ?? 1));
  };

  // على الويب لا جدولة أصلية: «مفعّل» صادقة فقط بإذن إشعارات
  // ممنوح، وإلا فاحص App لن يطلق شيئاً والواجهة تكذب (3-9).
  const ensureWebNotificationPermission = async (): Promise<boolean> => {
    if (typeof Notification === 'undefined') {
      setNotifStatus('unsupported');
      return false;
    }
    if (Notification.permission === 'granted') return true;
    try {
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);
      return perm === 'granted';
    } catch {
      return false;
    }
  };

  const handleToggleReminder = async () => {
    setReminderNotice('daily', null);
    if (khatma.reminderEnabled) {
      const ok = await syncWirdReminder(false, khatma.reminderTime);
      if (!ok && isNativePlatform()) {
        // الإلغاء فشل: التذكير ما زال مجدولاً فلا تدّعي الواجهة إيقافه.
        setReminderNotice('daily', reminderOffFailNotice('تذكير الورد اليومي'));
        return;
      }
      onUpdateKhatma((prev) => ({ ...prev, reminderEnabled: false }));
      setReminderNotice('daily', reminderOffNotice('تذكير الورد اليومي'));
      return;
    }

    // على أندرويد: إشعارات النظام عبر الإضافة الأصلية (Web Notifications
    // غير مدعومة في WebView أصلاً)، وتُجدوَل فوراً في وقتها اليومي.
    if (isNativePlatform()) {
      const ok = await syncWirdReminder(true, khatma.reminderTime);
      if (ok) {
        onUpdateKhatma((prev) => ({ ...prev, reminderEnabled: true }));
        setReminderNotice('daily', reminderOnNotice('تذكير الورد اليومي'));
      } else {
        setReminderNotice('daily', reminderFailNotice('تذكير الورد اليومي'));
      }
      return;
    }

    if (typeof Notification === 'undefined') {
      setNotifStatus('unsupported');
      setReminderNotice('daily', 'إشعارات النظام غير مدعومة على هذا الجهاز.');
      return;
    }

    try {
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);

      if (perm === 'granted') {
        onUpdateKhatma((prev) => ({ ...prev, reminderEnabled: true }));
        setReminderNotice('daily', reminderOnNotice('تذكير الورد اليومي'));
        new Notification('صديق المسلم — تذكير الورد اليومي', {
          body: `تم تفعيل تذكير الورد اليومي (${pagesLabel(khatma.dailyGoalPages)}).`,
        });
      } else if (perm === 'denied') {
        setReminderNotice('daily', 'تم رفض إذن الإشعارات. يرجى السماح بها من إعدادات الجهاز أو التطبيق.');
      } else {
        setReminderNotice('daily', 'لم يتم منح إذن الإشعارات.');
      }
    } catch {
      setReminderNotice('daily', 'تعذّر طلب إذن الإشعارات.');
    }
  };

  // 181: وقت تذكير ثانٍ — نفس نمط التذكير اليومي (معرّف إشعار 3).
  const handleToggleSecondReminder = async () => {
    setReminderNotice('second', null);
    if (khatma.reminderEnabled2) {
      const ok = await syncSecondReminder(false, khatma.reminderTime2 ?? '20:00');
      if (!ok && isNativePlatform()) {
        setReminderNotice('second', reminderOffFailNotice('التذكير الثاني'));
        return;
      }
      onUpdateKhatma((prev) => ({ ...prev, reminderEnabled2: false }));
      setReminderNotice('second', reminderOffNotice('التذكير الثاني'));
      return;
    }
    if (isNativePlatform()) {
      const ok = await syncSecondReminder(true, khatma.reminderTime2 ?? '20:00');
      if (ok) {
        onUpdateKhatma((prev) => ({ ...prev, reminderEnabled2: true }));
        setReminderNotice('second', reminderOnNotice('التذكير الثاني'));
      } else {
        setReminderNotice('second', reminderFailNotice('التذكير الثاني'));
      }
      return;
    }
    // نسخة الويب: فاحص App.tsx يطلق التذكير الثاني عند وقته —
    // بشرط إذن الإشعارات، وإلا لا تفعيل كاذباً (3-9).
    if (!(await ensureWebNotificationPermission())) {
      setReminderNotice('second', reminderFailNotice('التذكير الثاني'));
      return;
    }
    onUpdateKhatma((prev) => ({ ...prev, reminderEnabled2: true }));
    setReminderNotice('second', reminderOnNotice('التذكير الثاني'));
  };

  // 181: تذكير الفوات المسائي — يُجدوَل لهذا اليوم فقط إن لم تُقرأ
  // أي صفحة بعد، ويُلغى فور إتمام أول صفحة (الإلغاء في App أيضاً).
  const handleToggleEveningNudge = async () => {
    setReminderNotice('evening', null);
    if (khatma.eveningNudgeEnabled) {
      const ok = await cancelEveningNudge();
      if (!ok && isNativePlatform()) {
        setReminderNotice('evening', reminderOffFailNotice('التذكير المسائي'));
        return;
      }
      onUpdateKhatma((prev) => ({ ...prev, eveningNudgeEnabled: false }));
      setReminderNotice('evening', reminderOffNotice('التذكير المسائي'));
      return;
    }
    const time = khatma.eveningNudgeTime ?? '21:00';
    // صياغة صادقة موحّدة (K17): يُجدوَل عند فتح التطبيق فقط.
    const onNotice =
      pagesReadToday > 0
        ? 'قرأت وردك اليوم — لن يصلك التذكير المسائي الليلة.'
        : `${reminderOnNotice('التذكير المسائي')} يُجدوَل عند فتح التطبيق؛ إن لم تفتحه اليوم فلن يصل.`;
    if (isNativePlatform()) {
      const ok = await scheduleEveningNudge(time, pagesReadToday);
      if (ok) {
        onUpdateKhatma((prev) => ({ ...prev, eveningNudgeEnabled: true }));
        setReminderNotice('evening', onNotice);
      } else {
        setReminderNotice('evening', reminderFailNotice('التذكير المسائي'));
      }
      return;
    }
    if (!(await ensureWebNotificationPermission())) {
      setReminderNotice('evening', reminderFailNotice('التذكير المسائي'));
      return;
    }
    onUpdateKhatma((prev) => ({ ...prev, eveningNudgeEnabled: true }));
    setReminderNotice('evening', onNotice);
  };

  // تغيير وقت تذكير (الجولة ٤، 2-3): إعادة الجدولة بنفس المعرّف
  // لا تلغي القديم قبل نجاح الجديد (nativeReminders)، ففشلها
  // يعني المجدول القديم حيّ بوقته السابق — لذلك لا تُطفأ الواجهة
  // بل يرجع الوقت المعروض للسابق مع رسالة صادقة، فتطابق الواجهة
  // المجدول فعلياً. ويمر عبر قفل العملية فلا يسبق/يلحق إيقافاً
  // معلّقاً فينتهي مجدولاً والواجهة موقوفة.
  const handleReminderTimeChange = (key: ReminderKey, next: string) => {
    void runReminderOp(key, async () => {
      const name =
        key === 'daily'
          ? 'تذكير الورد اليومي'
          : key === 'second'
            ? 'التذكير الثاني'
            : 'التذكير المسائي';
      const prevTime =
        key === 'daily'
          ? khatma.reminderTime
          : key === 'second'
            ? (khatma.reminderTime2 ?? '20:00')
            : (khatma.eveningNudgeTime ?? '21:00');
      const enabled =
        key === 'daily'
          ? khatma.reminderEnabled
          : key === 'second'
            ? khatma.reminderEnabled2
            : khatma.eveningNudgeEnabled;
      const applyTime = (time: string) =>
        onUpdateKhatma((prev) =>
          key === 'daily'
            ? { ...prev, reminderTime: time }
            : key === 'second'
              ? { ...prev, reminderTime2: time }
              : { ...prev, eveningNudgeTime: time }
        );
      applyTime(next);
      if (!enabled || !isNativePlatform()) {
        if (isValidTimeHHMM(next))
          lastValidReminderTimesRef.current[key] = next;
        return;
      }
      if (!isValidTimeHHMM(next)) {
        setReminderNotice(
          key,
          `الوقت غير مكتمل — ما زال ${name} مفعّلاً بوقته السابق.`
        );
        return;
      }
      const ok =
        key === 'daily'
          ? await syncWirdReminder(true, next)
          : key === 'second'
            ? await syncSecondReminder(true, next)
            : await scheduleEveningNudge(next, pagesReadToday);
      if (!ok) {
        applyTime(prevTime);
        setReminderNotice(
          key,
          `تعذّر تغيير الوقت — ما زال ${name} مفعّلاً بوقته السابق.`
        );
        return;
      }
      lastValidReminderTimesRef.current[key] = next;
      setReminderNotice(
        key,
        key === 'evening' &&
          (pagesReadToday > 0 || !eveningNudgeDateForToday(next))
          ? 'لن يصلك التذكير المسائي الليلة — قرأت وردك اليوم أو مرّ الوقت الجديد.'
          : null
      );
    });
  };

  // ترك حقل وقت غير مكتمل: رجوع لآخر وقت صالح يطابق المجدول.
  const handleReminderTimeBlur = (key: ReminderKey) => {
    const current =
      key === 'daily'
        ? khatma.reminderTime
        : key === 'second'
          ? (khatma.reminderTime2 ?? '20:00')
          : (khatma.eveningNudgeTime ?? '21:00');
    if (isValidTimeHHMM(current)) return;
    const fallback = lastValidReminderTimesRef.current[key];
    onUpdateKhatma((prev) =>
      key === 'daily'
        ? { ...prev, reminderTime: fallback }
        : key === 'second'
          ? { ...prev, reminderTime2: fallback }
          : { ...prev, eveningNudgeTime: fallback }
    );
  };

  const handleSendTestNotification = async () => {
    if (isNativePlatform()) {
      const ok = await sendTestWirdNotification();
      setReminderNotice(
        'test',
        ok
          ? 'سيصلك إشعار تجريبي خلال ثوانٍ.'
          : 'تعذّر إرسال الإشعار التجريبي — تأكد من إذن الإشعارات.'
      );
      return;
    }
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      setReminderNotice('test', 'الإذن غير ممنوح لإرسال الإشعارات.');
      return;
    }
    // تغذية راجعة ظاهرة كما في الأصلي (الجولة ٤، 4-15) — كان
    // نجاح الويب صامتاً، وبعض المتصفحات ترمي هنا أصلاً.
    try {
      new Notification('صديق المسلم — وردك اليومي', {
        body: `ورد اليوم: من صفحة ${toArabicDigits(wirdStartPage)} إلى صفحة ${toArabicDigits(wirdEndPage)}.`,
      });
      setReminderNotice(
        'test',
        'أُرسل إشعار تجريبي — إن لم يظهر، تحقق من إذن الإشعارات في متصفحك.'
      );
    } catch {
      setReminderNotice(
        'test',
        'تعذّر إرسال الإشعار التجريبي من هذا المتصفح.'
      );
    }
  };

  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const shareFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const showShareFeedback = (msg: string) => {
    setShareFeedback(msg);
    if (shareFeedbackTimerRef.current)
      clearTimeout(shareFeedbackTimerRef.current);
    shareFeedbackTimerRef.current = setTimeout(
      () => setShareFeedback(null),
      3000
    );
  };

  const handleShareAyahOfDay = async () => {
    if (!ayahOfDay) return;
    setSharing(true);
    setShareFeedback(null);
    try {
      // صياغة صادقة بحسب النتيجة الفعلية (الجولة ٤، 3-2): بديل
      // <a download> لا يحفظ شيئاً في WebView أندرويد، فلا ادعاء
      // «نُزّلت إلى جهازك» إلا إن أبلغت الدالة بتنزيل فعلي.
      const outcome: unknown = await shareAyahAsImage({
        ayahText: stripLeadingBasmala(
          ayahOfDay.text,
          ayahOfDay.surah?.number ?? 1,
          ayahOfDay.numberInSurah
        ),
        surahName: ayahOfDay.surah?.name ?? '',
        ayahNumber: ayahOfDay.numberInSurah,
        darkMode: isDark,
      });
      const result =
        typeof outcome === 'string'
          ? outcome
          : outcome && typeof outcome === 'object'
            ? String(
                (outcome as { result?: unknown; status?: unknown }).result ??
                  (outcome as { status?: unknown }).status ??
                  ''
              )
            : '';
      showShareFeedback(
        result === 'shared'
          ? 'فُتحت نافذة مشاركة صورة الآية.'
          : result === 'downloaded'
            ? 'نُزّلت صورة الآية إلى جهازك.'
            : result === 'cancelled'
              ? 'أُلغيت مشاركة صورة الآية — لم يُنزَّل شيء.'
              : result === 'unsupported'
                ? 'مشاركة الصور أو تنزيلها غير مدعومة على هذا الجهاز حالياً.'
                : 'جُهّزت صورة الآية — إن لم تظهر نافذة مشاركة أو تنزيل، فجهازك لا يدعمها من هنا.'
      );
    } catch {
      showShareFeedback('تعذّر تجهيز صورة الآية للمشاركة أو التنزيل.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-5 pb-8 space-y-6">
      <header className="border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold text-black dark:text-white">
          الختمة
        </h1>
      </header>

      {upcomingPrayer && onOpenDaily && (
        <button
          type="button"
          onClick={onOpenDaily}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-neutral-200 px-5 py-3 text-start dark:border-neutral-800"
        >
          <span className="text-sm font-bold text-black dark:text-white">
            الصلاة القادمة: {PRAYER_NAMES[upcomingPrayer.id]}
            {upcomingPrayer.isTomorrow ? ' غداً' : ''}
          </span>
          <span className="text-sm font-semibold text-neutral-500 tabular-nums dark:text-neutral-400">
            {formatPrayerClock(upcomingPrayer.at, prayerDisplayTzOffset(prayerSettings))} ·{' '}
            {countdownLabel(upcomingPrayer.at.getTime() - prayerNow.getTime())}
          </span>
        </button>
      )}

      {/* Ayah of the Day */}
      <section className="mushaf-page-surface rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
          <span className="font-bold text-black dark:text-white">آية اليوم</span>
          <span className="flex items-center gap-2">
            {ayahStaleLabel && (
              <span className="rounded-full border border-amber-600/50 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-400">
                {ayahStaleLabel}
              </span>
            )}
            {ayahOfDay && (
              <span>
                {ayahOfDay.surah?.name} · الآية {toArabicDigits(ayahOfDay.numberInSurah)}
              </span>
            )}
          </span>
        </div>

        {ayahLoading ? (
          <div className="flex items-center justify-center py-8 gap-2 text-xs text-neutral-500">
            <Loader2 className="h-5 w-5 animate-spin text-black dark:text-white" />
            <span role="status">جارٍ جلب آية اليوم...</span>
          </div>
        ) : ayahError ? (
          <div className="flex flex-col items-center justify-center py-6 gap-3 text-center">
            <p role="alert" className="text-xs text-neutral-600 dark:text-neutral-400">{ayahError}</p>
            <button
              type="button"
              onClick={() => void loadAyahOfDay()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-black px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-black"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        ) : ayahOfDay ? (
          <>
            <p className="font-quran text-2xl leading-[2.2] text-black dark:text-white mb-4">
              {stripLeadingBasmala(
                ayahOfDay.text,
                ayahOfDay.surah?.number ?? 1,
                ayahOfDay.numberInSurah
              )}{' '}
              <span className="text-xl">﴿{toArabicDigits(ayahOfDay.numberInSurah)}﴾</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onJumpToPage(ayahOfDay.page, ayahOfDay.number)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-black px-4 text-xs font-semibold text-white dark:bg-white dark:text-black"
              >
                <BookOpen className="h-4 w-4" />
                <span>اقرأ في المصحف (ص {toArabicDigits(ayahOfDay.page)})</span>
              </button>
              <button
                type="button"
                disabled={sharing}
                onClick={() => void handleShareAyahOfDay()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-neutral-300 px-4 text-xs font-semibold text-black hover:bg-neutral-100 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-900 disabled:opacity-50"
              >
                {sharing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImageIcon className="h-4 w-4" />
                )}
                <span>مشاركة كصورة</span>
              </button>
            </div>
            {shareFeedback && (
              <p
                role="status"
                className="mt-2 text-xs font-semibold text-black dark:text-white"
              >
                {shareFeedback}
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-6 gap-3 text-center">
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              لا آية لعرضها الآن.
            </p>
            <button
              type="button"
              onClick={() => void loadAyahOfDay()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-black px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-black"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        )}
      </section>

      {/* Khatma Progress & Daily Goal */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-black dark:text-white">تقدم الختمة</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
              {pagesLabel(totalCompleted)} من {pagesLabel(604)}
              {remainingPages === 0
                ? ' · اكتملت الختمة'
                : ` · المتبقي نحو ${daysLabel(daysRemaining)}`}
            </p>
          </div>
          <span className="text-2xl font-bold tabular-nums text-black dark:text-white">
            {toArabicDigits(progressPct)}٪
          </span>
        </div>

        {/* Monochrome progress bar */}
        <div className="h-3 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
          <div
            className="h-full rounded-full bg-black dark:bg-white transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Today's metrics & logging */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              قراءة اليوم
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xl font-bold tabular-nums text-black dark:text-white">
                {toArabicDigits(pagesReadToday)} / {pagesLabel(khatma.dailyGoalPages)}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleLogPages(-1)}
                  disabled={pagesReadToday <= 0}
                  aria-label="إنقاص صفحة"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-neutral-200 text-black disabled:opacity-35 dark:border-neutral-800 dark:text-white"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleLogPages(1)}
                  disabled={pagesReadToday >= 604 || totalCompleted >= 604}
                  aria-label="إضافة صفحة مقروءة"
                  className="flex h-11 w-11 items-center justify-center rounded-lg bg-black text-white disabled:opacity-35 dark:bg-white dark:text-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
            <label
              htmlFor="daily-goal-input"
              className="block text-xs text-neutral-500 dark:text-neutral-400"
            >
              الهدف اليومي (صفحات)
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              {[4, 10, 20].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={khatma.dailyGoalPages === preset}
                  onClick={() =>
                    onUpdateKhatma((prev) => ({ ...prev, dailyGoalPages: preset }))
                  }
                  className={`min-h-[44px] rounded-lg px-3 text-xs font-bold tabular-nums transition-colors ${
                    khatma.dailyGoalPages === preset
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
                  }`}
                >
                  {toArabicDigits(preset)}
                </button>
              ))}
              <input
                id="daily-goal-input"
                type="number"
                min={1}
                max={100}
                value={khatma.dailyGoalPages}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                  onUpdateKhatma((prev) => ({ ...prev, dailyGoalPages: val }));
                }}
                className="min-h-[40px] w-16 rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-center text-xs font-bold tabular-nums dark:border-neutral-800 dark:bg-black"
              />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              اختيار مدة في خطة الختمة أدناه يغيّر هذا الهدف، وورد اليوم
              أسفل الصفحة يُبنى عليه.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex min-h-[40px] items-center px-2 text-xs font-medium text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
          >
            إعادة ضبط سجل الختمة
          </button>
        </div>
      </section>

      {/* حوار تأكيد إعادة الضبط: المسح وحده داخل زر التأكيد. */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            ref={confirmResetDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="تأكيد إعادة ضبط سجل الختمة"
            className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-black dark:text-white">
              إعادة ضبط سجل الختمة؟
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              سيُمسح تقدم الختمة كله: الصفحات المنجزة وسجل القراءة
              وسلسلتها وخطة الختمة — وتبقى إعدادات الهدف اليومي
              والتذكيرات. هل أنت متأكد؟
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateKhatma((prev) =>
                    clearKhatmaPlan({
                      ...prev,
                      completedPages: [],
                      pageLog: [],
                      pagesReadToday: 0,
                      todayDate: today,
                    })
                  );
                  setConfirmResetOpen(false);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700"
              >
                نعم، امسح السجل
              </button>
              <button
                type="button"
                data-dialog-safe
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-neutral-300 px-4 text-sm font-bold text-black dark:border-neutral-700 dark:text-white"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* خطة الختمة بالمدة (138): المنتقي يشتق الورد اليومي من
          المتبقي ويضبط الهدف القائم — لا نظام هدف ثانٍ. */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-black dark:text-white">خطة الختمة</h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            اختر مدة فيُحسب هدفك اليومي أعلاه من الصفحات المتبقية، ويتحدّث
            ورد اليوم بناءً عليه
          </p>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {KHATMA_PLAN_DAYS.map((days) => {
            const pages = planDailyPages(remainingPages, days);
            const selected = khatma.khatmaPlanDays === days;
            return (
              <button
                key={days}
                type="button"
                aria-pressed={selected}
                disabled={pages === 0}
                onClick={() =>
                  onUpdateKhatma((prev) => applyKhatmaPlan(prev, days, today))
                }
                className={`min-h-[56px] rounded-xl px-1 py-2 text-center transition-colors disabled:opacity-50 ${
                  selected
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'border border-neutral-200 text-black dark:border-neutral-800 dark:text-white'
                }`}
              >
                <span className="block text-xs font-bold tabular-nums">
                  {daysLabel(days)}
                </span>
                <span className="mt-0.5 block text-[11px] tabular-nums opacity-70">
                  {pages > 0
                    ? `${pagesLabel(pages)}/يوم`
                    : 'لا صفحات متبقية'}
                </span>
              </button>
            );
          })}
        </div>
        {planStatus && (
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-1 text-xs text-neutral-600 dark:text-neutral-300">
            {planStatus.isComplete ? (
              <p className="font-bold text-black dark:text-white">
                اكتملت الختمة — تقبّل الله منك.
              </p>
            ) : planStatus.isOverdue ? (
              // خطة منتهية (1.6.3): لا «اليوم ٤١ من ٣٠» ولا «بقي ٠»
              // عالق — حالة صادقة واحدة: متى انتهت، وكم بقي، وما
              // الخطوة التالية (مدة جديدة أعلاه أو إلغاء الخطة).
              <>
                <p className="tabular-nums font-bold text-black dark:text-white">
                  {planStatus.daysOverdue > 0
                    ? `انتهت مدة الخطة منذ ${daysLabel(planStatus.daysOverdue)}`
                    : 'انتهت مدة الخطة اليوم'}
                  {` · بقي ${pagesLabel(604 - planStatus.actualPages)}`}
                </p>
                <p>اختر مدة جديدة أعلاه لبدء خطة جديدة، أو ألغِ الخطة.</p>
              </>
            ) : (
              <>
                <p className="tabular-nums">
                  اليوم {toArabicDigits(planStatus.daysElapsed + 1)} من{' '}
                  {toArabicDigits(planStatus.planDays)} · بقي{' '}
                  {daysLabel(planStatus.daysLeft)}
                </p>
                <p className="tabular-nums">
                  {planStatus.pagesDiff > 0
                    ? `متقدم على الخطة بـ ${pagesLabel(planStatus.pagesDiff)}`
                    : planStatus.pagesDiff < 0
                      ? `متأخر عن الخطة بـ ${pagesLabel(-planStatus.pagesDiff)}`
                      : 'على الخطة تماماً'}
                  {' · '}
                  <span className="font-bold text-black dark:text-white">
                    {`للحاق بالخطة: ${pagesLabel(planStatus.dailyNeeded)}/يوم`}
                  </span>
                </p>
              </>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => onUpdateKhatma((prev) => clearKhatmaPlan(prev))}
                className="inline-flex min-h-[40px] items-center px-2 text-xs font-medium text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
              >
                إلغاء الخطة
              </button>
            </div>
          </div>
        )}
      </section>

      {/* سلسلة القراءة وخريطة الأجزاء (140): اشتقاق من السجل
          والصفحات المنجزة — بلا دقائق (تُفصَل لبند لاحق). */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-black dark:text-white">
            خريطة الأجزاء
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {streak.current > 0
              ? `سلسلة القراءة: ${daysLabel(streak.current)} ${streak.current === 1 ? 'متتالٍ' : streak.current === 2 ? 'متتاليان' : 'متتالية'} · أطول سلسلة: ${daysLabel(streak.longest)}`
              : 'لا سلسلة بعد — اقرأ صفحة اليوم لتبدأ سلسلتك'}
          </p>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {juzMap.map((j) => {
            const label =
              j.status === 'complete'
                ? 'مكتمل'
                : j.status === 'partial'
                  ? `${toArabicDigits(j.donePages)} من ${toArabicDigits(j.totalPages)} صفحة`
                  : 'لم يبدأ';
            return (
              <button
                key={j.juz}
                type="button"
                onClick={() => onJumpToPage(j.startPage)}
                aria-label={`الجزء ${toArabicDigits(j.juz)} — ${label}`}
                className={`min-h-[56px] rounded-xl border px-1 py-2 text-center transition-colors ${
                  j.status === 'complete'
                    ? 'border-transparent bg-black text-white dark:bg-white dark:text-black'
                    : j.status === 'partial'
                      ? 'border-neutral-500 bg-neutral-100 text-black dark:border-neutral-400 dark:bg-neutral-900 dark:text-white'
                      : 'border-neutral-200 text-neutral-600 dark:border-neutral-800 dark:text-neutral-300'
                }`}
              >
                <span className="block text-xs font-bold tabular-nums">
                  الجزء {toArabicDigits(j.juz)}
                </span>
                <span
                  className={`mt-0.5 block text-[11px] tabular-nums ${
                    j.status === 'not-started' ? '' : 'opacity-70'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Wird & Notification Reminder */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-black dark:text-white">الورد اليومي</h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              من صفحة {toArabicDigits(wirdStartPage)} إلى صفحة {toArabicDigits(wirdEndPage)} (
              {pagesLabel(wirdEndPage - wirdStartPage + 1)})
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpToPage(wirdStartPage)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 text-xs font-bold text-white dark:bg-white dark:text-black"
          >
            <BookOpen className="h-4 w-4" />
            <span>اقرأ ورد اليوم (ص {toArabicDigits(wirdStartPage)})</span>
          </button>
        </div>

        <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 shrink-0 text-black dark:text-white" />
            <div>
              <div className="text-sm font-semibold text-black dark:text-white">
                تذكير الورد اليومي
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {notifStatus === 'unsupported'
                  ? 'إشعارات النظام غير مدعومة هنا'
                  : khatma.reminderEnabled
                    ? notifStatus === 'native'
                      ? 'مفعّل عبر إشعارات أندرويد'
                      : 'مفعّل بإذن الإشعارات'
                    : 'تفعيل تذكير يومي للقراءة'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="time"
              aria-label="وقت التذكير"
              value={khatma.reminderTime}
              aria-disabled={reminderBusy.daily || undefined}
              onChange={(e) =>
                handleReminderTimeChange('daily', e.target.value)
              }
              onBlur={() => handleReminderTimeBlur('daily')}
              className="min-h-[40px] rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold tabular-nums dark:border-neutral-800 dark:bg-black"
            />
            <button
              type="button"
              onClick={() => void runReminderOp('daily', handleToggleReminder)}
              aria-disabled={reminderBusy.daily || undefined}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors ${
                khatma.reminderEnabled
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'border border-neutral-300 text-black dark:border-neutral-700 dark:text-white'
              }`}
            >
              {khatma.reminderEnabled ? 'إيقاف التذكير' : 'تفعيل التذكير'}
            </button>
            {khatma.reminderEnabled && (notifStatus === 'granted' || notifStatus === 'native') && (
              <button
                type="button"
                onClick={() => void handleSendTestNotification()}
                className="min-h-[40px] rounded-xl border border-neutral-200 px-3 text-xs font-semibold dark:border-neutral-800"
              >
                تجربة الإشعار
              </button>
            )}
          </div>
        </div>

        {reminderNotices.daily && (
          <p
            role="status"
            className="text-xs text-neutral-600 dark:text-neutral-400"
          >
            {reminderNotices.daily}
          </p>
        )}
        {reminderNotices.test && (
          <p
            role="status"
            className="text-xs text-neutral-600 dark:text-neutral-400"
          >
            {reminderNotices.test}
          </p>
        )}

        {/* تذكيرات إضافية (181) — قسم قابل للطي */}
        <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4">
          <button
            type="button"
            onClick={() => setExtraRemindersOpen((v) => !v)}
            aria-expanded={extraRemindersOpen}
            className="flex min-h-[44px] w-full items-center justify-between text-sm font-semibold text-black dark:text-white"
          >
            <span className="flex items-center gap-2">
              <span>تذكيرات إضافية</span>
              {(khatma.reminderEnabled2 || khatma.eveningNudgeEnabled) && (
                <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold text-neutral-600 dark:border-neutral-700 dark:text-neutral-300">
                  مفعّل:{' '}
                  {[
                    khatma.reminderEnabled2 ? 'الثاني' : null,
                    khatma.eveningNudgeEnabled ? 'المسائي' : null,
                  ]
                    .filter(Boolean)
                    .join(' و')}
                </span>
              )}
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              {extraRemindersOpen ? 'إخفاء' : 'عرض'}
            </span>
          </button>
          {extraRemindersOpen && (
            <div className="mt-3 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-black dark:text-white">
                    وقت تذكير ثانٍ
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    تذكير يومي آخر في وقت ثانٍ، مثلاً بعد العشاء
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    aria-label="وقت التذكير الثاني"
                    value={khatma.reminderTime2 ?? '20:00'}
                    aria-disabled={reminderBusy.second || undefined}
                    onChange={(e) =>
                      handleReminderTimeChange('second', e.target.value)
                    }
                    onBlur={() => handleReminderTimeBlur('second')}
                    className="min-h-[40px] rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold tabular-nums dark:border-neutral-800 dark:bg-black"
                  />
                  <button
                    type="button"
                    onClick={() => void runReminderOp('second', handleToggleSecondReminder)}
                    aria-disabled={reminderBusy.second || undefined}
                    className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors ${
                      khatma.reminderEnabled2
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'border border-neutral-300 text-black dark:border-neutral-700 dark:text-white'
                    }`}
                  >
                    {khatma.reminderEnabled2 ? 'إيقاف التذكير الثاني' : 'تفعيل التذكير الثاني'}
                  </button>
                </div>
              </div>

              {reminderNotices.second && (
                <p
                  role="status"
                  className="text-xs text-neutral-600 dark:text-neutral-400"
                >
                  {reminderNotices.second}
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-black dark:text-white">
                    تذكير «لم تقرأ وردك بعد» مساءً
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    يُجدوَل لهذا الوقت إن لم تقرأ أي صفحة اليوم
                    {khatma.eveningNudgeEnabled && pagesReadToday > 0
                      ? ' — قرأت وردك اليوم فلا تذكير الليلة'
                      : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    aria-label="وقت تذكير الفوات المسائي"
                    value={khatma.eveningNudgeTime ?? '21:00'}
                    aria-disabled={reminderBusy.evening || undefined}
                    onChange={(e) =>
                      handleReminderTimeChange('evening', e.target.value)
                    }
                    onBlur={() => handleReminderTimeBlur('evening')}
                    className="min-h-[40px] rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold tabular-nums dark:border-neutral-800 dark:bg-black"
                  />
                  <button
                    type="button"
                    onClick={() => void runReminderOp('evening', handleToggleEveningNudge)}
                    aria-disabled={reminderBusy.evening || undefined}
                    className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors ${
                      khatma.eveningNudgeEnabled
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'border border-neutral-300 text-black dark:border-neutral-700 dark:text-white'
                    }`}
                  >
                    {khatma.eveningNudgeEnabled ? 'إيقاف التذكير المسائي' : 'تفعيل التذكير المسائي'}
                  </button>
                </div>
              </div>
              {reminderNotices.evening && (
                <p
                  role="status"
                  className="text-xs text-neutral-600 dark:text-neutral-400"
                >
                  {reminderNotices.evening}
                </p>
              )}
              <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                يُجدوَل التذكير المسائي عند فتح التطبيق؛ إن لم تفتحه اليوم
                فلن يصل.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
