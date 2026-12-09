import { useEffect, useRef, useState } from 'react';

/**
 * زر «تحديث» المشترك (159، 1.4.18) — يستخدمه App.tsx (بطاقة
 * التحديث عند الفتح) وSettingsView.tsx (قسم التحديثات) بدل
 * تكرار `window.open` بلا إرشاد في موضعين.
 *
 * عند الضغط: يفتح ملف APK ويُظهر إرشاداً قصيراً بخطوتي التثبيت.
 * إن لم يبدأ التنزيل خلال ثوانٍ (أو مُنع الفتح أصلاً — window.open
 * يرجع null) يظهر بديل: رابط المعرض + زر «إعادة المحاولة».
 * لا نستطيع رصد بدء التنزيل نفسه من المتصفح، فالبديل يظهر بعد
 * مهلة قصيرة ليعطي المستخدم مخرجاً إن لم يظهر ملف التنزيل.
 */
export const UPDATE_FALLBACK_DELAY_MS = 6000;
export const SHOWCASE_URL = 'https://apps-showcase.pages.dev';

interface UpdateInstallButtonProps {
  apkUrl: string;
  /** محتوى الزر — «تحديث» افتراضياً. */
  children?: React.ReactNode;
  className?: string;
  /** صنف الغلاف (مثلاً flex-1 في بطاقة App.tsx). */
  wrapperClassName?: string;
}

export function UpdateInstallButton({
  apkUrl,
  children = 'تحديث',
  className,
  wrapperClassName,
}: UpdateInstallButtonProps) {
  const [started, setStarted] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const startInstall = () => {
    const opened = window.open(apkUrl, '_blank', 'noopener,noreferrer');
    setStarted(true);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    if (opened === null) {
      // مُنع الفتح: البديل فوراً، لا انتظار.
      setShowFallback(true);
      return;
    }
    setShowFallback(false);
    timerRef.current = setTimeout(() => {
      setShowFallback(true);
    }, UPDATE_FALLBACK_DELAY_MS);
  };

  return (
    <span className={`block ${wrapperClassName ?? ''}`}>
      <button
        type="button"
        onClick={startInstall}
        className={
          className ??
          'min-h-[44px] rounded-xl bg-black px-5 py-2.5 text-xs font-bold text-white dark:bg-white dark:text-black'
        }
      >
        {children}
      </button>
      {started && (
        <span className="mt-2 block text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          سيُنزَّل ملف APK — افتحه ثم اسمح بالتثبيت من هذا المصدر.
        </span>
      )}
      {showFallback && (
        <span className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-neutral-600 dark:text-neutral-400">
            لم يبدأ التنزيل؟ جرّب من المعرض:
          </span>
          <a
            href={SHOWCASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-black underline dark:text-white"
          >
            فتح صفحة التطبيقات في المعرض
          </a>
          <button
            type="button"
            onClick={startInstall}
            className="min-h-[40px] rounded-xl border border-neutral-300 px-3 text-xs font-bold text-black dark:border-neutral-700 dark:text-white"
          >
            إعادة المحاولة
          </button>
        </span>
      )}
    </span>
  );
}
