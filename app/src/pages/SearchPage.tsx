import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import { formatShortDate, getDemoDay } from '../data/demoDate';
import { AssigneeChip, SourceTag, StatusChip, type SourceKind } from '../components/SharedUI';
import { EmptyState } from '../components/StateViews';
import type { DailyBrief, EvidenceRef } from '../data/types';

const RECENT_STORAGE_KEY = 'workradar:recent-searches';

type DateRangeFilter = 'all' | 'today' | '7d' | '30d';
type SearchGroup = 'blockers' | 'open_prs' | 'discussions';

interface SearchRecord {
  uid: string;
  source: SourceKind;
  sourceId: string;
  group: SearchGroup;
  title: string;
  snippet: string;
  person: string;
  timestamp: string;
  dateLabel: string;
  badgeText?: string;
  evidenceRef: EvidenceRef;
  relatedItemId?: string;
  relatedEvidence?: EvidenceRef[];
}

function findRelatedBriefItem(
  brief: DailyBrief,
  type: 'slack' | 'jira' | 'github' | 'email',
  id: string
): { id: string; evidence: EvidenceRef[] } | undefined {
  const lists = [
    brief.priority_feed,
    brief.top_work,
    brief.needs_attention,
    brief.blocked,
    brief.what_happened,
  ];
  for (const list of lists) {
    for (const item of list) {
      if (item.evidence.some((e) => e.type === type && String(e.id) === String(id))) {
        return { id: item.id, evidence: item.evidence };
      }
    }
  }
  return undefined;
}

function formatDateLabel(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const HighlightText: React.FC<{ text: string; query: string }> = ({ text, query }) => {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={idx}
            className="bg-attention-container text-on-attention-container px-0.5 rounded-sm font-medium"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { rawData, brief, getAssignee } = useScenario();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState<string>(() => searchParams.get('q') ?? '');
  const [sourceFilter, setSourceFilter] = useState<'all' | SourceKind>('all');
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : ['payments migration', 'SEC-209', 'PR #482'];
    } catch {
      return ['payments migration', 'SEC-209', 'PR #482'];
    }
  });

  useEffect(() => {
    const paramQ = searchParams.get('q');
    if (paramQ !== null) setQuery(paramQ);
  }, [searchParams]);

  // Press "/" to focus search input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const saveRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const allRecords = useMemo<SearchRecord[]>(() => {
    const records: SearchRecord[] = [];

    for (const pr of rawData.github) {
      const isBlocker = pr.review_state.includes('dba') || pr.review_state.includes('emergency');
      const group: SearchGroup = isBlocker
        ? 'blockers'
        : pr.status === 'open'
        ? 'open_prs'
        : 'discussions';
      const rel = findRelatedBriefItem(brief, 'github', String(pr.pr_number));
      records.push({
        uid: `gh-${pr.pr_number}`,
        source: 'GitHub',
        sourceId: `PR #${pr.pr_number}`,
        group,
        title: `PR #${pr.pr_number}: ${pr.title}`,
        snippet: pr.summary,
        person: pr.author,
        timestamp: pr.created_at,
        dateLabel: formatDateLabel(pr.created_at),
        badgeText: isBlocker ? 'Blocked' : pr.approvals === 0 ? '0 reviews' : pr.status,
        evidenceRef: { type: 'github', id: String(pr.pr_number) },
        relatedItemId: rel?.id,
        relatedEvidence: rel?.evidence,
      });
    }

    for (const t of rawData.jira) {
      const group: SearchGroup = t.status === 'Blocked' ? 'blockers' : 'discussions';
      const rel = findRelatedBriefItem(brief, 'jira', t.key);
      records.push({
        uid: `jira-${t.key}`,
        source: 'Jira',
        sourceId: t.key,
        group,
        title: `${t.key}: ${t.title}`,
        snippet: t.summary,
        person: t.assignee,
        timestamp: t.updated_at,
        dateLabel: formatDateLabel(t.updated_at),
        badgeText: t.status === 'Blocked' ? 'Blocked' : undefined,
        evidenceRef: { type: 'jira', id: t.key },
        relatedItemId: rel?.id,
        relatedEvidence: rel?.evidence,
      });
    }

    for (const m of rawData.slack) {
      if (m.is_bot) continue;
      const isBlocker = m.tags.includes('blocker') || m.tags.includes('explicit-blocker');
      const rel = findRelatedBriefItem(brief, 'slack', m.id);
      records.push({
        uid: `slk-${m.id}`,
        source: 'Slack',
        sourceId: m.channel,
        group: isBlocker ? 'blockers' : 'discussions',
        title: `${m.channel}: ${m.user_name}`,
        snippet: m.text,
        person: m.user_name,
        timestamp: m.timestamp,
        dateLabel: formatDateLabel(m.timestamp),
        badgeText: isBlocker ? 'Blocked' : undefined,
        evidenceRef: { type: 'slack', id: m.id },
        relatedItemId: rel?.id,
        relatedEvidence: rel?.evidence,
      });
    }

    for (const e of rawData.emails) {
      const rel = findRelatedBriefItem(brief, 'email', e.id);
      records.push({
        uid: `eml-${e.id}`,
        source: 'Email',
        sourceId: `Email • ${e.from_name}`,
        group: 'discussions',
        title: e.subject,
        snippet: e.body,
        person: e.from_name,
        timestamp: e.timestamp,
        dateLabel: formatDateLabel(e.timestamp),
        evidenceRef: { type: 'email', id: e.id },
        relatedItemId: rel?.id,
        relatedEvidence: rel?.evidence,
      });
    }

    return records;
  }, [rawData, brief]);

  const peopleOptions = useMemo(() => {
    const names = new Set<string>([
      rawData.team.manager.name,
      ...rawData.team.engineers.map((e) => e.name),
      ...rawData.team.non_team_stakeholders.map((s) => s.name),
    ]);
    return Array.from(names);
  }, [rawData.team]);

  const demoDay = getDemoDay();
  const todayAnchor = new Date(`${demoDay}T23:59:59Z`).getTime();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecords.filter((r) => {
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (personFilter !== 'all' && r.person !== personFilter) return false;

      if (dateFilter !== 'all') {
        const ts = new Date(r.timestamp).getTime();
        if (!Number.isNaN(ts)) {
          const diffDays = (todayAnchor - ts) / (1000 * 60 * 60 * 24);
          if (dateFilter === 'today' && diffDays > 1) return false;
          if (dateFilter === '7d' && diffDays > 7) return false;
          if (dateFilter === '30d' && diffDays > 30) return false;
        }
      }

      if (!q) return true;
      const haystack = `${r.title} ${r.snippet} ${r.person} ${r.sourceId}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [allRecords, query, sourceFilter, personFilter, dateFilter]);

  const blockers = filtered.filter((r) => r.group === 'blockers');
  const openPRs = filtered.filter((r) => r.group === 'open_prs');
  const discussions = filtered.filter((r) => r.group === 'discussions');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveRecent(query);
    if (query.trim()) {
      setSearchParams({ q: query.trim() });
    } else {
      setSearchParams({});
    }
  };

  const renderGroup = (title: string, icon: string, items: SearchRecord[], iconColor: string) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className={`material-symbols-outlined text-[18px] ${iconColor}`}>{icon}</span>
          <h2 className="font-display text-[16px] font-semibold text-on-surface">{title}</h2>
          <span className="font-mono-num text-xs text-on-surface-variant">
            {items.length} {items.length === 1 ? 'result' : 'results'}
          </span>
        </div>

        <div className="space-y-2.5">
          {items.slice(0, 25).map((r) => {
            const assignee = getAssignee(
              r.relatedItemId ?? r.uid,
              r.relatedEvidence ?? [r.evidenceRef]
            );
            const cardBody = (
              <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 space-y-1.5 hover:border-primary/50 transition-colors duration-150">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[15px] font-semibold text-on-surface">
                      <HighlightText text={r.title} query={query} />
                    </span>
                    {r.badgeText === 'Blocked' && <StatusChip status="Blocked" />}
                    {r.badgeText && r.badgeText !== 'Blocked' && (
                      <span className="px-2 py-0.5 rounded-full bg-surface-container text-[11px] font-semibold text-on-surface-variant">
                        {r.badgeText}
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num text-xs text-on-surface-variant">{r.dateLabel}</span>
                </div>

                <p className="text-sm text-on-surface-variant leading-relaxed">
                  <HighlightText text={r.snippet} query={query} />
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <SourceTag label={r.sourceId} />
                    <span className="text-xs font-medium text-on-surface">{r.person}</span>
                    {assignee && <AssigneeChip name={assignee} />}
                  </div>
                  {r.relatedItemId && (
                    <span className="text-xs font-semibold text-primary">View brief item →</span>
                  )}
                </div>
              </div>
            );

            return r.relatedItemId ? (
              <Link
                key={r.uid}
                to={`/item/${encodeURIComponent(r.relatedItemId)}`}
                className="block"
              >
                {cardBody}
              </Link>
            ) : (
              <div key={r.uid}>{cardBody}</div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* Search Bar & Filters */}
      <section className="space-y-3">
        <form onSubmit={handleSearchSubmit} className="relative">
          <span className="material-symbols-outlined text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 text-[20px]">
            search
          </span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Slack, Jira, GitHub, and Emails... (Press / to focus)"
            className="w-full pl-11 pr-24 py-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            Search
          </button>
        </form>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'Slack', 'Jira', 'GitHub', 'Email'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                sourceFilter === src
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
              }`}
            >
              {src === 'all' ? 'All sources' : src}
            </button>
          ))}

          <select
            aria-label="Filter by person"
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            className="px-3 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="all">Person: All</option>
            {peopleOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateRangeFilter)}
            className="px-3 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="all">Date: All</option>
            <option value="today">Today ({formatShortDate(demoDay)})</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </div>

        {/* Recent Searches */}
        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-on-surface-variant font-medium">Recent searches:</span>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setQuery(term);
                  saveRecent(term);
                }}
                className="px-2.5 py-1 rounded-md bg-surface-container text-on-surface-variant hover:text-primary hover:bg-secondary-container transition-colors cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Computed Summary Card */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-[20px] text-primary">auto_awesome</span>
          <h1 className="font-display text-base font-semibold text-on-surface">
            {blockers.length} {blockers.length === 1 ? 'blocker' : 'blockers'}, {openPRs.length}{' '}
            open {openPRs.length === 1 ? 'PR' : 'PRs'}, {discussions.length}{' '}
            {discussions.length === 1 ? 'ticket and discussion' : 'tickets and discussions'}
          </h1>
        </div>
        <span className="font-mono-num text-xs text-on-surface-variant">
          {filtered.length} matching {filtered.length === 1 ? 'result' : 'results'}
        </span>
      </section>

      {/* Grouped Results or No-Results State */}
      {filtered.length === 0 ? (
        <EmptyState
          icon="search_off"
          title="No matching results"
          description="Try a different keyword or clear your active source, person, and date filters."
          primaryAction={{
            label: 'Clear search & filters',
            onClick: () => {
              setQuery('');
              setSourceFilter('all');
              setPersonFilter('all');
              setDateFilter('all');
              setSearchParams({});
            },
          }}
        />
      ) : (
        <div className="space-y-6">
          {renderGroup('Blockers', 'block', blockers, 'text-blocked')}
          {renderGroup('Open Pull Requests', 'code', openPRs, 'text-primary')}
          {renderGroup('Tickets & Discussions', 'forum', discussions, 'text-on-surface-variant')}
        </div>
      )}
    </div>
  );
};
