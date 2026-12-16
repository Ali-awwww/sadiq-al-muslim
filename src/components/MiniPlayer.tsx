import { Gauge, ListMusic, Loader2, Pause, Play, Repeat, RotateCcw, SkipBack, SkipForward, Timer, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useAudio, useAudioTime } from '../context/AudioContext';
import {
  PLAYBACK_SPEEDS,
  REPEAT_COUNT_OPTIONS,
  REPEAT_GAP_OPTIONS_SECONDS,
  REPEAT_INFINITE_COUNT,
  SLEEP_TIMER_OPTIONS_MINUTES,
  formatSleepRemaining,
  isInfiniteRepeat,
  isRepeatDataReady,
} from '../lib/audioPlayback';
import { ayahsLabel, countLabel, formatAudioTime, minutesLabel, secondsLabel, timesLabel, toArabicDigits } from '../lib/arabic';

type PanelKind = 'speed' | 'sleep' | 'repeat' | null;

/** سرعة بأرقام عربية وفاصلة عشرية عربية: «٠٫٥×». */
const formatSpeed = (speed: number): string =>
  `${toArabicDigits(String(speed).replace('.', '٫'))}×`;


/** زمن مقروء بالكلمات لقارئ الشاشة (الجولة ٤، 4-4). */
const spokenAudioTime = (seconds: number): string => {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(countLabel(h, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة'));
  if (m > 0) parts.push(minutesLabel(m));
  if (sec > 0 || parts.length === 0) parts.push(secondsLabel(sec));
  return parts.join(' و');
};

/**
 * شريط التقدم وحده يستهلك سياق الزمن (3-1): يتحدث عدة مرات في
 * الثانية دون إعادة رندر بقية المشغّل أو أي تبويب.
 */
function PlayerProgress({
  duration,
  seek,
}: {
  duration: number;
  seek: (time: number) => void;
}) {
  const { currentTime } = useAudioTime();
  const progressPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  return (
    <div className="mb-1.5 flex items-center gap-2">
      <span className="w-10 shrink-0 text-left text-[0.625rem] tabular-nums text-neutral-500 dark:text-neutral-400">
        {formatAudioTime(currentTime)}
      </span>
      <input
        type="range"
        aria-label="شريط تقدم التلاوة"
        aria-valuetext={
          duration > 0
            ? `الموضع ${spokenAudioTime(currentTime)} من ${spokenAudioTime(duration)}`
            : `الموضع ${spokenAudioTime(currentTime)}، والمدة غير معروفة بعد`
        }
        min={0}
        max={duration || 100}
        step={1}
        value={duration > 0 ? currentTime : 0}
        onChange={(e) => seek(Number(e.target.value))}
        disabled={!duration}
        className="sadiq-progress h-6 min-h-[24px] min-w-0 flex-1 cursor-pointer"
        style={{ '--sadiq-progress': `${progressPct}%` } as CSSProperties}
      />
      <span className="w-14 shrink-0 text-right text-[0.625rem] tabular-nums text-neutral-500 dark:text-neutral-400">
        {duration > 0 ? formatAudioTime(duration) : 'غير معروف'}
      </span>
    </div>
  );
}

/** المتبقي من مؤقت النوم — مستهلك زمن صغير معزول (3-1). */
function SleepRemainingText() {
  const { sleepTimerRemainingMs } = useAudioTime();
  return <>{formatSleepRemaining(sleepTimerRemainingMs)}</>;
}


/**
 * رقائق مدد مؤقت النوم: المضيئة هي المدة المختارة كما اختيرت
 * (كونان 1.6.2) لا المتبقي — اختيار ٣٠ ثم مرور ١٥ كان يُضيء
 * شريحة ١٥. المتبقي يُعرض في نص الحالة وحده.
 */
function SleepMinuteChips({
  selectedMinutes,
  chip,
  onPick,
}: {
  selectedMinutes: number | null;
  chip: (active: boolean) => string;
  onPick: (minutes: number) => void;
}) {
  return (
    <>
      {SLEEP_TIMER_OPTIONS_MINUTES.map((minutes) => {
        const selected = selectedMinutes === minutes;
        return (
          <button
            key={minutes}
            type="button"
            onClick={() => onPick(minutes)}
            aria-pressed={selected}
            className={chip(selected)}
          >
            {minutesLabel(minutes)}
          </button>
        );
      })}
    </>
  );
}

export function MiniPlayer() {
  const {
    activeTrack,
    queue,
    queueIndex,
    isPlaying,
    isLoading,
    isStalled,
    error,
    playbackHint,
    duration,
    activeSurahNumber,
    activeAyahInSurah,
    togglePlayPause,
    seek,
    playNext,
    playPrev,
    stop,
    retryCurrent,
    playbackSpeed,
    setPlaybackSpeed,
    sleepTimerEndsAt,
    sleepTimerMinutes,
    setSleepTimer,
    sleepEndOfSurah,
    setSleepEndOfSurah,
    repeatQueue,
    setRepeatQueue,
    repeatSettings,
    repeatPlaysDone,
    setRepeat,
    clearRepeat,
    currentSurahAyahCount,
    isSyncLoading,
  } = useAudio();

  const [openPanel, setOpenPanel] = useState<PanelKind>(null);

  // حقول لوحة التكرار: تُهيأ من الآية الحالية عند فتح اللوحة،
  // أو من التكرار النشط إن وُجد.
  const [repeatFrom, setRepeatFrom] = useState(1);
  const [repeatTo, setRepeatTo] = useState(1);
  const [repeatCount, setRepeatCount] = useState(3);
  const [repeatGap, setRepeatGap] = useState(0);

  // 3-18: التهيئة عند فتح اللوحة فقط — لا إعادة تهيئة أثناء
  // بقائها مفتوحة، فانتقال الآية النشطة أثناء التلاوة لا يمحو
  // تعديل المستخدم قبل بدء التكرار.
  const prevOpenPanelRef = useRef<PanelKind>(null);
  useEffect(() => {
    const wasOpen = prevOpenPanelRef.current === 'repeat';
    prevOpenPanelRef.current = openPanel;
    if (openPanel !== 'repeat' || wasOpen) return;
    if (repeatSettings) {
      setRepeatFrom(repeatSettings.fromAyah);
      setRepeatTo(repeatSettings.toAyah);
      setRepeatCount(repeatSettings.count);
      setRepeatGap(repeatSettings.gapSeconds);
    } else {
      const current = activeAyahInSurah ?? 1;
      setRepeatFrom(current);
      setRepeatTo(current);
      setRepeatCount(3);
      setRepeatGap(0);
    }
    // القيم تُقرأ لحظة الفتح فقط عمداً (3-18).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openPanel]);

  // ارتفاع المشغّل الفعلي (الجولة ٤، 3-7): يُنشر في متغير CSS
  // مشترك --sadiq-player-height فترتبط به حشوة المحتوى وبطاقة
  // التحديث وورقة التفسير بدل إزاحات ثابتة لارتفاع متغير
  // (سطور حالة ملتفة، لوحات مفتوحة، خط كبير). صفر عند غياب مسار.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hasTrack = activeTrack !== null;
  useEffect(() => {
    const root = document.documentElement;
    if (!hasTrack || !rootRef.current) {
      root.style.setProperty('--sadiq-player-height', '0px');
      return;
    }
    const el = rootRef.current;
    const publish = () =>
      root.style.setProperty('--sadiq-player-height', `${el.offsetHeight}px`);
    publish();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasTrack]);
  useEffect(
    () => () => {
      document.documentElement.style.setProperty(
        '--sadiq-player-height',
        '0px'
      );
    },
    []
  );

  if (!activeTrack) return null;

  const hasQueue = queue.length > 1;
  const isSurahTrack = activeTrack.kind === 'surah';
  const displayedAyahNumber =
    activeTrack.ayahNumberInSurah ??
    (activeTrack.surahNumber === activeSurahNumber ? activeAyahInSurah : null);
  const sleepActive = sleepTimerEndsAt !== null;
  // ص-9: النطاق الفعلي كما ستطبّقه طبقة الصوت (تقييد داخل آيات
  // السورة وتبديل الترتيب إن كان «من» أكبر من «إلى») — يُعرض
  // للمستخدم قبل البدء بدل التصحيح الصامت.
  const clampRepeatAyah = (n: number) =>
    Math.max(
      1,
      Math.min(
        currentSurahAyahCount > 0 ? currentSurahAyahCount : Number.MAX_SAFE_INTEGER,
        Math.floor(n) || 1
      )
    );
  const effectiveRepeatFrom = Math.min(
    clampRepeatAyah(repeatFrom),
    clampRepeatAyah(repeatTo)
  );
  const effectiveRepeatTo = Math.max(
    clampRepeatAyah(repeatFrom),
    clampRepeatAyah(repeatTo)
  );
  const repeatRangeAdjusted =
    effectiveRepeatFrom !== repeatFrom || effectiveRepeatTo !== repeatTo;
  const togglePanel = (panel: Exclude<PanelKind, null>) =>
    setOpenPanel((prev) => (prev === panel ? null : panel));

  const chip = (active: boolean) =>
    `min-h-[44px] rounded-full border px-3 text-xs font-bold transition-colors ${
      active
        ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
        : 'border-neutral-200 text-black hover:bg-neutral-50 dark:border-neutral-800 dark:text-white dark:hover:bg-neutral-900'
    }`;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="مشغل التلاوة"
      className="fixed left-0 right-0 z-30 border-t border-neutral-200 bg-white/95 backdrop-blur-md dark:border-neutral-800 dark:bg-black/95 pb-safe"
      style={{ bottom: 'var(--sadiq-tabbar-height)' }}
    >
      <div className="px-safe-inline mx-auto max-w-4xl py-2">
        <PlayerProgress duration={duration} seek={seek} />

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          {/* Track info */}
          <div className="min-w-[7rem] flex-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-black dark:text-white truncate">
              <span className="truncate">
                {activeTrack.surahName}
                {displayedAyahNumber
                  ? ` · الآية ${toArabicDigits(displayedAyahNumber)}`
                  : ''}
              </span>
              {activeTrack.isSample && (
                <span className="shrink-0 text-[0.625rem] font-medium text-neutral-500 dark:text-neutral-400">
                  (صوت الآية)
                </span>
              )}
            </div>
            <p className="truncate text-[0.6875rem] text-neutral-500 dark:text-neutral-400">
              {error ?? playbackHint ?? activeTrack.reciterName}
            </p>
            {/* سطر حالة يلتفّ ولا يُقطع: كل حالة عنصر مستقل،
                والأهم أولاً (التكرار ثم النوم ثم موضع القائمة). */}
            {!error &&
              (repeatSettings ||
                repeatQueue ||
                sleepActive ||
                sleepEndOfSurah ||
                hasQueue ||
                (activeTrack.isSample && activeTrack.sampleFallback)) && (
                <p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[0.6875rem] font-medium text-neutral-500 dark:text-neutral-400">
                  {repeatSettings && (
                    <span>
                      تكرار الآية {toArabicDigits(repeatSettings.fromAyah)}
                      {repeatSettings.toAyah !== repeatSettings.fromAyah
                        ? `–${toArabicDigits(repeatSettings.toAyah)}`
                        : ''}{' '}
                      {isInfiniteRepeat(repeatSettings.count)
                        ? '(مستمر حتى الإيقاف)'
                        : `(${toArabicDigits(repeatPlaysDone + 1)}/${toArabicDigits(repeatSettings.count)})`}
                    </span>
                  )}
                  {repeatQueue && <span>تكرار القائمة مفعّل</span>}
                  {sleepActive && (
                    <span>
                      مؤقت النوم: <SleepRemainingText />
                    </span>
                  )}
                  {sleepEndOfSurah && <span>إيقاف عند نهاية السورة</span>}
                  {hasQueue && (
                    <span>
                      في القائمة: {toArabicDigits(queueIndex + 1)} /{' '}
                      {toArabicDigits(queue.length)}
                    </span>
                  )}
                  {activeTrack.isSample && activeTrack.sampleFallback && (
                    <span>صوت الآية بصوت {activeTrack.reciterName} — لا يتوفر صوت آية لقارئك المختار</span>
                  )}
                </p>
              )}
            {/* توقف البث ظاهر (الجولة ٣، 3-7): انقطاع الشبكة أثناء
                التلاوة يُعلَن بدل صمت بواجهة «يُشغَّل». */}
            {isStalled && !error && (
              <p
                role="status"
                className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] font-medium text-amber-700 dark:text-amber-400"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>توقف البث مؤقتاً — جارٍ التحميل…</span>
              </p>
            )}
            {/* حالة تحميل ظاهرة (1.4.16، 5): أثناء جلب توقيتات الآيات
                يبقى التمييز والقفز على بديل الأوزان — يُرى الانتظار
                بدل صمتٍ يصل 30 ثانية. المهلة نفسها لم تُقصَّر (E/2G). */}
            {isSyncLoading && isSurahTrack && !error && (
              <p
                role="status"
                className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] font-medium text-neutral-500 dark:text-neutral-400"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>جارٍ تحميل توقيتات الآيات…</span>
              </p>
            )}
          </div>

          {/* Controls: تلتف على الشاشات الضيقة/الخط الكبير بدل
              الفيض والقصّ (3-5) — لا زر يختفي ولا ينضغط. */}
          <div className="flex max-w-full flex-wrap items-center justify-end gap-1 [&>button]:shrink-0">
            {hasQueue && (
              <button
                type="button"
                onClick={playPrev}
                disabled={queueIndex <= 0}
                aria-label="السورة السابقة"
                className="flex h-10 w-10 items-center justify-center rounded-full text-black disabled:opacity-30 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            )}

            {error ? (
              <button
                type="button"
                onClick={retryCurrent}
                aria-label="إعادة المحاولة"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black text-white dark:bg-white dark:text-black"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black text-white dark:bg-white dark:text-black transition-transform active:scale-95"
              >
                {isLoading || isStalled ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
            )}

            {hasQueue && (
              <button
                type="button"
                onClick={playNext}
                disabled={queueIndex >= queue.length - 1 && !repeatQueue}
                aria-label="السورة التالية"
                className="flex h-10 w-10 items-center justify-center rounded-full text-black disabled:opacity-30 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                <SkipBack className="h-4 w-4" />
              </button>
            )}

            {hasQueue && (
              <button
                type="button"
                onClick={() => setRepeatQueue(!repeatQueue)}
                aria-label="تكرار القائمة كلها"
                aria-pressed={repeatQueue}
                title="تكرار القائمة كلها"
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  repeatQueue
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-black hover:bg-neutral-100 dark:text-white dark:hover:bg-neutral-900'
                }`}
              >
                <ListMusic className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => togglePanel('speed')}
              aria-label={`سرعة التشغيل: ${formatSpeed(playbackSpeed)}`}
              aria-expanded={openPanel === 'speed'}
              className={`flex h-10 min-w-10 items-center justify-center gap-0.5 rounded-full px-2 text-xs font-bold ${
                openPanel === 'speed' || playbackSpeed !== 1
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-black hover:bg-neutral-100 dark:text-white dark:hover:bg-neutral-900'
              }`}
            >
              <Gauge className="h-4 w-4" />
              <span>سرعة {formatSpeed(playbackSpeed)}</span>
            </button>

            <button
              type="button"
              onClick={() => togglePanel('sleep')}
              aria-label="مؤقت النوم"
              aria-expanded={openPanel === 'sleep'}
              className={`flex h-10 w-10 items-center justify-center rounded-full ${
                openPanel === 'sleep' || sleepActive || sleepEndOfSurah
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-black hover:bg-neutral-100 dark:text-white dark:hover:bg-neutral-900'
              }`}
            >
              <Timer className="h-4 w-4" />
            </button>

            {isSurahTrack && (
              <button
                type="button"
                onClick={() => togglePanel('repeat')}
                aria-label="تكرار الآيات"
                aria-expanded={openPanel === 'repeat'}
                className={`flex h-10 w-10 items-center justify-center rounded-full ${
                  openPanel === 'repeat' || repeatSettings
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-black hover:bg-neutral-100 dark:text-white dark:hover:bg-neutral-900'
                }`}
              >
                <Repeat className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={stop}
              aria-label="إيقاف التلاوة"
              className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Playback settings panel */}
        {openPanel === 'speed' && (
          <div className="mt-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
            <p className="mb-2 text-xs font-bold text-black dark:text-white">سرعة التشغيل</p>
            <div className="flex flex-wrap gap-1.5">
              {PLAYBACK_SPEEDS.map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => setPlaybackSpeed(speed)}
                  aria-pressed={playbackSpeed === speed}
                  aria-label={`سرعة ${formatSpeed(speed)}`}
                  className={chip(playbackSpeed === speed)}
                >
                  {formatSpeed(speed)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[0.6875rem] text-neutral-500 dark:text-neutral-400">
              تُحفظ السرعة وتُطبق على كل تلاوة جديدة.
            </p>
          </div>
        )}

        {openPanel === 'sleep' && (
          <div className="mt-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
            <p className="mb-2 text-xs font-bold text-black dark:text-white">مؤقت النوم — إيقاف التلاوة بعد مدة</p>
            <div className="flex flex-wrap gap-1.5">
              <SleepMinuteChips
                selectedMinutes={sleepActive ? sleepTimerMinutes : null}
                chip={chip}
                onPick={(minutes) => {
                  setSleepTimer(minutes);
                  setOpenPanel(null);
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setSleepEndOfSurah(true);
                  setOpenPanel(null);
                }}
                aria-pressed={sleepEndOfSurah}
                className={chip(sleepEndOfSurah)}
              >
                عند نهاية السورة
              </button>
              {(sleepActive || sleepEndOfSurah) && (
                <button
                  type="button"
                  onClick={() => {
                    setSleepTimer(null);
                    setSleepEndOfSurah(false);
                    setOpenPanel(null);
                  }}
                  className={chip(false)}
                >
                  إلغاء المؤقت
                </button>
              )}
            </div>
            {sleepActive && (
              <p className="mt-2 text-[0.6875rem] font-semibold text-black dark:text-white">
                المؤقت يعمل — <SleepRemainingText />.
              </p>
            )}
          </div>
        )}

        {openPanel === 'repeat' && isSurahTrack && (
          <div className="mt-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
            <p className="mb-2 text-xs font-bold text-black dark:text-white">
              تكرار الاستماع — آية أو نطاق آيات
            </p>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                من الآية
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={currentSurahAyahCount || undefined}
                  value={repeatFrom}
                  onChange={(e) => setRepeatFrom(Number(e.target.value))}
                  aria-label="تكرار من الآية"
                  aria-invalid={repeatRangeAdjusted}
                  className="min-h-[44px] w-16 rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-center text-xs font-bold text-black dark:border-neutral-800 dark:bg-black dark:text-white"
                />
              </label>
              <label className="flex items-center gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                إلى الآية
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={currentSurahAyahCount || undefined}
                  value={repeatTo}
                  onChange={(e) => setRepeatTo(Number(e.target.value))}
                  aria-label="تكرار إلى الآية"
                  aria-invalid={repeatRangeAdjusted}
                  className="min-h-[44px] w-16 rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-center text-xs font-bold text-black dark:border-neutral-800 dark:bg-black dark:text-white"
                />
              </label>
              <span className="text-[0.6875rem] text-neutral-500 dark:text-neutral-400">
                {currentSurahAyahCount > 0
                  ? `عدد آيات السورة: ${ayahsLabel(currentSurahAyahCount)}`
                  : ''}
              </span>
            </div>
            {repeatRangeAdjusted && (
              <p role="status" className="mb-2 text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-400">
                سيُصحَّح النطاق تلقائياً عند البدء: التكرار من الآية{' '}
                {toArabicDigits(effectiveRepeatFrom)} إلى الآية{' '}
                {toArabicDigits(effectiveRepeatTo)}.
              </p>
            )}
            <p className="mb-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-400">عدد المرات</p>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {REPEAT_COUNT_OPTIONS.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setRepeatCount(count)}
                  aria-pressed={repeatCount === count}
                  className={chip(repeatCount === count)}
                >
                  {timesLabel(count)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setRepeatCount(REPEAT_INFINITE_COUNT)}
                aria-pressed={repeatCount === REPEAT_INFINITE_COUNT}
                className={chip(repeatCount === REPEAT_INFINITE_COUNT)}
              >
                مستمر حتى الإيقاف
              </button>
            </div>
            <p className="mb-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-400">فاصل الصمت بين التكرارات</p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {REPEAT_GAP_OPTIONS_SECONDS.map((gap) => (
                <button
                  key={gap}
                  type="button"
                  onClick={() => setRepeatGap(gap)}
                  aria-pressed={repeatGap === gap}
                  className={chip(repeatGap === gap)}
                >
                  {gap === 0 ? 'بدون فاصل' : secondsLabel(gap)}
                </button>
              ))}
            </div>
            {repeatSettings ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex-1 text-[0.6875rem] font-semibold text-black dark:text-white">
                  يكرر الآن: الآية {toArabicDigits(repeatSettings.fromAyah)}
                  {repeatSettings.toAyah !== repeatSettings.fromAyah
                    ? `–${toArabicDigits(repeatSettings.toAyah)}`
                    : ''}{' '}
                  —{' '}
                  {isInfiniteRepeat(repeatSettings.count)
                    ? 'مستمر حتى الإيقاف'
                    : `المرة ${toArabicDigits(repeatPlaysDone + 1)} من ${toArabicDigits(repeatSettings.count)}`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    clearRepeat();
                    setOpenPanel(null);
                  }}
                  className="min-h-[44px] rounded-full bg-black px-3 text-xs font-bold text-white dark:bg-white dark:text-black"
                >
                  إيقاف التكرار
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!isRepeatDataReady(currentSurahAyahCount)}
                onClick={() => {
                  setRepeat({
                    surahNumber: activeTrack.surahNumber,
                    fromAyah: repeatFrom,
                    toAyah: repeatTo,
                    count: repeatCount,
                    gapSeconds: repeatGap,
                  });
                  setOpenPanel(null);
                }}
                className="min-h-[40px] w-full rounded-xl bg-black text-xs font-bold text-white disabled:opacity-50 dark:bg-white dark:text-black"
              >
                {isRepeatDataReady(currentSurahAyahCount)
                  ? 'بدء التكرار'
                  : 'جارٍ تجهيز التكرار…'}
              </button>
            )}
            <p className="mt-2 text-[0.6875rem] text-neutral-500 dark:text-neutral-400">
              {repeatCount === REPEAT_INFINITE_COUNT
                ? 'التكرار المستمر يعمل حتى توقفه يدوياً.'
                : 'بعد اكتمال العدد يستمر التشغيل طبيعياً إلى الآية التالية.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
