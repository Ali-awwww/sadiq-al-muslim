import { describe, expect, it } from 'vitest';
import {
  isWakeLockSupported,
  releaseWakeLock,
  requestScreenWakeLock,
  type WakeLockNavigator,
  type WakeLockSentinel,
} from '../src/lib/wakeLock';

function fakeNavigator(
  requestImpl?: (type: 'screen') => Promise<WakeLockSentinel>
): WakeLockNavigator {
  return {
    wakeLock: {
      request: requestImpl ?? (async () => ({ release: async () => {} })),
    },
  };
}

describe('177 - Wake Lock (screen stays awake while reading)', () => {
  it('detects support only when wakeLock.request exists', () => {
    expect(isWakeLockSupported(fakeNavigator())).toBe(true);
    expect(isWakeLockSupported({} as WakeLockNavigator)).toBe(false);
    expect(isWakeLockSupported(undefined)).toBe(false);
    expect(isWakeLockSupported({ wakeLock: {} } as WakeLockNavigator)).toBe(
      false
    );
  });

  it('returns the sentinel on success', async () => {
    const sentinel: WakeLockSentinel = { release: async () => {} };
    const got = await requestScreenWakeLock(
      fakeNavigator(async () => sentinel)
    );
    expect(got).toBe(sentinel);
  });

  it('never throws: returns null when the request is refused', async () => {
    const got = await requestScreenWakeLock(
      fakeNavigator(async () => {
        throw new Error('NotAllowedError');
      })
    );
    expect(got).toBeNull();
  });

  it('returns null without support', async () => {
    expect(await requestScreenWakeLock({})).toBeNull();
    expect(await requestScreenWakeLock(undefined)).toBeNull();
  });

  it('releaseWakeLock is silent for null and for a throwing release', async () => {
    await expect(releaseWakeLock(null)).resolves.toBeUndefined();
    await expect(
      releaseWakeLock({
        release: async () => {
          throw new Error('gone');
        },
      })
    ).resolves.toBeUndefined();
  });
});
