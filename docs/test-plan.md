# WorkRadar Phase 1 Test Plan

Based on [WorkRadar PRD (1).docx](file:///D:/WorkRadar/Vibecoding-WorkRadar/docs/WorkRadar%20PRD%20(1).docx) (Section 10: P0-1 to P0-8, Section 11: Phase 1 Success Metrics) and the Phase 1 prototype scope.

---

## Test Coverage Matrix

| Requirement / Criterion | Test Name | Type | What It Verifies |
| :--- | :--- | :--- | :--- |
| **P0-1**: Mock data layer behind a swappable adapter | `dataSourceAndBriefProviderOnly` | `code check` | All pages/components read data only through `DataSource` and `BriefProvider` (no direct raw JSON imports in UI pages) |
| **P0-1**: Answer keys are test-only | `noAnswerKeyImportsInApp` | `code check` | Nothing under `app/src/` imports or reads `answer-key.json` |
| **P0-1**: Mock data integrity & payload shape | `allMockJsonFilesValid` | `unit` | Every JSON file under `mock-data/platform-squad/` parses cleanly |
| **P0-1**: Referential integrity across sources | `allReferencedIdsExist` | `unit` | Every person ID, Jira ticket ID, PR number, and email ID referenced exists in `team.json`, `jira.json`, `github.json`, or `emails.json` |
| **P0-1**: Clean team/company naming | `noLeftoverTechFlowNames` | `unit` | Zero occurrences of `TechFlow`, `Sarah Johnson`, or old TechFlow names |
| **P0-1**: "Demo data" banner visible on every screen | `demoDataBannerVisibleEverywhere` | `browser` | `"Demo data"` tag is visible on Dashboard, Priority Feed, Item Details, and Search |
| **P0-2**: Scenario switcher (`Release week`, `Incident day`, `Quiet day`) | `scenarioSwitcherUpdatesAndPersists` | `browser` | Switching scenario updates all counts and brief content within 10s, and survives page reload |
| **P0-2**: Expected counts per scenario | `scenarioBriefCountsMatchSpec` | `unit` | Brief counts equal `5/5/4/11` (Release week), `5/5/6/12` (Incident day), and `3/0/0/4` (Quiet day) |
| **P0-3**: Top Work Today (ranked, max 5, reason, source link) | `dashboardTopWorkPanel` | `browser` | Top Work Today renders ranked items with live count and source tags |
| **P0-3**: Quiet day does not invent urgency | `quietDayEmptyStates` | `browser` | Quiet day shows 3 low-urgency Top Work items and friendly empty states for Attention & Blocked |
| **P0-4**: What Happened Today grouped by theme | `dashboardWhatHappenedThemes` | `browser` | What Happened Today renders themed summaries with live theme count and source tags |
| **P0-5**: Needs Immediate Attention (top 3 on Dashboard, reason, Dismiss) | `dashboardAttentionAndViewAll` | `browser` | Shows top 3 attention items + live count; `View all` opens Priority Feed filtered to `Needs attention` |
| **P0-5**: Dismiss hides item & persists across session | `dismissUndoAndPersistence` | `browser` | Dismiss updates panel count & sidebar badge together, Undo restores it, and dismissals survive reload |
| **P0-6**: Who Is Blocked (top 3, duration, evidence, "Not actually blocked") | `blockedCardAndNotActuallyBlocked` | `browser` | Shows avatar, name, role, duration, blocker, evidence; `"Not actually blocked"` lowers count and reveals 4th person |
| **P0-7**: Source preview & transparency (every item has reason, status, source, evidence) | `everyBriefItemHasValidEvidence` | `unit` | Every item in every scenario's `brief.json` has a reason, status, source, and >= 1 resolving evidence record |
| **P0-7**: Item Details works for every item in every scenario | `itemDetailsLoadsEveryFeedItem` | `browser` | Opening every item from every scenario's Priority Feed loads title, status, `"Why this is flagged"`, evidence, and timeline; unknown ID shows not-found state |
| **P0-8**: Thumbs up/down feedback persisted | `feedbackAndResetDemo` | `browser` | Thumbs up/down persists across reload; `Reset demo` clears all triage state |
| **Triage: Assign**: Assign/unassign team members from `team.json` across all screens | `assignActionAcrossScreensAndSearch` | `browser` | Assigning shows `"Assigned to <Name>"` chip on Dashboard, Priority Feed, Item Details, and Search without removing items; persists per scenario and clears on `Reset demo` |
| **Triage: Mark done**: Complete & reopen items (and resolve blockers) | `markDoneReopenAndCountsConsistency` | `browser` | Marking done removes item from active lists/counts with `"Marked done. Undo"` toast; `"Done"` filter chip shows completed items with `"Reopen"` across all 3 scenarios |
| **Triage: Snooze**: Snooze presets, `"Returns at <time>"` (no commas), auto-expiry, Unsnooze | `snoozeUnsnoozeAndCountsConsistency` | `browser` | Snoozing removes item from active lists/counts; `"Snoozed"` filter chip shows `"Returns at <time>"` and `"Unsnooze"`; unit tests verify auto-expiry & store persistence |
| **Priority Feed**: Filters, dropdowns, sort, empty state | `priorityFeedFiltersSortAndEmpty` | `browser` | All/Needs attention/Blocked chips, Person & Source dropdowns, Sort, and empty state + `Clear filters` |
| **Search**: `/` shortcut focuses search bar | `searchShortcutFocusesBar` | `browser` | Pressing `/` on Search focuses the search input |
| **Search**: Keyword highlights | `searchKeywordHighlights` | `browser` | Matching keywords are highlighted with `<mark>` |
| **Search**: Summary counts match group totals | `searchSummaryCountsMatchGroups` | `browser` | Top summary counts equal the sum of Blockers, Open PRs, and Tickets & Discussions |
| **Search**: Source, person, and date filters | `searchFiltersWork` | `browser` | Source chips, person dropdown, and date range dropdown each filter results |
| **Search**: No-results state | `searchNoResultsState` | `browser` | Unmatched query shows `"No matching results"` and `"Clear search & filters"` |
| **Search**: Recent searches persist | `searchRecentSearchesPersist` | `browser` | Submitted searches remain in Recent searches after page reload |
| **Error State**: Simulated load failure & recovery | `errorStateAndRetry` | `browser` | `?error=1` shows Error state and `"—"` in sidebar badge; `Retry` restores the view |
| **Cross-screen consistency**: Counts agree everywhere | `countsAgreeAcrossDashboardSidebarFeed` | `browser` | Dashboard counts, sidebar badge, and Priority Feed item count match in all 3 scenarios |
| **Visual Regression / Reference**: Screenshots per scenario | `captureAllScenarioScreenshots` | `browser` | Saves full-page screenshots of all 5 screens in all 3 scenarios to `tests/screenshots/` |
| **P0-8 (AI Eval)**: Compare AI-generated brief vs. answer key (80% gate) | `aiVsAnswerKeyEvaluation` | `manual` *(until AI ranking is built)* | Automated comparison script will be run once AI/computed ranking replaces `FixtureBriefProvider` |
| **Design Fidelity**: Exact visual match to `design/*.html` and `DESIGN.md` | `visualDesignReview` | `manual` | Human review of `tests/screenshots/` against Stitch HTML designs (spacing, alignment, typography, colors) |
| **PRD Sec 11**: Concept validation (8/10 managers), Time to insight (<2 min), Pilot intent (5/10) | `moderatedUserSessions` | `manual` | Evaluated in 10 moderated 30-minute sessions with target engineering managers |

---

## Planned Test Commands
- `npm run test` (or `npm.cmd run test` in PowerShell): Runs Vitest unit/data tests + code checks.
- `npm run test:e2e` (or `npm.cmd run test:e2e` in PowerShell): Runs Playwright browser tests and saves screenshots to `tests/screenshots/`.
