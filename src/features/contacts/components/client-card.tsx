'use client';

import { Mail, MessageCircle, Phone } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { buildWhatsAppLink } from '@/features/borrowers/domain/contact-links';
import { DeskDialButton } from '@/features/pbx/components/desk-dial-button';

import type { ClientListItem } from '../types';

import { ContactCasesTable } from './contact-cases-table';
import { ContactInitials } from './contact-initials';

const ACTION =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs text-neutral-700 transition hover:border-brand-gold-text hover:text-brand-gold-text';

/** A client's card in contacts: call / desk-dial / WhatsApp / email, and their cases. */
export function ClientCard({ client }: { client: ClientListItem }) {
  const t = useTranslations('contacts');
  const whatsapp = buildWhatsAppLink(client.phone);
  const phones = [client.phone, client.landline].filter((p): p is string => !!p);

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4">
      <div className="mb-3 flex items-start gap-3">
        <ContactInitials name={client.name} large />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold text-neutral-900">{client.name}</h2>
          <p className="text-sm text-neutral-500">{t('clients.subtitle')}</p>
          <p dir="ltr" className="mt-1 text-start text-sm text-neutral-700 rtl:text-end">
            {[...phones, client.email].filter(Boolean).join(' · ') || t('clients.noDetails')}
          </p>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {phones.map((p) => (
          <a key={p} href={`tel:${p}`} className={ACTION}>
            <Phone className="size-3.5" aria-hidden="true" />
            {p === client.landline ? t('clients.callLandline') : t('card.call')}
          </a>
        ))}
        {phones.map((p) => (
          <DeskDialButton key={`desk-${p}`} phone={p} variant="chip" />
        ))}
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={ACTION}>
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {t('fields.whatsapp')}
          </a>
        )}
        {client.email && (
          <a href={`mailto:${client.email}`} className={ACTION}>
            <Mail className="size-3.5" aria-hidden="true" />
            {t('fields.email')}
          </a>
        )}
      </div>

      <h3 className="mb-1 text-sm font-semibold text-neutral-800">{t('clients.cases', { count: client.cases.length })}</h3>
      <ContactCasesTable contactId={client.id} cases={client.cases} />
    </div>
  );
}
