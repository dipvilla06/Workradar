import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ANCHOR_DATE,
  formatDemoDate,
  formatShortDate,
  getDemoDay,
  resolvePlaceholders,
  shiftBrief,
  shiftScenarioData,
} from '../../src/data/demoDate';
import type { DailyBrief, ScenarioId, TeamData } from '../../src/data/types';

const MOCK_ROOT = path.resolve(__dirname, '../../../mock-data/platform-squad');
const SCENARIOS = ['release-week', 'incident-day', 'quiet-day', 'mixed-day', 'mixed-day-2'] as const;

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

describe('Demo Date Shifting & Business-Day Placeholders', () => {
  it('pinnedDatePreservesTimestampsAndResolvesZeroRawPlaceholders: all 5 scenarios at ANCHOR_DATE', () => {
    const team = readJson<TeamData>(path.join(MOCK_ROOT, 'team.json'));

    for (const scen of SCENARIOS) {
      const sdir = path.join(MOCK_ROOT, scen);
      const raw = {
        team,
        slack: readJson<any[]>(path.join(sdir, 'slack.json')),
        jira: readJson<any[]>(path.join(sdir, 'jira.json')),
        github: readJson<any[]>(path.join(sdir, 'github.json')),
        emails: readJson<any[]>(path.join(sdir, 'emails.json')),
      };

      const shifted = shiftScenarioData(raw, ANCHOR_DATE);

      // Every timestamp, created_at, updated_at, due_date must be identical to original at ANCHOR_DATE
      expect(shifted.slack.map((m) => m.timestamp)).toEqual(raw.slack.map((m) => m.timestamp));
      expect(shifted.jira.map((t) => [t.created_at, t.updated_at, t.due_date])).toEqual(
        raw.jira.map((t) => [t.created_at, t.updated_at, t.due_date])
      );
      expect(shifted.github.map((p) => p.created_at)).toEqual(raw.github.map((p) => p.created_at));
      expect(shifted.emails.map((e) => e.timestamp)).toEqual(raw.emails.map((e) => e.timestamp));

      // Zero raw {{ }} placeholders anywhere in resolved scenario data
      const serialized = JSON.stringify(shifted);
      expect(serialized, `Raw placeholder found in ${scen}`).not.toMatch(/\{\{|\}\}/);

      const briefPath = path.join(sdir, 'brief.json');
      if (fs.existsSync(briefPath)) {
        const brief = readJson<DailyBrief>(briefPath);
        const shiftedBrief = shiftBrief(brief, ANCHOR_DATE);
        expect(shiftedBrief.as_of).toBe(brief.as_of);
        expect(JSON.stringify(shiftedBrief)).not.toMatch(/\{\{|\}\}/);
      }
    }
  });

  it('shiftsCorrectlyForMondayWednesdayThursdayAndSunday: weekend snap + business-day placeholders', () => {
    // Wednesday (anchor)
    const wed = getDemoDay('2026-12-02');
    expect(wed).toBe('2026-12-02');
    expect(formatDemoDate(wed)).toBe('Wed 2 Dec 2026');
    expect(resolvePlaceholders('{{weekday:+2bd}} / {{date:+12bd}}', wed)).toBe('Friday / 18 Dec');

    // Thursday
    const thu = getDemoDay('2026-12-03');
    expect(thu).toBe('2026-12-03');
    expect(formatDemoDate(thu)).toBe('Thu 3 Dec 2026');
    expect(resolvePlaceholders('{{weekday:+2bd}} / {{date:+12bd}}', thu)).toBe('Monday / 21 Dec');

    // Sunday -> snaps back to Friday Dec 4
    const sun = getDemoDay('2026-12-06');
    expect(sun).toBe('2026-12-04');
    expect(formatDemoDate(sun)).toBe('Fri 4 Dec 2026');
    expect(resolvePlaceholders('{{weekday:+2bd}} / {{date:+12bd}}', sun)).toBe('Tuesday / 22 Dec');

    // Monday
    const mon = getDemoDay('2026-12-07');
    expect(mon).toBe('2026-12-07');
    expect(formatDemoDate(mon)).toBe('Mon 7 Dec 2026');
    expect(formatShortDate(mon)).toBe('7 Dec');
    expect(resolvePlaceholders('{{weekday:+2bd}} / {{date:+12bd}}', mon)).toBe('Wednesday / 23 Dec');
  });
});
