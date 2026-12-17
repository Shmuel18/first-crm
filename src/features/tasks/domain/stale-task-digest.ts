/**
 * Who gets the morning "tasks waiting for you" email (pure, no I/O).
 *
 *  - The ASSIGNEE: every open task of theirs untouched for 24 business hours
 *    (or past its due date) — the same rule as the in-app nudge.
 *  - The ASSIGNER (usually Kaufman): tasks they gave to SOMEONE ELSE that are
 *    still untouched after 48 business hours, grouped by employee. A task you
 *    assigned to yourself never escalates to you.
 */

import { ESCALATE_BUSINESS_HOURS, isTaskAwaitingUpdate, type NudgeTaskFields } from './task-nudge';

export type DigestTask = NudgeTaskFields & {
  id: string;
  title: string;
  assigned_to: string | null;
  assigned_by: string | null;
  case_id: string | null;
};

export type StaleTaskPlan<T extends DigestTask> = {
  /** assignee id → their stale tasks */
  toAssignees: Map<string, T[]>;
  /** assigner id → (assignee id → that employee's 48h-stale tasks) */
  toAssigners: Map<string, Map<string, T[]>>;
};

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function planStaleTaskEmails<T extends DigestTask>(
  tasks: ReadonlyArray<T>,
  now: Date,
): StaleTaskPlan<T> {
  const toAssignees = new Map<string, T[]>();
  const toAssigners = new Map<string, Map<string, T[]>>();
  for (const task of tasks) {
    if (!task.assigned_to || !isTaskAwaitingUpdate(task, now)) continue;
    push(toAssignees, task.assigned_to, task);
    const by = task.assigned_by;
    if (!by || by === task.assigned_to) continue;
    if (!isTaskAwaitingUpdate(task, now, ESCALATE_BUSINESS_HOURS)) continue;
    const perEmployee = toAssigners.get(by) ?? new Map<string, T[]>();
    push(perEmployee, task.assigned_to, task);
    toAssigners.set(by, perEmployee);
  }
  return { toAssignees, toAssigners };
}
