'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { NativeSelect } from '@/components/shared/form-fields';
import { callAction } from '@/lib/actions/call-action';
import { formatPersonName } from '@/lib/utils/person-name';

import { setMissedCallAssigneeAction } from '../actions/set-missed-call-assignee';

type Person = { id: string; first_name: string | null; last_name: string | null };

type Props = { people: ReadonlyArray<Person>; current: string | null };

/** Owner-only picker on the calls screen: who gets missed-call tasks. */
export function MissedCallAssigneeSelect({ people, current }: Props) {
  const t = useTranslations('pbx');
  const [value, setValue] = useState(current ?? '');

  async function save(next: string): Promise<void> {
    const prev = value;
    setValue(next);
    const res = await callAction(() => setMissedCallAssigneeAction(next || null));
    if (res.ok) toast.success(t('assigneeSaved'));
    else {
      setValue(prev);
      toast.error(t('assigneeFailed'));
    }
  }

  return (
    <label className="flex flex-wrap items-center gap-2 text-sm text-neutral-700">
      <span>{t('assigneeLabel')}</span>
      <NativeSelect
        value={value}
        onChange={(e) => void save(e.target.value)}
        className="w-auto min-w-44"
        aria-label={t('assigneeLabel')}
      >
        <option value="">{t('assigneeNone')}</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {formatPersonName(p.first_name, p.last_name)}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
