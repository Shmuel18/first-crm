import { countCasesByStage } from '@/features/cases/domain/stage-counts';
import type { AdvisorOption, StatusOption } from '@/features/cases/services/case-lookups.service';
import { listActiveCaseStatusIds } from '@/features/cases/services/stage-counts.service';
import { getOpenTaskCounts } from '@/features/tasks/services/open-task-counts.service';
import { formatPersonName } from '@/lib/utils/person-name';

import { DashboardOverviewTiles } from './dashboard-overview-tiles';

type Props = {
  stages: ReadonlyArray<StatusOption>;
  advisors: ReadonlyArray<AdvisorOption>;
  isManager: boolean;
  currentUserId: string | null;
};

/**
 * Server half of the dashboard overview: fetches the counts through services
 * and hands plain tiles to the client renderer. A manager sees every
 * employee's open-task count; anyone else sees only their own tile. Zero-count employees are
 * omitted.
 */
export async function DashboardOverview({ stages, advisors, isManager, currentUserId }: Props) {
  const [statusIds, taskCounts] = await Promise.all([
    listActiveCaseStatusIds(),
    getOpenTaskCounts(isManager ? null : currentUserId),
  ]);
  const people = isManager ? advisors : advisors.filter((a) => a.id === currentUserId);
  return (
    <DashboardOverviewTiles
      stages={countCasesByStage(statusIds, stages).map((s) => ({
        id: s.id,
        label: s.name_he,
        count: s.count,
        color: s.color,
      }))}
      // Employees with no open tasks are left out (Kaufman, 2026-12).
      employees={people.filter((a) => (taskCounts[a.id] ?? 0) > 0).map((a) => ({
        id: a.id,
        name: formatPersonName(a.first_name, a.last_name) || '—',
        count: taskCounts[a.id] ?? 0,
        href: a.id === currentUserId ? '/tasks' : `/tasks?view=all&assignee=${a.id}`,
      }))}
    />
  );
}
