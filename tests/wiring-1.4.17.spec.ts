import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

/**
 * 1.4.17 wiring guards (static): the hardening is in place, the
 * plan/streak/juz pieces are wired into the existing khatma UI,
 * the new samples are real, and the parked clipping item (188)
 * changed nothing.
 */
describe('1.4.17 wiring guards', () => {
  it('(a) loadSurahSyncData clears isSyncLoading in a finally, token-guarded', () => {
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain('try {');
    expect(ctx).toContain('} finally {');
    expect(ctx).toContain(
      'if (playbackTokenRef.current === token) setIsSyncLoading(false);'
    );
  });

  it('(b) the N2 no-bounds edge is threaded through repeatCheckOutcome', () => {
    const playback = read('src/lib/audioPlayback.ts');
    expect(playback).toContain('atTrackEnd?: boolean');
    expect(playback).toContain('atTrackEnd && !isInfiniteRepeat');
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain('atTrackEnd: true');
    expect(ctx).toContain('handleRepeatCheck(audio.duration, true)');
  });

  it('(d) the timings memory cache has a 24h TTL', () => {
    const sync = read('src/lib/audioSync.ts');
    expect(sync).toContain('TIMINGS_MEMORY_CACHE_TTL_MS = 24 * 60 * 60 * 1000');
    expect(sync).toContain('TIMINGS_MEMORY_CACHE_TTL_MS');
    expect(sync).toContain('memoryTimingsCache.delete(cacheKey)');
  });

  it('(e) spread clamp untouched: getSpreadPair >604 still solo 604, cover scale still Math.max', () => {
    const layout = read('src/lib/mushafLayout.ts');
    expect(layout).toContain('if (p > 604) return { right: 604, left: null };');
    expect(layout).toContain('const scale = Math.max(scaleX, scaleY);');
  });

  it('(f) clipping item 188 changed nothing: no fit-width default, no zoom-out default', () => {
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).not.toContain('fit-width');
    expect(reader).not.toContain('fitWidth');
    const layout = read('src/lib/mushafLayout.ts');
    expect(layout).toContain('const scale = Math.max(scaleX, scaleY);');
  });

  it('(138) the plan picker reuses the daily goal: no second goal system', () => {
    const view = read('src/components/KhatmaView.tsx');
    expect(view).toContain('خطة الختمة');
    expect(view).toContain('applyKhatmaPlan');
    expect(view).toContain('getKhatmaPlanStatus');
    expect(view).toContain('KHATMA_PLAN_DAYS');
    const plan = read('src/lib/khatmaPlan.ts');
    // (1.4.18 N2: on a completed khatma the derived goal is skipped
    // and the previous goal kept — the derivation itself is unchanged.)
    expect(plan).toContain('planDailyPages(remaining, days)');
    expect(plan).toContain('remaining <= 0 ? prev.dailyGoalPages');
    // No second goal field anywhere in the khatma state.
    expect(read('src/types/quran.ts')).not.toContain('planGoalPages');
    expect(read('src/types/quran.ts')).not.toContain('dailyGoalPages2');
  });

  it('(140) streak + juz map derive from the existing log/pages; no minutes tracking', () => {
    const view = read('src/components/KhatmaView.tsx');
    expect(view).toContain('خريطة الأجزاء');
    expect(view).toContain('computeReadingStreak');
    expect(view).toContain('computeJuzCompletion');
    expect(view).toContain('getJuzStartPages');
    expect(read('src/App.tsx')).toContain('meta={meta}');
    // Minutes tracking is split off: no minutes store anywhere new.
    for (const f of [
      'src/lib/khatmaStats.ts',
      'src/lib/khatmaPlan.ts',
      'src/components/KhatmaView.tsx',
    ]) {
      expect(read(f).toLowerCase()).not.toContain('readingminutes');
      expect(read(f)).not.toContain('minutesRead');
    }
  });

  it('(127) Husary + Afasy samples are wired; the other six keep the honest fallback', () => {
    const api = read('src/lib/api.ts');
    expect(api).toContain("ar.husary");
    expect(api).toContain("ar.alafasy");
    expect(api).toContain('isFallback: true');
  });

  it('workflow: versions bumped to 1.5.10 / versionCode 34', () => {
    const wf = read('.github/workflows/android-release.yml');
    expect(wf).toContain('v1.5.10');
    expect(wf).not.toContain('v1.4.18');
    // B6: versionCode literal lives in RELEASE_NOTES.md, the single
    // source of the release notes the workflow publishes.
    expect(read('RELEASE_NOTES.md')).toContain('versionCode 34');
    expect(wf).not.toContain('versionCode 23');
    expect(wf).toContain('--notes-file release-notes.md');
  });

  it('no HIFZ anywhere in the new/changed src files', () => {
    for (const f of [
      'src/lib/khatmaPlan.ts',
      'src/lib/khatmaStats.ts',
      'src/lib/audioPlayback.ts',
      'src/lib/audioSync.ts',
      'src/lib/api.ts',
      'src/lib/khatmaLog.ts',
      'src/components/KhatmaView.tsx',
    ]) {
      expect(read(f).toLowerCase()).not.toContain('hifz');
    }
  });
});
