import {
  BookOpen,
  BookOpenText,
  CheckCircle2,
  Headphones,
  Settings,
  Sunrise,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { AppTab } from '../types/quran';

interface BottomTabBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: Array<{ id: AppTab; label: string; icon: typeof BookOpen }> = [
  { id: 'mushaf', label: 'المصحف', icon: BookOpen },
  { id: 'daily', label: 'يومي', icon: Sunrise },
  { id: 'reciters', label: 'القرّاء', icon: Headphones },
  { id: 'understanding', label: 'التفسير', icon: BookOpenText },
  { id: 'khatma', label: 'الختمة', icon: CheckCircle2 },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
];

export function BottomTabBar({ activeTab, onSelectTab }: BottomTabBarProps) {
  // الارتفاع الفعلي يُنشر في --sadiq-tabbar-height (3-7) فلا
  // تنكسر إزاحات المشغّل/المحتوى عند كبر خط النظام ولفّ
  // التسميات. لا يُصفَّر عند الإخفاء (وضع المصحف الغامر):
  // المشغّل يبقى فوق موضع الشريط كما كان.
  const navRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const publish = () =>
      document.documentElement.style.setProperty(
        '--sadiq-tabbar-height',
        `${el.offsetHeight}px`
      );
    publish();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <nav
      ref={navRef}
      aria-label="التنقل الرئيسي"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-neutral-200 bg-white/95 backdrop-blur-md dark:border-neutral-800 dark:bg-black/95 pb-safe"
    >
      <div className="px-safe-inline mx-auto grid min-h-15 max-w-4xl grid-cols-6 items-center">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-2 focus-visible:outline-black dark:focus-visible:outline-white ${
                isActive
                  ? 'text-black dark:text-white font-bold'
                  : 'text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white font-medium'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={isActive ? 2.4 : 1.7} />
              <span className="max-w-full text-center text-[0.625rem] leading-tight sm:text-[0.6875rem]">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
