import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchSurahUthmani, getAyahSampleAudio, getSurahAudioUrl } from '../lib/api';
import {
  buildSurahWeightEntries,
  fetchSurahAyahTimings,
  getSeekTimeSecondsForAyah,
  resolveActiveAyahFromTime,
  type AyahTimingSegment,
  type SurahWeightEntry,
} from '../lib/audioSync';
import {
  PLAYBACK_SPEED_KEY,
  SLEEP_MODE_KEY,
  SLEEP_TIMER_KEY,
  SLEEP_TIMER_MINUTES_KEY,
  decideOnEnded,
  getAyahRangeBounds,
  isSleepTimerExpired,
  nextQueueIndex,
  normalizeRepeatSettings,
  parsePlaybackSpeed,
  parseSleepMode,
  parseSleepTimerMinutes,
  resolveRestoredSleep,
  repeatCheckOutcome,
  shiftSleepTimerEndsAt,
  sleepTimerEndsAtFromMinutes,
  sleepTimerRemainingMs,
  type RepeatSettings,
} from '../lib/audioPlayback';
import { getCachedAudioObjectUrl } from '../lib/cache';
import {
  clearMediaSession,
  setMediaSessionHandlers,
  setMediaSessionMetadata,
  setMediaSessionPlaybackState,
  updateMediaSessionPosition,
} from '../lib/mediaSession';
import { notifyStorageSaveFailed } from '../hooks/useLocalStorage';
import type { Ayah, Moshaf, Reciter } from '../types/quran';

/**
 * كتابة مباشرة في localStorage (الجولة ٣، 2-1): فشلها لا يُبتلع
 * بصمت بعد الآن — يُطلق تنبيه فشل الحفظ نفسه الذي يستخدمه خطاف
 * useLocalStorage (مكبوح مرة كل ٣٠ ثانية، ويعرضه App مرة بالجلسة).
 */
function writeLocalStorage(write: () => void): void {
  try {
    write();
  } catch {
    notifyStorageSaveFailed();
  }
}

/** مهلة وعد play() المعلّق (3-7): شبكة مجمّدة قد تتركه بلا حسم. */
const PLAY_TIMEOUT_MS = 15_000;

/**
 * play() بمهلة معقولة (3-7): إن لم يُحسم الوعد خلال ١٥ ثانية
 * يُرفض بـ TimeoutError لتعرض الواجهة خطأً وإعادة محاولة بدل
 * «يُشغَّل» صامت للأبد. لا يوقف العنصر — إن بدأ التشغيل متأخراً
 * يمسح حدث play الخطأ ويكمل طبيعياً.
 */
function playWithTimeout(audio: HTMLAudioElement): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error('play() timed out');
      err.name = 'TimeoutError';
      reject(err);
    }, PLAY_TIMEOUT_MS);
    Promise.resolve(audio.play()).then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    );
  });
}

/**
 * AbortError من play() (3-19): ينتج عن إيقاف/تبديل لاحق بفعل
 * المستخدم نفسه (pause أو src جديد يجهض الوعد المعلّق) — ليس
 * خطأً يُعرض، فالفعل اللاحق هو ما أراده المستخدم أصلاً.
 */
function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

export interface AudioTrack {
  id: string;
  kind: 'surah' | 'ayah-sample';
  surahNumber: number;
  surahName: string;
  reciterName: string;
  reciterId?: number;
  moshafId?: number;
  url: string;
  ayahNumberInSurah?: number;
  globalAyahNumber?: number;
  isSample?: boolean;
  /** عينة آية بديلة: لا تتوفر عينة للقارئ المختار، فشُغّلت عينة المنشاوي. */
  sampleFallback?: boolean;
}

export interface PlaySurahOptions {
  startAyahNumber?: number;
  startGlobalAyahNumber?: number;
}

interface PendingSeekTarget {
  trackId: string;
  surahNumber: number;
  ayahNumberInSurah: number;
  globalAyahNumber?: number;
}

export interface AudioContextValue {
  activeTrack: AudioTrack | null;
  queue: AudioTrack[];
  queueIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  /**
   * توقف البث أثناء التشغيل (3-7): waiting/stalled من عنصر الصوت
   * بينما يُفترض أنه يُشغَّل — يعرض المشغّل «توقف البث مؤقتاً»
   * بدل صمت بواجهة «يُشغَّل». يُمسح عند playing/canplay/إيقاف.
   */
  isStalled: boolean;
  error: string | null;
  /** إرشاد لا خطأ (مثل «اضغط تشغيل لبدء الصوت» عند منع التشغيل
   *  التلقائي) — يُعرض بنمط عادي ويبقى زر التشغيل ظاهراً. */
  playbackHint: string | null;
  duration: number;
  activeAyahGlobalNumber: number | null;
  activeSurahNumber: number | null;
  activeAyahInSurah: number | null;
  playTrack: (
    track: AudioTrack,
    queue?: AudioTrack[],
    startIndex?: number,
    options?: PlaySurahOptions
  ) => Promise<void>;
  playSurahFromReciter: (
    reciter: Reciter,
    moshaf: Moshaf,
    surahNumber: number,
    surahName: string,
    queueSurahs?: Array<{ number: number; name: string }>,
    options?: PlaySurahOptions
  ) => Promise<void>;
  jumpToSurahAyah: (
    reciter: Reciter,
    moshaf: Moshaf,
    surahNumber: number,
    surahName: string,
    ayahNumberInSurah: number,
    queueSurahs?: Array<{ number: number; name: string }>,
    globalAyahNumber?: number
  ) => Promise<void>;
  playAyahSample: (ayah: Ayah, surahName: string) => Promise<void>;
  togglePlayPause: () => void;
  seek: (time: number) => void;
  playNext: () => void;
  playPrev: () => void;
  stop: () => void;
  retryCurrent: () => void;
  /** سرعة التشغيل الحالية (0.5–2)، محفوظة بين الجلسات. */
  playbackSpeed: number;
  setPlaybackSpeed: (speed: number) => void;
  /** لحظة انتهاء مؤقت النوم (epoch ms) أو null عند غيابه. */
  sleepTimerEndsAt: number | null;
  /** المدة المختارة بالدقائق كما اختيرت (لا المتبقي)، أو null. */
  sleepTimerMinutes: number | null;
  /** يضبط مؤقت نوم بالدقائق، أو null للإلغاء. */
  setSleepTimer: (minutes: number | null) => void;
  /** إيقاف التلاوة عند نهاية السورة الحالية (175) بدل مؤقت الدقائق. */
  sleepEndOfSurah: boolean;
  /** يفعّل/يلغي الإيقاف عند نهاية السورة (يلغي مؤقت الدقائق). */
  setSleepEndOfSurah: (on: boolean) => void;
  /** إعدادات تكرار الاستماع النشطة أو null. */
  repeatSettings: RepeatSettings | null;
  /** عدد مرات تشغيل النطاق المكتملة في دورة التكرار الحالية. */
  repeatPlaysDone: number;
  /** يبدأ تكرار آية أو نطاق آيات (أداة مراجعة بالاستماع). */
  setRepeat: (settings: Omit<RepeatSettings, 'surahNumber'> & { surahNumber: number }) => void;
  clearRepeat: () => void;
  /** تكرار القائمة كلها (176): عند آخر سورة تعود القائمة من أولها. */
  repeatQueue: boolean;
  /** يفعّل/يلغي تكرار القائمة (محفوظ بين الجلسات). */
  setRepeatQueue: (on: boolean) => void;
  /** عدد آيات السورة الحالية (لتقيد مدخلات التكرار في الواجهة). */
  currentSurahAyahCount: number;
  /**
   * توقيتات الآيات/أوزان السورة الحالية ما زالت تُجلَب (1.4.16): أثناء
   * الانتظار يبقى التمييز والقفز على بديل الأوزان التقريبي — يعرض
   * المشغّل حالة تحميل واضحة بدل صمتٍ يصل 30 ثانية.
   */
  isSyncLoading: boolean;
}

/**
 * قيم الزمن سريعة التغيّر (الجولة ٤، 3-1): موضع التلاوة يتحدث
 * عدة مرات في الثانية مع كل timeupdate، والمتبقي من مؤقت النوم
 * كل ثانية. كانتا في قيمة السياق الرئيسية فيُعاد رندر كل مستهلك
 * (ومنهم AppShell والتبويب النشط كاملاً) طوال الاستماع. الآن في
 * سياق منفصل لا يستهلكه إلا المشغّل المصغّر، وقيمة السياق
 * الرئيسية لا تتغير إلا بتغيّر حقيقي (مسار/حالة/آية نشطة).
 */
export interface AudioTimeContextValue {
  /** موضع التلاوة الحالي بالثواني. */
  currentTime: number;
  /** المتبقي من مؤقت النوم بالمللي ثانية (0 عند غيابه). */
  sleepTimerRemainingMs: number;
}

const AudioContext = createContext<AudioContextValue | null>(null);
const AudioTimeContext = createContext<AudioTimeContextValue | null>(null);

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const playbackTokenRef = useRef(0);
  const activeTrackIdRef = useRef<string | null>(null);
  const pendingSeekRef = useRef<PendingSeekTarget | null>(null);
  const timingsRef = useRef<AyahTimingSegment[]>([]);
  const timingsReadyRef = useRef(false);
  const weightsRef = useRef<SurahWeightEntry[]>([]);
  const weightsReadyRef = useRef(false);
  const unmuteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeTrack, setActiveTrack] = useState<AudioTrack | null>(null);
  const [queue, setQueue] = useState<AudioTrack[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isStalled, setIsStalled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playbackHint, setPlaybackHint] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [surahTimings, setSurahTimings] = useState<AyahTimingSegment[]>([]);
  const [surahAyahWeights, setSurahAyahWeights] = useState<SurahWeightEntry[]>([]);
  const [isSyncLoading, setIsSyncLoading] = useState(false);
  const [pendingTargetAyah, setPendingTargetAyah] = useState<PendingSeekTarget | null>(null);

  // سرعة التشغيل: محفوظة في localStorage وتُطبق على عنصر الصوت.
  const [playbackSpeed, setPlaybackSpeedState] = useState<number>(() => {
    try {
      return parsePlaybackSpeed(localStorage.getItem(PLAYBACK_SPEED_KEY));
    } catch {
      return 1;
    }
  });

  // مؤقت النوم: لحظة الانتهاء محفوظة في localStorage فتبقى بعد إعادة الفتح.
  const sleepEndsAtRef = useRef<number | null>(null);
  // مؤقت النوم أثناء الإيقاف المؤقت (164): لحظة بدء التوقف. الجولة ٣
  // (3-14): المؤقت المستعاد عند الفتح يبدأ «متوقفاً» من لحظة الفتح،
  // فلا يعدّ زمن ما قبل أول تشغيل فعلي.
  const sleepPausedAtRef = useRef<number | null>(null);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(() => {
    try {
      // (كونان 1.6.2) وضع واحد فقط عند الاستعادة ومؤقت مقصوص
      // إلى ٦٠ دقيقة — استيراد قديم/مصنوع لا يفعّل الوضعين.
      const { endsAt } = resolveRestoredSleep(
        localStorage.getItem(SLEEP_MODE_KEY),
        localStorage.getItem(SLEEP_TIMER_KEY),
        Date.now(),
        localStorage.getItem(SLEEP_TIMER_MINUTES_KEY)
      );
      if (endsAt !== null) {
        sleepEndsAtRef.current = endsAt;
        sleepPausedAtRef.current = Date.now();
        return endsAt;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [sleepRemainingMs, setSleepRemainingMs] = useState<number>(() =>
    sleepTimerRemainingMs(sleepEndsAtRef.current)
  );
  // المدة المختارة (كونان 1.6.2): تُستعاد مع المؤقت فتُضيء
  // شريحتها هي، لا شريحة المتبقي.
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(
    () => {
      try {
        return resolveRestoredSleep(
          localStorage.getItem(SLEEP_MODE_KEY),
          localStorage.getItem(SLEEP_TIMER_KEY),
          Date.now(),
          localStorage.getItem(SLEEP_TIMER_MINUTES_KEY)
        ).minutes;
      } catch {
        return null;
      }
    }
  );

  // إيقاف التلاوة عند نهاية السورة (175): وضع حدثي لا زمني، محفوظ
  // في مفتاح مستقل ويُتحقق منه عند التشغيل (parseSleepMode يقبل
  // 'endOfSurah' حرفياً فقط — درس Quran Central 2.10.0).
  const sleepEndOfSurahRef = useRef<boolean>(false);
  const [sleepEndOfSurah, setSleepEndOfSurahState] = useState<boolean>(() => {
    try {
      const mode = parseSleepMode(localStorage.getItem(SLEEP_MODE_KEY));
      const on = mode === 'endOfSurah';
      sleepEndOfSurahRef.current = on;
      return on;
    } catch {
      return false;
    }
  });
  // تكرار القائمة كلها (176): محفوظ بين الجلسات.
  const repeatQueueRef = useRef<boolean>(false);
  const [repeatQueue, setRepeatQueueState] = useState<boolean>(() => {
    try {
      const on = localStorage.getItem('sadiq_repeat_queue_v1') === '1';
      repeatQueueRef.current = on;
      return on;
    } catch {
      return false;
    }
  });

  // تكرار الاستماع: الإعدادات + عدد مرات التشغيل المكتملة.
  const repeatRef = useRef<{ settings: RepeatSettings; playsDone: number } | null>(null);
  const gapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // تسلسل فاصل التكرار (3-19): إلغاء الفاصل يبطل استئنافه المعلّق.
  const gapSeqRef = useRef(0);
  const [repeatSettings, setRepeatSettings] = useState<RepeatSettings | null>(null);
  const [repeatPlaysDone, setRepeatPlaysDone] = useState(0);

  const cleanupObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const clearUnmuteTimer = () => {
    if (unmuteTimerRef.current) {
      clearTimeout(unmuteTimerRef.current);
      unmuteTimerRef.current = null;
    }
  };

  const safeUnmute = useCallback(() => {
    clearUnmuteTimer();
    const audio = audioRef.current;
    if (audio) {
      audio.muted = false;
    }
  }, []);

  const clearGapTimer = useCallback(() => {
    gapSeqRef.current += 1;
    if (gapTimerRef.current) {
      clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
    }
  }, []);

  const clearRepeat = useCallback(() => {
    clearGapTimer();
    repeatRef.current = null;
    setRepeatSettings(null);
    setRepeatPlaysDone(0);
  }, [clearGapTimer]);

  const setPlaybackSpeed = useCallback((speed: number) => {
    const valid = parsePlaybackSpeed(speed);
    setPlaybackSpeedState(valid);
    writeLocalStorage(() => {
      localStorage.setItem(PLAYBACK_SPEED_KEY, String(valid));
    });
  }, []);

  const setSleepTimer = useCallback((minutes: number | null) => {
    const endsAt = sleepTimerEndsAtFromMinutes(minutes);
    sleepEndsAtRef.current = endsAt;
    // 3-14: ضُبط أثناء الإيقاف المؤقت (أو بلا تشغيل أصلاً) — لا
    // يعدّ زمن التوقف؛ العدّ يبدأ عند التشغيل الفعلي، وعندها
    // يُزاح موعد الانتهاء بمقدار التوقف (أثر isPlaying أدناه).
    const audio = audioRef.current;
    sleepPausedAtRef.current =
      endsAt !== null && (!audio || audio.paused) ? Date.now() : null;
    setSleepTimerEndsAt(endsAt);
    setSleepRemainingMs(sleepTimerRemainingMs(endsAt));
    const chosenMinutes =
      endsAt === null ? null : parseSleepTimerMinutes(minutes);
    setSleepTimerMinutes(chosenMinutes);
    writeLocalStorage(() => {
      if (endsAt === null) {
        localStorage.removeItem(SLEEP_TIMER_KEY);
        localStorage.removeItem(SLEEP_TIMER_MINUTES_KEY);
      } else {
        localStorage.setItem(SLEEP_TIMER_KEY, String(endsAt));
        if (chosenMinutes === null) {
          localStorage.removeItem(SLEEP_TIMER_MINUTES_KEY);
        } else {
          localStorage.setItem(SLEEP_TIMER_MINUTES_KEY, String(chosenMinutes));
        }
      }
    });
    // مؤقت الدقائق والإيقاف عند نهاية السورة وضعان متنافيان (175):
    // ضبط أحدهما يلغي الآخر.
    if (endsAt !== null) {
      sleepEndOfSurahRef.current = false;
      setSleepEndOfSurahState(false);
      writeLocalStorage(() => {
        localStorage.removeItem(SLEEP_MODE_KEY);
      });
    }
  }, []);

  const setSleepEndOfSurah = useCallback(
    (on: boolean) => {
      sleepEndOfSurahRef.current = on;
      setSleepEndOfSurahState(on);
      writeLocalStorage(() => {
        if (on) {
          localStorage.setItem(SLEEP_MODE_KEY, 'endOfSurah');
        } else {
          localStorage.removeItem(SLEEP_MODE_KEY);
        }
      });
      // تفعيله يلغي مؤقت الدقائق النشط (وضعان متنافيان).
      if (on) setSleepTimer(null);
    },
    [setSleepTimer]
  );

  const setRepeatQueue = useCallback((on: boolean) => {
    repeatQueueRef.current = on;
    setRepeatQueueState(on);
    writeLocalStorage(() => {
      localStorage.setItem('sadiq_repeat_queue_v1', on ? '1' : '0');
    });
  }, []);

  /** يوقف التشغيل عند انتهاء مؤقت النوم (يُستدعى من المؤقت ومن timeupdate). */
  const checkSleepTimer = useCallback(() => {
    const endsAt = sleepEndsAtRef.current;
    if (!isSleepTimerExpired(endsAt)) return false;
    const audio = audioRef.current;
    // 3-14: لا انقضاء أثناء الإيقاف المؤقت — الموعد يُزاح عند
    // الاستئناف فيُحفَظ المتبقي بدل إيقاف التلاوة فور بدئها.
    // وحارس sleepPausedAt يغطي لحظة الاستئناف نفسها: timeupdate
    // قد يسبق أثر الإزاحة فيرى موعداً منقضياً ظاهرياً.
    if (!audio || audio.paused || sleepPausedAtRef.current !== null) return false;
    audio.pause();
    setSleepTimer(null);
    return true;
  }, [setSleepTimer]);

  const setRepeat = useCallback(
    (settings: Omit<RepeatSettings, 'surahNumber'> & { surahNumber: number }) => {
      const audio = audioRef.current;
      if (!audio || !activeTrackIdRef.current) return;
      const ayahCount = Math.max(
        weightsRef.current.length,
        timingsRef.current.reduce((m, t) => Math.max(m, t.ayah), 0)
      );
      if (ayahCount < 1) return;
      const normalized = normalizeRepeatSettings(settings, ayahCount);
      clearGapTimer();
      repeatRef.current = { settings: normalized, playsDone: 0 };
      setRepeatSettings(normalized);
      setRepeatPlaysDone(0);
    },
    [clearGapTimer]
  );

  /**
   * محرك التكرار: يُستدعى عند كل timeupdate وعند ended.
   * عند بلوغ نهاية النطاق يعيد التشغيل من بدايته العدد المضبوط
   * (مع فاصل صمت إن وُجد)، ثم يلغي التكرار ويستمر التشغيل طبيعياً
   * إلى الآية التالية.
   */
  const handleRepeatCheck = useCallback(
    (currentTimeSec: number, atTrackEnd = false): boolean => {
      const rep = repeatRef.current;
      const audio = audioRef.current;
      if (!rep || !audio) return false;
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      const outcome = repeatCheckOutcome({
        repeat: rep,
        timings: timingsRef.current,
        weights: weightsRef.current,
        durationSeconds: duration,
        currentTimeSec,
        atTrackEnd,
      });
      if (outcome === 'inactive') return false;
      if (outcome === 'exhausted') {
        // اكتمل العدد: إلغاء التكرار ومتابعة التشغيل طبيعياً.
        clearRepeat();
        return false;
      }

      const bounds = getAyahRangeBounds({
        surahNumber: rep.settings.surahNumber,
        fromAyah: rep.settings.fromAyah,
        toAyah: rep.settings.toAyah,
        timings: timingsRef.current,
        weights: weightsRef.current,
        durationSeconds: duration,
      });
      // لا يحدث عملياً: نتيجة 'loop' تعني أن الحدود موجودة.
      if (!bounds) return false;

      const done = rep.playsDone + 1;
      // 174: اللانهائي (count 0) لا يكتمل أبداً — يستمر حتى الإيقاف.
      repeatRef.current = { settings: rep.settings, playsDone: done };
      setRepeatPlaysDone(done);
      audio.pause();
      audio.currentTime = bounds.startSec;
      setCurrentTime(bounds.startSec);
      if (rep.settings.gapSeconds > 0) {
        clearGapTimer();
        // 3-19: الاستئناف صالح فقط إن لم يُلغَ الفاصل أثناءه —
        // إيقاف/تشغيل صريح من المستخدم أو إلغاء التكرار يبطل
        // التسلسل فلا يُلغى إيقافه الصريح باستئناف متأخر.
        const gapSeq = gapSeqRef.current;
        gapTimerRef.current = setTimeout(() => {
          if (gapSeqRef.current !== gapSeq) return;
          gapTimerRef.current = null;
          if (!repeatRef.current) return;
          playWithTimeout(audio).catch(() => {
            // AbortError هنا بفعل إيقاف لاحق من المستخدم، وأي رفض
            // آخر يبقي الصوت متوقفاً دون خطأ ظاهر.
          });
        }, rep.settings.gapSeconds * 1000);
      } else {
        playWithTimeout(audio).catch(() => {
          // إن رفض المتصفح الاستئناف يبقى الصوت متوقفاً دون خطأ ظاهر.
        });
      }
      return true;
    },
    [clearGapTimer, clearRepeat]
  );

  const tryApplyPendingSeek = useCallback(() => {
    const audio = audioRef.current;
    const pending = pendingSeekRef.current;
    if (!audio || !pending) return false;
    if (activeTrackIdRef.current !== pending.trackId) return false;
    if (audio.readyState < 1) return false; // wait for loadedmetadata

    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;

    // Wait until timing table check completes before falling back to weights
    if (!timingsReadyRef.current) return false;

    const hasTimings = timingsRef.current.length > 0;
    if (!hasTimings && !weightsReadyRef.current) return false;

    const seekSec = getSeekTimeSecondsForAyah({
      surahNumber: pending.surahNumber,
      ayahNumberInSurah: pending.ayahNumberInSurah,
      timings: timingsRef.current,
      durationSeconds: dur,
      weights: weightsRef.current,
    });

    if (seekSec === null) return false;

    pendingSeekRef.current = null;
    setPendingTargetAyah(null);

    if (seekSec > 0.05 && Math.abs(audio.currentTime - seekSec) > 0.25) {
      const handleSeeked = () => {
        safeUnmute();
      };
      audio.addEventListener('seeked', handleSeeked, { once: true });
      clearUnmuteTimer();
      unmuteTimerRef.current = setTimeout(() => {
        audio.removeEventListener('seeked', handleSeeked);
        safeUnmute();
      }, 600);

      audio.currentTime = seekSec;
      setCurrentTime(seekSec);
    } else {
      safeUnmute();
    }

    return true;
  }, [safeUnmute]);

  const loadSurahSyncData = useCallback(
    async (track: AudioTrack, token: number) => {
      timingsRef.current = [];
      timingsReadyRef.current = false;
      weightsRef.current = [];
      weightsReadyRef.current = false;
      // 1.4.16 (5): حالة تحميل ظاهرة أثناء جلب التوقيتات — القفز
      // لآية يبقى معلَّقاً حتى تكتمل، فيرى المستخدم الانتظار بدل صمت.
      setIsSyncLoading(true);

      // (1.4.17) try/finally: مهما حدث داخل الانتظار — رفض، خطأ
      // في معالج .then، أو مسار أحدث — علم التحميل يُمسح لمساره
      // هو فقط. الوعدان أنفسهما لا يرفضان عملياً (التوقيتات ترجع []
      // عند الخطأ، والأوزان لها .catch)، لكن العلم لا يجوز أن يعلق
      // على مسارٍ لن يعود أبداً.
      try {
        const timingPromise = track.moshafId
          ? fetchSurahAyahTimings(track.moshafId, track.surahNumber)
          : Promise.resolve<AyahTimingSegment[]>([]);

        const weightsPromise = fetchSurahUthmani(track.surahNumber)
          .then(({ data }) => buildSurahWeightEntries(data.ayahs))
          .catch(() => [] as SurahWeightEntry[]);

        const [timings, weights] = await Promise.all([
          timingPromise.then((res) => {
            if (playbackTokenRef.current === token) {
              timingsRef.current = res;
              timingsReadyRef.current = true;
              setSurahTimings(res);
              if (res.length > 0) {
                tryApplyPendingSeek();
              }
            }
            return res;
          }),
          weightsPromise.then((res) => {
            if (playbackTokenRef.current === token) {
              weightsRef.current = res;
              weightsReadyRef.current = true;
              setSurahAyahWeights(res);
            }
            return res;
          }),
        ]);

        // مسار أحدث تولّى الحالة الآن — لا نمسّ علم التحميل.
        if (playbackTokenRef.current !== token) return;

        if (timings.length === 0 && weights.length === 0) {
          // Nothing available to seek by; unmute cleanly
          pendingSeekRef.current = null;
          setPendingTargetAyah(null);
          safeUnmute();
          return;
        }

        tryApplyPendingSeek();
      } finally {
        // مسار أحدث يملك العلم الآن — لا نمسّه.
        if (playbackTokenRef.current === token) setIsSyncLoading(false);
      }
    },
    [safeUnmute, tryApplyPendingSeek]
  );

  const startPlaybackForTrack = useCallback(
    async (track: AudioTrack, options?: PlaySurahOptions) => {
      const audio = audioRef.current;
      if (!audio) return;

      // مسار جديد: أي تكرار نشط يخص المسار السابق فيُلغى.
      clearRepeat();

      const token = ++playbackTokenRef.current;
      activeTrackIdRef.current = track.id;

      const startAyah =
        options?.startAyahNumber && options.startAyahNumber > 1
          ? Math.floor(options.startAyahNumber)
          : 1;

      setError(null);
      setPlaybackHint(null);
      setIsLoading(true);
      setIsStalled(false);
      setCurrentTime(0);
      setDuration(0);
      setActiveTrack(track);
      setSurahTimings([]);
      setSurahAyahWeights([]);
      clearUnmuteTimer();

      if (track.kind === 'surah' && startAyah > 1) {
        const pending: PendingSeekTarget = {
          trackId: track.id,
          surahNumber: track.surahNumber,
          ayahNumberInSurah: startAyah,
          globalAyahNumber: options?.startGlobalAyahNumber,
        };
        pendingSeekRef.current = pending;
        setPendingTargetAyah(pending);
        // Temporarily mute during initial metadata/seek so Ayah 1 isn't heard before jumping
        audio.muted = true;
        unmuteTimerRef.current = setTimeout(() => {
          safeUnmute();
        }, 2500);
      } else {
        pendingSeekRef.current = null;
        setPendingTargetAyah(null);
        audio.muted = false;
      }

      if (track.kind === 'surah') {
        void loadSurahSyncData(track, token);
      } else {
        timingsRef.current = [];
        timingsReadyRef.current = true;
        weightsRef.current = [];
        weightsReadyRef.current = true;
      }

      cleanupObjectUrl();

      try {
        const cachedBlobUrl = await getCachedAudioObjectUrl(track.url);
        if (playbackTokenRef.current !== token) {
          // 3-13: مسار أحدث سبق هذا — الرابط المهمل يُحرَّر بدل
          // تسربه حتى إغلاق الصفحة.
          if (cachedBlobUrl) URL.revokeObjectURL(cachedBlobUrl);
          return;
        }

        if (cachedBlobUrl) {
          objectUrlRef.current = cachedBlobUrl;
          audio.src = cachedBlobUrl;
        } else {
          audio.src = track.url;
        }
        audio.load();
        await playWithTimeout(audio);
      } catch (err) {
        if (playbackTokenRef.current !== token) return;
        if (isAbortError(err)) {
          // 3-19: إيقاف/تبديل لاحق من المستخدم أجهض الوعد —
          // ليس خطأً ولا يُمسّ القفز المعلّق.
          setIsLoading(false);
          setIsStalled(false);
          return;
        }
        safeUnmute();
        pendingSeekRef.current = null;
        setPendingTargetAyah(null);
        setIsLoading(false);
        setIsPlaying(false);
        setIsStalled(false);
        if (err instanceof Error && err.name === 'NotAllowedError') {
          setPlaybackHint('اضغط تشغيل لبدء الصوت');
        } else {
          setError('تعذر تشغيل الملف الصوتي. تحقق من الاتصال أو جرّب إعادة المحاولة.');
        }
      }
    },
    [clearRepeat, loadSurahSyncData, safeUnmute]
  );

  const playTrack = useCallback(
    async (
      track: AudioTrack,
      nextQueue?: AudioTrack[],
      startIndex = 0,
      options?: PlaySurahOptions
    ) => {
      if (nextQueue && nextQueue.length > 0) {
        setQueue(nextQueue);
        setQueueIndex(startIndex);
      } else {
        setQueue([track]);
        setQueueIndex(0);
      }
      await startPlaybackForTrack(track, options);
    },
    [startPlaybackForTrack]
  );

  const playSurahFromReciter = useCallback(
    async (
      reciter: Reciter,
      moshaf: Moshaf,
      surahNumber: number,
      surahName: string,
      queueSurahs?: Array<{ number: number; name: string }>,
      options?: PlaySurahOptions
    ) => {
      if (queueSurahs && queueSurahs.length > 0) {
        const tracks: AudioTrack[] = queueSurahs.map((s) => ({
          id: `${reciter.id}-${moshaf.id}-${s.number}`,
          kind: 'surah',
          surahNumber: s.number,
          surahName: s.name,
          reciterName: reciter.name,
          reciterId: reciter.id,
          moshafId: moshaf.id,
          url: getSurahAudioUrl(moshaf, s.number),
        }));
        const idx = Math.max(0, tracks.findIndex((t) => t.surahNumber === surahNumber));
        await playTrack(tracks[idx], tracks, idx, options);
      } else {
        const track: AudioTrack = {
          id: `${reciter.id}-${moshaf.id}-${surahNumber}`,
          kind: 'surah',
          surahNumber,
          surahName,
          reciterName: reciter.name,
          reciterId: reciter.id,
          moshafId: moshaf.id,
          url: getSurahAudioUrl(moshaf, surahNumber),
        };
        await playTrack(track, undefined, 0, options);
      }
    },
    [playTrack]
  );

  const jumpToSurahAyah = useCallback(
    async (
      reciter: Reciter,
      moshaf: Moshaf,
      surahNumber: number,
      surahName: string,
      ayahNumberInSurah: number,
      queueSurahs?: Array<{ number: number; name: string }>,
      globalAyahNumber?: number
    ) => {
      const targetTrackId = `${reciter.id}-${moshaf.id}-${surahNumber}`;
      const audio = audioRef.current;
      const safeAyah = Math.max(1, Math.floor(ayahNumberInSurah));

      if (
        audio &&
        activeTrack &&
        activeTrack.id === targetTrackId &&
        audio.src
      ) {
        const pending: PendingSeekTarget = {
          trackId: targetTrackId,
          surahNumber,
          ayahNumberInSurah: safeAyah,
          globalAyahNumber,
        };
        pendingSeekRef.current = pending;
        setPendingTargetAyah(pending);

        // قفز يدوي داخل السورة نفسها: يلغي أي تكرار نشط.
        clearRepeat();

        if (safeAyah === 1) {
          pendingSeekRef.current = null;
          setPendingTargetAyah(null);
          audio.currentTime = 0;
          setCurrentTime(0);
          safeUnmute();
        } else {
          const applied = tryApplyPendingSeek();
          if (!applied) {
            audio.muted = true;
          }
        }

        if (audio.paused) {
          setError(null);
          setPlaybackHint(null);
          try {
            await playWithTimeout(audio);
          } catch (err) {
            // 3-19: AbortError بفعل إيقاف لاحق — صامت.
            if (!isAbortError(err)) {
              safeUnmute();
              setPlaybackHint('اضغط تشغيل لبدء الصوت');
            }
          }
        }
        return;
      }

      await playSurahFromReciter(
        reciter,
        moshaf,
        surahNumber,
        surahName,
        queueSurahs,
        {
          startAyahNumber: safeAyah,
          startGlobalAyahNumber: globalAyahNumber,
        }
      );
    },
    [activeTrack, clearRepeat, playSurahFromReciter, safeUnmute, tryApplyPendingSeek]
  );

  const playAyahSample = useCallback(
    async (ayah: Ayah, surahName: string) => {
      let reciterId = 112;
      try {
        const stored = JSON.parse(localStorage.getItem('sadiq_settings_v1') || 'null') as { defaultReciterId?: number } | null;
        if (stored && typeof stored.defaultReciterId === 'number') reciterId = stored.defaultReciterId;
      } catch {
        reciterId = 112;
      }
      const sample = getAyahSampleAudio(reciterId, ayah.number);
      const track: AudioTrack = {
        id: `sample-${ayah.number}`,
        kind: 'ayah-sample',
        surahNumber: ayah.surah?.number ?? 1,
        surahName,
        reciterName: sample.reciterName,
        url: sample.url,
        ayahNumberInSurah: ayah.numberInSurah,
        globalAyahNumber: ayah.number,
        isSample: true,
        sampleFallback: sample.isFallback,
      };
      await playTrack(track);
    },
    [playTrack]
  );

  const playNext = useCallback(() => {
    // 176: مع تكرار القائمة يلتفّ زر «التالي» من آخر سورة إلى أولها.
    const nextIdx = nextQueueIndex(queueIndex, queue.length, repeatQueueRef.current);
    if (nextIdx >= 0) {
      setQueueIndex(nextIdx);
      void startPlaybackForTrack(queue[nextIdx]);
    }
  }, [queue, queueIndex, startPlaybackForTrack]);

  const playPrev = useCallback(() => {
    if (queueIndex > 0) {
      const prevIdx = queueIndex - 1;
      setQueueIndex(prevIdx);
      void startPlaybackForTrack(queue[prevIdx]);
    }
  }, [queue, queueIndex, startPlaybackForTrack]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeTrack) return;
    // 3-19: فعل صريح من المستخدم أثناء فاصل التكرار يلغي
    // الاستئناف المجدول — لا يعود التشغيل رغم إيقافه.
    clearGapTimer();
    if (audio.paused) {
      setError(null);
      setPlaybackHint(null);
      playWithTimeout(audio).catch((err: unknown) => {
        // AbortError: أوقف/بدّل المستخدم بعد الضغط — ليس خطأً.
        if (!isAbortError(err)) setError('تعذر استئناف التشغيل');
      });
    } else {
      audio.pause();
    }
  }, [activeTrack, clearGapTimer]);

  const seek = useCallback(
    (time: number) => {
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(time)) return;
      // بحث يدوي: يلغي أي تكرار نشط حتى لا يعيد القفز بالمستخدم.
      clearRepeat();
      pendingSeekRef.current = null;
      setPendingTargetAyah(null);
      safeUnmute();
      audio.currentTime = Math.max(0, Math.min(time, audio.duration || time));
      setCurrentTime(audio.currentTime);
    },
    [clearRepeat, safeUnmute]
  );

  const stop = useCallback(() => {
    playbackTokenRef.current += 1;
    activeTrackIdRef.current = null;
    pendingSeekRef.current = null;
    timingsRef.current = [];
    timingsReadyRef.current = false;
    weightsRef.current = [];
    weightsReadyRef.current = false;
    clearUnmuteTimer();
    // إيقاف المشغل يلغي التكرار ومؤقت النوم (بوضعه) معاً.
    clearRepeat();
    setSleepTimer(null);
    setSleepEndOfSurah(false);

    const audio = audioRef.current;
    if (audio) {
      audio.muted = false;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    cleanupObjectUrl();
    setActiveTrack(null);
    setQueue([]);
    setQueueIndex(-1);
    setIsPlaying(false);
    setIsLoading(false);
    setIsStalled(false);
    setError(null);
    setPlaybackHint(null);
    setCurrentTime(0);
    setDuration(0);
    setSurahTimings([]);
    setSurahAyahWeights([]);
    setIsSyncLoading(false);
    setPendingTargetAyah(null);
  }, [clearRepeat, setSleepTimer, setSleepEndOfSurah]);

  const retryCurrent = useCallback(() => {
    if (activeTrack) {
      void startPlaybackForTrack(activeTrack);
    }
  }, [activeTrack, startPlaybackForTrack]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.playbackRate = playbackSpeed;
    audioRef.current = audio;
    // التشغيل في الخلفية: لا نوقف الصوت عند إخفاء التطبيق أو تبديل
    // التبويب — عنصر الصوت يعيش في المزوّد (AudioProvider) طوال عمر
    // التطبيق، ولا يوجد أي مستمع visibilitychange يوقفه. على أندرويد
    // يستمر WebView في تشغيل عنصر <audio> بعد تصغير التطبيق.

    const onLoadStart = () => setIsLoading(true);
    const onLoadedMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      tryApplyPendingSeek();
      setIsLoading(false);
    };
    const onCanPlay = () => {
      tryApplyPendingSeek();
      setIsLoading(false);
      setIsStalled(false);
    };
    const onPlay = () => {
      setIsPlaying(true);
      setIsLoading(false);
      setPlaybackHint(null);
      // تشغيل بدأ فعلاً (ولو بعد مهلة play): لا خطأ قديم يبقى.
      setError(null);
    };
    const onPlaying = () => {
      setIsPlaying(true);
      setIsLoading(false);
      setIsStalled(false);
    };
    // 3-7: توقف البث ظاهر — انقطاع الشبكة أثناء التلاوة لم يعد
    // صمتاً بواجهة «يُشغَّل». أثناء الإيقاف المؤقت لا حالة توقف.
    const onStalled = () => {
      if (!audio.paused && activeTrackIdRef.current) setIsStalled(true);
    };
    const onPause = () => {
      setIsPlaying(false);
      setIsStalled(false);
    };
    const onTimeUpdate = () => {
      if (!pendingSeekRef.current) {
        setCurrentTime(audio.currentTime);
      }
      // مؤقت النوم والتكرار يعملان من timeupdate (مدفوع بتشغيل الوسائط
      // نفسه) فيستمر فحصهما حتى في الخلفية حيث تُخنق مؤقتات JS.
      if (checkSleepTimer()) return;
      handleRepeatCheck(audio.currentTime);
    };
    const onError = () => {
      safeUnmute();
      pendingSeekRef.current = null;
      setPendingTargetAyah(null);
      setIsLoading(false);
      setIsPlaying(false);
      setIsStalled(false);
      setPlaybackHint(null);
      setError('تعذر تحميل التلاوة الصوتية من الخادم');
    };

    audio.addEventListener('loadstart', onLoadStart);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('waiting', onStalled);
    audio.addEventListener('stalled', onStalled);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('error', onError);

    return () => {
      clearUnmuteTimer();
      audio.pause();
      cleanupObjectUrl();
      audio.removeEventListener('loadstart', onLoadStart);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('waiting', onStalled);
      audio.removeEventListener('stalled', onStalled);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('error', onError);
    };
  }, [checkSleepTimer, handleRepeatCheck, safeUnmute, tryApplyPendingSeek]);

  // فك التركيب (3-13): إبطال رمز التشغيل حتى يحرّر أي جلب رابط
  // كاش ما زال معلّقاً رابطه عند وصوله بدل تسربه، وتحرير الرابط
  // الحالي. أثر منفصل بلا تبعيات — لا يعمل إلا عند فك التركيب.
  useEffect(() => {
    return () => {
      playbackTokenRef.current += 1;
      cleanupObjectUrl();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // تطبيق سرعة التشغيل على عنصر الصوت عند تغييرها (وأول مرة).
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  // تحكم الوسائط النظامي (MediaSession): عنوان السورة والقارئ + أزرار
  // شاشة القفل/سماعات البلوتوث + حالة التشغيل. بلا مسار نشط يُمسح كل شيء.
  useEffect(() => {
    if (!activeTrack) {
      clearMediaSession();
      return;
    }
    setMediaSessionMetadata({
      title: activeTrack.surahName,
      artist: activeTrack.reciterName,
      album: 'صديق المسلم',
    });
    setMediaSessionHandlers({
      // N3: تمر المعالجات عبر مسار التشغيل في السياق (togglePlayPause)
      // بدل استدعاء عنصر الصوت مباشرة — حتى يبقى isPlaying متزامناً
      // على الأجهزة البطيئة، وحتى تظهر رسائل الخطأ الموحدة.
      onPlay: () => {
        if (audioRef.current?.paused) togglePlayPause();
      },
      onPause: () => {
        if (audioRef.current && !audioRef.current.paused) togglePlayPause();
      },
      onPreviousTrack: () => playPrev(),
      onNextTrack: () => playNext(),
      onSeekTo: (seconds) => seek(seconds),
    });
    setMediaSessionPlaybackState(isPlaying ? 'playing' : 'paused');
    return () => {
      clearMediaSession();
    };
  }, [activeTrack, isPlaying, playNext, playPrev, seek, togglePlayPause]);

  // شريط موضع الوسائط النظامي (يُخنق داخل mediaSession إلى ≥ ثانية).
  useEffect(() => {
    if (!activeTrack || duration <= 0) return;
    updateMediaSessionPosition({
      durationSeconds: duration,
      positionSeconds: currentTime,
      playbackRate: playbackSpeed,
    });
  }, [activeTrack, currentTime, duration, playbackSpeed]);

  // عدّاد مؤقت النوم: يحدّث المتبقي المعروض كل ثانية ويوقف التشغيل
  // عند الانتهاء (الفحص الفعلي يتم أيضاً في timeupdate للخلفية).
  // 164: لا يعدّ أثناء الإيقاف المؤقت — التكّة تُتخطى والصوت متوقف.
  useEffect(() => {
    if (sleepTimerEndsAt === null) return;
    const id = setInterval(() => {
      // 3-14: بلا عنصر صوت بعد أو أثناء الإيقاف لا عدّ ولا تحديث.
      if (!audioRef.current || audioRef.current.paused) return;
      setSleepRemainingMs(sleepTimerRemainingMs(sleepEndsAtRef.current));
      checkSleepTimer();
    }, 1000);
    return () => clearInterval(id);
  }, [sleepTimerEndsAt, checkSleepTimer]);

  // 164: عند استئناف التشغيل بعد توقف، يُزاح موعد انتهاء المؤقت
  // بمقدار مدة التوقف فيُحفَظ المتبقي كما كان لحظة الإيقاف.
  useEffect(() => {
    if (!isPlaying) {
      if (sleepEndsAtRef.current !== null && sleepPausedAtRef.current === null) {
        sleepPausedAtRef.current = Date.now();
      }
      return;
    }
    if (sleepPausedAtRef.current !== null && sleepEndsAtRef.current !== null) {
      const shifted = shiftSleepTimerEndsAt(
        sleepEndsAtRef.current,
        Date.now() - sleepPausedAtRef.current
      );
      sleepPausedAtRef.current = null;
      if (shifted !== null) {
        sleepEndsAtRef.current = shifted;
        setSleepTimerEndsAt(shifted);
        setSleepRemainingMs(sleepTimerRemainingMs(shifted));
        writeLocalStorage(() => {
          localStorage.setItem(SLEEP_TIMER_KEY, String(shifted));
        });
      }
    }
  }, [isPlaying]);

  // Separate effect for ended so it uses latest playNext
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      setIsStalled(false);
      // النوم عند نهاية السورة يسبق التكرار: مع تكرار ∞ كان
      // handleRepeatCheck يعيد التشغيل دائمًا فيُهزَم النوم صامتًا.
      // decideOnEnded هو القرار نفسه الذي يفحصه الاختبار.
      // N2 (1.4.16): نتيجة التكرار تُحسَب مرة واحدة هنا — فرع
      // 'stop-sleep' أدناه كان يعود مبكراً دون استدعاء
      // handleRepeatCheck، فبقي تكرارٌ مستنفَد مسلَّحاً بـ playsDone
      // قديمة؛ يُلغى هنا قبل العودة، كما يفعل handleRepeatCheck
      // نفسه في مسار 'next'/'stop-end'.
      // (1.4.17) حافة N2: atTrackEnd لأن المسار انتهى — تكرار محدود
      // بلا حدود يُعامل كمستنفَد (انظر repeatCheckOutcome) فيُلغى
      // في فرع النوم أيضاً بدل بقائه مسلَّحاً.
      const repeatOutcome = repeatCheckOutcome({
        repeat: repeatRef.current,
        timings: timingsRef.current,
        weights: weightsRef.current,
        durationSeconds: Number.isFinite(audio.duration) ? audio.duration : 0,
        currentTimeSec: audio.duration,
        atTrackEnd: true,
      });
      const decision = decideOnEnded({
        sleepEndOfSurah: sleepEndOfSurahRef.current,
        repeatOutcome,
        nextIndex: nextQueueIndex(queueIndex, queue.length, repeatQueueRef.current),
      });
      if (decision === 'stop-sleep') {
        // N3 (REVIEW-1.4.17, 1.4.18): a 'loop' repeat must be cleared
        // here exactly like 'exhausted' — a sleep stop the user asked
        // for must not leave a repeat armed to resume afterwards.
        if (repeatOutcome === 'exhausted' || repeatOutcome === 'loop') clearRepeat();
        audio.pause();
        setSleepEndOfSurah(false);
        setIsPlaying(false);
        return;
      }
      // تكرار نشط على آخر آية: أعد التشغيل بدل الانتقال للسورة التالية.
      // عند اكتمال العدد يُستدعى أيضًا ليُلغي التكرار كما كان يفعل
      // قبل الانتقال — ثم يكمل القرار 'next' أو 'stop-end'.
      if (handleRepeatCheck(audio.duration, true)) return;
      // 176: الانتقال للسورة التالية، أو الالتفاف لأول القائمة.
      if (decision === 'next') {
        playNext();
      } else {
        setIsPlaying(false);
      }
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [clearRepeat, handleRepeatCheck, playNext, queue.length, queueIndex]);

  const resolvedActiveAyah = useMemo(() => {
    if (!activeTrack) return null;

    if (pendingTargetAyah && pendingTargetAyah.trackId === activeTrack.id) {
      const fromWeights = surahAyahWeights.find(
        (w) => w.ayahNumberInSurah === pendingTargetAyah.ayahNumberInSurah
      );
      const firstGlobal = surahAyahWeights[0]?.globalNumber;
      const globalNum =
        pendingTargetAyah.globalAyahNumber ??
        fromWeights?.globalNumber ??
        (firstGlobal !== undefined
          ? firstGlobal + pendingTargetAyah.ayahNumberInSurah - 1
          : null);
      if (globalNum !== null) {
        return {
          ayahNumberInSurah: pendingTargetAyah.ayahNumberInSurah,
          globalAyahNumber: globalNum,
        };
      }
      return null;
    }

    if (!isPlaying && currentTime === 0) return null;

    if (activeTrack.kind === 'ayah-sample') {
      if (activeTrack.globalAyahNumber == null) return null;
      return {
        ayahNumberInSurah: activeTrack.ayahNumberInSurah ?? 1,
        globalAyahNumber: activeTrack.globalAyahNumber,
      };
    }

    return resolveActiveAyahFromTime({
      currentTimeSeconds: currentTime,
      durationSeconds: duration,
      surahNumber: activeTrack.surahNumber,
      timings: surahTimings,
      weights: surahAyahWeights,
      firstGlobalAyahOfSurah: surahAyahWeights[0]?.globalNumber,
    });
  }, [
    activeTrack,
    currentTime,
    duration,
    isPlaying,
    pendingTargetAyah,
    surahAyahWeights,
    surahTimings,
  ]);

  const activeAyahGlobalNumber = resolvedActiveAyah?.globalAyahNumber ?? null;
  const activeSurahNumber = activeTrack?.surahNumber ?? null;
  const activeAyahInSurah = resolvedActiveAyah?.ayahNumberInSurah ?? null;

  const currentSurahAyahCount = useMemo(() => {
    const fromWeights = surahAyahWeights.length;
    const fromTimings = surahTimings.reduce((m, t) => Math.max(m, t.ayah), 0);
    return Math.max(fromWeights, fromTimings);
  }, [surahAyahWeights, surahTimings]);

  const value = useMemo<AudioContextValue>(
    () => ({
      activeTrack,
      queue,
      queueIndex,
      isPlaying,
      isLoading,
      isStalled,
      error,
      playbackHint,
      duration,
      activeAyahGlobalNumber,
      activeSurahNumber,
      activeAyahInSurah,
      playTrack,
      playSurahFromReciter,
      jumpToSurahAyah,
      playAyahSample,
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
    }),
    [
      activeTrack,
      queue,
      queueIndex,
      isPlaying,
      isLoading,
      isStalled,
      error,
      playbackHint,
      duration,
      activeAyahGlobalNumber,
      activeSurahNumber,
      activeAyahInSurah,
      playTrack,
      playSurahFromReciter,
      jumpToSurahAyah,
      playAyahSample,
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
      sleepRemainingMs,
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
    ]
  );

  const timeValue = useMemo<AudioTimeContextValue>(
    () => ({ currentTime, sleepTimerRemainingMs: sleepRemainingMs }),
    [currentTime, sleepRemainingMs]
  );

  return (
    <AudioContext.Provider value={value}>
      <AudioTimeContext.Provider value={timeValue}>
        {children}
      </AudioTimeContext.Provider>
    </AudioContext.Provider>
  );
}

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error('useAudio must be used within AudioProvider');
  return ctx;
}

/** قيم الزمن سريعة التغيّر (3-1) — للمشغّل المصغّر فقط. */
export function useAudioTime(): AudioTimeContextValue {
  const ctx = useContext(AudioTimeContext);
  if (!ctx) throw new Error('useAudioTime must be used within AudioProvider');
  return ctx;
}
