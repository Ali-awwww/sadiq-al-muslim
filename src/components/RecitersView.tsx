import {
  ArrowRight,
  Check,
  Download,
  Headphones,
  ListMusic,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAudio } from '../context/AudioContext';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { getAvailableSurahsForMoshaf, getSurahAudioUrl, getUnavailableReciterNames } from '../lib/api';
import {
  FAVOURITE_SURAHS_KEY,
  SURAH_PLAYLISTS_KEY,
  cleanSurahList,
  createSurahPlaylist,
  deleteSurahPlaylist,
  isFavouriteSurah,
  parseSurahPlaylists,
  toggleFavouriteSurah,
  type SurahPlaylist,
} from '../lib/playlists';
import {
  ayahsLabel,
  cleanSurahName,
  countLabel,
  normalizeArabicSearch,
  formatAudioTime,
  getRevelationLabel,
  resolveJuzFromMeta,
  surahsLabel,
  toArabicDigits,
  toLatinDigits,
} from '../lib/arabic';
import {
  cacheAndDownloadAudio,
  deleteCachedAudio,
  isAudioUrlCached,
} from '../lib/cache';
import { createDownloadGuard } from '../lib/downloadGuard';
import type { Moshaf, QuranMeta, Reciter, SurahReference } from '../types/quran';

/** أسماء مفصولة بفواصل و«و» قبل الأخير: «أ، ب وج». */
function joinArabicNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join('، ')} و${names[names.length - 1]}`;
}

interface RecitersViewProps {
  reciters: Reciter[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  meta: QuranMeta | null;
  selectedDefaultReciterId: number;
}

export function RecitersView({
  reciters,
  loading,
  error,
  onRetry,
  meta,
  selectedDefaultReciterId,
}: RecitersViewProps) {
  const {
    activeTrack,
    isPlaying,
    isLoading: audioLoading,
    duration: activeDuration,
    playSurahFromReciter,
    togglePlayPause,
  } = useAudio();

  const [openReciterId, setOpenReciterId] = useState<number | null>(null);
  const [selectedMoshafIdx, setSelectedMoshafIdx] = useState(0);
  const [juzFilter, setJuzFilter] = useState<number | 'all'>('all');
  const [surahQuery, setSurahQuery] = useState('');

  // القارئ المفتوح ومصحفه النشط وقائمة السور (استُعيدت بعد حذفها
  // سهواً في دمج الجولة ٣ — بدونها ينهار العرض بـReferenceError).
  const openReciter =
    reciters.find((r) => r.id === openReciterId) ?? null;
  const activeMoshaf = openReciter
    ? (openReciter.moshaf[selectedMoshafIdx] ??
      openReciter.moshaf[0] ??
      null)
    : null;
  const allSurahs = useMemo(
    () => meta?.surahs.references ?? [],
    [meta]
  );
  const availableSurahSet = useMemo(
    () => getAvailableSurahsForMoshaf(activeMoshaf ?? undefined),
    [activeMoshaf]
  );
  const filteredSurahs = useMemo(() => {
    const q = surahQuery.trim();
    // تطبيع الطرفين (4-13): «البقرة» بلا تشكيل تجد الاسم المشكّل.
    const normalizedQ = normalizeArabicSearch(q);
    return allSurahs.filter((s) => {
      if (
        juzFilter !== 'all' &&
        resolveJuzFromMeta(meta?.juzs.references, s.number) !== juzFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeArabicSearch(s.name).includes(normalizedQ) ||
        s.englishName.toLowerCase().includes(q.toLowerCase()) ||
        // بحث الرقم بالأرقام العربية المشرقية أيضاً («٢» تجد
        // البقرة) — بقية 4-13 في الجولة ٤.
        String(s.number) === toLatinDigits(q)
      );
    });
  }, [allSurahs, surahQuery, juzFilter, meta]);

  const [cachedUrls, setCachedUrls] = useState<Record<string, boolean>>({});
  // ختم جيل لكل رابط (الجولة ٤، 2-11): كل كتابة محلية (حفظ/حذف)
  // ترفع ختم رابطها، فمسحٌ أولي بدأ قبلها وحلّ بعدها لا يكتب
  // قيمته القديمة فوق الكتابة الأحدث (شارة «محفوظ» تختفي أو
  // تعود بعد حذف).
  const cachedUrlStampsRef = useRef<Map<string, number>>(new Map());
  const cachedUrlSeqRef = useRef(0);
  const markCachedUrl = useCallback((url: string, cached: boolean) => {
    cachedUrlSeqRef.current += 1;
    cachedUrlStampsRef.current.set(url, cachedUrlSeqRef.current);
    setCachedUrls((prev) => {
      if (cached) return { ...prev, [url]: true };
      const next = { ...prev };
      delete next[url];
      return next;
    });
  }, []);

  // مسح أولي: أي سور المصحف النشط محفوظة فعلاً دون اتصال، حتى
  // تظهر شارة «محفوظ» وزر الحذف من أول فتح للألبوم.
  useEffect(() => {
    if (!activeMoshaf) return;
    let cancelled = false;
    const urls = allSurahs
      .filter((s) => availableSurahSet.has(s.number))
      .map((s) => getSurahAudioUrl(activeMoshaf, s.number));
    // لقطة الأختام عند بدء المسح: أي رابط تغيّر ختمه أثناء
    // المسح كُتب محلياً بعده فتُترك قيمته المحلية الأحدث.
    const stampsAtStart = new Map(cachedUrlStampsRef.current);
    void Promise.all(
      urls.map(
        async (url) => [url, await isAudioUrlCached(url)] as const
      )
    ).then((entries) => {
      if (cancelled) return;
      setCachedUrls((prev) => {
        const next = { ...prev };
        for (const [url, cached] of entries) {
          if (
            (cachedUrlStampsRef.current.get(url) ?? 0) !==
            (stampsAtStart.get(url) ?? 0)
          ) {
            continue;
          }
          next[url] = cached;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeMoshaf, allSurahs, availableSurahSet]);
  // (كونان 1.6.2) مجموعة روابط جارية لا خانة واحدة: بدء ب لا
  // يعيد تفعيل زر أ وهي ما زالت تُنزَّل.
  const [downloadingUrls, setDownloadingUrls] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const downloadGuardRef = useRef(createDownloadGuard());
  // تقدم الحفظ مربوط بسياقه (قارئ+مصحف) كالملخص أدناه، فلا
  // يظهر تقدم مصحفٍ تحت مصحف آخر بعد التبديل أثناء الحفظ.
  const [albumDownloadState, setAlbumDownloadState] = useState<{
    active: boolean;
    done: number;
    total: number;
    reciterId: number | null;
    moshafId: number | null;
  }>({ active: false, done: 0, total: 0, reciterId: null, moshafId: null });
  const [albumDownloadError, setAlbumDownloadError] = useState<string | null>(null);
  // ملخص صادق بعد الألبوم (3-1) مربوط بسياق التنزيل الأصلي
  // (الجولة ٤، 2-1): يحمل القارئ والمصحف اللذين نُزّل منهما،
  // فلا يُعرض في سياق آخر ولا يعيد زرُّه التنزيل من سياق الشاشة
  // الحالي خطأً — الإعادة من السياق الأصلي نفسه.
  const [albumResult, setAlbumResult] = useState<{
    succeeded: number;
    failedSurahs: SurahReference[];
    cancelled: boolean;
    reciter: Reciter;
    moshaf: Moshaf;
  } | null>(null);
  // سياق الشاشة الحالي لرسائل العمليات المفردة المعلّقة: رسالة
  // حفظ/حذف اكتمل بعد تبديل القارئ/المصحف لا تظهر في سياق آخر.
  const viewContextRef = useRef<{ reciterId: number | null; moshafId: number | null }>({
    reciterId: null,
    moshafId: null,
  });
  viewContextRef.current = {
    reciterId: openReciter?.id ?? null,
    moshafId: activeMoshaf?.id ?? null,
  };
  const cancelAlbumDownloadRef = useRef(false);
  // حارس تنزيل ألبوم واحد فقط (3-11): لا تنزيلان متزامنان لنفس
  // القارئ (ولا لغيره) مهما تكرر الضغط أو غادر المستخدم وعاد.
  const albumDownloadRef = useRef<{
    reciterId: number;
    controller: AbortController;
  } | null>(null);
  const mountedRef = useRef(true);
  // مؤقّت رسالة القوائم مُدار (الجولة ٤، 3-13): رسالة جديدة
  // تمسح مؤقّت سابقتها فلا يمحوها مبكراً، ويُمسح عند فك التركيب.
  const playlistNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      // مغادرة التبويب تفك التركيب: يُلغى التنزيل ولا يكمل في
      // الخلفية ولا يكتب حالة بعد فك التركيب (3-11).
      mountedRef.current = false;
      cancelAlbumDownloadRef.current = true;
      albumDownloadRef.current?.controller.abort();
      albumDownloadRef.current = null;
      if (playlistNoticeTimerRef.current) {
        clearTimeout(playlistNoticeTimerRef.current);
        playlistNoticeTimerRef.current = null;
      }
    };
  }, []);
  // 166: رسالة خطأ واضحة عند فشل حفظ سورة واحدة (كالألبوم).
  const [singleDownloadError, setSingleDownloadError] = useState<string | null>(null);
  // 132 (1.4.18): تأكيد حذف نسخة محفوظة — رابط السورة بانتظار التأكيد.
  const [confirmDeleteUrl, setConfirmDeleteUrl] = useState<string | null>(null);

  // 179: السور المفضلة وقوائم التشغيل المخصصة (سور فقط).
  const [favourites, setFavourites] = useLocalStorage<number[]>(
    FAVOURITE_SURAHS_KEY,
    [],
    // مدقق شكل (3-10): أرقام سور صالحة فقط.
    (v: unknown) =>
      Array.isArray(v) &&
      v.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 114)
  );
  const [playlists, setPlaylists] = useLocalStorage<SurahPlaylist[]>(
    SURAH_PLAYLISTS_KEY,
    [],
    // دالة تحقق قوائم التشغيل الموجودة (3-10): كل عنصر محفوظ
    // يجب أن يجتازها، وإلا رجع الخطاف للقائمة الفارغة.
    (v: unknown) =>
      Array.isArray(v) && parseSurahPlaylists(v).length === v.length
  );
  const [favsOpen, setFavsOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistNotice, setPlaylistNotice] = useState<string | null>(null);
  // رسالة عند تعذّر بدء التشغيل (قائمة فارغة/بلا تغطية) بدل الفشل الصامت.
  const [playNotice, setPlayNotice] = useState<string | null>(null);

  const [durationsMap, setDurationsMap] = useState<Record<string, number>>({});
  const durationsRef = useRef<Record<string, number>>({});

  // Store active playing track's real duration once loaded
  useEffect(() => {
    if (activeTrack && activeDuration > 0) {
      durationsRef.current = {
        ...durationsRef.current,
        [activeTrack.url]: activeDuration,
      };
      setDurationsMap(durationsRef.current);
    }
  }, [activeTrack, activeDuration]);

  // فحص مدد السور (3-12): مهلة لكل فحص، وإلغاء عند تغيّر
  // البحث/المصحف وفك التركيب، وسقف ٤ فحوص متزامنة مع طابور —
  // كان تجمّد البيانات الوصفية يترك اتصالات معلّقة بلا نهاية
  // وكل تغيّر بحث يطلق دفعة جديدة فوق القديمة.
  const probeActiveRef = useRef<
    Map<string, { audio: HTMLAudioElement; timer: ReturnType<typeof setTimeout> }>
  >(new Map());
  const probeQueueRef = useRef<string[]>([]);
  const probeGenerationRef = useRef(0);

  const cancelProbes = useCallback(() => {
    probeGenerationRef.current += 1;
    probeQueueRef.current = [];
    for (const { audio, timer } of probeActiveRef.current.values()) {
      clearTimeout(timer);
      audio.removeAttribute('src');
      try {
        audio.load();
      } catch {
        // تجاهل: الهدف قطع الاتصال المعلّق فقط.
      }
    }
    probeActiveRef.current.clear();
  }, []);

  useEffect(() => cancelProbes, [cancelProbes]);

  const pumpProbes = useCallback(() => {
    const generation = probeGenerationRef.current;
    while (
      probeActiveRef.current.size < 4 &&
      probeQueueRef.current.length > 0
    ) {
      const url = probeQueueRef.current.shift() as string;
      if (durationsRef.current[url] || probeActiveRef.current.has(url)) continue;
      const audio = new Audio();
      audio.preload = 'metadata';
      const finish = (duration?: number) => {
        const entry = probeActiveRef.current.get(url);
        if (!entry || entry.audio !== audio) return;
        clearTimeout(entry.timer);
        probeActiveRef.current.delete(url);
        audio.removeEventListener('loadedmetadata', onMeta);
        audio.removeEventListener('error', onErr);
        audio.removeAttribute('src');
        if (generation !== probeGenerationRef.current) return;
        if (duration !== undefined && Number.isFinite(duration) && duration > 0) {
          durationsRef.current = { ...durationsRef.current, [url]: duration };
          setDurationsMap(durationsRef.current);
        }
        pumpProbes();
      };
      const onMeta = () => finish(audio.duration);
      const onErr = () => finish();
      const timer = setTimeout(() => finish(), 10_000);
      probeActiveRef.current.set(url, { audio, timer });
      audio.addEventListener('loadedmetadata', onMeta);
      audio.addEventListener('error', onErr);
      audio.src = url;
    }
  }, []);

  const probeDuration = useCallback(
    (url: string) => {
      if (
        durationsRef.current[url] ||
        probeActiveRef.current.has(url) ||
        probeQueueRef.current.includes(url)
      ) {
        return;
      }
      // سقف للطابور: التمرير السريع عبر القائمة لا يراكم فحوصاً
      // لسور تجاوزها المستخدم — الأقدم المنتظر يُسقَط لصالح
      // المعروض الآن (الجولة ٤، 3-11).
      while (probeQueueRef.current.length >= 16) {
        probeQueueRef.current.shift();
      }
      probeQueueRef.current.push(url);
      pumpProbes();
    },
    [pumpProbes]
  );

  // فحص المدد لما يُعرض فعلاً فقط (الجولة ٤، 3-11): كان فتح
  // الألبوم وكل تغيير بحث يطلقان فحص أول ٨ سور استباقياً ولو
  // كان المستخدم يتصفح فقط. الآن IntersectionObserver يفحص
  // صفوف السور الظاهرة في الشاشة فعلاً، والتمرير/البحث يجلب
  // مدد ما ظهر منهما، مع بقاء فحص التحويم/التركيز بديلاً عند
  // غياب المراقب. تبديل المصحف يلغي فحوص سياقه القديم.
  const surahListRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    cancelProbes();
  }, [activeMoshaf, cancelProbes]);
  // تغيير البحث/التصفية يُسقط المنتظر في الطابور (سور لم تعد
  // معروضة)؛ المراقب أدناه يعيد طلب المعروض فعلاً فقط.
  useEffect(() => {
    probeQueueRef.current = [];
  }, [surahQuery, juzFilter]);
  useEffect(() => {
    const container = surahListRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const url = (entry.target as HTMLElement).dataset.probeUrl;
          if (url) probeDuration(url);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.1 }
    );
    container
      .querySelectorAll('[data-probe-url]')
      .forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [filteredSurahs, activeMoshaf, probeDuration]);

  const handlePlayWholeQuran = async () => {
    if (!openReciter || !activeMoshaf) return;
    const queueList = allSurahs
      .filter((s) => availableSurahSet.has(s.number))
      .map((s) => ({ number: s.number, name: s.name }));
    if (queueList.length === 0) {
      setPlayNotice('لا توجد سور متوفرة للتشغيل في هذا المصحف حالياً.');
      return;
    }
    setPlayNotice(null);
    await playSurahFromReciter(
      openReciter,
      activeMoshaf,
      queueList[0].number,
      queueList[0].name,
      queueList
    );
  };

  const handleDownloadSingleSurah = async (surah: SurahReference) => {
    if (!openReciter || !activeMoshaf) return;
    const reciter = openReciter;
    const moshaf = activeMoshaf;
    const url = getSurahAudioUrl(moshaf, surah.number);
    const stillInContext = () =>
      viewContextRef.current.reciterId === reciter.id &&
      viewContextRef.current.moshafId === moshaf.id;
    if (!downloadGuardRef.current.tryAcquire(url)) return;
    setDownloadingUrls((prev) => new Set(prev).add(url));
    setSingleDownloadError(null);
    try {
      const filename = `${reciter.name} - ${surah.name}.mp3`;
      const result = await cacheAndDownloadAudio(url, filename, true);
      if (result.cached) {
        markCachedUrl(url, true);
      } else if (stillInContext()) {
        // نُزّل ملفاً ولم يُحفظ داخل التطبيق (حجب CORS/امتلاء):
        // لا صمت ولا شارة «محفوظ» كاذبة (الجولة ٤، 3-2) —
        // رسالة صريحة أن الاستماع دون اتصال غير متاح لها.
        setSingleDownloadError(
          result.downloaded
            ? `نُزّل ملف سورة ${cleanSurahName(surah.name)} إلى جهازك، لكن تعذّر حفظها داخل التطبيق للاستماع دون اتصال.`
            : `تعذّر حفظ سورة ${cleanSurahName(surah.name)} للاستماع دون اتصال — تحقق من الاتصال وحاول مجدداً.`
        );
      }
    } catch (err: unknown) {
      // 166: فشل صامت سابقاً — رسالة واضحة كالألبوم، وبنص
      // السبب العربي من طبقة الحفظ إن وُجد (حجب CORS/WebView).
      if (stillInContext()) {
        setSingleDownloadError(
          err instanceof Error && /[\u0600-\u06FF]/.test(err.message)
            ? err.message
            : `تعذّر حفظ سورة ${cleanSurahName(surah.name)} للاستماع دون اتصال — تحقق من الاتصال وحاول مجدداً.`
        );
      }
    } finally {
      downloadGuardRef.current.release(url);
      setDownloadingUrls((prev) => {
        const next = new Set(prev);
        next.delete(url);
        return next;
      });
    }
  };

  // 132 (1.4.18): حذف النسخة المحفوظة من سورة واحدة فقط — من
  // 'sadiq-audio-v1' + تحديث الحالة؛ بقية السور المحفوظة لا تُمسّ.
  const handleDeleteCachedSurah = async (surah: SurahReference) => {
    if (!openReciter || !activeMoshaf) return;
    const reciterId = openReciter.id;
    const moshaf = activeMoshaf;
    const url = getSurahAudioUrl(moshaf, surah.number);
    const deleted = await deleteCachedAudio(url);
    setConfirmDeleteUrl(null);
    if (deleted) {
      markCachedUrl(url, false);
      return;
    }
    // فشل الحذف لا يكون صامتاً (الجولة ٤، 3-13): رسالة صريحة،
    // والشارة تُزامَن مع الحقيقة الفعلية في الكاش (قد تكون
    // النسخة غائبة أصلاً فتختفي الشارة، أو باقية فتبقى مع
    // إمكان إعادة المحاولة).
    const stillCached = await isAudioUrlCached(url);
    markCachedUrl(url, stillCached);
    if (
      viewContextRef.current.reciterId === reciterId &&
      viewContextRef.current.moshafId === moshaf.id
    ) {
      setSingleDownloadError(
        stillCached
          ? `تعذّر حذف النسخة المحفوظة من سورة ${cleanSurahName(surah.name)} — ما زالت محفوظة، حاول مجدداً.`
          : `النسخة المحفوظة من سورة ${cleanSurahName(surah.name)} غير موجودة أصلاً، فلا شيء لحذفه.`
      );
    }
  };

  // 179: تشغيل أي قائمة سور (مفضلة أو مخصصة) بالقارئ الافتراضي،
  // عبر محرك القوائم نفسه (playSurahFromReciter مع queueSurahs).
  const handlePlaySurahList = useCallback(
    async (surahNumbers: number[]) => {
      const clean = cleanSurahList(surahNumbers);
      if (clean.length === 0) {
        setPlayNotice('لا توجد سور في هذه القائمة للتشغيل.');
        return;
      }
      const reciter =
        reciters.find((r) => r.id === selectedDefaultReciterId) ?? reciters[0];
      if (!reciter || reciter.moshaf.length === 0) {
        setPlayNotice('تعذّر التشغيل: قائمة القرّاء غير متوفرة حالياً.');
        return;
      }
      // المصحف الأوسع تغطية لهذه القائمة.
      const scored = reciter.moshaf
        .map((m) => ({
          moshaf: m,
          covered: clean.filter((n) => getAvailableSurahsForMoshaf(m).has(n)).length,
        }))
        .sort((a, b) => b.covered - a.covered);
      const best = scored[0];
      if (!best || best.covered === 0) {
        setPlayNotice('لا تتوفر أيٌّ من سور هذه القائمة لدى القارئ الافتراضي.');
        return;
      }
      const available = getAvailableSurahsForMoshaf(best.moshaf);
      const queueList = clean
        .filter((n) => available.has(n))
        .map((n) => ({
          number: n,
          name: allSurahs.find((s) => s.number === n)?.name ?? `سورة ${toArabicDigits(n)}`,
        }));
      if (queueList.length === 0) {
        setPlayNotice('لا تتوفر أيٌّ من سور هذه القائمة لدى القارئ الافتراضي.');
        return;
      }
      // إسقاط السور غير المتوفرة لا يكون صامتاً: يُشعَر المستخدم
      // بما سيُشغَّل وما لن يُشغَّل قبل بدء التشغيل.
      const droppedCount = clean.length - queueList.length;
      setPlayNotice(
        droppedCount > 0
          ? `سيُشغَّل ${surahsLabel(queueList.length)} من القائمة — ${surahsLabel(droppedCount)} غير ${droppedCount === 2 ? 'متوفرتان' : 'متوفرة'} لدى القارئ الافتراضي فلن تُشغَّل.`
          : null
      );
      await playSurahFromReciter(
        reciter,
        best.moshaf,
        queueList[0].number,
        queueList[0].name,
        queueList
      );
    },
    [reciters, selectedDefaultReciterId, allSurahs, playSurahFromReciter]
  );

  const [currentDownloadSurah, setCurrentDownloadSurah] = useState<string>('');

  const cancelAlbumDownload = useCallback(() => {
    cancelAlbumDownloadRef.current = true;
    albumDownloadRef.current?.controller.abort();
  }, []);

  const handleDownloadAlbum = async (
    onlySurahs?: SurahReference[],
    // سياق صريح لإعادة الفاشلة من ملخصها (2-1): التنزيل من
    // القارئ/المصحف الأصليين لا من سياق الشاشة الحالي.
    context?: { reciter: Reciter; moshaf: Moshaf }
  ) => {
    const reciter = context?.reciter ?? openReciter;
    const moshaf = context?.moshaf ?? activeMoshaf;
    if (!reciter || !moshaf) return;
    // لا تنزيل ألبوم ثانٍ أثناء عمل واحد (3-11) — ولا صمت:
    // حفظ سابق ما زال يُنهى (بعد تبديل السياق مثلاً).
    if (albumDownloadRef.current) {
      setAlbumDownloadError(
        'جارٍ إنهاء حفظ سابق — انتظر لحظة ثم حاول مجدداً.'
      );
      return;
    }
    const targets =
      onlySurahs ?? allSurahs.filter((s) => availableSurahSet.has(s.number));
    if (targets.length === 0) {
      setAlbumDownloadError(
        'لا توجد سور متوفرة في هذا المصحف لحفظها للاستماع دون اتصال.'
      );
      return;
    }

    const controller = new AbortController();
    albumDownloadRef.current = { reciterId: reciter.id, controller };
    cancelAlbumDownloadRef.current = false;
    setAlbumDownloadError(null);
    setAlbumResult(null);
    setAlbumDownloadState({
      active: true,
      done: 0,
      total: targets.length,
      reciterId: reciter.id,
      moshafId: moshaf.id,
    });
    setCurrentDownloadSurah('');

    // عدّ صادق (3-1): النجاح هو الحفظ الفعلي دون اتصال
    // (cached) أو كونها محفوظة أصلاً؛ ما نُزّل ولم يُحفظ أو
    // رمى خطأً يُعدّ فاشلاً ويُعرض في الملخص مع زر إعادة.
    let done = 0;
    let succeeded = 0;
    const failedSurahs: SurahReference[] = [];
    let cancelled = false;
    for (const surah of targets) {
      if (cancelAlbumDownloadRef.current || controller.signal.aborted) {
        cancelled = true;
        break;
      }
      if (mountedRef.current) setCurrentDownloadSurah(surah.name);
      const url = getSurahAudioUrl(moshaf, surah.number);
      if (cachedUrls[url]) {
        succeeded += 1;
      } else {
        try {
          const res = await cacheAndDownloadAudio(
            url,
            `${reciter.name} - ${surah.name}.mp3`,
            false,
            controller.signal
          );
          if (res.cached) {
            succeeded += 1;
            if (mountedRef.current) markCachedUrl(url, true);
          } else {
            failedSurahs.push(surah);
          }
        } catch (err: unknown) {
          if (
            (err as { name?: string } | null)?.name === 'AbortError' ||
            controller.signal.aborted
          ) {
            cancelled = true;
            break;
          }
          failedSurahs.push(surah);
        }
      }
      done += 1;
      if (mountedRef.current) {
        setAlbumDownloadState({
          active: true,
          done,
          total: targets.length,
          reciterId: reciter.id,
          moshafId: moshaf.id,
        });
      }
    }
    if (albumDownloadRef.current?.controller === controller) {
      albumDownloadRef.current = null;
    }
    if (mountedRef.current) {
      setAlbumDownloadState((prev) => ({ ...prev, active: false }));
      setCurrentDownloadSurah('');
      // الملخص مربوط بسياقه الأصلي (2-1): إن بدّل المستخدم
      // المصحف/القارئ أثناء الإلغاء لا يبعث الملخص تحت السياق
      // الجديد، ويظهر فقط عند العودة لسياقه.
      setAlbumResult({ succeeded, failedSurahs, cancelled, reciter, moshaf });
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 flex flex-col items-center justify-center gap-3 text-sm text-neutral-500">
        <Loader2 className="h-7 w-7 animate-spin text-black dark:text-white" />
        <span role="status">جارٍ تحميل قائمة القرّاء...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 flex flex-col items-center justify-center gap-4 text-center">
        <p role="alert" className="text-sm text-neutral-700 dark:text-neutral-300">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
        >
          <RotateCcw className="h-4 w-4" />
          <span>إعادة المحاولة</span>
        </button>
      </div>
    );
  }

  // Album Detail View for a selected Reciter
  if (openReciter) {
    // تقدم/ملخص الألبوم لا يُعرضان إلا في سياق تنزيلهما الأصلي
    // (الجولة ٤، 2-1).
    const albumProgressInThisContext =
      albumDownloadState.active &&
      albumDownloadState.reciterId === openReciter.id &&
      albumDownloadState.moshafId === activeMoshaf?.id;
    const albumResultInThisContext =
      albumResult &&
      albumResult.reciter.id === openReciter.id &&
      albumResult.moshaf.id === activeMoshaf?.id
        ? albumResult
        : null;
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-4 pb-8">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
          <button
            type="button"
            onClick={() => {
              cancelAlbumDownload();
              setOpenReciterId(null);
              setSelectedMoshafIdx(0);
              setJuzFilter('all');
              setSurahQuery('');
              // رسائل السياق السابق لا تظهر قديمة في سياق آخر.
              // ملخص الألبوم لا يُمسح: مربوط بسياقه (2-1) فيظهر
              // فقط عند العودة لقارئه ومصحفه.
              setPlayNotice(null);
              setAlbumDownloadError(null);
              setSingleDownloadError(null);
            }}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-xs font-semibold text-black hover:bg-neutral-50 dark:border-neutral-800 dark:text-white dark:hover:bg-neutral-950"
          >
            <ArrowRight className="h-4 w-4" />
            <span>عودة إلى القرّاء</span>
          </button>
          <h1 className="text-base sm:text-lg font-bold text-black dark:text-white truncate">
            {openReciter.name}
          </h1>
          <div className="w-16" />
        </div>

        {/* Moshaf switcher if multiple */}
        {openReciter.moshaf.length > 1 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {openReciter.moshaf.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={idx === selectedMoshafIdx}
                onClick={() => {
                  cancelAlbumDownload();
                  setSelectedMoshafIdx(idx);
                  setPlayNotice(null);
                  setAlbumDownloadError(null);
                  setSingleDownloadError(null);
                }}
                className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  idx === selectedMoshafIdx
                    ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                    : 'border-neutral-200 text-neutral-700 hover:border-black dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>
        )}

        {/* Album Primary Actions */}
        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void handlePlayWholeQuran()}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-black px-4 py-3 text-xs sm:text-sm font-bold text-white dark:bg-white dark:text-black transition-transform active:scale-[0.99]"
          >
            <ListMusic className="h-4 w-4" />
            <span>
              {availableSurahSet.size >= 114
                ? 'تشغيل المصحف كاملاً'
                : `تشغيل السور المتوفرة (${surahsLabel(availableSurahSet.size)})`}
            </span>
          </button>

          {albumProgressInThisContext ? (
            <div className="flex min-h-[48px] flex-col justify-center gap-2 rounded-2xl border border-black px-4 py-3 dark:border-white">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs sm:text-sm font-bold text-black dark:text-white">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  <span className="tabular-nums">
                    جارٍ الحفظ
                    {currentDownloadSurah ? ` · سورة ${cleanSurahName(currentDownloadSurah)}` : ''} (
                    {toArabicDigits(albumDownloadState.done)}/
                    {toArabicDigits(albumDownloadState.total)})
                    {albumDownloadState.total > 0
                      ? ` (${toArabicDigits(Math.round((albumDownloadState.done / albumDownloadState.total) * 100))}٪)`
                      : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={cancelAlbumDownload}
                  className="min-h-[40px] shrink-0 rounded-xl border border-neutral-300 px-3 py-1.5 text-xs font-bold text-black hover:bg-neutral-50 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-950"
                >
                  إلغاء الحفظ
                </button>
              </div>
              {/* شريط تقدم موسوم + منطقة حية (الجولة ٤، 4-5):
                  قارئ الشاشة يسمع التقدم أثناء الحفظ لا النتيجة
                  النهائية فقط. */}
              <div
                role="progressbar"
                aria-label="تقدم حفظ السور للاستماع دون اتصال"
                aria-valuemin={0}
                aria-valuemax={albumDownloadState.total}
                aria-valuenow={albumDownloadState.done}
                aria-valuetext={`حُفظت ${toArabicDigits(albumDownloadState.done)} من ${toArabicDigits(albumDownloadState.total)}`}
                className="h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
              >
                <div
                  className="h-full rounded-full bg-black transition-[width] dark:bg-white"
                  style={{
                    width: `${
                      albumDownloadState.total > 0
                        ? Math.round(
                            (albumDownloadState.done /
                              albumDownloadState.total) *
                              100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <span role="status" aria-live="polite" className="sr-only">
                جارٍ حفظ السور للاستماع دون اتصال: حُفظت{' '}
                {toArabicDigits(albumDownloadState.done)} من{' '}
                {toArabicDigits(albumDownloadState.total)}
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={albumDownloadState.active}
              onClick={() => void handleDownloadAlbum()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-neutral-300 px-4 py-3 text-xs sm:text-sm font-bold text-black hover:bg-neutral-50 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-950 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>
                {albumDownloadState.active
                  ? 'جارٍ إنهاء حفظ سابق...'
                  : `حفظ السور المتوفرة (${toArabicDigits(availableSurahSet.size)}) للاستماع دون اتصال`}
              </span>
            </button>
          )}
        </div>

        {albumDownloadError && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-3 text-xs leading-relaxed text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
          >
            {albumDownloadError}
          </p>
        )}

        {albumResultInThisContext && !albumDownloadState.active && (
          <div
            role={albumResultInThisContext.failedSurahs.length > 0 ? 'alert' : 'status'}
            className="mb-5 rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-3 text-xs leading-relaxed text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
          >
            <p>
              {albumResultInThisContext.cancelled ? 'أُلغي الحفظ — ' : ''}
              حُفظت {surahsLabel(albumResultInThisContext.succeeded)} بنجاح
              {albumResultInThisContext.failedSurahs.length > 0
                ? `، وتعذّر حفظ ${surahsLabel(albumResultInThisContext.failedSurahs.length)} — تحقق من الاتصال وحاول مجدداً.`
                : ' للاستماع دون اتصال.'}
            </p>
            {albumResultInThisContext.failedSurahs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void handleDownloadAlbum(
                    albumResultInThisContext.failedSurahs,
                    {
                      reciter: albumResultInThisContext.reciter,
                      moshaf: albumResultInThisContext.moshaf,
                    }
                  )
                }
                className="mt-2 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-black px-4 text-xs font-bold text-white dark:bg-white dark:text-black"
              >
                <RotateCcw className="h-4 w-4" />
                <span>
                  إعادة محاولة حفظ السور الفاشلة (
                  {toArabicDigits(albumResultInThisContext.failedSurahs.length)})
                </span>
              </button>
            )}
          </div>
        )}

        {playNotice && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-3 text-xs leading-relaxed text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
            {playNotice}
          </p>
        )}

        {singleDownloadError && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-3 text-xs leading-relaxed text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
            {singleDownloadError}
          </p>
        )}

        {/* Search & Juz Filter */}
        <div className="mb-4 flex flex-col sm:flex-row gap-2.5">
          <input
            type="search"
            aria-label="بحث السور باسمها أو اسمها الإنجليزي أو رقمها"
            value={surahQuery}
            onChange={(e) => setSurahQuery(e.target.value)}
            placeholder="ابحث باسم السورة أو اسمها الإنجليزي أو رقمها..."
            className="min-h-[44px] flex-1 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:placeholder:text-neutral-400 dark:focus:border-white"
          />
          <select
            aria-label="تصفية حسب الجزء"
            value={juzFilter}
            onChange={(e) =>
              setJuzFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="min-h-[44px] rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:focus:border-white"
          >
            <option value="all">جميع الأجزاء (٣٠)</option>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
              <option key={j} value={j}>
                الجزء {toArabicDigits(j)}
              </option>
            ))}
          </select>
        </div>

        {/* 114 Surahs List */}
        <div
          ref={surahListRef}
          className="divide-y divide-neutral-200 dark:divide-neutral-800 rounded-2xl border border-neutral-200 dark:border-neutral-800"
        >
          {filteredSurahs.length === 0 && (
            <p
              role="status"
              className="px-4 py-8 text-center text-xs text-neutral-500 dark:text-neutral-400"
            >
              {allSurahs.length === 0
                ? 'جارٍ تحميل قائمة السور...'
                : 'لا نتائج مطابقة — جرّب كلمة أخرى أو غيّر تصفية الجزء.'}
            </p>
          )}
          {filteredSurahs.map((surah) => {
            const isAvailable = availableSurahSet.has(surah.number);
            const url = activeMoshaf ? getSurahAudioUrl(activeMoshaf, surah.number) : '';
            const isThisActive = activeTrack?.url === url;
            const isThisPlaying = isThisActive && isPlaying;
            const isThisLoading = isThisActive && audioLoading;
            const isCached = Boolean(cachedUrls[url]);
            const isDownloadingThis = downloadingUrls.has(url);
            const knownDuration =
              isThisActive && activeDuration > 0 ? activeDuration : durationsMap[url];
            const revelationLabel = getRevelationLabel(surah.revelationType);

            return (
              <div
                key={surah.number}
                data-probe-url={isAvailable && url ? url : undefined}
                onMouseEnter={() => {
                  if (isAvailable && url) probeDuration(url);
                }}
                onFocus={() => {
                  if (isAvailable && url) probeDuration(url);
                }}
                className={`flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 ${
                  isThisActive ? 'bg-neutral-100/80 dark:bg-neutral-900/70' : ''
                }`}
              >
                <button
                  type="button"
                  disabled={!isAvailable || !activeMoshaf}
                  onClick={() => {
                    if (!activeMoshaf || !isAvailable) return;
                    setPlayNotice(null);
                    if (isThisActive) {
                      togglePlayPause();
                    } else {
                      // قائمة الانتقال من المصحف كاملاً لا من نتائج
                      // البحث/التصفية، حتى يكون «التالي» هو التالي فعلاً.
                      const queueSurahs = allSurahs
                        .filter((s) => availableSurahSet.has(s.number))
                        .map((s) => ({ number: s.number, name: s.name }));
                      void playSurahFromReciter(
                        openReciter,
                        activeMoshaf,
                        surah.number,
                        surah.name,
                        queueSurahs
                      );
                    }
                  }}
                  className="flex flex-1 items-center gap-3 text-right disabled:opacity-40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white">
                    {isThisLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isThisPlaying ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                        {toArabicDigits(surah.number)}.
                      </span>
                      <span className="font-quran text-base font-bold text-black dark:text-white truncate">
                        {surah.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                      {revelationLabel && (
                        <>
                          <span>{revelationLabel}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{ayahsLabel(surah.numberOfAyahs)}</span>
                      {knownDuration ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatAudioTime(knownDuration)}</span>
                        </>
                      ) : null}
                      {isCached && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-black dark:text-white">محفوظ</span>
                        </>
                      )}
                      {!isAvailable && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>غير متوفرة في هذا المصحف</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                {isAvailable && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFavourites((prev) => toggleFavouriteSurah(prev, surah.number))
                      }
                      aria-label={
                        isFavouriteSurah(favourites, surah.number)
                          ? `إزالة ${surah.name} من المفضلة`
                          : `إضافة ${surah.name} إلى المفضلة`
                      }
                      aria-pressed={isFavouriteSurah(favourites, surah.number)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-200 text-black hover:bg-neutral-100 dark:border-neutral-800 dark:text-white dark:hover:bg-neutral-900"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          isFavouriteSurah(favourites, surah.number)
                            ? 'fill-amber-400 text-amber-500'
                            : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      disabled={isDownloadingThis}
                      onClick={() => void handleDownloadSingleSurah(surah)}
                      aria-label={`حفظ ${surah.name} للاستماع دون اتصال`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-200 text-black hover:bg-neutral-100 dark:border-neutral-800 dark:text-white dark:hover:bg-neutral-900"
                    >
                      {isDownloadingThis ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isCached ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </button>
                    {/* 132 (1.4.18): حذف النسخة المحفوظة من هذه السورة
                        فقط — نقرة أولى تطلب التأكيد، والثانية تحذف. */}
                    {isCached &&
                      (confirmDeleteUrl === url ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCachedSurah(surah)}
                            aria-label={`تأكيد حذف النسخة المحفوظة من سورة ${cleanSurahName(surah.name)}`}
                            className="flex h-11 min-h-[44px] items-center justify-center rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                          >
                            تأكيد حذف {surah.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUrl(null)}
                            className="flex h-11 min-h-[44px] items-center justify-center rounded-xl border border-neutral-200 px-3 text-xs font-bold text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
                          >
                            إلغاء
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUrl(url)}
                          aria-label={`حذف النسخة المحفوظة من سورة ${cleanSurahName(surah.name)}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 5 Reciter Cards Directory
  const unavailableNames = getUnavailableReciterNames(reciters);
  const favouriteSurahs = cleanSurahList(favourites)
    .map((n) => allSurahs.find((s) => s.number === n))
    .filter((s): s is SurahReference => Boolean(s));
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-5 pb-8">
      <header className="mb-6 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold text-black dark:text-white">القرّاء</h1>
        <p className="mt-1 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
          استمع إلى تلاوة القرّاء أو احفظ السور للاستماع دون اتصال
        </p>
        {reciters.length > 0 && unavailableNames.length > 0 && (
          <p
            role="status"
            className="mt-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400"
          >
            {unavailableNames.length === 1
              ? `القارئ ${unavailableNames[0]} غير متاح حالياً.`
              : `القرّاء ${joinArabicNames(unavailableNames)} غير ${unavailableNames.length === 2 ? 'متاحان' : 'متاحون'} حالياً.`}
          </p>
        )}
      </header>

      {/* المفضلة وقوائم التشغيل (179) — قسم قابل للطي */}
      <section className="mb-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4">
        <button
          type="button"
          onClick={() => {
            setFavsOpen((v) => !v);
            setPlayNotice(null);
          }}
          aria-expanded={favsOpen}
          className="flex min-h-[44px] w-full items-center justify-between text-sm font-bold text-black dark:text-white"
        >
          <span>
            المفضلة وقوائم التشغيل{' '}
            <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              ({countLabel(favouriteSurahs.length, 'سورة مفضلة واحدة', 'سورتان مفضلتان', 'سور مفضلة', 'سورة مفضلة')} ·{' '}
              {countLabel(playlists.length, 'قائمة واحدة', 'قائمتان', 'قوائم', 'قائمة')})
            </span>
          </span>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {favsOpen ? 'إخفاء' : 'عرض'}
          </span>
        </button>
        {favsOpen && (
          <div className="mt-3 space-y-4">
            {playNotice && (
              <p
                role="status"
                className="rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
                {playNotice}
              </p>
            )}
            {favouriteSurahs.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                لا سور مفضلة بعد — اضغط النجمة بجانب أي سورة في ألبوم قارئ.
              </p>
            ) : (
              <div>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {favouriteSurahs.map((s) => (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() =>
                        setFavourites((prev) => toggleFavouriteSurah(prev, s.number))
                      }
                      aria-label={`إزالة ${s.name} من المفضلة`}
                      title={`إزالة ${s.name} من المفضلة`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-xs font-semibold text-black hover:border-red-400 hover:bg-red-50 dark:border-neutral-700 dark:text-white dark:hover:border-red-800 dark:hover:bg-red-950"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      <span>{s.name}</span>
                      {/* إشارة إزالة صريحة مرئية (الجولة ٤، 4-14):
                          الرقاقة كلها زر حذف، فكلمة «إزالة» و×
                          بتباين كافٍ يقولان ذلك قبل النقر لا
                          aria-label وحده لقارئ الشاشة. */}
                      <span className="inline-flex items-center gap-0.5 border-r border-neutral-300 pr-1.5 text-[11px] font-bold text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">
                        <X className="h-4 w-4" aria-hidden="true" />
                        إزالة
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handlePlaySurahList(favouriteSurahs.map((s) => s.number))
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 text-xs font-bold text-white dark:bg-white dark:text-black"
                >
                  <Play className="h-4 w-4" />
                  <span>تشغيل المفضلة</span>
                </button>
              </div>
            )}

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="اسم قائمة جديدة (مثلاً: ورد الصباح)"
                  aria-label="اسم قائمة التشغيل الجديدة"
                  className="flex-1 min-h-[44px] rounded-xl border border-neutral-200 bg-white px-3.5 text-sm text-black placeholder:text-neutral-500 focus:border-black dark:placeholder:text-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:focus:border-white"
                />
                <button
                  type="button"
                  disabled={!newPlaylistName.trim() || favouriteSurahs.length === 0}
                  onClick={() => {
                    const next = createSurahPlaylist(
                      playlists,
                      newPlaylistName,
                      favouriteSurahs.map((s) => s.number)
                    );
                    if (!next) return;
                    setPlaylists(next);
                    setNewPlaylistName('');
                    setPlaylistNotice(`أُنشئت قائمة «${newPlaylistName.trim()}» من المفضلة.`);
                    // مؤقّت مُدار (3-13): إنشاء ثانٍ سريع لا يمحو
                    // مؤقّتُ الأول رسالةَ الثاني مبكراً.
                    if (playlistNoticeTimerRef.current) {
                      clearTimeout(playlistNoticeTimerRef.current);
                    }
                    playlistNoticeTimerRef.current = setTimeout(() => {
                      playlistNoticeTimerRef.current = null;
                      setPlaylistNotice(null);
                    }, 3000);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-300 px-4 text-xs font-bold text-black dark:border-neutral-700 dark:text-white disabled:opacity-40"
                >
                  <span>إنشاء قائمة من المفضلة</span>
                </button>
              </div>
              {(!newPlaylistName.trim() || favouriteSurahs.length === 0) && (
                <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                  {favouriteSurahs.length === 0
                    ? 'لإنشاء قائمة: أضف سوراً إلى المفضلة أولاً (النجمة بجانب أي سورة في ألبوم قارئ)، ثم اكتب اسماً للقائمة.'
                    : 'لإنشاء القائمة: اكتب اسماً لها أولاً.'}
                </p>
              )}
              {playlistNotice && (
                <p
                  role="status"
                  className="mt-2 text-xs font-semibold text-black dark:text-white"
                >
                  {playlistNotice}
                </p>
              )}
              {playlists.length > 0 && (
                <div className="mt-3 divide-y divide-neutral-200 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800">
                  {playlists.map((pl) => (
                    <div
                      key={pl.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-black dark:text-white truncate">
                          {pl.name}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {surahsLabel(pl.surahNumbers.length)}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handlePlaySurahList(pl.surahNumbers)}
                          aria-label={`تشغيل قائمة ${pl.name}`}
                          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-black px-4 text-xs font-bold text-white dark:bg-white dark:text-black"
                        >
                          <Play className="h-4 w-4" />
                          <span>تشغيل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPlaylists((prev) => deleteSurahPlaylist(prev, pl.id))
                          }
                          aria-label={`حذف قائمة ${pl.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 dark:border-neutral-800 dark:text-neutral-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {reciters.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-neutral-200 px-4 py-10 text-center dark:border-neutral-800">
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            لا يوجد قرّاء متاحون حالياً.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
          >
            <RotateCcw className="h-4 w-4" />
            <span>إعادة تحميل قائمة القرّاء</span>
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {reciters.map((reciter) => {
          const primaryMoshaf = reciter.moshaf[0];
          const isDefault = reciter.id === selectedDefaultReciterId;
          return (
            <button
              key={reciter.id}
              type="button"
              onClick={() => {
                setOpenReciterId(reciter.id);
                setSelectedMoshafIdx(0);
                setPlayNotice(null);
                setAlbumDownloadError(null);
                setSingleDownloadError(null);
              }}
              className="flex min-h-[112px] flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 text-right transition-colors hover:border-black dark:border-neutral-800 dark:bg-black dark:hover:border-white"
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-800">
                  <Headphones className="h-5 w-5 text-black dark:text-white" />
                </div>
                {isDefault && (
                  <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                    القارئ الافتراضي
                  </span>
                )}
              </div>

              <div className="mt-4">
                <h2 className="text-base font-bold text-black dark:text-white">
                  {reciter.name}
                </h2>
                {primaryMoshaf && (
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    {primaryMoshaf.name} · {surahsLabel(primaryMoshaf.surah_total)}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
