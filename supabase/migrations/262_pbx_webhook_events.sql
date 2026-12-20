-- 262: raw capture of the office PBX (ClickCall / Telclick) webhooks.
--
-- Phase 1 of the PBX integration is "collect first, decide later": every
-- request the PBX sends to /api/webhooks/pbx is stored exactly as received,
-- with no parsing and no effect on cases or leads. After real traffic shows
-- what the PBX actually sends, a later migration/feature decides what to
-- build (call log on the case, leads from unknown numbers, reports) and can
-- replay these rows.
--
-- Access: RLS on with NO policies — only the service role (the webhook route,
-- via the admin client) reads or writes. Rows hold caller phone numbers, so
-- they stay out of the browser until a feature exposes them deliberately.
-- Not part of the backup (documented in backup-restore-allowlist.test.ts):
-- a raw ingestion log, not curated business data.

CREATE TABLE public.pbx_webhook_events (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  method       TEXT        NOT NULL,
  -- Query string params, minus the shared secret.
  query        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  content_type TEXT,
  -- The body exactly as sent (capped by the route), plus a parsed form when
  -- it was JSON or form-encoded, so later queries don't need to re-parse.
  body_text    TEXT,
  body_parsed  JSONB,
  source_ip    TEXT
);

-- New, empty table: a plain index takes no meaningful lock here.
CREATE INDEX idx_pbx_webhook_events_received_at
  ON public.pbx_webhook_events (received_at DESC);

ALTER TABLE public.pbx_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pbx_webhook_events FROM anon, authenticated;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (262) ON CONFLICT DO NOTHING;
