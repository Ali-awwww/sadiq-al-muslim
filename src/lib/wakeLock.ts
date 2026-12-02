/**
 * إبقاء الشاشة مضيئة أثناء القراءة/الاستماع (177، Wake Lock).
 *
 * يعمل navigator.wakeLock في WebView أندرويد منذ Chrome 84،
 * والسياق الآمن متوفر (server.androidScheme = "https").
 * القيود المبنية عليها:
 * - القفل يُحرَّر تلقائياً عند إخفاء الصفحة — يُعاد طلبه عند
 *   العودة للظهور (visibilitychange).
 * - قد يُرفَض (بطارية منخفضة، صفحة مخفية) — فشل صامت دائماً.
 * - يُبقي الشاشة مضيئة فقط ما دام التطبيق في المقدمة؛ لا علاقة
 *   له بالاستماع والشاشة مقفلة (وهناك لا يُراد أصلاً).
 * البديل الأصلي (@capawesome/capacitor-keep-awake) احتياطي فقط
 * إن فشل اختبار الهاتف — لا تُضاف التبعية استباقياً.
 */

export interface WakeLockSentinel {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface WakeLockNavigator {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinel>;
  };
}

/** هل يدعم هذا المتصفح/الغلاف Wake Lock؟ */
export function isWakeLockSupported(
  nav: WakeLockNavigator | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as WakeLockNavigator)
    : undefined
): boolean {
  return Boolean(nav?.wakeLock && typeof nav.wakeLock.request === 'function');
}

/**
 * يطلب قفل شاشة؛ يرجع الحارس أو null عند غياب الدعم أو الرفض.
 * لا يرمي أبداً — الفشل صامت حسب التصميم.
 */
export async function requestScreenWakeLock(
  nav: WakeLockNavigator | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as WakeLockNavigator)
    : undefined
): Promise<WakeLockSentinel | null> {
  if (!isWakeLockSupported(nav)) return null;
  try {
    return await nav!.wakeLock!.request('screen');
  } catch {
    return null;
  }
}

/** يحرّر قفلاً — صامت عند أي خطأ. */
export async function releaseWakeLock(
  sentinel: WakeLockSentinel | null
): Promise<void> {
  if (!sentinel) return;
  try {
    await sentinel.release();
  } catch {
    // تجاهل صامت.
  }
}
