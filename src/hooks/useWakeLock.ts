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
 */
export function useWakeLock(active: boolean): void {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (!active) return;
    if (!isWakeLockSupported()) return;
    let cancelled = false;

    const acquire = async () => {
      if (cancelled || !activeRef.current) return;
      if (document.visibilityState !== 'visible') return;
      await releaseWakeLock(sentinelRef.current);
      sentinelRef.current = await requestScreenWakeLock();
    };

    void acquire();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseWakeLock(sentinelRef.current);
      sentinelRef.current = null;
    };
  }, [active]);
}
