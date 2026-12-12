import { useEffect, useRef, useState } from 'react';
import { isValidApkUrl } from '../lib/updateCheck';

/**
 * زر «تحديث» المشترك (159، 1.4.18) — يستخدمه App.tsx (بطاقة
 * التحديث عند الفتح) وSettingsView.tsx (قسم التحديثات) بدل
 * تكرار `window.open` بلا إرشاد في موضعين.
 *
 * عند الضغط: يفتح ملف APK ويُظهر إرشاداً قصيراً بخطوتي التثبيت.
 * لا نستطيع رصد بدء التنزيل نفسه، ولا كشف منع الفتح: window.open
 * مع noopener يرجع null بحكم المواصفة حتى لو فُتح الرابط فعلاً،
 * فلا ندّعي المنع. بدلاً من ذلك يظهر بعد مهلة قصيرة بديل بصياغة
 * شرطية («إن لم يبدأ التنزيل»): رابط المعرض + زر «إعادة المحاولة».
 * أثناء المهلة يُعطَّل الزر حتى لا يفتح ضغطٌ ثانٍ تنزيلاً ثانياً
 * بلا داعٍ؛ إعادة المحاولة بعدها قرار المستخدم إن لم يبدأ شيء.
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
  const [dismissed, setDismissed] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const startInstall = () => {
    // دفاع ثانٍ عند نقطة الفتح نفسها: رابط لا يجتاز تحقق
    // https/المضيف/المسار/.apk لا يُفتح أبداً، ويظهر البديل
    // (المعرض) بدلاً منه.
    if (!isValidApkUrl(apkUrl)) {
      setDismissed(false);
      setStarted(true);
      setShowFallback(true);
      return;
    }
    // قيمة الإرجاع لا تُقرأ: مع noopener ترجع null حتى عند نجاح
    // الفتح، فاعتبارها منعاً ادعاء كاذب (2-7).
    window.open(apkUrl, '_blank', 'noopener,noreferrer');
    setDismissed(false);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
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
        // التعطيل مرتبط بالمهلة وحدها (2-3): إخفاء الإرشاد قبل
        // انتهائها لا يعيد تفعيل الزر فيتيح تنزيلاً ثانياً.
        disabled={started && !showFallback}
        className={`${
          className ??
          'min-h-[44px] rounded-xl bg-black px-5 py-2.5 text-xs font-bold text-white dark:bg-white dark:text-black'
        } disabled:opacity-60`}
      >
        {children}
      </button>
      {!dismissed && started && (
        <span className="mt-2 block text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          افتح ملف التثبيت (APK) بعد تنزيله، واسمح عند الطلب بتثبيت
          التطبيقات من المتصفح الذي نزّله.
        </span>
      )}
      {!dismissed && showFallback && (
        <span className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-neutral-600 dark:text-neutral-400">
            إن لم يبدأ التنزيل، جرّب من المعرض أو أعد المحاولة:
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
