# WorkRadar Rule-Based Brief Evaluation Log

> **Important Note on Tuned Scenarios:** `release-week`, `incident-day`, and `quiet-day` were adjusted across multiple rounds during development. They serve as **development checks**, not independent proof of generalization. Independent validation comes from the frozen holdout (`mixed-day-2`), which was run **once** with no rule or key changes.

---

## 1. Final 5-Row Evaluation Table

| Scenario | Role | Top-5 Agreement | Blocker Precision | Blocker Recall | Attention (Found / Missed / Extra) | Noise Included | Quiet Day Alarms |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Release week** | Tuned (dev check) | **80%** (4 of 5) | **100%** (4 of 4) | **100%** (4 of 4) | 6 of 6 / 0 / 0 | 0 | — |
| **Incident day** | Tuned (dev check) | **80%** (4 of 5) | **100%** (6 of 6) | **100%** (6 of 6) | 5 of 5 / 0 / 2 | 0 | — |
| **Quiet day** | Tuned (dev check) | **100%** (3 of 3) | **100%** (0 of 0) | **100%** (0 of 0) | 0 of 0 / 0 / 0 | 0 | **0** (target ≤ 1) |
| **mixed-day** | Used (retired; excluded from claim) | 100% (3 of 3) | 100% (1 of 1) | 100% (1 of 1) | 3 of 3 / 0 / 0 | 0 | — |
| **mixed-day-2** | **Fresh holdout (run once)** | **100%** (4 of 4) | **100%** (3 of 3) | **75%** (3 of 4) | 3 of 4 / 1 / 0 | 0 | — |

---

## 2. `mixed-day-2` (Fresh Holdout) — Detailed Analysis

- **PRD Targets on Tuned Scenarios:** All targets met (`≥ 80%` Top-5, `≥ 80%` Blocker Precision & Recall, `≤ 1` Quiet Day false alarm, extra attention ≤ 2× key).
- **PRD Targets on Fresh Holdout (`mixed-day-2`):**
  - **Met:** Top-5 Agreement (**100%**, 4 of 4), Blocker Precision (**100%**, 3 of 3), Noise Exclusion (**0** look-alikes or decoys leaked).
  - **Missed:** Blocker Recall (**75%**, 3 of 4 — target `≥ 80%`).

### Every Miss, Extra, and Harder Case in `mixed-day-2`
| Item | Actual Result | Rule Behind It | Assessment |
| :--- | :--- | :--- | :--- |
| **Hannah Lin:** *"Stuck until Security approves the new CSP header policy..."* | **Missed** as Blocked | `isExplicitOwnBlocker` only matched `"blocked on"`, `"blocked awaiting"`, `"waiting on/for"`, `"can't proceed until"` — not `"stuck until"` | **Rule gap:** rigid keyword list misses unseen blocker phrasing. |
| **Acme Cloud Ops (`m2-eml-003`):** *"Quick check on EU webhook retry header — Need your OK by EOD..."* | **Missed** as Attention | Email rule checked formal deadlines (`"before 11:00"`, `"by 3:00"`, `"by noon"`, `"today"`, `"sign-off"`) — not `"by EOD"` or `"need your OK"` | **Rule gap:** deterministic regex misses informal deadline phrasing. |
| **Marcus Vance:** *"I've blocked off 2 to 4 PM on my calendar for deep focus time today."* | **Excluded** (Noise) | `isExplicitOwnBlocker` requires dependency phrases (`"blocked on"`, etc.), not `"blocked off"` | **Handled correctly.** |
| **Maya Chen:** *"Unblocked now, thanks! Infra bumped the staging memory limit..."* | **Excluded** (Noise) | `"Unblocked"` did not match any blocker dependency phrase | **Handled correctly.** |

*(0 extra items and 0 look-alikes/decoys were wrongly included on `mixed-day-2`.)*

---

## 3. Known Limits & Logged Issues (Not Tuned)

### Known Limits
1. **Small sample sizes:** Each scenario has 3–6 blocked people and 3–6 attention items, so a single miss shifts percentages by 17–25 points.
2. **Single-author bias:** One author/assistant wrote the mock data, answer keys, and generic rules.
3. **Cleaner than real data:** Even with seeded bot spam, duplicates, and decoys, real Slack/Email/Jira data is messier (threads spanning days, ambiguous acronyms, partial replies).
4. **Tuned scenarios are dev checks:** `release-week`, `incident-day`, and `quiet-day` were tuned across 3 rounds; only `mixed-day-2` is an un-tuned holdout.

### Known Issues Logged (Not Tuned)
1. **Incident day Top-5 key conflict:** `incident-day/answer-key.json` lists `SEC-209` in `expected_top_5`, which conflicts with the written Top Work definition (blocked items appear in Top Work only if also release-critical or due today).
2. **Incident day duplicate outage card:** `incident-day` surfaces one outage as two separate cards — the Jira ticket (`INC-401`) and the consolidated `#inc-prod-payments` Slack card — because subject-only merging does not link a channel to a Jira key.

---

## 4. Plain-English Conclusion: Is the Prototype Ready to Show Managers?
- **Yes, for moderated Phase 1 concept & UX testing** (the 10 manager sessions in PRD Section 11). The UI, source-linking, scenario switching, triage actions (`Dismiss`, `Undo`, `Not actually blocked`, thumbs up/down), and Search are complete and backed by clean mock data.
- **What it CAN claim:** A manager can scan Top Work, Needs Attention, Who Is Blocked, and What Happened in under 2 minutes with full source transparency, and simple rules already achieve **100% precision** (zero false alarms on Quiet day and zero look-alikes leaked on the holdout).
- **What it CANNOT claim yet:** It cannot claim `≥ 80%` recall on unseen natural-language phrasing (`75%` blocker recall and `3/4` attention recall on the fresh holdout showed that rigid keyword rules miss informal wording like `"stuck until"` and `"by EOD"`). Replacing or augmenting `RuleBasedBriefProvider` with an LLM-based `BriefProvider` is the right next step for handling varied human phrasing.

---

## 5. Known Gaps and Next Steps

1. **Unseen natural-language phrasing (Holdout misses):**
   - **Blocker recall (`75%`, 3 of 4):** Rigid keyword matching missed `"Stuck until Security approves..."` because `"stuck until"` was not in the phrase list.
   - **Informal email deadlines (`3 of 4` attention):** The email rule missed `"need your OK by EOD"` because it only matched formal clock times and `"sign-off"` wording.
2. **Incident day `SEC-209` key conflict:** `incident-day/answer-key.json` lists `SEC-209` in `expected_top_5`, which conflicts with the written Top Work definition (blocked items appear in Top Work only if also release-critical or due today).
3. **Duplicate outage cards in Incident day:** Subject-only merging keeps the `INC-401` Jira card and the consolidated `#inc-prod-payments` Slack card as two separate items rather than combining them into one outage item.
4. **Recommended next stage:** Implement an **LLM-based `BriefProvider`** behind the existing `BriefProvider` interface (so the UI, `DataSource`, and triage store stay untouched) and evaluate it on a **new, unseen holdout scenario** (`mixed-day-3`) before moving to Phase 2 live integrations.

