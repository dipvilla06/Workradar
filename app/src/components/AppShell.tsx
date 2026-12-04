import React from 'react';
import { NavLink, Outlet, useSearchParams } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import { formatDemoDate, getDemoDay } from '../data/demoDate';
import { SCENARIO_LABELS, type ScenarioId } from '../data/types';
import { ErrorState } from './StateViews';

export const AppShell: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const isErrorMode = searchParams.get('error') === '1';
  const { scenario, setScenario, rawData, counts, resetDemo, toast, dismissToast } = useScenario();
  const manager = rawData.team.manager;
  const initials = manager.name
    .split(' ')
    .map((p) => p[0])
    .join('');

  const handleRetry = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('error');
    setSearchParams(next);
  };

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Left Sidebar (240px fixed) */}
      <aside className="w-60 shrink-0 border-r border-outline-variant bg-surface-container-low flex flex-col justify-between">
        <div>
          {/* Brand Logo */}
          <div className="h-16 px-5 flex items-center gap-2.5 border-b border-outline-variant">
            <span className="material-symbols-outlined text-primary text-2xl">radar</span>
            <span className="font-display font-semibold text-lg tracking-tight text-on-surface">
              WorkRadar
            </span>
          </div>

          {/* Primary Navigation */}
          <nav className="p-3 space-y-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-secondary-container text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`
              }
            >
              <span className="material-symbols-outlined text-[20px]">dashboard</span>
              <span>Dashboard</span>
            </NavLink>

            <NavLink
              to="/priority-feed"
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-secondary-container text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[20px]">bolt</span>
                <span>Priority Feed</span>
              </span>
              <span className="font-mono-num text-xs px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface">
                {isErrorMode ? '—' : counts.priorityFeed}
              </span>
            </NavLink>

            <NavLink
              to="/search"
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-secondary-container text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`
              }
            >
              <span className="material-symbols-outlined text-[20px]">search</span>
              <span>Search</span>
            </NavLink>
          </nav>

          {/* Connected Sources with Live Counts */}
          <div className="px-4 pt-4 pb-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mb-2">
              Connected Sources
            </p>
            <ul className="space-y-1.5 text-xs text-on-surface-variant">
              <li className="flex items-center justify-between py-1">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  Slack
                </span>
                <span className="font-mono-num text-on-surface">{counts.slack}</span>
              </li>
              <li className="flex items-center justify-between py-1">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  Jira
                </span>
                <span className="font-mono-num text-on-surface">{counts.jira}</span>
              </li>
              <li className="flex items-center justify-between py-1">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  GitHub
                </span>
                <span className="font-mono-num text-on-surface">{counts.github}</span>
              </li>
              <li className="flex items-center justify-between py-1">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  Emails
                </span>
                <span className="font-mono-num text-on-surface">{counts.emails}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Priya Nair Profile + Reset demo at Bottom */}
        <div className="p-3 border-t border-outline-variant space-y-2">
          <div className="flex items-center gap-3 px-2 py-1.5 rounded-lg">
            <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center text-xs font-semibold shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-on-surface truncate">{manager.name}</p>
              <p className="text-xs text-on-surface-variant truncate">{manager.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetDemo}
            className="w-full text-left px-2 py-1 text-xs font-medium text-on-surface-variant hover:text-primary hover:underline cursor-pointer"
          >
            Reset demo
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 px-6 border-b border-outline-variant bg-surface-container-lowest flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-display font-semibold text-base text-on-surface">
              {rawData.team.team_name}
            </span>
            <span className="text-outline-variant">•</span>
            <span className="text-sm text-on-surface-variant">
              {counts.engineers} engineers
            </span>
            <span className="text-outline-variant">•</span>
            <span className="text-sm text-on-surface-variant">
              {formatDemoDate(getDemoDay())}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-attention-container text-on-attention-container">
              Demo data
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="scenario-select" className="text-xs font-semibold text-on-surface-variant">
              Scenario:
            </label>
            <select
              id="scenario-select"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as ScenarioId)}
              className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-sm font-medium text-on-surface focus:outline-none focus:border-primary"
            >
              {(Object.keys(SCENARIO_LABELS) as ScenarioId[]).map((id) => (
                <option key={id} value={id}>
                  {SCENARIO_LABELS[id]}
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Route Content */}
        <main className="flex-1 p-6 max-w-[1280px] w-full mx-auto">
          {isErrorMode ? <ErrorState onRetry={handleRetry} /> : <Outlet />}
        </main>
      </div>

      {/* Dismissed / Undo Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-on-surface text-surface text-sm shadow-lg"
        >
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={toast.undo}
              className="font-semibold text-on-primary-container hover:underline cursor-pointer"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            aria-label="Close notification"
            onClick={dismissToast}
            className="text-surface/70 hover:text-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}
    </div>
  );
};
