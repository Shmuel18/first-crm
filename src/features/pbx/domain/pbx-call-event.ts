/**
 * One ClickCall webhook, reduced to what merges into a pbx_calls row
 * (migration 263). ClickCall posts JSON with these keys (seen on prod
 * 2026-12-21): event, status, raw_status, direction, caller, callee, line,
 * queue, agent, extension, duration, start_time, end_time, call_id,
 * recording_url. Early events (ringing/answer) leave most of them blank.
 *
 * Keep in sync with the backfill block in 263_pbx_calls.sql.
 */
export type PbxCallEvent = {
  callId: string;
  status: string;
  ended: boolean;
  direction: string | null;
  externalPhone: string | null;
  line: string | null;
  queue: string | null;
  agent: string | null;
  durationSec: number | null;
  recordingUrl: string | null;
};

/**
 * Comparable form of a phone: digits only, Israeli +972 folded to a leading 0.
 * Applied to BOTH the PBX number and borrower/lead phones before matching
 * (stored phones keep a foreign number as typed, with + and spaces). Null when
 * fewer than 7 digits remain — too short to identify anyone.
 */
export function phoneMatchKey(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('972')) d = '0' + d.slice(3);
  return d.length >= 7 ? d : null;
}

/**
 * True for a number outside the office. Calls between two extensions
 * (Kaufman ringing the secretary) come through with a short extension
 * ("200") or ClickCall's internal id ("1674745827") as the "phone" — those
 * are not clients and must not show up anywhere. Israeli numbers start with
 * 0; the few 1-prefixed public numbers are 1-800/1-700/1-599/1-801/1-809.
 * Takes a phoneMatchKey() value.
 */
export function isExternalPhone(key: string | null): boolean {
  if (!key) return false;
  return key.startsWith('0') || /^1(800|801|700|599|809)/.test(key);
}

/** Same rule as isExternalPhone, as a PostgREST or() filter on external_phone. */
export const EXTERNAL_PHONE_OR_FILTER =
  'external_phone.like.0*,external_phone.like.1800*,external_phone.like.1801*,external_phone.like.1700*,external_phone.like.1599*,external_phone.like.1809*';

const NON_TERMINAL_EVENTS = new Set(['ringing', 'answer', '']);

function field(body: Record<string, unknown>, key: string): string | null {
  const v = body[key];
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length > 0 ? t : null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Null when the body isn't a call event (no call_id) — e.g. a URL probe. */
export function parsePbxCallEvent(body: unknown): PbxCallEvent | null {
  if (!isRecord(body)) return null;
  const callId = field(body, 'call_id');
  if (!callId) return null;
  const event = (field(body, 'event') ?? '').toLowerCase();
  const direction = field(body, 'direction')?.toLowerCase() ?? null;
  const rawPhone = field(body, direction === 'outgoing' ? 'callee' : 'caller');
  const duration = field(body, 'duration');
  return {
    callId,
    status: field(body, 'status')?.toLowerCase() ?? (event || 'unknown'),
    ended: !NON_TERMINAL_EVENTS.has(event),
    direction,
    externalPhone: rawPhone ? phoneMatchKey(rawPhone) : null,
    line: field(body, 'line'),
    queue: field(body, 'queue'),
    agent: field(body, 'agent'),
    durationSec: duration && /^\d+$/.test(duration) ? Number(duration) : null,
    recordingUrl: field(body, 'recording_url'),
  };
}
