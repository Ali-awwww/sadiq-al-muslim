import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAudio } from '../context/AudioContext';
import {
  fetchSurahUthmani,
  fetchTafsirByAyah,
  fetchTranslation,
  getAyahSampleAudio,
  resolveTafsirBook,
  TAFSIR_BOOKS,
  TRANSLATION_EDITIONS,
} from '../lib/api';
import {
  stripLeadingBasmala,
  toArabicDigits,
  userErrorMessage,
} from '../lib/arabic';
import { tafsirPlainText } from '../lib/tafsirDisplay';
import {
  TafsirBody,
  TafsirCopyButton,
  TafsirFontSizeControls,
  useTafsirFontSize,
} from './TafsirBody';
import { shareAyahAsImage } from '../lib/shareImage';
import type { QuranMeta, SurahData } from '../types/quran';
import { TajweedLegend, TajweedText } from './TajweedText';

interface UnderstandingViewProps {
  meta: QuranMeta | null;
  initialSurah: number;
  initialAyah: number;
  isDark: boolean;
  /** Settings toggle «تفعيل ألوان التجويد افتراضياً» — initial value
   *  of the in-tab tajweed switch (the user can still flip it in-tab). */
  tajweedEnabled?: boolean;
  /** كتاب التفسير المختار من الإعدادات (معرّف Quran.com) —
   * المعروض ابتداءً، وتبديله من هنا يُحفظ عبر onSelectTafsirBook. */
  tafsirBookId?: number;
  onSelectTafsirBook?: (bookId: number) => void;
  /** حجم خط التفسير من الإعدادات — تحكم +/− يحفظه. */
  tafsirFontSize?: number;
  onChangeTafsirFontSize?: (size: number) => void;
}

type SubMode = 'tafsir' | 'tajweed';
export function UnderstandingView({
  meta,
  initialSurah,
  initialAyah,
  isDark,
  tajweedEnabled,
  tafsirBookId,
  onSelectTafsirBook,
  tafsirFontSize,
  onChangeTafsirFontSize,
}: UnderstandingViewProps) {
  const [tafsirFontPx, setTafsirFontPx] = useTafsirFontSize(
    tafsirFontSize,
    onChangeTafsirFontSize
  );
  const { playAyahSample } = useAudio();

  const [subMode, setSubMode] = useState<SubMode>('tafsir');
  const [selectedSurah, setSelectedSurah] = useState<number>(initialSurah || 1);
  const [selectedAyahNum, setSelectedAyahNum] = useState<number>(initialAyah || 1);

  const [uthmaniData, setUthmaniData] = useState<SurahData | null>(null);
  const [uthmaniLoading, setUthmaniLoading] = useState(true);
  const [uthmaniError, setUthmaniError] = useState<string | null>(null);

  // المعروض: كتاب التفسير المختار من الإعدادات (معرّفه نصاً)
  // أو الترجمة الإنجليزية — الترجمة عرض مؤقت لا يُحفظ كتاباً.
  const [tafsirEdition, setTafsirEdition] = useState<string>(() =>
    String(resolveTafsirBook(tafsirBookId).id)
  );

  // تبديل الكتاب من الإعدادات والتبويب مفتوح يتبعه المعروض،
  // إلا إن كان المستخدم يعرض الترجمة فلا تُنتزع منه.
  useEffect(() => {
    const bookId = String(resolveTafsirBook(tafsirBookId).id);
    setTafsirEdition((prev) =>
      prev === 'en.sahih' || prev === bookId ? prev : bookId
    );
  }, [tafsirBookId]);
  // المحتوى موسوم بسورة/آية/طبعة جلبه (3-3) حتى لا يُعرض تفسير
  // آية سابقة تحت عنوان الآية المختارة الآن.
  const [tafsirContent, setTafsirContent] = useState<{
    text: string;
    isHtml: boolean;
    editionName: string;
    surah: number;
    ayah: number;
    edition: string;
  } | null>(null);
  const [tafsirLoading, setTafsirLoading] = useState(true);
  const [tafsirError, setTafsirError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  // Tajweed state — initialised from the Settings toggle; the in-tab
  // switch still lets the user flip it for this visit.
  const [tajweedActive, setTajweedActive] = useState(tajweedEnabled ?? true);
  // مشاركة آية كصورة من شاشة التفسير (182).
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

  useEffect(() => {
    if (initialSurah) {
      setSelectedSurah(initialSurah);
      setSelectedAyahNum(initialAyah || 1);
    }
  }, [initialSurah, initialAyah]);

  // لا احتياطي بعدد آيات سورة أخرى: قبل وصول بيانات السورة المختارة
  // يبقى العدد مجهولاً (null) ويُعطَّل منسدل الآية بدل عرض خيارات خاطئة.
  const uthmaniForSelected =
    uthmaniData?.number === selectedSurah ? uthmaniData : null;
  const totalAyahsInSurah = uthmaniForSelected?.numberOfAyahs ?? null;
  const safeAyahNum = totalAyahsInSurah
    ? Math.max(1, Math.min(totalAyahsInSurah, selectedAyahNum))
    : Math.max(1, selectedAyahNum);

  // حرّاس تسلسل (3-3): كل جلب يأخذ رقماً، والنتيجة القديمة لا
  // تُكتب ولا تُطفئ مؤشر تحميل الأحدث عند تبديل سريع.
  const uthmaniSeqRef = useRef(0);
  const tafsirSeqRef = useRef(0);

  const loadSurah = useCallback(async (surahNum: number) => {
    const seq = ++uthmaniSeqRef.current;
    setUthmaniLoading(true);
    setUthmaniError(null);
    try {
      const uRes = await fetchSurahUthmani(surahNum);
      if (seq !== uthmaniSeqRef.current) return;
      // بيانات لسورة غير المطلوبة (كاش تالف مثلاً) لا تُعرض.
      if (uRes.data.number !== surahNum) {
        setUthmaniError('تعذر تحميل النص القرآني للسورة.');
        return;
      }
      setUthmaniData(uRes.data);
    } catch (err) {
      if (seq !== uthmaniSeqRef.current) return;
      setUthmaniError(
        userErrorMessage(err, 'تعذر تحميل النص القرآني للسورة.')
      );
    } finally {
      if (seq === uthmaniSeqRef.current) setUthmaniLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSurah(selectedSurah);
  }, [selectedSurah, loadSurah]);

  const loadCurrentTafsir = useCallback(
    async (surahNum: number, ayahNum: number, editionId: string) => {
      const seq = ++tafsirSeqRef.current;
      const isCurrent = () => seq === tafsirSeqRef.current;
      setTafsirLoading(true);
      setTafsirError(null);
      try {
        if (editionId === 'en.sahih') {
          // 143 (1.4.18): ترجمة إنجليزية — نص عادي فقط، موسومة
          // «ترجمة» لا «تفسير»، بلا أي ميزة من ميزات التفسير،
          // ولا تختلط بكتب التفسير العربية المختارة.
          const res = await fetchTranslation(surahNum, editionId);
          if (!isCurrent()) return;
          const found =
            res.data.number === surahNum
              ? res.data.ayahs.find((a) => a.numberInSurah === ayahNum)
              : undefined;
          setTafsirContent({
            text: found?.text || '',
            isHtml: false,
            editionName: 'ترجمة صحيح الدولية',
            surah: surahNum,
            ayah: ayahNum,
            edition: editionId,
          });
        } else {
          // كتاب من مكتبة التفسير: جلب آية من الكتاب المختار
          // حصراً — الفشل خطأ يسمّي الكتاب، بلا تبديل صامت.
          const book = resolveTafsirBook(Number(editionId));
          const res = await fetchTafsirByAyah(book.id, surahNum, ayahNum);
          if (!isCurrent()) return;
          // تحقق هوية (الجولة ٤، 2-8): نص لآية أخرى أو كتاب
          // آخر لا يُوسم باسم المطلوب.
          if (
            res.data.surah !== surahNum ||
            res.data.ayah !== ayahNum ||
            res.data.bookId !== book.id
          ) {
            setTafsirContent(null);
            setTafsirError(
              `تعذر تحميل ${book.name}. تحقق من الاتصال بالإنترنت.`
            );
            return;
          }
          setTafsirContent({
            text: res.data.text,
            isHtml: true,
            editionName: book.name,
            surah: surahNum,
            ayah: ayahNum,
            edition: editionId,
          });
        }
      } catch (err) {
        if (!isCurrent()) return;
        setTafsirContent(null);
        setTafsirError(
          userErrorMessage(
            err,
            editionId === 'en.sahih'
              ? 'تعذّر تحميل الترجمة. تحقق من الاتصال بالإنترنت.'
              : `تعذر تحميل ${resolveTafsirBook(Number(editionId)).name}. تحقق من الاتصال بالإنترنت.`
          )
        );
      } finally {
        if (isCurrent()) setTafsirLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    setIsExpanded(false);
    void loadCurrentTafsir(selectedSurah, safeAyahNum, tafsirEdition);
  }, [selectedSurah, safeAyahNum, tafsirEdition, loadCurrentTafsir]);

  const surahRefs = meta?.surahs.references ?? [];

  // النص المعروض/المشارك من بيانات السورة المختارة حصراً (3-3):
  // بيانات سورة سابقة باقية في الحالة لا تُقرأ تحت عنوان الجديدة.
  const currentUthmaniAyah = useMemo(
    () =>
      uthmaniForSelected?.ayahs.find(
        (a) => a.numberInSurah === safeAyahNum
      ) ?? null,
    [uthmaniForSelected, safeAyahNum]
  );

  // تفسير معروض فقط إن كان لسورة/آية/طبعة الاختيار الحالي (3-3).
  const displayedTafsir =
    tafsirContent &&
    tafsirContent.surah === selectedSurah &&
    tafsirContent.ayah === safeAyahNum &&
    tafsirContent.edition === tafsirEdition
      ? tafsirContent
      : null;

  const handleShareCurrentAyah = useCallback(async () => {
    // مشاركة فقط إن كانت الآية للسورة/الرقم المختارين فعلاً (3-3).
    if (
      !currentUthmaniAyah ||
      !uthmaniForSelected ||
      currentUthmaniAyah.numberInSurah !== safeAyahNum
    )
      return;
    setSharingAyah(true);
    setShareFeedback(null);
    try {
      const shareResult = await shareAyahAsImage({
        ayahText: stripLeadingBasmala(
          currentUthmaniAyah.text,
          selectedSurah,
          currentUthmaniAyah.numberInSurah
        ),
        surahName: uthmaniForSelected.name,
        ayahNumber: safeAyahNum,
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
  }, [currentUthmaniAyah, selectedSurah, uthmaniForSelected, safeAyahNum, isDark]);

  const isLongText = (displayedTafsir?.text?.length ?? 0) > 1000;
  const isTranslationEdition = tafsirEdition === 'en.sahih';
  // اسم الكتاب المختار ظاهر دائماً في رأس البطاقة حتى يعرف
  // المستخدم ما يقرأ — من تعريف الكتاب لا من اسم المصدر.
  const currentBook = isTranslationEdition
    ? null
    : resolveTafsirBook(Number(tafsirEdition));
  const currentEditionLabel = isTranslationEdition
    ? (TRANSLATION_EDITIONS[0]?.label ?? 'ترجمة صحيح الدولية (إنجليزية)')
    : (currentBook?.name ?? 'التفسير');
  // اسم صوت عينة الآية كما يختاره playAyahSample (القارئ الافتراضي
  // من الإعدادات، أو الصوت الاحتياطي إن لم تتوفر عينات له).
  const sampleReciterName = useMemo(() => {
    let reciterId = 112;
    try {
      const stored = JSON.parse(
        localStorage.getItem('sadiq_settings_v1') || 'null'
      ) as { defaultReciterId?: number } | null;
      if (stored && typeof stored.defaultReciterId === 'number') {
        reciterId = stored.defaultReciterId;
      }
    } catch {
      reciterId = 112;
    }
    return getAyahSampleAudio(reciterId, 1).reciterName;
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-5 pb-8">
      <header className="mb-5 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold text-black dark:text-white">
          التفسير
        </h1>
        {/* Sub-mode Segmented Control */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900">
          {(
            [
              { id: 'tafsir', label: 'التفسير' },
              { id: 'tajweed', label: 'تلوين أحكام التجويد' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={subMode === tab.id}
              onClick={() => setSubMode(tab.id)}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subMode === tab.id
                  ? 'bg-white text-black shadow-xs dark:bg-black dark:text-white'
                  : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Surah Selector shared across both sub-modes */}
      <div className="mb-5 flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <label
            htmlFor="understanding-surah"
            className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-400"
          >
            السورة
          </label>
          <select
            id="understanding-surah"
            value={selectedSurah}
            disabled={surahRefs.length === 0}
            onChange={(e) => {
              setSelectedSurah(Number(e.target.value));
              setSelectedAyahNum(1);
            }}
            className="w-full min-h-[44px] rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:focus:border-white disabled:opacity-50"
          >
            {surahRefs.length > 0 ? (
              surahRefs.map((s) => (
                <option key={s.number} value={s.number}>
                  {toArabicDigits(s.number)}. {s.name}
                </option>
              ))
            ) : (
              <option value={selectedSurah}>جارٍ تحميل قائمة السور...</option>
            )}
          </select>
        </div>

        {subMode === 'tafsir' && (
          <div className="w-full sm:w-44">
            <label
              htmlFor="understanding-ayah"
              className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-400"
            >
              رقم الآية
            </label>
            <select
              id="understanding-ayah"
              value={safeAyahNum}
              disabled={totalAyahsInSurah === null}
              onChange={(e) => setSelectedAyahNum(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold tabular-nums text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:focus:border-white disabled:opacity-50"
            >
              {totalAyahsInSurah === null ? (
                <option value={safeAyahNum}>جارٍ التحميل...</option>
              ) : (
                Array.from({ length: totalAyahsInSurah }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    الآية {toArabicDigits(n)}
                  </option>
                ))
              )}
            </select>
          </div>
        )}
      </div>

      {uthmaniLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-sm text-neutral-500">
          <Loader2 className="h-7 w-7 animate-spin text-black dark:text-white" />
          <span>جارٍ تحميل السورة...</span>
        </div>
      ) : uthmaniError ? (
        <div className="flex flex-col items-center justify-center py-16 gap-4 text-center">
          <p className="text-sm text-neutral-700 dark:text-neutral-300">{uthmaniError}</p>
          <button
            type="button"
            onClick={() => void loadSurah(selectedSurah)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
          >
            <RotateCcw className="h-4 w-4" />
            <span>إعادة تحميل السورة</span>
          </button>
        </div>
      ) : subMode === 'tafsir' ? (
        /* TAFSIR VIEW */
        <div className="space-y-4">
          {currentUthmaniAyah && (
            <div className="mushaf-page-surface rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <span>
                  {uthmaniForSelected?.name ? `${uthmaniForSelected.name} · ` : ''}الآية{' '}
                  {toArabicDigits(safeAyahNum)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void playAyahSample(currentUthmaniAyah, uthmaniForSelected?.name ?? '')
                    }
                    aria-label={`استمع إلى هذه الآية فقط بصوت ${sampleReciterName}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1 text-xs font-semibold text-black hover:bg-neutral-100 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-900"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>استمع إلى الآية · بصوت {sampleReciterName}</span>
                  </button>
                  <button
                    type="button"
                    disabled={sharingAyah}
                    onClick={() => void handleShareCurrentAyah()}
                    aria-label="مشاركة الآية كصورة"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1 text-xs font-semibold text-black hover:bg-neutral-100 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-900 disabled:opacity-50"
                  >
                    {sharingAyah ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5" />
                    )}
                    <span>مشاركة كصورة</span>
                  </button>
                </div>
              </div>
              <p className="font-quran text-2xl sm:text-[26px] leading-[2.2] text-black dark:text-white">
                {stripLeadingBasmala(
                  currentUthmaniAyah.text,
                  selectedSurah,
                  currentUthmaniAyah.numberInSurah
                )}{' '}
                <span className="text-xl">﴿{toArabicDigits(safeAyahNum)}﴾</span>
              </p>
              {shareFeedback && (
                <p
                  role="status"
                  className="mt-2 text-xs font-semibold text-black dark:text-white"
                >
                  {shareFeedback}
                </p>
              )}
            </div>
          )}

          <article className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black p-5 sm:p-6">
            {/* رأس ثابت أثناء تمرير التفسير الطويل: اسم الكتاب
                والمبدّل وأدوات الخط والنسخ لا تختفي. */}
            <div className="sticky top-0 z-10 -mx-5 mb-4 border-b border-neutral-200 bg-white px-5 pb-3 pt-1 dark:border-neutral-800 dark:bg-black sm:-mx-6 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-black dark:text-white">
                {currentEditionLabel}
              </h2>
              <select
                aria-label="اختيار التفسير أو الترجمة"
                value={tafsirEdition}
                onChange={(e) => {
                  const next = e.target.value;
                  setTafsirEdition(next);
                  // اختيار كتاب يُفعَّل فوراً ويُحفظ في الإعدادات؛
                  // الترجمة عرض مؤقت لا يغيّر الكتاب المختار.
                  if (next !== 'en.sahih') {
                    onSelectTafsirBook?.(resolveTafsirBook(Number(next)).id);
                  }
                }}
                className="min-h-[44px] rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-semibold text-black dark:border-neutral-800 dark:bg-black dark:text-white"
              >
                <optgroup label="كتاب التفسير">
                  {TAFSIR_BOOKS.map((book) => (
                    <option key={book.id} value={String(book.id)}>
                      {book.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="ترجمة">
                  {TRANSLATION_EDITIONS.map((ed) => (
                    <option key={ed.id} value={ed.id}>
                      {ed.label}
                    </option>
                  ))}
                </optgroup>
              </select>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <TafsirFontSizeControls
                value={tafsirFontPx}
                onChange={setTafsirFontPx}
              />
              <TafsirCopyButton
                label={
                  isTranslationEdition ? 'نسخ الترجمة' : 'نسخ التفسير'
                }
                getText={() =>
                  displayedTafsir?.text
                    ? `${currentEditionLabel} — ${uthmaniForSelected?.name ?? ''}، الآية ${toArabicDigits(safeAyahNum)}\n\n${
                        displayedTafsir.isHtml
                          ? tafsirPlainText(displayedTafsir.text)
                          : displayedTafsir.text
                      }`
                    : ''
                }
                onFeedback={(msg) => showShareFeedback(msg)}
              />
              </div>
            </div>
            {/* رسالة النسخ/المشاركة تظهر في بطاقة الآية أعلاه؛
                هنا فقط إن غابت البطاقة حتى لا تتكرر الرسالة. */}
            {shareFeedback && !currentUthmaniAyah && (
              <p
                role="status"
                className="mb-3 text-xs font-semibold text-black dark:text-white"
              >
                {shareFeedback}
              </p>
            )}

            {tafsirLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-xs text-neutral-500">
                <Loader2 className="h-5 w-5 animate-spin text-black dark:text-white" />
                <span>{isTranslationEdition ? 'جارٍ تحميل الترجمة...' : 'جارٍ تحميل التفسير...'}</span>
              </div>
            ) : tafsirError ? (
              <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
                <p className="text-xs text-neutral-700 dark:text-neutral-300">{tafsirError}</p>
                <button
                  type="button"
                  onClick={() => void loadCurrentTafsir(selectedSurah, safeAyahNum, tafsirEdition)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-black px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-black"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>
                    {isTranslationEdition
                      ? 'إعادة تحميل الترجمة'
                      : 'إعادة تحميل التفسير'}
                  </span>
                </button>
              </div>
            ) : !displayedTafsir?.text ? (
              <p className="text-sm text-neutral-500 dark:text-neutral-400 py-4 text-center">
                {isTranslationEdition
                  ? 'لا يتوفر نص ترجمة لهذه الآية.'
                  : `لا يتوفر نص تفسير لهذه الآية في ${currentBook?.name ?? 'الكتاب المختار'}.`}
              </p>
            ) : (
              <div>
                <div className={`relative ${!isExpanded && isLongText ? 'max-h-96 overflow-hidden' : ''}`}>
                  <TafsirBody
                    content={displayedTafsir.text}
                    isHtml={displayedTafsir.isHtml}
                    ayahText={
                      currentUthmaniAyah
                        ? stripLeadingBasmala(
                            currentUthmaniAyah.text,
                            selectedSurah,
                            currentUthmaniAyah.numberInSurah
                          )
                        : undefined
                    }
                    fontSizePx={tafsirFontPx}
                  />
                  {!isExpanded && isLongText && (
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white dark:from-black to-transparent pointer-events-none" />
                  )}
                </div>

                {isLongText && (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setIsExpanded((prev) => !prev)}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-5 py-2 text-xs font-bold text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                    >
                      <span>
                        {isExpanded
                          ? isTranslationEdition
                            ? 'عرض أقل من الترجمة'
                            : 'عرض أقل من التفسير'
                          : isTranslationEdition
                            ? 'عرض المزيد من الترجمة'
                            : 'عرض المزيد من التفسير'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </article>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={safeAyahNum <= 1}
              onClick={() => setSelectedAyahNum((a) => Math.max(1, a - 1))}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-200 px-4 text-xs font-semibold text-black disabled:opacity-35 dark:border-neutral-800 dark:text-white"
            >
              <ChevronRight className="h-4 w-4" />
              <span>الآية السابقة</span>
            </button>

            <span className="text-xs font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
              {toArabicDigits(safeAyahNum)} /{' '}
              {totalAyahsInSurah === null ? '…' : toArabicDigits(totalAyahsInSurah)}
            </span>

            <button
              type="button"
              disabled={totalAyahsInSurah === null || safeAyahNum >= totalAyahsInSurah}
              onClick={() =>
                setSelectedAyahNum((a) =>
                  totalAyahsInSurah === null ? a : Math.min(totalAyahsInSurah, a + 1)
                )
              }
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-200 px-4 text-xs font-semibold text-black disabled:opacity-35 dark:border-neutral-800 dark:text-white"
            >
              <span>الآية التالية</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* TAJWEED VIEW */
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4">
            <div>
              <div className="text-sm font-bold text-black dark:text-white">
                تلوين أحكام التجويد (إرشادي)
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                هذا المبدّل لهذه الزيارة فقط، ولا يغيّر إعداد ألوان التجويد
                الدائم في الإعدادات.
              </div>
            </div>
            <button
              type="button"
              aria-pressed={tajweedActive}
              onClick={() => setTajweedActive((v) => !v)}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors ${
                tajweedActive
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'border border-neutral-300 text-black dark:border-neutral-700 dark:text-white'
              }`}
            >
              {tajweedActive ? 'مُفعّل' : 'مُعطّل'}
            </button>
          </div>

          <TajweedLegend isDark={isDark} />

          <div className="mushaf-page-surface rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-7 space-y-4">
            <h2 className="font-quran text-xl font-bold text-center text-black dark:text-white">
              {uthmaniForSelected?.name ?? 'جارٍ تحميل اسم السورة...'}
            </h2>
            <div className="font-quran text-2xl leading-[2.3] text-justify text-black dark:text-white">
              {uthmaniForSelected?.ayahs.map((ayah) => (
                <span key={ayah.number}>
                  <TajweedText
                    text={stripLeadingBasmala(
                      ayah.text,
                      selectedSurah,
                      ayah.numberInSurah
                    )}
                    enabled={tajweedActive}
                    isDark={isDark}
                  />{' '}
                  <span className="text-[0.8em] select-none">
                    ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                  </span>{' '}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
