'use client';

import { useMemo, useState } from 'react';

import { Loader2 } from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export type PickOption = { id: string; label: string; hint?: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  searchPlaceholder: string;
  emptyText: string;
  options: ReadonlyArray<PickOption>;
  pending: boolean;
  onPick: (id: string) => void;
};

/** A searchable one-click list in a dialog (pick a case to link, a duplicate to merge…). */
export function PickFromListDialog(props: Props) {
  const { open, onOpenChange, title, searchPlaceholder, emptyText, options, pending, onPick } = props;
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q)) : options;
    return list.slice(0, 50);
  }, [options, query]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="h-9 w-full rounded-lg border border-neutral-200 px-3 text-sm focus:outline-none focus-visible:border-brand-gold-text"
        />
        <ul className="max-h-80 divide-y divide-neutral-100 overflow-y-auto">
          {visible.length === 0 && <li className="py-4 text-center text-xs text-neutral-500">{emptyText}</li>}
          {visible.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => onPick(o.id)}
                className="flex w-full items-center justify-between gap-2 px-2 py-2 text-start text-sm transition hover:bg-brand-gold-soft disabled:opacity-60"
              >
                <span className="truncate text-neutral-900">{o.label}</span>
                {o.hint && <span className="shrink-0 text-xs text-neutral-500">{o.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
        {pending && <Loader2 className="mx-auto size-4 animate-spin text-neutral-400" aria-hidden="true" />}
      </DialogContent>
    </Dialog>
  );
}
