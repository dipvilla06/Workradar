import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ScenarioRawData } from '../data/DataSource';
import { MockDataSource } from '../data/MockDataSource';
import { FixtureBriefProvider } from '../data/FixtureBriefProvider';
import { RuleBasedBriefProvider } from '../data/RuleBasedBriefProvider';
import { formatSnoozeReturnTime } from '../data/demoDate';
import { clearSummaryCache } from '../data/dailySummary';
import type { DailyBrief, EvidenceRef, ScenarioId, TeamMember } from '../data/types';
import {
  assignInTriage,
  clearTriageStorage,
  computeScenarioCounts,
  computeSnoozeUntil,
  dismissInTriage,
  EMPTY_TRIAGE,
  getAssigneeFromTriage,
  getSnoozedUntilFromTriage,
  isDismissedInTriage,
  isDoneInTriage,
  isItemActiveInTriage,
  isSnoozedInTriage,
  loadTriageState,
  markDoneInTriage,
  pruneExpiredSnoozes,
  reopenInTriage,
  saveTriageState,
  snoozeInTriage,
  unassignInTriage,
  undismissInTriage,
  unsnoozeInTriage,
  type AllTriageState,
  type ComputedCounts,
  type FeedbackVote,
  type ScenarioTriageState,
  type SnoozePreset,
} from './triageStore';

export type { ComputedCounts, FeedbackVote, ScenarioTriageState, SnoozePreset };

const SCENARIO_STORAGE_KEY = 'workradar:scenario';
const VALID_SCENARIOS: ScenarioId[] = ['release-week', 'incident-day', 'quiet-day'];

function getInitialScenario(): ScenarioId {
  const saved = localStorage.getItem(SCENARIO_STORAGE_KEY) as ScenarioId | null;
  return saved && VALID_SCENARIOS.includes(saved) ? saved : 'release-week';
}

export interface ToastMessage {
  text: string;
  undo?: () => void;
}

interface ScenarioContextValue {
  scenario: ScenarioId;
  setScenario: (next: ScenarioId) => void;
  rawData: ScenarioRawData;
  teamMembers: TeamMember[];
  brief: DailyBrief;
  counts: ComputedCounts;
  triage: ScenarioTriageState;
  nowMs: number;
  isItemDismissed: (id: string, evidence?: EvidenceRef[]) => boolean;
  isPersonNotBlocked: (id: string) => boolean;
  getAssignee: (id: string, evidence?: EvidenceRef[]) => string | undefined;
  isItemDone: (id: string, evidence?: EvidenceRef[]) => boolean;
  getSnoozedUntil: (id: string, evidence?: EvidenceRef[]) => number | undefined;
  isItemSnoozed: (id: string, evidence?: EvidenceRef[]) => boolean;
  isItemActive: (id: string, evidence?: EvidenceRef[]) => boolean;
  getFeedback: (id: string) => FeedbackVote | undefined;
  dismissItem: (id: string, evidence?: EvidenceRef[], label?: string) => void;
  markNotBlocked: (id: string, personName: string) => void;
  assignItem: (id: string, assigneeName: string, evidence?: EvidenceRef[], label?: string) => void;
  unassignItem: (id: string, evidence?: EvidenceRef[], label?: string) => void;
  markDone: (id: string, evidence?: EvidenceRef[], label?: string, isBlocker?: boolean) => void;
  reopenItem: (id: string, evidence?: EvidenceRef[], label?: string) => void;
  snoozeItem: (id: string, preset: SnoozePreset, evidence?: EvidenceRef[], label?: string) => void;
  unsnoozeItem: (id: string, evidence?: EvidenceRef[], label?: string) => void;
  toggleFeedback: (id: string, vote: FeedbackVote) => void;
  resetDemo: () => void;
  toast: ToastMessage | null;
  dismissToast: () => void;
}

const ScenarioContext = createContext<ScenarioContextValue | null>(null);

const dataSource = new MockDataSource();
const fixtureBriefProvider = new FixtureBriefProvider();
const ruleBriefProvider = new RuleBasedBriefProvider(dataSource);

function getActiveBriefProvider() {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('provider') === 'rules') {
      return ruleBriefProvider;
    }
  }
  return fixtureBriefProvider;
}

export const ScenarioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [scenario, setScenarioState] = useState<ScenarioId>(getInitialScenario);
  const [allTriage, setAllTriage] = useState<AllTriageState>(() => loadTriageState());
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    saveTriageState(allTriage);
  }, [allTriage]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const setScenario = useCallback((next: ScenarioId) => {
    localStorage.setItem(SCENARIO_STORAGE_KEY, next);
    setScenarioState(next);
    setToast(null);
  }, []);

  const triage = allTriage[scenario] ?? EMPTY_TRIAGE;

  // Automatically wake snoozed items when their snooze timestamp passes
  useEffect(() => {
    const entries = Object.values(triage.snoozed);
    if (entries.length === 0) return;

    const now = Date.now();
    const earliest = Math.min(...entries);
    if (earliest <= now) {
      setNowMs(now);
      setAllTriage((prev) => {
        const current = prev[scenario] ?? EMPTY_TRIAGE;
        const pruned = pruneExpiredSnoozes(current, now);
        return pruned === current ? prev : { ...prev, [scenario]: pruned };
      });
      return;
    }

    const delay = Math.min(earliest - now + 50, 60_000);
    const timer = window.setTimeout(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);
      setAllTriage((prev) => {
        const current = prev[scenario] ?? EMPTY_TRIAGE;
        const pruned = pruneExpiredSnoozes(current, tickNow);
        return pruned === current ? prev : { ...prev, [scenario]: pruned };
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [triage.snoozed, scenario, nowMs]);

  const updateScenarioTriage = useCallback(
    (updater: (prev: ScenarioTriageState) => ScenarioTriageState) => {
      setAllTriage((prev) => {
        const current = prev[scenario] ?? EMPTY_TRIAGE;
        return { ...prev, [scenario]: updater(current) };
      });
    },
    [scenario]
  );

  const isItemDismissed = useCallback(
    (id: string, evidence?: EvidenceRef[]) => isDismissedInTriage(triage, id, evidence),
    [triage]
  );

  const isPersonNotBlocked = useCallback(
    (id: string) => triage.notBlocked.includes(id),
    [triage.notBlocked]
  );

  const getAssignee = useCallback(
    (id: string, evidence?: EvidenceRef[]) => getAssigneeFromTriage(triage, id, evidence),
    [triage]
  );

  const isItemDone = useCallback(
    (id: string, evidence?: EvidenceRef[]) => isDoneInTriage(triage, id, evidence),
    [triage]
  );

  const getSnoozedUntil = useCallback(
    (id: string, evidence?: EvidenceRef[]) => getSnoozedUntilFromTriage(triage, id, evidence, nowMs),
    [triage, nowMs]
  );

  const isItemSnoozed = useCallback(
    (id: string, evidence?: EvidenceRef[]) => isSnoozedInTriage(triage, id, evidence, nowMs),
    [triage, nowMs]
  );

  const isItemActive = useCallback(
    (id: string, evidence?: EvidenceRef[]) => isItemActiveInTriage(triage, id, evidence, nowMs),
    [triage, nowMs]
  );

  const getFeedback = useCallback(
    (id: string) => triage.feedback[id],
    [triage.feedback]
  );

  const dismissItem = useCallback(
    (id: string, evidence?: EvidenceRef[], label?: string) => {
      updateScenarioTriage((prev) => dismissInTriage(prev, id, evidence));
      setToast({
        text: label ? `Dismissed "${label}".` : 'Dismissed.',
        undo: () => {
          updateScenarioTriage((prev) => undismissInTriage(prev, id, evidence));
          setToast(null);
        },
      });
    },
    [updateScenarioTriage]
  );

  const markNotBlocked = useCallback(
    (id: string, personName: string) => {
      updateScenarioTriage((prev) => ({
        ...prev,
        notBlocked: Array.from(new Set([...prev.notBlocked, id])),
      }));
      setToast({
        text: `Marked ${personName} as not actually blocked.`,
        undo: () => {
          updateScenarioTriage((prev) => ({
            ...prev,
            notBlocked: prev.notBlocked.filter((k) => k !== id),
          }));
          setToast(null);
        },
      });
    },
    [updateScenarioTriage]
  );

  const assignItem = useCallback(
    (id: string, assigneeName: string, evidence?: EvidenceRef[], label?: string) => {
      const previousAssignee = getAssigneeFromTriage(triage, id, evidence);
      updateScenarioTriage((prev) => assignInTriage(prev, id, assigneeName, evidence));
      setToast({
        text: label
          ? `Assigned "${label}" to ${assigneeName}.`
          : `Assigned to ${assigneeName}.`,
        undo: () => {
          updateScenarioTriage((prev) =>
            previousAssignee
              ? assignInTriage(prev, id, previousAssignee, evidence)
              : unassignInTriage(prev, id, evidence)
          );
          setToast(null);
        },
      });
    },
    [triage, updateScenarioTriage]
  );

  const unassignItem = useCallback(
    (id: string, evidence?: EvidenceRef[], label?: string) => {
      const previousAssignee = getAssigneeFromTriage(triage, id, evidence);
      updateScenarioTriage((prev) => unassignInTriage(prev, id, evidence));
      if (previousAssignee) {
        setToast({
          text: label ? `Unassigned "${label}".` : 'Unassigned.',
          undo: () => {
            updateScenarioTriage((prev) => assignInTriage(prev, id, previousAssignee, evidence));
            setToast(null);
          },
        });
      }
    },
    [triage, updateScenarioTriage]
  );

  const markDone = useCallback(
    (id: string, evidence?: EvidenceRef[], label?: string, isBlocker?: boolean) => {
      updateScenarioTriage((prev) => markDoneInTriage(prev, id, evidence));
      setToast({
        text: isBlocker
          ? label
            ? `Marked done (${label} blocker resolved).`
            : 'Marked done.'
          : 'Marked done.',
        undo: () => {
          updateScenarioTriage((prev) => reopenInTriage(prev, id, evidence));
          setToast(null);
        },
      });
    },
    [updateScenarioTriage]
  );

  const reopenItem = useCallback(
    (id: string, evidence?: EvidenceRef[], label?: string) => {
      updateScenarioTriage((prev) => reopenInTriage(prev, id, evidence));
      setToast({
        text: label ? `Reopened "${label}".` : 'Reopened.',
      });
    },
    [updateScenarioTriage]
  );

  const snoozeItem = useCallback(
    (id: string, preset: SnoozePreset, evidence?: EvidenceRef[], label?: string) => {
      const untilMs = computeSnoozeUntil(preset, Date.now());
      setNowMs(Date.now());
      updateScenarioTriage((prev) => snoozeInTriage(prev, id, untilMs, evidence));
      const formatted = formatSnoozeReturnTime(untilMs);
      setToast({
        text: label
          ? `Snoozed "${label}" until ${formatted}.`
          : `Snoozed until ${formatted}.`,
        undo: () => {
          updateScenarioTriage((prev) => unsnoozeInTriage(prev, id, evidence));
          setToast(null);
        },
      });
    },
    [updateScenarioTriage]
  );

  const unsnoozeItem = useCallback(
    (id: string, evidence?: EvidenceRef[], label?: string) => {
      updateScenarioTriage((prev) => unsnoozeInTriage(prev, id, evidence));
      setToast({
        text: label ? `Unsnoozed "${label}".` : 'Unsnoozed.',
      });
    },
    [updateScenarioTriage]
  );

  const toggleFeedback = useCallback(
    (id: string, vote: FeedbackVote) => {
      updateScenarioTriage((prev) => {
        const nextFeedback = { ...prev.feedback };
        if (nextFeedback[id] === vote) {
          delete nextFeedback[id];
        } else {
          nextFeedback[id] = vote;
        }
        return { ...prev, feedback: nextFeedback };
      });
    },
    [updateScenarioTriage]
  );

  const resetDemo = useCallback(() => {
    setAllTriage({});
    clearTriageStorage();
    clearSummaryCache();
    setToast({ text: 'Demo triage state reset.' });
  }, []);

  const value = useMemo<ScenarioContextValue>(() => {
    const rawData = dataSource.getScenarioData(scenario);
    const brief = getActiveBriefProvider().getBrief(scenario);
    const teamMembers: TeamMember[] = [rawData.team.manager, ...rawData.team.engineers];
    const counts = computeScenarioCounts(rawData, brief, triage, nowMs);

    return {
      scenario,
      setScenario,
      rawData,
      teamMembers,
      brief,
      counts,
      triage,
      nowMs,
      isItemDismissed,
      isPersonNotBlocked,
      getAssignee,
      isItemDone,
      getSnoozedUntil,
      isItemSnoozed,
      isItemActive,
      getFeedback,
      dismissItem,
      markNotBlocked,
      assignItem,
      unassignItem,
      markDone,
      reopenItem,
      snoozeItem,
      unsnoozeItem,
      toggleFeedback,
      resetDemo,
      toast,
      dismissToast: () => setToast(null),
    };
  }, [
    scenario,
    setScenario,
    triage,
    nowMs,
    isItemDismissed,
    isPersonNotBlocked,
    getAssignee,
    isItemDone,
    getSnoozedUntil,
    isItemSnoozed,
    isItemActive,
    getFeedback,
    dismissItem,
    markNotBlocked,
    assignItem,
    unassignItem,
    markDone,
    reopenItem,
    snoozeItem,
    unsnoozeItem,
    toggleFeedback,
    resetDemo,
    toast,
  ]);

  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>;
};

export function useScenario(): ScenarioContextValue {
  const ctx = useContext(ScenarioContext);
  if (!ctx) throw new Error('useScenario must be used inside ScenarioProvider');
  return ctx;
}
