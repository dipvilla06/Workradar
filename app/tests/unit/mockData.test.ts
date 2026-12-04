import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MOCK_ROOT = path.resolve(__dirname, '../../../mock-data/platform-squad');
const SCENARIOS = ['release-week', 'incident-day', 'quiet-day'] as const;

const OLD_TECHFLOW_NAMES = [
  'TechFlow',
  'techflow',
  'Sarah Johnson',
  'Michael Chen',
  'David Wilson',
  'Emily Davis',
  'James Miller',
  'Olivia Brown',
  'Noah Garcia',
  'Ava Martinez',
  'Ethan Taylor',
  'Sophia Anderson',
  'Lucas Thomas',
  'Mia Robinson',
];

function collectJsonFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsonFiles(full));
    else if (entry.name.endsWith('.json')) out.push(full);
  }
  return out;
}

describe('Mock Data & Brief Integrity (PRD P0-1, P0-2, P0-7)', () => {
  it('allMockJsonFilesValid: all JSON files in mock-data/platform-squad/ parse cleanly', () => {
    const files = collectJsonFiles(MOCK_ROOT);
    expect(files.length).toBeGreaterThanOrEqual(19);
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf-8');
      expect(() => JSON.parse(raw)).not.toThrow();
    }
  });

  it('noLeftoverTechFlowNames: zero occurrences of TechFlow or old team names', () => {
    const files = collectJsonFiles(MOCK_ROOT);
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf-8');
      for (const oldName of OLD_TECHFLOW_NAMES) {
        expect(raw, `${oldName} found in ${file}`).not.toContain(oldName);
      }
    }
  });

  it('allReferencedIdsExist: every person, ticket, PR, and email ID referenced exists', () => {
    const team = JSON.parse(fs.readFileSync(path.join(MOCK_ROOT, 'team.json'), 'utf-8'));
    const validPersonIds = new Set<string>([
      team.manager.id,
      ...team.engineers.map((e: { id: string }) => e.id),
    ]);

    for (const scen of SCENARIOS) {
      const sdir = path.join(MOCK_ROOT, scen);
      const slack = JSON.parse(fs.readFileSync(path.join(sdir, 'slack.json'), 'utf-8'));
      const jira = JSON.parse(fs.readFileSync(path.join(sdir, 'jira.json'), 'utf-8'));
      const github = JSON.parse(fs.readFileSync(path.join(sdir, 'github.json'), 'utf-8'));
      const emails = JSON.parse(fs.readFileSync(path.join(sdir, 'emails.json'), 'utf-8'));

      const validJiraKeys = new Set<string>(jira.map((t: { key: string }) => t.key));
      const validPrNums = new Set<number>(github.map((p: { pr_number: number }) => p.pr_number));
      const validEmailIds = new Set<string>(emails.map((e: { id: string }) => e.id));
      const validSlackIds = new Set<string>(slack.map((m: { id: string }) => m.id));

      for (const m of slack) {
        if (String(m.user_id).startsWith('u-')) {
          expect(validPersonIds.has(m.user_id), `Unknown Slack user_id ${m.user_id} in ${scen}`).toBe(true);
        }
      }
      for (const t of jira) {
        expect(validPersonIds.has(t.assignee_id), `Unknown Jira assignee_id ${t.assignee_id} in ${scen}`).toBe(true);
      }
      for (const p of github) {
        expect(validPersonIds.has(p.author_id), `Unknown GitHub author_id ${p.author_id} in ${scen}`).toBe(true);
      }

      for (const fname of ['slack.json', 'jira.json', 'github.json', 'emails.json', 'brief.json']) {
        const text = fs.readFileSync(path.join(sdir, fname), 'utf-8');
        const ticketMatches = text.match(/\b(?:PLAT|SEC|ENG|PAY|INC)-\d+\b/g) ?? [];
        for (const key of ticketMatches) {
          expect(validJiraKeys.has(key), `Missing Jira ${key} referenced in ${scen}/${fname}`).toBe(true);
        }
        const prMatches = [...text.matchAll(/PR #(\d+)/g)].map((m) => Number(m[1]));
        for (const prn of prMatches) {
          expect(validPrNums.has(prn), `Missing PR #${prn} referenced in ${scen}/${fname}`).toBe(true);
        }
      }

      const brief = JSON.parse(fs.readFileSync(path.join(sdir, 'brief.json'), 'utf-8'));
      const allItems = [
        ...brief.top_work,
        ...brief.needs_attention,
        ...brief.blocked,
        ...brief.what_happened,
        ...brief.priority_feed,
      ];
      for (const item of allItems) {
        for (const ev of item.evidence ?? []) {
          if (ev.type === 'slack') expect(validSlackIds.has(ev.id), `Missing slack ${ev.id}`).toBe(true);
          if (ev.type === 'jira') expect(validJiraKeys.has(ev.id), `Missing jira ${ev.id}`).toBe(true);
          if (ev.type === 'github') expect(validPrNums.has(Number(ev.id)), `Missing github ${ev.id}`).toBe(true);
          if (ev.type === 'email') expect(validEmailIds.has(ev.id), `Missing email ${ev.id}`).toBe(true);
        }
      }
    }
  });

  it('everyBriefItemHasValidEvidence: every brief item has reason, status, source, and >=1 resolving evidence', () => {
    for (const scen of SCENARIOS) {
      const brief = JSON.parse(
        fs.readFileSync(path.join(MOCK_ROOT, scen, 'brief.json'), 'utf-8')
      );
      for (const item of brief.priority_feed) {
        expect(item.reason && item.reason.length > 0, `Missing reason on ${scen} ${item.id}`).toBe(true);
        expect(['Needs attention', 'Blocked', 'On track']).toContain(item.status);
        expect(item.source && item.source.length > 0, `Missing source on ${scen} ${item.id}`).toBe(true);
        expect(Array.isArray(item.evidence) && item.evidence.length >= 1, `Missing evidence on ${scen} ${item.id}`).toBe(true);
      }
    }
  });

  it('scenarioBriefCountsMatchSpec: counts equal 5/5/4/11, 5/5/6/12, 3/0/0/4', () => {
    const expected: Record<(typeof SCENARIOS)[number], [number, number, number, number]> = {
      'release-week': [5, 5, 4, 11],
      'incident-day': [5, 5, 6, 12],
      'quiet-day': [3, 0, 0, 4],
    };

    for (const scen of SCENARIOS) {
      const brief = JSON.parse(
        fs.readFileSync(path.join(MOCK_ROOT, scen, 'brief.json'), 'utf-8')
      );
      const actual = [
        brief.top_work.length,
        brief.needs_attention.length,
        brief.blocked.length,
        brief.priority_feed.length,
      ];
      expect(actual, `Counts mismatch for ${scen}`).toEqual(expected[scen]);
    }
  });
});
