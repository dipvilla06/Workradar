import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ScenarioRawData } from '../data/DataSource';
import { MockDataSource } from '../data/MockDataSource';
import { FixtureBriefProvider } from '../data/FixtureBriefProvider';
import { RuleBasedBriefProvider } from '../data/RuleBasedBriefProvider';
import type { DailyBrief, EvidenceRef, ScenarioId } from '../data/types';

const SCENARIO_STORAGE_KEY = 'workradar:scenario';
const TRIAGE_STORAGE_KEY = 'workradar:triage:v1';
const VALID_SCENARIOS: ScenarioId[] = ['release-week', 'incident-day', 'quiet-day'];

function getInitialScenario(): ScenarioId {
  const saved = localStorage.getItem(SCENARIO_STORAGE_KEY) as ScenarioId | null;
  return saved && VALID_SCENARIOS.includes(saved) ? saved : 'release-week';
}

export type FeedbackVote = 'up' | 'down';

export interface ScenarioTriageState {
  dismissed: string[];
  notBlocked: string[];
  feedback: Record<string, FeedbackVote>;
}

type AllTriageState = Partial<Record<ScenarioId, ScenarioTriageState>>;

const EMPTY_TRIAGE: ScenarioTriageState = {
  dismissed: [],
  notBlocked: [],
  feedback: {},
};

function loadTriageState(): AllTriageState {
  try {
    const raw = localStorage.getItem(TRIAGE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AllTriageState) : {};
  } catch {
    return {};
  }
}

export interface ComputedCounts {
  topWork: number;
  needsAttention: number;
  blocked: number;
  whatHappened: number;
  priorityFeed: number;
  slack: number;
  jira: number;
  github: number;
  emails: number;
  engineers: number;
}

export interface ToastMessage {
  text: string;
  undo?: () => void;
}

interface ScenarioContextValue {
  scenario: ScenarioId;
  setScenario: (next: ScenarioId) => void;
  rawData: ScenarioRawData;
  brief: DailyBrief;
  counts: ComputedCounts;
  triage: ScenarioTriageState;
  isItemDismissed: (id: string, evidence?: EvidenceRef[]) => boolean;
  isPersonNotBlocked: (id: string) => boolean;
  getFeedback: (id: string) => FeedbackVote | undefined;
  dismissItem: (id: string, evidence?: EvidenceRef[], label?: string) => void;
  markNotBlocked: (id: string, personName: string) => void;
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

function evidenceKey(ev?: EvidenceRef[]): string | null {
  if (!ev || ev.length === 0) return null;
  return `${ev[0].type}:${ev[0].id}`;
}

export const ScenarioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [scenario, setScenarioState] = useState<ScenarioId>(getInitialScenario);
  const [allTriage, setAllTriage] = useState<AllTriageState>(loadTriageState);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    localStorage.setItem(TRIAGE_STORAGE_KEY, JSON.stringify(allTriage));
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
    (id: string, evidence?: EvidenceRef[]) => {
      if (triage.dismissed.includes(id)) return true;
      const ek = evidenceKey(evidence);
      return ek ? triage.dismissed.includes(ek) : false;
    },
    [triage.dismissed]
  );

  const isPersonNotBlocked = useCallback(
    (id: string) => triage.notBlocked.includes(id),
    [triage.notBlocked]
  );

  const getFeedback = useCallback(
    (id: string) => triage.feedback[id],
    [triage.feedback]
  );

  const dismissItem = useCallback(
    (id: string, evidence?: EvidenceRef[], label?: string) => {
      const ek = evidenceKey(evidence);
      const keysToAdd = ek ? [id, ek] : [id];
      updateScenarioTriage((prev) => ({
        ...prev,
        dismissed: Array.from(new Set([...prev.dismissed, ...keysToAdd])),
      }));
      setToast({
        text: label ? `Dismissed "${label}".` : 'Dismissed.',
        undo: () => {
          updateScenarioTriage((prev) => ({
            ...prev,
            dismissed: prev.dismissed.filter((k) => !keysToAdd.includes(k)),
          }));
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
    localStorage.removeItem(TRIAGE_STORAGE_KEY);
    setToast({ text: 'Demo triage state reset.' });
  }, []);

  const value = useMemo<ScenarioContextValue>(() => {
    const rawData = dataSource.getScenarioData(scenario);
    const brief = getActiveBriefProvider().getBrief(scenario);

    const activeTopWork = brief.top_work.filter((i) => !isItemDismissed(i.id, i.evidence));
    const activeAttention = brief.needs_attention.filter((i) => !isItemDismissed(i.id, i.evidence));
    const activeBlocked = brief.blocked.filter((b) => !isPersonNotBlocked(b.id));
    const activeFeed = brief.priority_feed.filter((i) => !isItemDismissed(i.id, i.evidence));

    const counts: ComputedCounts = {
      topWork: activeTopWork.length,
      needsAttention: activeAttention.length,
      blocked: activeBlocked.length,
      whatHappened: brief.what_happened.length,
      priorityFeed: activeFeed.length,
      slack: rawData.slack.length,
      jira: rawData.jira.length,
      github: rawData.github.length,
      emails: rawData.emails.length,
      engineers: rawData.team.engineers.length,
    };

    return {
      scenario,
      setScenario,
      rawData,
      brief,
      counts,
      triage,
      isItemDismissed,
      isPersonNotBlocked,
      getFeedback,
      dismissItem,
      markNotBlocked,
      toggleFeedback,
      resetDemo,
      toast,
      dismissToast: () => setToast(null),
    };
  }, [
    scenario,
    setScenario,
    triage,
    isItemDismissed,
    isPersonNotBlocked,
    getFeedback,
    dismissItem,
    markNotBlocked,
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
