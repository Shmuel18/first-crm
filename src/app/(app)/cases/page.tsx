import { Suspense } from 'react';

import { getTranslations } from 'next-intl/server';

import { CasesCardList } from '@/features/cases/components/cases-card-list';
import { CasesEmptyState } from '@/features/cases/components/cases-empty-state';
import { CasesRealtimeRefresh } from '@/features/cases/components/cases-realtime-refresh';
import { CasesSortControl } from '@/features/cases/components/cases-sort-control';
import { CasesTable } from '@/features/cases/components/cases-table';
import { ClearFiltersButton } from '@/features/cases/components/clear-filters-button';
import { DashboardFiltersBar } from '@/features/cases/components/dashboard-filters-bar';
import { DashboardOverview } from '@/features/cases/components/dashboard-overview';
import { DashboardUrlMemory } from '@/features/cases/components/dashboard-url-memory';
import { DashboardViewSelector } from '@/features/cases/components/dashboard-view-selector';
import { DashboardWelcomeBanner } from '@/features/cases/components/dashboard-welcome-banner';
import {
  DEFAULT_CASE_VIEW,
  distinctCaseValues,
  filterCases,
  parseCaseView,
  parseDashboardFilters,
} from '@/features/cases/domain/case-filters';
import { AUTO_ARCHIVED_STATUS_KEYS } from '@/features/cases/domain/case-state';
import { NlQueryBar } from '@/features/cases/components/nl-query-bar';
import { getAttentionReasons } from '@/features/cases/services/case-attention.service';
import { getUnreadCaseIds } from '@/features/cases/services/case-review.service';
import { getCasesDashboardBootstrap } from '@/features/cases/services/cases-dashboard-bootstrap.service';
import { listCases } from '@/features/cases/services/cases.service';
import { isAiFeatureActive } from '@/lib/ai/flags';
import { getAiFeatureSettings } from '@/lib/ai/flags.server';
import { createClient } from '@/lib/supabase/server';
import { LeadsCardList } from '@/features/leads/components/leads-card-list';
import { LeadsTable } from '@/features/leads/components/leads-table';
import { LeadsToolbar } from '@/features/leads/components/leads-toolbar';
import { listLeads } from '@/features/leads/services/leads.service';
import { MissedCallsPanel } from '@/features/pbx/components/missed-calls-panel';
import type { CaseEditGate } from '@/features/cases/domain/case-edit-gate';
import { getCurrentUser, isCurrentUserAdmin, userHasPermission, userHasPermissions } from '@/lib/auth/permissions';
import { timeAsync } from '@/lib/perf/timing';

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function EmptyMessage({ text }: { text: string }) {
  return <p className="px-6 py-12 text-center text-sm text-neutral-500">{text}</p>;
}

export default async function CasesListPage({ searchParams }: Props) {
  const sp = await searchParams;
  // Which rows to FETCH only depends on an explicit leads/archive param; the
  // default tab ("needs attention") reads the same active set as "active".
  const fetchView = parseCaseView(sp);
  const filters = parseDashboardFilters(sp);

  const isArchive = fetchView === 'archive';
  // Fetch the full active/archive set (no SQL pagination). At Kaufman scale
  // (~80 cases) this is one cheap query, and it lets the instant client-side
  // search (name / national-id / case-number), the column sort, and the
  // derived filters operate over EVERY case rather than only the first
  // loaded page. Revisit (move search server-side) only if the book ever
  // grows into the many hundreds.
  const casesPromise =
    fetchView === 'leads'
      ? null
      : timeAsync(
          'cases.page.listCases',
          () =>
            // NOTE: advisor is intentionally NOT filtered server-side. The
            // dashboard filters by advisor client-side (filterCases) so it can
            // match the RESPONSIBLE advisor OR an ASSOCIATED advisor (mig 146);
            // a server-side eq on assigned_advisor_id would drop associated-only
            // cases before that runs. The set is ~80 rows, already fully loaded.
            listCases({
              isArchived: isArchive,
              statusIds: filters.stage,
            }),
          { view: fetchView },
        );
  const leadsPromise =
    fetchView === 'leads'
      ? timeAsync('cases.page.listLeads', () => listLeads(), { view: fetchView })
      : null;

  const [bootstrap, t, leads, isManager, editPerms, currentUser, aiSettings, canUseNlQueries] =
    await Promise.all([
      timeAsync('cases.page.bootstrap', () => getCasesDashboardBootstrap(), { view: fetchView }),
      getTranslations('dashboard'),
      leadsPromise,
      isCurrentUserAdmin(),
      userHasPermissions('edit_any_case', 'edit_own_case', 'change_case_status', 'assign_case_to_user'),
      getCurrentUser(),
      createClient().then(getAiFeatureSettings),
      userHasPermission('use_ai_queries'),
    ]);
  // "Ask the system" (ai-v2-spec.md §5) — flag+permission gated; off means
  // the dashboard renders pixel-identical to today (§0.1).
  const view = parseCaseView(sp, DEFAULT_CASE_VIEW);
  const showNlQuery = canUseNlQueries && isAiFeatureActive(aiSettings, 'nl_queries');

  const {
    profile,
    statusOptions,
    bankOptions,
    advisorOptions,
    counts,
    leadsCount,
    canViewAll,
  } = bootstrap;

  // Inline-edit authority for the dashboard cells. Computed per-row from this
  // gate (NOT canViewAll — that's only the visibility scope). The DB enforces
  // the same rules; this keeps the inline controls honest for view-only roles.
  const editGate: CaseEditGate = {
    canChangeStatus: editPerms.change_case_status === true,
    canAssignAdvisor: editPerms.assign_case_to_user === true,
    editAny: editPerms.edit_any_case === true,
    editOwn: editPerms.edit_own_case === true,
    userId: currentUser?.id ?? null,
  };

  let chrome: React.ReactNode = null;
  let scrollContent: React.ReactNode;
  let attentionCount = 0;
  let overview: React.ReactNode = null;
  if (view === 'leads') {
    const leadRows = leads ?? [];
    chrome = <LeadsToolbar assignees={advisorOptions} />;
    const leadsList =
      leadRows.length === 0 ? (
        <EmptyMessage text={t('viewTabs.leadsEmpty')} />
      ) : (
        <>
          {/* Same breakpoint as the cases dashboard: the table needs ~900px
              of comfort width, so switch to cards below xl. */}
          <div className="xl:hidden">
            <LeadsCardList leads={leadRows} />
          </div>
          <div className="hidden xl:block">
            <LeadsTable leads={leadRows} />
          </div>
        </>
      );
    scrollContent = (
      <>
        <Suspense fallback={null}>
          <MissedCallsPanel assignees={advisorOptions} />
        </Suspense>
        {leadsList}
      </>
    );
  } else {
    if (!casesPromise) throw new Error('cases page data was not requested');
    const cases = await casesPromise;
    // Manager-only unread stars (mig 219): [] for everyone else / when off.
    // Not in the archive view — stars are about the ACTIVE working set.
    const unreadCaseIds = isArchive ? [] : await getUnreadCaseIds(cases, isManager);
    // "Needs attention" tab: only cases with a reason to act, each labelled.
    const attention =
      view === 'attention' ? await getAttentionReasons(cases) : undefined;
    const listed = attention ? cases.filter((c) => c.id in attention) : cases;
    if (attention) attentionCount = listed.length;
    // The filters, the column sort, and the header search box all operate
    // over the full set fetched above. Closed/frozen/stuck cases auto-archive
    // (migrations 226/227), so the active fetch already excludes them.
    //
    // Ordering is deliberately NOT applied here: the column sort is owned by
    // the client (CasesTable / CasesCardList read the same sort/dir params via
    // nuqs and reorder instantly, shallow). Sorting server-side too baked the
    // sorted order into the rows, so cancelling the sort (3rd header click)
    // left the list exactly as it was until a manual page refresh. The client
    // reads the URL during SSR as well, so the first paint is still ordered.
    const visible = filterCases(listed, filters);
    // Free-text picker options, derived from the loaded set (no extra query).
    // Referrer stays manager-only; the insurance agent is open to everyone —
    // the list can only contain agents from cases the viewer already sees.
    const referrerOptions = isManager
      ? distinctCaseValues(cases, (c) => c.referrer_name)
      : [];
    const insuranceAgentOptions = distinctCaseValues(cases, (c) => c.insurance_agent_name);
    // The ACTIVE view's stage filter drops the auto-archiving statuses —
    // matching cases live in the archive, so selecting one there can only
    // produce the empty state. The archive view keeps the full list.
    const stageFilterOptions = isArchive
      ? statusOptions
      : statusOptions.filter(
          (s) => !(AUTO_ARCHIVED_STATUS_KEYS as readonly string[]).includes(s.key),
        );
    if (!isArchive) {
      overview = (
        <DashboardOverview
          stages={stageFilterOptions}
          advisors={advisorOptions}
          isManager={isManager}
          currentUserId={currentUser?.id ?? null}
        />
      );
    }
    chrome = (
      <>
        {showNlQuery && <NlQueryBar />}
        <DashboardFiltersBar
          statusOptions={stageFilterOptions}
          bankOptions={bankOptions}
          advisorOptions={advisorOptions}
          canFilterByAdvisor={canViewAll}
          referrerOptions={referrerOptions}
          canFilterByReferrer={isManager}
          insuranceAgentOptions={insuranceAgentOptions}
        />
      </>
    );
    scrollContent =
      cases.length === 0 ? (
        <CasesEmptyState />
      ) : listed.length === 0 ? (
        <EmptyMessage text={t('viewTabs.attentionEmpty')} />
      ) : visible.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm text-neutral-500">{t('filters.noMatches')}</p>
          <div className="mt-4 flex justify-center">
            <ClearFiltersButton label={t('filters.clearFilters')} />
          </div>
        </div>
      ) : (
        <>
          {/* Cards up to ~iPad landscape; the table needs ~1100px of comfort
              width, so we only switch at xl (1280px). Between md (768) and
              xl the table used to horizontally-scroll without indication,
              clipping the bank + advisor columns out of sight. */}
          <CasesSortControl />
          <div className="xl:hidden">
            <CasesCardList
              cases={visible}
              statusOptions={statusOptions}
              advisorOptions={advisorOptions}
              canViewAll={canViewAll}
              editGate={editGate}
              unreadCaseIds={unreadCaseIds}
              attentionReasons={attention}
            />
          </div>
          <div className="hidden xl:block">
            <CasesTable
              cases={visible}
              statusOptions={statusOptions}
              bankOptions={bankOptions}
              advisorOptions={advisorOptions}
              canViewAll={canViewAll}
              editGate={editGate}
              unreadCaseIds={unreadCaseIds}
              attentionReasons={attention}
            />
          </div>
        </>
      );
  }

  // The (app) layout's <main> is the scroll viewport now, so the dashboard
  // just goes full-bleed by cancelling the layout's p-6 with -m-6. Sticky
  // bits (the table header) anchor to the layout's scroll container.
  return (
    <div className="-m-4 sm:-m-6 bg-brand-surface">
      <CasesRealtimeRefresh initialActiveCount={counts.active} />
      {/* Records the current filters-in-url so "back" from a case returns
          here with the same filters instead of a reset dashboard. */}
      <DashboardUrlMemory />
      <DashboardWelcomeBanner firstName={profile?.first_name ?? ''} />
      {overview}
      <DashboardViewSelector
        defaultView={DEFAULT_CASE_VIEW}
        attentionCount={attentionCount}
        activeCount={counts.active}
        archivedCount={counts.archived}
        leadsCount={leadsCount}
      />
      {chrome}
      {scrollContent}
      {/* Mobile-only tail spacer. The page goes full-bleed via the -m-* above,
          which also cancels the layout's bottom padding that clears the fixed
          bottom-nav — without this the last row hides behind the tab bar. */}
      <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden" />
    </div>
  );
}
