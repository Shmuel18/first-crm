'use client';

import { useState, useTransition } from 'react';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { FormField } from '@/components/shared/form-fields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { callAction } from '@/lib/actions/call-action';

import { createContactCategoryAction } from '../../actions/create-contact-category';
import { updateContactCategoryAction } from '../../actions/update-contact-category';

import type { EditableContactCategory } from '../../types';

type Props = { open: boolean; onOpenChange: (open: boolean) => void; category: EditableContactCategory | null };
type Names = { label_he: string; plural_he: string; label_en: string; plural_en: string };

const FIELDS: ReadonlyArray<{ key: keyof Names; required: boolean; dir?: 'ltr' }> = [
  { key: 'label_he', required: true },
  { key: 'plural_he', required: true },
  { key: 'label_en', required: false, dir: 'ltr' },
  { key: 'plural_en', required: false, dir: 'ltr' },
];

/** Add a category, or rename one. The parent keys it by category so it re-seeds on open. */
export function ContactCategoryDialog({ open, onOpenChange, category }: Props) {
  const t = useTranslations('settings.contactCategories');
  const tc = useTranslations('common');
  const [pending, startTransition] = useTransition();
  const [names, setNames] = useState<Names>({
    label_he: category?.label_he ?? '',
    plural_he: category?.plural_he ?? '',
    label_en: category?.label_en ?? '',
    plural_en: category?.plural_en ?? '',
  });
  const missing = !names.label_he.trim() || !names.plural_he.trim();

  const save = (): void => {
    startTransition(async () => {
      const res = await callAction(() =>
        category ? updateContactCategoryAction({ key: category.key, ...names }) : createContactCategoryAction(names),
      );
      if (res.ok) {
        toast.success(t('toast.saved'));
        onOpenChange(false);
      } else toast.error(t(res.error === 'validation' ? 'toast.validation' : 'toast.failed'));
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{category ? t('editTitle') : t('new')}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <FormField key={f.key} label={t(`fields.${f.key}`)} required={f.required}>
              <Input
                value={names[f.key]}
                dir={f.dir}
                maxLength={60}
                onChange={(e) => setNames((n) => ({ ...n, [f.key]: e.target.value }))}
              />
            </FormField>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tc('cancel')}
          </Button>
          <Button onClick={save} disabled={pending || missing} className="min-w-24">
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : tc('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
