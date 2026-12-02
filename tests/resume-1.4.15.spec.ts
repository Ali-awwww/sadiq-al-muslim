import { describe, expect, it } from 'vitest';
import {
  withResumeCleared,
  withResumeUpdated,
  withResumeUpdatedOrCleared,
  type ResumeBySurahMap,
} from '../src/lib/resumeReading';

const NOW = 1_769_000_000_000;

describe('170 - surah resume clears when its last page is reached', () => {
  it('clears when the page equals the surah last page (surah 2 ends p.49)', () => {
    const map: ResumeBySurahMap = {};
    const next = withResumeUpdatedOrCleared(map, 2, 49, 10, 49, NOW);
    expect(next[2]).toBeUndefined();
  });

  it('clears the resume position exactly on the last page', () => {
    const map = withResumeUpdated({}, 2, 40, 1, NOW);
    expect(map[2]).toBeDefined();
    const cleared = withResumeUpdatedOrCleared(map, 2, 49, 1, 49, NOW);
    expect(cleared[2]).toBeUndefined();
  });

  it('clears even past the last page (defensive)', () => {
    const map = withResumeUpdated({}, 2, 40, 1, NOW);
    const cleared = withResumeUpdatedOrCleared(map, 2, 51, 1, 49, NOW);
    expect(cleared[2]).toBeUndefined();
  });

  it('keeps other surahs untouched when one clears', () => {
    const map = withResumeUpdated(
      withResumeUpdated({}, 2, 40, 1, NOW),
      36,
      500,
      1,
      NOW
    );
    const next = withResumeUpdatedOrCleared(map, 2, 50, 1, 50, NOW);
    expect(next[2]).toBeUndefined();
    expect(next[36]).toBeDefined();
    expect(next[36]!.page).toBe(500);
  });

  it('withResumeCleared removes the entry and leaves the map otherwise intact', () => {
    const map = withResumeUpdated({}, 2, 40, 1, NOW);
    const cleared = withResumeCleared(map, 2);
    expect(cleared).toEqual({});
    expect(map[2]).toBeDefined(); // original not mutated
  });
});
