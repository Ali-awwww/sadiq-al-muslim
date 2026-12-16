import {
  Bookmark,
  BookOpenText,
  Image,
  Loader2,
  MoreHorizontal,
  Play,
  RotateCcw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAudio } from '../context/AudioContext';
import { fetchMushafPage, getAvailableSurahsForMoshaf, searchQuran } from '../lib/api';
import {
  ayahsLabel,
  cleanSurahName,
  countLabel,
  getRevelationLabel,
  normalizeArabicSearch,
  parsePageNumber,
  resolveJuzFromMeta,
  resolvePageFromMeta,
  toArabicDigits,
  userErrorMessage,
} from '../lib/arabic';
import {
  getFirstAyahForPage,
  getLocationForGlobalAyah,
} from '../lib/audioSync';
import { fetchAndCacheMushafSvg, preloadMushafSvg } from '../lib/cache';
import {
  RESUME_BY_SURAH_KEY,
  getResumeForSurah,
  parseResumeBySurah,
  resolveSurahOpenPage,
  withResumeUpdatedOrCleared,
  type SurahResumePosition,
} from '../lib/resumeReading';
import type {
  BookmarkItem,
  LastReadPosition,
  MushafPageData,
  QuranMeta,
  Reciter,
  SearchMatch,
} from '../types/quran';
import { ReciterSheet } from './ReciterSheet';
import { ListenButton } from './ListenButton';
import { TextReader } from './TextReader';
import { useWakeLock } from '../hooks/useWakeLock';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { notifyStorageSaveFailed } from '../hooks/useLocalStorage';
import {
  calculateMushafScale,
  calculateSpreadScale,
  clampPageZoom,
  clampValue,
  computeAyahHighlightRect,
  computeDragVisualOffset,
  computePinchZoom,
  determineSwipeAxis,
  evaluateSwipeRelease,
  getSpreadPair,
  spreadSoloSpacerWidthPx,
  MUSHAF_PAGE_HEIGHT,
  MUSHAF_PAGE_WIDTH,
  type SwipeAxis,
} from '../lib/mushafLayout';

interface MushafReaderProps {
  currentPage: number;
  onChangePage: (page: number) => void;
  meta: QuranMeta | null;
  metaLoading: boolean;
  metaError: string | null;
  onRetryMeta: () => void;
  reciters: Reciter[];
  recitersLoading: boolean;
  recitersError: string | null;
  onRetryReciters: () => void;
  selectedReciterId: number;
  onSelectReciter: (id: number) => void;
  pageZoom: number;
  onChangePageZoom: (zoom: number) => void;
  /** حجم خط الإعدادات (px) — أساس حجم الخط في الوضع النصي. */
  fontSize: number;
  /** خط الآيات المختار من الإعدادات — يُمرَّر للوضع النصي
   * لضبط معامل الحجم وارتفاع السطر بحسب الخط. */
  quranFontId?: string;
  /** وصول سريع للخط والحجم من داخل الوضع النصي — يُحفظ
   * في الإعدادات بالآلية نفسها دون مغادرة القراءة. */
  onChangeQuranFont?: (id: string) => void;
  onChangeFontSize?: (size: number) => void;
  isDark: boolean;
  onToggleDark: () => void;
  /** كتاب التفسير المختار من الإعدادات — يُمرَّر إلى ورقة
   * تفسير الوضع النصي فيُعرض الكتاب نفسه في كل موضع. */
  tafsirBookId?: number;
  /** حجم خط التفسير من الإعدادات — يُمرَّر لورقة التفسير. */
  tafsirFontSize?: number;
  onChangeTafsirFontSize?: (size: number) => void;
  /** إبقاء الشاشة مضيئة أثناء القراءة (177، Wake Lock). */
  keepAwake?: boolean;
  /** تمرير تلقائي صامت في الوضع النصي (177) — من الإعدادات. */
  autoScrollEnabled?: boolean;
  autoScrollSpeed?: number;
  /** عرض صفحتين متجاورتين في الوضع الأفقي (183) — افتراضياً مغلق. */
  spreadEnabled?: boolean;
  /** وضع الصفحة النصية: ١٥ سطراً في الصفحة — من الإعدادات. */
  textPageMode?: boolean;
  onChangeTextPageMode?: (enabled: boolean) => void;
  bookmarks: BookmarkItem[];
  onToggleBookmark: (item: BookmarkItem) => void;
  lastRead: LastReadPosition | null;
  onUpdateLastRead: (pos: LastReadPosition) => void;
  completedPages: number[];
  onTogglePageCompleted: (page: number) => void; onControlsVisibleChange?: (visible: boolean) => void;
}

type ModalKind = null | 'index' | 'search' | 'bookmarks' | 'zoom' | 'menu';

export function MushafReader({
  currentPage,
  onChangePage,
  meta,
  metaLoading,
  metaError,
  onRetryMeta,
  reciters,
  recitersLoading,
  recitersError,
  onRetryReciters,
  selectedReciterId,
  onSelectReciter,
  pageZoom,
  onChangePageZoom,
  fontSize,
  quranFontId,
  onChangeQuranFont,
  onChangeFontSize,
  isDark,
  onToggleDark,
  tafsirBookId,
  tafsirFontSize,
  onChangeTafsirFontSize,
  keepAwake = false,
  autoScrollEnabled = false,
  autoScrollSpeed = 2,
  spreadEnabled = false,
  textPageMode = false,
  onChangeTextPageMode,
  bookmarks,
  onToggleBookmark,
  lastRead,
  onUpdateLastRead,
  completedPages,
  onTogglePageCompleted, onControlsVisibleChange,
}: MushafReaderProps) {
  const {
    activeTrack,
    isPlaying,
    activeAyahGlobalNumber,
    jumpToSurahAyah,
    togglePlayPause,
  } = useAudio();

  const [pageSvgUrl, setPageSvgUrl] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const svgObjectUrlMapRef = useRef<Map<number, string>>(new Map());
  // بعد فك التركيب/التنظيف لا تُضاف روابط جديدة للخريطة
  // (كانت تُضاف بعد مسحها فلا تُحرَّر أبداً — 3-13).
  const svgUrlsDisposedRef = useRef(false);
  const storeSvgObjectUrl = useCallback(
    (page: number, objectUrl: string): string | null => {
      if (svgUrlsDisposedRef.current) {
        URL.revokeObjectURL(objectUrl);
        return null;
      }
      const existing = svgObjectUrlMapRef.current.get(page);
      if (existing) {
        URL.revokeObjectURL(objectUrl);
        return existing;
      }
      svgObjectUrlMapRef.current.set(page, objectUrl);
      return objectUrl;
    },
    []
  );
  const loadSeqRef = useRef<number>(0);

  const [activeModal, setActiveModal] = useState<ModalKind>(null);
  const [indexTab, setIndexTab] = useState<'surah' | 'juz' | 'page'>('surah');
  const [surahFilter, setSurahFilter] = useState('');
  const [pageJumpInput, setPageJumpInput] = useState(String(currentPage));
  const [pageJumpError, setPageJumpError] = useState<string | null>(null);

  const [reciterSheetOpen, setReciterSheetOpen] = useState(false);
  // إدارة تركيز النوافذ (4-1): خطاف لكل نافذة — الانتقال من
  // القائمة إلى الفهرس/البحث يغلق واحدة ويفتح أخرى فينتقل
  // التركيز ويُحبس في الجديدة، لا يضيع عند فك تركيب القديمة.
  const closeModal = useCallback(() => setActiveModal(null), []);
  const menuDialogRef = useDialogFocus(activeModal === 'menu', closeModal);
  const indexDialogRef = useDialogFocus(activeModal === 'index', closeModal);
  const searchDialogRef = useDialogFocus(activeModal === 'search', closeModal);
  const bookmarksDialogRef = useDialogFocus(
    activeModal === 'bookmarks',
    closeModal
  );
  const zoomDialogRef = useDialogFocus(activeModal === 'zoom', closeModal);

  // Text reading mode: flowing Uthmani text instead of the framed page image
  const [textMode, setTextMode] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchMatch[]>([]);
  const [searchCount, setSearchCount] = useState(0);
  const [searchVisibleCount, setSearchVisibleCount] = useState(60);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchedOnce, setSearchedOnce] = useState(false);

  // Viewport & DOM-direct gesture state (zero React setState during pointermove)
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pageStageRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height:
      typeof window !== 'undefined'
        ? (window.visualViewport?.height ?? window.innerHeight)
        : 844,
  }));
  const panOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isTransitioningRef = useRef<boolean>(false);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingEnterOffsetRef = useRef<number | null>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    startPanX: number;
    startPanY: number;
    t: number;
    lockedAxis: SwipeAxis;
    lastSwipeDeltaX: number;
    hasFlipped: boolean;
    active: boolean;
  } | null>(null);

  // Two-way audio-page synchronization state
  const [isSyncedToAudio, setIsSyncedToAudio] = useState(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [currentPageData, setCurrentPageData] = useState<MushafPageData | null>(null);
  const lastAutoFlippedPageRef = useRef<number | null>(null);
  const prevAudioPageRef = useRef<number | null>(null);

  // Auto-hide controls: hidden by default, toggled on page tap, auto-hides after ~3s of inactivity
  const [controlsVisible, setControlsVisible] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  // استئناف القراءة لكل سورة: خريطة آخر موضع في كل سورة (مفتاح مستقل
  // عن آخر قراءة العام وعن الختمة)، وهدف الاستئناف الملتقط عند دخول
  // السورة الحالية (قبل أن يحدّثه التنقل داخلها).
  const resumeMapRef = useRef<Record<string, SurahResumePosition> | null>(null);
  const [resumeTarget, setResumeTarget] = useState<
    (SurahResumePosition & { surahNumber: number; surahName: string }) | null
  >(null);
  // الصفحة التي دخل بها المستخدم السورة الحالية — الشارة تظهر فقط
  // ما دام عليها، وتختفي بمجرد تقليب صفحة داخل السورة.
  const entryPageRef = useRef<number | null>(null);

  const getResumeMap = useCallback(() => {
    if (resumeMapRef.current === null) {
      try {
        resumeMapRef.current = parseResumeBySurah(
          localStorage.getItem(RESUME_BY_SURAH_KEY)
        );
      } catch {
        resumeMapRef.current = {};
      }
    }
    return resumeMapRef.current;
  }, []);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    clearHideTimer();
    if (!activeModal && !reciterSheetOpen) {
      hideTimerRef.current = setTimeout(() => {
        // لا إخفاء والتركيز داخل الترويسة (4-3): يُؤجَّل
        // الإخفاء ما دام مستخدم لوحة مفاتيح/قارئ شاشة فيها.
        if (
          headerRef.current &&
          document.activeElement &&
          headerRef.current.contains(document.activeElement)
        ) {
          scheduleAutoHideRef.current();
          return;
        }
        setControlsVisible(false);
      }, 3000);
    }
  }, [clearHideTimer, activeModal, reciterSheetOpen]);
  const scheduleAutoHideRef = useRef(scheduleAutoHide);
  scheduleAutoHideRef.current = scheduleAutoHide;

  useEffect(() => {
    if (controlsVisible && !activeModal && !reciterSheetOpen) {
      scheduleAutoHide();
    } else {
      clearHideTimer();
    }
    return () => clearHideTimer();
  }, [controlsVisible, activeModal, reciterSheetOpen, scheduleAutoHide, clearHideTimer]);

  useEffect(() => {
    onControlsVisibleChange?.(controlsVisible);
  }, [controlsVisible, onControlsVisibleChange]);

  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Measure actual available viewport height/width for full-screen edge-to-edge uniform scaling
  const measureViewport = useCallback(() => {
    const el = viewportRef.current;
    if (el && el.clientWidth > 0 && el.clientHeight > 0) {
      setViewportSize((prev) =>
        prev.width === el.clientWidth && prev.height === el.clientHeight
          ? prev
          : { width: el.clientWidth, height: el.clientHeight }
      );
    } else if (typeof window !== 'undefined') {
      const w = window.innerWidth;
      const h = Math.round(window.visualViewport?.height ?? window.innerHeight);
      setViewportSize((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
    }
  }, []);

  useLayoutEffect(() => {
    measureViewport();
    const el = viewportRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureViewport);
      observer.observe(el);
    }
    window.addEventListener('resize', measureViewport);
    window.addEventListener('orientationchange', measureViewport);
    window.visualViewport?.addEventListener('resize', measureViewport);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureViewport);
      window.removeEventListener('orientationchange', measureViewport);
      window.visualViewport?.removeEventListener('resize', measureViewport);
    };
  }, [measureViewport]);

  // Uniform scale calculation: scale = max(width / 510.236, height / 729.448)
  const layout = useMemo(() => {
    return calculateMushafScale(viewportSize, {
      width: MUSHAF_PAGE_WIDTH,
      height: MUSHAF_PAGE_HEIGHT,
    });
  }, [viewportSize]);

  // تكبير حي أثناء الإيماءة (الجولة ٤، 3-10): القرص والمنزلق
  // يحدّثان العرض محلياً عند كل حركة، والحفظ (localStorage عبر
  // onChangePageZoom) يحدث مرة عند انتهاء الإيماءة فقط — لا
  // كتابة متزامنة عند كل pointermove على مسار إيماءة سلسة.
  const [liveZoom, setLiveZoom] = useState<number | null>(null);
  const liveZoomRef = useRef<number | null>(null);
  // (كونان 1.6.2) دفاع أخير: مهما وصل pageZoom (100000٪ من
  // استيراد قديم مثلاً) فالمعروض وأزرار الخطوة والمنزلق تعمل
  // دائماً داخل 60..130 — لا تعليق خارج النطاق.
  const effectiveZoom = clampPageZoom(liveZoom ?? pageZoom);
  const previewZoom = useCallback((zoom: number) => {
    const clamped = clampPageZoom(zoom);
    liveZoomRef.current = clamped;
    setLiveZoom(clamped);
  }, []);
  const commitZoom = useCallback(
    (zoom: number) => {
      liveZoomRef.current = null;
      setLiveZoom(null);
      onChangePageZoom(clampPageZoom(zoom));
    },
    [onChangePageZoom]
  );
  const commitLiveZoom = useCallback(() => {
    if (liveZoomRef.current !== null) commitZoom(liveZoomRef.current);
  }, [commitZoom]);

  const zoomFactor = clampPageZoom(effectiveZoom) / 100;
  const pageWidthPx = Math.round(layout.scaledWidth * zoomFactor);
  const pageHeightPx = Math.round(layout.scaledHeight * zoomFactor);
  const maxPanX = Math.max(0, (pageWidthPx - viewportSize.width) / 2);
  const maxPanY = Math.max(0, (pageHeightPx - viewportSize.height) / 2);

  // إبقاء الشاشة مضيئة أثناء القراءة (177): القارئ مثبَّت فقط في
  // تبويب المصحف، فيُفعَّل القفل هنا ويُحرَّر عند مغادرة التبويب.
  useWakeLock(keepAwake);

  // عرض صفحتين متجاورتين (183): فرع عرض مضاف بالكامل — أفقي +
  // عرض ≥ 700 + المفتاح مفعّل. مسار الصفحة الواحدة (تقليب ±1،
  // مقياس cover، حدود السحب) لا يُمسّ إطلاقاً.
  const isLandscape = viewportSize.width > viewportSize.height;
  const spreadActive = spreadEnabled && isLandscape && viewportSize.width >= 700 && !textMode;
  const spreadPair = useMemo(() => getSpreadPair(currentPage), [currentPage]);
  const spreadLayout = useMemo(
    () =>
      calculateSpreadScale(viewportSize, {
        width: MUSHAF_PAGE_WIDTH,
        height: MUSHAF_PAGE_HEIGHT,
      }),
    [viewportSize]
  );
  const spreadPageWidthPx = Math.round(spreadLayout.scaledWidth);
  const spreadPageHeightPx = Math.round(spreadLayout.scaledHeight);
  // F5 (1.4.16): فراغ بعرض صفحة قبل الصفحة المنفردة (1 أو 604)
  // فتستقر في النصف الأيمن حسب هندسة العرض، لا في المنتصف.
  const spreadSoloSpacerPx = spreadActive
    ? Math.round(spreadSoloSpacerWidthPx(spreadLayout, spreadPair))
    : 0;
  const [spreadPartnerUrl, setSpreadPartnerUrl] = useState<string | null>(null);

  // تحميل صورة الصفحة الشريكة في العرض المزدوج (عبر خريطة URLs نفسها):
  // الشريك هو صفحة الزوج التي ليست الصفحة الحالية.
  const spreadPartnerPage =
    spreadPair.left === currentPage ? spreadPair.right : spreadPair.left;
  useEffect(() => {
    if (!spreadActive || spreadPartnerPage === null) {
      setSpreadPartnerUrl(null);
      return;
    }
    const partner = spreadPartnerPage;
    const cached = svgObjectUrlMapRef.current.get(partner);
    if (cached) {
      setSpreadPartnerUrl(cached);
      return;
    }
    let cancelled = false;
    fetchAndCacheMushafSvg(partner)
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.objectUrl);
          return;
        }
        setSpreadPartnerUrl(storeSvgObjectUrl(partner, res.objectUrl));
      })
      .catch(() => {
        if (!cancelled) setSpreadPartnerUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [spreadActive, spreadPartnerPage, storeSvgObjectUrl]);

  // تكبير بإصبعين (184): مواضع الإصبعين ومسافتهما الابتدائية.
  // القرص يضبط pageZoom نفسه (60..130) — بلا حالة تكبير منفصلة.
  const pinchRef = useRef<{
    pointers: Map<number, { x: number; y: number }>;
    startDist: number;
    startZoom: number;
  } | null>(null);

  const applyStageTransform = useCallback(
    (x: number, y: number, opacity = 1, transition = 'none') => {
      const el = pageStageRef.current;
      if (!el) return;
      el.style.transition = transition;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      el.style.opacity = String(opacity);
    },
    []
  );

  // Handle smooth incoming settle after a swipe flip, or clean instant reset on non-swipe page changes
  useLayoutEffect(() => {
    panOffsetRef.current = { x: 0, y: 0 };
    const enterX = pendingEnterOffsetRef.current;
    if (enterX !== null) {
      pendingEnterOffsetRef.current = null;
      applyStageTransform(enterX, 0, 0.25, 'none');

      if (enterTimerRef.current) {
        clearTimeout(enterTimerRef.current);
      }

      let raf1 = 0;
      let raf2 = 0;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          applyStageTransform(
            0,
            0,
            1,
            'transform 170ms cubic-bezier(0.22, 1, 0.36, 1), opacity 170ms ease-out'
          );
          enterTimerRef.current = setTimeout(() => {
            applyStageTransform(0, 0, 1, 'none');
            isTransitioningRef.current = false;
            enterTimerRef.current = null;
          }, 180);
        });
      });

      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    if (!dragStartRef.current?.active && !isTransitioningRef.current) {
      applyStageTransform(0, 0, 1, 'none');
    }
  }, [currentPage, applyStageTransform]);

  // Clamp DOM pan offset cleanly when zoom or viewport changes without triggering drag resets
  useLayoutEffect(() => {
    const clampedX = clampValue(panOffsetRef.current.x, -maxPanX, maxPanX);
    const clampedY = clampValue(panOffsetRef.current.y, -maxPanY, maxPanY);
    panOffsetRef.current = { x: clampedX, y: clampedY };
    if (!dragStartRef.current?.active && !isTransitioningRef.current) {
      applyStageTransform(clampedX, clampedY, 1, 'none');
    }
  }, [maxPanX, maxPanY, applyStageTransform]);

  useEffect(() => {
    setPageJumpInput(String(currentPage));
  }, [currentPage]);

  // Derive current Surah & Juz from AlQuran Cloud meta page references
  const pageStartRef = useMemo(() => {
    return meta?.pages.references?.[currentPage - 1] ?? null;
  }, [meta, currentPage]);

  const nextPageStartRef = useMemo(() => {
    return meta?.pages.references?.[currentPage] ?? null;
  }, [meta, currentPage]);

  const primarySurah = useMemo(() => {
    const surahNum = pageStartRef?.surah ?? (currentPage === 1 ? 1 : 2);
    const ref = meta?.surahs.references.find((s) => s.number === surahNum);
    return {
      surahNumber: surahNum,
      surahName:
        ref?.name ??
        (surahNum === 1 ? 'سُورَةُ ٱلْفَاتِحَةِ' : `سورة رقم ${toArabicDigits(surahNum)}`),
    };
  }, [meta, pageStartRef, currentPage]);

  const currentJuz = useMemo(() => {
    if (!pageStartRef || !meta?.juzs.references) return 1;
    return resolveJuzFromMeta(
      meta.juzs.references,
      pageStartRef.surah,
      pageStartRef.ayah
    );
  }, [meta, pageStartRef]);

  const warmPageObjectUrl = useCallback(async (page: number) => {
    if (page < 1 || page > 604) return;
    if (svgObjectUrlMapRef.current.has(page)) return;
    try {
      const res = await fetchAndCacheMushafSvg(page);
      storeSvgObjectUrl(page, res.objectUrl);
    } catch {
      // silent prewarm failure
    }
  }, [storeSvgObjectUrl]);

  // تدفئة/تحميل مسبق للصفحات المجاورة في وقت الخمول (الجولة ٤،
  // 3-6): تحليل SVG المجاورين وجلب ±٢ كانا ينافسان حركة
  // التقليب على الخيط الرئيسي. الآن يُجدولان بعد استقرار
  // الصفحة الحالية (requestIdleCallback أو مهلة قصيرة)،
  // ويُلغى جدول صفحة تجاوزها تقليب أحدث. (تخطي إعادة تطبيع
  // النسخة المطبّعة نفسها داخل cache.ts — خارج ملكية هذا
  // الجزء؛ موثّق في تقرير الجولة.)
  const warmIdleHandleRef = useRef<number | null>(null);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const scheduleAdjacentWarm = useCallback(
    (page: number) => {
      const ric = (
        window as Window & {
          requestIdleCallback?: (
            cb: () => void,
            opts?: { timeout: number }
          ) => number;
          cancelIdleCallback?: (id: number) => void;
        }
      ).requestIdleCallback;
      const cic = (
        window as Window & { cancelIdleCallback?: (id: number) => void }
      ).cancelIdleCallback;
      if (warmIdleHandleRef.current !== null) {
        if (cic) cic(warmIdleHandleRef.current);
        else clearTimeout(warmIdleHandleRef.current);
        warmIdleHandleRef.current = null;
      }
      const run = () => {
        warmIdleHandleRef.current = null;
        if (currentPageRef.current !== page) return;
        void warmPageObjectUrl(page - 1);
        void warmPageObjectUrl(page + 1);
        void preloadMushafSvg(page - 2);
        void preloadMushafSvg(page + 2);
      };
      warmIdleHandleRef.current = ric
        ? ric(run, { timeout: 1200 })
        : window.setTimeout(run, 350);
    },
    [warmPageObjectUrl]
  );

  const pruneDistantObjectUrls = useCallback((anchorPage: number) => {
    for (const [p, url] of svgObjectUrlMapRef.current.entries()) {
      if (Math.abs(p - anchorPage) > 4) {
        URL.revokeObjectURL(url);
        svgObjectUrlMapRef.current.delete(p);
      }
    }
  }, []);

  const loadPageSvg = useCallback(
    async (page: number) => {
      const seq = ++loadSeqRef.current;
      setError(null);

      const memoryCachedUrl = svgObjectUrlMapRef.current.get(page);
      if (memoryCachedUrl) {
        setPageSvgUrl(memoryCachedUrl);
        setFromCache(true);
        setLoading(false);
        pruneDistantObjectUrls(page);
        scheduleAdjacentWarm(page);
        return;
      }

      setLoading((prev) => prev || !svgObjectUrlMapRef.current.size);
      try {
        const res = await fetchAndCacheMushafSvg(page);
        const storedUrl = storeSvgObjectUrl(page, res.objectUrl);
        if (loadSeqRef.current !== seq || storedUrl === null) {
          return;
        }
        setPageSvgUrl(storedUrl);
        setFromCache(res.fromCache);
        pruneDistantObjectUrls(page);

        // Warm adjacent pages into memory + Cache API for instant
        // zero-flicker swipes — في وقت الخمول لا أثناء التقليب (3-6).
        scheduleAdjacentWarm(page);
      } catch (err) {
        if (loadSeqRef.current !== seq) return;
        setPageSvgUrl(null);
        setError(
          userErrorMessage(
            err,
            'تعذر تحميل صفحة المصحف. تحقق من الاتصال بالإنترنت.'
          )
        );
      } finally {
        if (loadSeqRef.current === seq) {
          setLoading(false);
        }
      }
    },
    [pruneDistantObjectUrls, scheduleAdjacentWarm, storeSvgObjectUrl]
  );

  useEffect(() => {
    void loadPageSvg(currentPage);
  }, [currentPage, loadPageSvg]);

  // Cleanup all cached object URLs & transition timers on unmount
  useEffect(() => {
    svgUrlsDisposedRef.current = false;
    return () => {
      svgUrlsDisposedRef.current = true;
      if (warmIdleHandleRef.current !== null) {
        const cic = (
          window as Window & { cancelIdleCallback?: (id: number) => void }
        ).cancelIdleCallback;
        if (cic) cic(warmIdleHandleRef.current);
        else clearTimeout(warmIdleHandleRef.current);
        warmIdleHandleRef.current = null;
      }
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (enterTimerRef.current) clearTimeout(enterTimerRef.current);
      for (const url of svgObjectUrlMapRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      svgObjectUrlMapRef.current.clear();
    };
  }, []);

  // التقاط هدف الاستئناف عند دخول سورة: موضعها المحفوظ من زيارة سابقة.
  // يُعلن قبل أثر الحفظ أدناه حتى لا يلتقط الأثرُ الموضعَ الجديد.
  useEffect(() => {
    entryPageRef.current = currentPage;
    const saved = getResumeForSurah(getResumeMap(), primarySurah.surahNumber);
    const surahStartPage = resolvePageFromMeta(
      meta?.pages.references,
      primarySurah.surahNumber,
      1
    );
    const pageRefs = meta?.pages.references ?? [];
    let surahEndPage = 604;
    for (let i = 0; i < pageRefs.length; i++) {
      if (pageRefs[i].surah > primarySurah.surahNumber) {
        surahEndPage = Math.max(surahStartPage, i + 1);
        break;
      }
    }
    if (
      saved &&
      saved.page !== currentPage &&
      saved.page >= surahStartPage &&
      saved.page <= surahEndPage
    ) {
      setResumeTarget({
        ...saved,
        surahNumber: primarySurah.surahNumber,
        surahName: primarySurah.surahName,
      });
    } else {
      setResumeTarget(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primarySurah.surahNumber, primarySurah.surahName]);

  // آخر صفحة في السورة الحالية (170): صفحة بداية السورة التالية
  // ناقص 1، أو 604 لآخر سورة. refs[i] صفحة i+1، فأول مرجع لسورة
  // لاحقة عند الفهرس i يعني أن آخر صفحة الحالية هي i.
  const lastPageOfSurah = useMemo(() => {
    const refs = meta?.pages.references;
    if (!refs || refs.length === 0) return 604;
    for (let i = 0; i < refs.length; i++) {
      if (refs[i].surah > primarySurah.surahNumber) return Math.max(1, i);
    }
    return 604;
  }, [meta, primarySurah.surahNumber]);

  // Persist last read position by page
  useEffect(() => {
    onUpdateLastRead({
      page: currentPage,
      surahNumber: primarySurah.surahNumber,
      surahName: primarySurah.surahName,
      ayahNumber: pageStartRef?.ayah ?? 1,
      updatedAt: Date.now(),
    });
    // موضع الاستئناف الخاص بهذه السورة (مفتاح مستقل عن الختمة).
    // 170: عند بلوغ آخر صفحة في السورة يُمسح الموضع فتُعاد فتحتها
    // إلى صفحتها الأولى.
    const next = withResumeUpdatedOrCleared(
      getResumeMap(),
      primarySurah.surahNumber,
      currentPage,
      pageStartRef?.ayah ?? 1,
      lastPageOfSurah
    );
    resumeMapRef.current = next;
    try {
      localStorage.setItem(RESUME_BY_SURAH_KEY, JSON.stringify(next));
    } catch {
      // فشل الحفظ يُعلَن لا يُبتلع (2-1).
      notifyStorageSaveFailed();
    }
  }, [
    currentPage,
    primarySurah.surahNumber,
    primarySurah.surahName,
    pageStartRef?.ayah,
    lastPageOfSurah,
    onUpdateLastRead,
    getResumeMap,
  ]);

  const currentPageAnchor = useMemo(
    () => getFirstAyahForPage(meta, currentPage),
    [meta, currentPage]
  );

  const activeAudioLocation = useMemo(
    () => getLocationForGlobalAyah(meta, activeAyahGlobalNumber),
    [meta, activeAyahGlobalNumber]
  );

  const audioPage = activeAudioLocation?.page ?? null;

  // Fetch cached/live page text metadata while audio is playing to display active ayah indicator
  useEffect(() => {
    if (!activeTrack) {
      setCurrentPageData(null);
      return;
    }
    let cancelled = false;
    fetchMushafPage(currentPage)
      .then((res) => {
        if (!cancelled) setCurrentPageData(res.data);
      })
      .catch(() => {
        if (!cancelled) setCurrentPageData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTrack, currentPage]);

  // Detect manual user page navigation vs auto-follow page flips
  useEffect(() => {
    if (lastAutoFlippedPageRef.current === currentPage) {
      lastAutoFlippedPageRef.current = null;
      setIsSyncedToAudio(true);
      return;
    }

    // Manual navigation: user navigated away from audioPage, or returned to audioPage
    if (activeTrack && audioPage !== null) {
      setIsSyncedToAudio(audioPage === currentPage);
    }
  }, [currentPage]);

  // Auto-follow: flip page automatically when active recited ayah moves to a new page
  useEffect(() => {
    if (!isPlaying || !isSyncedToAudio || !activeAudioLocation) {
      return;
    }

    const nextAudioPage = activeAudioLocation.page;
    if (dragStartRef.current?.active || isTransitioningRef.current) return;

    if (nextAudioPage !== currentPage) {
      lastAutoFlippedPageRef.current = nextAudioPage;
      onChangePage(nextAudioPage);
    }
  }, [isPlaying, isSyncedToAudio, activeAudioLocation, currentPage, onChangePage]);

  const currentReciter = useMemo(
    () => reciters.find((r) => r.id === selectedReciterId) ?? reciters[0] ?? null,
    [reciters, selectedReciterId]
  );

  const isPageBookmarked = bookmarks.some((b) => b.page === currentPage && b.type === 'page');
  const isPageCompleted = completedPages.includes(currentPage);

  const isAudioSyncedOnCurrentPage = Boolean(
    activeTrack &&
      (audioPage !== null
        ? audioPage === currentPage
        : activeTrack.surahNumber === currentPageAnchor.surahNumber)
  );

  const isPlayingCurrentPage = isAudioSyncedOnCurrentPage && isPlaying;

  const isAudioOnDifferentPage = Boolean(
    activeTrack &&
      activeTrack.kind === 'surah' &&
      audioPage !== null &&
      audioPage !== currentPage &&
      !isSyncedToAudio
  );

  const startPlaybackFromCurrentPage = useCallback(async () => {
    setSyncNotice(null);
    if (!currentReciter || currentReciter.moshaf.length === 0) {
      setReciterSheetOpen(true);
      return;
    }

    const targetSurah = currentPageAnchor.surahNumber;
    const targetSurahRef = meta?.surahs.references.find((s) => s.number === targetSurah);
    const targetSurahName =
      targetSurahRef?.name ??
      (targetSurah === primarySurah.surahNumber
        ? primarySurah.surahName
        : `سورة رقم ${toArabicDigits(targetSurah)}`);

    const moshaf = currentReciter.moshaf.find((m) =>
      getAvailableSurahsForMoshaf(m).has(targetSurah)
    );

    if (!moshaf) {
      setSyncNotice('هذه السورة غير متوفرة لدى القارئ المختار، اختر قارئاً آخر.');
      setReciterSheetOpen(true);
      return;
    }

    const availableSet = getAvailableSurahsForMoshaf(moshaf);
    const queueSurahs = (meta?.surahs.references ?? [])
      .filter((s) => availableSet.has(s.number))
      .map((s) => ({ number: s.number, name: s.name }));

    setIsSyncedToAudio(true);
    await jumpToSurahAyah(
      currentReciter,
      moshaf,
      targetSurah,
      targetSurahName,
      currentPageAnchor.ayahNumber,
      queueSurahs.length > 0
        ? queueSurahs
        : [{ number: targetSurah, name: targetSurahName }],
      currentPageAnchor.globalAyahNumber
    );
  }, [
    currentPageAnchor,
    currentReciter,
    jumpToSurahAyah,
    meta,
    primarySurah.surahName,
    primarySurah.surahNumber,
  ]);

  const handlePlayPageSurah = async () => {
    if (isAudioSyncedOnCurrentPage) {
      togglePlayPause();
      return;
    }
    await startPlaybackFromCurrentPage();
  };

  // Text mode: keep the reader's current page in sync with the text the
  // user is actually reading, so last-read, bookmarks and the return to
  // page-image mode all land on the right page.
  const handleTextVisiblePageChange = useCallback(
    (page: number) => {
      if (page < 1 || page > 604 || page === currentPage) return;
      onChangePage(page);
    },
    [currentPage, onChangePage]
  );

  useEffect(() => {
    if (!syncNotice) return;
    const t = setTimeout(() => setSyncNotice(null), 4000);
    return () => clearTimeout(t);
  }, [syncNotice]);

  const activeAyahHighlight = useMemo(() => {
    if (!activeTrack || !activeAudioLocation || audioPage !== currentPage) {
      return null;
    }

    const pageAyahs =
      currentPageData && currentPageData.number === currentPage && Array.isArray(currentPageData.ayahs)
        ? currentPageData.ayahs.map((a) => ({
            number: a.number,
            numberInSurah: a.numberInSurah,
            text: a.text,
            surahNumber: a.surah?.number ?? activeAudioLocation.surahNumber,
          }))
        : null;

    return computeAyahHighlightRect({
      page: currentPage,
      surahNumber: activeAudioLocation.surahNumber,
      ayahNumberInSurah: activeAudioLocation.ayahNumberInSurah,
      globalAyahNumber: activeAudioLocation.globalAyahNumber,
      ayahsOnPage: pageAyahs,
      pageStartSurah: pageStartRef?.surah,
      pageStartAyah: pageStartRef?.ayah,
      nextPageStartSurah: nextPageStartRef?.surah,
      nextPageStartAyah: nextPageStartRef?.ayah,
    });
  }, [
    activeTrack,
    activeAudioLocation,
    audioPage,
    currentPage,
    currentPageData,
    pageStartRef?.surah,
    pageStartRef?.ayah,
    nextPageStartRef?.surah,
    nextPageStartRef?.ayah,
  ]);

  const runSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    setSearchedOnce(true);
    setSearchVisibleCount(60);
    try {
      const res = await searchQuran(searchQuery);
      setSearchResults(res.matches);
      setSearchCount(res.count);
    } catch (err) {
      setSearchError(userErrorMessage(err, 'فشل البحث في القرآن الكريم'));
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  const handleJumpToMatch = (match: SearchMatch) => {
    const resolvedPage =
      match.page ??
      resolvePageFromMeta(
        meta?.pages.references,
        match.surah.number,
        match.numberInSurah
      );
    setActiveModal(null);
    onChangePage(resolvedPage);
  };

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // الأرقام العربية (١٢٣) تُحوَّل إلى لاتينية أولاً — Number('١٢') = NaN.
    const num = parsePageNumber(pageJumpInput);
    if (num !== null && num >= 1 && num <= 604) {
      setPageJumpError(null);
      setActiveModal(null);
      onChangePage(num);
    } else {
      setPageJumpError('أدخل رقم صفحة صحيحاً بين ١ و٦٠٤.');
    }
  };

  // حفظ/إزالة الصفحة الحالية كعلامة مرجعية من قائمة الصفحة.
  const handleToggleCurrentPageBookmark = () => {
    onToggleBookmark({
      id: `${currentPage}`,
      type: 'page',
      page: currentPage,
      surahNumber: primarySurah.surahNumber,
      surahName: primarySurah.surahName,
      createdAt: Date.now(),
    });
  };

  // Pointer pan + swipe / mouse drag handlers (Arabic RTL book: right = next page, left = prev page)
  // Direct DOM transform updates via pageStageRef avoid React re-renders during drag.
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isTransitioningRef.current) return;
    if (activeModal !== null || reciterSheetOpen) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // قرص بإصبعين (184): إصبع ثانٍ أثناء سحب نشط يبدأ القرص بدل
    // سحب جديد — يضبط pageZoom نفسه (60..130). لا قرص في العرض
    // المزدوج (صفحتان باحتواء ثابت).
    if (dragStartRef.current?.active && !spreadActive) {
      const first = dragStartRef.current;
      if (e.pointerId !== first.pointerId) {
        const dist = Math.hypot(e.clientX - first.lastX, e.clientY - first.lastY);
        if (dist > 10 && !pinchRef.current) {
          pinchRef.current = {
            pointers: new Map([
              [first.pointerId, { x: first.lastX, y: first.lastY }],
              [e.pointerId, { x: e.clientX, y: e.clientY }],
            ]),
            startDist: dist,
            startZoom: clampPageZoom(effectiveZoom),
          };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore pointer capture unsupported
          }
          return;
        }
      }
      return;
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture unsupported
    }
    dragStartRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startPanX: panOffsetRef.current.x,
      startPanY: panOffsetRef.current.y,
      t: Date.now(),
      lockedAxis: null,
      lastSwipeDeltaX: 0,
      hasFlipped: false,
      active: true,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    // قرص نشط: حدّث موضع الإصبع واحسب التكبير من المسافة.
    const pinch = pinchRef.current;
    if (pinch) {
      if (!pinch.pointers.has(e.pointerId)) return;
      pinch.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = Array.from(pinch.pointers.values());
      if (pts.length >= 2) {
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        previewZoom(computePinchZoom(pinch.startDist, dist, pinch.startZoom));
      }
      return;
    }

    const drag = dragStartRef.current;
    if (!drag?.active || drag.pointerId !== e.pointerId || isTransitioningRef.current) return;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;

    drag.lockedAxis = determineSwipeAxis(dx, dy, drag.lockedAxis, 8);
    if (!drag.lockedAxis) return;

    const visual = computeDragVisualOffset({
      dx,
      dy,
      lockedAxis: drag.lockedAxis,
      startPanX: drag.startPanX,
      startPanY: drag.startPanY,
      maxPanX,
      maxPanY,
      currentPage,
    });

    panOffsetRef.current = { x: visual.nextPanX, y: visual.nextPanY };
    drag.lastSwipeDeltaX = visual.swipeDeltaX;
    applyStageTransform(visual.translateX, visual.translateY, 1, 'none');
  };

  const finishSwipeCancel = (targetPanX: number, targetPanY: number, hadSwipeOffset: boolean) => {
    if (!hadSwipeOffset) {
      applyStageTransform(targetPanX, targetPanY, 1, 'none');
      return;
    }
    isTransitioningRef.current = true;
    applyStageTransform(
      targetPanX,
      targetPanY,
      1,
      'transform 170ms cubic-bezier(0.22, 1, 0.36, 1)'
    );
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(() => {
      applyStageTransform(targetPanX, targetPanY, 1, 'none');
      isTransitioningRef.current = false;
      transitionTimerRef.current = null;
    }, 175);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    // نهاية القرص: رفع إصبع ينهي الإيماءة كلها (بلا تقليب صفحة).
    if (pinchRef.current) {
      if (pinchRef.current.pointers.has(e.pointerId)) {
        pinchRef.current.pointers.delete(e.pointerId);
        if (pinchRef.current.pointers.size < 2) {
          pinchRef.current = null;
          dragStartRef.current = null;
          // انتهت الإيماءة: حفظ واحد للتكبير النهائي (3-10).
          commitLiveZoom();
        }
      }
      return;
    }
    const drag = dragStartRef.current;
    if (!drag?.active || drag.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const dt = Date.now() - drag.t;
    const alreadyFlipped = drag.hasFlipped;

    dragStartRef.current = null;

    if (alreadyFlipped || isTransitioningRef.current) return;

    // Tap (<10px displacement, <300ms) toggles controls visibility with ~3s auto-hide
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 300) {
      setControlsVisible((prev) => {
        const next = !prev;
        if (!next) {
          clearHideTimer();
        }
        return next;
      });
      return;
    }

    const finalAxis = determineSwipeAxis(dx, dy, drag.lockedAxis, 8);
    const finalVisual = computeDragVisualOffset({
      dx,
      dy,
      lockedAxis: finalAxis,
      startPanX: drag.startPanX,
      startPanY: drag.startPanY,
      maxPanX,
      maxPanY,
      currentPage,
    });
    panOffsetRef.current = { x: finalVisual.nextPanX, y: finalVisual.nextPanY };

    const release = evaluateSwipeRelease({
      swipeDeltaX: finalVisual.swipeDeltaX,
      dt,
      lockedAxis: finalAxis,
      viewportWidth: viewportSize.width,
      currentPage,
    });

    if (release.targetPage === null) {
      finishSwipeCancel(
        panOffsetRef.current.x,
        panOffsetRef.current.y,
        Math.abs(finalVisual.swipeDeltaX) > 0.5
      );
      return;
    }

    // Lock further pointer input until single eased page transition completes
    drag.hasFlipped = true;
    isTransitioningRef.current = true;
    const targetPage = release.targetPage;
    void warmPageObjectUrl(targetPage);

    applyStageTransform(
      release.exitOffsetX,
      panOffsetRef.current.y,
      0.15,
      'transform 125ms cubic-bezier(0.32, 0, 0.67, 0), opacity 125ms ease-out'
    );

    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(() => {
      transitionTimerRef.current = null;
      pendingEnterOffsetRef.current = release.enterOffsetX;
      onChangePage(targetPage);
    }, 125);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pinchRef.current) {
      if (pinchRef.current.pointers.has(e.pointerId)) {
        pinchRef.current.pointers.delete(e.pointerId);
        if (pinchRef.current.pointers.size < 2) {
          pinchRef.current = null;
          dragStartRef.current = null;
          // انتهت الإيماءة: حفظ واحد للتكبير النهائي (3-10).
          commitLiveZoom();
        }
      }
      return;
    }
    const drag = dragStartRef.current;
    if (!drag?.active || drag.pointerId !== e.pointerId) return;
    const hadSwipeOffset = Math.abs(drag.lastSwipeDeltaX) > 0.5;
    dragStartRef.current = null;
    if (!isTransitioningRef.current) {
      finishSwipeCancel(panOffsetRef.current.x, panOffsetRef.current.y, hadSwipeOffset);
    }
  };

  // تسمية صورة الصفحة (3-14): اسم بلا تكرار «سورة سورة»، وصفحة
  // العرض المزدوج الثانية تُنسب لسورة بدايتها هي من بيانات الفهرس،
  // لا لسورة الصفحة الأساسية؛ وعند غياب البيانات تُحذف النسبة.
  const primarySurahLabel = `سورة ${cleanSurahName(primarySurah.surahName)}`;
  const spreadPartnerSurahLabel = (() => {
    if (spreadPartnerPage === null) return null;
    const ref = meta?.pages.references?.[spreadPartnerPage - 1];
    const surah = ref
      ? meta?.surahs.references.find((s) => s.number === ref.surah)
      : undefined;
    return surah ? `سورة ${cleanSurahName(surah.name)}` : null;
  })();

  const filteredSurahs = useMemo(() => {
    const list = meta?.surahs.references ?? [];
    const q = surahFilter.trim();
    if (!q) return list;
    // تطبيع الطرفين (4-13): «البقرة» بلا تشكيل تجد الاسم المشكّل.
    const normalizedQ = normalizeArabicSearch(q);
    return list.filter(
      (s) =>
        normalizeArabicSearch(s.name).includes(normalizedQ) ||
        s.englishName.toLowerCase().includes(q.toLowerCase()) ||
        String(s.number) === normalizedQ
    );
  }, [meta, surahFilter]);

  return (
    <div
      className={`relative flex-1 min-h-0 w-full h-full overflow-hidden ${
        isDark ? 'bg-[#14110c]' : 'bg-[#FAF6EC]'
      }`}
    >
      {/* Compact Floating Header with Single Menu Button */}
      <h1 className="sr-only">
        المصحف — {primarySurahLabel}، صفحة {toArabicDigits(currentPage)}
      </h1>
      <header
        ref={(el) => {
          headerRef.current = el;
          // inert + visibility (4-3): الترويسة المخفية لا تصلها
          // لوحة المفاتيح ولا قارئ الشاشة ولا تُفعَّل وهي غائبة.
          if (el) {
            (el as HTMLElement & { inert: boolean }).inert = !controlsVisible;
          }
        }}
        aria-hidden={!controlsVisible}
        onClick={(e) => {
          e.stopPropagation();
          scheduleAutoHide();
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          scheduleAutoHide();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          scheduleAutoHide();
        }}
        className={
          'fixed top-0 left-0 right-0 z-30 pt-safe border-b border-neutral-200 bg-white/95 backdrop-blur-md dark:border-neutral-800 dark:bg-black/95 transition-opacity duration-300 ' +
          (controlsVisible
            ? 'visible opacity-100'
            : 'invisible pointer-events-none opacity-0')
        }
      >
        <div className="mx-auto flex max-w-4xl items-center justify-start gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => {
              setPageJumpInput(String(currentPage));
              setActiveModal('menu');
            }}
            aria-label="القائمة"
            title="القائمة"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-black hover:bg-neutral-50 dark:border-neutral-800 dark:bg-black dark:text-white dark:hover:bg-neutral-900 transition-colors shadow-xs active:scale-95"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
          {/* زر «استمع» المباشر (1.4.16): السورة الحالية بالقارئ
              الافتراضي عبر handlePlayPageSurah نفسه — بلا محرك ثانٍ.
              حين التلاوة على صفحة أخرى يختفي هنا لأن الشريط السياقي
              أسفل يعرض «استمع من هذه الصفحة» للفعل نفسه (2-2). */}
          {!isAudioOnDifferentPage && (
            <ListenButton
              surahName={primarySurah.surahName}
              reciterName={currentReciter?.name ?? null}
              isPlaying={isPlayingCurrentPage}
              onListen={() => void handlePlayPageSurah()}
            />
          )}
        </div>
      </header>

      {/* Text mode: flowing Uthmani text, continuous scroll (no framed page image) */}
      {textMode ? (
        <TextReader
          surahNumber={primarySurah.surahNumber}
          surahName={primarySurah.surahName}
          meta={meta}
          anchorGlobalAyah={currentPageAnchor.globalAyahNumber}
          audioGlobalAyah={activeAyahGlobalNumber}
          isAudioPlaying={isPlaying}
          hasActiveAudio={activeTrack !== null}
          textSizePercent={effectiveZoom}
          baseFontSizePx={fontSize}
          quranFontId={quranFontId}
          onChangeQuranFont={onChangeQuranFont}
          onChangeFontSize={onChangeFontSize}
          tafsirBookId={tafsirBookId}
          tafsirFontSize={tafsirFontSize}
          onChangeTafsirFontSize={onChangeTafsirFontSize}
          isDark={isDark}
          textPageMode={textPageMode}
          onChangeTextPageMode={onChangeTextPageMode}
          autoScrollEnabled={autoScrollEnabled}
          autoScrollSpeed={autoScrollSpeed}
          onVisiblePageChange={handleTextVisiblePageChange}
          onToggleControls={() =>
            setControlsVisible((prev) => {
              if (prev) clearHideTimer();
              return !prev;
            })
          }
        />
      ) : (
      /* Authentic Madani Mushaf SVG Page Canvas: Edge-to-edge uniform scaling with DOM-direct swipe/pan */
      <main
        ref={viewportRef}
        dir="ltr"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerCancel}
        className={`w-full h-full touch-none select-none cursor-grab active:cursor-grabbing overflow-hidden flex items-center justify-center ${
          isDark ? 'bg-[#14110c]' : 'bg-[#FAF6EC]'
        }`}
      >
        <div
          ref={pageStageRef}
          className={`relative shrink-0 flex items-center justify-center ${
            isDark ? 'bg-[#14110c]' : 'bg-[#FAF6EC]'
          }`}
          style={
            spreadActive
              ? {
                  width: `${spreadPageWidthPx * 2}px`,
                  height: `${spreadPageHeightPx}px`,
                  willChange: 'transform, opacity',
                }
              : {
                  width: `${pageWidthPx}px`,
                  height: `${pageHeightPx}px`,
                  willChange: 'transform, opacity',
                }
          }
        >
          {loading && !pageSvgUrl ? (
            <div
              dir="rtl"
              className="flex flex-col items-center justify-center gap-3 text-sm text-neutral-700 dark:text-neutral-300"
            >
              <Loader2 className="h-7 w-7 animate-spin text-black dark:text-white" />
              <span role="status">جارٍ تحميل صفحة {toArabicDigits(currentPage)}...</span>
            </div>
          ) : error && !pageSvgUrl ? (
            <div
              dir="rtl"
              className="flex flex-col items-center justify-center gap-4 px-6 text-center"
            >
              <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200 max-w-sm">
                {error || 'تعذر تحميل صورة الصفحة'}
              </p>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                onClick={() => void loadPageSvg(currentPage)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-semibold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          ) : (
            <>
              {spreadActive ? (
                /* عرض صفحتين متجاورتين (183): اليسرى (التالية) ثم
                   اليمنى (الأسبق) في صف LTR — الإقران RTL. F5: صفحة
                   منفردة (1 أو 604) يسبقها فراغ بعرض صفحة فتستقر في
                   النصف الأيمن حسب هندسة العرض بدل المنتصف. */
                <div dir="rtl" className="flex items-center justify-center">
                  {/* ترتيب DOM من الأقدم (اليمنى) إلى الأحدث
                      (اليسرى) ليقرأ قارئ الشاشة بترتيب القراءة،
                      وdir=rtl يضع الأقدم يميناً بصرياً كما هو.
                      alt وحده بلا aria-label مكرر (4-11). */}
                  {[spreadPair.right, spreadPair.left]
                    .filter((page): page is number => page !== null)
                    .map((page) => {
                      const url =
                        page === currentPage ? pageSvgUrl : spreadPartnerUrl;
                      const label =
                        page === currentPage
                          ? primarySurahLabel
                          : spreadPartnerSurahLabel;
                      return url ? (
                        <img
                          key={page}
                          src={url}
                          alt={`صفحة ${toArabicDigits(page)} من المصحف المدني${label ? ` — ${label}` : ''}`}
                          width={spreadPageWidthPx}
                          height={spreadPageHeightPx}
                          draggable={false}
                          decoding="async"
                          style={{
                            width: `${spreadPageWidthPx}px`,
                            height: `${spreadPageHeightPx}px`,
                            maxWidth: 'none',
                            maxHeight: 'none',
                            filter: isDark
                              ? 'brightness(0.85) contrast(0.95)'
                              : undefined,
                          }}
                          className="block object-contain pointer-events-none select-none"
                        />
                      ) : (
                        <span
                          key={page}
                          style={{
                            width: `${spreadPageWidthPx}px`,
                            height: `${spreadPageHeightPx}px`,
                          }}
                          className="block"
                        />
                      );
                    })}
                  {spreadSoloSpacerPx > 0 && (
                    <span
                      aria-hidden="true"
                      data-testid="spread-solo-spacer"
                      style={{
                        width: `${spreadSoloSpacerPx}px`,
                        height: `${spreadPageHeightPx}px`,
                      }}
                      className="block shrink-0"
                    />
                  )}
                </div>
              ) : (
                pageSvgUrl && (
                  <img
                    src={pageSvgUrl}
                    alt={`صفحة ${toArabicDigits(currentPage)} من المصحف المدني — ${primarySurahLabel}`}
                    width={pageWidthPx}
                    height={pageHeightPx}
                    draggable={false}
                          decoding="async"
                    style={{
                      width: `${pageWidthPx}px`,
                      height: `${pageHeightPx}px`,
                      maxWidth: 'none',
                      maxHeight: 'none',
                      // 165: تعتيم الصفحة في الوضع الداكن — بصري فقط،
                      // لا يمسّ التخطيط ولا مقياس cover (البند 22).
                      filter: isDark ? 'brightness(0.85) contrast(0.95)' : undefined,
                    }}
                    className="block object-contain pointer-events-none select-none"
                  />
                )
              )}
              {/* Translucent yellow highlight behind/over active recited ayah (single-page only) */}
              {activeAyahHighlight && !spreadActive && (
                <div
                  data-testid="ayah-highlight"
                  aria-hidden="true"
                  className="absolute pointer-events-none transition-all duration-300 ease-out rounded-xl bg-yellow-400/35 border border-amber-400/60 shadow-xs mix-blend-multiply"
                  style={{
                    top: `${activeAyahHighlight.topPercent}%`,
                    left: `${activeAyahHighlight.leftPercent}%`,
                    width: `${activeAyahHighlight.widthPercent}%`,
                    height: `${activeAyahHighlight.heightPercent}%`,
                  }}
                />
              )}
              {loading && pageSvgUrl && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#FAF6EC]/30 dark:bg-[#14110c]/50 pointer-events-none">
                  <Loader2 className="h-6 w-6 animate-spin text-black/60 dark:text-white/80" />
                </div>
              )}
            </>
          )}
        </div>
      </main>
      )}

      {/* Resume chip: shown while still on the entry page of a surah
          that was read before, to jump back to where reading stopped */}
      {resumeTarget !== null &&
        resumeTarget.page !== currentPage &&
        entryPageRef.current === currentPage && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            className="fixed left-3 right-3 z-30 flex justify-center pointer-events-none"
            style={{
              bottom: isAudioOnDifferentPage
                ? 'calc(var(--sadiq-bottom-chrome-height) + 80px)'
                : 'calc(var(--sadiq-bottom-chrome-height) + 12px)',
            }}
          >
            <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-md dark:border-neutral-800 dark:bg-black/95">
              <button
                type="button"
                onClick={() => onChangePage(resumeTarget.page)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-black px-3.5 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-black transition-transform active:scale-95"
              >
                <BookOpenText className="h-3.5 w-3.5 shrink-0" />
                <span>
                  متابعة من حيث توقفت — {resumeTarget.surahName}، ص{' '}
                  {toArabicDigits(resumeTarget.page)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setResumeTarget(null)}
                aria-label="إخفاء اقتراح المتابعة"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

      {/* Audio Sync Action Bar (when audio is playing on another page) or Live Ayah Indicator */}
      {isAudioOnDifferentPage && audioPage !== null && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          className="fixed left-3 right-3 z-30 flex justify-center pointer-events-none"
          style={{ bottom: 'calc(var(--sadiq-bottom-chrome-height) + 18px)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-md dark:border-neutral-800 dark:bg-black/95">
            <button
              type="button"
              onClick={() => void startPlaybackFromCurrentPage()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-black px-3.5 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-black transition-transform active:scale-95"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              <span>استمع من هذه الصفحة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSyncedToAudio(true);
                onChangePage(audioPage);
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-black hover:bg-neutral-50 dark:border-neutral-800 dark:text-white dark:hover:bg-neutral-900"
            >
              <span>الانتقال إلى صفحة التلاوة (ص {toArabicDigits(audioPage)})</span>
            </button>
          </div>
        </div>
      )}

      {syncNotice && (
        <div
          role="status"
          className="fixed top-16 left-3 right-3 z-40 flex justify-center pointer-events-none"
        >
          <div className="rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-black shadow-sm dark:border-neutral-700 dark:bg-black dark:text-white">
            {syncNotice}
          </div>
        </div>
      )}

      {/* 2-Column Grid Page Menu Modal */}
      {activeModal === 'menu' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            ref={menuDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="قائمة الصفحة"
            className="flex w-full max-w-md max-h-[92dvh] flex-col overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-black dark:text-white">خيارات الصفحة</h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="إغلاق القائمة"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Tile 1: Surah & Juz Selector */}
              <button
                type="button"
                onClick={() => {
                  setIndexTab('surah');
                  setActiveModal('index');
                }}
                className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-center transition-all hover:bg-neutral-100 active:scale-98 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
                aria-label={`السورة والجزء: ${primarySurah.surahName}، الجزء ${toArabicDigits(currentJuz)}`}
              >
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  السورة والجزء
                </span>
                <span className="truncate max-w-full font-bold text-sm text-black dark:text-white">
                  {primarySurah.surahName}
                </span>
                <span className="text-xs text-neutral-600 dark:text-neutral-300">
                  الجزء {toArabicDigits(currentJuz)}
                </span>
              </button>

              {/* Tile 2: Page Display */}
              <button
                type="button"
                onClick={() => {
                  setPageJumpError(null);
                  setIndexTab('page');
                  setActiveModal('index');
                }}
                className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-center transition-all hover:bg-neutral-100 active:scale-98 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
                aria-label={`الصفحة الحالية: ${toArabicDigits(currentPage)} من ${toArabicDigits(604)}`}
              >
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  الصفحة الحالية
                </span>
                <span className="font-bold text-lg text-black dark:text-white">
                  {toArabicDigits(currentPage)} / {toArabicDigits(604)}
                </span>
              </button>

              {/* لا بلاطة قفز ولا بلاطة استماع هنا: القفز في تبويب
                  «الصفحة» بالفهرس، والاستماع في الشريط العلوي —
                  نسخة واحدة لكل فعل. */}
              {/* Tile 5: Text mode / Page-image mode toggle */}
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  setTextMode((prev) => !prev);
                }}
                className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-center transition-all hover:bg-neutral-100 active:scale-98 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
                aria-label={textMode ? 'عرض صفحة المصحف' : 'عرض نصي'}
                aria-pressed={textMode}
              >
                {textMode ? (
                  <Image className="h-6 w-6 text-black dark:text-white" />
                ) : (
                  <BookOpenText className="h-6 w-6 text-black dark:text-white" />
                )}
                <span className="text-sm font-bold text-black dark:text-white">
                  {textMode ? 'عرض صفحة المصحف' : 'عرض نصي'}
                </span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {textMode ? 'العودة لصورة الصفحة' : 'نص متصل بلا إطار'}
                </span>
              </button>

              {/* Tile 6: Size slider — text size in text mode, page
                  display width in page-image mode (same setting). */}
              <button
                type="button"
                onClick={() => setActiveModal('zoom')}
                className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-center transition-all hover:bg-neutral-100 active:scale-98 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
                aria-label={textMode ? 'حجم النص' : 'حجم عرض الصفحة'}
              >
                <ZoomIn className="h-6 w-6 text-black dark:text-white" />
                <span className="text-sm font-bold text-black dark:text-white">
                  {textMode ? 'حجم النص' : 'حجم عرض الصفحة'}
                </span>
                <span className="text-xs text-neutral-600 dark:text-neutral-300">
                  {toArabicDigits(effectiveZoom)}٪
                </span>
              </button>

              {/* Tile 7: Search in the Quran */}
              <button
                type="button"
                onClick={() => setActiveModal('search')}
                className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-center transition-all hover:bg-neutral-100 active:scale-98 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
                aria-label="البحث في القرآن الكريم"
              >
                <Search className="h-6 w-6 text-black dark:text-white" />
                <span className="text-sm font-bold text-black dark:text-white">
                  بحث
                </span>
              </button>

              {/* Tile 8: Bookmarks list */}
              <button
                type="button"
                onClick={() => setActiveModal('bookmarks')}
                className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-center transition-all hover:bg-neutral-100 active:scale-98 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
                aria-label="العلامات المرجعية"
              >
                <Bookmark className="h-6 w-6 text-black dark:text-white" />
                <span className="text-sm font-bold text-black dark:text-white">
                  العلامات
                </span>
                <span className="text-xs text-neutral-600 dark:text-neutral-300">
                  {bookmarks.length > 0
                    ? countLabel(
                        bookmarks.length,
                        'علامة محفوظة واحدة',
                        'علامتان محفوظتان',
                        'علامات محفوظة',
                        'علامة محفوظة'
                      )
                    : 'لا علامات بعد'}
                </span>
              </button>

              {/* Tile 9: Bookmark the current page (shows its state) */}
              <button
                type="button"
                onClick={handleToggleCurrentPageBookmark}
                aria-label={isPageBookmarked ? 'إزالة علامة الصفحة الحالية' : 'حفظ الصفحة الحالية'}
                aria-pressed={isPageBookmarked}
                className={`flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-4 text-center transition-all active:scale-98 ${
                  isPageBookmarked
                    ? 'border-amber-600/60 bg-amber-500/15 dark:border-amber-400/60 dark:bg-amber-400/10'
                    : 'border-neutral-200 bg-neutral-50 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80'
                }`}
              >
                <Bookmark
                  className={`h-6 w-6 ${isPageBookmarked ? 'fill-amber-600 text-amber-600 dark:fill-amber-400 dark:text-amber-400' : 'text-black dark:text-white'}`}
                />
                <span className="text-sm font-bold text-black dark:text-white">
                  {isPageBookmarked ? 'محفوظة' : 'حفظ الصفحة'}
                </span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  صفحة {toArabicDigits(currentPage)}
                </span>
              </button>

              {/* Tile 10: Mark the current page completed (shows its state) */}
              <button
                type="button"
                onClick={() => onTogglePageCompleted(currentPage)}
                aria-label={isPageCompleted ? 'إلغاء إتمام الصفحة الحالية' : 'أتممت هذه الصفحة'}
                aria-pressed={isPageCompleted}
                className={`flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-4 text-center transition-all active:scale-98 ${
                  isPageCompleted
                    ? 'border-emerald-600/60 bg-emerald-500/15 dark:border-emerald-400/60 dark:bg-emerald-400/10'
                    : 'border-neutral-200 bg-neutral-50 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/80'
                }`}
              >
                <BookOpenText
                  className={`h-6 w-6 ${isPageCompleted ? 'text-emerald-700 dark:text-emerald-400' : 'text-black dark:text-white'}`}
                />
                <span className="text-sm font-bold text-black dark:text-white">
                  {isPageCompleted ? 'أُتممت' : 'إتمام الصفحة'}
                </span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {isPageCompleted ? 'محسوبة في الختمة' : 'سجّلها في الختمة'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Index Modal: Surahs / Juz / Page */}
      {activeModal === 'index' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            ref={indexDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="فهرس المصحف"
            className="flex w-full max-w-xl flex-col rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-black dark:text-white">فهرس المصحف</h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="إغلاق الفهرس"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900">
              {(['surah', 'juz', 'page'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={indexTab === t}
                  onClick={() => setIndexTab(t)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    indexTab === t
                      ? 'bg-white text-black shadow-xs dark:bg-black dark:text-white'
                      : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {t === 'surah' ? 'السور (١١٤)' : t === 'juz' ? 'الأجزاء (٣٠)' : 'الصفحة (٦٠٤)'}
                </button>
              ))}
            </div>

            {metaLoading && indexTab !== 'page' ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-sm text-neutral-500">
                <Loader2 className="h-6 w-6 animate-spin text-black dark:text-white" />
                <span role="status">جارٍ تحميل الفهرس...</span>
              </div>
            ) : metaError && indexTab !== 'page' ? (
              <div className="flex flex-col items-center justify-center py-10 gap-3 text-center">
                <p role="alert" className="text-sm text-neutral-700 dark:text-neutral-300">{metaError}</p>
                <button
                  type="button"
                  onClick={onRetryMeta}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-black px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-black"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>إعادة المحاولة</span>
                </button>
              </div>
            ) : indexTab === 'surah' ? (
              <>
                <input
                  type="search"
                  aria-label="بحث السور بالاسم العربي أو الإنجليزي أو الرقم"
                  value={surahFilter}
                  onChange={(e) => setSurahFilter(e.target.value)}
                  placeholder="ابحث باسم السورة عربياً أو إنجليزياً أو برقمها..."
                  className="mb-3 min-h-[44px] w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:placeholder:text-neutral-400 dark:focus:border-white"
                />
                <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredSurahs.length === 0 && surahFilter.trim() && (
                    <p
                      role="status"
                      className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400"
                    >
                      لا نتائج مطابقة لبحثك. جرّب اسماً آخر عربياً أو
                      إنجليزياً أو رقم السورة.
                    </p>
                  )}
                  {filteredSurahs.map((surah) => {
                    const startPage = resolvePageFromMeta(
                      meta?.pages.references,
                      surah.number,
                      1
                    );
                    // استئناف القراءة: إعادة فتح سورة قُرئت من قبل تعود
                    // إلى آخر صفحة فيها بدل بدايتها.
                    const savedResume = getResumeForSurah(getResumeMap(), surah.number);
                    const nextSurahStart =
                      surah.number < 114
                        ? resolvePageFromMeta(
                            meta?.pages.references,
                            surah.number + 1,
                            1
                          )
                        : 604;
                    const endPage = Math.max(startPage, nextSurahStart);
                    const openPage = resolveSurahOpenPage(
                      getResumeMap(),
                      surah.number,
                      startPage,
                      endPage
                    );
                    const resumeInRange =
                      savedResume !== null &&
                      savedResume.page >= startPage &&
                      savedResume.page <= endPage;
                    const revelationLabel = getRevelationLabel(
                      surah.revelationType
                    );
                    return (
                      <button
                        key={surah.number}
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onChangePage(openPage);
                        }}
                        className="flex w-full min-h-[56px] items-center justify-between gap-3 py-2.5 px-2 text-right hover:bg-neutral-50 dark:hover:bg-neutral-950 rounded-xl"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-bold tabular-nums">
                            {toArabicDigits(surah.number)}
                          </span>
                          <div>
                            <div className="font-quran text-base font-bold text-black dark:text-white">
                              {surah.name}
                            </div>
                            <div className="text-xs text-neutral-500 dark:text-neutral-400">
                              {revelationLabel ? `${revelationLabel} · ` : ''}
                              {ayahsLabel(surah.numberOfAyahs)}
                            </div>
                          </div>
                        </div>
                        <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
                          <span>ص {toArabicDigits(startPage)}</span>
                          {savedResume && resumeInRange && savedResume.page !== startPage && (
                            <span className="rounded-full bg-black px-2 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-black">
                              متابعة من حيث توقفت — ص {toArabicDigits(savedResume.page)}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : indexTab === 'juz' ? (
              <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
                {(meta?.juzs.references ?? []).map((juzRef, idx) => {
                  const juzNumber = idx + 1;
                  const surahObj = meta?.surahs.references.find(
                    (s) => s.number === juzRef.surah
                  );
                  const startPage = resolvePageFromMeta(
                    meta?.pages.references,
                    juzRef.surah,
                    juzRef.ayah
                  );
                  return (
                    <button
                      key={juzNumber}
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onChangePage(startPage);
                      }}
                      className="flex w-full min-h-[54px] items-center justify-between gap-3 py-2.5 px-2 text-right hover:bg-neutral-50 dark:hover:bg-neutral-950 rounded-xl"
                    >
                      <div>
                        <div className="text-sm font-bold text-black dark:text-white">
                          الجزء {toArabicDigits(juzNumber)}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          {surahObj?.name ? `${surahObj.name} · ` : ''}الآية{' '}
                          {toArabicDigits(juzRef.ayah)}
                        </div>
                      </div>
                      <span className="text-xs font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
                        ص {toArabicDigits(startPage)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <form onSubmit={handlePageJumpSubmit} className="space-y-4 py-4">
                <label
                  htmlFor="page-jump-input"
                  className="block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                >
                  أدخل رقم الصفحة (١ إلى ٦٠٤)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="page-jump-input"
                    type="text"
                    inputMode="numeric"
                    value={pageJumpInput}
                    onChange={(e) => {
                      setPageJumpInput(e.target.value);
                      setPageJumpError(null);
                    }}
                    aria-invalid={pageJumpError !== null}
                    aria-describedby={
                      pageJumpError ? 'page-jump-error' : undefined
                    }
                    className="flex-1 rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base font-bold tabular-nums text-black focus:border-black focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:focus:border-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[48px] rounded-xl bg-black px-6 text-sm font-semibold text-white dark:bg-white dark:text-black"
                  >
                    انتقال
                  </button>
                </div>
                {pageJumpError && (
                  <p
                    id="page-jump-error"
                    role="alert"
                    className="text-sm font-semibold text-red-600 dark:text-red-400"
                  >
                    {pageJumpError}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {/* Search Modal */}
      {activeModal === 'search' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            ref={searchDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="البحث في القرآن الكريم"
            className="flex w-full max-w-xl flex-col rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-black dark:text-white">
                البحث في القرآن الكريم
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="إغلاق البحث"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSearchSubmit} className="mb-3 flex gap-2">
              <input
                type="search"
                aria-label="البحث في نص القرآن الكريم"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="اكتب كلمة أو جملة قرآنية..."
                className="min-h-[44px] flex-1 rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:placeholder:text-neutral-400 dark:focus:border-white"
              />
              <button
                type="submit"
                disabled={searching}
                className="min-h-[44px] rounded-xl bg-black px-4 text-xs font-semibold text-white dark:bg-white dark:text-black disabled:opacity-50"
              >
                {searching ? 'يبحث...' : 'بحث'}
              </button>
            </form>

            {searching ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-sm text-neutral-500">
                <Loader2 className="h-6 w-6 animate-spin text-black dark:text-white" />
                <span role="status">جارٍ البحث...</span>
              </div>
            ) : searchError ? (
              <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
                <p
                  role="alert"
                  className="text-sm text-neutral-700 dark:text-neutral-300"
                >
                  {searchError}
                </p>
                <button
                  type="button"
                  onClick={() => void runSearch()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>إعادة المحاولة</span>
                </button>
              </div>
            ) : searchedOnce && searchResults.length === 0 ? (
              <div
                role="status"
                className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400"
              >
                لا توجد نتائج مطابقة لهذا البحث.
              </div>
            ) : !searchedOnce ? (
              <div className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                ابحث عن كلمة أو جملة في نص المصحف، ثم اضغط أي نتيجة
                للانتقال إلى صفحتها.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
                {searchCount > 0 && (
                  <div className="pb-2 text-xs text-neutral-500 dark:text-neutral-400">
                    عدد النتائج: {toArabicDigits(searchCount)}
                  </div>
                )}
                {searchResults.slice(0, searchVisibleCount).map((match) => {
                  const targetPage =
                    match.page ??
                    resolvePageFromMeta(
                      meta?.pages.references,
                      match.surah.number,
                      match.numberInSurah
                    );
                  return (
                    <button
                      key={`${match.number}-${match.surah.number}`}
                      type="button"
                      onClick={() => handleJumpToMatch(match)}
                      className="w-full py-3 px-2 text-right hover:bg-neutral-50 dark:hover:bg-neutral-950 rounded-xl"
                    >
                      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                        <span>
                          {match.surah.name} · الآية {toArabicDigits(match.numberInSurah)}
                        </span>
                        <span className="tabular-nums">ص {toArabicDigits(targetPage)}</span>
                      </div>
                      <p className="font-quran text-base leading-relaxed text-black dark:text-white">
                        {match.text}
                      </p>
                    </button>
                  );
                })}
                {searchCount > searchVisibleCount && (
                  <button
                    type="button"
                    aria-expanded={searchVisibleCount > 60}
                    onClick={() => setSearchVisibleCount((prev) => prev + 60)}
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-neutral-50 px-4 text-sm font-bold text-black hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
                  >
                    عرض المزيد ({toArabicDigits(searchVisibleCount)} من{' '}
                    {toArabicDigits(searchCount)})
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bookmarks Modal (Page-based) */}
      {activeModal === 'bookmarks' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            ref={bookmarksDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="العلامات المرجعية"
            className="flex w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-black dark:text-white">
                العلامات المرجعية ({toArabicDigits(bookmarks.length)})
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="إغلاق العلامات"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {bookmarks.length === 0 ? (
              <div className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                لا توجد علامات محفوظة بعد. اضغط على زر حفظ الصفحة لإضافتها.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-2 py-3 px-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onChangePage(bm.page);
                      }}
                      className="flex-1 text-right"
                    >
                      <div className="text-sm font-bold text-black dark:text-white tabular-nums">
                        صفحة {toArabicDigits(bm.page)}
                      </div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 line-clamp-1">
                        {bm.surahName ?? 'المصحف المدني'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(bm)}
                      aria-label="حذف العلامة"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-black dark:hover:bg-neutral-900 dark:hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Page Width Zoom Modal */}
      {activeModal === 'zoom' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            ref={zoomDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={textMode ? 'تكبير وتصغير حجم النص' : 'تكبير وتصغير عرض الصفحة'}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-black dark:text-white">
                {textMode ? 'حجم النص' : 'حجم عرض صفحة المصحف'}
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="إغلاق"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>{textMode ? 'حجم الخط' : 'العرض'}</span>
                <span className="tabular-nums">{toArabicDigits(effectiveZoom)}٪</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={textMode ? 'تصغير حجم النص' : 'تصغير عرض الصفحة'}
                  onClick={() => commitZoom(Math.max(60, effectiveZoom - 10))}
                  className="flex h-10 w-12 items-center justify-center rounded-xl border border-neutral-200 text-black dark:border-neutral-800 dark:text-white"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  aria-label={textMode ? 'نسبة حجم النص' : 'نسبة عرض الصفحة'}
                  aria-valuetext={`${toArabicDigits(effectiveZoom)} بالمئة`}
                  min={60}
                  max={130}
                  step={5}
                  value={effectiveZoom}
                  onChange={(e) => previewZoom(Number(e.target.value))}
                  onPointerUp={commitLiveZoom}
                  onKeyUp={commitLiveZoom}
                  onBlur={commitLiveZoom}
                  className="flex-1 accent-black dark:accent-white"
                />
                <button
                  type="button"
                  aria-label={textMode ? 'تكبير حجم النص' : 'تكبير عرض الصفحة'}
                  onClick={() => commitZoom(Math.min(130, effectiveZoom + 10))}
                  className="flex h-10 w-12 items-center justify-center rounded-xl border border-neutral-200 text-black dark:border-neutral-800 dark:text-white"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => commitZoom(100)}
                  className="inline-flex min-h-[40px] items-center px-2 text-xs font-semibold text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                >
                  إعادة الضبط (١٠٠٪)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reciter Picker Bottom Sheet */}
      <ReciterSheet
        open={reciterSheetOpen}
        onClose={() => setReciterSheetOpen(false)}
        reciters={reciters}
        loading={recitersLoading}
        error={recitersError}
        onRetry={onRetryReciters}
        selectedReciterId={selectedReciterId}
        onSelectReciter={onSelectReciter}
      />
    </div>
  );
}
