-- 264: follow-up on missed PBX calls (Kaufman, 2026-12-21).
--
-- 1. A bell kind 'missed_call': when a known client's call goes unanswered,
--    the case's responsible advisor gets a notification (bell + push only —
--    deliberately NOT in the email mirror's kind list).
-- 2. office_settings.missed_call_assignee_id: who gets the call-back TASK for
--    each missed number (the secretary). One open task per number; repeat
--    calls bump its count instead of opening another. NULL = no tasks. Set by
--    the owner on the calls screen — not hardcoded to a person or role.

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'task_assigned',
    'task_completed',
    'case_status_overdue',
    'task_reminder',
    'case_mention',
    'task_mention',
    'backup_stale',
    'erasure_stale',
    'web_lead',
    'task_comment',
    'ai_digest',
    'calendar_reminder',
    'expense_added',
    'missed_call'
  ));

ALTER TABLE public.office_settings
  ADD COLUMN missed_call_assignee_id UUID
    REFERENCES public.profiles(id) ON DELETE SET NULL;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (264) ON CONFLICT DO NOTHING;
