import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * إدارة تركيز النوافذ (الجولة ٣، بند 4-1؛ الجولة ٤، بنود 2-2
 * و2-4 و2-5 و2-6) — عقد مشترك لكل نوافذ التطبيق: يُربط الـref
 * المرجَع بعنصر النافذة (role="dialog")، وعند الفتح ينتقل التركيز
 * للحاوية نفسها فيُعلَن عنوان النافذة (aria-label) لا زر «إغلاق»
 * (2-6) — إلا إن كان أول عنصر قابل للتركيز حقل إدخال فهو مقصد
 * الفتح (بحث/منزلق) فيُركَّز هو. وفي التأكيدات المدمّرة يُمرَّر
 * initialFocus:'safe' مع وسم زر الإلغاء بـdata-dialog-safe فيقع
 * التركيز عليه لا على زر الفعل المدمّر (2-2). وEscape يغلق النافذة
 * الأعلى فقط عبر مكدّس نوافذ (2-4)، وTab محبوس داخل الأعلى
 * (يلفّ من الأخير للأول وبالعكس)، وعند الإغلاق يعود التركيز
 * للعنصر الذي كان مركّزاً قبل الفتح. ومن لا يجوز أن ينهيه Escape
 * نهائياً (معالج الإعداد الأولي، 2-5) يمرّر closeOnEscape:false
 * فيبقى Escape لإغلاق القوائم المنسدلة الأصلية داخل النافذة.
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface DialogFocusOptions {
  /**
   * 'container' (الافتراضي): الحاوية/العنوان أولاً، وإن كان أول
   * عنصر حقلاً يُركَّز الحقل. 'safe': العنصر الموسوم
   * data-dialog-safe (زر الإلغاء في التأكيدات المدمّرة) وإلا
   * الحاوية. 'first': أول عنصر قابل للتركيز كما كان قبل الجولة ٤.
   */
  initialFocus?: 'container' | 'safe' | 'first';
  /** false: Escape لا يغلق هذه النافذة (2-5). الافتراضي true. */
  closeOnEscape?: boolean;
}

interface DialogStackEntry {
  container: HTMLElement | null;
}

/** مكدّس النوافذ المفتوحة بترتيب فتحها — الأعلى آخر عنصر (2-4). */
const dialogStack: DialogStackEntry[] = [];

const isVisiblyFocusable = (el: HTMLElement): boolean => {
  if (el.closest('[hidden], [aria-hidden="true"]')) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
};

export function useDialogFocus<T extends HTMLElement = HTMLDivElement>(
  open: boolean,
  onClose: () => void,
  options?: DialogFocusOptions
): RefObject<T | null> {
  const containerRef = useRef<T | null>(null);
  // أحدث onClose دون إعادة تشغيل الأثر (إعادة التشغيل كانت ستسرق
  // التركيز وتعيد التقاط «السابق» من داخل النافذة نفسها).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // أثر تخطيط لا أثر عادي: التركيز ينتقل قبل رسم النافذة، فلا
  // نافذة مرسومة لحظةً بتركيز على زر مدمّر أو على فاتحها خلفها
  // (حوار يفتح غير متزامن كاستيراد النسخة كان يسبق الأثر العادي).
  useLayoutEffect(() => {
    if (!open) return;
    const container = containerRef.current;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const entry: DialogStackEntry = { container };
    dialogStack.push(entry);
    const isTop = () => dialogStack[dialogStack.length - 1] === entry;

    const getFocusable = (): HTMLElement[] =>
      container
        ? Array.from(
            container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
          ).filter(isVisiblyFocusable)
        : [];

    const focusContainer = () => {
      if (!container) return;
      // الحاوية هدف تركيز برمجي — تحتاج tabIndex=-1 لتصبح قابلة
      // للتركيز دون دخول تسلسل Tab.
      if (!container.hasAttribute('tabindex')) container.tabIndex = -1;
      container.focus();
    };

    if (container) {
      const mode = optionsRef.current?.initialFocus ?? 'container';
      const focusable = getFocusable();
      const first = focusable[0];
      if (mode === 'safe') {
        // التأكيد المدمّر (2-2): زر الأمان/الإلغاء أولاً أبداً لا
        // زر «نعم» — وإن غاب الوسم فالحاوية، لا أول عنصر.
        const safe = container.querySelector<HTMLElement>(
          '[data-dialog-safe]'
        );
        if (safe && isVisiblyFocusable(safe)) safe.focus();
        else focusContainer();
      } else if (
        mode === 'first' ||
        (first &&
          (first.tagName === 'INPUT' ||
            first.tagName === 'SELECT' ||
            first.tagName === 'TEXTAREA'))
      ) {
        // حقل الإدخال مقصد الفتح (بحث/منزلق) فيُركَّز مباشرة؛
        // غيره (زر إغلاق مثلاً) لا يُعلَن قبل عنوان النافذة (2-6).
        if (first) first.focus();
        else focusContainer();
      } else {
        focusContainer();
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      // نافذة ليست الأعلى لا تستجيب إطلاقاً: Escape واحد يغلق
      // الأعلى فقط، وحبس Tab للأعلى وحده (2-4).
      if (!isTop()) return;
      if (event.key === 'Escape') {
        // 2-5: نافذة لا ينهيها Escape — لا منع للسلوك الأصلي حتى
        // تغلق القائمة المنسدلة المفتوحة داخلها وحدها.
        if (optionsRef.current?.closeOnEscape === false) return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !container) return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        focusContainer();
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
      // التركيز على الحاوية وTab للأمام: التسلسل الطبيعي ينقله
      // لأول عنصر داخلها، فلا تدخّل.
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const wasTop = isTop();
      const idx = dialogStack.indexOf(entry);
      if (idx !== -1) dialogStack.splice(idx, 1);
      // إعادة التركيز لما قبل الفتح إن كان ما يزال في الصفحة —
      // لكن إغلاق نافذة سفلية برمجياً والأعلى مفتوحة لا يسرق
      // التركيز من الأعلى.
      const active = document.activeElement;
      const focusInsideClosed =
        active instanceof Node && container?.contains(active);
      if (!wasTop && !focusInsideClosed && active !== document.body) return;
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus();
      } else {
        // فاتح النافذة أُزيل من الصفحة: التركيز لحاوية النافذة
        // الأعلى الباقية بدل بقائه على body بلا سياق.
        const nextTop = dialogStack[dialogStack.length - 1];
        const nextContainer = nextTop?.container;
        if (nextContainer?.isConnected) {
          if (!nextContainer.hasAttribute('tabindex'))
            nextContainer.tabIndex = -1;
          nextContainer.focus();
        }
      }
    };
  }, [open]);

  return containerRef;
}
