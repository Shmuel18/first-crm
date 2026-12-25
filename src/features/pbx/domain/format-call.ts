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

export type CallKind =
  | 'incoming' | 'outgoing' | 'missed' | 'unanswered_out' | 'ongoing'
  | 'internal' | 'internal_missed';

type KindInput = {
  ended: boolean; status: string; direction: string | null;
  internal_from?: string | null; internal_to?: string | null; internal_from_id?: string | null;
};

const isInternal = (c: KindInput): boolean => Boolean(c.internal_from || c.internal_to || c.internal_from_id);

/** Which icon/label a call row gets. */
export function callKind(c: KindInput): CallKind {
  if (!c.ended) return 'ongoing';
  if (isInternal(c)) return c.status === 'answered' ? 'internal' : 'internal_missed';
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
  /** Who called whom, for an extension-to-extension call. */
  internal: { from: string | null; to: string | null } | null;
  /** The PBX sent the call on to a mobile: whose (staff name), or the number
   *  when the viewer may see it. Null when it wasn't forwarded. */
  forwarded: { name: string | null; phone: string | null } | null;
};

export function toCallRowView(
  c: {
    call_id: string; ended: boolean; status: string; direction: string | null;
    started_at: string; duration_sec: number | null; agent: string | null;
    external_phone: string | null; recording_url: string | null;
    internal_from?: string | null; internal_from_id?: string | null; internal_to?: string | null;
    forwarded_to?: string | null;
  },
  opts: {
    locale: string; canHearRecordings: boolean; client?: { name: string; caseId: string } | null;
    /** Internal id → person, learned from other calls (a leg may name only the id). */
    internalNames?: ReadonlyMap<string, string>;
    /** Staff mobile (match key) → name, to say whose phone a call was forwarded to. */
    staffByPhone?: ReadonlyMap<string, string>;
    /** Show a forwarded-to number nobody on staff owns (owner screen only). */
    showForwardedNumber?: boolean;
  },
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
    internal: isInternal(c)
      ? {
          from: c.internal_from ?? (c.internal_from_id ? opts.internalNames?.get(c.internal_from_id) ?? null : null),
          to: c.internal_to ?? null,
        }
      : null,
    forwarded: c.forwarded_to
      ? {
          name: opts.staffByPhone?.get(c.forwarded_to) ?? null,
          phone: opts.showForwardedNumber ? c.forwarded_to : null,
        }
      : null,
  };
}

export const CALLS_FILTERS = ['all', 'missed', 'incoming', 'outgoing', 'internal'] as const;
export type CallsFilter = (typeof CALLS_FILTERS)[number];

export function parseCallsFilter(raw: string | undefined): CallsFilter {
  return CALLS_FILTERS.find((f) => f === raw) ?? 'all';
}

/** Internal id → person name, from the legs that name the caller. */
export function internalNamesById(
  calls: ReadonlyArray<{ internal_from: string | null; internal_from_id: string | null }>,
): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of calls) if (c.internal_from && c.internal_from_id) m.set(c.internal_from_id, c.internal_from);
  return m;
}

/** Calls-screen tabs: missed = callers nobody answered (an outgoing call the
 *  client didn't pick up is not "missed" — it stays under outgoing; Kaufman
 *  found the mix confusing, 2026-12-22); in/out = by direction. */
export function matchesCallsFilter(kind: CallKind, filter: CallsFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'missed') return kind === 'missed';
  if (filter === 'incoming') return kind === 'incoming' || kind === 'missed';
  if (filter === 'internal') return kind === 'internal' || kind === 'internal_missed';
  return kind === 'outgoing' || kind === 'unanswered_out';
}
