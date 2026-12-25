import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Phone } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { PageHeader } from '@/components/shared/page-header';
import { CallsList } from '@/features/pbx/components/calls-list';
import { DialLinksSettings } from '@/features/pbx/components/dial-links-settings';
import { MissedCallAssigneeSelect } from '@/features/pbx/components/missed-call-assignee-select';
import {
  CALLS_FILTERS,
  internalNamesById,
  matchesCallsFilter,
  parseCallsFilter,
  toCallRowView,
} from '@/features/pbx/domain/format-call';
import { matchPhones } from '@/features/pbx/services/call-matches.service';
import { listDialLinkStatus } from '@/features/pbx/services/dial-links.service';
import { getMissedCallAssignee, listRecentCalls, listStaffNamesByPhone } from '@/features/pbx/services/pbx-calls.service';
import { listAssignableProfiles } from '@/features/tasks/services/tasks.service';
import { isCurrentUserOwner } from '@/lib/auth/permissions';

type Props = { searchParams: Promise<{ filter?: string }> };

const FILTER_KEY = {
  all: 'filterAll',
  missed: 'filterMissed',
  incoming: 'filterIncoming',
  outgoing: 'filterOutgoing',
  internal: 'filterInternal',
} as const;

/** Every PBX call with its recording — the owner's screen (Kaufman, 2026-12-21). */
export default async function CallsPage({ searchParams }: Props) {
  if (!(await isCurrentUserOwner())) notFound();
  const filter = parseCallsFilter((await searchParams).filter);

  const [t, locale, calls, people, assignee, dialLinks, staffByPhone] = await Promise.all([
    getTranslations('pbx'),
    getLocale(),
    listRecentCalls(),
    listAssignableProfiles(),
    getMissedCallAssignee(),
    listDialLinkStatus(),
    listStaffNamesByPhone(),
  ]);
  const matches = await matchPhones([
    ...new Set(calls.flatMap((c) => (c.external_phone ? [c.external_phone] : []))),
  ]);
  const internalNames = internalNamesById(calls);
  const rows = calls
    .map((c) => {
      const m = c.external_phone ? matches.get(c.external_phone) : undefined;
      return toCallRowView(c, {
        locale,
        canHearRecordings: true,
        internalNames,
        staffByPhone,
        showForwardedNumber: true,
        client: m?.kind === 'client' ? { name: m.name, caseId: m.caseId } : null,
      });
    })
    .filter((r) => matchesCallsFilter(r.kind, filter));

  return (
    <div className="space-y-5">
      <PageHeader icon={<Phone />} title={t('pageTitle')} subtitle={t('pageSubtitle')} />
      <MissedCallAssigneeSelect people={people} current={assignee} />
      <DialLinksSettings
        people={people}
        extensions={Object.fromEntries(dialLinks.map((d) => [d.userId, d.extension]))}
      />
      <nav className="inline-flex items-center rounded-lg bg-neutral-100 p-0.5">
        {CALLS_FILTERS.map((f) => (
          <Link
            key={f}
            href={f === 'all' ? '/calls' : `/calls?filter=${f}`}
            aria-current={f === filter ? 'page' : undefined}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              f === filter ? 'bg-brand-black text-white shadow-sm' : 'text-neutral-700 hover:bg-white/70'
            }`}
          >
            {t(FILTER_KEY[f])}
          </Link>
        ))}
      </nav>
      <section className="rounded-xl border border-neutral-200 bg-white px-4">
        <CallsList rows={rows} showClient />
      </section>
    </div>
  );
}
