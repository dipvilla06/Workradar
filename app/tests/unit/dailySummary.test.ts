import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildServerActiveBrief,
  DAILY_REQUEST_CAP,
  handleDailySummaryRequest,
  MAX_BODY_BYTES,
  parseAndValidateSummaryRequest,
  RATE_LIMIT_MAX_PER_IP,
  resetServerLimitsForTests,
} from '../../api/_summaryCore';
import {
  buildFallbackSummary,
  buildSummaryCacheKey,
  clearSummaryCache,
  getSummarySlotKey,
  loadSummaryCache,
  saveSummaryCacheEntry,
  validateAiSummary,
} from '../../src/data/dailySummary';
import { FixtureBriefProvider } from '../../src/data/FixtureBriefProvider';
import { MockDataSource } from '../../src/data/MockDataSource';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('Daily Summary: Grounding Validator, Fallback, and Cache', () => {
  const ds = new MockDataSource();
  const bp = new FixtureBriefProvider();
  const rawData = ds.getScenarioData('release-week');
  const brief = bp.getBrief('release-week');
  const knownPeople = [
    rawData.team.manager.name,
    ...rawData.team.engineers.map((e) => e.name),
    ...rawData.team.non_team_stakeholders.map((s) => s.name),
  ];

  it('strips sentences and bullets with invalid or missing itemIds', () => {
    const validated = validateAiSummary(
      {
        sentences: [
          { text: 'Payments API PR #482 is the top priority today.', itemIds: ['rw-tw-1'] },
          { text: 'Hallucinated sentence with no ID.', itemIds: [] },
          { text: 'Fake item ID sentence.', itemIds: ['nonexistent-999'] },
        ],
        bullets: [
          { text: 'Review Payments API PR #482.', itemIds: ['rw-tw-1'] },
          { text: 'Uncited bullet.', itemIds: ['bad-id'] },
        ],
      },
      brief,
      knownPeople
    );

    expect(validated).not.toBeNull();
    expect(validated!.sentences).toHaveLength(1);
    expect(validated!.sentences[0].itemIds).toEqual(['rw-tw-1']);
    expect(validated!.bullets).toHaveLength(1);
  });

  it('strips sentences naming a person, ticket, or PR number not in cited items', () => {
    const validated = validateAiSummary(
      {
        sentences: [
          // Valid: Maya Chen and PR #482 are in rw-tw-1
          { text: 'Maya Chen opened Payments API PR #482.', itemIds: ['rw-tw-1'] },
          // Ungrounded person: Devon Brooks is NOT in rw-tw-1
          { text: 'Devon Brooks is working on Payments API PR #482.', itemIds: ['rw-tw-1'] },
          // Ungrounded ticket: PLAT-814 is NOT in rw-tw-1
          { text: 'Check PLAT-814 for Payments API PR #482.', itemIds: ['rw-tw-1'] },
          // Ungrounded PR number: PR #495 is NOT in rw-tw-1
          { text: 'PR #495 is blocking Payments API.', itemIds: ['rw-tw-1'] },
        ],
        bullets: [
          { text: 'Help Devon Brooks with SEC-209.', itemIds: ['rw-blk-1'] },
          { text: 'Ask Hannah Lin about PR #482.', itemIds: ['rw-blk-2'] }, // PR #482 not in rw-blk-2
        ],
      },
      brief,
      knownPeople
    );

    expect(validated).not.toBeNull();
    expect(validated!.sentences).toHaveLength(1);
    expect(validated!.sentences[0].text).toContain('Maya Chen');
    expect(validated!.bullets).toHaveLength(1);
    expect(validated!.bullets[0].text).toContain('Devon Brooks');
  });

  it('builds a grounded template fallback summary', () => {
    const fallback = buildFallbackSummary(brief);
    expect(fallback.sentences.length).toBeGreaterThanOrEqual(3);
    expect(fallback.bullets.length).toBe(3);
    for (const s of [...fallback.sentences, ...fallback.bullets]) {
      expect(s.itemIds.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('computes cache keys and detects staleness when active items change', () => {
    const storage = createMemoryStorage();
    const slot = getSummarySlotKey('release-week', '2026-12-02');
    const keyBefore = buildSummaryCacheKey('release-week', '2026-12-02', ['rw-tw-1', 'rw-tw-2']);
    const keyAfter = buildSummaryCacheKey('release-week', '2026-12-02', ['rw-tw-2']);

    expect(keyBefore).not.toBe(keyAfter);

    saveSummaryCacheEntry(
      slot,
      {
        cacheKey: keyBefore,
        source: 'fallback',
        summary: buildFallbackSummary(brief),
        generatedAt: Date.now(),
      },
      storage
    );

    const loaded = loadSummaryCache(storage);
    expect(loaded[slot]?.cacheKey).toBe(keyBefore);
    expect(loaded[slot]?.cacheKey !== keyAfter).toBe(true);

    clearSummaryCache(storage);
    expect(loadSummaryCache(storage)).toEqual({});
  });
});

describe('Server /api/daily-summary Request Validation & Safeguards', () => {
  beforeEach(() => {
    resetServerLimitsForTests();
  });

  it('rejects unknown scenario, malformed JSON, invalid excludedIds, and oversized bodies', () => {
    const unknownScen = parseAndValidateSummaryRequest(
      JSON.stringify({ scenario: 'unknown-scen', demoDate: '2026-12-02' })
    );
    expect(unknownScen).toEqual({ ok: false, status: 400, error: 'Unknown or invalid scenario' });

    const badJson = parseAndValidateSummaryRequest('{not-valid-json');
    expect(badJson).toEqual({ ok: false, status: 400, error: 'Malformed JSON body' });

    const badExcluded = parseAndValidateSummaryRequest(
      JSON.stringify({ scenario: 'release-week', demoDate: '2026-12-02', excludedIds: ['bad id with spaces!'] })
    );
    expect(badExcluded).toEqual({ ok: false, status: 400, error: 'Invalid excludedIds entry' });

    const oversized = parseAndValidateSummaryRequest('{"a":1}', MAX_BODY_BYTES + 1);
    expect(oversized).toEqual({ ok: false, status: 413, error: 'Request body too large' });
  });

  it('excludes items on the server and returns fallback when disabled or key is missing', async () => {
    const active = buildServerActiveBrief('release-week', '2026-12-02', ['rw-tw-1']);
    expect(active.top_work.some((i) => i.id === 'rw-tw-1')).toBe(false);

    const body = JSON.stringify({ scenario: 'release-week', demoDate: '2026-12-02', excludedIds: [] });

    const disabledRes = await handleDailySummaryRequest(body, Buffer.byteLength(body), {
      env: { AI_SUMMARY_ENABLED: 'false', GEMINI_API_KEY: 'test-key' },
    });
    expect(disabledRes.status).toBe(200);
    expect(disabledRes.body).toEqual({ fallback: true, reason: 'disabled' });

    const missingKeyRes = await handleDailySummaryRequest(body, Buffer.byteLength(body), {
      env: { AI_SUMMARY_ENABLED: 'true', GEMINI_API_KEY: '' },
    });
    expect(missingKeyRes.status).toBe(200);
    expect(missingKeyRes.body).toEqual({ fallback: true, reason: 'missing_key' });
  });

  it('calls Gemini API with server-built brief and enforces rate limit and daily cap', async () => {
    const body = JSON.stringify({ scenario: 'release-week', demoDate: '2026-12-02', excludedIds: [] });
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    sentences: [
                      { text: 'Payments API PR #482 is top priority.', itemIds: ['rw-tw-1'] },
                    ],
                    bullets: [
                      { text: 'Review PR #482 with Maya Chen.', itemIds: ['rw-tw-1'] },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const okRes = await handleDailySummaryRequest(body, Buffer.byteLength(body), {
      env: { AI_SUMMARY_ENABLED: 'true', GEMINI_API_KEY: 'fake-test-key' },
      clientIp: '1.2.3.4',
      nowMs: 1_700_000_000_000,
      fetchImpl: mockFetch,
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body).toMatchObject({ fallback: false, source: 'ai' });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Exhaust per-IP rate limit
    for (let i = 1; i < RATE_LIMIT_MAX_PER_IP; i++) {
      await handleDailySummaryRequest(body, Buffer.byteLength(body), {
        env: { AI_SUMMARY_ENABLED: 'true', GEMINI_API_KEY: 'fake-test-key' },
        clientIp: '1.2.3.4',
        nowMs: 1_700_000_000_000 + i,
        fetchImpl: mockFetch,
      });
    }
    const rateLimited = await handleDailySummaryRequest(body, Buffer.byteLength(body), {
      env: { AI_SUMMARY_ENABLED: 'true', GEMINI_API_KEY: 'fake-test-key' },
      clientIp: '1.2.3.4',
      nowMs: 1_700_000_000_100,
      fetchImpl: mockFetch,
    });
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.body).toEqual({ fallback: true, reason: 'rate_limited' });

    // Exhaust daily cap across different IPs
    resetServerLimitsForTests();
    for (let i = 0; i < DAILY_REQUEST_CAP; i++) {
      await handleDailySummaryRequest(body, Buffer.byteLength(body), {
        env: { AI_SUMMARY_ENABLED: 'true', GEMINI_API_KEY: 'fake-test-key' },
        clientIp: `10.0.0.${i}`,
        nowMs: 1_700_000_000_000,
        fetchImpl: mockFetch,
      });
    }
    const capped = await handleDailySummaryRequest(body, Buffer.byteLength(body), {
      env: { AI_SUMMARY_ENABLED: 'true', GEMINI_API_KEY: 'fake-test-key' },
      clientIp: '10.0.0.250',
      nowMs: 1_700_000_000_000,
      fetchImpl: mockFetch,
    });
    expect(capped.status).toBe(200);
    expect(capped.body).toEqual({ fallback: true, reason: 'daily_cap_reached' });
  });
});
