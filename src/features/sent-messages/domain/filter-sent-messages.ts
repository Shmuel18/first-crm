import type { SentMessage, SentMessagesFilter } from '../types';

/** Israel calendar day (YYYY-MM-DD) of an ISO timestamp. */
const israelDay = (iso: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(iso));

/**
 * Applies the list filters (pure). `q` matches client, subject, recipient or
 * body, case-insensitive; `from`/`to` are inclusive Israel calendar days.
 */
export function filterSentMessages(
  messages: ReadonlyArray<SentMessage>,
  f: SentMessagesFilter,
): SentMessage[] {
  const q = f.q.trim().toLowerCase();
  return messages.filter((m) => {
    if (f.channel && m.channel !== f.channel) return false;
    if (f.sender && m.senderId !== f.sender) return false;
    const day = israelDay(m.createdAt);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (!q) return true;
    return [m.clientLabel, m.subject, m.recipient ?? '', m.body].some((s) =>
      s.toLowerCase().includes(q),
    );
  });
}
