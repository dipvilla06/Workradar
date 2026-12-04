import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import { canonicalKey } from '../context/triageStore';
import { getDemoDay } from '../data/demoDate';
import {
  buildBriefItemIndex,
  buildFallbackSummary,
  buildSummaryCacheKey,
  getSummarySlotKey,
  loadSummaryCache,
  saveSummaryCacheEntry,
  validateAiSummary,
  type DailySummaryCacheEntry,
  type SummaryApiResponse,
} from '../data/dailySummary';
import type { DailyBrief } from '../data/types';

export const DailySummaryCard: React.FC = () => {
  const { scenario, brief, rawData, isItemActive, isPersonNotBlocked, triage } = useScenario();
  const demoDate = getDemoDay();

  const activeBrief = useMemo<DailyBrief>(
    () => ({
      ...brief,
      top_work: brief.top_work.filter((i) => isItemActive(i.id, i.evidence)),
      needs_attention: brief.needs_attention.filter((i) => isItemActive(i.id, i.evidence)),
      blocked: brief.blocked.filter(
        (b) => !isPersonNotBlocked(b.id) && isItemActive(b.id, b.evidence)
      ),
      what_happened: brief.what_happened.filter((w) => isItemActive(w.id, w.evidence)),
      priority_feed: brief.priority_feed.filter((p) => isItemActive(p.id, p.evidence)),
    }),
    [brief, isItemActive, isPersonNotBlocked]
  );

  const excludedIds = useMemo(() => {
    const excluded = new Set<string>();
    const allItems = [
      ...brief.top_work,
      ...brief.needs_attention,
      ...brief.what_happened,
      ...brief.priority_feed,
    ];
    for (const item of allItems) {
      if (!isItemActive(item.id, item.evidence)) {
        excluded.add(item.id);
        excluded.add(canonicalKey(item.id, item.evidence));
      }
    }
    for (const b of brief.blocked) {
      if (isPersonNotBlocked(b.id) || !isItemActive(b.id, b.evidence)) {
        excluded.add(b.id);
        excluded.add(canonicalKey(b.id, b.evidence));
      }
    }
    return Array.from(excluded);
  }, [brief, isItemActive, isPersonNotBlocked]);

  const activeIds = useMemo(
    () => [
      ...activeBrief.top_work.map((i) => i.id),
      ...activeBrief.needs_attention.map((i) => i.id),
      ...activeBrief.blocked.map((b) => b.id),
      ...activeBrief.what_happened.map((w) => w.id),
    ],
    [activeBrief]
  );

  const knownPeople = useMemo(
    () => [
      rawData.team.manager.name,
      ...rawData.team.engineers.map((e) => e.name),
      ...rawData.team.non_team_stakeholders.map((s) => s.name),
    ],
    [rawData.team]
  );

  const itemIndex = useMemo(() => buildBriefItemIndex(brief), [brief]);
  const currentCacheKey = useMemo(
    () => buildSummaryCacheKey(scenario, demoDate, activeIds),
    [scenario, demoDate, activeIds]
  );
  const slotKey = getSummarySlotKey(scenario, demoDate);

  const [entry, setEntry] = useState<DailySummaryCacheEntry | null>(() => {
    const cached = loadSummaryCache()[slotKey];
    return cached ?? null;
  });
  const [loading, setLoading] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const cooldownTimerRef = useRef<number | null>(null);
  const [, setCooldownTick] = useState(0);

  const fetchAndStoreSummary = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const res = await fetch('/api/daily-summary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            scenario,
            demoDate,
            excludedIds,
          }),
        });

        let nextEntry: DailySummaryCacheEntry | null = null;
        if (res.ok) {
          const data = (await res.json()) as SummaryApiResponse;
          if (!data.fallback && data.source === 'ai' && data.summary) {
            const validated = validateAiSummary(data.summary, activeBrief, knownPeople);
            if (validated) {
              nextEntry = {
                cacheKey: currentCacheKey,
                source: 'ai',
                summary: validated,
                generatedAt: Date.now(),
              };
            }
          }
        }

        if (!nextEntry) {
          nextEntry = {
            cacheKey: currentCacheKey,
            source: 'fallback',
            summary: buildFallbackSummary(activeBrief),
            generatedAt: Date.now(),
          };
        }

        saveSummaryCacheEntry(slotKey, nextEntry);
        setEntry(nextEntry);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const fallbackEntry: DailySummaryCacheEntry = {
          cacheKey: currentCacheKey,
          source: 'fallback',
          summary: buildFallbackSummary(activeBrief),
          generatedAt: Date.now(),
        };
        saveSummaryCacheEntry(slotKey, fallbackEntry);
        setEntry(fallbackEntry);
      } finally {
        setLoading(false);
      }
    },
    [scenario, demoDate, excludedIds, activeBrief, knownPeople, currentCacheKey, slotKey]
  );

  // On scenario/date/reset change: use cached entry if present (even if stale!),
  // only call the API when no cached entry exists for this (scenario, demoDate) slot.
  useEffect(() => {
    const cached = loadSummaryCache()[slotKey];
    if (cached) {
      setEntry(cached);
      return;
    }

    const controller = new AbortController();
    void fetchAndStoreSummary(controller.signal);
    return () => controller.abort();
  }, [slotKey, triage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current);
    };
  }, []);

  const handleRegenerate = () => {
    if (loading || Date.now() < cooldownUntil) return;
    const nextCooldown = Date.now() + 3000;
    setCooldownUntil(nextCooldown);
    if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = window.setTimeout(() => {
      setCooldownTick((t) => t + 1);
    }, 3050);
    void fetchAndStoreSummary();
  };

  const isStale = entry !== null && entry.cacheKey !== currentCacheKey;
  const isCooldown = Date.now() < cooldownUntil;
  const displaySummary = entry?.summary ?? buildFallbackSummary(activeBrief);
  const isAi = entry?.source === 'ai';

  const renderCitations = (itemIds: string[]) => (
    <span className="inline-flex flex-wrap items-center gap-1 ml-1.5 align-baseline">
      {itemIds.map((id) => {
        const meta = itemIndex.get(id);
        const label = meta?.sourceLabel ?? id;
        return (
          <Link
            key={id}
            to={`/item/${encodeURIComponent(id)}`}
            title={meta?.title ?? id}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-outline-variant bg-surface-container-low font-mono-num text-[11px] font-medium text-primary hover:border-primary hover:bg-secondary-container transition-colors duration-150"
          >
            {label}
          </Link>
        );
      })}
    </span>
  );

  return (
    <section
      aria-label="Your day in brief"
      className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-3.5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="material-symbols-outlined text-[20px] text-primary">auto_awesome</span>
          <h1 className="font-display text-[18px] font-semibold text-on-surface">
            Your day in brief
          </h1>
          {isAi ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-secondary-container text-primary">
              AI-generated
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container text-on-surface-variant">
              Standard summary (AI unavailable)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isStale && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-attention">
              <span className="material-symbols-outlined text-[15px]">info</span>
              <span>Summary may be out of date.</span>
            </span>
          )}
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={loading || isCooldown}
            title="Regenerate summary for current active items"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">refresh</span>
            <span>{loading ? 'Generating...' : 'Regenerate'}</span>
          </button>
        </div>
      </header>

      {displaySummary.sentences.length === 0 ? (
        <p className="text-sm text-on-surface-variant">
          All items in this scenario have been triaged. No active summary items remain.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="text-[14px] leading-[22px] text-on-surface space-y-1.5">
            {displaySummary.sentences.map((s, idx) => (
              <p key={idx}>
                <span>{s.text}</span>
                {renderCitations(s.itemIds)}
              </p>
            ))}
          </div>

          {displaySummary.bullets.length > 0 && (
            <div className="pt-2 border-t border-outline-variant/50 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Start with
              </p>
              <ul className="space-y-1.5">
                {displaySummary.bullets.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[14px] leading-[21px] text-on-surface">
                    <span className="text-primary font-semibold mt-0.5">•</span>
                    <div>
                      <span>{b.text}</span>
                      {renderCitations(b.itemIds)}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
