# WorkRadar (Phase 1 Prototype)

WorkRadar is an AI daily brief web app for engineering managers who lead teams of 5 to 15 people. Instead of checking Slack, Jira, GitHub, and Email separately every morning, a manager opens one calm screen that answers four questions: what to focus on today, what happened, what needs immediate attention, and who is blocked. Every item links directly to its underlying source evidence so managers can verify it in seconds.

**Project Status:** Phase 1 prototype running on synthetic mock data only (no real Slack, Jira, GitHub, or Email connections, no login, and no backend).

> **Important Note:** All people, messages, tickets, PRs, emails, and accuracy numbers in this repository come from **fictional demo data** — not real customer or company data.

---

## Folder Structure

```text
Vibecoding-WorkRadar/
  app/            # React + TypeScript + Vite + Tailwind web app, scripts, and tests
  design/         # Stitch HTML screen designs and design system (DESIGN.md)
  docs/           # PRD, test plan, evaluation log, and demo guide
  exports/        # Excel workbooks exported from the mock data (for PM review)
  mock-data/      # Platform Squad mock datasets (and _archive/ of initial TechFlow data)
  tests/          # Generated Playwright screenshots (tests/screenshots/)
```

---

## How to Run the App on Windows

Open **PowerShell** and run:

```powershell
cd app
npm.cmd run dev
```

*(Use `npm.cmd` in PowerShell if Windows blocks `npm.ps1`; in Command Prompt, `npm run dev` also works.)*

Open the local URL printed in the terminal (usually `http://localhost:5173`):
- **Default (prepared brief):** `http://localhost:5173/`
- **Rule-based computed brief:** `http://localhost:5173/?provider=rules`
- **Simulated error state:** `http://localhost:5173/?error=1`

---

## The Three Demo Scenarios

1. **Release week** — Pre-release day with 1 stale PR (`PR #482`), a customer SLA deadline, 4 blocked engineers, and a scheduled canary rollout.
2. **Incident day** — SEV-1 production outage (`INC-401`) with EU 502/504 errors, an emergency rollback PR (`PR #501`), executive escalations, and 6 blocked engineers.
3. **Quiet day** — Calm post-release day with 3 low-urgency tasks, 0 blockers, 0 attention items, and filtered-out decoys.

---

## How to Run Tests & Evaluation

From the `app/` folder in PowerShell:

```powershell
# Unit, data-integrity, and code-check tests
npm.cmd run test

# Playwright browser tests
npm.cmd run test:e2e

# Evaluate the rule-based brief against the test-only answer keys
npm.cmd run evaluate
```

---

## Documentation
- [Test Plan](docs/test-plan.md)
- [Evaluation Log](docs/evaluation-log.md)
- [Non-Coder Demo Guide](docs/demo-guide.md)
