-- Internal (extension-to-extension) calls, shown clearly on the owner's calls
-- screen instead of as "unknown number" (Kaufman, 2026-12-22).
--
-- ClickCall reports such a call as direction=outgoing with no caller and,
-- per leg, either:
--   * callee = the dialled extension ("200")  → agent = who was CALLED,
--     extension = the caller's internal id;
--   * callee = an internal id ("1674745827", = extension) → agent = who CALLED.
-- Neither is a phone number, so external_phone stays NULL for these rows.

ALTER TABLE public.pbx_calls
  ADD COLUMN internal_from    TEXT,
  ADD COLUMN internal_from_id TEXT,
  ADD COLUMN internal_to      TEXT;

-- New signature = old + 3 optional params. Defaults keep the currently
-- deployed app (old named args) working between this migration and deploy.
CREATE OR REPLACE FUNCTION public.pbx_apply_call_event(
  p_call_id TEXT, p_status TEXT, p_ended BOOLEAN, p_direction TEXT,
  p_external_phone TEXT, p_line TEXT, p_queue TEXT, p_agent TEXT,
  p_duration_sec INTEGER, p_recording_url TEXT, p_at TIMESTAMPTZ,
  p_internal_from TEXT DEFAULT NULL, p_internal_from_id TEXT DEFAULT NULL,
  p_internal_to TEXT DEFAULT NULL
) RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  INSERT INTO public.pbx_calls AS c (
    call_id, status, ended, direction, external_phone, line, queue, agent,
    duration_sec, recording_url, started_at, ended_at,
    internal_from, internal_from_id, internal_to
  ) VALUES (
    p_call_id, p_status, p_ended, p_direction, p_external_phone, p_line, p_queue,
    p_agent, p_duration_sec, p_recording_url, p_at, CASE WHEN p_ended THEN p_at END,
    p_internal_from, p_internal_from_id, p_internal_to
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
    internal_from = COALESCE(EXCLUDED.internal_from, c.internal_from),
    internal_from_id = COALESCE(EXCLUDED.internal_from_id, c.internal_from_id),
    internal_to = COALESCE(EXCLUDED.internal_to, c.internal_to),
    updated_at = now();
$$;

DROP FUNCTION public.pbx_apply_call_event(
  TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TIMESTAMPTZ
);

REVOKE ALL ON FUNCTION public.pbx_apply_call_event(
  TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TIMESTAMPTZ, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

-- Backfill the internal legs already captured (same rule as the app parser,
-- src/features/pbx/domain/pbx-call-event.ts).
DO $$
DECLARE
  r RECORD;
  callee TEXT;
  v_agent TEXT;
BEGIN
  FOR r IN
    SELECT body_parsed b FROM public.pbx_webhook_events
    WHERE jsonb_typeof(body_parsed) = 'object'
      AND lower(COALESCE(body_parsed->>'direction', '')) = 'outgoing'
      AND COALESCE(body_parsed->>'call_id', '') <> ''
    ORDER BY received_at
  LOOP
    callee := regexp_replace(COALESCE(r.b->>'callee', ''), '\D', '', 'g');
    v_agent := NULLIF(trim(COALESCE(r.b->>'agent', '')), '');
    IF callee = '' OR callee LIKE '0%' OR callee ~ '^1(800|801|700|599|809)' OR callee LIKE '972%' THEN
      CONTINUE;
    END IF;
    IF length(callee) <= 4 THEN
      UPDATE public.pbx_calls SET
        internal_to = COALESCE(v_agent, internal_to),
        internal_from_id = COALESCE(NULLIF(regexp_replace(COALESCE(r.b->>'extension', ''), '\D', '', 'g'), ''), internal_from_id)
      WHERE call_id = r.b->>'call_id';
    ELSE
      UPDATE public.pbx_calls SET
        internal_from = COALESCE(v_agent, internal_from),
        internal_from_id = callee
      WHERE call_id = r.b->>'call_id';
    END IF;
  END LOOP;
  -- The internal id is not a phone number.
  UPDATE public.pbx_calls SET external_phone = NULL
  WHERE (internal_to IS NOT NULL OR internal_from IS NOT NULL)
    AND external_phone IS NOT NULL
    AND external_phone NOT LIKE '0%'
    AND external_phone !~ '^1(800|801|700|599|809)';
END $$;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (265) ON CONFLICT DO NOTHING;
