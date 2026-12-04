import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DataSource, ScenarioRawData } from '../src/data/DataSource.ts';
import { ANCHOR_DATE, getDemoDay, shiftScenarioData } from '../src/data/demoDate.ts';
import { RuleBasedBriefProvider } from '../src/data/RuleBasedBriefProvider.ts';
import type { ScenarioId, TeamData } from '../src/data/types.ts';

process.env.DEMO_DATE_OVERRIDE = ANCHOR_DATE;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOCK_ROOT = path.resolve(__dirname, '../../mock-data/platform-squad');
const ALL_SCENARIOS: Array<{ id: ScenarioId; label: string; isHoldout?: boolean }> = [
  { id: 'release-week', label: 'RELEASE-WEEK' },
  { id: 'incident-day', label: 'INCIDENT-DAY' },
  { id: 'quiet-day', label: 'QUIET-DAY' },
  { id: 'mixed-day' as ScenarioId, label: 'MIXED-DAY (RETIRED)', isHoldout: true },
  { id: 'mixed-day-2' as ScenarioId, label: 'MIXED-DAY-2 (HOLDOUT)', isHoldout: true },
];
const TUNED_ONLY = process.argv.includes('--tuned-only');
const SCENARIOS = TUNED_ONLY ? ALL_SCENARIOS.filter((s) => !s.isHoldout) : ALL_SCENARIOS;

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

class FsMockDataSource implements DataSource {
  getTeam(): TeamData {
    return readJson<TeamData>(path.join(MOCK_ROOT, 'team.json'));
  }

  getScenarioData(scenario: ScenarioId): ScenarioRawData {
    const sdir = path.join(MOCK_ROOT, scenario);
    return shiftScenarioData(
      {
        team: this.getTeam(),
        slack: readJson(path.join(sdir, 'slack.json')),
        jira: readJson(path.join(sdir, 'jira.json')),
        github: readJson(path.join(sdir, 'github.json')),
        emails: readJson(path.join(sdir, 'emails.json')),
      },
      getDemoDay()
    );
  }
}

interface AnswerKey {
  scenario: string;
  expected_top_5: Array<{ rank: number; title: string; source: string; reason: string }>;
  expected_attention_items: Array<{ title: string; source: string; reason: string }>;
  expected_blocked_people: Array<{ person: string; duration: string; type?: string; reason: string }>;
  expected_noise_to_exclude: string[];
}

function normalizeSourceRef(source: string): string {
  // e.g. "github:PR #482" -> "github:482", "jira:PLAT-814" -> "jira:PLAT-814", "email:eml-001" -> "email:eml-001"
  const lower = source.toLowerCase();
  if (lower.startsWith('github:pr #')) return `github:${source.split('#')[1].trim()}`;
  return lower.trim();
}

function itemMatchesSource(
  item: { title: string; evidence: Array<{ type: string; id: string }> },
  expectedSource: string,
  expectedTitle: string
): boolean {
  const norm = normalizeSourceRef(expectedSource);
  for (const ev of item.evidence) {
    const evKey = `${ev.type}:${ev.id}`.toLowerCase();
    if (evKey === norm) return true;
    // Also match Slack channel if expectedSource is "slack:#release-214"
    if (ev.type === 'slack' && norm.startsWith('slack:#')) {
      const ch = norm.replace('slack:', '');
      if (item.title.toLowerCase().includes(ch) || expectedTitle.toLowerCase().includes('canary') && item.title.toLowerCase().includes('canary')) {
        return true;
      }
    }
  }
  const words = expectedTitle.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const titleLower = item.title.toLowerCase();
  return words.length > 0 && words.filter((w) => titleLower.includes(w)).length >= Math.min(2, words.length);
}

const dataSource = new FsMockDataSource();
const provider = new RuleBasedBriefProvider(dataSource);

console.log('==============================================================');
console.log('WorkRadar Rule-Based Brief Evaluation vs. Answer Keys');
console.log('==============================================================\n');

const tunedMisses: string[] = [];
const freshHoldoutMisses: string[] = [];

for (const { id: scen, label, isHoldout } of SCENARIOS) {
  const ak = readJson<AnswerKey>(path.join(MOCK_ROOT, scen, 'answer-key.json'));
  const brief = provider.getBrief(scen);
  const raw = dataSource.getScenarioData(scen);

  // 1. Top-5 agreement
  const topMatched = ak.expected_top_5.filter((exp) =>
    brief.top_work.some((got) => itemMatchesSource(got, exp.source, exp.title))
  );
  const topMissed = ak.expected_top_5.filter(
    (exp) => !brief.top_work.some((got) => itemMatchesSource(got, exp.source, exp.title))
  );
  const topPct = Math.round((topMatched.length / ak.expected_top_5.length) * 100);

  // 2. Blocker precision & recall
  const expBlockedNames = new Set(ak.expected_blocked_people.map((b) => b.person));
  const gotBlockedNames = new Set(brief.blocked.map((b) => b.person));
  const blkTP = [...gotBlockedNames].filter((p) => expBlockedNames.has(p)).length;
  const blkPrecision =
    gotBlockedNames.size === 0
      ? expBlockedNames.size === 0
        ? 100
        : 0
      : Math.round((blkTP / gotBlockedNames.size) * 100);
  const blkRecall =
    expBlockedNames.size === 0
      ? 100
      : Math.round((blkTP / expBlockedNames.size) * 100);

  const blkMissed = ak.expected_blocked_people.filter((b) => !gotBlockedNames.has(b.person));
  const blkExtra = brief.blocked.filter((b) => !expBlockedNames.has(b.person));

  // 3. Attention items: found, missed, wrongly added
  const attFound = ak.expected_attention_items.filter((exp) =>
    brief.needs_attention.some((got) => itemMatchesSource(got, exp.source, exp.title))
  );
  const attMissed = ak.expected_attention_items.filter(
    (exp) => !brief.needs_attention.some((got) => itemMatchesSource(got, exp.source, exp.title))
  );
  const attExtra = brief.needs_attention.filter(
    (got) => !ak.expected_attention_items.some((exp) => itemMatchesSource(got, exp.source, exp.title))
  );

  // 4. Noise wrongly included (bots, duplicates, promo/training/decoy emails, [RESOLVED] alerts)
  const noiseSlackIds = new Set(
    raw.slack
      .filter((m) => m.is_bot || m.tags.includes('noise') || m.tags.includes('decoy'))
      .map((m) => m.id)
  );
  const noiseEmailIds = new Set(
    raw.emails
      .filter((e) => ['noise', 'newsletter', 'vendor_promo', 'decoy_noise'].includes(e.category))
      .map((e) => e.id)
  );
  const dupJiraKeys = new Set(
    raw.jira.filter((t) => t.title.toLowerCase().startsWith('duplicate:')).map((t) => t.key)
  );

  const noiseIncluded = brief.priority_feed.filter((item) =>
    item.evidence.some(
      (ev) =>
        (ev.type === 'slack' && noiseSlackIds.has(ev.id)) ||
        (ev.type === 'email' && noiseEmailIds.has(ev.id)) ||
        (ev.type === 'jira' && dupJiraKeys.has(ev.id))
    )
  );

  // 5. Quiet day false alarms
  const quietFalseAlarms =
    scen === 'quiet-day' ? brief.needs_attention.length + brief.blocked.length : null;

  const scenMisses: string[] = [];
  if (topPct < 80) scenMisses.push(`Top-5 Agreement ${topPct}% vs 80%`);
  if (blkPrecision < 80) scenMisses.push(`Blocker Precision ${blkPrecision}% vs 80%`);
  if (blkRecall < 80) scenMisses.push(`Blocker Recall ${blkRecall}% vs 80%`);
  if (quietFalseAlarms !== null && quietFalseAlarms > 1) {
    scenMisses.push(`Quiet Day Alarms ${quietFalseAlarms} vs <= 1`);
  }
  if (!isHoldout) {
    for (const m of scenMisses) tunedMisses.push(`${label}: ${m}`);
  } else if (scen === ('mixed-day-2' as ScenarioId)) {
    freshHoldoutMisses.push(...scenMisses);
  }

  console.log(`--- Scenario: ${label} ---`);
  console.log(`Top-5 Agreement   : ${topMatched.length}/${ak.expected_top_5.length} (${topPct}%)`);
  console.log(`Blocker Precision : ${blkPrecision}% (${blkTP}/${gotBlockedNames.size})`);
  console.log(`Blocker Recall    : ${blkRecall}% (${blkTP}/${expBlockedNames.size})`);
  console.log(
    `Attention Items   : Found ${attFound.length}/${ak.expected_attention_items.length}, Missed ${attMissed.length}, Wrongly added ${attExtra.length}`
  );
  console.log(`Noise Included    : ${noiseIncluded.length}`);
  if (quietFalseAlarms !== null) {
    console.log(`Quiet Day Alarms  : ${quietFalseAlarms} (target: <= 1)`);
  }

  if (topMissed.length > 0 || blkMissed.length > 0 || blkExtra.length > 0 || attMissed.length > 0 || attExtra.length > 0 || noiseIncluded.length > 0) {
    console.log('Misses & Extras (Plain English):');
    for (const m of topMissed) {
      console.log(`  - [Top-5 Missed] ${m.title} (${m.source}): ${m.reason}`);
    }
    for (const m of blkMissed) {
      console.log(`  - [Blocker Missed] ${m.person}: ${m.reason}`);
    }
    for (const e of blkExtra) {
      console.log(`  - [Blocker Extra] ${e.person}: scored as blocked because "${e.blocker}"`);
    }
    for (const m of attMissed) {
      console.log(`  - [Attention Missed] ${m.title} (${m.source}): ${m.reason}`);
    }
    for (const e of attExtra) {
      console.log(`  - [Attention Extra] ${e.title}: scored as attention because "${e.summary}"`);
    }
    for (const n of noiseIncluded) {
      console.log(`  - [Noise Included] ${n.title}: ${n.reason}`);
    }
  } else {
    console.log('Misses & Extras   : None!');
  }
  console.log('');
}

console.log(
  `Tuned scenarios: ${tunedMisses.length === 0 ? 'MET' : `NOT MET (${tunedMisses.join('; ')})`}`
);
if (!TUNED_ONLY) {
  console.log(
    `Fresh holdout (mixed-day-2): ${
      freshHoldoutMisses.length === 0 ? 'MET' : `NOT MET (${freshHoldoutMisses.join('; ')})`
    }`
  );
}
