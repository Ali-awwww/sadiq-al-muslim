import { useEffect, useRef } from 'react';
import {
  isWakeLockSupported,
  releaseWakeLock,
  requestScreenWakeLock,
  type WakeLockSentinel,
} from '../lib/wakeLock';

/**
 * يبقي الشاشة مضيئة ما دام `active` صحيحاً والصفحة ظاهرة (177).
 * يعيد طلب القفل عند العودة للظهور (visibilitychange) لأن النظام
 * يحرّره تلقائياً عند الإخفاء. فشل صامت دائماً — لا يوقف القراءة.
 *
 * الجولة ٣ (3-8): سباق الاكتساب — مغادرة التبويب/إلغاء التفعيل
 * أثناء انتظار request كان يثبّت الحارس بعد التنظيف فتبقى الشاشة
 * مضيئة، وطلبان متزامنان كانا يتركان حارساً لا يُحرَّر أبداً.
 * الآن كل طلب يحمل رقم تسلسل؛ من يصل بعد إلغائه أو بعد طلب أحدث
 * يُحرَّر فوراً ولا يُخزَّن، فلا يعيش أكثر من حارس واحد مخزَّن.
 */
export function useWakeLock(active: boolean): void {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  /** رقم أحدث طلب/تنظيف — أي طلب برقم أقدم صار مهملاً. */
  const requestSeqRef = useRef(0);

  useEffect(() => {
    if (!active) return;
    if (!isWakeLockSupported()) return;
    let cancelled = false;

    const acquire = async () => {
      if (cancelled || !activeRef.current) return;
      if (document.visibilityState !== 'visible') return;
      const seq = ++requestSeqRef.current;
      const sentinel = await requestScreenWakeLock();
      if (!sentinel) return;
      // أُلغي الأثر أو سبقه طلب أحدث أثناء الانتظار: حرّر الزائد
      // بدل تثبيته بعد التنظيف (تسرب الشاشة المضيئة).
      if (
        cancelled ||
        seq !== requestSeqRef.current ||
        !activeRef.current ||
        document.visibilityState !== 'visible'
      ) {
        void releaseWakeLock(sentinel);
        return;
      }
      const previous = sentinelRef.current;
      sentinelRef.current = sentinel;
      // النظام حرّر الحارس بنفسه (إخفاء/بطارية): انسَ المرجع حتى
      // لا نظن أن القفل ما زال قائماً.
      sentinel.addEventListener?.('release', () => {
        if (sentinelRef.current === sentinel) sentinelRef.current = null;
      });
      if (previous && previous !== sentinel) {
        void releaseWakeLock(previous);
      }
    };

    void acquire();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      // أي طلب ما زال منتظراً صار مهملاً وسيحرّر نفسه عند وصوله.
      requestSeqRef.current += 1;
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseWakeLock(sentinelRef.current);
      sentinelRef.current = null;
    };
  }, [active]);
}
