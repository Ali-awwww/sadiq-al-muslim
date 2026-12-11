import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomTabBar } from './components/BottomTabBar';
import { KhatmaView } from './components/KhatmaView';
import { MiniPlayer } from './components/MiniPlayer';
import { MushafReader } from './components/MushafReader';
import { OnboardingWizard } from './components/OnboardingWizard';
import { RecitersView } from './components/RecitersView';
import { SettingsView } from './components/SettingsView';
import { UnderstandingView } from './components/UnderstandingView';
import { UpdateInstallButton } from './components/UpdateInstallButton';
import { AudioProvider, useAudio } from './context/AudioContext';
import { useLocalStorage } from './hooks/useLocalStorage';
import { fetchAllowedReciters, fetchQuranMeta } from './lib/api';
import { getTodayDateString } from './lib/arabic';
import { markPageCompleted, unmarkPageCompleted } from './lib/khatmaLog';
import {
  cancelEveningNudge,
  isNativePlatform,
  scheduleEveningNudge,
  syncWirdReminder,
} from './lib/nativeReminders';
import { isOnboardingDone, ONBOARDING_DONE_KEY } from './lib/onboarding';
import { checkUpdateForLaunch, dismissUpdateForToday, getUpdateSummary } from './lib/updateCheck';
import type { UpdateInfo } from './lib/updateCheck';
import type {
  AppSettings,
  AppTab,
  BookmarkItem,
  KhatmaState,
  LastReadPosition,
  QuranMeta,
  Reciter,
} from './types/quran';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  fontSize: 26,
  defaultReciterId: 112,
  tajweedEnabled: false,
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

function AppShell() {
  const { activeTrack } = useAudio();

  const [activeTab, setActiveTab] = useState<AppTab>('mushaf');
  const [mushafControlsVisible, setMushafControlsVisible] = useState(false);
  // Update check: launch card state
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [settings, setSettings] = useLocalStorage<AppSettings>(
    'sadiq_settings_v1',
    DEFAULT_SETTINGS
  );
  const [bookmarks, setBookmarks] = useLocalStorage<BookmarkItem[]>(
    'sadiq_bookmarks_v1',
    []
  );
  const [lastRead, setLastRead] = useLocalStorage<LastReadPosition | null>(
    'sadiq_last_read_v1',
    null
  );
  const [khatma, setKhatma] = useLocalStorage<KhatmaState>(
    'sadiq_khatma_v1',
    DEFAULT_KHATMA
  );

  const [pageZoom, setPageZoom] = useLocalStorage<number>(
    'sadiq_mushaf_zoom_v1',
    100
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
    if (settings.theme === 'light') return false;
    return systemPrefersDark;
  }, [settings.theme, systemPrefersDark]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const loadMeta = useCallback(async () => {
    setMetaLoading(true);
    setMetaError(null);
    try {
      const res = await fetchQuranMeta();
      setMeta(res.data);
    } catch (err) {
      setMetaError(
        err instanceof Error ? err.message : 'تعذر تحميل فهرس السور والأجزاء'
      );
    } finally {
      setMetaLoading(false);
    }
  }, []);

  const loadReciters = useCallback(async () => {
    setRecitersLoading(true);
    setRecitersError(null);
    try {
      const res = await fetchAllowedReciters();
      setReciters(res.data);
    } catch (err) {
      setRecitersError(
        err instanceof Error ? err.message : 'تعذر تحميل قائمة القراء'
      );
    } finally {
      setRecitersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
    void loadReciters();
  }, [loadMeta, loadReciters]);

  // Automatic update check on launch (at most once a day, silent on failure)
  useEffect(() => {
    let cancelled = false;
    void checkUpdateForLaunch().then((info) => {
      if (!cancelled) setUpdateInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Daily Wird Browser Notification Scheduler (web only: on Android the
  // reminder is scheduled via Capacitor LocalNotifications instead, and
  // Web Notifications do not exist in the Android WebView at all).
  const lastNotifiedDateRef = useRef<string | null>(null);
  const lastNotified2DateRef = useRef<string | null>(null);
  const lastNudgedDateRef = useRef<string | null>(null);
  const pagesToday =
    khatma.todayDate === getTodayDateString() ? khatma.pagesReadToday : 0;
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
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const todayStr = getTodayDateString();
      // إشعار الورد اليومي (الوقتان الأول والثاني): مرة واحدة
      // لكل وقت في اليوم، بحارس التاريخ الخاص بكل وقت.
      const notifyWirdOnce = (lastNotifiedRef: { current: string | null }) => {
        if (lastNotifiedRef.current === todayStr) return;
        lastNotifiedRef.current = todayStr;
        new Notification('صديق المسلم — حان وقت وردك اليومي', {
          body: `ابدأ قراءة وردك اليومي من الصفحة ${lastRead?.page ?? 1}.`,
        });
      };
      if (khatma.reminderEnabled && hhmm === khatma.reminderTime) {
        notifyWirdOnce(lastNotifiedDateRef);
      }
      // 181: وقت التذكير الثاني (ويب).
      if (
        khatma.reminderEnabled2 &&
        hhmm === (khatma.reminderTime2 ?? '20:00')
      ) {
        notifyWirdOnce(lastNotified2DateRef);
      }
      // 181: تذكير الفوات المسائي (ويب) — فقط إن لم تُقرأ أي صفحة اليوم.
      if (
        khatma.eveningNudgeEnabled &&
        hhmm === (khatma.eveningNudgeTime ?? '21:00') &&
        lastNudgedDateRef.current !== todayStr &&
        pagesToday === 0
      ) {
        lastNudgedDateRef.current = todayStr;
        new Notification('صديق المسلم — لم تقرأ وردك بعد', {
          body: 'لم تُكمل وردك اليوم بعد — صفحة واحدة تكفي لتبدأ.',
        });
      }
    };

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
  ]);

  // 181: جدولة تذكير الفوات المسائي عند التشغيل — فقط إن لم تُقرأ
  // أي صفحة اليوم بعد. (إن لم يُفتح التطبيق إطلاقاً فلا تذكير —
  // حدّ موثّق في nativeReminders.)
  useEffect(() => {
    if (!khatma.eveningNudgeEnabled) return;
    if (pagesToday > 0) return;
    void scheduleEveningNudge(khatma.eveningNudgeTime ?? '21:00', pagesToday);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      // تجاهل.
    }
    setOnboardingDone(true);
  }, []);

  const handleOnboardingDone = useCallback(
    (choices: {
      defaultReciterId: number;
      theme: 'light' | 'dark' | 'system';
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
      if (choices.reminderEnabled) {
        void syncWirdReminder(true, choices.reminderTime);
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
      setActiveTab('mushaf');
    },
    []
  );

  return (
    <div
      dir="rtl"
      className={`bg-white text-black dark:bg-black dark:text-white ${
        activeTab === 'mushaf'
          ? 'h-screen h-[100dvh] overflow-hidden flex flex-col pb-0'
          : `min-h-screen ${activeTrack ? 'pb-36' : 'pb-20'}`
      }`}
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
          isDark={isDark}
          onToggleDark={handleToggleDarkQuick}
          tajweedEnabled={settings.tajweedEnabled}
          keepAwake={settings.keepAwake ?? false}
          autoScrollEnabled={settings.autoScrollEnabled ?? false}
          autoScrollSpeed={settings.autoScrollSpeed ?? 2}
          spreadEnabled={settings.spreadEnabled ?? false}
          bookmarks={bookmarks}
          onToggleBookmark={handleToggleBookmark}
          lastRead={lastRead}
          onUpdateLastRead={setLastRead}
          completedPages={khatma.completedPages}
          onTogglePageCompleted={handleTogglePageCompleted}
          onControlsVisibleChange={setMushafControlsVisible}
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
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          settings={settings}
          onUpdateSettings={setSettings}
          reciters={reciters}
        />
      )}

      {updateInfo && (
        <div
          role="region"
          aria-label="تحديث جديد متوفر"
          className={`fixed inset-x-3 z-50 mx-auto max-w-md rounded-2xl border border-neutral-200 bg-white/95 p-3 shadow-lg backdrop-blur-md dark:border-neutral-800 dark:bg-black/95 ${
            activeTrack ? 'bottom-44' : 'bottom-20'
          }`}
        >
          <p className="text-sm font-bold text-black dark:text-white">
            يوجد تحديث جديد {updateInfo.version}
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

      <MiniPlayer />
      {(activeTab !== 'mushaf' || mushafControlsVisible) && (
        <BottomTabBar activeTab={activeTab} onSelectTab={setActiveTab} />
      )}

      {!onboardingDone && (
        <OnboardingWizard
          reciters={reciters}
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
