/** Active cases per stage, in the stage list's own order (zero-count stages kept). */
export function countCasesByStage<S extends { id: string }>(
  cases: ReadonlyArray<{ status_id: string | null }>,
  stages: ReadonlyArray<S>,
): Array<S & { count: number }> {
  const counts = new Map<string, number>();
  for (const c of cases) if (c.status_id) counts.set(c.status_id, (counts.get(c.status_id) ?? 0) + 1);
  return stages.map((s) => ({ ...s, count: counts.get(s.id) ?? 0 }));
}
