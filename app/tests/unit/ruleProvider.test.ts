import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DataSource, ScenarioRawData } from '../../src/data/DataSource';
import { RuleBasedBriefProvider } from '../../src/data/RuleBasedBriefProvider';
import type { ScenarioId, TeamData } from '../../src/data/types';

const MOCK_ROOT = path.resolve(__dirname, '../../../mock-data/platform-squad');
const RULE_PROVIDER_PATH = path.resolve(__dirname, '../../src/data/RuleBasedBriefProvider.ts');
const SCENARIOS: ScenarioId[] = ['release-week', 'incident-day', 'quiet-day'];

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

class TestFsDataSource implements DataSource {
  getTeam(): TeamData {
    return readJson<TeamData>(path.join(MOCK_ROOT, 'team.json'));
  }

  getScenarioData(scenario: ScenarioId): ScenarioRawData {
    const sdir = path.join(MOCK_ROOT, scenario);
    return {
      team: this.getTeam(),
      slack: readJson(path.join(sdir, 'slack.json')),
      jira: readJson(path.join(sdir, 'jira.json')),
      github: readJson(path.join(sdir, 'github.json')),
      emails: readJson(path.join(sdir, 'emails.json')),
    };
  }
}

describe('RuleBasedBriefProvider Purity & Output Integrity', () => {
  it('rulesNeverReferenceMockIdsOrNames: no hard-coded ticket IDs, PR numbers, or person/customer names', () => {
    const source = fs.readFileSync(RULE_PROVIDER_PATH, 'utf-8');
    const forbiddenTokens = [
      'PLAT-',
      'SEC-',
      'ENG-',
      'PAY-',
      'INC-',
      '482',
      '495',
      '491',
      '501',
      '503',
      '510',
      'Priya',
      'Maya',
      'Devon',
      'Hannah',
      'Samira',
      'Liam',
      'Noah',
      'Rahul',
      'Elena',
      'Marcus',
      'David Park',
      'Northstar',
      'answer-key',
      'brief.json',
    ];
    for (const token of forbiddenTokens) {
      expect(source, `Forbidden mock token "${token}" in RuleBasedBriefProvider.ts`).not.toContain(token);
    }
  });

  it('everyComputedItemHasReasonAndResolvingEvidence: all computed items across 3 scenarios resolve', () => {
    const ds = new TestFsDataSource();
    const provider = new RuleBasedBriefProvider(ds);

    for (const scen of SCENARIOS) {
      const raw = ds.getScenarioData(scen);
      const brief = provider.getBrief(scen);

      const validSlack = new Set(raw.slack.map((m) => m.id));
      const validJira = new Set(raw.jira.map((t) => t.key));
      const validGh = new Set(raw.github.map((p) => String(p.pr_number)));
      const validEmail = new Set(raw.emails.map((e) => e.id));

      for (const item of brief.priority_feed) {
        expect(item.reason.trim().length, `Empty reason on ${scen} ${item.id}`).toBeGreaterThan(0);
        expect(item.evidence.length, `Missing evidence on ${scen} ${item.id}`).toBeGreaterThanOrEqual(1);
        for (const ev of item.evidence) {
          if (ev.type === 'slack') expect(validSlack.has(ev.id)).toBe(true);
          if (ev.type === 'jira') expect(validJira.has(ev.id)).toBe(true);
          if (ev.type === 'github') expect(validGh.has(ev.id)).toBe(true);
          if (ev.type === 'email') expect(validEmail.has(ev.id)).toBe(true);
        }
      }

      for (const item of brief.top_work) {
        expect(item.summary.trim().length).toBeGreaterThan(0);
        expect(item.evidence.length).toBeGreaterThanOrEqual(1);
      }
      for (const item of brief.needs_attention) {
        expect(item.summary.trim().length).toBeGreaterThan(0);
        expect(item.evidence.length).toBeGreaterThanOrEqual(1);
      }
      for (const blk of brief.blocked) {
        expect(blk.blocker.trim().length).toBeGreaterThan(0);
        expect(blk.evidence.length).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
