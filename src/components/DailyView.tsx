import { useState } from 'react';
import { AdhkarSection } from './AdhkarSection';
import { PrayerTimesSection } from './PrayerTimesSection';
import type { AdhkarProgress } from '../lib/adhkar';
import type { PrayerSettings } from '../lib/prayerTimes';

interface DailyViewProps {
  prayerSettings: PrayerSettings;
  onUpdatePrayerSettings: (
    updater: (prev: PrayerSettings) => PrayerSettings
  ) => void;
  adhkarProgress: AdhkarProgress;
  onUpdateAdhkarProgress: (
    updater: (prev: AdhkarProgress) => AdhkarProgress
  ) => void;
}

type DailySection = 'prayer' | 'adhkar';

/**
 * تبويب «يومي»: مواقيت الصلاة والأذكار في مكان واحد بمبدّل
 * واضح، حتى لا تزدحم الشاشة بسبعة تبويبات. الافتراضي
 * المواقيت لأن سؤالها الأسرع: متى الصلاة القادمة؟
 */
export function DailyView({
  prayerSettings,
  onUpdatePrayerSettings,
  adhkarProgress,
  onUpdateAdhkarProgress,
}: DailyViewProps) {
  const [section, setSection] = useState<DailySection>('prayer');

  return (
    <div className="mx-auto max-w-4xl px-4 pt-5 pb-8 sm:px-6">
      <header className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <h1 className="text-xl font-bold text-black sm:text-2xl dark:text-white">
          يومي
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          مواقيت الصلاة وأذكار اليوم في مكان واحد.
        </p>
      </header>

      <div
        className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-neutral-100 p-1 dark:bg-neutral-900"
        role="group"
        aria-label="قسم يومي"
      >
        {(
          [
            ['prayer', 'مواقيت الصلاة'],
            ['adhkar', 'الأذكار'],
          ] as Array<[DailySection, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            onClick={() => setSection(id)}
            className={`min-h-[44px] rounded-xl text-sm font-bold transition-colors ${
              section === id
                ? 'bg-white text-black shadow-sm dark:bg-black dark:text-white'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {section === 'prayer' ? (
          <PrayerTimesSection
            settings={prayerSettings}
            onUpdateSettings={onUpdatePrayerSettings}
          />
        ) : (
          <AdhkarSection
            progress={adhkarProgress}
            onUpdateProgress={onUpdateAdhkarProgress}
          />
        )}
      </div>
    </div>
  );
}
