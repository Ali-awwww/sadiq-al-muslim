import { cleanSurahName, toArabicDigits } from './arabic';

interface ShareAyahOptions {
  ayahText: string;
  surahName: string;
  ayahNumber: number;
  darkMode: boolean;
  /** رقم السورة إن توفر لدى المتصل — يدخل اسم الملف (3-13). */
  surahNumber?: number;
}

/**
 * نتيجة مشاركة صورة الآية الفعلية (الجولة ٤، 3-2): على الشاشات
 * أن تبني رسالتها على هذه النتيجة لا أن تدّعي «نُزّلت إلى جهازك»
 * دائماً. غياب دعم المشاركة داخل WebView الأصلي يُرمى خطأً
 * عربياً بدل نتيجة، لأن بديل <a download> لا يحفظ شيئاً هناك.
 */
export type ShareAyahResult = 'shared' | 'downloaded' | 'cancelled';

/** داخل WebView أندرويد الأصلي (Capacitor)؟ هناك لا يحفظ
 * `<a download>` شيئاً، فلا يُلجأ إليه ولا يُدّعى نجاحه. */
function isNativeWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const c = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  return Boolean(
    c && typeof c.isNativePlatform === 'function' && c.isNativePlatform()
  );
}

export function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    const width = ctx.measureText(candidate).width;
    if (width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function shareAyahAsImage({
  ayahText,
  surahName,
  ayahNumber,
  darkMode,
  surahNumber,
}: ShareAyahOptions): Promise<ShareAyahResult> {
  // خط الآيات المختار في الإعدادات ينشره App في متغير CSS
  // على الجذر — صورة المشاركة ترسم بالخط نفسه المعروض.
  const quranFontFamily =
    (typeof getComputedStyle === 'function' && document.documentElement
      ? getComputedStyle(document.documentElement)
          .getPropertyValue('--quran-font-family')
          .trim()
      : '') || '"KFGQPC HAFS Uthmanic Script", "Amiri Quran", serif';
  if (document.fonts) {
    // خط الآيات المحلي يجب أن يكون محمّلاً قبل القياس والرسم،
    // وإلا قيس النص ورُسم بخط بديل بمقاسات مختلفة.
    try {
      // التحميل بالعائلة الأولى وحدها: قائمة العائلات كاملة
      // ليست صيغة خط صالحة لـ FontFaceSet.load.
      await document.fonts.load(
        `56px ${quranFontFamily.split(',')[0].trim()}`
      );
    } catch {
      /* يبقى البديل في سلسلة الخط */
    }
    if (document.fonts.ready) {
      await document.fonts.ready;
    }
  }

  const width = 1080;
  const paddingX = 110;
  const maxTextWidth = width - paddingX * 2;

  const tempCanvas = document.createElement('canvas');
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) throw new Error('تعذر إنشاء بطاقة الصورة');

  const fontSize = ayahText.length > 260 ? 40 : ayahText.length > 140 ? 48 : 56;
  const lineHeight = Math.round(fontSize * 1.95);
  tempCtx.font = `${fontSize}px ${quranFontFamily}`;
  const lines = wrapArabicLines(tempCtx, ayahText, maxTextWidth);

  const headerHeight = 160;
  const footerHeight = 180;
  const textBlockHeight = lines.length * lineHeight;
  const height = Math.max(900, headerHeight + textBlockHeight + footerHeight + 160);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر تهيئة الرسم');

  const bg = darkMode ? '#000000' : '#ffffff';
  const fg = darkMode ? '#ffffff' : '#000000';
  const muted = darkMode ? '#a3a3a3' : '#525252';
  const border = darkMode ? '#262626' : '#e5e5e5';

  // Pure monochrome background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle double hairline frame
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, width - 96, height - 96);
  ctx.strokeRect(60, 60, width - 120, height - 120);

  // Top title
  ctx.fillStyle = muted;
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.font = '600 28px "Cairo", sans-serif';
  ctx.fillText('صديق المسلم', width / 2, 130);

  // Divider line
  ctx.strokeStyle = border;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 90, 160);
  ctx.lineTo(width / 2 + 90, 160);
  ctx.stroke();

  // Ayah text
  ctx.fillStyle = fg;
  ctx.font = `${fontSize}px ${quranFontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const startY = headerHeight + 80 + lineHeight / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineHeight);
  });

  // Surah & Ayah attribution
  const refY = height - 155;
  ctx.strokeStyle = border;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 120, refY - 45);
  ctx.lineTo(width / 2 + 120, refY - 45);
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = '600 30px "Cairo", sans-serif';
  // (الجولة ٣، 4-12) cleanSurahName تنزع «سُورَةُ» المشكّلة أيضاً
  // فلا «سورة سُورَةُ…» في الصورة ولا في نص المشاركة.
  const cleanSurah = `سورة ${cleanSurahName(surahName) || surahName}`;
  ctx.fillText(`${cleanSurah} · الآية ${toArabicDigits(ayahNumber)}`, width / 2, refY);

  return new Promise<ShareAyahResult>((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      try {
        if (!blob) {
          reject(new Error('فشل تصدير الصورة'));
          return;
        }
        // اسم الملف يحمل السورة والآية معاً (الجولة ٤، 3-13):
        // كان برقم الآية وحده فتتصادم آيات بنفس الرقم من سور
        // مختلفة وتكتب فوق بعضها. رقم السورة إن مرّره المتصل،
        // وإلا اسمها منظّفاً من التشكيل والرموز.
        const surahSlug =
          surahNumber !== undefined
            ? String(surahNumber)
            : cleanSurahName(surahName)
                .replace(/[\u064B-\u065F\u0670]/g, '')
                .replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '') || 'surah';
        const filename = `sadiq-ayah-${surahSlug}-${ayahNumber}.png`;
        const file = new File([blob], filename, { type: 'image/png' });

        if (
          typeof navigator !== 'undefined' &&
          navigator.canShare &&
          navigator.canShare({ files: [file] })
        ) {
          try {
            await navigator.share({
              title: 'آية من القرآن الكريم',
              text: `سورة ${cleanSurahName(surahName)} · الآية ${toArabicDigits(ayahNumber)}`,
              files: [file],
            });
            resolve('shared');
            return;
          } catch (err: any) {
            // (الجولة ٣، 3-15) إلغاء المستخدم للمشاركة لا ينزّل
            // الملف رغم إلغائه، ويُبلَّغ إلغاءً لا نجاحاً (3-2).
            if (err?.name === 'AbortError') {
              resolve('cancelled');
              return;
            }
            // فشل آخر: في المتصفح نرجع للتنزيل، وفي WebView
            // الأصلي لا بديل صادقاً فيُرمى أدناه.
          }
        }

        if (isNativeWebView()) {
          // <a download> لا يحفظ شيئاً في WebView أندرويد (3-2):
          // لا نطلقه ولا ندّعي «نُزّلت إلى جهازك» — خطأ عربي
          // صريح تعرضه الشاشة كما هو.
          reject(
            new Error(
              'مشاركة صورة الآية غير مدعومة على هذا الجهاز حالياً، فلم تُحفظ الصورة'
            )
          );
          return;
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        resolve('downloaded');
      } catch (err) {
        reject(err instanceof Error ? err : new Error('فشل تصدير الصورة'));
      }
    }, 'image/png');
  });
}
