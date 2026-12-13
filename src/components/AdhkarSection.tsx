import { Check, Minus, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { countLabel, getTodayDateString, toArabicDigits } from '../lib/arabic';
import {
  ADHKAR_CATEGORIES,
  categoryProgress,
  decrementDhikr,
  incrementDhikr,
  resetCategory,
  suggestedCategoryId,
} from '../lib/adhkar';
import type { AdhkarCategoryId, AdhkarProgress } from '../lib/adhkar';

interface AdhkarSectionProps {
  progress: AdhkarProgress;
  onUpdateProgress: (updater: (prev: AdhkarProgress) => AdhkarProgress) => void;
}

const timesLabel = (n: number) =>
  countLabel(n, 'مرة واحدة', 'مرتان', 'مرات', 'مرة');

export function AdhkarSection({ progress, onUpdateProgress }: AdhkarSectionProps) {
  const today = getTodayDateString();
  const suggested = suggestedCategoryId(new Date().getHours());
  const [selectedId, setSelectedId] = useState<AdhkarCategoryId>(
    suggested ?? 'morning'
  );
  const category =
    ADHKAR_CATEGORIES.find((c) => c.id === selectedId) ?? ADHKAR_CATEGORIES[0];
  const overall = categoryProgress(progress, category.id, today);
  const counts =
    progress.date === today ? (progress.counts[category.id] ?? {}) : {};

  const categorySummaries = useMemo(
    () =>
      ADHKAR_CATEGORIES.map((c) => ({
        category: c,
        progress: categoryProgress(progress, c.id, today),
      })),
    [progress, today]
  );

  return (
    <div className="space-y-4">
      {/* اختيار القسم */}
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="أقسام الأذكار"
      >
        {categorySummaries.map(({ category: c, progress: p }) => {
          const isSelected = c.id === selectedId;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedId(c.id)}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors ${
                isSelected
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'border border-neutral-200 text-neutral-600 dark:border-neutral-800 dark:text-neutral-300'
              }`}
            >
              {c.title.replace('أذكار ', '')}
              {p.isComplete ? (
                <Check className="h-4 w-4" aria-label="مُتمّ" />
              ) : p.doneItems > 0 ? (
                <span className="text-xs tabular-nums opacity-70">
                  {toArabicDigits(p.doneItems)}/{toArabicDigits(p.totalItems)}
                </span>
              ) : null}
              {suggested === c.id && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.625rem] font-bold ${
                    isSelected
                      ? 'bg-white text-black dark:bg-black dark:text-white'
                      : 'bg-neutral-100 text-black dark:bg-neutral-800 dark:text-white'
                  }`}
                >
                  وقته الآن
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* تقدم القسم */}
      <section
        aria-label={category.title}
        className="rounded-2xl border border-neutral-200 p-5 dark:border-neutral-800"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-black dark:text-white">
              {category.title}
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {category.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateProgress((prev) => resetCategory(prev, category.id, today))
            }
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-xs font-bold text-neutral-600 dark:border-neutral-800 dark:text-neutral-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            ابدأ من جديد
          </button>
        </div>
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={overall.totalItems}
          aria-valuenow={overall.doneItems}
          aria-label={`أُتمّ ${overall.doneItems} من ${overall.totalItems}`}
        >
          <div
            className="h-full rounded-full bg-black transition-all dark:bg-white"
            style={{
              width: `${overall.totalItems ? (overall.doneItems / overall.totalItems) * 100 : 0}%`,
            }}
          />
        </div>
        <p className="mt-2 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
          {overall.isComplete
            ? `أتممت ${category.title}، تقبل الله منك.`
            : `أُتمّ ${toArabicDigits(overall.doneItems)} من ${toArabicDigits(overall.totalItems)} — اضغط العدّاد بعد كل مرة تقول فيها الذكر.`}
        </p>
      </section>

      {/* بطاقات الأذكار */}
      <ul className="space-y-3">
        {category.items.map((item) => {
          const done = Math.min(counts[item.id] ?? 0, item.count);
          const remaining = item.count - done;
          const isDone = remaining <= 0;
          return (
            <li
              key={item.id}
              onClick={() =>
                onUpdateProgress((prev) =>
                  incrementDhikr(prev, category.id, item.id, today)
                )
              }
              className={`cursor-pointer rounded-2xl border p-5 transition-colors ${
                isDone
                  ? 'border-neutral-100 bg-neutral-50 dark:border-neutral-900 dark:bg-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-800'
              }`}
            >
              <p
                className={`whitespace-pre-line text-lg leading-[2] font-medium ${
                  isDone
                    ? 'text-neutral-400 dark:text-neutral-600'
                    : 'text-black dark:text-white'
                }`}
              >
                {item.text}
              </p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {item.source}
                    {item.note ? ` · ${item.note}` : ''}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    {item.count > 1
                      ? `يُقال ${timesLabel(item.count)}`
                      : 'يُقال مرة واحدة'}
                    {done > 0 && !isDone
                      ? ` — قلتَه ${timesLabel(done)}`
                      : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {done > 0 && (
                    <button
                      type="button"
                      aria-label="إنقاص مرة واحدة"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateProgress((prev) =>
                          decrementDhikr(prev, category.id, item.id, today)
                        );
                      }}
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400"
                    >
                      <Minus className="h-4 w-4" aria-hidden />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={
                      isDone
                        ? 'أُتمّ هذا الذكر'
                        : `بقي ${remaining} — اضغط بعد قول الذكر`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateProgress((prev) =>
                        incrementDhikr(prev, category.id, item.id, today)
                      );
                    }}
                    className={`flex h-16 w-16 flex-col items-center justify-center rounded-full text-center transition-colors ${
                      isDone
                        ? 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
                        : 'bg-black text-white dark:bg-white dark:text-black'
                    }`}
                  >
                    {isDone ? (
                      <>
                        <Check className="h-5 w-5" aria-hidden />
                        <span className="text-[0.625rem] font-bold">أُتمّ</span>
                      </>
                    ) : (
                      <>
                        <span className="text-xl leading-none font-bold tabular-nums">
                          {toArabicDigits(remaining)}
                        </span>
                        <span className="mt-0.5 text-[0.625rem] font-bold opacity-80">
                          بقي
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              {item.count > 1 && (
                <div
                  aria-hidden
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
                >
                  <div
                    className="h-full rounded-full bg-black transition-all dark:bg-white"
                    style={{ width: `${(done / item.count) * 100}%` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
