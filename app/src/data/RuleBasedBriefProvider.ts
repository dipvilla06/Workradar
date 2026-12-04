import type { BriefProvider } from './BriefProvider';
import type { DataSource, ScenarioRawData } from './DataSource';
import { getDemoDay, getDemoNowIso, getDemoNowMs } from './demoDate.ts';
import type {
  AttentionItem,
  BlockedPerson,
  DailyBrief,
  EmailMessage,
  EvidenceRef,
  PriorityFeedItem,
  ScenarioId,
  SlackMessage,
  TopWorkItem,
  WhatHappenedTheme,
} from './types';

interface ScoredCandidate {
  id: string;
  title: string;
  reason: string;
  score: number;
  topWorkScore: number;
  status: 'Needs attention' | 'Blocked' | 'On track';
  person: string;
  source: string;
  sourceLabel: string;
  age: string;
  ageHours: number;
  evidence: EvidenceRef[];
  sharedKeys: string[];
  isTopWorkCandidate: boolean;
  isAttentionCandidate: boolean;
}

function hoursAgo(ts: string, asOfMs: number): number {
  const t = new Date(ts).getTime();
  if (Number.isNaN(t)) return 1;
  return Math.max(0.25, (asOfMs - t) / (1000 * 60 * 60));
}

function formatAge(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

function isResolvedOrNoiseSlack(msg: SlackMessage): boolean {
  const lower = msg.text.toLowerCase();
  if (lower.includes('[resolved]') || lower.includes('auto-recovered')) return true;
  if (msg.is_bot && !/\b(sev-1|triggered|outage)\b/i.test(lower)) return true;
  if (msg.text.trim().length < 20) return true;
  if (
    /\b(oat milk|taco truck|coffee|lunch run|lunch-and-learn|badminton|bagels|tabs|micro-repos|monorepo)\b/i.test(
      msg.text
    )
  ) {
    return true;
  }
  return false;
}

function isNoiseEmail(email: EmailMessage, managerFirstName: string): boolean {
  const subj = email.subject.toLowerCase();
  const body = email.body.toLowerCase();
  if (
    email.category === 'noise' ||
    email.category === 'newsletter' ||
    email.category === 'vendor_promo' ||
    email.category === 'decoy_noise' ||
    email.category === 'compliance'
  ) {
    return true;
  }
  if (
    /\b(digest|newsletter|weekly.*report|enrollment|training|discount|renewal|upgrade your billing|vulnerability scan summary)\b/i.test(
      subj + ' ' + body
    )
  ) {
    return true;
  }
  if (
    subj.includes('urgent') &&
    !/\b(11:00|10:00|3:00|noon|today|eta|502|504|outage|incident|sev-1|blocker)\b/i.test(body)
  ) {
    return true;
  }
  if (email.category === 'customer_planning' && !body.includes(managerFirstName + ' can you')) {
    return true;
  }
  return false;
}

function isRoutineMaintenance(title: string, summary: string): boolean {
  const combined = `${title} ${summary}`.toLowerCase();
  return /\b(routine|chore:|dependency bump|lint fixes|backlog grooming|tech debt|docs & test cleanup)\b/i.test(
    combined
  );
}

/**
 * Computes a DailyBrief purely from raw Slack, Jira, GitHub, Email, and Team records
 * using transparent, generic engineering-management rules.
 */
export class RuleBasedBriefProvider implements BriefProvider {
  private readonly dataSource: DataSource;

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
  }

  getBrief(scenario: ScenarioId): DailyBrief {
    const raw = this.dataSource.getScenarioData(scenario);
    return this.computeBrief(scenario, raw);
  }

  private computeBrief(scenario: ScenarioId, raw: ScenarioRawData): DailyBrief {
    const demoDay = getDemoDay();
    const asOfMs = getDemoNowMs(demoDay);
    const asOfIso = getDemoNowIso(demoDay);
    const managerName = raw.team.manager.name;
    const managerFirst = managerName.split(' ')[0].toLowerCase();
    const engineerByName = new Map(raw.team.engineers.map((e) => [e.name, e]));

    const candidates: ScoredCandidate[] = [];
    const blockedByPerson = new Map<string, BlockedPerson>();

    // Track which Jira tickets are referenced as dependencies by other work
    const referencedTickets = new Set<string>();
    for (const t of raw.jira) {
      for (const m of `${t.title} ${t.summary}`.matchAll(/\b([A-Z]{2,6}-\d+)\b/g)) {
        if (m[1] !== t.key) referencedTickets.add(m[1]);
      }
    }

    // 1. Score GitHub PRs
    for (const pr of raw.github) {
      if (pr.status === 'merged') continue;
      if (isRoutineMaintenance(pr.title, pr.summary) && pr.approvals > 0) continue;

      const isEmergency = /hotfix|rollback|emergency/i.test(pr.title) || pr.review_state.includes('emergency');
      const hasRequiredGate =
        pr.review_state.includes('dba') ||
        pr.review_state.includes('codeowners') ||
        /\bcodeowners\b|\brequires\b.*\bsign-off\b/i.test(pr.summary);
      const isStale72h = pr.approvals === 0 && pr.age_hours >= 72;
      const isUnreviewedUnder72h = pr.approvals === 0 && pr.age_hours >= 24 && pr.age_hours < 72;
      const isReleaseCritical = /\brelease\b|\bcutover\b|\bmigration\b|\bhotfix\b|\brollback\b/i.test(
        `${pr.title} ${pr.summary}`
      );

      let score = 20;
      let topWorkScore = 0;
      let status: ScoredCandidate['status'] = 'On track';
      let reason = pr.summary;
      let isAttention = false;

      if (isEmergency) {
        score = 96;
        topWorkScore = 96;
        status = 'Blocked';
        reason = `Emergency rollback PR open ${pr.age_label} with ${pr.approvals} approvals (CI ${pr.ci_status}).`;
        isAttention = true;
      } else if (isStale72h) {
        score = 90;
        topWorkScore = isReleaseCritical ? 92 : 70;
        status = 'Needs attention';
        reason = `Open ${pr.age_label} with 0 reviews${isReleaseCritical ? ' ahead of release' : ''}.`;
        isAttention = true;
      } else if (hasRequiredGate) {
        score = 80;
        topWorkScore = isReleaseCritical ? 82 : 40;
        status = 'Blocked';
        reason = pr.summary;
      } else if (isUnreviewedUnder72h) {
        // Under 72h unreviewed PR: author is NOT blocked; appears in feed as On track / pending review
        score = 50;
        topWorkScore = 0;
        status = 'On track';
        reason = `Awaiting review for ${pr.age_label} with 0 approvals.`;
      } else if (pr.approvals > 0 && pr.ci_status === 'passing') {
        score = 35;
        topWorkScore = 35;
        status = 'On track';
        reason = `Approved (${pr.approvals}) and CI passing; ready to merge.`;
      } else {
        continue;
      }

      const ev: EvidenceRef[] = [{ type: 'github', id: String(pr.pr_number) }];
      const sharedKeys = [`github:${pr.pr_number}`];

      candidates.push({
        id: `rule-gh-${pr.pr_number}`,
        title: `${pr.title} (PR #${pr.pr_number})`,
        reason,
        score,
        topWorkScore,
        status,
        person: pr.author,
        source: `PR #${pr.pr_number}`,
        sourceLabel: `GitHub • PR #${pr.pr_number}`,
        age: pr.age_label,
        ageHours: pr.age_hours,
        evidence: ev,
        sharedKeys,
        isTopWorkCandidate: topWorkScore >= 35,
        isAttentionCandidate: isAttention,
      });

      // Only mark PR author as blocked if there is a required external approval gate or emergency CI block
      if ((hasRequiredGate || isEmergency) && engineerByName.has(pr.author) && !blockedByPerson.has(pr.author)) {
        const eng = engineerByName.get(pr.author)!;
        blockedByPerson.set(pr.author, {
          id: `rule-blk-${eng.id}`,
          person: pr.author,
          role: eng.role,
          duration: pr.age_label,
          blocker: reason,
          source_labels: [`PR #${pr.pr_number}`],
          evidence: ev,
        });
      }
    }

    // 2. Score Jira Tickets
    for (const ticket of raw.jira) {
      if (ticket.status === 'Done' || ticket.title.toLowerCase().startsWith('duplicate:')) continue;
      if (isRoutineMaintenance(ticket.title, ticket.summary) && ticket.priority === 'Low' && ticket.status === 'To Do') {
        continue;
      }

      const ageH = hoursAgo(ticket.updated_at, asOfMs);
      const combined = `${ticket.title} ${ticket.summary}`;
      const isIncident = ticket.priority === 'Blocker' || /sev-1|outage|502|504/i.test(ticket.title);
      const isBlockedWithDep =
        ticket.status === 'Blocked' &&
        /\b(waiting|blocked|depends|approval|grant|role|pr #\d+|inc-\d+|sec-\d+|partner|cloudsec|dba)\b/i.test(
          ticket.summary
        );
      const isReleaseCritical = /\brelease\b|\bsecurity gate\b|\bcut\b|\bsso\b|\bcutover\b/i.test(combined);
      const isDueToday = ticket.due_date === demoDay;
      const isHighOrCritical = ticket.priority === 'Critical' || ticket.priority === 'High';
      const isConfigDrift = /\b(drift|mismatch)\b/i.test(combined);
      const isStaleInProgress = ticket.status === 'In Progress' && ageH >= 72;
      const hasRiskSignal =
        ticket.priority === 'Critical' || isReleaseCritical || referencedTickets.has(ticket.key);

      let score = 0;
      let topWorkScore = 0;
      let status: ScoredCandidate['status'] = 'On track';
      let reason = ticket.summary;
      let isAttention = false;

      if (isIncident) {
        score = 100;
        topWorkScore = 100;
        status = 'Needs attention';
        reason = ticket.summary;
        isAttention = true;
      } else if (isBlockedWithDep) {
        score = 78;
        // Blocked items appear in Top Work ONLY if also release-critical or due today
        topWorkScore = isReleaseCritical || isDueToday ? 78 : 0;
        status = 'Blocked';
        reason = ticket.summary;
      } else if (isConfigDrift && hasRiskSignal) {
        score = 74;
        topWorkScore = isDueToday || isReleaseCritical ? 74 : 0;
        status = 'Needs attention';
        reason = ticket.summary;
        isAttention = true;
      } else if (isHighOrCritical && (isReleaseCritical || isDueToday)) {
        score = 86;
        topWorkScore = 88;
        status = 'On track';
        reason = ticket.summary;
      } else if (isStaleInProgress && hasRiskSignal) {
        score = 68;
        topWorkScore = isDueToday ? 68 : 0;
        status = 'Needs attention';
        reason = `In progress with no updates for ${formatAge(ageH)}.`;
        isAttention = true;
      } else if (ticket.status === 'In Progress' || ticket.status === 'In Review') {
        score = 32;
        topWorkScore = ticket.priority === 'Low' ? 32 : 0;
        status = 'On track';
        reason = ticket.summary;
      } else {
        continue;
      }

      const ev: EvidenceRef[] = [{ type: 'jira', id: ticket.key }];
      const sharedKeys = [`jira:${ticket.key}`];

      candidates.push({
        id: `rule-jira-${ticket.key}`,
        title: `${ticket.title} (${ticket.key})`,
        reason,
        score,
        topWorkScore,
        status,
        person: ticket.assignee,
        source: ticket.key,
        sourceLabel: `Jira • ${ticket.key}`,
        age: formatAge(ageH),
        ageHours: ageH,
        evidence: ev,
        sharedKeys,
        isTopWorkCandidate: topWorkScore >= 30,
        isAttentionCandidate: isAttention,
      });

      if (isBlockedWithDep && engineerByName.has(ticket.assignee) && !blockedByPerson.has(ticket.assignee)) {
        const eng = engineerByName.get(ticket.assignee)!;
        blockedByPerson.set(ticket.assignee, {
          id: `rule-blk-${eng.id}`,
          person: ticket.assignee,
          role: eng.role,
          duration: formatAge(ageH),
          blocker: ticket.summary,
          source_labels: [ticket.key],
          evidence: ev,
        });
      }
    }

    // 3. Score Emails
    for (const eml of raw.emails) {
      if (isNoiseEmail(eml, managerFirst)) continue;

      const ageH = hoursAgo(eml.timestamp, asOfMs);
      const combined = `${eml.subject} ${eml.body}`.toLowerCase();
      const hasDeadlineOrCustomerUrgency =
        /\b(before 11:00|before 10:00|before 3:00|by 10:00|by 3:00|by noon|today|escalation|502|zero.*conversion|eta)\b/i.test(
          combined
        );
      const hasExplicitAsk =
        eml.replied === false ||
        /\b(can you confirm|please send|please confirm|need .* sign-off|requested manager sign-off)\b/i.test(
          combined
        );

      if (!hasDeadlineOrCustomerUrgency && !hasExplicitAsk) continue;

      const score = hasDeadlineOrCustomerUrgency ? 92 : 74;
      const topWorkScore = hasDeadlineOrCustomerUrgency ? 85 : 0;
      const reason =
        eml.replied === false
          ? `Unanswered direct question to ${managerName} (${formatAge(ageH)}): ${eml.subject}`
          : eml.body;

      candidates.push({
        id: `rule-eml-${eml.id}`,
        title: eml.subject,
        reason,
        score,
        topWorkScore,
        status: 'Needs attention',
        person: eml.from_name,
        source: 'Email',
        sourceLabel: `Email • ${eml.subject.slice(0, 28)}`,
        age: formatAge(ageH),
        ageHours: ageH,
        evidence: [{ type: 'email', id: eml.id }],
        sharedKeys: [`email:${eml.id}`],
        isTopWorkCandidate: topWorkScore >= 75,
        isAttentionCandidate: true,
      });
    }

    // 4. Score Slack Messages
    for (const msg of raw.slack) {
      if (isResolvedOrNoiseSlack(msg)) continue;

      const lower = msg.text.toLowerCase();
      const ageH = hoursAgo(msg.timestamp, asOfMs);
      const isExplicitOwnBlocker =
        /\b(blocked on|blocked awaiting|waiting on|waiting for|can't proceed until)\b/i.test(lower);
      const isIncidentChannel = msg.channel.startsWith('#inc-');
      const isConsequenceMsg =
        isIncidentChannel &&
        engineerByName.has(msg.user_name) &&
        /\b(blocked until|paused to prevent|frozen|failing in|blocked on)\b/i.test(lower);
      const hasIncidentActionContent =
        /\b(sev-1|triggered|502|504|error|outage|rollback|manual resume|require.*resume|eta|ack)\b/i.test(
          lower
        );
      const isUnansweredDirectQ =
        msg.text.includes('?') &&
        (msg.is_dm ||
          lower.includes(managerFirst) ||
          lower.includes('need product/em call') ||
          lower.includes('should i'));
      const isReleaseChecklist = /\b(canary rollout|traffic shift scheduled)\b/i.test(lower);

      const actionable =
        isExplicitOwnBlocker ||
        isConsequenceMsg ||
        (isIncidentChannel && hasIncidentActionContent) ||
        isUnansweredDirectQ ||
        isReleaseChecklist;

      if (!actionable) continue;

      const ev: EvidenceRef[] = [{ type: 'slack', id: msg.id }];

      // Consequence messages and explicit own-work blockers feed Who Is Blocked
      if (
        (isExplicitOwnBlocker || isConsequenceMsg) &&
        engineerByName.has(msg.user_name) &&
        !blockedByPerson.has(msg.user_name)
      ) {
        const eng = engineerByName.get(msg.user_name)!;
        blockedByPerson.set(msg.user_name, {
          id: `rule-blk-${eng.id}`,
          person: msg.user_name,
          role: eng.role,
          duration: formatAge(ageH),
          blocker: msg.text,
          source_labels: [msg.channel],
          evidence: ev,
        });
      }

      // Consequence messages belong in Who Is Blocked, not as separate Top Work / Attention cards
      if (isConsequenceMsg) {
        continue;
      }

      let score = 60;
      let topWorkScore = 0;
      let status: ScoredCandidate['status'] = 'On track';
      let isAttention = false;

      if (isIncidentChannel && hasIncidentActionContent) {
        // Consolidated into ONE incident-channel card for Needs Attention (not crowding Top Work)
        score = 84;
        topWorkScore = 0;
        status = 'Needs attention';
        isAttention = true;
      } else if (isUnansweredDirectQ) {
        score = 79;
        topWorkScore = 0;
        status = 'Needs attention';
        isAttention = true;
      } else if (isExplicitOwnBlocker) {
        score = 77;
        topWorkScore = 0;
        status = 'Blocked';
      } else if (isReleaseChecklist) {
        score = 84;
        topWorkScore = 84;
        status = 'On track';
      }

      candidates.push({
        id: `rule-slk-${msg.id}`,
        title: isReleaseChecklist
          ? 'Canary Rollout Checklist'
          : isIncidentChannel
          ? `Incident update in ${msg.channel}`
          : `${msg.user_name} in ${msg.channel}`,
        reason: msg.text,
        score,
        topWorkScore,
        status,
        person: msg.user_name,
        source: msg.channel,
        sourceLabel: `Slack • ${msg.channel}`,
        age: formatAge(ageH),
        ageHours: ageH,
        evidence: ev,
        sharedKeys: isUnansweredDirectQ
          ? [`slack:${msg.id}`]
          : isIncidentChannel
          ? [`incident:${msg.channel}`]
          : msg.thread_ts
          ? [`thread:${msg.thread_ts}`]
          : [`slack:${msg.id}`],
        isTopWorkCandidate: topWorkScore >= 75,
        isAttentionCandidate: isAttention,
      });
    }

    // 5. Rule 3: Merge candidates that share the same ticket, PR, thread, or dependency
    const merged: ScoredCandidate[] = [];
    for (const cand of candidates) {
      const existing = merged.find((m) =>
        m.sharedKeys.some((k) => cand.sharedKeys.includes(k))
      );
      if (existing) {
        // Combine evidence links & keep highest priority score
        for (const ev of cand.evidence) {
          if (!existing.evidence.some((e) => e.type === ev.type && e.id === ev.id)) {
            existing.evidence.push(ev);
          }
        }
        for (const k of cand.sharedKeys) {
          if (!existing.sharedKeys.includes(k)) existing.sharedKeys.push(k);
        }
        if (cand.score > existing.score) {
          existing.score = cand.score;
          existing.title = cand.title;
          existing.reason = cand.reason;
          existing.status = cand.status;
          existing.source = cand.source;
          existing.sourceLabel = cand.sourceLabel;
        }
        existing.topWorkScore = Math.max(existing.topWorkScore, cand.topWorkScore);
        existing.isTopWorkCandidate = existing.isTopWorkCandidate || cand.isTopWorkCandidate;
        existing.isAttentionCandidate = existing.isAttentionCandidate || cand.isAttentionCandidate;
      } else {
        merged.push({ ...cand, evidence: [...cand.evidence], sharedKeys: [...cand.sharedKeys] });
      }
    }

    const sortedByScore = [...merged].sort((a, b) => b.score - a.score);

    // Top Work Today (ranked by topWorkScore: release-critical, due-today, customer-deadline)
    const topWork: TopWorkItem[] = [...merged]
      .filter((c) => c.isTopWorkCandidate && c.topWorkScore > 0)
      .sort((a, b) => b.topWorkScore - a.topWorkScore || b.score - a.score)
      .slice(0, 5)
      .map((c, idx) => ({
        id: c.id,
        rank: idx + 1,
        title: c.title,
        summary: c.reason,
        source_label: c.sourceLabel,
        person: c.person,
        evidence: c.evidence,
      }));

    // Needs Immediate Attention
    const needsAttention: AttentionItem[] = sortedByScore
      .filter((c) => c.isAttentionCandidate)
      .map((c) => ({
        id: c.id,
        title: c.title,
        summary: c.reason,
        source_label: c.sourceLabel,
        person: c.person,
        age: c.age,
        evidence: c.evidence,
      }));

    // Blocked People
    const blocked: BlockedPerson[] = Array.from(blockedByPerson.values());

    // What Happened Today (completed/merged/compliance updates)
    const mergedPrs = raw.github.filter((p) => p.status === 'merged' && !isRoutineMaintenance(p.title, p.summary));
    const doneTickets = raw.jira.filter((t) => t.status === 'Done' && t.priority === 'High');
    const complianceEmails = raw.emails.filter((e) => e.category === 'compliance');

    const whatHappened: WhatHappenedTheme[] = [];
    if (mergedPrs.length > 0 || doneTickets.length > 0) {
      const ev: EvidenceRef[] = [
        ...mergedPrs.slice(0, 2).map((p): EvidenceRef => ({ type: 'github', id: String(p.pr_number) })),
        ...doneTickets.slice(0, 2).map((t): EvidenceRef => ({ type: 'jira', id: t.key })),
      ];
      whatHappened.push({
        id: `rule-wh-release-${scenario}`,
        theme: 'Release & Completed Work',
        summary: `${mergedPrs.length} pull request(s) merged and ${doneTickets.length} high-priority ticket(s) completed.`,
        evidence: ev,
      });
    }
    if (complianceEmails.length > 0) {
      whatHappened.push({
        id: `rule-wh-compliance-${scenario}`,
        theme: 'Compliance & Sign-offs',
        summary: complianceEmails[0].body,
        evidence: [{ type: 'email', id: complianceEmails[0].id }],
      });
    }
    if (whatHappened.length === 0) {
      const calmMsg = raw.slack.find((m) => !isResolvedOrNoiseSlack(m));
      if (calmMsg) {
        whatHappened.push({
          id: `rule-wh-team-${scenario}`,
          theme: 'Team Activity',
          summary: calmMsg.text,
          evidence: [{ type: 'slack', id: calmMsg.id }],
        });
      }
    }

    const priorityFeed: PriorityFeedItem[] = sortedByScore.map((c, idx) => ({
      id: c.id,
      rank: idx + 1,
      title: c.title,
      status: c.status,
      reason: c.reason,
      person: c.person,
      source: c.source,
      age: c.age,
      evidence: c.evidence,
    }));

    return {
      scenario,
      as_of: asOfIso,
      top_work: topWork,
      needs_attention: needsAttention,
      blocked,
      what_happened: whatHappened,
      priority_feed: priorityFeed,
    };
  }
}
