import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * حدث يُطلق عند فشل حفظ قيمة في localStorage (الجولة ٢، 3-36) —
 * كان الفشل يُبتلع بصمت فتُظهر الواجهة القيمة كأنها حُفظت وتضيع
 * عند إعادة الفتح. App يستمع ويعرض إشعاراً للمستخدم.
 */
export const STORAGE_SAVE_FAILED_EVENT = 'sadiq:storage-save-failed';

/** كبح التكرار: إشعار واحد كل ٣٠ ثانية كحد أقصى مهما تكرر الفشل. */
let lastSaveFailedNotifiedAt = 0;

/**
 * يُعلم المستخدم أن حفظاً في localStorage فشل (الجولة ٣، 2-1):
 * مصدّرة ليستدعيها أصحاب الكتابات المباشرة خارج الخطاف (سرعة
 * التشغيل، مؤقت النوم، التكرار، الاستئناف…) بدل ابتلاع الفشل.
 * مكبوحة: إشعار واحد كل ٣٠ ثانية كحد أقصى.
 */
export function notifyStorageSaveFailed(): void {
  const now = Date.now();
  if (now - lastSaveFailedNotifiedAt < 30_000) return;
  lastSaveFailedNotifiedAt = now;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORAGE_SAVE_FAILED_EVENT));
  }
}

/** كائن عادي (ليس مصفوفة ولا null) — قابل للدمج مع الافتراضي. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * يتحقق من قيمة مقروءة من التخزين (الجولة ٣، 3-10): JSON صالح
 * نحوياً لا يعني شكلاً صالحاً — قيمة ليست مصفوفة/كائناً بالحقول
 * المتوقعة كانت تُسقط المستهلكين عند كل فتح. إن كان الافتراضي
 * والمقروء كائنين عاديين دُمجا (الافتراضي أساساً) حتى لا تضيع
 * حقول أُضيفت في إصدار أحدث، ثم يُتحقق من الناتج بـ isValid إن
 * وُجدت؛ فشل التحقق (أو رميه) يرجع بالافتراضي.
 */
function resolveStoredValue<T>(
  parsed: unknown,
  initialValue: T,
  isValid?: (value: unknown) => boolean
): T {
  const candidate: unknown =
    isPlainObject(parsed) && isPlainObject(initialValue)
      ? { ...initialValue, ...parsed }
      : parsed;
  if (isValid) {
    let ok = false;
    try {
      ok = isValid(candidate);
    } catch {
      ok = false;
    }
    if (!ok) return initialValue;
  }
  return candidate as T;
}

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  isValid?: (value: unknown) => boolean
): [T, (value: T | ((prev: T) => T)) => void] {
  // أحدث افتراضي/محقّق لحدث storage دون إعادة اشتراك عند كل رسم.
  const initialRef = useRef(initialValue);
  initialRef.current = initialValue;
  const isValidRef = useRef(isValid);
  isValidRef.current = isValid;

  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = localStorage.getItem(key);
      return item
        ? resolveStoredValue(JSON.parse(item) as unknown, initialValue, isValid)
        : initialValue;
    } catch {
      return initialValue;
    }
  });

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      setStoredValue((prev) => {
        const next = value instanceof Function ? value(prev) : value;
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // امتلاء التخزين أو رفضه: لا يُبتلع بصمت (3-36).
          notifyStorageSaveFailed();
        }
        return next;
      });
    },
    [key]
  );

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== key) return;
      if (e.newValue === null) {
        // حُذف المفتاح في تبويب آخر: العودة للافتراضي.
        setStoredValue(initialRef.current);
        return;
      }
      try {
        setStoredValue(
          resolveStoredValue(
            JSON.parse(e.newValue) as unknown,
            initialRef.current,
            isValidRef.current
          )
        );
      } catch {
        // قيمة تالفة من تبويب آخر: الافتراضي بدل إبقاء حالة قديمة
        // لا تطابق التخزين (3-10).
        setStoredValue(initialRef.current);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [key]);

  return [storedValue, setValue];
}
