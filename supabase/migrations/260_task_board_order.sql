-- 260 — personal card order on the tasks board.
--
-- Each user can drag task cards up/down inside a board column into their own
-- order. The order is PER USER: rearranging your board never changes anyone
-- else's. Stored as one row per user holding the task ids in that user's
-- order (a missing row = default order). Ids only — a task id the user
-- cannot see is meaningless here, the board only ever shows tasks the tasks
-- RLS already returned. Tasks not in the list (new ones) render at the top
-- of their column so nothing new gets buried.
--
-- Mirrors case_block_preferences (mig 103): own-row table, own-row RLS,
-- cosmetic → excluded from backups.

CREATE TABLE IF NOT EXISTS public.task_board_order (
  user_id    UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_ids   UUID[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT task_board_order_len CHECK (cardinality(task_ids) <= 1000)
);

DROP TRIGGER IF EXISTS trg_task_board_order_updated_at ON public.task_board_order;
CREATE TRIGGER trg_task_board_order_updated_at
  BEFORE UPDATE ON public.task_board_order
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.task_board_order ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS task_board_order_own ON public.task_board_order;
CREATE POLICY task_board_order_own ON public.task_board_order
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_board_order TO authenticated;

-- schema-version gate (migration 143): self-register this migration's number.
INSERT INTO public.schema_version (version) VALUES (260) ON CONFLICT DO NOTHING;
