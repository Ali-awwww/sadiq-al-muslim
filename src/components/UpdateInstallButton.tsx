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
  children = 'تحديث التطبيق',
  className,
  wrapperClassName,
}: UpdateInstallButtonProps) {
  const [started, setStarted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const startInstall = () => {
    const opened = window.open(apkUrl, '_blank', 'noopener,noreferrer');
    setDismissed(false);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    if (opened === null) {
      // مُنع الفتح (F-U1): رسالة واحدة صادقة، بلا «سيُنزَّل…».
      setStarted(false);
      setBlocked(true);
      setShowFallback(true);
      return;
    }
    setBlocked(false);
    setStarted(true);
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
      {!dismissed && started && (
        <span className="mt-2 block text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          سيُنزَّل ملف التثبيت (APK) — افتحه، واسمح عند الطلب بتثبيت
          التطبيقات من المتصفح الذي نزّله.
        </span>
      )}
      {!dismissed && showFallback && (
        <span className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-neutral-600 dark:text-neutral-400">
            {blocked
              ? 'مُنع فتح رابط التنزيل. جرّب من المعرض أو أعد المحاولة:'
              : 'إن لم يبدأ التنزيل، جرّب من المعرض:'}
          </span>
          <a
            href={SHOWCASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-black underline dark:text-white"
          >
            معرض تطبيقاتنا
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
      {!dismissed && (started || showFallback) && (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="إخفاء إرشاد التحديث"
          className="mt-1 min-h-[40px] rounded-xl px-2 text-xs font-semibold text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
        >
          إخفاء
        </button>
      )}
    </span>
  );
}
