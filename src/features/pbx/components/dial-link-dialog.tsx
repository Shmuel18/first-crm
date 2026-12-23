'use client';

import { useState, useTransition } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { callAction } from '@/lib/actions/call-action';

import { saveDialLinkAction } from '../actions/save-dial-link';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: { id: string; name: string; extension: string | null } | null;
};

/**
 * A manager pastes an employee's ClickCall "c2c link" (IP-extensions screen →
 * edit → c2c link). The link field is masked so the link (it holds the
 * extension's secret) never sits readable on screen; it is never shown again.
 */
export function DialLinkDialog({ open, onOpenChange, person }: Props) {
  const t = useTranslations('pbx');
  const tc = useTranslations('common');
  const [extension, setExtension] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Re-seed per person on open (a reused dialog keeps the previous values).
  const [seededFor, setSeededFor] = useState<string | null>(null);
  if (open && person && seededFor !== person.id) {
    setSeededFor(person.id);
    setExtension(person.extension ?? '');
    setLink('');
    setError(null);
  }
  if (!open && seededFor !== null) setSeededFor(null);

  const save = (): void =>
    startTransition(async () => {
      if (!person) return;
      const res = await callAction(() => saveDialLinkAction({ userId: person.id, extension, link }));
      if (res.ok) {
        toast.success(t('dialLinkSaved'));
        onOpenChange(false);
        return;
      }
      setError(t(res.error === 'invalid_link' ? 'dialLinkInvalid' : res.error === 'validation' ? 'dialLinkMissing' : 'dialLinkFailed'));
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t('dialLinkTitle', { name: person?.name ?? '' })}</DialogTitle>
        <DialogDescription>{t('dialLinkHelp')}</DialogDescription>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="dial-ext">{t('dialLinkExtension')}</Label>
            <Input
              id="dial-ext"
              name="pbx-extension"
              autoComplete="off"
              inputMode="numeric"
              dir="ltr"
              value={extension}
              onChange={(e) => setExtension(e.target.value)}
              className="w-28"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dial-link">{t('dialLinkField')}</Label>
            <Input
              id="dial-link"
              name="pbx-dial-link"
              // A text input masked with CSS, NOT type="password": Chrome treats a
              // password field as a login form and autofills the office user's
              // saved username + password into these two fields.
              type="text"
              autoComplete="off"
              spellCheck={false}
              data-1p-ignore
              data-lpignore="true"
              dir="ltr"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://app.telclick.co.il/click2call.php?…"
              className="[-webkit-text-security:disc]"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tc('cancel')}
          </Button>
          <Button onClick={save} disabled={pending || !extension.trim() || !link.trim()}>
            {tc('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
