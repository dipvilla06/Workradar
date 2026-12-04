import React from 'react';
import { Link } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import { DailySummaryCard } from '../components/DailySummaryCard';
import {
  AssigneeChip,
  AssignMenuButton,
  DismissButton,
  FeedbackButtons,
  initials,
  MarkDoneButton,
  SnoozeMenuButton,
  SourceTag,
} from '../components/SharedUI';

export const DashboardPage: React.FC = () => {
  const {
    brief,
    isItemActive,
    isPersonNotBlocked,
    getAssignee,
    markNotBlocked,
  } = useScenario();

  const topWork = brief.top_work.filter((i) => isItemActive(i.id, i.evidence));
  const attention = brief.needs_attention.filter((i) => isItemActive(i.id, i.evidence));
  const visibleAttention = attention.slice(0, 3);
  const blocked = brief.blocked.filter(
    (b) => !isPersonNotBlocked(b.id) && isItemActive(b.id, b.evidence)
  );
  const visibleBlocked = blocked.slice(0, 3);
  const themes = brief.what_happened.filter((t) => isItemActive(t.id, t.evidence));

  return (
    <div className="flex flex-col gap-6">
      <DailySummaryCard />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      {/* PANEL 1: Top Work Today */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-primary">target</span>
            <h2 className="font-display text-[18px] font-semibold text-on-surface">
              Top Work Today
            </h2>
            <span className="inline-flex items-center justify-center rounded-full bg-secondary-container px-2 py-0.5 text-[11px] font-semibold text-primary font-mono-num">
              {topWork.length}
            </span>
          </div>
          <Link
            to="/priority-feed"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline shrink-0"
          >
            <span>View all</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </Link>
        </header>

        {topWork.length === 0 ? (
          <div className="py-8 text-center text-sm text-on-surface-variant">
            No top work items remaining.
          </div>
        ) : (
          <ol className="flex flex-col gap-2.5 flex-1">
            {topWork.map((item) => {
              const assignee = getAssignee(item.id, item.evidence);
              return (
                <li
                  key={item.id}
                  className="rounded-lg border border-outline-variant bg-surface px-3.5 py-3 flex flex-col gap-2 hover:border-primary/40 transition-colors duration-150"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="font-mono-num text-xs font-semibold text-primary bg-secondary-container rounded px-1.5 py-0.5 shrink-0">
                        {item.rank}
                      </span>
                      <div className="flex flex-col gap-1.5 min-w-0">
                        <p className="text-[14px] leading-[21px] text-on-surface">
                          <Link
                            to={`/item/${encodeURIComponent(item.id)}`}
                            className="font-semibold hover:text-primary hover:underline"
                          >
                            {item.title}.
                          </Link>{' '}
                          {item.summary}
                        </p>
                      </div>
                    </div>
                    <FeedbackButtons itemId={item.id} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
                    <div className="flex flex-wrap items-center gap-2">
                      <SourceTag label={item.source_label} to={`/item/${encodeURIComponent(item.id)}`} />
                      {assignee && <AssigneeChip name={assignee} />}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AssignMenuButton itemId={item.id} evidence={item.evidence} label={item.title} />
                      <MarkDoneButton itemId={item.id} evidence={item.evidence} label={item.title} />
                      <SnoozeMenuButton itemId={item.id} evidence={item.evidence} label={item.title} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* PANEL 2: Needs Immediate Attention */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-attention">warning</span>
            <h2 className="font-display text-[18px] font-semibold text-on-surface">
              Needs Immediate Attention
            </h2>
            <span className="inline-flex items-center justify-center rounded-full bg-attention-container px-2 py-0.5 text-[11px] font-semibold text-on-attention-container font-mono-num">
              {attention.length}
            </span>
          </div>
          <Link
            to="/priority-feed?status=attention"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline shrink-0"
          >
            <span>View all</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </Link>
        </header>

        {visibleAttention.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-8 text-center gap-2">
            <span className="material-symbols-outlined text-3xl text-success">check_circle</span>
            <p className="text-sm font-semibold text-on-surface">
              Nothing needs your attention right now
            </p>
            <p className="text-xs text-on-surface-variant">
              All urgent escalations and stale items are clear.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5 flex-1">
            {visibleAttention.map((item) => {
              const assignee = getAssignee(item.id, item.evidence);
              return (
                <li
                  key={item.id}
                  className="rounded-lg border border-outline-variant bg-surface px-3.5 py-3 flex flex-col gap-2 hover:border-attention/50 transition-colors duration-150"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/item/${encodeURIComponent(item.id)}`}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-attention-container text-on-attention-container hover:underline"
                    >
                      {item.title}
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <FeedbackButtons itemId={item.id} />
                      <DismissButton itemId={item.id} evidence={item.evidence} label={item.title} />
                    </div>
                  </div>
                  <Link
                    to={`/item/${encodeURIComponent(item.id)}`}
                    className="text-[14px] leading-[21px] text-on-surface hover:text-primary"
                  >
                    {item.summary}
                  </Link>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SourceTag label={item.source_label} to={`/item/${encodeURIComponent(item.id)}`} />
                      <span className="font-mono-num text-xs text-on-surface-variant">{item.age}</span>
                      {assignee && <AssigneeChip name={assignee} />}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AssignMenuButton itemId={item.id} evidence={item.evidence} label={item.title} />
                      <MarkDoneButton itemId={item.id} evidence={item.evidence} label={item.title} />
                      <SnoozeMenuButton itemId={item.id} evidence={item.evidence} label={item.title} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* PANEL 3: Who Is Blocked */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-blocked">block</span>
            <h2 className="font-display text-[18px] font-semibold text-on-surface">
              Who Is Blocked
            </h2>
            <span className="inline-flex items-center justify-center rounded-full bg-blocked-container px-2 py-0.5 text-[11px] font-semibold text-on-blocked-container font-mono-num">
              {blocked.length}
            </span>
          </div>
          <Link
            to="/priority-feed?status=blocked"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline shrink-0"
          >
            <span>View all</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </Link>
        </header>

        {visibleBlocked.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-8 text-center gap-2">
            <span className="material-symbols-outlined text-3xl text-success">verified_user</span>
            <p className="text-sm font-semibold text-on-surface">No one appears blocked</p>
            <p className="text-xs text-on-surface-variant">
              No explicit or implicit blockers detected in this scenario.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5 flex-1">
            {visibleBlocked.map((entry) => {
              const assignee = getAssignee(entry.id, entry.evidence);
              return (
                <li
                  key={entry.id}
                  className="rounded-lg border border-outline-variant bg-surface px-3.5 py-3 flex flex-col gap-2 hover:border-blocked/40 transition-colors duration-150"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-blocked-container text-on-blocked-container flex items-center justify-center text-xs font-semibold shrink-0">
                        {initials(entry.person)}
                      </div>
                      <div className="min-w-0">
                        <Link
                          to={`/item/${encodeURIComponent(entry.id)}`}
                          className="font-display text-[15px] font-semibold text-on-surface hover:text-primary hover:underline block truncate"
                        >
                          {entry.person}
                        </Link>
                        <p className="text-xs text-on-surface-variant">
                          {entry.role} •{' '}
                          <span className="font-semibold text-blocked">Blocked {entry.duration}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <FeedbackButtons itemId={entry.id} />
                      <button
                        type="button"
                        title="Mark as not actually blocked (false positive)"
                        onClick={() => markNotBlocked(entry.id, entry.person)}
                        className="px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-150 cursor-pointer"
                      >
                        Not actually blocked
                      </button>
                    </div>
                  </div>

                  <Link
                    to={`/item/${encodeURIComponent(entry.id)}`}
                    className="text-[14px] leading-[21px] text-on-surface hover:text-primary"
                  >
                    {entry.blocker}
                  </Link>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {entry.source_labels.map((lbl) => (
                        <SourceTag
                          key={lbl}
                          label={lbl}
                          to={`/item/${encodeURIComponent(entry.id)}`}
                        />
                      ))}
                      {assignee && <AssigneeChip name={assignee} />}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AssignMenuButton itemId={entry.id} evidence={entry.evidence} label={entry.person} />
                      <MarkDoneButton
                        itemId={entry.id}
                        evidence={entry.evidence}
                        label={entry.person}
                        isBlocker
                      />
                      <SnoozeMenuButton itemId={entry.id} evidence={entry.evidence} label={entry.person} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* PANEL 4: What Happened Today */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-primary">summarize</span>
            <h2 className="font-display text-[18px] font-semibold text-on-surface">
              What Happened Today
            </h2>
            <span className="inline-flex items-center justify-center rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant font-mono-num">
              {themes.length} themes
            </span>
          </div>
          <Link
            to="/priority-feed"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline shrink-0"
          >
            <span>View all</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </Link>
        </header>

        <ul className="flex flex-col gap-2.5 flex-1">
          {themes.map((t) => {
            const assignee = getAssignee(t.id, t.evidence);
            return (
              <li
                key={t.id}
                className="rounded-lg border border-outline-variant bg-surface px-3.5 py-3 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="font-display text-[15px] font-semibold text-on-surface">
                      {t.theme}
                    </h3>
                    <p className="text-[14px] leading-[21px] text-on-surface-variant">{t.summary}</p>
                  </div>
                  <FeedbackButtons itemId={t.id} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {t.evidence.map((ev) => (
                      <SourceTag
                        key={`${ev.type}-${ev.id}`}
                        label={
                          ev.type === 'github'
                            ? `PR #${ev.id}`
                            : ev.type === 'jira'
                            ? ev.id
                            : ev.type === 'email'
                            ? `Email • ${ev.id}`
                            : `Slack • ${ev.id}`
                        }
                        to={`/item/${encodeURIComponent(t.id)}`}
                      />
                    ))}
                    {assignee && <AssigneeChip name={assignee} />}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AssignMenuButton itemId={t.id} evidence={t.evidence} label={t.theme} />
                    <MarkDoneButton itemId={t.id} evidence={t.evidence} label={t.theme} />
                    <SnoozeMenuButton itemId={t.id} evidence={t.evidence} label={t.theme} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      </div>
    </div>
  );
};
