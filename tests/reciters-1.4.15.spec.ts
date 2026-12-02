import { describe, expect, it } from 'vitest';
import { getUnavailableReciterNames, RECITER_NAMES } from '../src/lib/api';
import type { Reciter } from '../src/types/quran';

function reciter(id: number): Reciter {
  return { id, name: RECITER_NAMES[id] ?? `القارئ ${id}`, moshaf: [] };
}

describe('168 - partial reciters list shows who is missing', () => {
  it('reports nobody missing when all five are present', () => {
    expect(
      getUnavailableReciterNames([
        reciter(112),
        reciter(109),
        reciter(92),
        reciter(137),
        reciter(81),
      ])
    ).toEqual([]);
  });

  it('names the missing reciters by their verified names', () => {
    expect(getUnavailableReciterNames([reciter(112), reciter(92)])).toEqual([
      'محمد أيوب',
      'أحمد طالب بن حميد',
      'فارس عباد',
    ]);
  });

  it('reports all five when the list is empty', () => {
    expect(getUnavailableReciterNames([])).toHaveLength(5);
    expect(getUnavailableReciterNames([])).toContain('محمد صديق المنشاوي');
    expect(getUnavailableReciterNames([])).toContain('ياسر الدوسري');
  });
});
