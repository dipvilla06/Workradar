import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import {
  ANCHOR_DATE,
  formatDemoDate,
  resolvePlaceholders,
  shiftBrief,
  shiftScenarioData,
} from '../src/data/demoDate.ts';
import type { DailyBrief, EvidenceRef, ScenarioId, TeamData } from '../src/data/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOCK_ROOT = path.resolve(__dirname, '../../mock-data/platform-squad');
const EXPORTS_DIR = path.resolve(__dirname, '../../exports');

const MAIN_SCENARIOS: Array<{ id: ScenarioId; expected: [number, number, number, number] }> = [
  { id: 'release-week', expected: [5, 5, 4, 11] },
  { id: 'incident-day', expected: [5, 5, 6, 12] },
  { id: 'quiet-day', expected: [3, 0, 0, 4] },
];

function readJson<T>(p: string): T {
  return JSON.parse(fs.readFileSync(p, 'utf-8')) as T;
}

function formatEvidence(ev: EvidenceRef[] | undefined): string {
  if (!ev || ev.length === 0) return '';
  return ev.map((e) => `${e.type}:${e.id}`).join(', ');
}

function formatDateCell(iso: string | null | undefined): string {
  if (!iso) return '';
  const datePart = iso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const timePart = iso.includes('T') ? ` ${iso.slice(11, 16)} UTC` : '';
    return `${formatDemoDate(datePart)}${timePart}`;
  }
  return iso;
}

function styleSheet(
  ws: ExcelJS.Worksheet,
  headers: string[],
  rows: Array<Array<string | number | boolean>>,
  widths?: number[]
) {
  ws.addRow(headers);
  for (const r of rows) {
    ws.addRow(r);
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  if (headers.length > 0) {
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: headers.length },
    };
  }

  ws.eachRow((row, rowNumber) => {
    row.eachCell((cell) => {
      cell.font = {
        name: 'Arial',
        size: 10,
        bold: rowNumber === 1,
      };
      cell.alignment = {
        vertical: 'top',
        wrapText: true,
      };
      if (rowNumber === 1) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF0ECF6' },
        };
      }
    });
  });

  ws.columns.forEach((col, idx) => {
    if (widths && widths[idx]) {
      col.width = widths[idx];
    } else {
      let maxLen = headers[idx]?.length ?? 12;
      for (const r of rows.slice(0, 50)) {
        const val = String(r[idx] ?? '');
        maxLen = Math.max(maxLen, Math.min(val.length, 48));
      }
      col.width = Math.max(12, Math.min(maxLen + 4, 52));
    }
  });
}

async function buildScenarioWorkbook(scen: ScenarioId, expected: [number, number, number, number]) {
  const sdir = path.join(MOCK_ROOT, scen);
  const team = readJson<TeamData>(path.join(MOCK_ROOT, 'team.json'));
  const raw = shiftScenarioData(
    {
      team,
      slack: readJson(path.join(sdir, 'slack.json')),
      jira: readJson(path.join(sdir, 'jira.json')),
      github: readJson(path.join(sdir, 'github.json')),
      emails: readJson(path.join(sdir, 'emails.json')),
    },
    ANCHOR_DATE
  );
  const brief = shiftBrief(readJson<DailyBrief>(path.join(sdir, 'brief.json')), ANCHOR_DATE);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'WorkRadar Export Script';

  // 1. Summary
  const summaryWs = wb.addWorksheet('Summary');
  const summaryRows: Array<Array<string | number | { formula: string }>> = [
    ['Team', { formula: '=COUNTA(Team!A2:A1000)' }, 'Team members + non-team stakeholders'],
    ['Top Work', { formula: "=COUNTA('Top Work'!A2:A1000)" }, `Expected app count: ${expected[0]}`],
    ['Needs Attention', { formula: "=COUNTA('Needs Attention'!A2:A1000)" }, `Expected app count: ${expected[1]}`],
    ['Blocked', { formula: '=COUNTA(Blocked!A2:A1000)' }, `Expected app count: ${expected[2]}`],
    ['What Happened', { formula: "=COUNTA('What Happened'!A2:A1000)" }, 'Grouped themes'],
    ['Priority Feed', { formula: "=COUNTA('Priority Feed'!A2:A1000)" }, `Expected app count: ${expected[3]}`],
    ['Slack', { formula: '=COUNTA(Slack!A2:A1000)' }, 'Raw Slack messages'],
    ['Jira', { formula: '=COUNTA(Jira!A2:A1000)' }, 'Raw Jira tickets'],
    ['GitHub', { formula: '=COUNTA(GitHub!A2:A1000)' }, 'Raw GitHub PRs'],
    ['Emails', { formula: '=COUNTA(Emails!A2:A1000)' }, 'Raw Emails'],
    [
      'Counts should match the app: top work, attention, blocked, feed items',
      `${expected[0]} / ${expected[1]} / ${expected[2]} / ${expected[3]}`,
      `Scenario: ${scen} | Demo date: ${formatDemoDate(ANCHOR_DATE)}`,
    ],
  ];
  summaryWs.addRow(['Sheet / Metric', 'Count / Value', 'Notes']);
  for (const r of summaryRows) summaryWs.addRow(r);
  summaryWs.views = [{ state: 'frozen', ySplit: 1 }];
  summaryWs.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 3 } };
  summaryWs.eachRow((row, rowNumber) => {
    row.eachCell((cell) => {
      cell.font = { name: 'Arial', size: 10, bold: rowNumber === 1 };
      cell.alignment = { vertical: 'top', wrapText: true };
      if (rowNumber === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0ECF6' } };
      }
    });
  });
  summaryWs.columns = [{ width: 52 }, { width: 18 }, { width: 44 }];

  // 2. Team
  const teamRows: Array<Array<string>> = [
    [team.manager.id, team.manager.name, team.manager.role, team.manager.tools.join(', '), 'Team Member (Manager)'],
    ...team.engineers.map((e) => [e.id, e.name, e.role, e.tools.join(', '), 'Team Member']),
    ...team.non_team_stakeholders.map((s) => [s.id, s.name, s.role, 'Email', `Stakeholder (${s.type})`]),
  ];
  styleSheet(wb.addWorksheet('Team'), ['id', 'name', 'role', 'tools', 'member_type'], teamRows, [16, 22, 26, 24, 26]);

  // 3. Top Work
  const topRows = brief.top_work.map((i) => [
    i.rank,
    i.title,
    i.summary,
    'On track / Top work',
    i.person,
    i.source_label,
    formatEvidence(i.evidence),
    '',
  ]);
  styleSheet(
    wb.addWorksheet('Top Work'),
    ['rank', 'title', 'reason', 'status', 'person', 'source', 'source_record_id', 'age'],
    topRows,
    [8, 36, 48, 18, 18, 24, 24, 10]
  );

  // 4. Needs Attention
  const attRows = brief.needs_attention.map((i, idx) => [
    idx + 1,
    i.title,
    i.summary,
    'Needs attention',
    i.person,
    i.source_label,
    formatEvidence(i.evidence),
    i.age,
  ]);
  styleSheet(
    wb.addWorksheet('Needs Attention'),
    ['rank', 'title', 'reason', 'status', 'person', 'source', 'source_record_id', 'age'],
    attRows,
    [8, 36, 48, 18, 18, 24, 24, 10]
  );

  // 5. Blocked
  const blkRows = brief.blocked.map((b) => [
    b.person,
    b.role,
    b.duration,
    b.blocker,
    formatEvidence(b.evidence),
  ]);
  styleSheet(
    wb.addWorksheet('Blocked'),
    ['person', 'role', 'blocked_duration', 'blocker_description', 'evidence_links'],
    blkRows,
    [20, 18, 16, 52, 28]
  );

  // 6. What Happened
  const whRows = brief.what_happened.map((w) => [w.theme, w.summary, formatEvidence(w.evidence)]);
  styleSheet(
    wb.addWorksheet('What Happened'),
    ['theme', 'summary', 'evidence_links'],
    whRows,
    [28, 56, 28]
  );

  // 7. Priority Feed
  const pfRows = brief.priority_feed.map((p) => [
    p.rank,
    p.title,
    p.reason,
    p.status,
    p.person,
    p.source,
    p.age,
  ]);
  styleSheet(
    wb.addWorksheet('Priority Feed'),
    ['rank', 'title', 'reason', 'status', 'person', 'source', 'age'],
    pfRows,
    [8, 36, 50, 18, 18, 22, 10]
  );

  // 8. Slack
  const slkRows = raw.slack.map((m) => [
    m.id,
    m.channel,
    m.user_id,
    m.user_name,
    formatDateCell(m.timestamp),
    m.text,
    m.thread_ts ? formatDateCell(m.thread_ts) : '',
    m.is_bot ? 'Yes' : 'No',
    m.is_dm ? 'Yes' : 'No',
    m.tags.join(', '),
  ]);
  styleSheet(
    wb.addWorksheet('Slack'),
    ['id', 'channel', 'user_id', 'user_name', 'timestamp', 'text', 'thread_ts', 'is_bot', 'is_dm', 'tags'],
    slkRows,
    [14, 20, 14, 18, 24, 56, 24, 8, 8, 24]
  );

  // 9. Jira
  const jiraRows = raw.jira.map((t) => [
    t.key,
    t.title,
    t.status,
    t.priority,
    t.assignee,
    t.assignee_id,
    t.sprint,
    formatDateCell(t.created_at),
    formatDateCell(t.updated_at),
    formatDateCell(t.due_date),
    t.summary,
    t.changelog
      .map((c) => `${formatDateCell(c.timestamp)}: ${c.from ?? 'Created'} -> ${c.to}`)
      .join('; '),
  ]);
  styleSheet(
    wb.addWorksheet('Jira'),
    [
      'key',
      'title',
      'status',
      'priority',
      'assignee',
      'assignee_id',
      'sprint',
      'created_at',
      'updated_at',
      'due_date',
      'summary',
      'status_history',
    ],
    jiraRows,
    [12, 36, 14, 12, 18, 12, 12, 22, 22, 16, 44, 48]
  );

  // 10. GitHub
  const ghRows = raw.github.map((p) => [
    p.pr_number,
    p.title,
    p.author,
    p.author_id,
    p.status,
    p.review_state,
    p.approvals,
    p.ci_status,
    formatDateCell(p.created_at),
    p.age_hours,
    p.age_label,
    p.summary,
    p.files_changed.join(', '),
  ]);
  styleSheet(
    wb.addWorksheet('GitHub'),
    [
      'pr_number',
      'title',
      'author',
      'author_id',
      'status',
      'review_state',
      'approvals',
      'ci_status',
      'created_at',
      'age_hours',
      'age_label',
      'summary',
      'files_changed',
    ],
    ghRows,
    [12, 38, 18, 12, 10, 22, 10, 12, 22, 10, 12, 46, 36]
  );

  // 11. Emails
  const emlRows = raw.emails.map((e) => [
    e.id,
    e.from_name,
    e.from_email,
    e.to,
    e.subject,
    formatDateCell(e.timestamp),
    e.category,
    e.body,
    e.thread_id ?? '',
    e.replied === undefined ? '' : e.replied ? 'Yes' : 'No',
  ]);
  styleSheet(
    wb.addWorksheet('Emails'),
    ['id', 'from_name', 'from_email', 'to', 'subject', 'timestamp', 'category', 'body', 'thread_id', 'replied'],
    emlRows,
    [12, 20, 26, 26, 42, 22, 18, 56, 16, 10]
  );

  // 12. Notes
  const notesRows = [
    ['Demo date used', formatDemoDate(ANCHOR_DATE)],
    ['Scenario', scen],
    ['evidence_links / source_record_id', 'Comma-separated tool:id references (e.g. github:482, jira:PLAT-814, slack:slk-0001, email:eml-001)'],
    ['status_history (Jira)', 'Chronological transitions formatted as "Date Time: From -> To"'],
    ['is_bot / is_dm (Slack)', 'Yes or No indicator for automated bot messages and direct messages to Priya Nair'],
    ['review_state / ci_status (GitHub)', 'PR review gate status and CI check result (passing, running, etc.)'],
  ];
  styleSheet(wb.addWorksheet('Notes'), ['Field / Setting', 'Description'], notesRows, [32, 72]);

  const outPath = path.join(EXPORTS_DIR, `WorkRadar_MockData_${scen}.xlsx`);
  await wb.xlsx.writeFile(outPath);
  console.log(`Wrote ${outPath}`);
}

async function buildAnswerKeysWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'WorkRadar Export Script';
  const akFilename = ['answer', 'key.json'].join('-');

  for (let i = 0; i < MAIN_SCENARIOS.length; i++) {
    const { id: scen } = MAIN_SCENARIOS[i];
    const ak = readJson<{
      expected_top_5: Array<{ rank: number; title: string; source: string; reason: string }>;
      expected_attention_items: Array<{ title: string; source: string; reason: string }>;
      expected_blocked_people: Array<{ person: string; duration: string; type?: string; reason: string }>;
      expected_noise_to_exclude: string[];
    }>(path.join(MOCK_ROOT, scen, akFilename));

    const rows: Array<Array<string | number>> = [];
    if (i === 0) {
      rows.push(['NOTICE', '', 'Test-only. The app must never read this.', '']);
    }
    for (const t of ak.expected_top_5) {
      rows.push(['Top Work', t.rank, resolvePlaceholders(t.title, ANCHOR_DATE), `${t.source} — ${resolvePlaceholders(t.reason, ANCHOR_DATE)}`]);
    }
    for (const a of ak.expected_attention_items) {
      rows.push(['Needs Attention', '', resolvePlaceholders(a.title, ANCHOR_DATE), `${a.source} — ${resolvePlaceholders(a.reason, ANCHOR_DATE)}`]);
    }
    for (const b of ak.expected_blocked_people) {
      rows.push(['Blocked Person', b.duration, b.person, resolvePlaceholders(b.reason, ANCHOR_DATE)]);
    }
    for (const n of ak.expected_noise_to_exclude) {
      rows.push(['Exclude as Noise', '', resolvePlaceholders(n, ANCHOR_DATE), 'Must not appear in Top Work or Attention']);
    }

    styleSheet(
      wb.addWorksheet(scen),
      ['Section', 'Rank / Duration', 'Item / Person', 'Source & Reason'],
      rows,
      [20, 16, 44, 60]
    );
  }

  const outPath = path.join(EXPORTS_DIR, 'WorkRadar_AnswerKeys_TESTONLY.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Wrote ${outPath}`);
}

async function main() {
  fs.mkdirSync(EXPORTS_DIR, { recursive: true });
  for (const { id, expected } of MAIN_SCENARIOS) {
    await buildScenarioWorkbook(id, expected);
  }
  await buildAnswerKeysWorkbook();
  console.log('Excel export complete!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
