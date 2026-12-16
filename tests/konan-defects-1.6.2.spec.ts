// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseBackupJson, writeBackupDataToStorage } from '../src/lib/backup';
import { sanitizeTafsirHtml } from '../src/lib/sanitize';
import {
  countUniqueCompletedPages,
  unmarkPageCompleted,
} from '../src/lib/khatmaLog';
import { getKhatmaPlanStatus } from '../src/lib/khatmaPlan';
import { createDownloadGuard } from '../src/lib/downloadGuard';
import { syncWirdReminderFromStorage } from '../src/lib/nativeReminders';
import { syncPrayerNotifications } from '../src/lib/prayerNotifications';
import { DEFAULT_PRAYER_SETTINGS } from '../src/lib/prayerTimes';
import { resolveRestoredSleep } from '../src/lib/audioPlayback';
import { tafsirPlainText } from '../src/lib/tafsirDisplay';
import { resolveSurahOpenPage } from '../src/lib/resumeReading';
import { fetchLatestRelease, isValidVersionTag } from '../src/lib/updateCheck';

function backupJson(data: Record<string, unknown>): string {
  return JSON.stringify({
    formatVersion: 1,
    app: 'sadiq-al-muslim',
    exportedAt: '2026-12-16T00:00:00.000Z',
    data,
  });
}

const KHATMA_BASE = {
  dailyGoalPages: 4,
  todayDate: '2026-12-16',
  pagesReadToday: 0,
  reminderEnabled: false,
  reminderTime: '08:00',
};

describe('konan 1.6.2 - khatma duplicates', () => {
  it('rejects a backup with page 1 duplicated 604 times', () => {
    const text = backupJson({
      sadiq_khatma_v1: {
        ...KHATMA_BASE,
        completedPages: Array.from({ length: 604 }, () => 1),
      },
    });
    expect(() => parseBackupJson(text)).toThrow();
  });

  it('rejects more than 604 completed pages', () => {
    const text = backupJson({
      sadiq_khatma_v1: {
        ...KHATMA_BASE,
        completedPages: Array.from({ length: 605 }, (_, i) => (i % 604) + 1),
      },
    });
    expect(() => parseBackupJson(text)).toThrow();
  });

  it('progress counts unique pages only', () => {
    expect(countUniqueCompletedPages([1, 1, 1, 2, 604, 999, 0])).toBe(3);
    const status = getKhatmaPlanStatus(
      {
        ...KHATMA_BASE,
        completedPages: Array.from({ length: 604 }, () => 1),
        khatmaPlanDays: 30,
        khatmaPlanStartedOn: '2026-12-16',
        khatmaPlanStartCompleted: 0,
      } as never,
      '2026-12-16'
    );
    expect(status?.actualPages).toBe(1);
    expect(status?.isComplete).toBe(false);
  });
});

describe('konan 1.6.2 - single surah download guard (A/B/A)', () => {
  it('second acquire of a running url is refused until release', () => {
    const guard = createDownloadGuard();
    expect(guard.tryAcquire('a')).toBe(true);
    expect(guard.tryAcquire('b')).toBe(true);
    expect(guard.tryAcquire('a')).toBe(false);
    guard.release('a');
    expect(guard.tryAcquire('a')).toBe(true);
    expect(guard.has('b')).toBe(true);
  });
});

describe('konan 1.6.2 - evening nudge import sync', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('disabled evening nudge in storage cancels scheduled id 4', async () => {
    const cancel = vi.fn(async (_opts: { notifications: Array<{ id: number }> }) => undefined);
    const schedule = vi.fn(async () => undefined);
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: {
        LocalNotifications: {
          cancel,
          schedule,
          requestPermissions: async () => ({ display: 'granted' }),
          getPending: async () => ({ notifications: [] }),
        },
      },
    });
    localStorage.setItem(
      'sadiq_khatma_v1',
      JSON.stringify({
        reminderEnabled: false,
        reminderTime: '08:00',
        reminderEnabled2: false,
        reminderTime2: '20:00',
        eveningNudgeEnabled: false,
        eveningNudgeTime: '21:00',
        pagesReadToday: 0,
        todayDate: '2026-12-16',
      })
    );
    await syncWirdReminderFromStorage();
    const cancelledIds = cancel.mock.calls.flatMap(
      (c) => c[0].notifications.map((n) => n.id)
    );
    expect(cancelledIds).toContain(4);
  });
});

describe('konan 1.6.2 - sleep modes from backup', () => {
  it('both modes + far timer: one mode survives, timer within 60 minutes', () => {
    const far = Date.now() + 5 * 365 * 24 * 60 * 60 * 1000;
    const data = parseBackupJson(
      backupJson({
        sadiq_sleep_mode_v1: 'endOfSurah',
        sadiq_sleep_timer_v1: far,
      })
    );
    const hasMode = data.sadiq_sleep_mode_v1 === 'endOfSurah';
    const timer = Number(data.sadiq_sleep_timer_v1);
    const hasTimer = Number.isFinite(timer) && timer > Date.now();
    expect(hasMode && hasTimer).toBe(false);
    if (hasTimer) expect(timer - Date.now()).toBeLessThanOrEqual(60 * 60 * 1000);
  });

  it('far timer alone is clamped to at most 60 minutes', () => {
    const far = Date.now() + 5 * 365 * 24 * 60 * 60 * 1000;
    const data = parseBackupJson(backupJson({ sadiq_sleep_timer_v1: far }));
    const timer = Number(data.sadiq_sleep_timer_v1);
    expect(timer).toBeGreaterThan(Date.now());
    expect(timer - Date.now()).toBeLessThanOrEqual(60 * 60 * 1000);
  });

  it('restore resolves one mode and caps the timer', () => {
    const now = 1_700_000_000_000;
    const both = resolveRestoredSleep('endOfSurah', String(now + 999999999), now);
    expect(both.endOfSurah).toBe(true);
    expect(both.endsAt).toBeNull();
    const capped = resolveRestoredSleep(null, String(now + 999999999), now);
    expect(capped.endOfSurah).toBe(false);
    expect(capped.endsAt).toBe(now + 60 * 60 * 1000);
  });

  it('writing endOfSurah import removes a pre-existing timer key', () => {
    const map = new Map<string, string>([
      ['sadiq_sleep_timer_v1', String(Date.now() + 600000)],
    ]);
    writeBackupDataToStorage(
      { sadiq_sleep_mode_v1: 'endOfSurah' },
      {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => void map.set(k, v),
        removeItem: (k: string) => void map.delete(k),
      }
    );
    expect(map.get('sadiq_sleep_mode_v1')).toBe('endOfSurah');
    expect(map.has('sadiq_sleep_timer_v1')).toBe(false);
  });
});

describe('konan 2026-12-15 - sanitize wrapper bypass', () => {
  it('dangerous attrs inside a non-allowed wrapper are stripped', () => {
    const out = sanitizeTafsirHtml(
      '<div><p onclick="alert(1)">نص</p><section><span style="color:red" onmouseover="x()">أ</span>' +
        '<a href="javascript:alert(1)">رابط</a></section></div>'
    );
    expect(out).not.toContain('onclick');
    expect(out).not.toContain('onmouseover');
    expect(out).not.toContain('javascript:');
    expect(out).not.toContain('style=');
    expect(out).toContain('نص');
    expect(out).toContain('رابط');
  });
});

describe('konan 2026-12-15 - unmark old page keeps today counter', () => {
  it('unmarking a page logged on an older day does not decrement today', () => {
    const state = {
      ...KHATMA_BASE,
      completedPages: [10, 11],
      pagesReadToday: 1,
      pageLog: [
        { page: 10, date: '2026-12-10' },
        { page: 11, date: '2026-12-16' },
      ],
    } as never;
    const next = unmarkPageCompleted(state, 10, '2026-12-16');
    expect(next.completedPages).toEqual([11]);
    expect(next.pagesReadToday).toBe(1);
    const next2 = unmarkPageCompleted(next, 11, '2026-12-16');
    expect(next2.pagesReadToday).toBe(0);
  });
});

describe('konan 2026-12-15 - prayer notification toggle race', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('off then on: cancel completes before the new schedule', async () => {
    const order: string[] = [];
    let releaseCancel: () => void = () => undefined;
    const cancelGate = new Promise<void>((r) => {
      releaseCancel = r;
    });
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: {
        LocalNotifications: {
          cancel: vi.fn(async () => {
            order.push('cancel-start');
            await cancelGate;
            order.push('cancel-end');
          }),
          schedule: vi.fn(async () => {
            order.push('schedule');
          }),
          checkPermissions: async () => ({ display: 'granted' }),
          requestPermissions: async () => ({ display: 'granted' }),
        },
      },
    });
    const off = { ...DEFAULT_PRAYER_SETTINGS, notificationsEnabled: false };
    const on = { ...DEFAULT_PRAYER_SETTINGS, notificationsEnabled: true };
    const pOff = syncPrayerNotifications(off);
    const pOn = syncPrayerNotifications(on, new Date(), true);
    await new Promise((r) => setTimeout(r, 20));
    releaseCancel();
    await Promise.all([pOff, pOn]);
    expect(order.indexOf('schedule')).toBeGreaterThan(order.indexOf('cancel-end'));
  });
});

describe('konan - tafsir copy duplicates/drops', () => {
  it('nested blocks are copied once and bare text is kept', () => {
    const plain = tafsirPlainText(
      'مقدمة عارية<blockquote><p>اقتباس واحد</p></blockquote><ul><li><p>بند واحد</p></li></ul><p>خاتمة</p>'
    );
    expect(plain.match(/اقتباس واحد/g)).toHaveLength(1);
    expect(plain.match(/بند واحد/g)).toHaveLength(1);
    expect(plain).toContain('مقدمة عارية');
    expect(plain).toContain('خاتمة');
  });
});

describe('konan - resume page outside surah range', () => {
  it('saved page outside start..end falls back to surah start', () => {
    const map = { '2': { page: 600, ayahNumber: 1, updatedAt: 1 } };
    expect(resolveSurahOpenPage(map, 2, 2, 49)).toBe(2);
    const inside = { '2': { page: 30, ayahNumber: 1, updatedAt: 1 } };
    expect(resolveSurahOpenPage(inside, 2, 2, 49)).toBe(30);
    const before = { '2': { page: 1, ayahNumber: 1, updatedAt: 1 } };
    expect(resolveSurahOpenPage(before, 2, 2, 49)).toBe(2);
  });
});

describe('konan - non-numeric update tag', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('isValidVersionTag accepts numeric tags only', () => {
    expect(isValidVersionTag('v1.6.2')).toBe(true);
    expect(isValidVersionTag('1.6.2')).toBe(true);
    expect(isValidVersionTag('latest')).toBe(false);
    expect(isValidVersionTag('v1.6.x')).toBe(false);
    expect(isValidVersionTag('v999999999999999999999')).toBe(false);
  });

  it('fetchLatestRelease rejects a non-numeric tag / mismatched apk tag', async () => {
    vi.stubGlobal('window', {
      localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
      setTimeout: (fn: (...a: unknown[]) => void, ms?: number) => setTimeout(fn, ms),
      clearTimeout: (id: unknown) => clearTimeout(id as never),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => [
          {
            repo: 'sadiq-al-muslim',
            tag: 'latest',
            apkUrl:
              'https://github.com/Ali-awwww/sadiq-al-muslim/releases/download/latest/app-release.apk',
            body: 'x',
          },
        ],
      }))
    );
    expect(await fetchLatestRelease()).toBeNull();
  });
});
