export type ScenarioId = 'release-week' | 'incident-day' | 'quiet-day';

export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  'release-week': 'Release week',
  'incident-day': 'Incident day',
  'quiet-day': 'Quiet day',
};

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  email: string;
  slack_handle: string;
  github_handle: string;
  jira_account: string;
  tools: string[];
}

export interface Stakeholder {
  id: string;
  name: string;
  role: string;
  email: string;
  type: string;
}

export interface TeamData {
  team_name: string;
  organization: string;
  manager: TeamMember;
  engineers: TeamMember[];
  non_team_stakeholders: Stakeholder[];
}

export interface SlackMessage {
  id: string;
  channel: string;
  user_id: string;
  user_name: string;
  timestamp: string;
  text: string;
  thread_ts?: string | null;
  is_bot: boolean;
  is_dm: boolean;
  tags: string[];
}

export interface JiraTicket {
  key: string;
  title: string;
  status: string;
  priority: string;
  assignee: string;
  assignee_id: string;
  sprint: string;
  created_at: string;
  updated_at: string;
  due_date: string;
  summary: string;
  changelog: Array<{ timestamp: string; from: string | null; to: string }>;
}

export interface GitHubPR {
  pr_number: number;
  title: string;
  author: string;
  author_id: string;
  status: string;
  review_state: string;
  approvals: number;
  ci_status: string;
  created_at: string;
  age_hours: number;
  age_label: string;
  summary: string;
  files_changed: string[];
}

export interface EmailMessage {
  id: string;
  from_name: string;
  from_email: string;
  to: string;
  subject: string;
  timestamp: string;
  category: string;
  body: string;
  thread_id?: string;
  replied?: boolean;
}

export interface EvidenceRef {
  type: 'slack' | 'jira' | 'github' | 'email';
  id: string;
}

export interface TopWorkItem {
  id: string;
  rank: number;
  title: string;
  summary: string;
  source_label: string;
  person: string;
  evidence: EvidenceRef[];
}

export interface AttentionItem {
  id: string;
  title: string;
  summary: string;
  source_label: string;
  person: string;
  age: string;
  evidence: EvidenceRef[];
}

export interface BlockedPerson {
  id: string;
  person: string;
  role: string;
  duration: string;
  blocker: string;
  source_labels: string[];
  evidence: EvidenceRef[];
}

export interface WhatHappenedTheme {
  id: string;
  theme: string;
  summary: string;
  evidence: EvidenceRef[];
}

export interface PriorityFeedItem {
  id: string;
  rank: number;
  title: string;
  status: 'Needs attention' | 'Blocked' | 'On track';
  reason: string;
  person: string;
  source: string;
  age: string;
  evidence: EvidenceRef[];
}

export interface DailyBrief {
  scenario: ScenarioId;
  as_of: string;
  top_work: TopWorkItem[];
  needs_attention: AttentionItem[];
  blocked: BlockedPerson[];
  what_happened: WhatHappenedTheme[];
  priority_feed: PriorityFeedItem[];
}
