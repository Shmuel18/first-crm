-- 269: remember where the PBX forwarded an incoming call (Kaufman, 2026-12-25).
--
-- "למה כאן לא רואים באיזה שלוחה צלצל" — after hours ClickCall forwards an
-- incoming call straight to a mobile, skipping the queue and the extensions.
-- Its terminal event then has an empty queue/agent and callee = extension =
-- that mobile number (14 of 14 such events on prod, all 2026-12-23..24). We
-- store that number so the calls screen can say "forwarded to X's mobile".
--
-- Same rule as forwardedTo() in src/features/pbx/domain/pbx-call-event.ts.

ALTER TABLE public.pbx_calls ADD COLUMN IF NOT EXISTS forwarded_to TEXT;

DROP FUNCTION public.pbx_apply_call_event(
  TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TIMESTAMPTZ, TEXT, TEXT, TEXT
);

-- p_forwarded_to is last with a default, so code still sending 14 arguments
-- (the deploy window) keeps working against this one function.
CREATE FUNCTION public.pbx_apply_call_event(
  p_call_id TEXT, p_status TEXT, p_ended BOOLEAN, p_direction TEXT,
  p_external_phone TEXT, p_line TEXT, p_queue TEXT, p_agent TEXT,
  p_duration_sec INTEGER, p_recording_url TEXT, p_at TIMESTAMPTZ,
  p_internal_from TEXT DEFAULT NULL, p_internal_from_id TEXT DEFAULT NULL,
  p_internal_to TEXT DEFAULT NULL, p_forwarded_to TEXT DEFAULT NULL
) RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  INSERT INTO public.pbx_calls AS c (
    call_id, status, ended, direction, external_phone, line, queue, agent,
    duration_sec, recording_url, started_at, ended_at,
    internal_from, internal_from_id, internal_to, forwarded_to
  ) VALUES (
    p_call_id, p_status, p_ended, p_direction, p_external_phone, p_line, p_queue,
    p_agent, p_duration_sec, p_recording_url, p_at, CASE WHEN p_ended THEN p_at END,
    p_internal_from, p_internal_from_id, p_internal_to, p_forwarded_to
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
    forwarded_to = COALESCE(EXCLUDED.forwarded_to, c.forwarded_to),
    updated_at = now();
$$;

REVOKE ALL ON FUNCTION public.pbx_apply_call_event(
  TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

-- Backfill from the webhooks already captured.
UPDATE public.pbx_calls c SET forwarded_to = f.num
FROM (
  SELECT DISTINCT ON (body_parsed->>'call_id')
    body_parsed->>'call_id' AS call_id,
    regexp_replace(regexp_replace(body_parsed->>'callee', '\D', '', 'g'), '^972', '0') AS num
  FROM public.pbx_webhook_events
  WHERE jsonb_typeof(body_parsed) = 'object'
    AND lower(COALESCE(body_parsed->>'direction', '')) = 'incoming'
    AND COALESCE(body_parsed->>'queue', '') = ''
    AND COALESCE(body_parsed->>'callee', '') <> ''
    AND body_parsed->>'callee' = COALESCE(body_parsed->>'extension', '')
  ORDER BY body_parsed->>'call_id', received_at DESC
) f
WHERE c.call_id = f.call_id
  AND length(f.num) >= 7
  AND (f.num LIKE '0%' OR f.num ~ '^1(800|801|700|599|809)');

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (269) ON CONFLICT DO NOTHING;
