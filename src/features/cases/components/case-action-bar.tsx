import Link from 'next/link';

import { Calculator, Check, ClipboardList, Folder } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { ACTION_BUTTON_CLASS, ACTION_ICON_CLASS, ACTION_LABEL_CLASS } from '@/components/shared/action-bar-button';
import { Tooltip } from '@/components/ui/tooltip';
import { CaseCallsButton } from '@/features/pbx/components/case-calls-button';
import { CaseActionTaskPopover } from '@/features/tasks/components/case-action-task-popover';
import {
  getCaseOption,
  listAssignableProfiles,
  listTasksForCase,
} from '@/features/tasks/services/tasks.service';
import { listRenderedTemplatesForCase } from '@/features/templates/services/templates.service';
import { isAiFeatureActive } from '@/lib/ai/flags';
import { getAiFeatureSettings } from '@/lib/ai/flags.server';
import { userHasPermission } from '@/lib/auth/permissions';
import { parseLocale } from '@/lib/i18n/direction';
import { createClient } from '@/lib/supabase/server';
import { asCaseId } from '@/lib/types/branded';

import type { EmailRecipient } from '../domain/email-recipients';
import { CaseBackButton } from './case-back-button';
import { CaseMoreMenu } from './case-more-menu';
import { EditableStatusCell } from './editable-status-cell';
import { GenerateBankPdfButton } from './generate-bank-pdf-button';
import { ScheduleMeetingButton } from './schedule-meeting-button';
import { SendClientMessageButton } from './send-client-message-button';
import type { StatusOption } from '../services/case-lookups.service';

type ActionBarProps = {
  caseId: string;
  /** Kept for the task / meeting children that need a case identifier even
      though the header no longer shows the number visibly. */
  caseNumber: string;
  statusId: string | null;
  statusName: string | null;
  statusColor: string | null;
  statusOptions: ReadonlyArray<StatusOption>;
  caseTypePrimary: string | null;
  caseTypeSecondary: string | null;
  borrowerNames: string;
  primaryBorrower: {
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    phone: string | null;
  } | null;
  /** Everyone on the case with an address — the recipient picker's options. */
  emailRecipients: ReadonlyArray<EmailRecipient>;
  hasDocumentAlerts?: boolean;
  lastSavedAt?: string;
  isArchived: boolean;
  canArchive: boolean;
  canRestore: boolean;
  canDelete: boolean;
  canReturnToLead: boolean;
  /** can_edit_case AND change_case_status — gates the inline status cell. */
  canChangeStatus: boolean;
};

export async function CaseActionBar({
  caseId,
  caseNumber,
  statusId,
  statusName,
  statusColor,
  statusOptions,
  caseTypePrimary,
  caseTypeSecondary,
  borrowerNames,
  primaryBorrower,
  emailRecipients,
  hasDocumentAlerts,
  lastSavedAt,
  isArchived,
  canArchive,
  canRestore,
  canDelete,
  canReturnToLead,
  canChangeStatus,
}: ActionBarProps) {
  const t = await getTranslations('case.actionBar');
  const tl = (k: string): string => t(`labels.${k}`);
  const tc = await getTranslations('common');
  const locale = parseLocale(await getLocale());
  const brandedCaseId = asCaseId(caseId);
  // Hoisted up from CaseTasksBlock + the legacy CaseActionTaskButton: the
  // popover trigger needs the list of open tasks, the assignee picker, and
  // the case-option label for the create form. One Promise.all keeps the
  // action bar's render path cheap.
  const [assignees, tasks, caseOption, templates, aiSettings, canUseAiAssistant] =
    await Promise.all([
      listAssignableProfiles(),
      listTasksForCase(brandedCaseId),
      getCaseOption(brandedCaseId, locale),
      listRenderedTemplatesForCase({
        clientName:
          [primaryBorrower?.firstName, primaryBorrower?.lastName].filter(Boolean).join(' ') ||
          borrowerNames,
        caseNumber,
        locale,
      }),
      createClient().then(getAiFeatureSettings),
      userHasPermission('use_ai_assistant'),
    ]);
  // Case briefing now lives in the global assistant bubble ("summarize this
  // case" → the same rich briefing), so the standalone button was removed. AI
  // draft-assist inside the compose dialog stays flag+permission gated.
  const showAiDraft = canUseAiAssistant && isAiFeatureActive(aiSettings, 'message_drafting');

  return (
    <div className="bg-brand-gold-soft text-neutral-900 sticky top-[-1rem] sm:top-[-1.5rem] z-20 shadow-sm -mx-4 px-4 sm:-mx-6 sm:px-6 py-3 border-b border-brand-gold/20">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Tooltip content={tc('back')}>
            <CaseBackButton
              ariaLabel={tc('back')}
              locale={locale}
              className="tap-target inline-flex items-center justify-center size-7 border border-neutral-300 hover:border-brand-gold-text text-neutral-700 hover:text-brand-gold-text bg-white/60 rounded-md transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold-text/50"
            />
          </Tooltip>

          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="font-display text-base font-semibold truncate max-w-md">
              {borrowerNames || t('withBorrowers')}
            </span>
            <EditableStatusCell
              caseId={caseId}
              currentStatusId={statusId}
              currentStatusName={statusName}
              currentStatusColor={statusColor}
              options={statusOptions}
              canEdit={canChangeStatus}
            />
            {(caseTypePrimary || caseTypeSecondary) && (
              // Brand-aligned pills (soft gold + gold text, rounded-full) —
              // matches the +Add / sub-tab pill family used elsewhere on
              // the page, replacing the previous plain 10px white chip.
              <span className="hidden md:inline-flex items-center gap-1.5 ms-1">
                {caseTypePrimary && (
                  <span className="inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-full bg-brand-gold-soft border border-brand-gold/40 text-brand-gold-text">
                    {caseTypePrimary}
                  </span>
                )}
                {caseTypeSecondary && (
                  <span className="inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-full bg-brand-gold-soft border border-brand-gold/40 text-brand-gold-text">
                    + {caseTypeSecondary}
                  </span>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Phone: its own full-width row, wrapping into two lines (not a
            horizontal scroller — that would clip the task popover). */}
        <div className="flex w-full flex-wrap items-center justify-center gap-0.5 md:w-auto md:shrink-0 md:flex-nowrap">
          <ActionIcon icon={Calculator} title={t('actions.calculator')} label={tl('calculator')} href={`/cases/${caseId}/simulators/mix`} />
          <ActionIcon
            icon={ClipboardList}
            title={t('actions.history')}
            label={tl('history')}
            href={`/cases/${caseId}/history`}
          />
          <ActionIcon
            icon={Folder}
            title={t('actions.documents')}
            label={tl('documents')}
            hasAlert={hasDocumentAlerts}
            href={`/cases/${caseId}/documents`}
          />
          <SendClientMessageButton
            caseId={caseId}
            title={t('actions.sendMessage')}
            label={tl('sendMessage')}
            borrower={primaryBorrower}
            emailRecipients={emailRecipients}
            templates={templates}
            aiDraftEnabled={showAiDraft}
          />
          <SendClientMessageButton
            variant="emails"
            caseId={caseId}
            title={t('actions.emails')}
            label={tl('emails')}
            borrower={primaryBorrower}
            emailRecipients={emailRecipients}
            templates={templates}
            aiDraftEnabled={showAiDraft}
          />
          <CaseCallsButton caseId={caseId} />
          <CaseActionTaskPopover
            caseId={caseId}
            caseNumber={caseNumber}
            tasks={tasks}
            assignees={assignees}
            caseOption={caseOption}
            locale={locale}
            title={t('actions.assignTask')}
            label={tl('assignTask')}
          />
          <ScheduleMeetingButton
            title={t('actions.calendar')}
            label={tl('calendar')}
            clientLabel={borrowerNames || `${t('caseLabel')} ${caseNumber}`}
          />
          <GenerateBankPdfButton caseId={caseId} title={t('actions.generatePdf')} label={tl('generatePdf')} />
          <CaseMoreMenu
            caseId={caseId}
            isArchived={isArchived}
            canArchive={canArchive}
            canRestore={canRestore}
            canDelete={canDelete}
            canReturnToLead={canReturnToLead}
          />
        </div>
      </div>

      {lastSavedAt && (
        <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-emerald-700">
          <Check className="size-3" />
          <span>
            {tc('savedAgo')} {lastSavedAt}
          </span>
        </div>
      )}
    </div>
  );
}

function ActionIcon({
  icon: Icon,
  title,
  label,
  hasAlert,
  href,
  comingSoonLabel,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: 'true' }>;
  title: string;
  /** One-word caption shown under the icon. */
  label: string;
  hasAlert?: boolean;
  href?: string;
  /** When set, renders as a disabled button with a "title · {label}" tooltip
      so the affordance is honest about being unwired. Used for phase-2 features
      whose buttons exist in the design but have no handler yet. */
  comingSoonLabel?: string;
}) {
  const isDisabled = !!comingSoonLabel;
  const className = isDisabled
    ? `${ACTION_BUTTON_CLASS} cursor-not-allowed text-neutral-400 opacity-50`
    : ACTION_BUTTON_CLASS;
  const content = (
    <>
      <Icon className={ACTION_ICON_CLASS} aria-hidden="true" />
      <span className={ACTION_LABEL_CLASS}>{label}</span>
      {hasAlert && (
        <span
          aria-hidden="true"
          className="absolute top-1.5 start-2 size-1.5 bg-brand-gold-text rounded-full ring-2 ring-brand-gold-soft"
        />
      )}
    </>
  );

  const tooltipContent = isDisabled ? `${title} · ${comingSoonLabel}` : title;

  const trigger = isDisabled ? (
    <button type="button" aria-label={tooltipContent} disabled className={className}>
      {content}
    </button>
  ) : href ? (
    <Link href={href} aria-label={title} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" aria-label={title} className={className}>
      {content}
    </button>
  );

  return <Tooltip content={tooltipContent}>{trigger}</Tooltip>;
}
