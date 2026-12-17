/**
 * Personal card order on the tasks board (migration 260).
 *
 * The user's order is one list of task ids. A column shows its tasks in that
 * order; tasks NOT in the list (new since the user last arranged) come first,
 * in the server's default order, so nothing new gets buried at the bottom.
 */

export const MAX_BOARD_ORDER = 1000;

/** Sort one column's tasks by the user's order; unordered tasks first, stable. */
export function orderColumn<T extends { id: string }>(
  tasks: ReadonlyArray<T>,
  order: ReadonlyArray<string>,
): T[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  const fresh = tasks.filter((t) => !rank.has(t.id));
  const ranked = tasks
    .filter((t) => rank.has(t.id))
    .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  return [...fresh, ...ranked];
}

/**
 * The full order after one column was rearranged: that column's ids move to
 * the end in their new order; every other column keeps its relative order
 * (columns sort independently, so their mutual position doesn't matter).
 * Oldest entries fall off past MAX_BOARD_ORDER.
 */
export function mergeColumnOrder(
  order: ReadonlyArray<string>,
  columnIds: ReadonlyArray<string>,
): string[] {
  const moved = new Set(columnIds);
  const merged = [...order.filter((id) => !moved.has(id)), ...columnIds];
  return merged.slice(-MAX_BOARD_ORDER);
}

/** Move `id` to `index` within `ids` (inserting it if it isn't there yet). */
export function placeAt(ids: ReadonlyArray<string>, id: string, index: number): string[] {
  const rest = ids.filter((x) => x !== id);
  const at = Math.max(0, Math.min(index, rest.length));
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}
