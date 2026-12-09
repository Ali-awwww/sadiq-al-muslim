// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteCachedAudio } from '../src/lib/cache';

/**
 * 132 (1.4.18) — RED first: deleting ONE saved surah removes only
 * that surah's entry from 'sadiq-audio-v1' and leaves the rest.
 * clearAllCaches() (the only delete today) wipes everything, so a
 * per-surah delete is a new function, tested here against a Map-backed
 * fake Cache Storage.
 */
function installFakeCaches(entries: string[]) {
  const store = new Map<string, string>();
  for (const url of entries) store.set(url, 'audio-bytes');
  const cache = {
    match: async (url: string) => (store.has(url) ? { url } : undefined),
    put: async (url: string) => {
      store.set(url, 'audio-bytes');
    },
    delete: async (url: string) => store.delete(url),
    keys: async () => [...store.keys()].map((url) => ({ url })),
  };
  vi.stubGlobal('caches', {
    open: async (name: string) => {
      if (name !== 'sadiq-audio-v1') throw new Error(`unexpected cache ${name}`);
      return cache;
    },
  });
  return store;
}

const S1 = 'https://server.example/minsh/001.mp3';
const S2 = 'https://server.example/minsh/002.mp3';
const S3 = 'https://server.example/minsh/003.mp3';

describe('132 - delete one saved surah from the audio cache', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('deletes only the requested surah and keeps the others', async () => {
    const store = installFakeCaches([S1, S2, S3]);
    const deleted = await deleteCachedAudio(S1);
    expect(deleted).toBe(true);
    expect(store.has(S1)).toBe(false);
    expect(store.has(S2)).toBe(true);
    expect(store.has(S3)).toBe(true);
  });

  it('returns false and changes nothing when the surah was not saved', async () => {
    const store = installFakeCaches([S2]);
    const deleted = await deleteCachedAudio(S1);
    expect(deleted).toBe(false);
    expect(store.has(S2)).toBe(true);
  });

  it('returns false when Cache Storage is unavailable', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(deleteCachedAudio(S1)).resolves.toBe(false);
  });
});
