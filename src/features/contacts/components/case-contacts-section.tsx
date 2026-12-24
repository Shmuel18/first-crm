import { BookUser } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { CaseBlock } from '@/features/cases/components/case-block';

import { categoryLabel } from '../domain/contact-categories';
import { listContactCategories } from '../services/contact-categories.service';
import { listCaseContactLinks, listContactDirectory } from '../services/contacts.service';

import { CaseContactsPanel } from './case-contacts-panel';

type Props = { caseId: string; canEdit: boolean };

/** Case page block: every contact on the case, each opening its card. Streams in. */
export async function CaseContactsSection({ caseId, canEdit }: Props) {
  const [links, directory, categories, t] = await Promise.all([
    listCaseContactLinks(caseId),
    listContactDirectory(),
    listContactCategories(),
    getTranslations('contacts'),
  ]);
  const byId = new Map(directory.map((c) => [c.id, c]));
  const onCase = links.flatMap((l) => {
    const c = byId.get(l.contactId);
    return c ? [{ id: c.id, name: c.name, label: c.bankName ?? categoryLabel(categories, c.kind), explicit: l.explicit }] : [];
  });
  const linked = new Set(onCase.map((c) => c.id));

  return (
    <CaseBlock title={t('onCase.title')} icon={<BookUser />} rightSlot={<span className="text-xs text-neutral-500">{onCase.length}</span>}>
      <CaseContactsPanel
        caseId={caseId}
        contacts={onCase}
        options={directory
          .filter((c) => !linked.has(c.id))
          .map((c) => ({ id: c.id, label: c.name, hint: c.bankName ?? categoryLabel(categories, c.kind) }))}
        canEdit={canEdit}
      />
    </CaseBlock>
  );
}
