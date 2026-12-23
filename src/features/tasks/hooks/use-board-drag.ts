'use client';

import { useState } from 'react';

import type { DragEndEvent } from '@dnd-kit/core';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { changeTaskStatusAction } from '../actions/change-task-status';
import { saveTaskBoardOrderAction } from '../actions/save-task-board-order';
import { mergeColumnOrder, orderColumn, placeAt } from '../domain/board-order';
import type { TaskStatus, TaskWithRelations } from '../types';

export const BOARD_COLUMNS: TaskStatus[] = ['pending', 'in_progress', 'snoozed', 'completed'];

const isBoardColumn = (id: string): id is TaskStatus =>
  (BOARD_COLUMNS as readonly string[]).includes(id);

type Items = ReadonlyArray<TaskWithRelations>;

/**
 * Drag on the tasks board: up/down inside a column = the user's PERSONAL card
 * order (mig 260, saved per user); into another column = status change, and
 * the card lands where it was dropped. Both optimistic, rolled back on error.
 */
export function useBoardDrag(
  items: Items,
  setItems: (next: Items | ((cur: Items) => Items)) => void,
  initialOrder: ReadonlyArray<string>,
): {
  columnTasks: (status: TaskStatus) => TaskWithRelations[];
  onDragEnd: (event: DragEndEvent) => void;
  moveTo: (task: TaskWithRelations, status: TaskStatus) => void;
} {
  const tc = useTranslations('common');
  const [order, setOrder] = useState<ReadonlyArray<string>>(initialOrder);
  // Reconcile to fresh server data after a refresh (render-time, no effect).
  const [syncedOrder, setSyncedOrder] = useState(initialOrder);
  if (syncedOrder !== initialOrder) {
    setSyncedOrder(initialOrder);
    setOrder(initialOrder);
  }

  const columnTasks = (status: TaskStatus): TaskWithRelations[] =>
    orderColumn(
      items.filter((it) => it.status === status),
      order,
    );

  const saveOrder = (next: string[]): void => {
    const previous = order;
    setOrder(next);
    void saveTaskBoardOrderAction(next).then((res) => {
      if (res.ok) return;
      setOrder(previous);
      toast.error(tc('saveFailed'));
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (!over) return;
    const taskId = String(active.id);
    const overId = String(over.id);
    const task = items.find((it) => it.id === taskId);
    if (!task || overId === taskId) return;

    // Dropped on a card → that card's column and slot; on a column's empty
    // area → the top of that column.
    const overTask = items.find((it) => it.id === overId);
    const target = overTask ? overTask.status : isBoardColumn(overId) ? overId : null;
    if (!target) return;
    const columnIds = columnTasks(target).map((t) => t.id);
    const index = overTask ? columnIds.indexOf(overId) : 0;

    if (target === task.status) {
      if (!overTask) return;
      saveOrder(mergeColumnOrder(order, placeAt(columnIds, taskId, index)));
      return;
    }

    saveOrder(mergeColumnOrder(order, placeAt(columnIds, taskId, index)));
    changeStatus(taskId, target);
  };

  const changeStatus = (taskId: string, target: TaskStatus): void => {
    const previousItems = items;
    setItems((cur) => cur.map((it) => (it.id === taskId ? { ...it, status: target } : it)));
    void changeTaskStatusAction(taskId, target).then((res) => {
      if (res.ok) return;
      setItems(previousItems);
      toast.error(tc('saveFailed'));
    });
  };

  // The ⋯ menu's "move to" — the only way on a phone, where the columns stack
  // and dragging between them is impractical. Lands at the top of the column.
  const moveTo = (task: TaskWithRelations, target: TaskStatus): void => {
    if (task.status === target) return;
    saveOrder(mergeColumnOrder(order, placeAt(columnTasks(target).map((t) => t.id), task.id, 0)));
    changeStatus(task.id, target);
  };

  return { columnTasks, onDragEnd, moveTo };
}
