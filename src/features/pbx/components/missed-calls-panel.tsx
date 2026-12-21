import { getLocale } from 'next-intl/server';

import { userHasPermission } from '@/lib/auth/permissions';

import { formatCallTime } from '../domain/format-call';
import { groupMissedCalls, isMissedIncoming } from '../domain/missed-calls';
import { matchPhones } from '../services/call-matches.service';
import { listRecentCallsForMissedPanel } from '../services/pbx-calls.service';

import { MissedCallsList, type MissedCallRow } from './missed-calls-list';

type Assignee = { id: string; first_name: string | null; last_name: string | null };

type Props = { assignees: ReadonlyArray<Assignee> };

/**
 * Top of the leads screen: numbers that called the office (PBX, mig 263) and
 * weren't answered. Office-wide inbox, so the same audience as all leads
 * (view_all_leads). Renders nothing when there's nothing to do.
 */
export async function MissedCallsPanel({ assignees }: Props) {
  if (!(await userHasPermission('view_all_leads'))) return null;

  const { missed, answered } = await listRecentCallsForMissedPanel();
  const groups = groupMissedCalls(missed.filter(isMissedIncoming), answered);
  if (groups.length === 0) return null;

  const [matches, locale] = await Promise.all([
    matchPhones(groups.map((g) => g.phone)),
    getLocale(),
  ]);
  const rows: MissedCallRow[] = groups.map((g) => ({
    phone: g.phone,
    count: g.count,
    lastAtLabel: formatCallTime(g.lastAt, locale),
    match: matches.get(g.phone) ?? null,
  }));

  return <MissedCallsList rows={rows} assignees={assignees} />;
}
