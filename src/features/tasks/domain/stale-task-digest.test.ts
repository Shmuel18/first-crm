import { describe, expect, it } from 'vitest';

import { planStaleTaskEmails, type DigestTask } from './stale-task-digest';

// Israel is UTC+3 in August 2026. 2026-08-03 is a Monday.
const NOW = new Date('2026-08-05T06:00:00Z'); // Wednesday 09:00 Israel
const MON = '2026-08-03T06:00:00Z'; // 48 business hours before NOW
const TUE = '2026-08-04T06:00:00Z'; // 24 business hours before NOW
const WED = '2026-08-05T05:00:00Z'; // fresh

const task = (id: string, over: Partial<DigestTask>): DigestTask => ({
  id,
  title: id,
  status: 'pending',
  due_date: null,
  updated_at: MON,
  assigned_to: 'emp',
  assigned_by: 'boss',
  case_id: null,
  ...over,
});

describe('planStaleTaskEmails', () => {
  it('emails the employee at 24h and escalates to the assigner only at 48h', () => {
    const plan = planStaleTaskEmails(
      [task('old', {}), task('mid', { updated_at: TUE }), task('new', { updated_at: WED })],
      NOW,
    );
    expect(plan.toAssignees.get('emp')?.map((t) => t.id)).toEqual(['old', 'mid']);
    expect(
      plan.toAssigners
        .get('boss')
        ?.get('emp')
        ?.map((t) => t.id),
    ).toEqual(['old']);
  });

  it('never escalates a task the assigner gave to themselves', () => {
    const plan = planStaleTaskEmails([task('self', { assigned_by: 'emp' })], NOW);
    expect(plan.toAssignees.get('emp')).toHaveLength(1);
    expect(plan.toAssigners.size).toBe(0);
  });

  it('includes in-progress tasks, skips snoozed/closed and unassigned ones', () => {
    const plan = planStaleTaskEmails(
      [
        task('ip', { status: 'in_progress' }),
        task('sn', { status: 'snoozed' }),
        task('done', { status: 'completed' }),
        task('nobody', { assigned_to: null }),
      ],
      NOW,
    );
    expect(plan.toAssignees.get('emp')?.map((t) => t.id)).toEqual(['ip']);
    expect(plan.toAssignees.size).toBe(1);
  });

  it('groups an assigner’s escalation by employee', () => {
    const plan = planStaleTaskEmails(
      [
        task('a', { assigned_to: 'e1' }),
        task('b', { assigned_to: 'e2' }),
        task('c', { assigned_to: 'e1' }),
      ],
      NOW,
    );
    const boss = plan.toAssigners.get('boss');
    expect(boss?.get('e1')?.map((t) => t.id)).toEqual(['a', 'c']);
    expect(boss?.get('e2')?.map((t) => t.id)).toEqual(['b']);
  });
});
