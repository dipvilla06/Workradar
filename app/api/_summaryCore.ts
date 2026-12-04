import rwBrief from '../../mock-data/platform-squad/release-week/brief.json';
import incBrief from '../../mock-data/platform-squad/incident-day/brief.json';
import qBrief from '../../mock-data/platform-squad/quiet-day/brief.json';
import teamJson from '../../mock-data/platform-squad/team.json';

import { shiftBrief } from '../src/data/demoDate';
import { validateAiSummary, type SummaryApiResponse } from '../src/data/dailySummary';
import type { DailyBrief, EvidenceRef, ScenarioId, TeamData } from '../src/data/types';

export const GEMINI_FREE_TIER_MODEL = 'gemini-3.8-flash';
export const MAX_BODY_BYTES = 8192;
export const REQUEST_TIMEOUT_MS = 8000;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_PER_IP = 10;
export const DAILY_REQUEST_CAP = 50;

const VALID_SCENARIOS = new Set<ScenarioId>(['release-week', 'incident-day', 'quiet-day']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-zA-Z0-9:_-]{1,64}$/;

const BUNDLED_BRIEFS: Record<ScenarioId, DailyBrief> = {
  'release-week': rwBrief as DailyBrief,
  'incident-day': incBrief as DailyBrief,
  'quiet-day': qBrief as DailyBrief,
};

const BUNDLED_TEAM = teamJson as TeamData;
const KNOWN_PEOPLE: string[] = [
  BUNDLED_TEAM.manager.name,
  ...BUNDLED_TEAM.engineers.map((e) => e.name),
  ...BUNDLED_TEAM.non_team_stakeholders.map((s) => s.name),
];

export interface ValidatedSummaryRequest {
  scenario: ScenarioId;
  demoDate: string;
  excludedIds: string[];
}

export type ParseResult =
  | { ok: true; data: ValidatedSummaryRequest }
  | { ok: false; status: 400 | 413; error: string };

export function parseAndValidateSummaryRequest(
  rawBody: string,
  byteLength: number = Buffer.byteLength(rawBody, 'utf-8')
): ParseResult {
  if (byteLength > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request body too large' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { ok: false, status: 400, error: 'Malformed JSON body' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: 'Request body must be a JSON object' };
  }

  const obj = parsed as Record<string, unknown>;
  const scenario = obj.scenario;
  if (typeof scenario !== 'string' || !VALID_SCENARIOS.has(scenario as ScenarioId)) {
    return { ok: false, status: 400, error: 'Unknown or invalid scenario' };
  }

  const demoDate = obj.demoDate;
  if (typeof demoDate !== 'string' || !ISO_DATE_RE.test(demoDate)) {
    return { ok: false, status: 400, error: 'Invalid demoDate (expected YYYY-MM-DD)' };
  }

  let excludedIds: string[] = [];
  if (obj.excludedIds !== undefined) {
    if (!Array.isArray(obj.excludedIds) || obj.excludedIds.length > 200) {
      return { ok: false, status: 400, error: 'Invalid excludedIds list' };
    }
    for (const item of obj.excludedIds) {
      if (typeof item !== 'string' || !ID_RE.test(item)) {
        return { ok: false, status: 400, error: 'Invalid excludedIds entry' };
      }
    }
    excludedIds = obj.excludedIds;
  }

  return {
    ok: true,
    data: {
      scenario: scenario as ScenarioId,
      demoDate,
      excludedIds,
    },
  };
}

function isExcluded(
  id: string,
  evidence: EvidenceRef[],
  excludedSet: Set<string>
): boolean {
  if (excludedSet.has(id)) return true;
  if (evidence.length > 0) {
    const ek = `${evidence[0].type}:${evidence[0].id}`;
    if (excludedSet.has(ek)) return true;
  }
  return false;
}

export function buildServerActiveBrief(
  scenario: ScenarioId,
  demoDate: string,
  excludedIds: string[]
): DailyBrief {
  const shifted = shiftBrief(BUNDLED_BRIEFS[scenario], demoDate);
  const excludedSet = new Set(excludedIds);

  return {
    ...shifted,
    top_work: shifted.top_work.filter((i) => !isExcluded(i.id, i.evidence, excludedSet)),
    needs_attention: shifted.needs_attention.filter(
      (i) => !isExcluded(i.id, i.evidence, excludedSet)
    ),
    blocked: shifted.blocked.filter((b) => !isExcluded(b.id, b.evidence, excludedSet)),
    what_happened: shifted.what_happened.filter((w) => !isExcluded(w.id, w.evidence, excludedSet)),
    priority_feed: shifted.priority_feed.filter((p) => !isExcluded(p.id, p.evidence, excludedSet)),
  };
}

// Note: In-memory rate limits and daily caps reset on serverless cold starts
// and are per-instance; a project quota limit on the API key is also required.
const ipHits = new Map<string, number[]>();
let dailyCounter = { date: '', count: 0 };

export function resetServerLimitsForTests(): void {
  ipHits.clear();
  dailyCounter = { date: '', count: 0 };
}

function checkRateLimit(ip: string, nowMs: number): boolean {
  const windowStart = nowMs - RATE_LIMIT_WINDOW_MS;
  const recent = (ipHits.get(ip) ?? []).filter((ts) => ts > windowStart);
  if (recent.length >= RATE_LIMIT_MAX_PER_IP) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(nowMs);
  ipHits.set(ip, recent);
  return true;
}

function checkAndIncrementDailyCap(nowMs: number, cap: number = DAILY_REQUEST_CAP): boolean {
  const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
  if (dailyCounter.date !== todayUtc) {
    dailyCounter = { date: todayUtc, count: 0 };
  }
  if (dailyCounter.count >= cap) {
    return false;
  }
  dailyCounter.count += 1;
  return true;
}

function buildBriefPrompt(brief: DailyBrief): string {
  const compactBrief = {
    scenario: brief.scenario,
    as_of: brief.as_of,
    top_work: brief.top_work.map((i) => ({
      id: i.id,
      rank: i.rank,
      title: i.title,
      summary: i.summary,
      person: i.person,
      source: i.source_label,
    })),
    needs_attention: brief.needs_attention.map((i) => ({
      id: i.id,
      title: i.title,
      summary: i.summary,
      person: i.person,
      source: i.source_label,
      age: i.age,
    })),
    blocked: brief.blocked.map((b) => ({
      id: b.id,
      person: b.person,
      duration: b.duration,
      blocker: b.blocker,
      sources: b.source_labels,
    })),
    what_happened: brief.what_happened.map((w) => ({
      id: w.id,
      theme: w.theme,
      summary: w.summary,
    })),
  };

  return [
    'You are writing a calm, factual morning engineering brief for an engineering manager.',
    'Write 3 to 4 concise sentences in "sentences", and 3 actionable "Start with" items in "bullets".',
    'STRICT GROUNDING RULES:',
    '1. Every sentence and every bullet MUST include "itemIds" with at least one exact "id" from the JSON below.',
    '2. Only mention people, Jira tickets, PR numbers, and facts that appear in the items cited in that sentence/bullet "itemIds".',
    '3. Do not invent any names, numbers, or urgency.',
    '',
    'COMPUTED_BRIEF_JSON:',
    JSON.stringify(compactBrief),
  ].join('\n');
}

export interface HandleSummaryDeps {
  env?: Record<string, string | undefined>;
  clientIp?: string;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}

export async function handleDailySummaryRequest(
  rawBody: string,
  byteLength: number,
  deps: HandleSummaryDeps = {}
): Promise<{ status: number; body: SummaryApiResponse | { error: string } }> {
  const parsed = parseAndValidateSummaryRequest(rawBody, byteLength);
  if (!parsed.ok) {
    return { status: parsed.status, body: { error: parsed.error } };
  }

  const env = deps.env ?? process.env;
  if (env.AI_SUMMARY_ENABLED !== 'true') {
    return { status: 200, body: { fallback: true, reason: 'disabled' } };
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { status: 200, body: { fallback: true, reason: 'missing_key' } };
  }

  const nowMs = deps.nowMs ?? Date.now();
  const ip = deps.clientIp ?? 'unknown';
  if (!checkRateLimit(ip, nowMs)) {
    return { status: 429, body: { fallback: true, reason: 'rate_limited' } };
  }

  if (!checkAndIncrementDailyCap(nowMs)) {
    return { status: 200, body: { fallback: true, reason: 'daily_cap_reached' } };
  }

  const activeBrief = buildServerActiveBrief(
    parsed.data.scenario,
    parsed.data.demoDate,
    parsed.data.excludedIds
  );

  const hasItems =
    activeBrief.top_work.length > 0 ||
    activeBrief.needs_attention.length > 0 ||
    activeBrief.blocked.length > 0 ||
    activeBrief.what_happened.length > 0;
  if (!hasItems) {
    return { status: 200, body: { fallback: true, reason: 'empty_brief' } };
  }

  const model = env.GEMINI_MODEL?.trim() || GEMINI_FREE_TIER_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const fetchFn = deps.fetchImpl ?? fetch;

  try {
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildBriefPrompt(activeBrief) }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              sentences: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    text: { type: 'STRING' },
                    itemIds: { type: 'ARRAY', items: { type: 'STRING' } },
                  },
                  required: ['text', 'itemIds'],
                },
              },
              bullets: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    text: { type: 'STRING' },
                    itemIds: { type: 'ARRAY', items: { type: 'STRING' } },
                  },
                  required: ['text', 'itemIds'],
                },
              },
            },
            required: ['sentences', 'bullets'],
          },
        },
      }),
    });

    if (!res.ok) {
      return { status: 200, body: { fallback: true, reason: 'upstream_error' } };
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return { status: 200, body: { fallback: true, reason: 'empty_response' } };
    }

    const parsedModelJson = JSON.parse(rawText) as unknown;
    const validated = validateAiSummary(parsedModelJson, activeBrief, KNOWN_PEOPLE);
    if (!validated) {
      return { status: 200, body: { fallback: true, reason: 'validation_failed' } };
    }

    return {
      status: 200,
      body: {
        fallback: false,
        source: 'ai',
        summary: validated,
      },
    };
  } catch {
    return { status: 200, body: { fallback: true, reason: 'request_failed' } };
  } finally {
    clearTimeout(timeout);
  }
}
