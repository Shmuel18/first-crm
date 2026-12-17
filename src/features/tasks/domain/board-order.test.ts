import { describe, expect, it } from 'vitest';

import { mergeColumnOrder, orderColumn, placeAt, MAX_BOARD_ORDER } from './board-order';

const t = (...ids: string[]) => ids.map((id) => ({ id }));

describe('orderColumn', () => {
  it('keeps the default order when the user never arranged', () => {
    expect(orderColumn(t('a', 'b', 'c'), []).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('applies the user order and puts new tasks on top', () => {
    expect(orderColumn(t('a', 'b', 'c', 'new'), ['c', 'a', 'b']).map((x) => x.id)).toEqual([
      'new',
      'c',
      'a',
      'b',
    ]);
  });

  it('ignores ids that are no longer on the board', () => {
    expect(orderColumn(t('a', 'b'), ['gone', 'b', 'a']).map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('mergeColumnOrder', () => {
  it('keeps other columns intact and applies the new column order', () => {
    // column 1 = x,y ; column 2 = a,b,c → user reorders column 2 to c,a,b
    const merged = mergeColumnOrder(['x', 'a', 'y', 'b', 'c'], ['c', 'a', 'b']);
    expect(orderColumn(t('x', 'y'), merged).map((x) => x.id)).toEqual(['x', 'y']);
    expect(orderColumn(t('a', 'b', 'c'), merged).map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });

  it('caps the stored list, dropping the oldest entries', () => {
    const old = Array.from({ length: MAX_BOARD_ORDER }, (_, i) => `o${i}`);
    const merged = mergeColumnOrder(old, ['n1', 'n2']);
    expect(merged).toHaveLength(MAX_BOARD_ORDER);
    expect(merged.slice(-2)).toEqual(['n1', 'n2']);
    expect(merged[0]).toBe('o2');
  });
});

describe('placeAt', () => {
  it('moves within a list', () => {
    expect(placeAt(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(placeAt(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
  });

  it('inserts a card arriving from another column', () => {
    expect(placeAt(['a', 'b'], 'z', 1)).toEqual(['a', 'z', 'b']);
    expect(placeAt(['a', 'b'], 'z', 99)).toEqual(['a', 'b', 'z']);
  });
});
