# WorkRadar Demo Guide (Non-Coder Quick Reference)

This guide explains how to start, present, and reset the **WorkRadar** Phase 1 prototype on Windows.

---

## 1. How to Start the App (Windows)

Open **PowerShell** and run:

```powershell
cd app
npm.cmd run dev
```

*(We use `npm.cmd` in PowerShell because Windows blocks `npm.ps1` by default. If you use **Command Prompt**, `npm run dev` also works.)*

Then open the link printed in the terminal (usually **http://localhost:5173**).

- **Prepared brief (default):** `http://localhost:5173/`
- **Rule-based computed brief:** `http://localhost:5173/?provider=rules`
- **Simulated error state:** `http://localhost:5173/?error=1`

---

## 2. The Three Demo Scenarios

Switch between scenarios anytime using the **Scenario** dropdown in the top-right bar (your choice is remembered on reload):

1. **Release week** — *A normal pre-release Wednesday with 1 stale PR, a customer SLA deadline, 4 blocked engineers, and a scheduled 15:00 UTC canary rollout.*
2. **Incident day** — *A SEV-1 production outage (`INC-401`) where EU Payments API v3 returns 502/504 errors after a deploy, triggering a rollback PR, executive escalations, and 6 blocked engineers.*
3. **Quiet day** — *A calm post-release day with 3 low-urgency tasks, 0 blockers, 0 attention items, and hidden decoys (an auto-resolved alert, an `"URGENT"` HR training email, and a harmless Slack debate) that are cleanly filtered out.*

---

## 3. What to Click in Each Scenario

### In **Release week**
- **Dashboard:** Show the 4 panels (*Top Work Today*, *Needs Immediate Attention* top 3, *Who Is Blocked* top 3, *What Happened Today*) and point out the `"Demo data"` badge.
- **Triage actions:** Click **Dismiss** on an attention item (watch the panel count and sidebar badge update together, then click **Undo**), and click **Not actually blocked** on a blocked engineer (watch the 4th blocked engineer slide into the top 3).
- **View all → Priority Feed:** Click **View all** on *Needs Immediate Attention*, test the **Needs attention** / **Blocked** chips, **By person**, **By source**, and **Sort**.
- **Item Details:** Click any item (e.g., *Payments API PR #482* or *Rahul Sharma*) to show `"Why this is flagged"`, resolved **Evidence** cards (Slack, Jira, GitHub, Email), and the **Timeline**.
- **Search:** Open **Search**, press `/` on your keyboard to focus the bar, and search `payments migration` to show highlighted matches and grouped results.

### In **Incident day**
- Switch the dropdown to **Incident day** and show how *Top Work Today* and *Needs Immediate Attention* immediately shift to the `INC-401` SEV-1 outage, rollback `PR #501`, and Northstar escalation email.
- Point out that *Who Is Blocked* shows both incident-caused blockers (Maya, Rahul, Marcus, Elena) and unrelated ongoing blockers (Devon, Samira).

### In **Quiet day**
- Switch the dropdown to **Quiet day** to show that WorkRadar does **not** invent urgency: *Needs Immediate Attention* displays `"Nothing needs your attention right now"`, and *Who Is Blocked* displays `"No one appears blocked"`.

---

## 4. How to Reset the Demo
At the bottom of the left sidebar (below **Priya Nair**), click **Reset demo**. This clears all dismissed items, `"Not actually blocked"` marks, and thumbs-up/down votes across all scenarios.

---

## 5. Troubleshooting
- **`npm.ps1 cannot be loaded because running scripts is disabled`:** Use `npm.cmd run dev` instead of `npm run dev` in PowerShell (or use Command Prompt).
- **Port already in use (`Port 5173 is in use, trying another one...`):** Vite automatically picks the next free port (such as `5174`). Use the exact `http://localhost:XXXX/` URL printed in your terminal.
- **Old dismissed items still hidden:** Click **Reset demo** in the bottom-left sidebar.
- **Stuck on Error State:** Remove `?error=1` from the browser address bar or click the **Retry** button.

---

## 6. What This Demo Can and Cannot Claim
- **All accuracy numbers come from synthetic mock data** (and not real customer Slack/Jira/GitHub/Email accounts).
- **What this demo CAN claim:**
  - Managers can scan top priorities, urgent attention items, and blocked teammates in one calm screen with full source links in under 2 minutes.
  - On our synthetic scenarios, simple deterministic rules achieved **100% precision** (0 false alarms on Quiet day and 0 look-alikes/decoys leaked on the `mixed-day-2` holdout).
- **What this demo CANNOT claim:**
  - It cannot claim `≥ 80%` recall on unseen natural-language phrasing (`mixed-day-2` holdout scored `75%` blocker recall and `3/4` attention recall because keyword rules missed `"stuck until"` and `"by EOD"`).
  - It cannot claim live production readiness (no OAuth, real integrations, or multi-team security yet — those belong to Phase 2).
