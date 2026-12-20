import { describe, expect, it } from 'vitest';

import { countCasesByStage } from './stage-counts';

describe('countCasesByStage', () => {
  it('counts per stage in stage order, keeping empty stages and skipping unknown/null', () => {
    const stages = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const cases = [{ status_id: 'b' }, { status_id: 'a' }, { status_id: 'b' }, { status_id: null }, { status_id: 'x' }];
    expect(countCasesByStage(cases, stages).map((s) => [s.id, s.count])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 0],
    ]);
  });
});
