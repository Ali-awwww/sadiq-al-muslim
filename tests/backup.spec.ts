import { describe, expect, it, vi } from 'vitest';
import {
  BACKUP_FORMAT_VERSION,
  buildBackupJson,
  parseBackupJson,
  shareBackupFile,
} from '../src/lib/backup';

function fakeStore(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return { getItem: (key: string) => map.get(key) ?? null };
}

const KHATMA = JSON.stringify({
  dailyGoalPages: 4,
  completedPages: [1, 2, 604],
  todayDate: '2026-12-02',
  pagesReadToday: 3,
  reminderEnabled: false,
  reminderTime: '08:00',
});

const SETTINGS = JSON.stringify({
  theme: 'dark',
  fontSize: 26,
  defaultReciterId: 112,
  tajweedEnabled: true,
});

describe('187 - backup export/import', () => {
  it('round-trips the five keys + sleep-timer key', () => {
    const store = fakeStore({
      sadiq_settings_v1: SETTINGS,
      sadiq_bookmarks_v1: JSON.stringify([{ page: 5 }]),
      sadiq_last_read_v1: JSON.stringify({ page: 12 }),
      sadiq_khatma_v1: KHATMA,
      sadiq_mushaf_zoom_v1: '100',
      sadiq_sleep_timer_v1: '30',
    });
    const json = buildBackupJson(store);
    const parsed = JSON.parse(json);
    expect(parsed.formatVersion).toBe(BACKUP_FORMAT_VERSION);
    expect(parsed.app).toBe('sadiq-al-muslim');
    expect(parsed.data.sadiq_khatma_v1.completedPages).toEqual([1, 2, 604]);
    expect(parsed.data.sadiq_settings_v1.theme).toBe('dark');

    const restored = parseBackupJson(json);
    expect(restored.sadiq_khatma_v1).toEqual(JSON.parse(KHATMA));
    expect(restored.sadiq_settings_v1).toEqual(JSON.parse(SETTINGS));
  });

  it('skips absent keys instead of failing', () => {
    const json = buildBackupJson(fakeStore({ sadiq_settings_v1: SETTINGS }));
    const restored = parseBackupJson(json);
    expect(Object.keys(restored)).toEqual(['sadiq_settings_v1']);
  });

  it('rejects broken JSON, wrong version, wrong app, and unknown keys', () => {
    const good = JSON.parse(
      buildBackupJson(fakeStore({ sadiq_settings_v1: SETTINGS }))
    );
    expect(() => parseBackupJson('not json')).toThrow();
    expect(() =>
      parseBackupJson(JSON.stringify({ ...good, formatVersion: 2 }))
    ).toThrow(/إصدار/);
    expect(() =>
      parseBackupJson(JSON.stringify({ ...good, app: 'other-app' }))
    ).toThrow(/ليس نسخة/);
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...good,
          data: { ...good.data, sadiq_hifz_v1: '{}' },
        })
      )
    ).toThrow(/مفتاح غير معروف/);
    expect(() => parseBackupJson(JSON.stringify({ ...good, data: {} }))).toThrow(
      /فارغ/
    );
  });

  it('rejects invalid khatma and settings values', () => {
    const badKhatma = JSON.stringify({
      formatVersion: 1,
      app: 'sadiq-al-muslim',
      exportedAt: new Date().toISOString(),
      data: {
        sadiq_khatma_v1: { completedPages: [1, 605], dailyGoalPages: 4 },
      },
    });
    expect(() => parseBackupJson(badKhatma)).toThrow(/صفحة غير صالحة/);

    const badGoal = JSON.stringify({
      formatVersion: 1,
      app: 'sadiq-al-muslim',
      exportedAt: new Date().toISOString(),
      data: {
        sadiq_khatma_v1: { completedPages: [1], dailyGoalPages: 0 },
      },
    });
    expect(() => parseBackupJson(badGoal)).toThrow(/هدفاً يومياً/);

    const badTheme = JSON.stringify({
      formatVersion: 1,
      app: 'sadiq-al-muslim',
      exportedAt: new Date().toISOString(),
      data: { sadiq_settings_v1: { theme: 'pink', fontSize: 26 } },
    });
    expect(() => parseBackupJson(badTheme)).toThrow(/مظهراً/);
  });

  it('(1.4.17) rejects invalid khatma-plan fields, accepts a valid plan', () => {
    const withPlan = (plan: Record<string, unknown>) =>
      JSON.stringify({
        formatVersion: 1,
        app: 'sadiq-al-muslim',
        exportedAt: new Date().toISOString(),
        data: {
          sadiq_khatma_v1: {
            completedPages: [1],
            dailyGoalPages: 4,
            ...plan,
          },
        },
      });
    expect(() =>
      parseBackupJson(withPlan({ khatmaPlanDays: 45 }))
    ).toThrow(/مدة خطة/);
    expect(() =>
      parseBackupJson(withPlan({ khatmaPlanStartedOn: '03-12-2026' }))
    ).toThrow(/تاريخ بدء خطة/);
    expect(() =>
      parseBackupJson(withPlan({ khatmaPlanStartCompleted: 605 }))
    ).toThrow(/أساس خطة/);
    expect(() =>
      parseBackupJson(
        withPlan({
          khatmaPlanDays: 30,
          khatmaPlanStartedOn: '2026-12-03',
          khatmaPlanStartCompleted: 10,
        })
      )
    ).not.toThrow();
  });

  it('shareBackupFile returns false when file sharing is unsupported (never <a download>)', async () => {
    vi.stubGlobal('navigator', { canShare: undefined });
    expect(await shareBackupFile('{}')).toBe(false);
    vi.unstubAllGlobals();
  });

  it('shareBackupFile returns true when the system share succeeds', async () => {
    vi.stubGlobal('navigator', {
      canShare: () => true,
      share: vi.fn(async () => undefined),
    });
    expect(await shareBackupFile('{}')).toBe(true);
    vi.unstubAllGlobals();
  });
});
