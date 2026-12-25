import { createAdminClient } from '@/lib/supabase/admin';

import { EXTERNAL_PHONE_OR_FILTER, phoneMatchKey, type PbxCallEvent } from '../domain/pbx-call-event';
import { closeNumber } from './pbx-followup.service';
import type { PbxCall } from '../domain/missed-calls';

// pbx_calls (migration 263) is service-role only (RLS on, no policies). Every
// reader below is called AFTER the caller checked the user's permission.
const PBX_CALL_COLUMNS =
  'call_id, direction, status, ended, external_phone, agent, duration_sec, recording_url, started_at, internal_from, internal_from_id, internal_to, forwarded_to' as const;

const MISSED_WINDOW_DAYS = 30;
const CASE_CALLS_LIMIT = 100;

/** Merge one webhook into its call row (atomic, in SQL). Never throws. */
export async function applyPbxCallEvent(e: PbxCallEvent, at: Date): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc('pbx_apply_call_event', {
    p_call_id: e.callId,
    p_status: e.status,
    p_ended: e.ended,
    p_direction: e.direction,
    p_external_phone: e.externalPhone,
    p_line: e.line,
    p_queue: e.queue,
    p_agent: e.agent,
    p_duration_sec: e.durationSec,
    p_recording_url: e.recordingUrl,
    p_at: at.toISOString(),
    p_internal_from: e.internal?.from ?? null,
    p_internal_from_id: e.internal?.fromId ?? null,
    p_internal_to: e.internal?.to ?? null,
    p_forwarded_to: e.forwardedTo,
  });
  if (error) console.error('[applyPbxCallEvent] merge failed', { code: error.code });
}

/**
 * Inputs for the missed-calls panel: unhandled missed incoming calls of the
 * last 30 days, plus answered calls in the same window (a call-back clears a
 * number — see groupMissedCalls).
 */
export async function listRecentCallsForMissedPanel(): Promise<{
  missed: PbxCall[];
  answered: PbxCall[];
}> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - MISSED_WINDOW_DAYS * 86_400_000).toISOString();
  const [missed, answered] = await Promise.all([
    admin
      .from('pbx_calls')
      .select(PBX_CALL_COLUMNS)
      .eq('ended', true)
      .neq('status', 'answered')
      .is('handled_at', null)
      .or(EXTERNAL_PHONE_OR_FILTER)
      .gte('started_at', since),
    admin
      .from('pbx_calls')
      .select(PBX_CALL_COLUMNS)
      .eq('status', 'answered')
      .or(EXTERNAL_PHONE_OR_FILTER)
      .gte('started_at', since),
  ]);
  if (missed.error || answered.error) {
    console.error('[listRecentCallsForMissedPanel] query failed', {
      code: missed.error?.code ?? answered.error?.code,
    });
    return { missed: [], answered: [] };
  }
  return { missed: missed.data ?? [], answered: answered.data ?? [] };
}

/** Calls with any of these numbers (match keys), newest first. */
export async function listCallsForPhones(phones: ReadonlyArray<string>): Promise<PbxCall[]> {
  if (phones.length === 0) return [];
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('pbx_calls')
    .select(PBX_CALL_COLUMNS)
    .in('external_phone', [...phones])
    .order('started_at', { ascending: false })
    .limit(CASE_CALLS_LIMIT);
  if (error) {
    console.error('[listCallsForPhones] query failed', { code: error.code });
    return [];
  }
  return data ?? [];
}

/** Mark every open missed call from this number handled (and its task done). */
export async function markMissedCallsHandled(phone: string, userId: string): Promise<boolean> {
  try {
    await closeNumber(createAdminClient(), phone, userId);
    return true;
  } catch (err) {
    console.error('[markMissedCallsHandled] failed', err instanceof Error ? err.message : 'unknown');
    return false;
  }
}

const ALL_CALLS_LIMIT = 300;

/** Newest calls office-wide, for the owner's calls screen. */
export async function listRecentCalls(): Promise<PbxCall[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('pbx_calls')
    .select(PBX_CALL_COLUMNS)
    // Real numbers + extension-to-extension calls (shown as "internal");
    // drops leftover rows with neither (a bare ringing leg).
    .or(`${EXTERNAL_PHONE_OR_FILTER},internal_to.not.is.null,internal_from.not.is.null`)
    .order('started_at', { ascending: false })
    .limit(ALL_CALLS_LIMIT);
  if (error) {
    console.error('[listRecentCalls] query failed', { code: error.code });
    return [];
  }
  return data ?? [];
}

/** Who gets the call-back task for a missed number (mig 264); null = nobody. */
export async function getMissedCallAssignee(): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('office_settings')
    .select('missed_call_assignee_id')
    .limit(1)
    .maybeSingle();
  return data?.missed_call_assignee_id ?? null;
}

export async function setMissedCallAssignee(userId: string | null): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin
    .from('office_settings')
    .update({ missed_call_assignee_id: userId })
    .eq('id', 1);
  if (error) console.error('[setMissedCallAssignee] update failed', { code: error.code });
  return !error;
}

/**
 * Active staff by their profile phone (match key → name), to say whose mobile
 * a call was forwarded to. Names only leave this module.
 */
export async function listStaffNamesByPhone(): Promise<Map<string, string>> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('profiles')
    .select('first_name, last_name, phone')
    .eq('is_active', true)
    .not('phone', 'is', null);
  if (error) console.error('[listStaffNamesByPhone] query failed', { code: error.code });
  const m = new Map<string, string>();
  for (const p of data ?? []) {
    const key = p.phone ? phoneMatchKey(p.phone) : null;
    const name = [p.first_name, p.last_name].filter(Boolean).join(' ');
    if (key && name) m.set(key, name);
  }
  return m;
}
