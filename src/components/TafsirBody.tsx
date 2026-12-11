import { Copy, Loader2, Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toArabicDigits } from '../lib/arabic';
import {
  copyTextToClipboard,
  formatTafsirHtml,
  resolveTafsirFontSize,
  TAFSIR_FONT_SIZE_MAX,
  TAFSIR_FONT_SIZE_MIN,
} from '../lib/tafsirDisplay';

/**
 * جسم التفسير المعروض (تحسين العرض 2026-12-11): خط قراءة نسخي
 * (Amiri مضمّن محلياً) بحجم يتحكم به المستخدم، فقرات مهيكلة،
 * اقتباسات قرآنية بخط المصحف — في شاشة التفسير وورقة الآية
 * معاً حتى لا يختلف العرض بين موضعين. الترجمة الإنجليزية
 * باتجاهها وخطها اللاتيني المناسب.
 */
export function TafsirBody({
  content,
  isHtml,
  ayahText,
  fontSizePx,
}: {
  /** نص التفسير الخام من المصدر (HTML) أو نص الترجمة العادي. */
  content: string;
  isHtml: boolean;
  /** نص الآية المعروضة عثمانياً — لحذف تكرارها الافتتاحي وحده. */
  ayahText?: string;
  fontSizePx: number;
}) {
  const html = useMemo(
    () => (isHtml ? formatTafsirHtml(content, ayahText) : ''),
    [content, isHtml, ayahText]
  );
  const size = resolveTafsirFontSize(fontSizePx);

  if (!isHtml) {
    const paragraphs = content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    return (
      <div
        dir="ltr"
        lang="en"
        className="tafsir-body-en text-neutral-800 dark:text-neutral-200"
        style={{ fontSize: size }}
      >
        {(paragraphs.length > 0 ? paragraphs : [content]).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="tafsir-body text-neutral-900 dark:text-neutral-100"
      style={{ fontSize: size }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * حجم خط التفسير: مضبوط من الإعدادات إن مرّره الأب (يُحفظ
 * ويشمله النسخ الاحتياطي)، وإلا حالة محلية — حتى يعمل المكوّن
 * في الاختبارات والمواضع بلا تمرير.
 */
export function useTafsirFontSize(
  value: number | undefined,
  onChange: ((size: number) => void) | undefined
): [number, (size: number) => void] {
  const [local, setLocal] = useState(() => resolveTafsirFontSize(value));
  const size = value === undefined ? local : resolveTafsirFontSize(value);
  const setSize = (next: number) => {
    const resolved = resolveTafsirFontSize(next);
    if (onChange) onChange(resolved);
    else setLocal(resolved);
  };
  return [size, setSize];
}

/** أزرار +/− لحجم خط التفسير مع إعلان القيمة لقارئ الشاشة. */
export function TafsirFontSizeControls({
  value,
  onChange,
}: {
  value: number;
  onChange: (size: number) => void;
}) {
  const size = resolveTafsirFontSize(value);
  const buttonClass =
    'flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-neutral-300 text-neutral-700 hover:bg-neutral-200/70 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800';
  return (
    <div
      role="group"
      aria-label="حجم خط التفسير"
      className="flex items-center gap-1.5"
    >
      <button
        type="button"
        aria-label="تصغير خط التفسير"
        disabled={size <= TAFSIR_FONT_SIZE_MIN}
        onClick={() => onChange(size - 1)}
        className={buttonClass}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span
        aria-live="polite"
        className="min-w-8 text-center text-xs font-bold tabular-nums text-neutral-600 dark:text-neutral-300"
      >
        {toArabicDigits(size)}
      </span>
      <button
        type="button"
        aria-label="تكبير خط التفسير"
        disabled={size >= TAFSIR_FONT_SIZE_MAX}
        onClick={() => onChange(size + 1)}
        className={buttonClass}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

/** زر نسخ نص التفسير الكامل — الرسالة بحسب النتيجة الفعلية. */
export function TafsirCopyButton({
  getText,
  onFeedback,
  label = 'نسخ التفسير',
}: {
  getText: () => string;
  onFeedback: (message: string) => void;
  label?: string;
}) {
  const [copying, setCopying] = useState(false);
  return (
    <button
      type="button"
      disabled={copying}
      aria-label={label}
      onClick={() => {
        setCopying(true);
        void copyTextToClipboard(getText())
          .then((ok) =>
            onFeedback(
              ok
                ? 'نُسخ نص التفسير كاملاً.'
                : 'تعذّر نسخ نص التفسير على هذا الجهاز.'
            )
          )
          .finally(() => setCopying(false));
      }}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-200/70 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
    >
      {copying ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Copy className="h-4 w-4" />
      )}
      <span>{label}</span>
    </button>
  );
}
