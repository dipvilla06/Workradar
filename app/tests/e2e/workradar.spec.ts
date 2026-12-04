import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOCK_ROOT = path.resolve(__dirname, '../../../mock-data/platform-squad');
const SCREENSHOT_DIR = path.resolve(__dirname, '../../../tests/screenshots');

const SCENARIOS = [
  { id: 'release-week', label: 'Release week', counts: { top: 5, att: 5, blk: 4, feed: 11 } },
  { id: 'incident-day', label: 'Incident day', counts: { top: 5, att: 5, blk: 6, feed: 12 } },
  { id: 'quiet-day', label: 'Quiet day', counts: { top: 3, att: 0, blk: 0, feed: 4 } },
] as const;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('demoDataBannerVisibleEverywhere: "Demo data" tag visible on all screens (P0-1)', async ({ page }) => {
  for (const url of ['/', '/priority-feed', '/item/rw-pf-1', '/search']) {
    await page.goto(url);
    await expect(page.getByText('Demo data', { exact: true })).toBeVisible();
  }
});

test('scenarioSwitcherUpdatesAndPersists: switching scenario updates numbers <10s & survives reload (P0-2)', async ({ page }) => {
  await page.goto('/');
  const select = page.getByLabel('Scenario:');

  await select.selectOption('incident-day');
  await expect(page.locator('aside nav a[href="/priority-feed"] span').last()).toHaveText('12', {
    timeout: 10000,
  });
  await expect(page.getByText('SEV-1: EU Payments API 502/504 Incident')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Scenario:')).toHaveValue('incident-day');
  await expect(page.locator('aside nav a[href="/priority-feed"] span').last()).toHaveText('12');
});

test('dashboardPanelsTop3AndViewAll: 4 panels, top 3 attention/blocked, View all filters Priority Feed', async ({ page }) => {
  await page.goto('/');

  // 4 panels exist
  await expect(page.getByRole('heading', { name: 'Top Work Today' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Needs Immediate Attention' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Who Is Blocked' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What Happened Today' })).toBeVisible();

  // Top 3 visible in Attention and Blocked even though counts are 5 and 4
  const attSection = page.locator('section', { has: page.getByRole('heading', { name: 'Needs Immediate Attention' }) });
  await expect(attSection.locator('ul > li')).toHaveCount(3);

  const blkSection = page.locator('section', { has: page.getByRole('heading', { name: 'Who Is Blocked' }) });
  await expect(blkSection.locator('ul > li')).toHaveCount(3);

  // View all on Needs Immediate Attention opens filtered Priority Feed
  await attSection.getByRole('link', { name: /View all/i }).click();
  await expect(page).toHaveURL(/\/priority-feed\?status=attention/);
  await expect(page.getByText('5 items')).toBeVisible();

  // View all on Who Is Blocked opens filtered Priority Feed
  await page.goto('/');
  const blkSectionAgain = page.locator('section', { has: page.getByRole('heading', { name: 'Who Is Blocked' }) });
  await blkSectionAgain.getByRole('link', { name: /View all/i }).click();
  await expect(page).toHaveURL(/\/priority-feed\?status=blocked/);
  await expect(page.getByText('4 items')).toBeVisible();
});

test('dismissUndoNotBlockedFeedbackAndReset: triage actions sync, persist, and reset', async ({ page }) => {
  await page.goto('/');
  const sidebarBadge = page.locator('aside nav a[href="/priority-feed"] span').last();
  await expect(sidebarBadge).toHaveText('11');

  // Dismiss first attention item -> badge drops to 10
  const attSection = page.locator('section', { has: page.getByRole('heading', { name: 'Needs Immediate Attention' }) });
  await attSection.getByRole('button', { name: 'Dismiss' }).first().click();
  await expect(sidebarBadge).toHaveText('10');
  await expect(page.getByRole('status')).toContainText('Dismissed');

  // Undo restores badge to 11
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(sidebarBadge).toHaveText('11');

  // Dismiss again + thumbs up + reload -> persists
  await attSection.getByRole('button', { name: 'Dismiss' }).first().click();
  await expect(sidebarBadge).toHaveText('10');

  const topWorkSection = page.locator('section', { has: page.getByRole('heading', { name: 'Top Work Today' }) });
  const firstThumbUp = topWorkSection.getByRole('button', { name: 'Thumbs up' }).first();
  await firstThumbUp.click();
  await expect(firstThumbUp).toHaveAttribute('aria-pressed', 'true');

  // Not actually blocked lowers blocked count from 4 to 3 and shows Rahul Sharma
  const blkSection = page.locator('section', { has: page.getByRole('heading', { name: 'Who Is Blocked' }) });
  await blkSection.getByRole('button', { name: 'Not actually blocked' }).first().click();
  await expect(blkSection.getByText('Rahul Sharma')).toBeVisible();

  await page.reload();
  await expect(sidebarBadge).toHaveText('10');
  await expect(topWorkSection.getByRole('button', { name: 'Thumbs up' }).first()).toHaveAttribute('aria-pressed', 'true');

  // Reset demo clears everything
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await expect(sidebarBadge).toHaveText('11');
});

test('priorityFeedFiltersSortAndEmpty: filters, dropdowns, sort, and empty state', async ({ page }) => {
  await page.goto('/priority-feed');
  await expect(page.getByText('11 items')).toBeVisible();

  await page.getByRole('button', { name: 'Needs attention', exact: true }).click();
  await expect(page.getByText('5 items')).toBeVisible();

  await page.getByRole('button', { name: 'Blocked', exact: true }).click();
  await expect(page.getByText('4 items')).toBeVisible();

  // By person & By source dropdowns
  await page.getByRole('button', { name: 'By person' }).click();
  await page.getByLabel('Filter by person').selectOption('Maya Chen');
  await expect(page.getByText('No items match these filters')).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('11 items')).toBeVisible();

  await page.getByRole('button', { name: 'By source' }).click();
  await page.getByLabel('Filter by source').selectOption('Email');
  await expect(page.getByText('2 items')).toBeVisible();

  // Sort control
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByLabel('Sort:').selectOption('newest');
  await page.getByLabel('Sort:').selectOption('oldest');
  await page.getByLabel('Sort:').selectOption('rank');
});

test('itemDetailsLoadsEveryFeedItem: every item in every scenario loads + unknown ID shows not-found', async ({ page }) => {
  for (const scen of SCENARIOS) {
    const brief = JSON.parse(fs.readFileSync(path.join(MOCK_ROOT, scen.id, 'brief.json'), 'utf-8'));

    await page.goto('/');
    await page.getByLabel('Scenario:').selectOption(scen.id);

    for (const item of brief.priority_feed) {
      await page.goto(`/item/${encodeURIComponent(item.id)}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(item.title);
      await expect(page.getByRole('heading', { name: 'Why this is flagged' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Evidence' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible();
    }
  }

  // Unknown ID shows not-found state
  await page.goto('/item/unknown-id-999');
  await expect(page.getByRole('heading', { name: 'Item not found' })).toBeVisible();
});

test('searchShortcutFocusesBar: "/" focuses the search bar', async ({ page }) => {
  await page.goto('/search');
  const searchInput = page.getByPlaceholder(/Search Slack, Jira, GitHub/i);
  await expect(searchInput).toBeVisible();

  await page.keyboard.press('/');
  await expect(searchInput).toBeFocused();
});

test('searchKeywordHighlights: keyword results are highlighted', async ({ page }) => {
  await page.goto('/search');
  const searchInput = page.getByPlaceholder(/Search Slack, Jira, GitHub/i);
  await searchInput.fill('payments migration');
  await searchInput.press('Enter');

  await expect(page.locator('mark').first()).toBeVisible();
  await expect(page.locator('mark').first()).toContainText(/payments migration/i);
});

test('searchSummaryCountsMatchGroups: summary counts equal the group totals', async ({ page }) => {
  await page.goto('/search?q=payments');
  const summary = await page.locator('h1').textContent();
  expect(summary).not.toBeNull();

  const match = summary!.match(/(\d+)\s+blockers?,\s+(\d+)\s+open PRs?,\s+(\d+)\s+tickets? and discussions?/i);
  expect(match).not.toBeNull();
  const [, blkCount, prCount, discCount] = match!;
  const total = Number(blkCount) + Number(prCount) + Number(discCount);

  await expect(page.getByText(`${total} matching`)).toBeVisible();
});

test('searchFiltersWork: source, person, and date filters each work', async ({ page }) => {
  await page.goto('/search?q=payments');

  // Source filter
  await page.getByRole('button', { name: 'GitHub', exact: true }).click();
  await expect(page.locator('h1')).toContainText('0 tickets and discussions');
  await page.getByRole('button', { name: 'All sources', exact: true }).click();

  // Person filter
  await page.getByLabel('Filter by person').selectOption('Maya Chen');
  await expect(page.getByText('PR #482: Payments API v3 dual-write adapter')).toBeVisible();

  // Date filter
  await page.getByLabel('Filter by date').selectOption('7d');
  await expect(page.locator('mark').first()).toBeVisible();
});

test('searchNoResultsState: no-results state shows', async ({ page }) => {
  await page.goto('/search');
  const searchInput = page.getByPlaceholder(/Search Slack, Jira, GitHub/i);
  await searchInput.fill('zzzznonexistentterm999');

  await expect(page.getByRole('heading', { name: 'No matching results' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear search & filters' })).toBeVisible();
});

test('searchRecentSearchesPersist: recent searches persist after a reload', async ({ page }) => {
  await page.goto('/search');
  const searchInput = page.getByPlaceholder(/Search Slack, Jira, GitHub/i);
  await searchInput.fill('canary rollout');
  await searchInput.press('Enter');

  await page.reload();
  await expect(page.getByRole('button', { name: 'canary rollout' })).toBeVisible();
});

test('quietDayEmptyStates: Quiet day shows friendly empty messages on Dashboard', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Scenario:').selectOption('quiet-day');

  await expect(page.getByText('Nothing needs your attention right now')).toBeVisible();
  await expect(page.getByText('No one appears blocked')).toBeVisible();
});

test('errorStateAndRetry: ?error=1 shows error state, "—" badge, and Retry recovers', async ({ page }) => {
  await page.goto('/?error=1');
  await expect(page.getByRole('heading', { name: "We couldn't load your brief" })).toBeVisible();
  await expect(page.locator('aside nav a[href="/priority-feed"] span').last()).toHaveText('—');

  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('heading', { name: 'Top Work Today' })).toBeVisible();
  await expect(page.locator('aside nav a[href="/priority-feed"] span').last()).toHaveText('11');
});

test('countsAgreeAcrossDashboardSidebarFeed: counts match in all 3 scenarios', async ({ page }) => {
  for (const scen of SCENARIOS) {
    await page.goto('/');
    await page.getByLabel('Scenario:').selectOption(scen.id);

    await expect(page.locator('aside nav a[href="/priority-feed"] span').last()).toHaveText(
      String(scen.counts.feed)
    );

    await page.goto('/priority-feed');
    await expect(page.getByText(`${scen.counts.feed} items`)).toBeVisible();
  }
});

test('captureAllScenarioScreenshots: save full-page screenshots of all 5 screens per scenario', async ({ page }) => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  for (const scen of SCENARIOS) {
    const brief = JSON.parse(fs.readFileSync(path.join(MOCK_ROOT, scen.id, 'brief.json'), 'utf-8'));
    const firstItemId = brief.priority_feed[0].id;

    await page.goto('/');
    await page.getByLabel('Scenario:').selectOption(scen.id);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${scen.id}-1-dashboard.png`), fullPage: true });

    await page.goto('/priority-feed');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${scen.id}-2-priority-feed.png`), fullPage: true });

    await page.goto(`/item/${encodeURIComponent(firstItemId)}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${scen.id}-3-item-details.png`), fullPage: true });

    await page.goto('/search?q=payments');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${scen.id}-4-search.png`), fullPage: true });

  await page.goto('/?error=1');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${scen.id}-5-error-state.png`), fullPage: true });
  }
});

test('demoDateOverrideAndNoRawPlaceholders: Monday/Wednesday/Sunday date shifts & zero {{ }} on all screens', async ({ page }) => {
  // Wednesday (pinned anchor)
  await page.goto('/?date=2026-12-02');
  await expect(page.getByText('Wed 2 Dec 2026')).toBeVisible();

  // Monday
  await page.goto('/?date=2026-12-07');
  await expect(page.getByText('Mon 7 Dec 2026')).toBeVisible();
  await expect(page.getByText(/Wednesday release/i).first()).toBeVisible();

  // Sunday -> snaps to Friday Dec 4
  await page.goto('/?date=2026-12-06');
  await expect(page.getByText('Fri 4 Dec 2026')).toBeVisible();
  await page.goto('/search?date=2026-12-06');
  await expect(page.getByLabel('Filter by date')).toContainText('Today (4 Dec)');

  // Zero raw {{ }} on any screen in any scenario
  for (const scen of SCENARIOS) {
    await page.goto('/?date=2026-12-02');
    await page.getByLabel('Scenario:').selectOption(scen.id);
    for (const url of ['/?date=2026-12-02', '/priority-feed?date=2026-12-02', '/search?date=2026-12-02']) {
      await page.goto(url);
      const bodyText = await page.locator('body').innerText();
      expect(bodyText).not.toMatch(/\{\{|\}\}/);
    }
  }
});
