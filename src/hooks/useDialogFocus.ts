import { useEffect, useRef, type RefObject } from 'react';

/**
 * إدارة تركيز النوافذ (الجولة ٣، بند 4-1) — عقد مشترك لكل نوافذ
 * التطبيق: يُربط الـref المرجَع بعنصر النافذة (role="dialog")،
 * وعند الفتح ينتقل التركيز لأول عنصر قابل للتركيز داخلها (أو
 * للحاوية نفسها إن لم يوجد)، وEscape يستدعي onClose، وTab محبوس
 * داخل الحاوية (يلفّ من الأخير للأول وبالعكس)، وعند الإغلاق أو
 * فك التركيب يعود التركيز للعنصر الذي كان مركّزاً قبل الفتح.
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function useDialogFocus<T extends HTMLElement = HTMLDivElement>(
  open: boolean,
  onClose: () => void
): RefObject<T | null> {
  const containerRef = useRef<T | null>(null);
  // أحدث onClose دون إعادة تشغيل الأثر (إعادة التشغيل كانت ستسرق
  // التركيز وتعيد التقاط «السابق» من داخل النافذة نفسها).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const container = containerRef.current;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const getFocusable = (): HTMLElement[] =>
      container
        ? Array.from(
            container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
          )
        : [];

    if (container) {
      const first = getFocusable()[0];
      if (first) {
        first.focus();
      } else {
        // الحاوية نفسها هدف التركيز الاحتياطي — تحتاج tabIndex=-1
        // لتصبح قابلة للتركيز برمجياً دون دخول تسلسل Tab.
        if (!container.hasAttribute('tabindex')) container.tabIndex = -1;
        container.focus();
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !container) return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && container.contains(active);
      if (event.shiftKey) {
        if (!inside || active === first || active === container) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      // إعادة التركيز لما قبل الفتح إن كان ما يزال في الصفحة.
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [open]);

  return containerRef;
}
