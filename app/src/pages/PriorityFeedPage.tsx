import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import { canonicalKey } from '../context/triageStore';
import { inferSourceKind, ItemCard, type ItemStatus, type SourceKind } from '../components/SharedUI';
import { EmptyState } from '../components/StateViews';
import type { EvidenceRef } from '../data/types';

type StatusFilter = 'all' | 'attention' | 'blocked' | 'done' | 'snoozed';
type SortMode = 'rank' | 'newest' | 'oldest';

interface FeedRow {
  id: string;
  rank: number;
  title: string;
  status: ItemStatus;
  reason: string;
  person: string;
  source: string;
  age: string;
  evidence: EvidenceRef[];
}

function ageToMinutes(age: string): number {
  const lower = age.toLowerCase().trim();
  const num = parseFloat(lower);
  if (Number.isNaN(num)) return 0;
  if (lower.includes('day')) return num * 24 * 60;
  if (lower.includes('h')) return num * 60;
  if (lower.includes('m')) return num;
  return num;
}

const VALID_STATUS_FILTERS: StatusFilter[] = ['all', 'attention', 'blocked', 'done', 'snoozed'];

export const PriorityFeedPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    brief,
    rawData,
    isItemActive,
    isItemDismissed,
    isItemDone,
    isItemSnoozed,
    getSnoozedUntil,
    scenario,
    setScenario,
  } = useScenario();

  const initialStatus = (searchParams.get('status') as StatusFilter | null) ?? 'all';
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    VALID_STATUS_FILTERS.includes(initialStatus) ? initialStatus : 'all'
  );
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | SourceKind>('all');
  const [showPersonSelect, setShowPersonSelect] = useState(false);
  const [showSourceSelect, setShowSourceSelect] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('rank');

  useEffect(() => {
    const param = searchParams.get('status') as StatusFilter | null;
    if (param && VALID_STATUS_FILTERS.includes(param)) {
      setStatusFilter(param);
    } else if (!param) {
      setStatusFilter('all');
    }
  }, [searchParams]);

  const peopleOptions = useMemo(() => {
    const fromTeam = [rawData.team.manager.name, ...rawData.team.engineers.map((e) => e.name)];
    const fromFeed = brief.priority_feed.map((i) => i.person);
    return Array.from(new Set([...fromTeam, ...fromFeed]));
  }, [rawData.team, brief.priority_feed]);

  // Combine priority_feed with any non-feed brief items (e.g. from Dashboard) so Done/Snoozed views never lose items
  const allTrackableItems = useMemo<FeedRow[]>(() => {
    const seenKeys = new Set<string>();
    const rows: FeedRow[] = [];

    for (const item of brief.priority_feed) {
      seenKeys.add(canonicalKey(item.id, item.evidence));
      rows.push(item);
    }

    let extraRank = rows.length + 1;
    for (const att of brief.needs_attention) {
      const k = canonicalKey(att.id, att.evidence);
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      rows.push({
        id: att.id,
        rank: extraRank++,
        title: att.title,
        status: 'Needs attention',
        reason: att.summary,
        person: att.person,
        source: att.source_label,
        age: att.age,
        evidence: att.evidence,
      });
    }

    for (const tw of brief.top_work) {
      const k = canonicalKey(tw.id, tw.evidence);
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      rows.push({
        id: tw.id,
        rank: extraRank++,
        title: tw.title,
        status: 'On track',
        reason: tw.summary,
        person: tw.person,
        source: tw.source_label,
        age: 'Today',
        evidence: tw.evidence,
      });
    }

    for (const blk of brief.blocked) {
      const k = canonicalKey(blk.id, blk.evidence);
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      rows.push({
        id: blk.id,
        rank: extraRank++,
        title: `${blk.person} — Blocked`,
        status: 'Blocked',
        reason: blk.blocker,
        person: blk.person,
        source: blk.source_labels[0] ?? 'Slack',
        age: blk.duration,
        evidence: blk.evidence,
      });
    }

    for (const wh of brief.what_happened) {
      const k = canonicalKey(wh.id, wh.evidence);
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      rows.push({
        id: wh.id,
        rank: extraRank++,
        title: wh.theme,
        status: 'On track',
        reason: wh.summary,
        person: 'Platform Squad',
        source: wh.evidence[0]?.type === 'github' ? `PR #${wh.evidence[0].id}` : wh.evidence[0]?.id ?? 'Slack',
        age: 'Today',
        evidence: wh.evidence,
      });
    }

    return rows;
  }, [brief]);

  const statusScopedFeed = useMemo(() => {
    if (statusFilter === 'done') {
      return allTrackableItems.filter(
        (item) => !isItemDismissed(item.id, item.evidence) && isItemDone(item.id, item.evidence)
      );
    }
    if (statusFilter === 'snoozed') {
      return allTrackableItems.filter(
        (item) => !isItemDismissed(item.id, item.evidence) && isItemSnoozed(item.id, item.evidence)
      );
    }
    return brief.priority_feed.filter((item) => isItemActive(item.id, item.evidence));
  }, [
    statusFilter,
    allTrackableItems,
    brief.priority_feed,
    isItemActive,
    isItemDismissed,
    isItemDone,
    isItemSnoozed,
  ]);

  const filteredAndSorted = useMemo(() => {
    const filtered = statusScopedFeed.filter((item) => {
      if (statusFilter === 'attention' && item.status !== 'Needs attention') return false;
      if (statusFilter === 'blocked' && item.status !== 'Blocked') return false;
      if (personFilter !== 'all' && item.person !== personFilter) return false;
      if (sourceFilter !== 'all' && inferSourceKind(item.source) !== sourceFilter) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'rank') return a.rank - b.rank;
      if (sortMode === 'newest') return ageToMinutes(a.age) - ageToMinutes(b.age);
      return ageToMinutes(b.age) - ageToMinutes(a.age);
    });
  }, [statusScopedFeed, statusFilter, personFilter, sourceFilter, sortMode]);

  const hasActiveFilters =
    statusFilter !== 'all' || personFilter !== 'all' || sourceFilter !== 'all';

  const clearFilters = () => {
    setStatusFilter('all');
    setPersonFilter('all');
    setSourceFilter('all');
    setShowPersonSelect(false);
    setShowSourceSelect(false);
    setSearchParams({});
  };

  const selectStatus = (next: StatusFilter) => {
    setStatusFilter(next);
    if (next === 'all') {
      setSearchParams({});
    } else {
      setSearchParams({ status: next });
    }
  };

  const cardMode =
    statusFilter === 'done' ? 'done' : statusFilter === 'snoozed' ? 'snoozed' : 'active';

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Controls */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-2xl font-semibold text-on-surface">Priority Feed</h1>
          <span className="font-mono-num text-xs text-on-surface-variant">
            {filteredAndSorted.length} {filteredAndSorted.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'attention', label: 'Needs attention' },
                { id: 'blocked', label: 'Blocked' },
                { id: 'done', label: 'Done' },
                { id: 'snoozed', label: 'Snoozed' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => selectStatus(chip.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                  statusFilter === chip.id
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
                }`}
              >
                {chip.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowPersonSelect((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                showPersonSelect || personFilter !== 'all'
                  ? 'bg-secondary-container text-primary border-primary/40'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">person</span>
              <span>By person</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSourceSelect((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                showSourceSelect || sourceFilter !== 'all'
                  ? 'bg-secondary-container text-primary border-primary/40'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">hub</span>
              <span>By source</span>
            </button>

            {(showPersonSelect || personFilter !== 'all') && (
              <select
                aria-label="Filter by person"
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
                className="px-3 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
              >
                <option value="all">All people</option>
                {peopleOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            {(showSourceSelect || sourceFilter !== 'all') && (
              <select
                aria-label="Filter by source"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'all' | SourceKind)}
                className="px-3 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
              >
                <option value="all">All sources</option>
                <option value="GitHub">GitHub</option>
                <option value="Jira">Jira</option>
                <option value="Slack">Slack</option>
                <option value="Email">Email</option>
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs font-semibold text-on-surface-variant">
              Sort:
            </label>
            <select
              id="sort-select"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="rank">Ranked priority</option>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
            </select>
          </div>
        </div>
      </section>

      {/* Feed List or Empty State */}
      {filteredAndSorted.length === 0 ? (
        <EmptyState
          icon={
            statusFilter === 'done'
              ? 'task_alt'
              : statusFilter === 'snoozed'
              ? 'schedule'
              : hasActiveFilters
              ? 'filter_list_off'
              : 'check_circle'
          }
          title={
            statusFilter === 'done'
              ? 'No completed items yet'
              : statusFilter === 'snoozed'
              ? 'No snoozed items'
              : hasActiveFilters
              ? 'No items match these filters'
              : 'Nothing needs your attention right now'
          }
          description={
            statusFilter === 'done'
              ? 'Items you mark done will appear here so you can review or reopen them.'
              : statusFilter === 'snoozed'
              ? 'Items you snooze will appear here until their return time passes.'
              : hasActiveFilters
              ? 'Try clearing your active filters or switching to another demo scenario.'
              : 'All items in this scenario have been triaged or resolved.'
          }
          primaryAction={{
            label: 'Switch scenario',
            onClick: () => setScenario(scenario === 'quiet-day' ? 'release-week' : 'quiet-day'),
          }}
          secondaryAction={
            hasActiveFilters
              ? {
                  label: 'Clear filters',
                  onClick: clearFilters,
                }
              : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filteredAndSorted.map((item) => (
            <ItemCard
              key={item.id}
              id={item.id}
              rank={item.rank}
              title={item.title}
              reason={item.reason}
              status={item.status}
              person={item.person}
              source={item.source}
              age={item.age}
              evidence={item.evidence}
              mode={cardMode}
              snoozedUntil={getSnoozedUntil(item.id, item.evidence)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
