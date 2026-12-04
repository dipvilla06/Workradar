import { describe, expect, it } from 'vitest';
import {
  assignInTriage,
  clearTriageStorage,
  computeScenarioCounts,
  computeSnoozeUntil,
  EMPTY_TRIAGE,
  getAssigneeFromTriage,
  getSnoozedUntilFromTriage,
  isDoneInTriage,
  isItemActiveInTriage,
  isSnoozedInTriage,
  loadTriageState,
  markDoneInTriage,
  pruneExpiredSnoozes,
  reopenInTriage,
  saveTriageState,
  snoozeInTriage,
  unassignInTriage,
  unsnoozeInTriage,
  type AllTriageState,
} from '../../src/context/triageStore';
import { formatSnoozeReturnTime } from '../../src/data/demoDate';
import { FixtureBriefProvider } from '../../src/data/FixtureBriefProvider';
import { MockDataSource } from '../../src/data/MockDataSource';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('Triage Store: Assign, Mark done, Snooze', () => {
  it('assigns and unassigns items and shares state by evidence key', () => {
    const ev = [{ type: 'github' as const, id: '482' }];
    let state = assignInTriage(EMPTY_TRIAGE, 'rw-att-1', 'Maya Chen', ev);

    expect(getAssigneeFromTriage(state, 'rw-att-1', ev)).toBe('Maya Chen');
    expect(getAssigneeFromTriage(state, 'rw-pf-1', ev)).toBe('Maya Chen');

    state = unassignInTriage(state, 'rw-pf-1', ev);
    expect(getAssigneeFromTriage(state, 'rw-att-1', ev)).toBeUndefined();
    expect(getAssigneeFromTriage(state, 'rw-pf-1', ev)).toBeUndefined();
  });

  it('marks items done and reopens them', () => {
    const ev = [{ type: 'jira' as const, id: 'PLAT-814' }];
    let state = markDoneInTriage(EMPTY_TRIAGE, 'rw-tw-2', ev);

    expect(isDoneInTriage(state, 'rw-tw-2', ev)).toBe(true);
    expect(isDoneInTriage(state, 'rw-pf-2', ev)).toBe(true);
    expect(isItemActiveInTriage(state, 'rw-pf-2', ev)).toBe(false);

    state = reopenInTriage(state, 'rw-pf-2', ev);
    expect(isDoneInTriage(state, 'rw-tw-2', ev)).toBe(false);
    expect(isItemActiveInTriage(state, 'rw-pf-2', ev)).toBe(true);
  });

  it('snoozes items, formats return time without commas, and expires automatically', () => {
    const baseNow = new Date(2026, 11, 4, 14, 30, 0, 0).getTime(); // Fri 4 Dec 2026 2:30 PM
    const oneHour = computeSnoozeUntil('1h', baseNow);
    const tomorrow = computeSnoozeUntil('tomorrow', baseNow);
    const monday = computeSnoozeUntil('monday', baseNow);

    expect(oneHour).toBe(baseNow + 3_600_000);
    expect(new Date(tomorrow).getHours()).toBe(9);
    expect(new Date(tomorrow).getDate()).toBe(5);
    expect(new Date(monday).getDay()).toBe(1);
    expect(new Date(monday).getHours()).toBe(9);

    const formatted = formatSnoozeReturnTime(tomorrow);
    expect(formatted).not.toContain(',');
    expect(formatted).toContain('9:00 AM');

    const ev = [{ type: 'email' as const, id: 'eml-001' }];
    let state = snoozeInTriage(EMPTY_TRIAGE, 'rw-att-2', oneHour, ev);

    expect(isSnoozedInTriage(state, 'rw-att-2', ev, baseNow)).toBe(true);
    expect(getSnoozedUntilFromTriage(state, 'rw-att-2', ev, baseNow)).toBe(oneHour);
    expect(isItemActiveInTriage(state, 'rw-att-2', ev, baseNow)).toBe(false);

    // After snooze timestamp passes, item returns automatically
    const afterExpiry = oneHour + 1;
    expect(isSnoozedInTriage(state, 'rw-att-2', ev, afterExpiry)).toBe(false);
    expect(getSnoozedUntilFromTriage(state, 'rw-att-2', ev, afterExpiry)).toBeUndefined();
    expect(isItemActiveInTriage(state, 'rw-att-2', ev, afterExpiry)).toBe(true);

    const pruned = pruneExpiredSnoozes(state, afterExpiry);
    expect(Object.keys(pruned.snoozed)).toHaveLength(0);

    // Unsnooze manually before expiry
    state = unsnoozeInTriage(state, 'rw-att-2', ev);
    expect(isSnoozedInTriage(state, 'rw-att-2', ev, baseNow)).toBe(false);
  });

  it('persists per-scenario triage state across reload and clears on Reset demo', () => {
    const storage = createMemoryStorage();
    const initial: AllTriageState = {
      'release-week': assignInTriage(
        markDoneInTriage(EMPTY_TRIAGE, 'rw-pf-1'),
        'rw-pf-2',
        'Devon Brooks'
      ),
      'incident-day': snoozeInTriage(EMPTY_TRIAGE, 'inc-pf-1', Date.now() + 60_000),
    };

    saveTriageState(initial, storage);
    const reloaded = loadTriageState(storage);

    expect(reloaded['release-week']?.done).toContain('rw-pf-1');
    expect(reloaded['release-week']?.assigned['rw-pf-2']).toBe('Devon Brooks');
    expect(reloaded['incident-day']?.snoozed['inc-pf-1']).toBeGreaterThan(Date.now());

    clearTriageStorage(storage);
    expect(loadTriageState(storage)).toEqual({});
  });

  it('excludes done and snoozed items from active counts', () => {
    const ds = new MockDataSource();
    const bp = new FixtureBriefProvider();
    const rawData = ds.getScenarioData('release-week');
    const brief = bp.getBrief('release-week');
    const now = Date.now();

    const baseCounts = computeScenarioCounts(rawData, brief, EMPTY_TRIAGE, now);
    expect(baseCounts.priorityFeed).toBe(11);
    expect(baseCounts.needsAttention).toBe(5);
    expect(baseCounts.blocked).toBe(4);

    // Mark 1 attention item done (shares evidence with top_work & priority_feed) and snooze 1 blocked person
    const attItem = brief.needs_attention[0];
    const blkItem = brief.blocked[0];

    let triage = markDoneInTriage(EMPTY_TRIAGE, attItem.id, attItem.evidence);
    triage = snoozeInTriage(triage, blkItem.id, now + 3_600_000, blkItem.evidence);

    const updatedCounts = computeScenarioCounts(rawData, brief, triage, now);
    expect(updatedCounts.needsAttention).toBe(4);
    expect(updatedCounts.blocked).toBe(3);
    expect(updatedCounts.priorityFeed).toBe(9);
  });
});
