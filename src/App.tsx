import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomTabBar } from './components/BottomTabBar';
import { KhatmaView } from './components/KhatmaView';
import { MiniPlayer } from './components/MiniPlayer';
import { MushafReader } from './components/MushafReader';
import { RecitersView } from './components/RecitersView';
import { SettingsView } from './components/SettingsView';
import { UnderstandingView } from './components/UnderstandingView';
import { AudioProvider, useAudio } from './context/AudioContext';
import { useLocalStorage } from './hooks/useLocalStorage';
import { fetchFiveReciters, fetchQuranMeta } from './lib/api';
import { getTodayDateString } from './lib/arabic';
import { isNativePlatform } from './lib/nativeReminders';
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
      const res = await fetchFiveReciters();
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
  useEffect(() => {
    if (isNativePlatform()) return;
    if (!khatma.reminderEnabled) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }

    const checkReminder = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const todayStr = getTodayDateString();
      if (hhmm === khatma.reminderTime && lastNotifiedDateRef.current !== todayStr) {
        lastNotifiedDateRef.current = todayStr;
        new Notification('صديق المسلم — حان وقت وردك اليومي', {
          body: `ابدأ قراءة وردك اليومي من الصفحة ${lastRead?.page ?? 1}.`,
        });
      }
    };

    const interval = setInterval(checkReminder, 30000);
    return () => clearInterval(interval);
  }, [khatma.reminderEnabled, khatma.reminderTime, lastRead?.page]);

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
        const exists = prev.completedPages.includes(page);
        const prevTodayCount = prev.todayDate === today ? prev.pagesReadToday : 0;
        if (exists) {
          return {
            ...prev,
            todayDate: today,
            pagesReadToday: Math.max(0, prevTodayCount - 1),
            completedPages: prev.completedPages.filter((p) => p !== page),
          };
        }
        return {
          ...prev,
          todayDate: today,
          pagesReadToday: prevTodayCount + 1,
          completedPages: [...prev.completedPages, page].sort((a, b) => a - b),
        };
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
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                window.open(updateInfo.apkUrl, '_blank', 'noopener,noreferrer')
              }
              className="min-h-[40px] flex-1 rounded-xl bg-black px-4 text-xs font-bold text-white dark:bg-white dark:text-black"
            >
              تحديث
            </button>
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
