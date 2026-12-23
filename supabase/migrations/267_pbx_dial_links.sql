-- 267: click-to-call from the desk phone (Kaufman, 2026-12-23).
--
-- ClickCall gives each IP extension its own click2call link; the link carries
-- that extension's secret, and opening it with ?phone= makes the desk phone
-- dial (auto-answering on speaker). The owner pastes each employee's link on
-- the calls screen; the app keeps ONLY the extension secret, encrypted with
-- INTEGRATION_ENCRYPTION_KEY, and calls ClickCall from the server — the secret
-- never reaches a browser.
--
-- RLS is on with NO policies: only the service role (server actions, after
-- their own auth checks) reads or writes this table. Excluded from backups
-- like office_integrations (secrets; the owner can re-paste a link).

CREATE TABLE public.pbx_dial_links (
  user_id     UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  extension   TEXT NOT NULL CHECK (extension ~ '^[0-9]{1,6}$'),
  secret_enc  TEXT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE public.pbx_dial_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pbx_dial_links FROM anon, authenticated;

-- Does the signed-in user have a desk phone to dial from? Drives whether the
-- "dial from desk phone" buttons render. Reveals only a boolean about oneself.
CREATE OR REPLACE FUNCTION public.has_desk_phone()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.pbx_dial_links WHERE user_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.has_desk_phone() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_desk_phone() TO authenticated;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (267) ON CONFLICT DO NOTHING;
