import { useCallback, useEffect, useState } from 'react';

/**
 * حدث يُطلق عند فشل حفظ قيمة في localStorage (الجولة ٢، 3-36) —
 * كان الفشل يُبتلع بصمت فتُظهر الواجهة القيمة كأنها حُفظت وتضيع
 * عند إعادة الفتح. App يستمع ويعرض إشعاراً للمستخدم.
 */
export const STORAGE_SAVE_FAILED_EVENT = 'sadiq:storage-save-failed';

/** كبح التكرار: إشعار واحد كل ٣٠ ثانية كحد أقصى مهما تكرر الفشل. */
let lastSaveFailedNotifiedAt = 0;

function notifyStorageSaveFailed(): void {
  const now = Date.now();
  if (now - lastSaveFailedNotifiedAt < 30_000) return;
  lastSaveFailedNotifiedAt = now;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORAGE_SAVE_FAILED_EVENT));
  }
}

export function useLocalStorage<T>(key: string, initialValue: T): [T, (value: T | ((prev: T) => T)) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = localStorage.getItem(key);
      return item ? (JSON.parse(item) as T) : initialValue;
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
      if (e.key === key && e.newValue !== null) {
        try {
          setStoredValue(JSON.parse(e.newValue) as T);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [key]);

  return [storedValue, setValue];
}
