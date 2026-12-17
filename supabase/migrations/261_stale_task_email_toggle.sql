-- 261 — per-user switch for the morning "tasks waiting for you" email.
--
-- The stale-task digest (cron /api/cron/stale-task-digest, 2026-12-17) went
-- out to everyone with no way to stop it. Kaufman asked for a toggle in
-- Settings → Notifications like the other emails. One column covers both
-- digests (own tasks at 24h, tasks you assigned at 48h). Default TRUE: the
-- email keeps going to everyone who hasn't switched it off.

ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS email_stale_tasks BOOLEAN NOT NULL DEFAULT TRUE;

DROP FUNCTION IF EXISTS public.save_notification_settings(BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN);

CREATE FUNCTION public.save_notification_settings(
  p_email_task_assigned BOOLEAN,
  p_email_task_completed BOOLEAN,
  p_sla JSONB DEFAULT NULL,
  p_email_mentions BOOLEAN DEFAULT TRUE,
  p_email_task_reminder BOOLEAN DEFAULT TRUE,
  p_email_case_status_overdue BOOLEAN DEFAULT TRUE,
  p_email_calendar_reminder BOOLEAN DEFAULT TRUE,
  p_email_expense_added BOOLEAN DEFAULT TRUE,
  p_email_stale_tasks BOOLEAN DEFAULT TRUE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_actor UUID := auth.uid();
  v_is_admin BOOLEAN;
  v_existing JSONB;
  v_merged JSONB;
  v_clear_keys TEXT[];
  v_set_patch JSONB;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'no auth context' USING ERRCODE = '42501';
  END IF;

  -- ── 1. Email preferences (everyone) ──────────────────────────────────
  INSERT INTO public.notification_preferences (
    user_id, email_task_assigned, email_task_completed,
    email_mentions, email_task_reminder, email_case_status_overdue,
    email_calendar_reminder, email_expense_added, email_stale_tasks
  ) VALUES (
    v_actor, p_email_task_assigned, p_email_task_completed,
    p_email_mentions, p_email_task_reminder, p_email_case_status_overdue,
    p_email_calendar_reminder, p_email_expense_added, p_email_stale_tasks
  )
  ON CONFLICT (user_id) DO UPDATE
    SET email_task_assigned = EXCLUDED.email_task_assigned,
        email_task_completed = EXCLUDED.email_task_completed,
        email_mentions = EXCLUDED.email_mentions,
        email_task_reminder = EXCLUDED.email_task_reminder,
        email_case_status_overdue = EXCLUDED.email_case_status_overdue,
        email_calendar_reminder = EXCLUDED.email_calendar_reminder,
        email_expense_added = EXCLUDED.email_expense_added,
        email_stale_tasks = EXCLUDED.email_stale_tasks,
        updated_at = now();

  -- ── 2. SLA thresholds (admin only) — unchanged from migration 071 ────
  IF p_sla IS NOT NULL THEN
    v_is_admin := public.is_admin();
    IF NOT v_is_admin THEN
      RETURN;
    END IF;

    IF jsonb_typeof(p_sla) <> 'object' THEN
      RAISE EXCEPTION 'p_sla must be a JSON object' USING ERRCODE = '22023';
    END IF;

    SELECT sla_status_thresholds INTO v_existing
      FROM public.office_settings
     WHERE id = 1
     FOR UPDATE;

    v_clear_keys := ARRAY(
      SELECT k FROM jsonb_each(p_sla) AS x(k, v) WHERE v = 'null'::jsonb
    );
    v_set_patch := jsonb_strip_nulls(p_sla);
    v_merged := (COALESCE(v_existing, '{}'::jsonb) - v_clear_keys) || v_set_patch;

    UPDATE public.office_settings
       SET sla_status_thresholds = v_merged,
           updated_by = v_actor
     WHERE id = 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'office_settings id=1 row missing' USING ERRCODE = 'P0002';
    END IF;
  END IF;
END;
$fn$;

REVOKE ALL ON FUNCTION public.save_notification_settings(BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_notification_settings(BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN)
  TO authenticated;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (261) ON CONFLICT DO NOTHING;
