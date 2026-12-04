import type { DailyBrief, EvidenceRef, ScenarioId } from './types';

export interface SummarySegment {
  text: string;
  itemIds: string[];
}

export interface ValidatedDailySummary {
  sentences: SummarySegment[];
  bullets: SummarySegment[];
}

export interface DailySummaryCacheEntry {
  cacheKey: string;
  source: 'ai' | 'fallback';
  summary: ValidatedDailySummary;
  generatedAt: number;
}

export interface SummaryApiResponse {
  fallback: boolean;
  reason?: string;
  source?: 'ai' | 'fallback';
  summary?: ValidatedDailySummary;
}

export const DAILY_SUMMARY_STORAGE_KEY = 'workradar:daily-summary:v1';

export interface BriefItemIndexEntry {
  id: string;
  title: string;
  sourceLabel: string;
  corpus: string;
}

function addEvidenceTokens(ev: EvidenceRef[], parts: string[]) {
  for (const ref of ev) {
    parts.push(ref.id);
    if (ref.type === 'github') {
      parts.push(`PR #${ref.id}`, `#${ref.id}`);
    }
  }
}

export function buildBriefItemIndex(brief: DailyBrief): Map<string, BriefItemIndexEntry> {
  const map = new Map<string, BriefItemIndexEntry>();

  for (const item of brief.top_work) {
    const parts = [item.title, item.summary, item.person, item.source_label];
    addEvidenceTokens(item.evidence, parts);
    map.set(item.id, {
      id: item.id,
      title: item.title,
      sourceLabel: item.source_label,
      corpus: parts.join(' ').toLowerCase(),
    });
  }

  for (const item of brief.needs_attention) {
    const parts = [item.title, item.summary, item.person, item.source_label];
    addEvidenceTokens(item.evidence, parts);
    map.set(item.id, {
      id: item.id,
      title: item.title,
      sourceLabel: item.source_label,
      corpus: parts.join(' ').toLowerCase(),
    });
  }

  for (const item of brief.blocked) {
    const parts = [item.person, item.role, item.blocker, ...item.source_labels];
    addEvidenceTokens(item.evidence, parts);
    map.set(item.id, {
      id: item.id,
      title: `${item.person} — Blocked`,
      sourceLabel: item.source_labels[0] ?? 'Blocked',
      corpus: parts.join(' ').toLowerCase(),
    });
  }

  for (const item of brief.what_happened) {
    const parts = [item.theme, item.summary];
    addEvidenceTokens(item.evidence, parts);
    map.set(item.id, {
      id: item.id,
      title: item.theme,
      sourceLabel: item.theme,
      corpus: parts.join(' ').toLowerCase(),
    });
  }

  for (const item of brief.priority_feed) {
    const parts = [item.title, item.reason, item.person, item.source];
    addEvidenceTokens(item.evidence, parts);
    map.set(item.id, {
      id: item.id,
      title: item.title,
      sourceLabel: item.source,
      corpus: parts.join(' ').toLowerCase(),
    });
  }

  return map;
}

const TICKET_RE = /\b([A-Z]{2,6}-\d+)\b/g;
const PR_OR_HASH_RE = /(?:PR\s*#?|#)(\d{2,5})\b/gi;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isSegmentGrounded(
  text: string,
  validIds: string[],
  itemIndex: Map<string, BriefItemIndexEntry>,
  knownPeople: string[]
): boolean {
  if (!text.trim() || validIds.length === 0) return false;

  const combinedCorpus = validIds
    .map((id) => itemIndex.get(id)?.corpus ?? '')
    .join(' ');

  // 1. Check any known person named in the text
  for (const person of knownPeople) {
    const clean = person.trim();
    if (!clean) continue;
    const personRe = new RegExp(`\\b${escapeRegex(clean)}\\b`, 'i');
    if (personRe.test(text) && !combinedCorpus.includes(clean.toLowerCase())) {
      return false;
    }
  }

  // 2. Check any Jira/ticket key (e.g. PLAT-814, SEC-209)
  const tickets = text.match(TICKET_RE) ?? [];
  for (const ticket of tickets) {
    if (!combinedCorpus.includes(ticket.toLowerCase())) {
      return false;
    }
  }

  // 3. Check any PR / issue number (e.g. PR #482, #495)
  let match: RegExpExecArray | null;
  PR_OR_HASH_RE.lastIndex = 0;
  while ((match = PR_OR_HASH_RE.exec(text)) !== null) {
    const num = match[1];
    const numRe = new RegExp(`\\b${escapeRegex(num)}\\b`);
    if (!numRe.test(combinedCorpus)) {
      return false;
    }
  }

  return true;
}

function validateSegments(
  rawList: unknown,
  itemIndex: Map<string, BriefItemIndexEntry>,
  knownPeople: string[],
  maxCount: number
): SummarySegment[] {
  if (!Array.isArray(rawList)) return [];
  const valid: SummarySegment[] = [];

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as { text?: unknown; itemIds?: unknown };
    if (typeof obj.text !== 'string' || !Array.isArray(obj.itemIds)) continue;

    const text = obj.text.trim();
    const validIds = Array.from(
      new Set(
        obj.itemIds.filter(
          (id): id is string => typeof id === 'string' && itemIndex.has(id)
        )
      )
    );

    if (!isSegmentGrounded(text, validIds, itemIndex, knownPeople)) {
      continue;
    }

    valid.push({ text, itemIds: validIds });
    if (valid.length >= maxCount) break;
  }

  return valid;
}

/**
 * Validates model output against the active brief.
 * Removes any sentence or bullet that lacks a valid item ID or names a person,
 * ticket, or PR number not present in its cited items.
 */
export function validateAiSummary(
  raw: unknown,
  activeBrief: DailyBrief,
  knownPeople: string[] = []
): ValidatedDailySummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { sentences?: unknown; bullets?: unknown };
  const itemIndex = buildBriefItemIndex(activeBrief);

  const allPeople = Array.from(
    new Set([
      ...knownPeople,
      ...activeBrief.top_work.map((i) => i.person),
      ...activeBrief.needs_attention.map((i) => i.person),
      ...activeBrief.blocked.map((b) => b.person),
      ...activeBrief.priority_feed.map((i) => i.person),
    ])
  );

  const sentences = validateSegments(obj.sentences, itemIndex, allPeople, 4);
  const bullets = validateSegments(obj.bullets, itemIndex, allPeople, 3);

  if (sentences.length === 0) return null;
  return { sentences, bullets };
}

/**
 * Deterministic template-based fallback summary built strictly from active brief items.
 */
export function buildFallbackSummary(activeBrief: DailyBrief): ValidatedDailySummary {
  const sentences: SummarySegment[] = [];
  const bullets: SummarySegment[] = [];

  const top = activeBrief.top_work[0];
  if (top) {
    sentences.push({
      text: `Top priority today is ${top.title} (${top.person}): ${top.summary}`,
      itemIds: [top.id],
    });
  }

  if (activeBrief.needs_attention.length > 0) {
    const firstAtt = activeBrief.needs_attention[0];
    sentences.push({
      text: `${activeBrief.needs_attention.length} ${
        activeBrief.needs_attention.length === 1 ? 'item needs' : 'items need'
      } immediate attention, led by ${firstAtt.title}.`,
      itemIds: [firstAtt.id],
    });
  }

  if (activeBrief.blocked.length > 0) {
    const firstBlk = activeBrief.blocked[0];
    sentences.push({
      text: `${activeBrief.blocked.length} ${
        activeBrief.blocked.length === 1 ? 'engineer is' : 'engineers are'
      } currently blocked, including ${firstBlk.person} (${firstBlk.duration}): ${firstBlk.blocker}`,
      itemIds: [firstBlk.id],
    });
  }

  if (sentences.length < 3 && activeBrief.what_happened.length > 0) {
    const firstTheme = activeBrief.what_happened[0];
    sentences.push({
      text: `Key activity today includes ${firstTheme.theme}: ${firstTheme.summary}`,
      itemIds: [firstTheme.id],
    });
  }

  if (sentences.length === 0 && activeBrief.priority_feed.length > 0) {
    const firstPf = activeBrief.priority_feed[0];
    sentences.push({
      text: `Active focus is ${firstPf.title} (${firstPf.person}).`,
      itemIds: [firstPf.id],
    });
  }

  const bulletCandidates: SummarySegment[] = [];
  for (const att of activeBrief.needs_attention.slice(0, 2)) {
    bulletCandidates.push({
      text: `Review ${att.title} (${att.source_label})`,
      itemIds: [att.id],
    });
  }
  for (const blk of activeBrief.blocked.slice(0, 2)) {
    bulletCandidates.push({
      text: `Unblock ${blk.person}: ${blk.blocker}`,
      itemIds: [blk.id],
    });
  }
  for (const tw of activeBrief.top_work) {
    if (bulletCandidates.length >= 3) break;
    if (!bulletCandidates.some((b) => b.itemIds.includes(tw.id))) {
      bulletCandidates.push({
        text: `Check progress on ${tw.title} (${tw.person})`,
        itemIds: [tw.id],
      });
    }
  }

  bullets.push(...bulletCandidates.slice(0, 3));

  return { sentences: sentences.slice(0, 4), bullets };
}

export function computeActiveItemsHash(activeIds: string[]): string {
  const sorted = [...activeIds].sort().join('|');
  let hash = 2166136261;
  for (let i = 0; i < sorted.length; i++) {
    hash ^= sorted.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function buildSummaryCacheKey(
  scenario: ScenarioId,
  demoDate: string,
  activeIds: string[]
): string {
  return `${scenario}:${demoDate}:${computeActiveItemsHash(activeIds)}`;
}

export function getSummarySlotKey(scenario: ScenarioId, demoDate: string): string {
  return `${scenario}:${demoDate}`;
}

export function loadSummaryCache(
  storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): Record<string, DailySummaryCacheEntry> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(DAILY_SUMMARY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, DailySummaryCacheEntry>) : {};
  } catch {
    return {};
  }
}

export function saveSummaryCacheEntry(
  slotKey: string,
  entry: DailySummaryCacheEntry,
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): void {
  if (!storage) return;
  const current = loadSummaryCache(storage);
  current[slotKey] = entry;
  storage.setItem(DAILY_SUMMARY_STORAGE_KEY, JSON.stringify(current));
}

export function clearSummaryCache(
  storage: Pick<Storage, 'removeItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): void {
  if (!storage) return;
  storage.removeItem(DAILY_SUMMARY_STORAGE_KEY);
}
