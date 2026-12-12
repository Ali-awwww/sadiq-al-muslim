import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkUpdateForLaunch,
  compareVersions,
  dismissUpdateForToday,
  fetchLatestRelease,
  getUpdateSummary,
  isDismissedToday,
  isValidApkUrl,
  isNewerVersion,
  normalizeVersion,
} from '../src/lib/updateCheck';

// updateCheck reads window.localStorage / window.setTimeout at call time;
// vitest runs in node by default, so provide a minimal window stub here.
function installWindowStub() {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
    setTimeout: (fn: (...args: unknown[]) => void, ms?: number) =>
      setTimeout(fn, ms),
    clearTimeout: (id: unknown) => clearTimeout(id as NodeJS.Timeout),
  });
  return store;
}

const LATEST_PAYLOAD = [
  {
    repo: 'sadiq-al-muslim',
    tag: 'v1.5.11',
    apkUrl: 'https://github.com/Ali-awwww/sadiq-al-muslim/releases/download/v1.5.11/app-release.apk',
    body: 'إصلاحات وتحسينات',
  },
];

function mockFetchSuccess() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      json: async () => LATEST_PAYLOAD,
    }))
  );
}

describe('updateCheck - normalizeVersion', () => {
  it('strips a leading v/V and surrounding whitespace', () => {
    expect(normalizeVersion(' v1.4.12 ')).toBe('1.4.12');
    expect(normalizeVersion('V1.4.12')).toBe('1.4.12');
    expect(normalizeVersion('1.4.12')).toBe('1.4.12');
  });
});

describe('updateCheck - compareVersions', () => {
  it('compares numerically, so 1.4.10 is newer than 1.4.9', () => {
    expect(compareVersions('1.4.10', '1.4.9')).toBeGreaterThan(0);
    expect(compareVersions('1.4.9', '1.4.10')).toBeLessThan(0);
  });

  it('returns 0 for equal versions, ignoring a leading v', () => {
    expect(compareVersions('1.4.12', '1.4.12')).toBe(0);
    expect(compareVersions('v1.4.12', '1.4.12')).toBe(0);
    expect(compareVersions('1.4', '1.4.0')).toBe(0);
  });

  it('compares part by part: patch beats minor, minor beats major', () => {
    expect(compareVersions('1.4.13', '1.4.12')).toBeGreaterThan(0);
    expect(compareVersions('1.5.0', '1.4.13')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.4.11', '1.4.12')).toBeLessThan(0);
  });

  it('ignores a pre-release suffix when comparing the numeric core', () => {
    expect(compareVersions('1.4.12-beta', '1.4.12')).toBe(0);
  });
});

describe('updateCheck - isNewerVersion', () => {
  it('is true only when latest is strictly newer than current', () => {
    expect(isNewerVersion('1.4.13', '1.4.12')).toBe(true);
    expect(isNewerVersion('1.4.12', '1.4.12')).toBe(false);
    expect(isNewerVersion('1.4.11', '1.4.12')).toBe(false);
  });

  it('never shows the update card for the shipped version itself', () => {
    // The v1.0.14 phone-agent bug class: equal versions must not trigger a card.
    expect(isNewerVersion('1.4.12', '1.4.12')).toBe(false);
  });
});

describe('updateCheck - getUpdateSummary', () => {
  it('returns the first non-empty line', () => {
    expect(getUpdateSummary('\n\nأول سطر\nثاني سطر')).toBe('أول سطر');
    expect(getUpdateSummary('')).toBe('');
  });

  it('truncates a long first line to 90 chars with an ellipsis', () => {
    const long = 'x'.repeat(200);
    const summary = getUpdateSummary(long);
    expect(summary.length).toBeLessThanOrEqual(91);
    expect(summary.endsWith('…')).toBe(true);
  });
});

describe('updateCheck - dismiss for today', () => {
  beforeEach(() => {
    installWindowStub();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('dismissUpdateForToday then isDismissedToday round-trips for the same version', () => {
    expect(isDismissedToday('1.4.14')).toBe(false);
    dismissUpdateForToday('1.4.14');
    expect(isDismissedToday('1.4.14')).toBe(true);
    expect(isDismissedToday('1.4.12')).toBe(false);
  });
});

describe('updateCheck - checkUpdateForLaunch', () => {
  beforeEach(() => {
    installWindowStub();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the update on a successful fetch, then nothing more today', async () => {
    mockFetchSuccess();
    const first = await checkUpdateForLaunch();
    expect(first?.version).toBe('1.5.11');
    expect(first?.apkUrl).toContain('v1.5.11');
    // Second launch the same day: already checked today.
    const second = await checkUpdateForLaunch();
    expect(second).toBeNull();
  });

  it('returns null when the server reports the current version (no card)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => [
          {
            repo: 'sadiq-al-muslim',
            tag: 'v1.5.0',
            apkUrl: 'https://github.com/Ali-awwww/sadiq-al-muslim/releases/download/v1.5.0/app-release.apk',
            body: '',
          },
        ],
      }))
    );
    expect(await checkUpdateForLaunch()).toBeNull();
  });

  it('a failed fetch does NOT consume the day: the next launch retries', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('offline');
    }));
    expect(await checkUpdateForLaunch()).toBeNull();
    // Connection returns later the same day: the check runs again.
    mockFetchSuccess();
    const retry = await checkUpdateForLaunch();
    expect(retry?.version).toBe('1.5.11');
  });

  it('requests only this repo via ?repo=sadiq-al-muslim', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => LATEST_PAYLOAD,
    }));
    vi.stubGlobal('fetch', fetchMock);
    const latest = await fetchLatestRelease();
    expect(latest?.version).toBe('1.5.11');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://apps-showcase.pages.dev/api/latest?repo=sadiq-al-muslim',
      expect.objectContaining({ signal: expect.anything() })
    );
  });

  it('returns null when the update was dismissed for today', async () => {
    mockFetchSuccess();
    dismissUpdateForToday('1.5.11');
    expect(await checkUpdateForLaunch()).toBeNull();
  });
});

describe('updateCheck - isValidApkUrl', () => {
  it('accepts the real GitHub release APK URL', () => {
    expect(
      isValidApkUrl(
        'https://github.com/Ali-awwww/sadiq-al-muslim/releases/download/v1.5.10/app-release.apk'
      )
    ).toBe(true);
    // مضيف التخزين وحده لا يكفي: لا مالك ولا مستودع مثبتان فيه.
    expect(
      isValidApkUrl(
        'https://objects.githubusercontent.com/sadiq-al-muslim/app-release.apk'
      )
    ).toBe(false);
  });

  it('rejects a same-named repo under another owner', () => {
    expect(
      isValidApkUrl(
        'https://github.com/someone-else/sadiq-al-muslim/releases/download/v1.5.10/app-release.apk'
      )
    ).toBe(false);
    // اسم المستودع في مقطع لاحق لا يعوّض غياب المالك المثبّت.
    expect(
      isValidApkUrl(
        'https://github.com/someone-else/other/releases/download/sadiq-al-muslim/app-release.apk'
      )
    ).toBe(false);
    // بلا مسار releases/download لا يُقبل ولو صحّ المالك والمستودع.
    expect(
      isValidApkUrl(
        'https://github.com/Ali-awwww/sadiq-al-muslim/app-release.apk'
      )
    ).toBe(false);
  });

  it('rejects http, foreign hosts, wrong repo path and non-apk suffix', () => {
    expect(
      isValidApkUrl(
        'http://github.com/Ali-awwww/sadiq-al-muslim/releases/download/v1.5.10/app-release.apk'
      )
    ).toBe(false);
    expect(
      isValidApkUrl('https://example.com/sadiq-al-muslim/app-release.apk')
    ).toBe(false);
    expect(
      isValidApkUrl(
        'https://github.com/Ali-awwww/other-app/releases/download/v1.5.10/app-release.apk'
      )
    ).toBe(false);
    expect(
      isValidApkUrl(
        'https://github.com/Ali-awwww/sadiq-al-muslim/releases/download/v1.5.10/app-release.zip'
      )
    ).toBe(false);
    expect(
      isValidApkUrl(
        'https://github.com@evil.example/sadiq-al-muslim/app-release.apk'
      )
    ).toBe(false);
    expect(isValidApkUrl('not a url')).toBe(false);
    expect(isValidApkUrl('')).toBe(false);
  });

  it('fetchLatestRelease returns null for a forged apkUrl', async () => {
    installWindowStub();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => [
          {
            repo: 'sadiq-al-muslim',
            tag: 'v9.9.9',
            apkUrl: 'https://evil.example/sadiq-al-muslim/app-release.apk',
            body: '',
          },
        ],
      }))
    );
    expect(await fetchLatestRelease()).toBeNull();
    vi.unstubAllGlobals();
  });
});
