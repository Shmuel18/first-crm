'use client';

import { useState } from 'react';

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useTranslations } from 'next-intl';

import type { Locale } from '@/lib/i18n/direction';

import { BOARD_COLUMNS, useBoardDrag } from '../hooks/use-board-drag';
import { boardCollision } from './board-collision';
import { boardCoordinateGetter } from './board-coordinate-getter';
import { TaskBoardColumn } from './task-board-column';
import { TaskFormDialog } from './task-form-dialog';
import { TaskReassignDialog } from './task-reassign-dialog';
import { TaskThreadDialog } from './task-thread-dialog';
import { resolveThreadDialogTask } from '../domain/thread-dialog';
import { useThreadParam } from '../hooks/use-thread-param';
import type { TaskWithRelations } from '../types';

type Profile = { id: string; first_name: string | null; last_name: string | null };
type CaseOption = { id: string; case_number: string; label: string };

type Props = {
  tasks: ReadonlyArray<TaskWithRelations>;
  locale: Locale;
  assignees: ReadonlyArray<Profile>;
  cases: ReadonlyArray<CaseOption>;
  /** A task whose conversation should be open on arrival — the page resolves
   *  `?thread=<id>` (a mention/comment notification's link) into this. */
  initialThreadTask?: TaskWithRelations | null;
  /** The viewer's personal card order (mig 260); empty = default order. */
  order?: ReadonlyArray<string>;
};

const NO_ORDER: ReadonlyArray<string> = [];

export function TasksBoard({
  tasks,
  locale,
  assignees,
  cases,
  initialThreadTask = null,
  order = NO_ORDER,
}: Props) {
  const t = useTranslations('tasks.status');
  const tb = useTranslations('tasks.board');

  const [items, setItems] = useState<ReadonlyArray<TaskWithRelations>>(tasks);
  // Reconcile to fresh server data after a revalidation (render-time, no effect).
  const [syncedRef, setSyncedRef] = useState(tasks);
  if (syncedRef !== tasks) {
    setSyncedRef(tasks);
    setItems(tasks);
  }
  const { columnTasks, onDragEnd, moveTo } = useBoardDrag(items, setItems, order);

  const [editing, setEditing] = useState<TaskWithRelations | null>(null);
  const [reassignTarget, setReassignTarget] = useState<TaskWithRelations | null>(null);
  const [threadTarget, setThreadTarget] = useState<TaskWithRelations | null>(null);
  // The deep-linked thread is derived from the LIVE ?thread param, not seeded
  // once — a bell click while already on this page changes the URL without a
  // remount, and a repeat notification for the same task must reopen it.
  const { threadId, clearThreadParam } = useThreadParam();
  const dialogTask = resolveThreadDialogTask(threadId, initialThreadTask, threadTarget);

  // Small activation distance so a click (open) isn't read as a drag.
  // KeyboardSensor adds keyboard operability (A11Y-1): focus a card (Tab), pick
  // it up (Space/Enter), move across columns with arrow keys, drop (Space/Enter),
  // cancel (Esc). The card already spreads dnd's focusable attributes + keyboard
  // listeners, so the board just needed the sensor wired in.
  // boardCoordinateGetter snaps each arrow press to the adjacent column instead
  // of nudging 25px at a time (unusable on a 4-column board).
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardCoordinateGetter }),
  );

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={boardCollision} onDragEnd={onDragEnd}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {BOARD_COLUMNS.map((status) => (
            <TaskBoardColumn
              key={status}
              status={status}
              label={t(status)}
              tasks={columnTasks(status)}
              locale={locale}
              emptyLabel={tb('empty')}
              onOpen={setEditing}
              onReassign={setReassignTarget}
              onThread={setThreadTarget}
              onMove={moveTo}
            />
          ))}
        </div>
      </DndContext>

      <TaskFormDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        mode="edit"
        task={editing}
        assignees={assignees}
        cases={cases}
      />

      <TaskReassignDialog
        open={reassignTarget !== null}
        onOpenChange={(open) => {
          if (!open) setReassignTarget(null);
        }}
        task={reassignTarget}
        assignees={assignees}
      />

      <TaskThreadDialog
        open={dialogTask !== null}
        onOpenChange={(open) => {
          if (open) return;
          setThreadTarget(null);
          clearThreadParam();
        }}
        task={dialogTask}
      />
    </>
  );
}
