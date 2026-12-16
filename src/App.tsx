import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomTabBar } from './components/BottomTabBar';
import { DailyView } from './components/DailyView';
import { KhatmaView } from './components/KhatmaView';
import { MiniPlayer } from './components/MiniPlayer';
import { MushafReader } from './components/MushafReader';
import { OnboardingWizard } from './components/OnboardingWizard';
import { RecitersView } from './components/RecitersView';
import { SettingsView } from './components/SettingsView';
import { UnderstandingView } from './components/UnderstandingView';
import { UpdateInstallButton } from './components/UpdateInstallButton';
import { AudioProvider } from './context/AudioContext';
import { notifyStorageSaveFailed, useLocalStorage } from './hooks/useLocalStorage';
import { fetchAllowedReciters, fetchQuranMeta } from './lib/api';
import { getTodayDateString, userErrorMessage } from './lib/arabic';
import { resolveSettingsQuranFont } from './lib/quranFonts';
import { markPageCompleted, unmarkPageCompleted } from './lib/khatmaLog';
import { isValidPageZoom } from './lib/mushafLayout';
import {
  cancelEveningNudge,
  isNativePlatform,
  scheduleEveningNudge,
  syncWirdReminder,
  wirdReminderText,
} from './lib/nativeReminders';
import { isOnboardingDone, ONBOARDING_DONE_KEY } from './lib/onboarding';
import {
  emptyAdhkarProgress,
  isValidAdhkarProgress,
} from './lib/adhkar';
import type { AdhkarProgress } from './lib/adhkar';
import { syncPrayerNotifications } from './lib/prayerNotifications';
import {
  DEFAULT_PRAYER_SETTINGS,
  isValidPrayerSettings,
} from './lib/prayerTimes';
import type { PrayerSettings } from './lib/prayerTimes';
import { checkUpdateForLaunch, dismissUpdateForToday, getUpdateSummary } from './lib/updateCheck';
import type { UpdateInfo } from './lib/updateCheck';
import type {
  AppSettings,
  AppTab,
  BookmarkItem,
  KhatmaState,
  LastReadPosition,
  QuranMeta,
  Reciter, ThemeMode } from './types/quran';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  fontSize: 34,
  defaultReciterId: 112,
  tajweedEnabled: false,
  tafsirBookId: 14,
  tafsirFontSize: 19,
  // لا quranFontId هنا عمداً: غيابه يعني أن المستخدم لم يختر
  // خطاً بنفسه فيسري الافتراضي الحالي (DigitalKhatt New
  // Madina) دون أن يُكتب في إعداداته كأنه اختيار صريح.
};

const DEFAULT_KHATMA: KhatmaState = {
  dailyGoalPages: 4,
  completedPages: [],
  todayDate: getTodayDateString(),
  pagesReadToday: 0,
  reminderEnabled: false,
  reminderTime: '08:00',
  // (1.4.17) السجل يُنشأ منذ البدء لتشغيلات جديدة — لسلسلة
  // القراءة (140)؛ البيانات المخزنة القديمة ينشئه لها أول
  // تغيير في khatmaLog.ts.
  pageLog: [],
};

/** مدققات شكل القيم المحفوظة (3-10): JSON صالح نحوياً بشكل خاطئ
 * كان يُقبل فيُسقط الواجهة عند الفتح — عند فشل التحقق يرجع
 * الخطاف للقيمة الافتراضية بدل تمرير شكل مكسور للمستهلكين. */
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const isOptionalBoolean = (v: unknown) => v === undefined || typeof v === 'boolean';
const isOptionalString = (v: unknown) => v === undefined || typeof v === 'string';
const isOptionalFiniteNumber = (v: unknown) => v === undefined || isFiniteNumber(v);

function isValidSettings(v: unknown): boolean {
  return (
    isRecord(v) &&
    (v.theme === 'light' ||
      v.theme === 'sepia' ||
      v.theme === 'dark' ||
      v.theme === 'system') &&
    isFiniteNumber(v.fontSize) &&
    isFiniteNumber(v.defaultReciterId) &&
    isOptionalBoolean(v.tajweedEnabled) &&
    isOptionalBoolean(v.keepAwake) &&
    isOptionalBoolean(v.autoScrollEnabled) &&
    isOptionalFiniteNumber(v.autoScrollSpeed) &&
    isOptionalBoolean(v.spreadEnabled) &&
    isOptionalFiniteNumber(v.tafsirBookId) &&
    isOptionalFiniteNumber(v.tafsirFontSize) &&
    isOptionalString(v.quranFontId) &&
    isOptionalBoolean(v.quranFontChosen) &&
    isOptionalBoolean(v.textPageMode)
  );
}

function isValidBookmarks(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every(
      (b) =>
        isRecord(b) &&
        typeof b.id === 'string' &&
        (b.type === 'page' || b.type === 'ayah') &&
        isFiniteNumber(b.page) &&
        isOptionalFiniteNumber(b.surahNumber) &&
        isOptionalString(b.surahName) &&
        isOptionalFiniteNumber(b.ayahNumber) &&
        isOptionalString(b.ayahText) &&
        isOptionalFiniteNumber(b.createdAt)
    )
  );
}

function isValidLastRead(v: unknown): boolean {
  return (
    v === null ||
    (isRecord(v) &&
      isFiniteNumber(v.page) &&
      isFiniteNumber(v.surahNumber) &&
      typeof v.surahName === 'string' &&
      isFiniteNumber(v.ayahNumber) &&
      isOptionalFiniteNumber(v.updatedAt))
  );
}

function isValidKhatma(v: unknown): boolean {
  return (
    isRecord(v) &&
    isFiniteNumber(v.dailyGoalPages) &&
    Array.isArray(v.completedPages) &&
    v.completedPages.length <= 604 &&
    v.completedPages.every(
      (p) =>
        typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= 604
    ) &&
    new Set(v.completedPages).size === v.completedPages.length &&
    typeof v.todayDate === 'string' &&
    isFiniteNumber(v.pagesReadToday) &&
    typeof v.reminderEnabled === 'boolean' &&
    typeof v.reminderTime === 'string' &&
    isOptionalBoolean(v.reminderEnabled2) &&
    isOptionalString(v.reminderTime2) &&
    isOptionalBoolean(v.eveningNudgeEnabled) &&
    isOptionalString(v.eveningNudgeTime) &&
    (v.pageLog === undefined ||
      (Array.isArray(v.pageLog) &&
        v.pageLog.every(
          (e) => isRecord(e) && isFiniteNumber(e.page) && typeof e.date === 'string'
        ))) &&
    isOptionalFiniteNumber(v.khatmaPlanDays) &&
    isOptionalString(v.khatmaPlanStartedOn) &&
    isOptionalFiniteNumber(v.khatmaPlanStartCompleted)
  );
}

const TAB_TITLES: Record<AppTab, string> = {
  mushaf: 'المصحف',
  daily: 'يومي',
  reciters: 'القرّاء',
  understanding: 'التفسير',
  khatma: 'الختمة',
  settings: 'الإعدادات',
};

function AppShell() {
  // لا استهلاك لسياق الصوت هنا (الجولة ٤، 3-1): كان AppShell
  // يعيد رندر التبويب النشط كاملاً مع كل تحديث لموضع التلاوة
  // رغم أنه لا يحتاج إلا وجود مسار لحشوة المحتوى وبطاقة
  // التحديث — صارتا مرتبطتين بمتغيرات CSS لارتفاع المشغّل
  // الفعلي (3-7) فلا حاجة لأي اشتراك.

  const [activeTab, setActiveTab] = useState<AppTab>('mushaf');
  // إعلان تبديل التبويب لقارئ الشاشة (4-10) — يُضبط عند التبديل
  // الفعلي فقط لا عند أول فتح.
  const [tabAnnouncement, setTabAnnouncement] = useState('');
  const selectTab = useCallback(
    (tab: AppTab) => {
      if (tab !== activeTab) setTabAnnouncement(TAB_TITLES[tab]);
      setActiveTab(tab);
    },
    [activeTab]
  );
  const [mushafControlsVisible, setMushafControlsVisible] = useState(false);
  // Update check: launch card state
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [settings, setSettings] = useLocalStorage<AppSettings>(
    'sadiq_settings_v1',
    DEFAULT_SETTINGS,
    isValidSettings
  );
  const [bookmarks, setBookmarks] = useLocalStorage<BookmarkItem[]>(
    'sadiq_bookmarks_v1',
    [],
    isValidBookmarks
  );
  const [lastRead, setLastRead] = useLocalStorage<LastReadPosition | null>(
    'sadiq_last_read_v1',
    null,
    isValidLastRead
  );
  const [khatma, setKhatma] = useLocalStorage<KhatmaState>(
    'sadiq_khatma_v1',
    DEFAULT_KHATMA,
    isValidKhatma
  );

  const [prayerSettings, setPrayerSettings] =
    useLocalStorage<PrayerSettings>(
      'sadiq_prayer_settings_v1',
      DEFAULT_PRAYER_SETTINGS,
      isValidPrayerSettings
    );
  const [adhkarProgress, setAdhkarProgress] =
    useLocalStorage<AdhkarProgress>(
      'sadiq_adhkar_progress_v1',
      emptyAdhkarProgress(),
      isValidAdhkarProgress
    );

  // تنبيهات الصلاة: إعادة جدولة سبعة الأيام عند فتح التطبيق
  // وعند كل تغيير في الإعدادات ما دام التنبيه مفعّلاً (الإيقاف
  // نفسه يُلغى من قسم المواقيت لحظة الضغط).
  useEffect(() => {
    if (!prayerSettings.notificationsEnabled) return;
    void syncPrayerNotifications(prayerSettings);
  }, [prayerSettings]);

  // (كونان 1.6.2) زوم مخزن خارج 60..130 يُرفض عند التحميل
  // فيرجع للافتراضي 100 — كان isFiniteNumber يمرّر 100000٪
  // خاماً فتعلّق أزرار خطوة الزوم.
  const [pageZoom, setPageZoom] = useLocalStorage<number>(
    'sadiq_mushaf_zoom_v1',
    100,
    isValidPageZoom
  );
  const [currentPage, setCurrentPage] = useState<number>(() => lastRead?.page ?? 1);
  const [tafsirTarget] = useState<{ surah: number; ayah: number }>({
    surah: 1,
    ayah: 1,
  });

  // Meta state
  const [meta, setMeta] = useState<QuranMeta | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  // Reciters state
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [recitersLoading, setRecitersLoading] = useState(true);
  const [recitersError, setRecitersError] = useState<string | null>(null);

  // System dark-mode listener
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isDark = useMemo(() => {
    if (settings.theme === 'dark') return true;
    if (settings.theme === 'light' || settings.theme === 'sepia') return false;
    return systemPrefersDark;
  }, [settings.theme, systemPrefersDark]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    // الثيم الورقي (سيبيا) صريح بجانب الفاتح والداكن — صنف
    // على الجذر تقرأه أسطح القراءة وورقة الآية في index.css.
    document.documentElement.classList.toggle(
      'sepia',
      settings.theme === 'sepia'
    );
    // theme-color يطابق المظهر الفعلي (4-18).
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        'content',
        isDark ? '#000000' : settings.theme === 'sepia' ? '#f3e9d2' : '#ffffff'
      );
  }, [isDark, settings.theme]);

  // خط الآيات المختار يسري فوراً على كل مواضع الآيات عبر
  // متغير CSS يقرأه .font-quran واقتباسات التفسير — معرّف
  // مجهول (نسخة أحدث) يحلّه resolveQuranFont للافتراضي.
  const quranFont = resolveSettingsQuranFont(settings);
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--quran-font-family',
      quranFont.family
    );
    document.documentElement.style.setProperty(
      '--quran-text-stroke',
      `${quranFont.strokePx}px`
    );
    document.documentElement.dataset.quranFont = quranFont.id;
  }, [quranFont]);

  // عنوان المستند يتبع التبويب الحالي (4-10).
  useEffect(() => {
    document.title = `صديق المسلم – ${TAB_TITLES[activeTab]}`;
  }, [activeTab]);

  const loadMeta = useCallback(async () => {
    setMetaLoading(true);
    setMetaError(null);
    try {
      const res = await fetchQuranMeta();
      setMeta(res.data);
    } catch (err) {
      setMetaError(userErrorMessage(err, 'تعذر تحميل فهرس السور والأجزاء'));
    } finally {
      setMetaLoading(false);
    }
  }, []);

  // O3: حارس تسلسل — نتيجة طلب قديم لا تكتب فوق طلب أحدث.
  const loadRecitersSeqRef = useRef(0);
  const loadReciters = useCallback(async () => {
    const seq = ++loadRecitersSeqRef.current;
    setRecitersLoading(true);
    setRecitersError(null);
    try {
      const res = await fetchAllowedReciters();
      if (seq !== loadRecitersSeqRef.current) return;
      setReciters(res.data);
    } catch (err) {
      if (seq !== loadRecitersSeqRef.current) return;
      setRecitersError(userErrorMessage(err, 'تعذر تحميل قائمة القرّاء'));
    } finally {
      if (seq === loadRecitersSeqRef.current) setRecitersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
    void loadReciters();
  }, [loadMeta, loadReciters]);

  // Automatic update check on launch (at most once a day, silent
  // on failure) — ويُعاد عند تغيّر اليوم بعد تعليق طويل (3-8).
  // لا يُصفَّر updateInfo عند رجوع null: الفحص نفسه مرة/يوم
  // فيرجع null في نفس اليوم دون أن يعني زوال التحديث.
  const lastUpdateCheckDayRef = useRef<string | null>(null);
  const runUpdateCheck = useCallback(() => {
    lastUpdateCheckDayRef.current = getTodayDateString();
    void checkUpdateForLaunch().then((info) => {
      if (info) setUpdateInfo(info);
    });
  }, []);
  useEffect(() => {
    runUpdateCheck();
  }, [runUpdateCheck]);

  // منتصف الليل والاستئناف بعد تعليق طويل (الجولة ٤، 3-8):
  // todayKey حالة تُحدَّث عند عودة الظهور/التركيز وعند منتصف
  // الليل أثناء الفتح، فيعيد رندر التبويب النشط بحساب تاريخ
  // جديد (آية اليوم وعداد الختمة في KhatmaView يشتقان من
  // تاريخ الرندر)، وتُعاد قراءة إذن الإشعارات (قد يُلغى من
  // إعدادات النظام أثناء التعليق)، ويُعاد فحص التحديث إن
  // تغيّر اليوم منذ آخر فحص.
  const [todayKey, setTodayKey] = useState<string>(getTodayDateString);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermission | null>(() =>
      typeof Notification === 'undefined' ? null : Notification.permission
    );
  useEffect(() => {
    const refreshDayState = () => {
      if (document.visibilityState !== 'visible') return;
      const today = getTodayDateString();
      setTodayKey((prev) => (prev === today ? prev : today));
      if (typeof Notification !== 'undefined') {
        setNotificationPermission(Notification.permission);
      }
      if (lastUpdateCheckDayRef.current !== today) runUpdateCheck();
    };
    document.addEventListener('visibilitychange', refreshDayState);
    window.addEventListener('focus', refreshDayState);
    return () => {
      document.removeEventListener('visibilitychange', refreshDayState);
      window.removeEventListener('focus', refreshDayState);
    };
  }, [runUpdateCheck]);

  // التطبيق مفتوح ومرئي عبر منتصف الليل: مؤقّت لبداية اليوم
  // التالي (+ هامش صغير) يعيد الحساب دون انتظار تفاعل.
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1
    );
    const id = setTimeout(() => {
      const today = getTodayDateString();
      setTodayKey(today);
      if (lastUpdateCheckDayRef.current !== today) runUpdateCheck();
    }, nextMidnight.getTime() - now.getTime());
    return () => clearTimeout(id);
  }, [todayKey, runUpdateCheck]);

  // 3-36: فشل الحفظ على الجهاز (يطلقه useLocalStorage مكبوح
  // التكرار) — إشعار صادق قابل للإغلاق، مرة واحدة في الجلسة.
  const [storageSaveFailed, setStorageSaveFailed] = useState(false);
  const storageWarningShownRef = useRef(false);
  useEffect(() => {
    const handler = () => {
      if (storageWarningShownRef.current) return;
      storageWarningShownRef.current = true;
      setStorageSaveFailed(true);
    };
    window.addEventListener('sadiq:storage-save-failed', handler);
    return () => window.removeEventListener('sadiq:storage-save-failed', handler);
  }, []);

  // Daily Wird Browser Notification Scheduler (web only: on Android the
  // reminder is scheduled via Capacitor LocalNotifications instead, and
  // Web Notifications do not exist in the Android WebView at all).
  const lastNotifiedDateRef = useRef<string | null>(null);
  const lastNotified2DateRef = useRef<string | null>(null);
  const lastNudgedDateRef = useRef<string | null>(null);
  const pagesToday =
    khatma.todayDate === todayKey ? khatma.pagesReadToday : 0;
  useEffect(() => {
    if (isNativePlatform()) return;
    if (
      !khatma.reminderEnabled &&
      !khatma.reminderEnabled2 &&
      !khatma.eveningNudgeEnabled
    ) {
      return;
    }
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }

    const checkReminder = () => {
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      // نافذة سماح (3-20): خنق المؤقّتات في الخلفية قد يتجاوز
      // دقيقة التذكير تماماً فيضيع ذلك اليوم — يُطلق إن مرّت
      // دقيقته قبل أقل من ١٥ دقيقة، وبحارس التاريخ لا يتكرر.
      const isDue = (time: string) => {
        const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
        if (!m) return false;
        const diff = nowMinutes - (Number(m[1]) * 60 + Number(m[2]));
        return diff >= 0 && diff < 15;
      };
      const todayStr = getTodayDateString();
      // إشعار الورد اليومي (الوقتان الأول والثاني): مرة واحدة
      // لكل وقت في اليوم، بحارس التاريخ الخاص بكل وقت.
      const notifyWirdOnce = (lastNotifiedRef: { current: string | null }) => {
        if (lastNotifiedRef.current === todayStr) return;
        lastNotifiedRef.current = todayStr;
        const { title, body } = wirdReminderText(lastRead?.page ?? 1);
        new Notification(title, { body });
      };
      if (khatma.reminderEnabled && isDue(khatma.reminderTime)) {
        notifyWirdOnce(lastNotifiedDateRef);
      }
      // 181: وقت التذكير الثاني (ويب). إن ساوى الوقت الأول
      // فإشعار واحد يكفي — لا إشعاران متماثلان (3-20).
      if (
        khatma.reminderEnabled2 &&
        !(
          khatma.reminderEnabled &&
          (khatma.reminderTime2 ?? '20:00') === khatma.reminderTime
        ) &&
        isDue(khatma.reminderTime2 ?? '20:00')
      ) {
        notifyWirdOnce(lastNotified2DateRef);
      }
      // 181: تذكير الفوات المسائي (ويب) — فقط إن لم تُقرأ أي صفحة اليوم.
      if (
        khatma.eveningNudgeEnabled &&
        isDue(khatma.eveningNudgeTime ?? '21:00') &&
        lastNudgedDateRef.current !== todayStr &&
        pagesToday === 0
      ) {
        lastNudgedDateRef.current = todayStr;
        new Notification('صديق المسلم — لم تقرأ وردك بعد', {
          body: 'لم تُكمل وردك اليوم بعد — صفحة واحدة تكفي لتبدأ.',
        });
      }
    };

    // فحص فوري عند الفتح/التفعيل حتى لا ينتظر التذكير المستحق
    // أول نبضة بعد ٣٠ ثانية داخل نافذة السماح.
    checkReminder();
    const interval = setInterval(checkReminder, 30000);
    return () => clearInterval(interval);
  }, [
    khatma.reminderEnabled,
    khatma.reminderTime,
    khatma.reminderEnabled2,
    khatma.reminderTime2,
    khatma.eveningNudgeEnabled,
    khatma.eveningNudgeTime,
    pagesToday,
    lastRead?.page,
    // إعادة تقييم عند عودة الظهور بإذن محدّث أو يوم جديد (3-8)؛
    // القراءة الفعلية للإذن داخل الأثر تبقى طازجة.
    notificationPermission,
    todayKey,
  ]);

  // 181: جدولة تذكير الفوات المسائي عند التشغيل — فقط إن لم تُقرأ
  // أي صفحة اليوم بعد. (إن لم يُفتح التطبيق إطلاقاً فلا تذكير —
  // حدّ موثّق في nativeReminders.)
  useEffect(() => {
    // (كونان 1.6.2) التعطيل (ومنها استيراد نسخة معطّلة) يلغي
    // المجدول صراحة بدل الرجوع الصامت.
    if (!khatma.eveningNudgeEnabled) {
      void cancelEveningNudge();
      return;
    }
    if (pagesToday > 0) return;
    void scheduleEveningNudge(khatma.eveningNudgeTime ?? '21:00', pagesToday);
    // todayKey: إعادة جدولة عند تغيّر اليوم بعد تعليق (3-8) —
    // بقية القيم تُقرأ لحظة الجدولة عمداً.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey, khatma.eveningNudgeEnabled]);

  // 181: إلغاء تذكير الفوات فور إتمام أول صفحة اليوم.
  useEffect(() => {
    if (pagesToday > 0) void cancelEveningNudge();
  }, [pagesToday]);

  // معالج الإعداد الأولي (180): يُعرض مرة واحدة عند أول فتح.
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() => {
    try {
      return isOnboardingDone(localStorage.getItem(ONBOARDING_DONE_KEY));
    } catch {
      return true;
    }
  });

  const finishOnboarding = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, '1');
    } catch {
      // فشله يعيد المعالج كل فتح — يُعلَن لا يُبتلع (2-1).
      notifyStorageSaveFailed();
    }
    setOnboardingDone(true);
  }, []);

  const handleOnboardingDone = useCallback(
    (choices: {
      defaultReciterId: number;
      theme: ThemeMode;
      dailyGoalPages: number;
      reminderEnabled: boolean;
      reminderTime: string;
    }) => {
      setSettings((prev) => ({
        ...prev,
        defaultReciterId: choices.defaultReciterId,
        theme: choices.theme,
      }));
      setKhatma((prev) => ({
        ...prev,
        dailyGoalPages: choices.dailyGoalPages,
        reminderEnabled: choices.reminderEnabled,
        reminderTime: choices.reminderTime,
      }));
      if (choices.reminderEnabled && isNativePlatform()) {
        // نتيجة الجدولة لا تُهمل (3-9): فشلها يعني لا تذكير
        // مجدولاً، فلا تبقى الواجهة تقول «مفعّل».
        void syncWirdReminder(true, choices.reminderTime).then((ok) => {
          if (!ok) {
            setKhatma((prev) => ({ ...prev, reminderEnabled: false }));
          }
        });
      }
      finishOnboarding();
    },
    [setSettings, setKhatma, finishOnboarding]
  );

  const handleToggleBookmark = useCallback(
    (item: BookmarkItem) => {
      setBookmarks((prev) => {
        const exists = prev.some((b) => b.id === item.id);
        if (exists) {
          return prev.filter((b) => b.id !== item.id);
        }
        return [item, ...prev];
      });
    },
    [setBookmarks]
  );

  const handleTogglePageCompleted = useCallback(
    (page: number) => {
      const today = getTodayDateString();
      setKhatma((prev) => {
        // 162: التمييز من القارئ يمر عبر سجل الختمة نفسه — العداد
        // والمجموعة يتحركان معاً في الاتجاهين.
        if (prev.completedPages.includes(page)) {
          return unmarkPageCompleted(prev, page, today);
        }
        return markPageCompleted(prev, page, today);
      });
    },
    [setKhatma]
  );

  const handleToggleDarkQuick = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: isDark ? 'light' : 'dark',
    }));
  }, [isDark, setSettings]);

  const handleJumpToPageFromKhatma = useCallback(
    (page: number) => {
      setCurrentPage(page);
      selectTab('mushaf');
    },
    [selectTab]
  );

  return (
    <div
      dir="rtl"
      className={`bg-white text-black dark:bg-black dark:text-white ${
        activeTab === 'mushaf'
          ? 'h-screen h-[100dvh] overflow-hidden flex flex-col pb-0'
          : 'min-h-screen'
      }`}
      style={
        activeTab === 'mushaf'
          ? undefined
          : {
              // حشوة سفلية بارتفاع الشريطين الفعلي (3-7) لا رقم ثابت.
              paddingBottom:
                'max(5rem, calc(var(--sadiq-bottom-chrome-height) + 0.75rem))',
            }
      }
    >
      <a
        href="#sadiq-main"
        className="sadiq-skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('sadiq-main')?.focus();
        }}
      >
        تخطَّ إلى المحتوى
      </a>
      <div role="status" aria-live="polite" className="sr-only">
        {tabAnnouncement}
      </div>

      <main
        id="sadiq-main"
        tabIndex={-1}
        className={
          activeTab === 'mushaf' ? 'flex min-h-0 flex-1 flex-col' : undefined
        }
      >

      {activeTab === 'mushaf' && (
        <MushafReader
          currentPage={currentPage}
          onChangePage={setCurrentPage}
          meta={meta}
          metaLoading={metaLoading}
          metaError={metaError}
          onRetryMeta={() => void loadMeta()}
          reciters={reciters}
          recitersLoading={recitersLoading}
          recitersError={recitersError}
          onRetryReciters={() => void loadReciters()}
          selectedReciterId={settings.defaultReciterId}
          onSelectReciter={(id) =>
            setSettings((prev) => ({ ...prev, defaultReciterId: id }))
          }
          pageZoom={pageZoom}
          onChangePageZoom={setPageZoom}
          fontSize={settings.fontSize}
          quranFontId={quranFont.id}
          onChangeQuranFont={(id) =>
            setSettings((prev) => ({
              ...prev,
              quranFontId: id,
              quranFontChosen: true,
            }))
          }
          onChangeFontSize={(size) =>
            setSettings((prev) => ({ ...prev, fontSize: size }))
          }
          isDark={isDark}
          onToggleDark={handleToggleDarkQuick}
          tafsirBookId={settings.tafsirBookId}
          tafsirFontSize={settings.tafsirFontSize}
          onChangeTafsirFontSize={(size) =>
            setSettings((prev) => ({ ...prev, tafsirFontSize: size }))
          }
          keepAwake={settings.keepAwake ?? false}
          autoScrollEnabled={settings.autoScrollEnabled ?? false}
          autoScrollSpeed={settings.autoScrollSpeed ?? 2}
          spreadEnabled={settings.spreadEnabled ?? false}
          textPageMode={settings.textPageMode ?? false}
          onChangeTextPageMode={(enabled) =>
            setSettings((prev) => ({ ...prev, textPageMode: enabled }))
          }
          bookmarks={bookmarks}
          onToggleBookmark={handleToggleBookmark}
          lastRead={lastRead}
          onUpdateLastRead={setLastRead}
          completedPages={khatma.completedPages}
          onTogglePageCompleted={handleTogglePageCompleted}
          onControlsVisibleChange={setMushafControlsVisible}
        />
      )}

      {activeTab === 'daily' && (
        <DailyView
          prayerSettings={prayerSettings}
          onUpdatePrayerSettings={setPrayerSettings}
          adhkarProgress={adhkarProgress}
          onUpdateAdhkarProgress={setAdhkarProgress}
        />
      )}

      {activeTab === 'reciters' && (
        <RecitersView
          reciters={reciters}
          loading={recitersLoading}
          error={recitersError}
          onRetry={() => void loadReciters()}
          meta={meta}
          selectedDefaultReciterId={settings.defaultReciterId}
        />
      )}

      {activeTab === 'understanding' && (
        <UnderstandingView
          meta={meta}
          initialSurah={tafsirTarget.surah}
          initialAyah={tafsirTarget.ayah}
          isDark={isDark}
          tajweedEnabled={settings.tajweedEnabled}
          tafsirBookId={settings.tafsirBookId}
          onSelectTafsirBook={(id) =>
            setSettings((prev) => ({ ...prev, tafsirBookId: id }))
          }
          tafsirFontSize={settings.tafsirFontSize}
          onChangeTafsirFontSize={(size) =>
            setSettings((prev) => ({ ...prev, tafsirFontSize: size }))
          }
        />
      )}

      {activeTab === 'khatma' && (
        <KhatmaView
          khatma={khatma}
          onUpdateKhatma={setKhatma}
          lastRead={lastRead}
          onJumpToPage={handleJumpToPageFromKhatma}
          isDark={isDark}
          meta={meta}
          prayerSettings={prayerSettings}
          onOpenDaily={() => selectTab('daily')}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          settings={settings}
          onUpdateSettings={setSettings}
          reciters={reciters}
        />
      )}
      </main>

      {updateInfo && (
        <div
          role="status"
          aria-label="تحديث جديد متوفر"
          className="fixed z-50 mx-auto max-w-md rounded-2xl border border-neutral-200 bg-white/95 p-3 shadow-lg backdrop-blur-md dark:border-neutral-800 dark:bg-black/95"
          style={{
            // فوق المشغّل بارتفاعه الفعلي (3-7)، وجوانب آمنة في الأفقي.
            bottom: 'calc(var(--sadiq-bottom-chrome-height) + 0.75rem)',
            left: 'max(0.75rem, env(safe-area-inset-left, 0px))',
            right: 'max(0.75rem, env(safe-area-inset-right, 0px))',
          }}
        >
          <p className="text-sm font-bold text-black dark:text-white">
            يوجد تحديث جديد{' '}
            <span dir="ltr" className="tabular-nums">
              {updateInfo.version}
            </span>
          </p>
          {getUpdateSummary(updateInfo.body) && (
            <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {getUpdateSummary(updateInfo.body)}
            </p>
          )}
          <div className="mt-3 flex items-start gap-2">
            <UpdateInstallButton
              apkUrl={updateInfo.apkUrl}
              wrapperClassName="flex-1"
              className="min-h-[40px] w-full flex-1 rounded-xl bg-black px-4 text-xs font-bold text-white dark:bg-white dark:text-black"
            />
            <button
              type="button"
              onClick={() => {
                dismissUpdateForToday(updateInfo.version);
                setUpdateInfo(null);
              }}
              className="min-h-[40px] flex-1 rounded-xl border border-neutral-200 px-4 text-xs font-bold text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              لا تذكرني اليوم
            </button>
          </div>
        </div>
      )}

      {storageSaveFailed && (
        <div
          role="alert"
          className="fixed top-3 z-50 mx-auto flex max-w-md items-start gap-2 rounded-2xl border border-neutral-200 bg-white/95 p-3 shadow-lg backdrop-blur-md dark:border-neutral-800 dark:bg-black/95"
          style={{
            left: 'max(0.75rem, env(safe-area-inset-left, 0px))',
            right: 'max(0.75rem, env(safe-area-inset-right, 0px))',
          }}
        >
          <p className="flex-1 text-xs leading-relaxed font-semibold text-black dark:text-white">
            تعذّر الحفظ على هذا الجهاز، فقد تضيع تغييراتك عند إعادة فتح
            التطبيق.
          </p>
          <button
            type="button"
            aria-label="إغلاق تنبيه فشل الحفظ"
            onClick={() => setStorageSaveFailed(false)}
            className="min-h-[40px] shrink-0 rounded-xl border border-neutral-200 px-3 text-xs font-bold text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
          >
            إغلاق
          </button>
        </div>
      )}

      <MiniPlayer />
      {(activeTab !== 'mushaf' || mushafControlsVisible) && (
        <BottomTabBar activeTab={activeTab} onSelectTab={selectTab} />
      )}

      {!onboardingDone && (
        <OnboardingWizard
          reciters={reciters}
          recitersLoading={recitersLoading}
          recitersError={recitersError}
          onRetryReciters={() => void loadReciters()}
          initialReciterId={settings.defaultReciterId}
          initialTheme={settings.theme}
          initialDailyGoal={khatma.dailyGoalPages}
          initialReminderTime={khatma.reminderTime}
          initialReminderEnabled={khatma.reminderEnabled}
          onDone={handleOnboardingDone}
          onSkip={finishOnboarding}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AudioProvider>
      <AppShell />
    </AudioProvider>
  );
}
