/** "21.12.26, 13:05" in Israel time, whatever the server/browser zone. */
export function formatCallTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'he-IL', {
    timeZone: 'Asia/Jerusalem',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** 27 → "0:27", 125 → "2:05". */
export function formatCallDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export type CallKind = 'incoming' | 'outgoing' | 'missed' | 'unanswered_out' | 'ongoing';

/** Which icon/label a call row gets. */
export function callKind(c: { ended: boolean; status: string; direction: string | null }): CallKind {
  if (!c.ended) return 'ongoing';
  const out = c.direction === 'outgoing';
  if (c.status === 'answered') return out ? 'outgoing' : 'incoming';
  return out ? 'unanswered_out' : 'missed';
}
