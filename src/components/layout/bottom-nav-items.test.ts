import { describe, expect, it } from 'vitest';

import { pickBottomNavItems, type BottomNavAccess } from './bottom-nav-items';

const none: BottomNavAccess = {
  isManager: false,
  isOwner: false,
  canViewCollections: false,
  canUseTimeClock: false,
  canViewInbox: false,
};
const keys = (a: BottomNavAccess): { tabs: string[]; more: string[] } => {
  const r = pickBottomNavItems(a);
  return { tabs: r.tabs.map((i) => i.key), more: r.more.map((i) => i.key) };
};

describe('pickBottomNavItems', () => {
  it('gives the owner cases, tasks, time clock and calls', () => {
    const r = keys({ isManager: true, isOwner: true, canViewCollections: true, canUseTimeClock: true, canViewInbox: true });
    expect(r.tabs).toEqual(['cases', 'tasks', 'timeClock', 'calls']);
    expect(r.more).toContain('calendar');
    expect(r.more).toContain('contacts');
    expect(r.more).toContain('maaser');
  });

  it('fills a time-tracked employee’s missing calls tab with the calendar', () => {
    expect(keys({ ...none, canUseTimeClock: true }).tabs).toEqual(['cases', 'tasks', 'timeClock', 'calendar']);
  });

  it('gives a plain employee calendar and contacts, and hides what they cannot open', () => {
    const r = keys(none);
    expect(r.tabs).toEqual(['cases', 'tasks', 'calendar', 'contacts']);
    expect(r.more).not.toContain('calls');
    expect(r.more).not.toContain('statistics');
    expect(r.more).toContain('settings');
  });
});
