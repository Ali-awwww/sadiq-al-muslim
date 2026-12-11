import { Pause, Play } from 'lucide-react';

/**
 * زر «استمع» المباشر (1.4.16): يشغّل السورة الحالية بالقارئ الافتراضي
 * (المنشاوي افتراضياً) عبر المعالج الواحد `handlePlayPageSurah` في
 * MushafReader — بلا محرك تشغيل ثانٍ، وبلا مساس بقسم القرّاء.
 *
 * يُستخدم في مكانين بالمعالج نفسه: شريط أدوات صفحة المصحف (وضع
 * الصورة) وترويسة السورة (الوضع النصي). أثناء تلاوة هذه السورة يتحول
 * إلى «إيقاف مؤقت» (سلوك بلاطة «استمع من هذه الصفحة» نفسه في القائمة).
 */
interface ListenButtonProps {
  surahName: string;
  /** اسم القارئ الافتراضي الحالي، أو null إن لم تُحمَّل القائمة بعد. */
  reciterName: string | null;
  /** هل تُرتَّل هذه السورة الآن؟ */
  isPlaying: boolean;
  onListen: () => void;
}

export function ListenButton({ surahName, reciterName, isPlaying, onListen }: ListenButtonProps) {
  return (
    <button
      type="button"
      onClick={onListen}
      aria-label={
        isPlaying
          ? `إيقاف مؤقت لتلاوة سورة ${surahName}`
          : `استمع إلى سورة ${surahName}`
      }
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-black px-3.5 py-1.5 text-xs font-bold text-white transition-transform active:scale-95 dark:bg-white dark:text-black"
    >
      {isPlaying ? (
        <Pause className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <Play className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>{isPlaying ? 'إيقاف مؤقت' : 'استمع'}</span>
      <span className="text-xs font-medium opacity-70">
        · بصوت {reciterName ?? 'القارئ الافتراضي'}
      </span>
    </button>
  );
}
