import { Pause, Play } from 'lucide-react';
import { cleanSurahName } from '../lib/arabic';

/**
 * زر «استمع» المباشر (1.4.16): يشغّل السورة الحالية بالقارئ الافتراضي
 * (المنشاوي افتراضياً) عبر المعالج الواحد `handlePlayPageSurah` في
 * MushafReader — بلا محرك تشغيل ثانٍ، وبلا مساس بقسم القرّاء.
 *
 * يُستخدم في مكان واحد فقط: الشريط العلوي في MushafReader (وضع
 * الصورة). أثناء تلاوة هذه السورة يتحول إلى «إيقاف مؤقت».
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
        // cleanSurahName تنزع بادئة «سُورَةُ» المشكّلة من اسم
        // المصدر حتى لا تظهر «سورة سُورَةُ…» (4-12).
        isPlaying
          ? `إيقاف مؤقت لتلاوة سورة ${cleanSurahName(surahName)}`
          : `استمع إلى سورة ${cleanSurahName(surahName)}`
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
