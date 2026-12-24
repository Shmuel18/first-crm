-- 268: office-managed contact categories (Kaufman, 2026-12-24).
--
-- "תוסיף באנשי קשר קטגוריה של יועצי משכנתאות ותוסיף בהגדרות אופציה להוסיף
-- ולשנות קטגוריות". The seven built-in kinds stay (code depends on them:
-- bankers' bank/branch, appraisers' Drive share, the case's professional
-- columns); the office can rename them and add its own.
--
-- office_settings.contact_categories is a JSON array of
--   { key, label_he, plural_he, label_en?, plural_en? }
-- An entry whose key is a built-in only overrides that kind's names; any other
-- key is a custom category. Kept on office_settings (not a new table) so the
-- existing backup + restore already carry it. Nullable on purpose: restoring an
-- older backup that predates the column must not trip a NOT NULL.
--
-- professional_contacts.kind loses its fixed list — the app validates a kind
-- against the configured categories — and keeps only a key-shape check.

ALTER TABLE public.office_settings
  ADD COLUMN IF NOT EXISTS contact_categories JSONB DEFAULT '[]'::jsonb
  CHECK (contact_categories IS NULL OR jsonb_typeof(contact_categories) = 'array');

UPDATE public.office_settings
   SET contact_categories = '[{"key":"mortgage_advisor","label_he":"יועץ משכנתאות","plural_he":"יועצי משכנתאות","label_en":"Mortgage advisor","plural_en":"Mortgage advisors"}]'::jsonb
 WHERE contact_categories IS NULL OR contact_categories = '[]'::jsonb;

ALTER TABLE public.professional_contacts
  DROP CONSTRAINT IF EXISTS professional_contacts_kind_check;
ALTER TABLE public.professional_contacts
  ADD CONSTRAINT professional_contacts_kind_check
  CHECK (kind ~ '^[a-z][a-z0-9_]{1,40}$');

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (268) ON CONFLICT DO NOTHING;
