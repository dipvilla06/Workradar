import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import { inferSourceKind, ItemCard, type SourceKind } from '../components/SharedUI';
import { EmptyState } from '../components/StateViews';

type StatusFilter = 'all' | 'attention' | 'blocked';
type SortMode = 'rank' | 'newest' | 'oldest';

function ageToMinutes(age: string): number {
  const lower = age.toLowerCase().trim();
  const num = parseFloat(lower);
  if (Number.isNaN(num)) return 0;
  if (lower.includes('day')) return num * 24 * 60;
  if (lower.includes('h')) return num * 60;
  if (lower.includes('m')) return num;
  return num;
}

export const PriorityFeedPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { brief, rawData, isItemDismissed, scenario, setScenario } = useScenario();

  const initialStatus = (searchParams.get('status') as StatusFilter | null) ?? 'all';
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    ['all', 'attention', 'blocked'].includes(initialStatus) ? initialStatus : 'all'
  );
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | SourceKind>('all');
  const [showPersonSelect, setShowPersonSelect] = useState(false);
  const [showSourceSelect, setShowSourceSelect] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('rank');

  useEffect(() => {
    const param = searchParams.get('status');
    if (param === 'attention' || param === 'blocked') {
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

  const activeFeed = useMemo(
    () => brief.priority_feed.filter((item) => !isItemDismissed(item.id, item.evidence)),
    [brief.priority_feed, isItemDismissed]
  );

  const filteredAndSorted = useMemo(() => {
    const filtered = activeFeed.filter((item) => {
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
  }, [activeFeed, statusFilter, personFilter, sourceFilter, sortMode]);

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
            <button
              type="button"
              onClick={() => selectStatus('all')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => selectStatus('attention')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                statusFilter === 'attention'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
              }`}
            >
              Needs attention
            </button>
            <button
              type="button"
              onClick={() => selectStatus('blocked')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                statusFilter === 'blocked'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
              }`}
            >
              Blocked
            </button>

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
          icon={hasActiveFilters ? 'filter_list_off' : 'check_circle'}
          title={
            hasActiveFilters
              ? 'No items match these filters'
              : 'Nothing needs your attention right now'
          }
          description={
            hasActiveFilters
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
            />
          ))}
        </div>
      )}
    </div>
  );
};
