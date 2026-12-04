import React, { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import {
  AssigneeChip,
  AssignMenuButton,
  DismissButton,
  FeedbackButtons,
  initials,
  MarkDoneButton,
  SnoozeMenuButton,
  SourceTag,
  StatusChip,
  type ItemStatus,
} from '../components/SharedUI';
import { formatSnoozeReturnTime } from '../data/demoDate';
import { EmptyState } from '../components/StateViews';
import type { DailyBrief, EvidenceRef } from '../data/types';

interface ResolvedItem {
  id: string;
  title: string;
  explanation: string;
  status: ItemStatus;
  duration?: string;
  person: string;
  role?: string;
  rank?: number;
  isBlocked: boolean;
  blockedRecordId?: string;
  evidence: EvidenceRef[];
}

function resolveBriefItem(brief: DailyBrief, id: string): ResolvedItem | null {
  const pf = brief.priority_feed.find((i) => i.id === id);
  if (pf) {
    return {
      id: pf.id,
      title: pf.title,
      explanation: pf.reason,
      status: pf.status,
      duration: pf.age,
      person: pf.person,
      rank: pf.rank,
      isBlocked: pf.status === 'Blocked',
      evidence: pf.evidence,
    };
  }

  const tw = brief.top_work.find((i) => i.id === id);
  if (tw) {
    return {
      id: tw.id,
      title: tw.title,
      explanation: tw.summary,
      status: 'On track',
      person: tw.person,
      rank: tw.rank,
      isBlocked: false,
      evidence: tw.evidence,
    };
  }

  const att = brief.needs_attention.find((i) => i.id === id);
  if (att) {
    return {
      id: att.id,
      title: att.title,
      explanation: att.summary,
      status: 'Needs attention',
      duration: att.age,
      person: att.person,
      isBlocked: false,
      evidence: att.evidence,
    };
  }

  const blk = brief.blocked.find((i) => i.id === id);
  if (blk) {
    return {
      id: blk.id,
      title: `${blk.person} — Blocked`,
      explanation: blk.blocker,
      status: 'Blocked',
      duration: blk.duration,
      person: blk.person,
      role: blk.role,
      isBlocked: true,
      blockedRecordId: blk.id,
      evidence: blk.evidence,
    };
  }

  const wh = brief.what_happened.find((i) => i.id === id);
  if (wh) {
    return {
      id: wh.id,
      title: wh.theme,
      explanation: wh.summary,
      status: 'On track',
      person: 'Platform Squad',
      isBlocked: false,
      evidence: wh.evidence,
    };
  }

  return null;
}

function formatTs(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const ItemDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    brief,
    rawData,
    markNotBlocked,
    isPersonNotBlocked,
    getAssignee,
    isItemDone,
    getSnoozedUntil,
    reopenItem,
    unsnoozeItem,
  } = useScenario();

  const decodedId = id ? decodeURIComponent(id) : '';
  const item = useMemo(() => resolveBriefItem(brief, decodedId), [brief, decodedId]);

  const roleLookup = useMemo(() => {
    const map = new Map<string, string>();
    map.set(rawData.team.manager.name, rawData.team.manager.role);
    for (const e of rawData.team.engineers) map.set(e.name, e.role);
    for (const s of rawData.team.non_team_stakeholders) map.set(s.name, s.role);
    return map;
  }, [rawData.team]);

  const evidenceCards = useMemo(() => {
    if (!item) return [];
    return item.evidence
      .map((ref) => {
        if (ref.type === 'slack') {
          const msg = rawData.slack.find((m) => m.id === ref.id);
          if (!msg) return null;
          return {
            key: `slack-${ref.id}`,
            kind: 'Slack',
            label: `Slack • ${msg.channel}`,
            title: `${msg.user_name} in ${msg.channel}`,
            meta: formatTs(msg.timestamp),
            body: `"${msg.text}"`,
          };
        }
        if (ref.type === 'jira') {
          const ticket = rawData.jira.find((t) => t.key === ref.id);
          if (!ticket) return null;
          return {
            key: `jira-${ref.id}`,
            kind: 'Jira',
            label: `Jira • ${ticket.key}`,
            title: `${ticket.key}: ${ticket.title}`,
            meta: `${ticket.status} • Assignee: ${ticket.assignee} • ${ticket.sprint}`,
            body: ticket.summary,
          };
        }
        if (ref.type === 'github') {
          const pr = rawData.github.find((p) => String(p.pr_number) === String(ref.id));
          if (!pr) return null;
          return {
            key: `github-${ref.id}`,
            kind: 'GitHub',
            label: `GitHub • PR #${pr.pr_number}`,
            title: `PR #${pr.pr_number}: ${pr.title}`,
            meta: `Author: ${pr.author} • CI ${pr.ci_status} • ${pr.approvals} approvals • Open ${pr.age_label}`,
            body: pr.summary,
          };
        }
        if (ref.type === 'email') {
          const eml = rawData.emails.find((e) => e.id === ref.id);
          if (!eml) return null;
          return {
            key: `email-${ref.id}`,
            kind: 'Email',
            label: `Email • ${eml.from_name}`,
            title: eml.subject,
            meta: `From: ${eml.from_name} (${eml.from_email}) • ${formatTs(eml.timestamp)}`,
            body: eml.body,
          };
        }
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [item, rawData]);

  const timeline = useMemo(() => {
    if (!item) return [];
    const events: Array<{ ts: string; text: string }> = [];

    for (const ref of item.evidence) {
      if (ref.type === 'slack') {
        const msg = rawData.slack.find((m) => m.id === ref.id);
        if (msg) {
          events.push({
            ts: msg.timestamp,
            text: `${msg.user_name} posted in ${msg.channel}.`,
          });
        }
      } else if (ref.type === 'jira') {
        const ticket = rawData.jira.find((t) => t.key === ref.id);
        if (ticket) {
          for (const ch of ticket.changelog) {
            events.push({
              ts: ch.timestamp,
              text: ch.from
                ? `${ticket.key} moved from ${ch.from} to ${ch.to} in Jira.`
                : `${ticket.key} created in Jira (${ch.to}).`,
            });
          }
        }
      } else if (ref.type === 'github') {
        const pr = rawData.github.find((p) => String(p.pr_number) === String(ref.id));
        if (pr) {
          events.push({
            ts: pr.created_at,
            text: `${pr.author} opened PR #${pr.pr_number} (${pr.review_state.replace(/_/g, ' ')}).`,
          });
        }
      } else if (ref.type === 'email') {
        const eml = rawData.emails.find((e) => e.id === ref.id);
        if (eml) {
          events.push({
            ts: eml.timestamp,
            text: `${eml.from_name} sent email "${eml.subject}".`,
          });
        }
      }
    }

    return events.sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
  }, [item, rawData]);

  if (!item) {
    return (
      <EmptyState
        icon="search_off"
        title="Item not found"
        description={`We couldn't find item "${decodedId}" in the active scenario. It may belong to another scenario.`}
        primaryAction={{
          label: 'Back to Dashboard',
          onClick: () => navigate('/'),
        }}
        secondaryAction={{
          label: 'Open Priority Feed',
          onClick: () => navigate('/priority-feed'),
        }}
      />
    );
  }

  const personRole = item.role ?? roleLookup.get(item.person) ?? 'Stakeholder';
  const blockedIdToMark =
    item.blockedRecordId ??
    brief.blocked.find((b) => b.person === item.person)?.id ??
    item.id;
  const alreadyMarkedNotBlocked = isPersonNotBlocked(blockedIdToMark);
  const assignee = getAssignee(item.id, item.evidence);
  const done = isItemDone(item.id, item.evidence);
  const snoozedUntil = getSnoozedUntil(item.id, item.evidence);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/priority-feed');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Back Link */}
      <button
        type="button"
        onClick={handleBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline cursor-pointer"
      >
        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        <span>Back</span>
      </button>

      {/* Header Card */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusChip status={item.status} />
            {item.duration && (
              <span className="font-mono-num text-xs font-semibold text-on-surface-variant">
                {item.isBlocked ? `Blocked for ${item.duration}` : item.duration}
              </span>
            )}
            {item.rank !== undefined && (
              <span className="font-mono-num text-xs text-on-surface-variant">
                • Rank #{item.rank}
              </span>
            )}
            {done && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-container text-on-success-container">
                Done
              </span>
            )}
            {snoozedUntil && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container text-on-surface-variant font-mono-num">
                Returns at {formatSnoozeReturnTime(snoozedUntil)}
              </span>
            )}
            {assignee && <AssigneeChip name={assignee} />}
          </div>

          <button
            type="button"
            disabled
            title="Available when real integrations are connected"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container text-xs font-semibold text-on-surface-variant opacity-65 cursor-not-allowed"
          >
            <span>Open in source</span>
            <span className="material-symbols-outlined text-[15px]">open_in_new</span>
          </button>
        </div>

        <h1 className="font-display text-2xl font-semibold text-on-surface">{item.title}</h1>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-outline-variant/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-secondary-container text-primary flex items-center justify-center text-xs font-semibold">
              {initials(item.person)}
            </div>
            <div>
              <p className="text-sm font-semibold text-on-surface">{item.person}</p>
              <p className="text-xs text-on-surface-variant">{personRole}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AssignMenuButton
              itemId={item.id}
              evidence={item.evidence}
              label={item.title}
              compact={false}
            />
            {done ? (
              <button
                type="button"
                title="Reopen item — returns to active lists"
                onClick={() => reopenItem(item.id, item.evidence, item.title)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-primary hover:bg-secondary-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]">restart_alt</span>
                <span>Reopen</span>
              </button>
            ) : (
              <MarkDoneButton
                itemId={item.id}
                evidence={item.evidence}
                label={item.title}
                isBlocker={item.isBlocked}
                compact={false}
              />
            )}
            {snoozedUntil ? (
              <button
                type="button"
                title="Unsnooze — returns item to active lists now"
                onClick={() => unsnoozeItem(item.id, item.evidence, item.title)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-primary hover:bg-secondary-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]">notifications_active</span>
                <span>Unsnooze</span>
              </button>
            ) : (
              <SnoozeMenuButton
                itemId={item.id}
                evidence={item.evidence}
                label={item.title}
                compact={false}
              />
            )}
            {item.isBlocked && !alreadyMarkedNotBlocked && (
              <button
                type="button"
                title="Mark as not actually blocked (false positive)"
                onClick={() => markNotBlocked(blockedIdToMark, item.person)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-success">
                  check_circle
                </span>
                <span>Not actually blocked</span>
              </button>
            )}
            <DismissButton itemId={item.id} evidence={item.evidence} label={item.title} />
            <FeedbackButtons itemId={item.id} />
          </div>
        </div>
      </section>

      {/* Why This Is Flagged */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-primary">auto_awesome</span>
          <h2 className="font-display text-[16px] font-semibold text-on-surface">
            Why this is flagged
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-on-surface">{item.explanation}</p>
      </section>

      {/* Evidence */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-primary">link</span>
            <h2 className="font-display text-[16px] font-semibold text-on-surface">Evidence</h2>
            <span className="font-mono-num text-xs text-on-surface-variant">
              {evidenceCards.length} {evidenceCards.length === 1 ? 'source' : 'sources'}
            </span>
          </div>
        </div>

        {evidenceCards.length === 0 ? (
          <p className="text-sm text-on-surface-variant py-2">
            No linked source records for this item.
          </p>
        ) : (
          <div className="space-y-3">
            {evidenceCards.map((card) => (
              <div
                key={card.key}
                className="rounded-lg border border-outline-variant bg-surface p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SourceTag label={card.label} />
                  <Link
                    to={`/search?q=${encodeURIComponent(card.label.split('•').pop()?.trim() ?? '')}`}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Find in Search
                  </Link>
                </div>
                <p className="font-display text-[15px] font-semibold text-on-surface">
                  {card.title}
                </p>
                <p className="font-mono-num text-xs text-on-surface-variant">{card.meta}</p>
                <p className="text-sm text-on-surface leading-relaxed">{card.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Timeline */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-primary">schedule</span>
          <h2 className="font-display text-[16px] font-semibold text-on-surface">Timeline</h2>
        </div>

        {timeline.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No timeline events recorded.</p>
        ) : (
          <ol className="space-y-2.5 border-l-2 border-outline-variant ml-2 pl-4">
            {timeline.map((ev, idx) => (
              <li key={`${ev.ts}-${idx}`} className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm text-on-surface">{ev.text}</span>
                <span className="font-mono-num text-xs text-on-surface-variant shrink-0">
                  {formatTs(ev.ts)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
};
