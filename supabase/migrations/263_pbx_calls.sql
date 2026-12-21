-- 263: one row per PBX call, built from the raw webhooks (migration 262).
--
-- ClickCall sends several webhooks per call, sharing a call_id:
--   ringing  -> answer -> end        (answered call; `end` carries the
--                                     duration + recording_url)
--   ringing  -> noanswer             (missed call)
-- Early events arrive with most fields blank, so each event MERGES into the
-- call row: a non-empty value overwrites, a blank one never erases. Once a
-- terminal event (anything but ringing/answer) lands, the status is frozen so
-- an out-of-order late "answer" can't reopen it.
--
-- Read by: the leads screen (missed incoming calls, view_all_leads) and the
-- client page (calls whose external_phone matches a borrower). Both go
-- through the service role after an app-level permission check, so RLS is on
-- with NO policies, like pbx_webhook_events — rows hold phone numbers and
-- recording links (the links open without a PBX login).
--
-- Not in the backup (allowlist test): derived from pbx_webhook_events and
-- rebuildable by replaying them; only handled_at is curated, and losing it
-- just resurfaces old missed calls.

CREATE TABLE public.pbx_calls (
  call_id        TEXT        PRIMARY KEY,
  -- 'incoming' | 'outgoing' as the PBX sends it; NULL until a terminal event.
  direction      TEXT,
  -- PBX status: ringing | answered | no_answer | (busy, failed...)
  status         TEXT        NOT NULL,
  ended          BOOLEAN     NOT NULL DEFAULT false,
  -- The client's side of the call (caller when incoming, callee when
  -- outgoing), normalized to 0XXXXXXXXX for Israeli numbers.
  external_phone TEXT,
  line           TEXT,
  queue          TEXT,
  agent          TEXT,
  duration_sec   INTEGER,
  recording_url  TEXT,
  started_at     TIMESTAMPTZ NOT NULL,
  ended_at       TIMESTAMPTZ,
  -- Missed-call triage on the leads screen.
  handled_at     TIMESTAMPTZ,
  handled_by     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- New, empty table: plain indexes take no meaningful lock here.
CREATE INDEX idx_pbx_calls_phone_started ON public.pbx_calls (external_phone, started_at DESC);
CREATE INDEX idx_pbx_calls_started ON public.pbx_calls (started_at DESC);
CREATE INDEX idx_pbx_calls_handled_by ON public.pbx_calls (handled_by);

ALTER TABLE public.pbx_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pbx_calls FROM anon, authenticated;

-- Atomic merge of one webhook into its call row (two events of one call can
-- land a few seconds apart; a read-modify-write in the app could drop a field).
CREATE OR REPLACE FUNCTION public.pbx_apply_call_event(
  p_call_id TEXT, p_status TEXT, p_ended BOOLEAN, p_direction TEXT,
  p_external_phone TEXT, p_line TEXT, p_queue TEXT, p_agent TEXT,
  p_duration_sec INTEGER, p_recording_url TEXT, p_at TIMESTAMPTZ
) RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  INSERT INTO public.pbx_calls AS c (
    call_id, status, ended, direction, external_phone, line, queue, agent,
    duration_sec, recording_url, started_at, ended_at
  ) VALUES (
    p_call_id, p_status, p_ended, p_direction, p_external_phone, p_line, p_queue,
    p_agent, p_duration_sec, p_recording_url, p_at, CASE WHEN p_ended THEN p_at END
  )
  ON CONFLICT (call_id) DO UPDATE SET
    status = CASE WHEN c.ended AND NOT EXCLUDED.ended THEN c.status ELSE EXCLUDED.status END,
    ended = c.ended OR EXCLUDED.ended,
    direction = COALESCE(EXCLUDED.direction, c.direction),
    external_phone = COALESCE(EXCLUDED.external_phone, c.external_phone),
    line = COALESCE(EXCLUDED.line, c.line),
    queue = COALESCE(EXCLUDED.queue, c.queue),
    agent = COALESCE(EXCLUDED.agent, c.agent),
    duration_sec = COALESCE(EXCLUDED.duration_sec, c.duration_sec),
    recording_url = COALESCE(EXCLUDED.recording_url, c.recording_url),
    started_at = LEAST(c.started_at, EXCLUDED.started_at),
    ended_at = COALESCE(c.ended_at, EXCLUDED.ended_at),
    updated_at = now();
$$;

REVOKE ALL ON FUNCTION public.pbx_apply_call_event(
  TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TIMESTAMPTZ
) FROM PUBLIC, anon, authenticated;

-- Backfill from the webhooks already captured (same rules as the app's
-- parser in src/features/pbx/domain/pbx-call-event.ts).
DO $$
DECLARE
  r RECORD;
  b JSONB;
  ev TEXT;
  dir TEXT;
  phone TEXT;
BEGIN
  FOR r IN
    SELECT received_at, body_parsed FROM public.pbx_webhook_events
    WHERE jsonb_typeof(body_parsed) = 'object'
      AND COALESCE(body_parsed->>'call_id', '') <> ''
    ORDER BY received_at
  LOOP
    b := r.body_parsed;
    ev := lower(COALESCE(b->>'event', ''));
    dir := NULLIF(lower(trim(COALESCE(b->>'direction', ''))), '');
    phone := regexp_replace(
      COALESCE(CASE WHEN dir = 'outgoing' THEN b->>'callee' ELSE b->>'caller' END, ''),
      '\D', '', 'g');
    IF phone LIKE '972%' THEN phone := '0' || substr(phone, 4); END IF;
    PERFORM public.pbx_apply_call_event(
      b->>'call_id',
      COALESCE(NULLIF(lower(trim(b->>'status')), ''), NULLIF(ev, ''), 'unknown'),
      ev NOT IN ('ringing', 'answer', ''),
      dir,
      CASE WHEN length(phone) >= 7 THEN phone END,
      NULLIF(trim(b->>'line'), ''),
      NULLIF(trim(b->>'queue'), ''),
      NULLIF(trim(b->>'agent'), ''),
      CASE WHEN trim(COALESCE(b->>'duration', '')) ~ '^\d+$' THEN trim(b->>'duration')::int END,
      NULLIF(trim(b->>'recording_url'), ''),
      r.received_at
    );
  END LOOP;
END $$;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (263) ON CONFLICT DO NOTHING;
