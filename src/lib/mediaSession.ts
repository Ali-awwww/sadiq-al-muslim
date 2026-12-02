/**
 * تحكم الوسائط النظامي (MediaSession): عنوان السورة والقارئ + أزرار
 * تشغيل/إيقاف/سابق/تالٍ + شريط موضع — تظهر في شاشة القفل وشريط
 * إشعارات أندرويد عبر WebView (Chrome) دون أي إضافة أصلية.
 *
 * دوال خالصة من React حتى تُختبر بوحدة vitest؛ كل دالة لا تفعل شيئاً
 * بصمت عندما لا يدعم المتصفح/المنصة MediaSession.
 *
 * ما لا يغطيه هذا الملف: خدمة أمامية (foreground service) تُبقي
 * التشغيل حياً إن أزاح النظام التطبيق من الذاكرة — تحتاج إضافة
 * Capacitor أصلية غير موجودة في المشروع (لا @capacitor-community/media
 * ولا كود أصلي مخصص). بقاء التشغيل بعد التصغير يعتمد كما قبل على
 * سلوك WebView. الإثبات على الهاتف (قفل + تصغير + إزاحة) معلَّق على علي.
 */

export interface MediaSessionTrackInfo {
  /** اسم السورة، مثل «سورة البقرة». */
  title: string;
  /** اسم القارئ. */
  artist: string;
  /** اسم التطبيق — «صديق المسلم». */
  album: string;
}

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onPreviousTrack: () => void;
  onNextTrack: () => void;
  onSeekTo: (seconds: number) => void;
}

export type MediaSessionPlaybackState = 'none' | 'paused' | 'playing';

function getMediaSession(): MediaSession | null {
  if (typeof navigator === 'undefined') return null;
  const ms = (navigator as Navigator).mediaSession;
  return ms ?? null;
}

export function isMediaSessionSupported(): boolean {
  return getMediaSession() !== null;
}

/** يضبط بيانات الوسائط المعروضة نظامياً، أو null لمسحها. */
export function setMediaSessionMetadata(
  info: MediaSessionTrackInfo | null
): void {
  const ms = getMediaSession();
  if (!ms) return;
  try {
    if (info === null) {
      ms.metadata = null;
      return;
    }
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: info.title,
        artist: info.artist,
        album: info.album,
      });
    } else {
      // بيئة بلا مُنشئ MediaMetadata (اختبارات): عيّن كائناً عادياً.
      ms.metadata = {
        title: info.title,
        artist: info.artist,
        album: info.album,
      } as MediaMetadata;
    }
  } catch {
    // منصة ترفض البيانات: تجاهل بصمت ولا توقف التشغيل.
  }
}

/** يسجّل معالجات أزرار الوسائط النظامية (سماعات بلوتوث/شاشة قفل). */
export function setMediaSessionHandlers(handlers: MediaSessionHandlers): void {
  const ms = getMediaSession();
  if (!ms) return;
  try {
    ms.setActionHandler('play', () => handlers.onPlay());
    ms.setActionHandler('pause', () => handlers.onPause());
    ms.setActionHandler('previoustrack', () => handlers.onPreviousTrack());
    ms.setActionHandler('nexttrack', () => handlers.onNextTrack());
    ms.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        handlers.onSeekTo(details.seekTime);
      }
    });
  } catch {
    // منصة ترفض بعض الإجراءات: تجاهل بصمت.
  }
}

/** يمسح معالجات أزرار الوسائط النظامية. */
export function clearMediaSessionHandlers(): void {
  const ms = getMediaSession();
  if (!ms) return;
  try {
    for (const action of [
      'play',
      'pause',
      'previoustrack',
      'nexttrack',
      'seekto',
    ] as const) {
      ms.setActionHandler(action, null);
    }
  } catch {
    // تجاهل بصمت.
  }
}

/** حالة التشغيل المعروضة نظامياً (أيقونة تشغيل/إيقاف في الإشعار). */
export function setMediaSessionPlaybackState(
  state: MediaSessionPlaybackState
): void {
  const ms = getMediaSession();
  if (!ms) return;
  try {
    ms.playbackState = state;
  } catch {
    // تجاهل بصمت.
  }
}

// آخر موضع أُرسل — شريط الموضع يُحدَّث مرة في الثانية كحد أقصى
// (timeupdate يطلق ~4 مرات في الثانية؛ التحديث المتكرر بلا داعٍ
// يضغط جسر WebView↔النظام).
let lastPositionSent: {
  duration: number;
  position: number;
  rate: number;
} | null = null;

/** يحدّث شريط موضع الوسائط النظامي (يُخنق إلى تغيير ≥ ثانية واحدة). */
export function updateMediaSessionPosition(params: {
  durationSeconds: number;
  positionSeconds: number;
  playbackRate: number;
}): void {
  const ms = getMediaSession();
  if (!ms) return;
  const duration = params.durationSeconds;
  const position = Math.max(0, params.positionSeconds);
  const rate = params.playbackRate;
  if (!Number.isFinite(duration) || duration <= 0) return;
  if (
    lastPositionSent &&
    lastPositionSent.duration === duration &&
    lastPositionSent.rate === rate &&
    Math.abs(position - lastPositionSent.position) < 1
  ) {
    return;
  }
  try {
    ms.setPositionState({
      duration,
      position: Math.min(position, duration),
      playbackRate: rate,
    });
    lastPositionSent = { duration, position, rate };
  } catch {
    // بلا بيانات وصفية بعد (setPositionState يرمي): تجاهل بصمت.
  }
}

/** يمسح كل حالة MediaSession (عند إيقاف المشغل). */
export function clearMediaSession(): void {
  clearMediaSessionHandlers();
  setMediaSessionMetadata(null);
  setMediaSessionPlaybackState('none');
  lastPositionSent = null;
}

/** يعيد ضبط خنق الموضع (للاختبارات فقط). */
export function __resetMediaSessionPositionThrottle(): void {
  lastPositionSent = null;
}
