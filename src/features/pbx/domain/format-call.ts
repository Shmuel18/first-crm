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

/** One call as the list renders it — formatted on the server. */
export type CallRowView = {
  callId: string;
  kind: CallKind;
  timeLabel: string;
  durationLabel: string | null;
  agent: string | null;
  phone: string | null;
  /** Null unless the viewer may hear recordings (owner only) and one exists. */
  recordingUrl: string | null;
  client: { name: string; caseId: string } | null;
};

export function toCallRowView(
  c: {
    call_id: string; ended: boolean; status: string; direction: string | null;
    started_at: string; duration_sec: number | null; agent: string | null;
    external_phone: string | null; recording_url: string | null;
  },
  opts: { locale: string; canHearRecordings: boolean; client?: { name: string; caseId: string } | null },
): CallRowView {
  const rec = c.recording_url?.startsWith('https://') ? c.recording_url : null;
  return {
    callId: c.call_id,
    kind: callKind(c),
    timeLabel: formatCallTime(c.started_at, opts.locale),
    // Only a real conversation has a length worth showing — on an unanswered
    // call ClickCall's duration is ring time, which read like a short call.
    durationLabel: c.status === 'answered' && c.duration_sec ? formatCallDuration(c.duration_sec) : null,
    agent: c.agent,
    phone: c.external_phone,
    recordingUrl: opts.canHearRecordings ? rec : null,
    client: opts.client ?? null,
  };
}

export const CALLS_FILTERS = ['all', 'missed', 'incoming', 'outgoing'] as const;
export type CallsFilter = (typeof CALLS_FILTERS)[number];

export function parseCallsFilter(raw: string | undefined): CallsFilter {
  return CALLS_FILTERS.find((f) => f === raw) ?? 'all';
}

/** Calls-screen tabs: missed = callers nobody answered (an outgoing call the
 *  client didn't pick up is not "missed" — it stays under outgoing; Kaufman
 *  found the mix confusing, 2026-12-22); in/out = by direction. */
export function matchesCallsFilter(kind: CallKind, filter: CallsFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'missed') return kind === 'missed';
  if (filter === 'incoming') return kind === 'incoming' || kind === 'missed';
  return kind === 'outgoing' || kind === 'unanswered_out';
}
