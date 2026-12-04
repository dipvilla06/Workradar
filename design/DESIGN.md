# WorkRadar Design System (`DESIGN.md`)

Extracted from the Stitch HTML screens (`dashboard.html`, `priority-feed.html`, `item-details.html`, `search.html`, `empty-state.html`, `error-state.html`) and `workradar_design_system.md`.

---

## 1. Visual Direction
WorkRadar is designed as a **calm, high-clarity morning engineering brief** rather than a noisy notification stream. It uses a light-mode, minimal, flat-layered aesthetic: warm-cool tinted off-white canvas (`#FCF8FF`), crisp white cards (`#FFFFFF`), `1px` hairline borders (`#C8C4D5`), and zero heavy drop shadows.

---

## 2. Color Palette

### Core Brand & Surfaces (Light Mode)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `primary` | `#1F108E` | Deep Indigo — active nav items, primary buttons, AI brief highlights |
| `primary-container` | `#3730A3` | Indigo container / hover accent |
| `on-primary` | `#FFFFFF` | Text/icons on primary buttons |
| `on-primary-container` | `#E2DFFF` | Text/icons on primary containers |
| `secondary` | `#5B5A86` | Muted indigo for secondary actions |
| `secondary-container` | `#E2DFFF` | Soft indigo tint for active nav/chips |
| `background` / `surface` | `#FCF8FF` | Main page canvas |
| `surface-container-lowest` | `#FFFFFF` | Card backgrounds |
| `surface-container-low` | `#F6F2FC` | Subtle nested containers / sidebar |
| `surface-container` | `#F0ECF6` | Secondary containers / hover fills |
| `surface-container-high` | `#EAE6F1` | Pressed / elevated tonal surfaces |
| `on-surface` | `#1B1B22` | Primary body & heading text |
| `on-surface-variant` | `#464553` | Secondary/muted text, timestamps |
| `outline` | `#777584` | Icons, input borders |
| `outline-variant` | `#C8C4D5` | Card hairline borders & dividers |

### Semantic Status Colors
| Meaning | Text / Icon | Container Fill | Container Text | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Attention** (Amber) | `#B45309` | `#FEF3C7` | `#78350F` | "Needs Immediate Attention" badges, stale PR warnings, escalation chips |
| **Blocked / Error** (Soft Red) | `#BA1A1A` | `#FEE2E2` / `#FFDAD6` | `#93000A` | "Who Is Blocked" status chips, critical blockers, error state banner |
| **Success** (Emerald) | `#15803D` | `#DCFCE7` | `#14532D` | Healthy completion, merged PRs, empty/all-clear state |

---

## 3. Typography
Loaded via Google Fonts in all HTML screens:
- **Headings:** `Red Hat Text` (weights 500, 600, 700)
- **Body & UI Labels:** `Instrument Sans` (weights 400, 500, 600, 700)
- **Technical Identifiers & Timestamps:** `Spline Sans Mono` (weights 400, 500, 600) with `tabular-nums`
- **Icons:** `Material Symbols Outlined`

| Scale | Font | Size / Line Height | Weight | Tracking |
| :--- | :--- | :--- | :--- | :--- |
| `display-lg` | Red Hat Text | `36px / 44px` | 600 | `-0.5px` |
| `headline-lg` | Red Hat Text | `24px / 32px` | 600 | `-0.25px` |
| `headline-md` | Red Hat Text | `18px / 24px` | 600 | `-0.1px` |
| `title-md` | Red Hat Text | `15px / 20px` | 600 | `0px` |
| `body-md` | Instrument Sans | `14px / 21px` | 400 | `0px` |
| `body-sm` | Instrument Sans | `13px / 18px` | 400 | `0px` |
| `label-lg` | Instrument Sans | `13px / 18px` | 600 | `+0.1px` |
| `label-sm` | Instrument Sans | `11px / 16px` | 600 | `+0.2px` |
| `mono-sm` | Spline Sans Mono | `12px / 16px` | 500 | `0px` |

---

## 4. Layout & Spacing
- **App Shell:** Fixed left sidebar (`240px` wide on desktop) + fluid main canvas (`max-width: 1280px`).
- **Top Demo Banner:** Full-width subtle banner indicating `Demo data` mode (required on every screen).
- **Spacing Scale (4px / 8px base):**
  - `gutter-xs`: `4px`
  - `gutter-sm`: `8px`
  - `gutter-md`: `16px`
  - `gutter-lg`: `24px` (also `page-margin`)
  - `gutter-xl`: `32px`
  - `section`: `40px`

---

## 5. Elevation, Shapes & Motion
- **Elevation:** Flat tonal layering + `1px solid #C8C4D5` borders. No heavy drop shadows.
- **Border Radius:**
  - `sm`: `4px`
  - `DEFAULT`: `8px` (buttons, source chips, inputs)
  - `md`: `12px` (cards, panels)
  - `lg`: `16px`
  - `full`: `9999px` (status pills, numeric badges, avatars)
- **Motion:** Quiet, functional transitions (`120ms ease-out` for hover/border/color changes; `200ms cubic-bezier(0.2, 0, 0, 1)` for surface/drawer entrances). No looping or bouncing animations.

---

## 6. Core UI Components Observed in Screens
1. **Sidebar Navigation:** Brand logo (`WorkRadar`), links for `Dashboard`, `Priority Feed` (with numeric count badge), and `Search`.
2. **Demo Data Banner & Scenario Switcher:** Top bar with a `"Demo data"` indicator and one-click pills for `Release week`, `Incident day`, and `Quiet day`.
3. **Summary Panel Cards:** Rounded `12px` white cards with `1px` border, section header + count pill, and item rows (`Top Work Today`, `Needs Immediate Attention`, `Who Is Blocked`, `What Happened Today`).
4. **Source Chips:** Monospace (`Spline Sans Mono`) clickable pills showing tool + ID (e.g., `GitHub • PR #482`, `Jira • PLAT-814`, `Slack • #proj-checkout`, `Email • SLA Exception`).
5. **Status Pills:** Semantic rounded-full badges for `Blocked`, `Needs attention`, `Stale PR`, `Escalation`, and `Healthy`.
6. **Feedback & Triage Controls:** `Thumbs up`, `Thumbs down`, `Dismiss`, and `Mark not blocked` icon/text buttons on brief items.
7. **Empty & Error States:** Centered calm state cards with icon, plain-language headline, helpful subtext, and a single recovery action (`Switch scenario` or `Retry`).
