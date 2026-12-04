import type {
  DailyBrief,
  EmailMessage,
  GitHubPR,
  JiraTicket,
  SlackMessage,
} from './types';
import type { ScenarioRawData } from './DataSource';

export const ANCHOR_DATE = '2026-12-02';
export const ANCHOR_TIME_UTC = '09:00:00Z';

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addCalendarDays(isoDate: string, days: number): string {
  const d = parseUtcDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const a = parseUtcDate(fromIso).getTime();
  const b = parseUtcDate(toIso).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function addBusinessDays(isoDate: string, businessDays: number): string {
  const d = parseUtcDate(isoDate);
  const step = businessDays >= 0 ? 1 : -1;
  let remaining = Math.abs(businessDays);
  while (remaining > 0) {
    d.setUTCDate(d.getUTCDate() + step);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      remaining--;
    }
  }
  return toIsoDate(d);
}

export function diffBusinessDays(fromIso: string, toIso: string): number {
  if (fromIso === toIso) return 0;
  const step = toIso > fromIso ? 1 : -1;
  let cur = fromIso;
  let count = 0;
  while (cur !== toIso) {
    cur = addCalendarDays(cur, step);
    const dow = parseUtcDate(cur).getUTCDay();
    if (dow !== 0 && dow !== 6) {
      count += step;
    }
  }
  return count;
}

/**
 * Snaps Saturday (-1 day) or Sunday (-2 days) back to the most recent Friday.
 */
export function snapWeekendToFriday(isoDate: string): string {
  const d = parseUtcDate(isoDate);
  const dow = d.getUTCDay();
  if (dow === 6) return addCalendarDays(isoDate, -1);
  if (dow === 0) return addCalendarDays(isoDate, -2);
  return isoDate;
}

/**
 * Resolves the active demo day (YYYY-MM-DD):
 * 1. Browser URL ?date=YYYY-MM-DD
 * 2. Node process.env.DEMO_DATE_OVERRIDE
 * 3. Local computer date, snapped to Friday if Saturday/Sunday.
 */
export function getDemoDay(explicitOverride?: string): string {
  if (explicitOverride && ISO_DATE_RE.test(explicitOverride)) {
    return snapWeekendToFriday(explicitOverride);
  }
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('date');
    if (param && ISO_DATE_RE.test(param)) {
      return snapWeekendToFriday(param);
    }
  }
  const envDate = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env?.DEMO_DATE_OVERRIDE;
  if (envDate && ISO_DATE_RE.test(envDate)) {
    return snapWeekendToFriday(envDate);
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return snapWeekendToFriday(`${y}-${m}-${d}`);
}

export function getDemoNowIso(demoDay: string = getDemoDay()): string {
  return `${demoDay}T${ANCHOR_TIME_UTC}`;
}

export function getDemoNowMs(demoDay: string = getDemoDay()): number {
  return new Date(getDemoNowIso(demoDay)).getTime();
}

/** Formats YYYY-MM-DD as "Wed 2 Dec 2026" (no commas). */
export function formatDemoDate(isoDate: string): string {
  const d = parseUtcDate(isoDate);
  return `${WEEKDAYS_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Formats a local epoch ms timestamp as "Sat 5 Dec 2026 9:00 AM" (no commas). */
export function formatSnoozeReturnTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const dateStr = formatDemoDate(`${y}-${m}-${day}`);
  const rawHours = d.getHours();
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const hours12 = rawHours % 12 || 12;
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${dateStr} ${hours12}:${minutes} ${ampm}`;
}

/** Formats YYYY-MM-DD as short "2 Dec" (used in text placeholders and Today filter). */
export function formatShortDate(isoDate: string): string {
  const d = parseUtcDate(isoDate);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

export function formatWeekdayLong(isoDate: string): string {
  const d = parseUtcDate(isoDate);
  return WEEKDAYS_LONG[d.getUTCDay()];
}

export function resolvePlaceholders(text: string, demoDay: string): string {
  return text
    .replace(/\{\{weekday:([+-]?\d+)bd\}\}/g, (_, offsetStr) => {
      const target = addBusinessDays(demoDay, Number(offsetStr));
      return formatWeekdayLong(target);
    })
    .replace(/\{\{date:([+-]?\d+)bd\}\}/g, (_, offsetStr) => {
      const target = addBusinessDays(demoDay, Number(offsetStr));
      return formatShortDate(target);
    });
}

export function shiftIsoTimestamp(ts: string, calendarShiftDays: number): string {
  if (calendarShiftDays === 0) return ts;
  const tIndex = ts.indexOf('T');
  if (tIndex === -1) {
    return ISO_DATE_RE.test(ts) ? addCalendarDays(ts, calendarShiftDays) : ts;
  }
  const datePart = ts.slice(0, tIndex);
  const timePart = ts.slice(tIndex);
  if (!ISO_DATE_RE.test(datePart)) return ts;
  return `${addCalendarDays(datePart, calendarShiftDays)}${timePart}`;
}

export function shiftDueDate(dueDate: string, demoDay: string): string {
  if (!ISO_DATE_RE.test(dueDate) || demoDay === ANCHOR_DATE) return dueDate;
  if (dueDate > ANCHOR_DATE) {
    const bdOffset = diffBusinessDays(ANCHOR_DATE, dueDate);
    return addBusinessDays(demoDay, bdOffset);
  }
  const calOffset = diffCalendarDays(ANCHOR_DATE, dueDate);
  return addCalendarDays(demoDay, calOffset);
}

export function shiftScenarioData(raw: ScenarioRawData, demoDay: string = getDemoDay()): ScenarioRawData {
  const calShift = diffCalendarDays(ANCHOR_DATE, demoDay);

  const slack: SlackMessage[] = raw.slack.map((m) => ({
    ...m,
    timestamp: shiftIsoTimestamp(m.timestamp, calShift),
    thread_ts: m.thread_ts ? shiftIsoTimestamp(m.thread_ts, calShift) : m.thread_ts,
    text: resolvePlaceholders(m.text, demoDay),
  }));

  const jira: JiraTicket[] = raw.jira.map((t) => ({
    ...t,
    title: resolvePlaceholders(t.title, demoDay),
    summary: resolvePlaceholders(t.summary, demoDay),
    created_at: shiftIsoTimestamp(t.created_at, calShift),
    updated_at: shiftIsoTimestamp(t.updated_at, calShift),
    due_date: shiftDueDate(t.due_date, demoDay),
    changelog: t.changelog.map((c) => ({
      ...c,
      timestamp: shiftIsoTimestamp(c.timestamp, calShift),
    })),
  }));

  const github: GitHubPR[] = raw.github.map((p) => ({
    ...p,
    title: resolvePlaceholders(p.title, demoDay),
    summary: resolvePlaceholders(p.summary, demoDay),
    created_at: shiftIsoTimestamp(p.created_at, calShift),
  }));

  const emails: EmailMessage[] = raw.emails.map((e) => ({
    ...e,
    subject: resolvePlaceholders(e.subject, demoDay),
    body: resolvePlaceholders(e.body, demoDay),
    timestamp: shiftIsoTimestamp(e.timestamp, calShift),
  }));

  return {
    team: raw.team,
    slack,
    jira,
    github,
    emails,
  };
}

export function shiftBrief(brief: DailyBrief, demoDay: string = getDemoDay()): DailyBrief {
  const calShift = diffCalendarDays(ANCHOR_DATE, demoDay);
  return {
    ...brief,
    as_of: shiftIsoTimestamp(brief.as_of, calShift),
    top_work: brief.top_work.map((i) => ({
      ...i,
      title: resolvePlaceholders(i.title, demoDay),
      summary: resolvePlaceholders(i.summary, demoDay),
    })),
    needs_attention: brief.needs_attention.map((i) => ({
      ...i,
      title: resolvePlaceholders(i.title, demoDay),
      summary: resolvePlaceholders(i.summary, demoDay),
    })),
    blocked: brief.blocked.map((b) => ({
      ...b,
      blocker: resolvePlaceholders(b.blocker, demoDay),
    })),
    what_happened: brief.what_happened.map((w) => ({
      ...w,
      theme: resolvePlaceholders(w.theme, demoDay),
      summary: resolvePlaceholders(w.summary, demoDay),
    })),
    priority_feed: brief.priority_feed.map((p) => ({
      ...p,
      title: resolvePlaceholders(p.title, demoDay),
      reason: resolvePlaceholders(p.reason, demoDay),
    })),
  };
}
