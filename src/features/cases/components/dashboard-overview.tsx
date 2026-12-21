import { countCasesByStage } from '@/features/cases/domain/stage-counts';
import type { AdvisorOption, StatusOption } from '@/features/cases/services/case-lookups.service';
import { listActiveCaseStatusIds } from '@/features/cases/services/stage-counts.service';
import { getOpenTaskCounts } from '@/features/tasks/services/open-task-counts.service';
import { isCurrentUserOwner } from '@/lib/auth/permissions';
import { formatPersonName } from '@/lib/utils/person-name';

import { DashboardOverviewTiles } from './dashboard-overview-tiles';

type Props = {
  stages: ReadonlyArray<StatusOption>;
  advisors: ReadonlyArray<AdvisorOption>;
  currentUserId: string | null;
};

/**
 * Server half of the dashboard overview: fetches the counts through services
 * and hands plain tiles to the client renderer. Stage tiles are for everyone;
 * the per-employee open-task tiles are the OWNER's only (Kaufman,
 * 2026-12-21). Zero-count employees are omitted.
 */
export async function DashboardOverview({ stages, advisors, currentUserId }: Props) {
  const isOwner = await isCurrentUserOwner();
  const [statusIds, taskCounts] = await Promise.all([
    listActiveCaseStatusIds(),
    isOwner ? getOpenTaskCounts(null) : Promise.resolve<Record<string, number>>({}),
  ]);
  const people = isOwner ? advisors : [];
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
