import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Image as ImageIcon, Loader2, RotateCcw, Type, X } from 'lucide-react';
import {
  fetchSurahUthmani,
  fetchTafsirByAyah,
  resolveTafsirBook,
} from '../lib/api';
import { tafsirPlainText } from '../lib/tafsirDisplay';
import {
  TafsirBody,
  TafsirCopyButton,
  TafsirFontSizeControls,
  useTafsirFontSize,
} from './TafsirBody';
import { shareAyahAsImage } from '../lib/shareImage';
import { QURAN_FONTS, resolveQuranFont } from '../lib/quranFonts';
import {
  groupTextPages,
  layoutKashidaLines,
  probeKashidaEngine,
  type KashidaEngineKind,
  type LayoutLine,
  type LayoutToken,
  type MeasureFn,
} from '../lib/kashidaLayout';
import { useDialogFocus } from '../hooks/useDialogFocus';
import {
  ayahsLabel,
  BASMALA_UTHMANI,
  cleanSurahName,
  getRevelationLabel,
  resolvePageFromMeta,
  stripLeadingBasmala,
  toArabicDigits,
  userErrorMessage,
} from '../lib/arabic';
import type { Ayah, QuranMeta, SurahData } from '../types/quran';

interface TextReaderProps {
  surahNumber: number;
  surahName: string;
  meta: QuranMeta | null;
  /** Global ayah number of the first ayah of the current Mushaf page. */
  anchorGlobalAyah: number;
  /** Global ayah number currently being recited, if any. */
  audioGlobalAyah: number | null;
  isAudioPlaying: boolean;
  hasActiveAudio: boolean;
  /** Same 60..130 setting as the page zoom; in text mode it scales the font. */
  textSizePercent: number;
  /** Base font size in px from Settings (`settings.fontSize`, 18..38) —
   *  the text-mode font is base × zoom%. Defaults to the 34px base. */
  baseFontSizePx?: number;
  /** خط الآيات المختار من الإعدادات — معامل حجمه وارتفاع
   * سطره يضبطان النص المتدفق وآية الورقة. */
  quranFontId?: string;
  /** وصول سريع للخط والحجم من داخل القراءة النصية دون
   * مغادرتها (توصية المقارنة المرجعية) — التفعيل فوري
   * والحفظ في الإعدادات بالآلية القائمة عبر الأب. */
  onChangeQuranFont?: (id: string) => void;
  onChangeFontSize?: (size: number) => void;
  /** وضع الصفحة النصية: ١٥ سطراً في الصفحة كالمصحف المطبوع. */
  textPageMode?: boolean;
  onChangeTextPageMode?: (enabled: boolean) => void;
  /** كتاب التفسير المختار من الإعدادات (معرّف Quran.com) —
   * ورقة التفسير تعرض الكتاب نفسه المختار في كل موضع. */
  tafsirBookId?: number;
  /** حجم خط التفسير من الإعدادات — تحكم +/− داخل الورقة يحفظه. */
  tafsirFontSize?: number;
  onChangeTafsirFontSize?: (size: number) => void;
  isDark?: boolean;
  /** تمرير تلقائي صامت بلا صوت (177) — من الإعدادات. */
  autoScrollEnabled?: boolean;
  /** سرعة التمرير التلقائي 1..5 — الافتراضي 2. */
  autoScrollSpeed?: number;
  onVisiblePageChange: (page: number) => void;
  onToggleControls: () => void;
  // زر «استمع» في الشريط العلوي وحده (MushafReader) — لا نسخة
  // ثانية في بطاقة الترويسة هنا حتى لا يتكرر الفعل نفسه.
}

/** Text-mode font size: settings base (px) scaled by the zoom percent. */
export function computeTextFontSizePx(
  baseFontSizePx = 34,
  textSizePercent = 100
): number {
  const base = Number.isFinite(baseFontSizePx) ? baseFontSizePx : 34;
  const pct = Number.isFinite(textSizePercent) ? textSizePercent : 100;
  // N2: قيد الناتج — تكبير مخزّن بلا قيد (200٪ مثلاً) كان يصنع
  // خط 52px؛ النطاق السليم 12..64px مهما كانت المدخلات.
  return Math.max(12, Math.min(64, Math.round((base * pct) / 100)));
}

interface VisibleInfo {
  page: number;
  hizbQuarter?: number;
  global: number;
}

/** Small ornate medallion holding the ayah number inside it, flowing inline
 *  with the text like the printed Mushaf — a bordered pill, the digits
 *  centred inside it, no margins, so the text flows continuously. */
// علامة نهاية آية ذهبية مزخرفة بروح مرجع علي (لقطة
// 2026-12-11) — ميدالية بحلقتين في index.css، تصميمنا الخاص.
const AYAH_MARKER_CLASS = 'ayah-marker';

/** «الحزب ٣» / «الحزب ٣ · ربع الحزب» / «… · نصف الحزب» / «… · ثلاثة أرباع الحزب» */
function hizbLabel(hizbQuarter?: number): string | null {
  if (!hizbQuarter || hizbQuarter < 1 || hizbQuarter > 240) return null;
  const hizb = Math.ceil(hizbQuarter / 4);
  const quarter = ((hizbQuarter - 1) % 4) + 1;
  const quarterLabel =
    quarter === 1
      ? ''
      : quarter === 2
        ? ' · ربع الحزب'
        : quarter === 3
          ? ' · نصف الحزب'
          : ' · ثلاثة أرباع الحزب';
  return `الحزب ${toArabicDigits(hizb)}${quarterLabel}`;
}

function cleanAyahText(text: string): string {
  return text.replace(/^\uFEFF+/, '').trim();
}

export function TextReader({
  surahNumber,
  surahName,
  meta,
  anchorGlobalAyah,
  audioGlobalAyah,
  isAudioPlaying,
  hasActiveAudio,
  textSizePercent,
  baseFontSizePx = 34,
  quranFontId,
  onChangeQuranFont,
  onChangeFontSize,
  textPageMode = false,
  onChangeTextPageMode,
  tafsirBookId,
  tafsirFontSize,
  onChangeTafsirFontSize,
  isDark = false,
  autoScrollEnabled = false,
  autoScrollSpeed = 2,
  onVisiblePageChange,
  onToggleControls,
}: TextReaderProps) {
  const [surahDataRaw, setSurahDataRaw] = useState<SurahData | null>(null);
  // نص معروض فقط إن كان للسورة الحالية (3-4): بيانات سورة سابقة
  // باقية أثناء تحميل الجديدة لا تظهر تحت اسم الحالية.
  const surahData =
    surahDataRaw?.number === surahNumber ? surahDataRaw : null;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedGlobal, setSelectedGlobal] = useState<number | null>(null);
  const [visibleInfo, setVisibleInfo] = useState<VisibleInfo | null>(null);
  // Tafsir (the book chosen in Settings) for the selected ayah (bottom sheet).
  const tafsirBook = resolveTafsirBook(tafsirBookId);
  const [tafsirHtml, setTafsirHtml] = useState<string | null>(null);
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [tafsirError, setTafsirError] = useState<string | null>(null);
  // مشاركة آية كصورة من ورقة التفسير (182).
  const [sharingAyah, setSharingAyah] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  // مؤقّت رسالة المشاركة مُدار (الجولة ٤، 3-13): مشاركة ثانية
  // سريعة لا يمحو مؤقّتُ الأولى رسالتَها مبكراً.
  const shareFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showShareFeedback = useCallback((msg: string, ms = 3000) => {
    if (shareFeedbackTimerRef.current) clearTimeout(shareFeedbackTimerRef.current);
    setShareFeedback(msg);
    shareFeedbackTimerRef.current = setTimeout(() => setShareFeedback(null), ms);
  }, []);
  // التمرير التلقائي الصامت (177): يتوقف بلمس المستخدم حتى يستأنفه.
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  // حجم خط التفسير (يُحفظ في الإعدادات عبر الأب إن مرّره).
  const [tafsirFontPx, setTafsirFontPx] = useTafsirFontSize(
    tafsirFontSize,
    onChangeTafsirFontSize
  );
  // نقاط توقف الورقة: نصف شاشة ابتداءً، وكاملة بالسحب لأعلى
  // أو نقر المقبض؛ السحب لأسفل من النصف يغلقها. إدارة التركيز
  // وEscape في useDialogFocus لا تتأثر — المقبض زر داخل الحوار.
  const [sheetSnap, setSheetSnap] = useState<'half' | 'full'>('half');
  // ورقة الوصول السريع للخط والحجم داخل القراءة النصية.
  const [fontSheetOpen, setFontSheetOpen] = useState(false);
  // نسخة التخطيط: تتبدل مع كل إعادة تخطيط أسطر فيعيد
  // مراقب الآية الظاهرة الاشتراك في المقاطع الجديدة.
  const [layoutVersion, setLayoutVersion] = useState(0);
  const fontSheetRef = useDialogFocus(fontSheetOpen, () =>
    setFontSheetOpen(false)
  );
  const sheetDragRef = useRef<{ startY: number; moved: boolean } | null>(
    null
  );
  // نقر المتصفح بعد السحب يُكتم حتى لا يُبدَّل التوقف مرتين.
  const suppressSheetClickRef = useRef(false);

  const selectedAyah =
    surahData?.ayahs.find((a) => a.number === selectedGlobal) ?? null;

  // إدارة تركيز ورقة التفسير (4-1): تركيز أولي داخلها، Escape
  // يغلقها، Tab محبوس فيها، والتركيز يعود للآية عند الإغلاق.
  const tafsirSheetRef = useDialogFocus(selectedAyah !== null, () =>
    setSelectedGlobal(null)
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const ayahElsRef = useRef<Map<number, HTMLSpanElement>>(new Map());
  const lastReportedPageRef = useRef<number | null>(null);
  const prevAudioRef = useRef<number | null>(null);
  const onVisiblePageChangeRef = useRef(onVisiblePageChange);
  onVisiblePageChangeRef.current = onVisiblePageChange;

  // حارس تسلسل (3-4): تقليب سريع عبر حدود السور — نتيجة أو خطأ
  // قديم لا يمسح الأحدث ولا يُطفئ مؤشر تحميله.
  const loadSeqRef = useRef(0);
  const loadSurah = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    const isCurrent = () => seq === loadSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSurahUthmani(surahNumber);
      if (!isCurrent()) return;
      if (res.data.number !== surahNumber) {
        setSurahDataRaw(null);
        setError('تعذر تحميل نص السورة. تحقق من الاتصال بالإنترنت.');
        return;
      }
      setSurahDataRaw(res.data);
    } catch (err) {
      if (!isCurrent()) return;
      setSurahDataRaw(null);
      setError(
        userErrorMessage(
          err,
          'تعذر تحميل نص السورة. تحقق من الاتصال بالإنترنت.'
        )
      );
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [surahNumber]);

  // دالة إلغاء آخر طلب تفسير (2-3): تُحفظ حتى تُلغي إعادةُ
  // المحاولة أو الانتقالُ لآية أخرى الطلبَ السابق فعلاً، لا أن
  // تُهمل دالة الإلغاء المرجعة عند إعادة المحاولة.
  const tafsirCancelRef = useRef<(() => void) | null>(null);

  // جلب التفسير في دالة واحدة (B8): يستخدمها أثر تغيّر الآية
  // وزر إعادة المحاولة معاً. ترجع دالة إلغاء حتى لا يكتب طلب
  // قديم فوق تفسير آية أحدث.
  const loadTafsirFor = useCallback(
    (ayahNumberInSurah: number) => {
      tafsirCancelRef.current?.();
      let cancelled = false;
      setTafsirLoading(true);
      setTafsirError(null);
      setTafsirHtml(null);
      void fetchTafsirByAyah(tafsirBook.id, surahNumber, ayahNumberInSurah)
        .then((res) => {
          if (cancelled) return;
          // تحقق هوية (الجولة ٤، 2-8): تفسير آية أخرى لا
          // يُعرض تحت عنوان الآية المختارة، ولا نص كتاب آخر
          // تحت اسم الكتاب المختار.
          if (
            res.data.surah !== surahNumber ||
            res.data.ayah !== ayahNumberInSurah ||
            res.data.bookId !== tafsirBook.id
          ) {
            setTafsirError(
              `تعذر تحميل ${tafsirBook.name}. تحقق من الاتصال بالإنترنت.`
            );
            return;
          }
          setTafsirHtml(res.data.text);
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setTafsirError(
              userErrorMessage(
                err,
                `تعذر تحميل ${tafsirBook.name}. تحقق من الاتصال بالإنترنت.`
              )
            );
          }
        })
        .finally(() => {
          if (!cancelled) setTafsirLoading(false);
        });
      const cancel = () => {
        cancelled = true;
      };
      tafsirCancelRef.current = cancel;
      return cancel;
    },
    // تبديل كتاب التفسير والورقة مفتوحة يعيد الجلب من الكتاب
    // الجديد (أثر الآية المختارة يعتمد هذه الدالة).
    [surahNumber, tafsirBook]
  );

  // إلغاء طلب التفسير عند فك التركيب أيضاً (قد يكون آخر طلب من
  // زر إعادة المحاولة لا من أثر تغيّر الآية).
  useEffect(
    () => () => {
      tafsirCancelRef.current?.();
      tafsirCancelRef.current = null;
    },
    []
  );

  // Load the tafsir whenever the selected ayah changes; close the sheet
  // (clear the tafsir) when nothing is selected.
  useEffect(() => {
    if (selectedAyah) setSheetSnap('half');
  }, [selectedAyah?.number]);

  useEffect(() => {
    if (!selectedAyah) {
      tafsirCancelRef.current?.();
      tafsirCancelRef.current = null;
      setTafsirHtml(null);
      setTafsirError(null);
      setTafsirLoading(false);
      return;
    }
    return loadTafsirFor(selectedAyah.numberInSurah);
  }, [selectedAyah, loadTafsirFor]);

  useEffect(() => {
    setSelectedGlobal(null);
    setVisibleInfo(null);
    lastReportedPageRef.current = null;
    prevAudioRef.current = null;
    void loadSurah();
  }, [surahNumber, loadSurah]);

  // When a surah finishes loading: set the initial page/hizb indicator and
  // scroll to the recited ayah (if it is in this surah) or to the first ayah
  // of the current Mushaf page.
  useEffect(() => {
    if (!surahData) return;
    const inSurah = (g: number | null) =>
      g != null && surahData.ayahs.some((a) => a.number === g);
    const target =
      hasActiveAudio && inSurah(audioGlobalAyah)
        ? audioGlobalAyah!
        : inSurah(anchorGlobalAyah)
          ? anchorGlobalAyah
          : (surahData.ayahs[0]?.number ?? null);
    const anchorAyah =
      surahData.ayahs.find((a) => a.number === anchorGlobalAyah) ??
      surahData.ayahs[0];
    if (anchorAyah) {
      setVisibleInfo({
        page: anchorAyah.page,
        hizbQuarter: anchorAyah.hizbQuarter,
        global: anchorAyah.number,
      });
    }
    if (target == null) return;
    requestAnimationFrame(() => {
      const el = ayahElsRef.current.get(target);
      if (el) el.scrollIntoView?.({ behavior: 'auto', block: 'center' });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surahData]);

  // While audio plays, follow the recited ayah: highlight + auto-scroll.
  useEffect(() => {
    if (audioGlobalAyah == null) {
      prevAudioRef.current = null;
      return;
    }
    if (!surahData || !isAudioPlaying) return;
    if (prevAudioRef.current === audioGlobalAyah) return;
    prevAudioRef.current = audioGlobalAyah;
    const el = ayahElsRef.current.get(audioGlobalAyah);
    if (el) el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, [audioGlobalAyah, isAudioPlaying, surahData]);

  // Silent auto-scroll (177): hands-free reading without audio, at the
  // speed from Settings. Any touch/wheel by the user pauses it — the
  // scroll never fights a manual scroll; the resume chip restarts it.
  // It never runs while audio is playing (the audio follow above owns
  // the scroll then), and stops at the end of the surah.
  useEffect(() => {
    setAutoScrollPaused(false);
  }, [surahNumber, autoScrollEnabled]);

  useEffect(() => {
    if (!autoScrollEnabled || autoScrollPaused) return;
    if (!surahData || loading) return;
    if (isAudioPlaying) return;
    const container = scrollRef.current;
    if (!container) return;
    const speed = Math.max(1, Math.min(5, Math.floor(autoScrollSpeed) || 2));
    const id = setInterval(() => {
      const el = scrollRef.current;
      if (!el) return;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      if (atEnd) {
        setAutoScrollPaused(true);
        return;
      }
      el.scrollTop += speed * 1.5;
    }, 100);
    return () => clearInterval(id);
  }, [autoScrollEnabled, autoScrollPaused, surahData, loading, isAudioPlaying, autoScrollSpeed]);

  const handleShareSelectedAyah = useCallback(async () => {
    if (!selectedAyah) return;
    setSharingAyah(true);
    setShareFeedback(null);
    try {
      const shareResult = await shareAyahAsImage({
        ayahText: getDisplayText(selectedAyah),
        surahName,
        ayahNumber: selectedAyah.numberInSurah,
        darkMode: isDark,
      });
      // الرسالة بحسب النتيجة الفعلية (الجولة ٤، 3-2): لا ادعاء
      // تنزيل لم يحدث، والإلغاء لا يظهر نجاحاً.
      showShareFeedback(
        shareResult === 'shared'
          ? 'فُتحت نافذة مشاركة صورة الآية.'
          : shareResult === 'downloaded'
            ? 'نُزّلت صورة الآية إلى جهازك.'
            : 'أُلغيت مشاركة صورة الآية — لم يُنزَّل شيء.'
      );
      
    } catch {
      showShareFeedback('تعذّر تجهيز صورة الآية للمشاركة أو التنزيل.');
      
    } finally {
      setSharingAyah(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAyah, surahName, isDark]);

  // Track which ayah sits in the middle band of the viewport so the bottom
  // indicator always shows the page + hizb of the text being read.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !surahData) return;
    const els = Array.from(
      container.querySelectorAll<HTMLElement>('[data-ayah]')
    );
    if (els.length === 0) return;
    lastReportedPageRef.current = null;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((en) => en.isIntersecting);
        if (visible.length === 0) return;
        visible.sort(
          (a, b) => a.boundingClientRect.top - b.boundingClientRect.top
        );
        const topEl = visible[0].target as HTMLElement;
        const page = Number(topEl.dataset.page);
        const hizbQuarter = topEl.dataset.hizbQuarter
          ? Number(topEl.dataset.hizbQuarter)
          : undefined;
        const global = Number(topEl.dataset.ayah);
        if (Number.isFinite(global) && Number.isFinite(page)) {
          setVisibleInfo({ page, hizbQuarter, global });
        }
        if (Number.isFinite(page) && page >= 1 && page <= 604) {
          if (lastReportedPageRef.current !== page) {
            lastReportedPageRef.current = page;
            onVisiblePageChangeRef.current(page);
          }
        }
      },
      { root: container, rootMargin: '-40% 0px -50% 0px' }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [surahData, layoutVersion]);


  // مرساة موضع القراءة عند تغيير الحجم (الجولة ٤، 3-15):
  // scrollTop بالبكسل يبقى بينما يتغير عرض الأسطر وارتفاعها عند
  // التدوير/تغيير الحجم/تكبير الخط، فيقفز موضع القراءة بعيداً
  // عن الآية المقروءة. الآية المرئية في الشريط الأوسط (visibleInfo)
  // هي المرساة: بعد استقرار الحجم الجديد تُعاد إلى الشريط نفسه.
  const visibleInfoRef = useRef<VisibleInfo | null>(null);
  visibleInfoRef.current = visibleInfo;
  const anchorRestoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const restoreReadingAnchor = useCallback(() => {
    const global = visibleInfoRef.current?.global;
    if (global == null) return;
    const el = ayahElsRef.current.get(global);
    el?.scrollIntoView?.({ behavior: 'auto', block: 'center' });
  }, []);
  const scheduleAnchorRestore = useCallback(() => {
    if (anchorRestoreTimerRef.current) {
      clearTimeout(anchorRestoreTimerRef.current);
    }
    anchorRestoreTimerRef.current = setTimeout(() => {
      anchorRestoreTimerRef.current = null;
      restoreReadingAnchor();
    }, 120);
  }, [restoreReadingAnchor]);

  // تغيير حجم الحاوية (تدوير/نافذة): استعادة بعد الاستقرار.
  // أول قياس يُسجَّل فقط — لا استعادة عند التركيب/تحميل السورة.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    let prevSize: { width: number; height: number } | null = null;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const size = { width: rect.width, height: rect.height };
      if (
        prevSize &&
        (Math.abs(size.width - prevSize.width) > 40 ||
          Math.abs(size.height - prevSize.height) > 40)
      ) {
        scheduleAnchorRestore();
      }
      prevSize = size;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [scheduleAnchorRestore]);

  // تكبير/تصغير الخط يعيد تدفق الأسطر بالقفزة نفسها.
  const prevFontSizeRef = useRef<number | null>(null);
  useEffect(() => {
    const size = computeTextFontSizePx(baseFontSizePx, textSizePercent);
    if (prevFontSizeRef.current !== null && prevFontSizeRef.current !== size) {
      scheduleAnchorRestore();
    }
    prevFontSizeRef.current = size;
  }, [baseFontSizePx, textSizePercent, scheduleAnchorRestore]);

  useEffect(
    () => () => {
      if (anchorRestoreTimerRef.current) {
        clearTimeout(anchorRestoreTimerRef.current);
      }
    },
    []
  );

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Taps on ayahs are handled by the ayah spans; taps on buttons too.
    if ((e.target as HTMLElement).closest('button, a, [data-ayah]')) return;
    setSelectedGlobal(null);
    onToggleControls();
  };

  const jumpToSurahStartPage = (targetSurah: number) => {
    const page = resolvePageFromMeta(meta?.pages.references, targetSurah, 1);
    onVisiblePageChangeRef.current(page);
  };

  // خط الآيات المختار: معامل الحجم يوازن حضور الخطوط عند
  // البكسل نفسه (Lateef أصغر بكثير)، وارتفاع السطر بحسب
  // الخط حتى لا يُقصّ التشكيل.
  const quranFont = resolveQuranFont(quranFontId);
  const fontSizePx = Math.round(
    computeTextFontSizePx(baseFontSizePx, textSizePercent) *
      quranFont.sizeScale
  );
  // عرض عمود النص الفعلي لتخطيط أسطر الكشيدة/الصفحة
  // النصية، وجاهزية الخط حتى لا تُقاس العروض بخط بديل.
  const [contentWidth, setContentWidth] = useState(0);
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const update = () => setContentWidth(container.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let cancelled = false;
    setFontsReady(false);
    const family = quranFont.family.split(',')[0];
    const fonts = (
      document as Document & {
        fonts?: { load: (font: string) => Promise<unknown> };
      }
    ).fonts;
    if (!fonts?.load) {
      setFontsReady(true);
      return;
    }
    void fonts
      .load(`40px ${family}`)
      .then(() => {
        if (!cancelled) setFontsReady(true);
      })
      .catch(() => {
        if (!cancelled) setFontsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [quranFont.family]);

  // قياس حي لعروض النص بمحور كشيدة معطى عبر canvas —
  // fontVariationSettings يضبط LTAT/RTAT كما سيعرضهما
  // المتصفح نفسه، فالحل مقاس لا مفترض. ذاكرة قياس لكل
  // خط وحجم حتى لا يعاد قياس الكلمات المتكررة.
  const measureCacheRef = useRef(new Map<string, number>());
  const measureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const measureText = useCallback<MeasureFn>(
    (text, axis) => {
      const key = `${quranFont.id}|${fontSizePx}|${axis.toFixed(3)}|${text}`;
      const cached = measureCacheRef.current.get(key);
      if (cached !== undefined) return cached;
      let width = Number.NaN;
      try {
        if (!measureCanvasRef.current) {
          measureCanvasRef.current = document.createElement('canvas');
        }
        const canvas = measureCanvasRef.current;
        const ctx = canvas.getContext('2d') as
          | (CanvasRenderingContext2D & { fontVariationSettings?: string })
          | null;
        if (ctx) {
          ctx.font = `${fontSizePx}px ${quranFont.family}`;
          ctx.fontVariationSettings = `"LTAT" ${axis}, "RTAT" ${axis}`;
          width = ctx.measureText(text).width;
        }
      } catch {
        width = Number.NaN;
      }
      measureCacheRef.current.set(key, width);
      return width;
    },
    [quranFont.id, quranFont.family, fontSizePx]
  );

  // سلوك محرك التصيير مع محاور الكشيدة يُفحص بقياس حقيقي
  // مرة لكل خط وحجم: مستمر/متدرج/لا دعم (عندها فقرة
  // متدفقة صادقة بلا ادعاء كشيدة).
  const kashidaEngine: KashidaEngineKind = useMemo(() => {
    if (!quranFont.kashidaAxes || !fontsReady) return 'none';
    return probeKashidaEngine(measureText);
  }, [quranFont.kashidaAxes, fontsReady, measureText]);

  // فارغة عند غياب نوع النزول أو جهله — لا فاصل «·» معلّقاً عندها.
  const revelationLabel = surahData
    ? getRevelationLabel(surahData.revelationType)
    : '';

  const firstAyah = surahData?.ayahs[0] ?? null;
  const firstAyahDisplay =
    firstAyah && surahNumber !== 1 && surahNumber !== 9
      ? stripLeadingBasmala(firstAyah.text, surahNumber, 1)
      : firstAyah
        ? cleanAyahText(firstAyah.text)
        : '';
  // Show the Basmala as its own centred line only when it was actually
  // stripped from ayah 1 (otherwise it would appear twice).
  const rawFirst = firstAyah ? cleanAyahText(firstAyah.text) : '';
  const showBasmalaLine =
    surahNumber !== 1 &&
    surahNumber !== 9 &&
    firstAyahDisplay.length > 0 &&
    firstAyahDisplay.length < rawFirst.length - 10;

  const nextSurah =
    surahNumber < 114
      ? (meta?.surahs.references.find((s) => s.number === surahNumber + 1) ??
        null)
      : null;
  const prevSurah =
    surahNumber > 1
      ? (meta?.surahs.references.find((s) => s.number === surahNumber - 1) ??
        null)
      : null;

  // The text shown for an ayah: ayah 1 without its leading Basmala
  // (shown as its own line above), everything else as-is.
  const getDisplayText = (ayah: Ayah): string =>
    ayah.numberInSurah === 1 && surahNumber !== 1 && surahNumber !== 9
      ? firstAyahDisplay
      : cleanAyahText(ayah.text);

  // تخطيط الأسطر: كشيدة حقيقية مع DigitalKhatt، و/أو
  // صفحات ١٥ سطراً في وضع الصفحة النصية. بلا قياس صالح أو
  // بلا دعم محاور وبلا وضع صفحة تبقى الفقرة المتدفقة.
  const lineLayout: LayoutLine[] | null = useMemo(() => {
    if (!surahData || !fontsReady || contentWidth < 240) return null;
    if (!textPageMode && kashidaEngine === 'none') return null;
    const framePadding = textPageMode ? 34 : 0;
    const lineWidth = Math.min(contentWidth, 672) - 24 - framePadding;
    if (lineWidth < 200) return null;
    const spaceWidth = Math.max(
      1,
      measureText('ا ا', 0) - 2 * measureText('ا', 0)
    );
    if (!Number.isFinite(spaceWidth)) return null;
    const markerFontPx = fontSizePx * 0.52;
    const tokens: LayoutToken[] = [];
    for (const ayah of surahData.ayahs) {
      const words = getDisplayText(ayah).split(/\s+/).filter(Boolean);
      for (const word of words) {
        tokens.push({
          kind: 'word',
          text: word,
          ayahGlobal: ayah.number,
          ayahInSurah: ayah.numberInSurah,
          width: measureText(word, 0),
        });
      }
      const digits = toArabicDigits(ayah.numberInSurah);
      const digitsWidth = measureText(digits, 0) * 0.52;
      tokens.push({
        kind: 'marker',
        text: digits,
        ayahGlobal: ayah.number,
        ayahInSurah: ayah.numberInSurah,
        // عرض العلامة الكلي: أرقام + حشوة em + حدود وحلقة.
        width: digitsWidth + markerFontPx * 0.76 + 6,
      });
    }
    if (tokens.some((t) => !Number.isFinite(t.width))) return null;
    return layoutKashidaLines(
      tokens,
      lineWidth,
      spaceWidth,
      measureText,
      kashidaEngine
    );
    // getDisplayText مشتقة من surahData/firstAyahDisplay أعلاه.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    surahData,
    fontsReady,
    contentWidth,
    textPageMode,
    kashidaEngine,
    measureText,
    fontSizePx,
    firstAyahDisplay,
  ]);

  // تبدّل التخطيط (خط/حجم/عرض/وضع صفحة) يعيد تدفق الأسطر —
  // مرساة القراءة تُستعاد كما عند تكبير الخط.
  const prevLayoutRef = useRef<LayoutLine[] | null | 'init'>('init');
  useEffect(() => {
    if (prevLayoutRef.current !== 'init' && prevLayoutRef.current !== lineLayout) {
      if (prevLayoutRef.current !== null) scheduleAnchorRestore();
      setLayoutVersion((v) => v + 1);
    }
    prevLayoutRef.current = lineLayout;
  }, [lineLayout, scheduleAnchorRestore]);

  // تصيير أسطر الكشيدة/الصفحة النصية: كل سطر كتلة nowrap
  // بقيمة محور LTAT/RTAT المحلولة، وداخله مقاطع الآيات
  // (آية قد تمتد على أسطر فتتعدد مقاطعها؛ النقر والتمييز
  // والتلاوة تعمل على كل مقطع، والمرجع والوصف الكامل
  // لأول مقطع من الآية).
  const seenAyahSegments = new Set<number>();
  const renderLayoutLine = (line: LayoutLine, lineIndex: number) => {
    const segments: Array<{
      ayahGlobal: number;
      ayahInSurah: number;
      tokens: LayoutToken[];
      axes: number[];
    }> = [];
    line.tokens.forEach((token, tokenIndex) => {
      const axis = line.tokenAxes?.[tokenIndex] ?? 0;
      const last = segments[segments.length - 1];
      if (last && last.ayahGlobal === token.ayahGlobal) {
        last.tokens.push(token);
        last.axes.push(axis);
      } else {
        segments.push({
          ayahGlobal: token.ayahGlobal,
          ayahInSurah: token.ayahInSurah,
          tokens: [token],
          axes: [axis],
        });
      }
    });
    return (
      <div
        key={lineIndex}
        className="kashida-line font-quran"
        style={{
          fontSize: fontSizePx,
          lineHeight: quranFont.lineHeight,
          fontVariationSettings: `"LTAT" ${line.axis}, "RTAT" ${line.axis}`,
        }}
      >
        {segments.map((segment, segmentIndex) => {
          const ayah = surahData?.ayahs.find(
            (a) => a.number === segment.ayahGlobal
          );
          const isFirstSegment = !seenAyahSegments.has(segment.ayahGlobal);
          seenAyahSegments.add(segment.ayahGlobal);
          const isAudio = audioGlobalAyah === segment.ayahGlobal;
          const isSelected = selectedGlobal === segment.ayahGlobal;
          const highlightClass =
            isSelected && isAudio
              ? 'bg-yellow-400/45 shadow-[0_0_0_2px_rgba(217,119,6,0.65)]'
              : isSelected
                ? 'bg-amber-500/25 shadow-[0_0_0_2px_rgba(217,119,6,0.65)]'
                : isAudio
                  ? 'bg-yellow-400/45'
                  : '';
          return (
            <Fragment key={`${segment.ayahGlobal}-${segmentIndex}`}>
              <span
                ref={
                  isFirstSegment
                    ? (el) => {
                        if (el) ayahElsRef.current.set(segment.ayahGlobal, el);
                        else ayahElsRef.current.delete(segment.ayahGlobal);
                      }
                    : undefined
                }
                data-ayah={segment.ayahGlobal}
                data-page={ayah?.page ?? ''}
                data-hizb-quarter={ayah?.hizbQuarter ?? ''}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={
                  isFirstSegment && ayah
                    ? `الآية ${toArabicDigits(segment.ayahInSurah)} من سورة ${cleanSurahName(surahName)}: ${getDisplayText(ayah)}`
                    : `الآية ${toArabicDigits(segment.ayahInSurah)} (تابع)`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedGlobal((prev) =>
                    prev === segment.ayahGlobal ? null : segment.ayahGlobal
                  );
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  e.stopPropagation();
                  setSelectedGlobal((prev) =>
                    prev === segment.ayahGlobal ? null : segment.ayahGlobal
                  );
                }}
                className={`cursor-pointer rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:focus-visible:ring-amber-400 ${highlightClass}`}
                style={{
                  boxDecorationBreak: 'clone',
                  WebkitBoxDecorationBreak: 'clone',
                }}
              >
                {segment.tokens.map((token, tokenIndex) => (
                  <Fragment key={tokenIndex}>
                    {tokenIndex > 0 ? ' ' : ''}
                    {token.kind === 'marker' ? (
                      <span aria-hidden="true" className={AYAH_MARKER_CLASS}>
                        {token.text}
                      </span>
                    ) : line.tokenAxes ? (
                      <span
                        style={{
                          fontVariationSettings: `"LTAT" ${segment.axes[tokenIndex]}, "RTAT" ${segment.axes[tokenIndex]}`,
                        }}
                      >
                        {token.text}
                      </span>
                    ) : (
                      token.text
                    )}
                  </Fragment>
                ))}
              </span>
              {segmentIndex < segments.length - 1 ? ' ' : ''}
            </Fragment>
          );
        })}
      </div>
    );
  };

  const renderLineLayout = (lines: LayoutLine[]) => {
    if (!textPageMode) {
      return <div>{lines.map((line, i) => renderLayoutLine(line, i))}</div>;
    }
    const pages = groupTextPages(lines);
    return (
      <div className="space-y-8">
        {pages.map((pageLines, pageIndex) => (
          <section
            key={pageIndex}
            aria-label={`صفحة نصية ${toArabicDigits(pageIndex + 1)} من ${toArabicDigits(pages.length)}`}
            className="text-page-frame px-3.5 py-4"
          >
            {pageLines.map((line, i) =>
              renderLayoutLine(line, pageIndex * 15 + i)
            )}
            <div
              aria-hidden="true"
              className="mt-3 flex items-center justify-center gap-2 text-[11px] font-bold text-amber-800/80 dark:text-amber-200/80"
            >
              <span className="h-px flex-1 bg-amber-700/30 dark:bg-amber-400/30" />
              <span>
                صفحة نصية {toArabicDigits(pageIndex + 1)} /{' '}
                {toArabicDigits(pages.length)}
              </span>
              <span className="h-px flex-1 bg-amber-700/30 dark:bg-amber-400/30" />
            </div>
          </section>
        ))}
      </div>
    );
  };

  return (
    <div className="reading-surface relative h-full w-full overflow-hidden bg-[#FAF6EC] text-neutral-900 dark:bg-[#16130e] dark:text-neutral-100">
      <div
        ref={scrollRef}
        onClick={handleContainerClick}
        onPointerDown={() => {
          if (autoScrollEnabled) setAutoScrollPaused(true);
        }}
        onWheel={() => {
          if (autoScrollEnabled) setAutoScrollPaused(true);
        }}
        className="h-full w-full overflow-y-auto overscroll-contain"
      >
        {loading && !surahData ? (
          <div
            dir="rtl"
            className="flex h-full flex-col items-center justify-center gap-3 text-sm text-neutral-700 dark:text-neutral-300"
          >
            <Loader2 className="h-7 w-7 animate-spin text-black dark:text-white" />
            <span>جارٍ تحميل نص السورة...</span>
          </div>
        ) : error && !surahData ? (
          <div
            dir="rtl"
            className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center"
          >
            <p
              role="alert"
              className="max-w-sm text-sm font-medium text-neutral-800 dark:text-neutral-200"
            >
              {error}
            </p>
            <button
              type="button"
              onClick={() => void loadSurah()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة تحميل السورة</span>
            </button>
          </div>
        ) : surahData ? (
          <div
            className="mx-auto w-full max-w-2xl px-3 pt-16"
            style={{
              // (الجولة ٤، 3-7) ارتفاع المشغّل متغير (سطور حالة
              // ولوحات وخط كبير) — الإزاحات مربوطة بمتغير CSS
              // يضبطه المشغّل/التطبيق إن وُجد، والاحتياطي هو
              // الرقم الثابت السابق نفسه فلا يتغير شيء بدونه.
              paddingBottom: hasActiveAudio
                ? 'calc(var(--sadiq-player-height, 136px) + 54px)'
                : 120,
            }}
          >
            {/* Surah header */}
            <div className="surah-banner mb-6 px-10 py-3 text-center">
              <div className="font-quran text-2xl font-bold">{surahName}</div>
              <div className="mt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                {revelationLabel ? `${revelationLabel} · ` : ''}
                {ayahsLabel(surahData.numberOfAyahs)}
              </div>
            </div>

            {/* Basmala as its own centred line (surahs 2..114 except 9) */}
            {showBasmalaLine && (
              <p
                className="font-quran mb-6 text-center"
                style={{ fontSize: Math.round(fontSizePx * 1.15) }}
              >
                {BASMALA_UTHMANI}
              </p>
            )}

            {/* أسطر كشيدة مضبوطة على العرض (DigitalKhatt) و/أو
                صفحات ١٥ سطراً، وإلا فقرة متدفقة طبيعية المحاذاة
                — بلا تمديد محاذاة CSS أبداً (أمر علي): الكشيدة تطيل
                وصلات الحروف لا تباعد الكلمات. */}
            {lineLayout ? (
              renderLineLayout(lineLayout)
            ) : (
            <p
              className="font-quran"
              style={{ fontSize: fontSizePx, lineHeight: quranFont.lineHeight }}
            >
              {surahData.ayahs.map((ayah: Ayah) => {
                const displayText = getDisplayText(ayah);
                const isAudio = audioGlobalAyah === ayah.number;
                const isSelected = selectedGlobal === ayah.number;
                const highlightClass =
                  isSelected && isAudio
                    ? 'bg-yellow-400/45 shadow-[0_0_0_2px_rgba(217,119,6,0.65)]'
                    : isSelected
                      ? 'bg-amber-500/25 shadow-[0_0_0_2px_rgba(217,119,6,0.65)]'
                      : isAudio
                        ? 'bg-yellow-400/45'
                        : '';
                return (
                  <Fragment key={ayah.number}>
                    <span
                      ref={(el) => {
                        if (el) ayahElsRef.current.set(ayah.number, el);
                        else ayahElsRef.current.delete(ayah.number);
                      }}
                      data-ayah={ayah.number}
                      data-page={ayah.page}
                      data-hizb-quarter={ayah.hizbQuarter ?? ''}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`الآية ${toArabicDigits(ayah.numberInSurah)} من سورة ${cleanSurahName(surahName)}: ${displayText}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedGlobal((prev) =>
                          prev === ayah.number ? null : ayah.number
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedGlobal((prev) =>
                          prev === ayah.number ? null : ayah.number
                        );
                      }}
                      className={`cursor-pointer rounded-md px-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:focus-visible:ring-amber-400 ${highlightClass}`}
                      style={{
                        boxDecorationBreak: 'clone',
                        WebkitBoxDecorationBreak: 'clone',
                      }}
                    >
                      {displayText}
                      {'\u00A0'}
                      <span aria-hidden="true" className={AYAH_MARKER_CLASS}>
                        {toArabicDigits(ayah.numberInSurah)}
                      </span>
                    </span>{' '}
                  </Fragment>
                );
              })}
            </p>
            )}

            {/* Surah navigation footer */}
            <div className="mt-10 flex items-center justify-between gap-3 pb-2">
              {prevSurah ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpToSurahStartPage(prevSurah.number);
                  }}
                  className="min-h-[44px] rounded-xl border border-neutral-300 bg-white/70 px-4 py-2 text-xs font-bold text-black dark:border-neutral-700 dark:bg-black/60 dark:text-white"
                >
                  السورة السابقة: {cleanSurahName(prevSurah.name)}
                </button>
              ) : (
                <span />
              )}
              {nextSurah ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpToSurahStartPage(nextSurah.number);
                  }}
                  className="min-h-[44px] rounded-xl border border-neutral-300 bg-white/70 px-4 py-2 text-xs font-bold text-black dark:border-neutral-700 dark:bg-black/60 dark:text-white"
                >
                  السورة التالية: {cleanSurahName(nextSurah.name)}
                </button>
              ) : (
                <span />
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Tafsir bottom sheet: tapping an ayah shows its text + the
          tafsir book chosen in Settings. It sits above the scroll
          area (a sibling, not a child), so taps inside it never
          reach the container's empty-space handler. */}
      {selectedAyah && (
        <div
          ref={tafsirSheetRef}
          tabIndex={-1}
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label={`تفسير الآية ${toArabicDigits(selectedAyah.numberInSurah)}`}
          style={{
            bottom: hasActiveAudio
              ? 'var(--sadiq-player-height, 136px)'
              : 0,
            height: sheetSnap === 'full' ? '92%' : undefined,
            maxHeight: sheetSnap === 'full' ? '92%' : '62%',
          }}
          className="ayah-sheet absolute inset-x-0 z-30 flex flex-col overflow-hidden rounded-t-3xl border-t border-neutral-300/70 bg-[#FAF6EC] shadow-2xl transition-[height,max-height] duration-300 dark:border-neutral-700 dark:bg-[#16130e]"
        >
          {/* مقبض السحب: نقاط توقف نصف/كاملة — سحب أو نقر،
              والسحب لأسفل من النصف يغلق. زر حقيقي بلوحة
              المفاتيح وقارئ الشاشة أيضاً. */}
          <button
            type="button"
            aria-label={
              sheetSnap === 'full'
                ? 'تصغير ورقة التفسير إلى نصف الشاشة'
                : 'توسيع ورقة التفسير إلى الشاشة كاملة'
            }
            aria-expanded={sheetSnap === 'full'}
            className="flex min-h-[44px] shrink-0 touch-none items-center justify-center"
            onPointerDown={(e) => {
              sheetDragRef.current = { startY: e.clientY, moved: false };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const drag = sheetDragRef.current;
              if (drag && Math.abs(e.clientY - drag.startY) > 8) {
                drag.moved = true;
              }
            }}
            onPointerUp={(e) => {
              const drag = sheetDragRef.current;
              sheetDragRef.current = null;
              if (!drag) return;
              if (drag.moved) suppressSheetClickRef.current = true;
              const dy = e.clientY - drag.startY;
              if (dy < -60) setSheetSnap('full');
              else if (dy > 60) {
                if (sheetSnap === 'full') setSheetSnap('half');
                else setSelectedGlobal(null);
              }
            }}
            onClick={() => {
              // نقر بلا سحب يبدّل نقطة التوقف؛ نقر ما بعد السحب
              // عولج في onPointerUp فلا يُبدَّل مرتين.
              if (suppressSheetClickRef.current) {
                suppressSheetClickRef.current = false;
                return;
              }
              setSheetSnap((prev) => (prev === 'full' ? 'half' : 'full'));
            }}
          >
            <span className="h-1.5 w-12 rounded-full bg-neutral-300 dark:bg-neutral-700" />
          </button>
          {/* رأس ثابت: اسم الكتاب والآية لا يختفيان مع التمرير،
              وشريط أدوات تحته لحجم الخط والنسخ والمشاركة. */}
          <div className="shrink-0 border-b border-neutral-300/50 px-4 pb-2 dark:border-neutral-700/60">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                {tafsirBook.name} · الآية{' '}
                {toArabicDigits(selectedAyah.numberInSurah)}
                <span className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  كتاب التفسير المختار من الإعدادات — بدّله من
                  الإعدادات أو من تبويب التفسير.
                </span>
              </div>
              <button
                type="button"
                aria-label="إغلاق التفسير"
                onClick={() => setSelectedGlobal(null)}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <TafsirFontSizeControls
                value={tafsirFontPx}
                onChange={setTafsirFontPx}
              />
              <div className="flex items-center gap-1.5">
                <TafsirCopyButton
                  getText={() =>
                    tafsirHtml
                      ? `${tafsirBook.name} — ${cleanSurahName(surahName)}، الآية ${toArabicDigits(selectedAyah.numberInSurah)}\n\n${tafsirPlainText(tafsirHtml)}`
                      : ''
                  }
                  onFeedback={(msg) => showShareFeedback(msg)}
                />
                <button
                  type="button"
                  disabled={sharingAyah}
                  onClick={() => void handleShareSelectedAyah()}
                  aria-label="مشاركة الآية كصورة"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-200/70 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 disabled:opacity-50"
                >
                  {sharingAyah ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImageIcon className="h-4 w-4" />
                  )}
                  <span>مشاركة كصورة</span>
                </button>
              </div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-6">
            <p
              className="font-quran mb-4 text-neutral-900 dark:text-neutral-100"
              style={{
                fontSize: Math.round(24 * quranFont.sizeScale),
                lineHeight: quranFont.lineHeight,
              }}
            >
              {getDisplayText(selectedAyah)}
              {'\u00A0'}
              <span aria-hidden="true" className={AYAH_MARKER_CLASS}>
                {toArabicDigits(selectedAyah.numberInSurah)}
              </span>
            </p>
            {shareFeedback && (
              <p
                role="status"
                className="mb-3 text-xs font-semibold text-black dark:text-white"
              >
                {shareFeedback}
              </p>
            )}
            {tafsirLoading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-neutral-600 dark:text-neutral-300">
                <Loader2 className="h-6 w-6 animate-spin text-black dark:text-white" />
                <span>جارٍ تحميل التفسير...</span>
              </div>
            ) : tafsirError ? (
              <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                <p
                  role="alert"
                  className="text-sm text-neutral-700 dark:text-neutral-300"
                >
                  {tafsirError}
                </p>
                <button
                  type="button"
                  onClick={() => loadTafsirFor(selectedAyah.numberInSurah)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>إعادة تحميل التفسير</span>
                </button>
              </div>
            ) : tafsirHtml ? (
              <TafsirBody
                content={tafsirHtml}
                isHtml
                ayahText={getDisplayText(selectedAyah)}
                fontSizePx={tafsirFontPx}
              />
            ) : (
              <p className="py-4 text-center text-sm text-neutral-500 dark:text-neutral-400">
                لا يتوفر نص تفسير لهذه الآية.
              </p>
            )}
          </div>
        </div>
      )}

      {/* شريط علوي بروح مرجع علي: اسم السورة والجزء ورقم
          الصفحة في حبوب ورقية ذهبية الإطار، يحدّثه موضع
          القراءة الظاهر — بلا لمس حتى لا يعيق القراءة،
          وشريط تحكم المصحف يغطيه عند ظهوره بالنقر. */}
      <div
        dir="rtl"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 px-3 pt-3"
      >
        <span className="rounded-full border border-amber-700/40 bg-[#F7ECD2]/95 px-3 py-1 text-xs font-bold text-amber-900 shadow-sm dark:border-amber-400/40 dark:bg-black/80 dark:text-amber-200">
          {cleanSurahName(surahName)}
        </span>
        {visibleInfo?.hizbQuarter ? (
          <span className="rounded-full border border-amber-700/40 bg-[#F7ECD2]/95 px-3 py-1 text-xs font-bold text-amber-900 shadow-sm dark:border-amber-400/40 dark:bg-black/80 dark:text-amber-200">
            الجزء {toArabicDigits(Math.ceil(visibleInfo.hizbQuarter / 8))}
          </span>
        ) : (
          <span />
        )}
        {visibleInfo ? (
          <span className="rounded-full border border-amber-700/40 bg-[#F7ECD2]/95 px-3 py-1 text-xs font-bold tabular-nums text-amber-900 shadow-sm dark:border-amber-400/40 dark:bg-black/80 dark:text-amber-200">
            {toArabicDigits(visibleInfo.page)}
          </span>
        ) : (
          <span />
        )}
      </div>

      {/* وصول سريع للخط والحجم دون مغادرة القراءة (توصية
          المقارنة المرجعية): زر عائم يفتح ورقة صغيرة بالخطوط
          وعيناتها وتحكم الحجم، والتفعيل فوري على النص خلفها. */}
      {onChangeQuranFont && onChangeFontSize && !selectedAyah && (
        <button
          type="button"
          aria-label="الخط والحجم"
          aria-haspopup="dialog"
          aria-expanded={fontSheetOpen}
          onClick={(e) => {
            e.stopPropagation();
            setFontSheetOpen(true);
          }}
          style={{
            bottom: hasActiveAudio
              ? 'calc(var(--sadiq-player-height, 124px) + 64px)'
              : 64,
          }}
          className="absolute left-3 z-20 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-neutral-300/70 bg-white/90 px-4 text-xs font-bold text-neutral-800 shadow-lg backdrop-blur dark:border-neutral-700 dark:bg-black/85 dark:text-neutral-100"
        >
          <Type className="h-4 w-4" />
          <span>الخط والحجم</span>
        </button>
      )}

      {fontSheetOpen && onChangeQuranFont && onChangeFontSize && (
        <div
          className="absolute inset-0 z-40 flex items-end justify-center bg-black/50"
          onClick={() => setFontSheetOpen(false)}
        >
          <div
            ref={fontSheetRef}
            tabIndex={-1}
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label="الخط والحجم"
            onClick={(e) => e.stopPropagation()}
            style={{
              bottom: hasActiveAudio
                ? 'var(--sadiq-player-height, 136px)'
                : 0,
            }}
            className="ayah-sheet absolute inset-x-0 flex max-h-[75%] flex-col overflow-hidden rounded-t-3xl border-t border-neutral-300/70 bg-[#FAF6EC] shadow-2xl dark:border-neutral-700 dark:bg-[#16130e]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-neutral-300/50 px-4 py-2 dark:border-neutral-700/60">
              <div className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                الخط والحجم
              </div>
              <button
                type="button"
                aria-label="إغلاق الخط والحجم"
                onClick={() => setFontSheetOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-3 px-4 py-3">
              <button
                type="button"
                aria-label="تصغير حجم الخط"
                onClick={() =>
                  onChangeFontSize(Math.max(18, baseFontSizePx - 2))
                }
                className="flex h-10 min-w-12 items-center justify-center rounded-xl border border-neutral-300 px-2 text-xs font-bold dark:border-neutral-700"
              >
                تصغير
              </button>
              <input
                type="range"
                aria-label="حجم خط المصحف"
                aria-valuetext={`${toArabicDigits(baseFontSizePx)} بكسل`}
                min={18}
                max={38}
                step={1}
                value={baseFontSizePx}
                onChange={(e) => onChangeFontSize(Number(e.target.value))}
                className="flex-1 accent-black dark:accent-white"
              />
              <span className="text-xs font-bold tabular-nums text-neutral-500 dark:text-neutral-400">
                {toArabicDigits(baseFontSizePx)} بكسل
              </span>
              <button
                type="button"
                aria-label="تكبير حجم الخط"
                onClick={() =>
                  onChangeFontSize(Math.min(38, baseFontSizePx + 2))
                }
                className="flex h-10 min-w-12 items-center justify-center rounded-xl border border-neutral-300 px-2 text-xs font-bold dark:border-neutral-700"
              >
                تكبير
              </button>
            </div>

            {onChangeTextPageMode && (
              <div className="shrink-0 px-4 pb-3">
                <button
                  type="button"
                  aria-pressed={textPageMode}
                  onClick={() => onChangeTextPageMode(!textPageMode)}
                  className="flex w-full min-h-[48px] items-center justify-between rounded-xl border border-neutral-300/70 px-4 py-3 text-sm font-semibold dark:border-neutral-700"
                >
                  <span>وضع الصفحة النصية (١٥ سطراً في الصفحة)</span>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      textPageMode
                        ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-neutral-300 dark:border-neutral-700'
                    }`}
                  >
                    {textPageMode && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              </div>
            )}

            <div
              className="space-y-2 overflow-y-auto px-4 pb-6"
              role="group"
              aria-label="اختيار خط المصحف"
            >
              {QURAN_FONTS.map((font) => {
                const selected = quranFont.id === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeQuranFont(font.id)}
                    className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl border border-neutral-300/70 px-4 py-3 text-start dark:border-neutral-700"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        {font.name}
                      </span>
                      <span
                        aria-hidden="true"
                        className="mt-1 block text-neutral-900 dark:text-neutral-100"
                        style={{
                          fontFamily: font.family,
                          fontSize: Math.round(24 * font.sizeScale),
                          lineHeight: font.lineHeight,
                        }}
                      >
                        ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًۭى
                        لِّلْمُتَّقِينَ
                      </span>
                    </span>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                          : 'border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom indicator: Mushaf page + hizb of the visible text */}
      {visibleInfo && !selectedAyah && (
        <div
          dir="rtl"
          style={{
            bottom: hasActiveAudio
              ? 'calc(var(--sadiq-player-height, 124px) + 12px)'
              : 12,
          }}
          className="absolute left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-neutral-300/70 bg-white/90 px-4 py-2 text-xs font-bold text-neutral-800 shadow-lg backdrop-blur dark:border-neutral-700 dark:bg-black/85 dark:text-neutral-100"
        >
          <span>
            صفحة {toArabicDigits(visibleInfo.page)} / {toArabicDigits(604)}
          </span>
          {hizbLabel(visibleInfo.hizbQuarter) && (
            <>
              <span className="text-neutral-400 dark:text-neutral-500">·</span>
              <span>{hizbLabel(visibleInfo.hizbQuarter)}</span>
            </>
          )}
        </div>
      )}

      {/* TalkBack (186): إعلان الآية المُرتَّلة لقارئ الشاشة. */}
      <div aria-live="polite" className="sr-only">
        {isAudioPlaying && audioGlobalAyah != null && surahData
          ? `الآية ${toArabicDigits(
              surahData.ayahs.find((a) => a.number === audioGlobalAyah)
                ?.numberInSurah ?? 1
            )} من سورة ${cleanSurahName(surahName)} تُرتَّل الآن`
          : ''}
      </div>

      {/* التمرير التلقائي (177): شريحة استئناف بعد إيقافه بلمس المستخدم. */}
      {autoScrollEnabled && autoScrollPaused && !selectedAyah && (
        <div
          className="absolute left-1/2 z-20 -translate-x-1/2"
          style={{
            bottom: hasActiveAudio
              ? 'calc(var(--sadiq-player-height, 136px) + 16px)'
              : 64,
          }}
        >
          <button
            type="button"
            onClick={() => setAutoScrollPaused(false)}
            className="min-h-[44px] rounded-full border border-neutral-300/70 bg-white/90 px-4 text-xs font-bold text-neutral-800 shadow-lg backdrop-blur dark:border-neutral-700 dark:bg-black/85 dark:text-neutral-100"
          >
            استئناف التمرير التلقائي
          </button>
        </div>
      )}
    </div>
  );
}
