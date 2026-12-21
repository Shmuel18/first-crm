import Link from 'next/link';

import { PhoneMissed } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { TOPBAR_ICON_CLASS } from '@/components/layout/topbar-icon-class';
import { Tooltip } from '@/components/ui/tooltip';
import { isCurrentUserOwner, userHasPermission } from '@/lib/auth/permissions';

import { groupMissedCalls, isMissedIncoming } from '../domain/missed-calls';
import { listRecentCallsForMissedPanel } from '../services/pbx-calls.service';

/**
 * Topbar phone icon with the number of callers still waiting for a call-back.
 * The owner lands on the calls screen; the lead-inbox staff (view_all_leads)
 * on the missed-calls panel of the leads tab. Hidden for everyone else —
 * advisors hear about their own clients' missed calls in the bell.
 */
export async function TopbarCallsButton() {
  const [isOwner, canSeeLeads] = await Promise.all([
    isCurrentUserOwner(),
    userHasPermission('view_all_leads'),
  ]);
  if (!isOwner && !canSeeLeads) return null;

  const [t, { missed, answered }] = await Promise.all([
    getTranslations('pbx'),
    listRecentCallsForMissedPanel(),
  ]);
  const open = groupMissedCalls(missed.filter(isMissedIncoming), answered).length;
  const href = isOwner ? '/calls?filter=missed' : '/cases?view=leads';

  return (
    <Tooltip content={t('topbarCalls')}>
      <Link
        href={href}
        aria-label={t('topbarCalls')}
        className={TOPBAR_ICON_CLASS}
      >
        <PhoneMissed className="size-4" aria-hidden="true" />
        {open > 0 && (
          <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {open > 9 ? '9+' : open}
          </span>
        )}
      </Link>
    </Tooltip>
  );
}
