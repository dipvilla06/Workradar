import type { ScenarioRawData } from '../data/DataSource';
import type { DailyBrief, EvidenceRef, ScenarioId } from '../data/types';

export const TRIAGE_STORAGE_KEY = 'workradar:triage:v1';

export type FeedbackVote = 'up' | 'down';
export type SnoozePreset = '1h' | 'tomorrow' | 'monday';

export interface ScenarioTriageState {
  dismissed: string[];
  notBlocked: string[];
  feedback: Record<string, FeedbackVote>;
  assigned: Record<string, string>;
  done: string[];
  snoozed: Record<string, number>;
}

export type AllTriageState = Partial<Record<ScenarioId, ScenarioTriageState>>;

export const EMPTY_TRIAGE: ScenarioTriageState = {
  dismissed: [],
  notBlocked: [],
  feedback: {},
  assigned: {},
  done: [],
  snoozed: {},
};

export interface ComputedCounts {
  topWork: number;
  needsAttention: number;
  blocked: number;
  whatHappened: number;
  priorityFeed: number;
  slack: number;
  jira: number;
  github: number;
  emails: number;
  engineers: number;
}

export function normalizeScenarioTriage(
  raw?: Partial<ScenarioTriageState> | null
): ScenarioTriageState {
  return {
    dismissed: Array.isArray(raw?.dismissed) ? raw.dismissed : [],
    notBlocked: Array.isArray(raw?.notBlocked) ? raw.notBlocked : [],
    feedback: raw?.feedback && typeof raw.feedback === 'object' ? raw.feedback : {},
    assigned: raw?.assigned && typeof raw.assigned === 'object' ? raw.assigned : {},
    done: Array.isArray(raw?.done) ? raw.done : [],
    snoozed: raw?.snoozed && typeof raw.snoozed === 'object' ? raw.snoozed : {},
  };
}

export function loadTriageState(
  storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): AllTriageState {
  if (!storage) return {};
  try {
    const raw = storage.getItem(TRIAGE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<ScenarioId, Partial<ScenarioTriageState>>>;
    const out: AllTriageState = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v) out[k as ScenarioId] = normalizeScenarioTriage(v);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveTriageState(
  state: AllTriageState,
  storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): void {
  if (!storage) return;
  storage.setItem(TRIAGE_STORAGE_KEY, JSON.stringify(state));
}

export function clearTriageStorage(
  storage: Pick<Storage, 'removeItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): void {
  if (!storage) return;
  storage.removeItem(TRIAGE_STORAGE_KEY);
}

export function evidenceKey(ev?: EvidenceRef[]): string | null {
  if (!ev || ev.length === 0) return null;
  return `${ev[0].type}:${ev[0].id}`;
}

export function canonicalKey(id: string, ev?: EvidenceRef[]): string {
  return evidenceKey(ev) ?? id;
}

export function isDismissedInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): boolean {
  if (triage.dismissed.includes(id)) return true;
  const ek = evidenceKey(evidence);
  return ek ? triage.dismissed.includes(ek) : false;
}

export function dismissInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const ek = evidenceKey(evidence);
  const keysToAdd = ek ? [id, ek] : [id];
  return {
    ...triage,
    dismissed: Array.from(new Set([...triage.dismissed, ...keysToAdd])),
  };
}

export function undismissInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const ek = evidenceKey(evidence);
  const keysToRemove = new Set(ek ? [id, ek] : [id]);
  return {
    ...triage,
    dismissed: triage.dismissed.filter((k) => !keysToRemove.has(k)),
  };
}

export function getAssigneeFromTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): string | undefined {
  const key = canonicalKey(id, evidence);
  return triage.assigned[key] ?? triage.assigned[id];
}

export function assignInTriage(
  triage: ScenarioTriageState,
  id: string,
  assigneeName: string,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const key = canonicalKey(id, evidence);
  return {
    ...triage,
    assigned: {
      ...triage.assigned,
      [key]: assigneeName,
    },
  };
}

export function unassignInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const key = canonicalKey(id, evidence);
  const nextAssigned = { ...triage.assigned };
  delete nextAssigned[key];
  delete nextAssigned[id];
  return {
    ...triage,
    assigned: nextAssigned,
  };
}

export function isDoneInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): boolean {
  const key = canonicalKey(id, evidence);
  return triage.done.includes(key) || triage.done.includes(id);
}

export function markDoneInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const key = canonicalKey(id, evidence);
  const nextSnoozed = { ...triage.snoozed };
  delete nextSnoozed[key];
  delete nextSnoozed[id];
  return {
    ...triage,
    done: Array.from(new Set([...triage.done, key])),
    snoozed: nextSnoozed,
  };
}

export function reopenInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const key = canonicalKey(id, evidence);
  return {
    ...triage,
    done: triage.done.filter((k) => k !== key && k !== id),
  };
}

export function computeSnoozeUntil(preset: SnoozePreset, nowMs: number = Date.now()): number {
  if (preset === '1h') {
    return nowMs + 60 * 60 * 1000;
  }
  const d = new Date(nowMs);
  if (preset === 'tomorrow') {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return d.getTime();
  }
  // 'monday': next Monday 9:00 AM local time (if today is Monday, +7 days)
  const dow = d.getDay();
  const daysUntilMonday = ((1 - dow + 7) % 7) || 7;
  d.setDate(d.getDate() + daysUntilMonday);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

export function getSnoozedUntilFromTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[],
  nowMs: number = Date.now()
): number | undefined {
  const key = canonicalKey(id, evidence);
  const until = triage.snoozed[key] ?? triage.snoozed[id];
  if (until === undefined || until <= nowMs) return undefined;
  return until;
}

export function isSnoozedInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[],
  nowMs: number = Date.now()
): boolean {
  return getSnoozedUntilFromTriage(triage, id, evidence, nowMs) !== undefined;
}

export function snoozeInTriage(
  triage: ScenarioTriageState,
  id: string,
  untilMs: number,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const key = canonicalKey(id, evidence);
  return {
    ...triage,
    done: triage.done.filter((k) => k !== key && k !== id),
    snoozed: {
      ...triage.snoozed,
      [key]: untilMs,
    },
  };
}

export function unsnoozeInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[]
): ScenarioTriageState {
  const key = canonicalKey(id, evidence);
  const nextSnoozed = { ...triage.snoozed };
  delete nextSnoozed[key];
  delete nextSnoozed[id];
  return {
    ...triage,
    snoozed: nextSnoozed,
  };
}

export function pruneExpiredSnoozes(
  triage: ScenarioTriageState,
  nowMs: number = Date.now()
): ScenarioTriageState {
  const entries = Object.entries(triage.snoozed);
  const active = entries.filter(([, until]) => until > nowMs);
  if (active.length === entries.length) return triage;
  return {
    ...triage,
    snoozed: Object.fromEntries(active),
  };
}

export function isItemActiveInTriage(
  triage: ScenarioTriageState,
  id: string,
  evidence?: EvidenceRef[],
  nowMs: number = Date.now()
): boolean {
  return (
    !isDismissedInTriage(triage, id, evidence) &&
    !isDoneInTriage(triage, id, evidence) &&
    !isSnoozedInTriage(triage, id, evidence, nowMs)
  );
}

export function computeScenarioCounts(
  rawData: ScenarioRawData,
  brief: DailyBrief,
  triage: ScenarioTriageState,
  nowMs: number = Date.now()
): ComputedCounts {
  const activeTopWork = brief.top_work.filter((i) =>
    isItemActiveInTriage(triage, i.id, i.evidence, nowMs)
  );
  const activeAttention = brief.needs_attention.filter((i) =>
    isItemActiveInTriage(triage, i.id, i.evidence, nowMs)
  );
  const activeBlocked = brief.blocked.filter(
    (b) =>
      !triage.notBlocked.includes(b.id) &&
      isItemActiveInTriage(triage, b.id, b.evidence, nowMs)
  );
  const activeWhatHappened = brief.what_happened.filter((w) =>
    isItemActiveInTriage(triage, w.id, w.evidence, nowMs)
  );
  const activeFeed = brief.priority_feed.filter((i) =>
    isItemActiveInTriage(triage, i.id, i.evidence, nowMs)
  );

  return {
    topWork: activeTopWork.length,
    needsAttention: activeAttention.length,
    blocked: activeBlocked.length,
    whatHappened: activeWhatHappened.length,
    priorityFeed: activeFeed.length,
    slack: rawData.slack.length,
    jira: rawData.jira.length,
    github: rawData.github.length,
    emails: rawData.emails.length,
    engineers: rawData.team.engineers.length,
  };
}
