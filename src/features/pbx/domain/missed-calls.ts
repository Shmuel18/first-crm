/** A pbx_calls row as the screens read it (migration 263). */
export type PbxCall = {
  call_id: string;
  direction: string | null;
  status: string;
  ended: boolean;
  external_phone: string | null;
  agent: string | null;
  duration_sec: number | null;
  recording_url: string | null;
  started_at: string;
  /** Extension-to-extension calls only (migration 265). */
  internal_from: string | null;
  internal_from_id: string | null;
  internal_to: string | null;
  /** Mobile the PBX forwarded an incoming call to (migration 269). */
  forwarded_to: string | null;
};

/** Who a calling number belongs to, as far as the CURRENT user may see. */
export type CallMatch =
  | { kind: 'client'; name: string; caseId: string }
  | { kind: 'lead'; name: string };

/** One number that called and wasn't answered, collapsed across calls. */
export type MissedCallGroup = {
  phone: string;
  count: number;
  lastAt: string;
};

export function isAnswered(call: Pick<PbxCall, 'status'>): boolean {
  return call.status === 'answered';
}

/** A finished incoming call nobody picked up. */
export function isMissedIncoming(call: PbxCall): boolean {
  return call.ended && call.direction !== 'outgoing' && !isAnswered(call) && !!call.external_phone;
}

/**
 * Collapse unhandled missed calls to one row per number, newest first, and
 * drop a number once any LATER answered call with it exists (in either
 * direction) — calling back and reaching them is handling it.
 */
export function groupMissedCalls(
  missed: ReadonlyArray<PbxCall>,
  answered: ReadonlyArray<PbxCall>,
): MissedCallGroup[] {
  const lastAnswered = new Map<string, string>();
  for (const a of answered) {
    if (!a.external_phone) continue;
    const prev = lastAnswered.get(a.external_phone);
    if (!prev || a.started_at > prev) lastAnswered.set(a.external_phone, a.started_at);
  }
  const groups = new Map<string, MissedCallGroup>();
  for (const m of missed) {
    const phone = m.external_phone;
    if (!phone) continue;
    const reached = lastAnswered.get(phone);
    if (reached && reached > m.started_at) continue;
    const g = groups.get(phone);
    if (!g) groups.set(phone, { phone, count: 1, lastAt: m.started_at });
    else {
      g.count += 1;
      if (m.started_at > g.lastAt) g.lastAt = m.started_at;
    }
  }
  return [...groups.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
}
