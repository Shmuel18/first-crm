-- 266 — the contacts directory grows into a "contact card" (כרטיס איש קשר):
--
--   * more kinds: bankers, past clients, referrers and "other" next to the
--     appraisers / lawyers / insurance agents of migration 252, plus a bank,
--     branch and free-text role (תפקיד) on each contact;
--   * every signed-in staff member may add and edit contacts (Kaufman: "כל
--     העובדים יראו"); delete and merge stay behind manage_lookups;
--   * case_contacts — an explicit "this contact is on this case" link;
--   * case_banks.banker_contact_id — each bank row's banker becomes a real
--     contact. A trigger resolves the free-text banker_name to a contact of the
--     same bank (creating one on first sight), so the existing inline edit,
--     PDF and dashboard keep reading banker_name unchanged. The existing rows
--     are backfilled the same way: one contact per (bank, name);
--   * contact_case_links() — every (contact, case) pair the card lists: the
--     explicit links, the banker rows, and the case's free-text professional
--     columns matched by name. SECURITY INVOKER, so RLS on cases decides what
--     each user sees;
--   * merge_professional_contacts() — folds a duplicate ("אסף" / "אסף חיימוף")
--     into the contact that stays.

-- -----------------------------------------------------------------------------
-- 1. Contact kinds + bank / branch / role
-- -----------------------------------------------------------------------------
ALTER TABLE public.professional_contacts
  DROP CONSTRAINT IF EXISTS professional_contacts_kind_check;
ALTER TABLE public.professional_contacts
  ADD CONSTRAINT professional_contacts_kind_check
  CHECK (kind IN ('banker', 'appraiser', 'lawyer', 'insurance_agent',
                  'past_client', 'referrer', 'other'));

ALTER TABLE public.professional_contacts
  ADD COLUMN IF NOT EXISTS bank_id UUID REFERENCES public.banks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS branch TEXT CHECK (branch IS NULL OR length(branch) <= 60),
  ADD COLUMN IF NOT EXISTS role_title TEXT CHECK (role_title IS NULL OR length(role_title) <= 80);

DROP POLICY IF EXISTS "professional_contacts_insert" ON public.professional_contacts;
CREATE POLICY "professional_contacts_insert" ON public.professional_contacts
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND deleted_at IS NULL);

DROP POLICY IF EXISTS "professional_contacts_update" ON public.professional_contacts;
CREATE POLICY "professional_contacts_update" ON public.professional_contacts
  FOR UPDATE TO authenticated
  USING (deleted_at IS NULL)
  WITH CHECK (deleted_at IS NULL);

-- -----------------------------------------------------------------------------
-- 2. Explicit case links
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.case_contacts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id     UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
  contact_id  UUID NOT NULL REFERENCES public.professional_contacts(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID REFERENCES public.profiles(id),
  CONSTRAINT case_contacts_unique UNIQUE (case_id, contact_id)
);

CREATE INDEX IF NOT EXISTS idx_case_contacts_contact ON public.case_contacts(contact_id);

ALTER TABLE public.case_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "case_contacts_select" ON public.case_contacts;
CREATE POLICY "case_contacts_select" ON public.case_contacts
  FOR SELECT TO authenticated
  USING (public.can_view_case(case_id));

DROP POLICY IF EXISTS "case_contacts_insert" ON public.case_contacts;
CREATE POLICY "case_contacts_insert" ON public.case_contacts
  FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_case(case_id));

DROP POLICY IF EXISTS "case_contacts_delete" ON public.case_contacts;
CREATE POLICY "case_contacts_delete" ON public.case_contacts
  FOR DELETE TO authenticated
  USING (public.can_edit_case(case_id));

GRANT SELECT, INSERT, DELETE ON public.case_contacts TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Banker rows → contacts
-- -----------------------------------------------------------------------------
-- No index on banker_contact_id: case_banks is ~100 rows, a scan is cheaper
-- than a CONCURRENTLY migration of its own.
ALTER TABLE public.case_banks
  ADD COLUMN IF NOT EXISTS banker_contact_id UUID
    REFERENCES public.professional_contacts(id) ON DELETE SET NULL;

-- Resolve a bank row's banker_name to a banker contact: keep the current one
-- while its name still matches, else the same-bank contact with that name,
-- else a new contact. DEFINER because the row's editor may not be able to see
-- a soft-deleted match, and the insert must not depend on who typed the name.
CREATE OR REPLACE FUNCTION public.resolve_banker_contact(
  p_current UUID, p_bank_id UUID, p_name TEXT, p_phone TEXT, p_email TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_name TEXT := NULLIF(btrim(COALESCE(p_name, '')), '');
  v_id UUID;
BEGIN
  IF v_name IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_id FROM public.professional_contacts
   WHERE id = p_current AND deleted_at IS NULL
     AND lower(btrim(name)) = lower(v_name);
  IF FOUND THEN
    RETURN v_id;
  END IF;

  SELECT id INTO v_id FROM public.professional_contacts
   WHERE kind = 'banker' AND deleted_at IS NULL
     AND bank_id IS NOT DISTINCT FROM p_bank_id
     AND lower(btrim(name)) = lower(v_name)
   ORDER BY created_at
   LIMIT 1;
  IF FOUND THEN
    RETURN v_id;
  END IF;

  INSERT INTO public.professional_contacts (kind, name, bank_id, phone, email, created_by, updated_by)
  VALUES ('banker', left(v_name, 120), p_bank_id,
          left(NULLIF(btrim(COALESCE(p_phone, '')), ''), 40),
          left(NULLIF(btrim(COALESCE(p_email, '')), ''), 254),
          auth.uid(), auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.resolve_banker_contact(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_case_banks_banker_contact()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  -- A backup restore brings its own banker_contact_id.
  IF current_setting('app.restoring_backup', true) = 'true' THEN
    RETURN NEW;
  END IF;
  NEW.banker_contact_id := public.resolve_banker_contact(
    NEW.banker_contact_id, NEW.bank_id, NEW.banker_name, NEW.banker_phone, NEW.banker_email);
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_case_banks_banker_contact ON public.case_banks;
CREATE TRIGGER trg_case_banks_banker_contact
  BEFORE INSERT OR UPDATE OF banker_name, bank_id ON public.case_banks
  FOR EACH ROW EXECUTE FUNCTION public.trg_case_banks_banker_contact();

-- Renaming a banker contact renames it on its bank rows, so the next edit of
-- such a row still resolves to the same contact.
CREATE OR REPLACE FUNCTION public.trg_professional_contacts_rename()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.case_banks SET banker_name = NEW.name
     WHERE banker_contact_id = NEW.id AND deleted_at IS NULL;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_professional_contacts_rename ON public.professional_contacts;
CREATE TRIGGER trg_professional_contacts_rename
  AFTER UPDATE OF name ON public.professional_contacts
  FOR EACH ROW EXECUTE FUNCTION public.trg_professional_contacts_rename();

-- Backfill: one contact per (bank, name). The audit / updated_at triggers are
-- paused so 77 rows don't show up as edits in each case's history.
ALTER TABLE public.case_banks DISABLE TRIGGER trg_audit_case_banks;
ALTER TABLE public.case_banks DISABLE TRIGGER trg_case_banks_updated_at;
UPDATE public.case_banks
   SET banker_contact_id = public.resolve_banker_contact(NULL, bank_id, banker_name, banker_phone, banker_email)
 WHERE deleted_at IS NULL
   AND NULLIF(btrim(COALESCE(banker_name, '')), '') IS NOT NULL;
ALTER TABLE public.case_banks ENABLE TRIGGER trg_audit_case_banks;
ALTER TABLE public.case_banks ENABLE TRIGGER trg_case_banks_updated_at;

-- -----------------------------------------------------------------------------
-- 4. Which cases each contact is on
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.contact_case_links(UUID);
DROP FUNCTION IF EXISTS public.contact_case_links(UUID, UUID);
CREATE FUNCTION public.contact_case_links(p_contact_id UUID DEFAULT NULL, p_case_id UUID DEFAULT NULL)
RETURNS TABLE (contact_id UUID, case_id UUID, via TEXT)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $fn$
  SELECT cc.contact_id, cc.case_id, 'link'::text
    FROM public.case_contacts cc
   WHERE (p_contact_id IS NULL OR cc.contact_id = p_contact_id)
     AND (p_case_id IS NULL OR cc.case_id = p_case_id)
  UNION
  SELECT cb.banker_contact_id, cb.case_id, 'banker'::text
    FROM public.case_banks cb
   WHERE cb.deleted_at IS NULL AND cb.banker_contact_id IS NOT NULL
     AND (p_contact_id IS NULL OR cb.banker_contact_id = p_contact_id)
     AND (p_case_id IS NULL OR cb.case_id = p_case_id)
  UNION
  SELECT pc.id, c.id, pc.kind
    FROM public.professional_contacts pc
    JOIN public.cases c
      ON c.deleted_at IS NULL
     AND lower(btrim(CASE pc.kind
           WHEN 'appraiser' THEN c.appraiser_name
           WHEN 'lawyer' THEN c.lawyer_name
           WHEN 'insurance_agent' THEN c.insurance_agent_name
           WHEN 'referrer' THEN c.referrer_name
         END)) = lower(btrim(pc.name))
   WHERE pc.deleted_at IS NULL
     AND pc.kind IN ('appraiser', 'lawyer', 'insurance_agent', 'referrer')
     AND (p_contact_id IS NULL OR pc.id = p_contact_id)
     AND (p_case_id IS NULL OR c.id = p_case_id);
$fn$;

REVOKE ALL ON FUNCTION public.contact_case_links(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_case_links(UUID, UUID) TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. Merge a duplicate into the contact that stays
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.merge_professional_contacts(p_keep UUID, p_remove UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  k public.professional_contacts%ROWTYPE;
  r public.professional_contacts%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_permission('manage_lookups') THEN
    RAISE EXCEPTION 'merge_professional_contacts: not authorized' USING ERRCODE = '42501';
  END IF;
  IF p_keep = p_remove THEN
    RETURN FALSE;
  END IF;
  SELECT * INTO k FROM public.professional_contacts WHERE id = p_keep AND deleted_at IS NULL;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  SELECT * INTO r FROM public.professional_contacts WHERE id = p_remove AND deleted_at IS NULL;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  -- Fill the blanks of the one that stays.
  UPDATE public.professional_contacts SET
    phone = COALESCE(phone, r.phone),
    whatsapp = COALESCE(whatsapp, r.whatsapp),
    email = COALESCE(email, r.email),
    company = COALESCE(company, r.company),
    bank_id = COALESCE(bank_id, r.bank_id),
    branch = COALESCE(branch, r.branch),
    role_title = COALESCE(role_title, r.role_title),
    notes = CASE WHEN notes IS NULL THEN r.notes
                 WHEN r.notes IS NULL THEN notes
                 ELSE left(notes || E'\n' || r.notes, 1000) END,
    updated_by = auth.uid()
  WHERE id = p_keep;

  UPDATE public.case_banks SET banker_contact_id = p_keep, banker_name = k.name
   WHERE banker_contact_id = p_remove;

  IF r.kind IN ('appraiser', 'lawyer', 'insurance_agent', 'referrer') THEN
    UPDATE public.cases SET
      appraiser_name = CASE WHEN r.kind = 'appraiser' AND lower(btrim(appraiser_name)) = lower(btrim(r.name)) THEN k.name ELSE appraiser_name END,
      lawyer_name = CASE WHEN r.kind = 'lawyer' AND lower(btrim(lawyer_name)) = lower(btrim(r.name)) THEN k.name ELSE lawyer_name END,
      insurance_agent_name = CASE WHEN r.kind = 'insurance_agent' AND lower(btrim(insurance_agent_name)) = lower(btrim(r.name)) THEN k.name ELSE insurance_agent_name END,
      referrer_name = CASE WHEN r.kind = 'referrer' AND lower(btrim(referrer_name)) = lower(btrim(r.name)) THEN k.name ELSE referrer_name END
    WHERE deleted_at IS NULL AND lower(btrim(r.name)) IN (
      lower(btrim(appraiser_name)), lower(btrim(lawyer_name)),
      lower(btrim(insurance_agent_name)), lower(btrim(referrer_name)));
  END IF;

  INSERT INTO public.case_contacts (case_id, contact_id, created_by)
  SELECT case_id, p_keep, auth.uid() FROM public.case_contacts WHERE contact_id = p_remove
  ON CONFLICT DO NOTHING;
  DELETE FROM public.case_contacts WHERE contact_id = p_remove;

  UPDATE public.professional_contacts
     SET deleted_at = now(), updated_by = auth.uid()
   WHERE id = p_remove;
  RETURN TRUE;
END;
$fn$;

REVOKE ALL ON FUNCTION public.merge_professional_contacts(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_professional_contacts(UUID, UUID) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Restore allowlist — restated from migration 253 with case_contacts
--    appended, and professional_contacts moved before case_banks (the new
--    banker_contact_id foreign key needs the contacts in first).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.restore_backup_snapshot(p_snapshot jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tables text[] := ARRAY[
    'roles', 'permissions', 'banks', 'case_bank_statuses', 'case_statuses', 'case_types',
    'document_categories', 'income_types', 'holidays', 'profiles', 'office_settings',
    'role_permissions', 'user_permission_overrides', 'ai_digest_subscriptions', 'ai_scheduled_questions', 'borrowers', 'cases', 'leads',
    'professional_contacts',
    'case_borrowers', 'case_banks', 'case_financials', 'case_type_documents', 'documents',
    'case_checklist_items', 'document_classifications', 'case_expenses', 'case_fee_payments',
    'case_agreements',
    'case_associated_advisors', 'case_comments', 'case_properties', 'case_payouts',
    'maaser_payments', 'maaser_ledger_entries',
    'time_entries', 'employee_pay_rates', 'checklist_templates',
    'message_templates', 'system_email_templates', 'notification_preferences',
    'borrower_incomes', 'borrower_obligations', 'tasks', 'task_assignment_history', 'task_comments',
    'task_attachments',
    'reminder_rules', 'stage_durations', 'mortgage_scenarios', 'scenario_tracks',
    'calendar_events', 'calendar_event_participants', 'case_contacts'
  ];
  v_tables_with_deleted_at text[] := ARRAY[
    'leads', 'borrowers', 'cases', 'tasks', 'documents',
    'case_banks', 'borrower_incomes', 'borrower_obligations',
    'mortgage_scenarios', 'scenario_tracks', 'case_expenses', 'case_fee_payments', 'task_comments',
    'case_properties', 'case_payouts', 'maaser_payments', 'maaser_ledger_entries', 'time_entries', 'message_templates',
    'professional_contacts', 'calendar_events'
  ];
  v_tbl text;
  v_rows jsonb;
  v_inserted bigint;
  v_result jsonb := '{}'::jsonb;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  IF COALESCE((p_snapshot->>'version')::int, 0) <> 1 THEN
    RAISE EXCEPTION 'unsupported backup version' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.restoring_backup', 'true', true);

  FOREACH v_tbl IN ARRAY v_tables LOOP
    v_rows := p_snapshot->'data'->v_tbl;
    IF v_rows IS NULL OR jsonb_typeof(v_rows) <> 'array' OR jsonb_array_length(v_rows) = 0 THEN
      v_result := v_result || jsonb_build_object(v_tbl, 0);
      CONTINUE;
    END IF;

    IF v_tbl = ANY(v_tables_with_deleted_at) THEN
      SELECT jsonb_agg(elem - 'deleted_at') INTO v_rows
        FROM jsonb_array_elements(v_rows) AS elem;
    END IF;

    EXECUTE format(
      'INSERT INTO public.%I SELECT * FROM jsonb_populate_recordset(NULL::public.%I, $1) ON CONFLICT DO NOTHING',
      v_tbl, v_tbl
    ) USING v_rows;

    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    v_result := v_result || jsonb_build_object(v_tbl, v_inserted);
  END LOOP;

  PERFORM set_config('app.restoring_backup', 'false', true);
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.restore_backup_snapshot(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.restore_backup_snapshot(jsonb) TO authenticated;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (266) ON CONFLICT DO NOTHING;
