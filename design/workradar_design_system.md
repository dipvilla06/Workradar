---
name: "WorkRadar — Calm Engineering Brief"
description: "A calm, high-clarity light-mode design system for WorkRadar, built on deep indigo, amber attention signals, and soft red blocker states."
---

## Overview

WorkRadar is an AI daily brief for engineering managers. The interface is designed to feel like a calm, structured morning briefing rather than a noisy notification stream. Visual hierarchy relies on generous whitespace, clean typographic contrast, and disciplined color coding so managers can scan top priorities, daily activity, urgent risks, and blocked teammates in under two minutes.

The aesthetic blends **Minimalism** with **Corporate / Modern** precision: crisp neutral surfaces, subtle hairline borders, rounded corners, and zero heavy shadows.

## Colors

The palette is anchored by a **Deep Indigo** primary (`#1F108E` with `#3730A3` container) that conveys focus and authority without harshness. Semantic status colors are reserved strictly for meaning: **Amber** signals items that need immediate attention, **Soft Red** highlights blocked work or people, and **Emerald** indicates healthy completion.

- **Primary (Deep Indigo):** Used for active navigation states, primary actions, and AI brief highlights.
- **Attention (Amber):** Reserved for "Needs immediate attention" badges, escalation chips, and warning indicators.
- **Blocked (Soft Red):** Reserved for "Who is blocked" status chips, stalled PRs, and dependency alerts.
- **Neutral Surfaces:** Warm-cool tinted whites (`#FCF8FF` canvas, `#FFFFFF` cards) paired with `#C8C4D5` subtle borders for effortless separation without drop shadows.

```yaml
colors:
  attention: "#B45309"
  on-attention: "#FFFFFF"
  attention-container: "#FEF3C7"
  on-attention-container: "#78350F"
  blocked: "#BA1A1A"
  on-blocked: "#FFFFFF"
  blocked-container: "#FEE2E2"
  on-blocked-container: "#93000A"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  light:
    primary: "#1F108E"
    on-primary: "#FFFFFF"
    primary-container: "#3730A3"
    on-primary-container: "#E2DFFF"
    secondary: "#5B5A86"
    on-secondary: "#FFFFFF"
    secondary-container: "#E2DFFF"
    on-secondary-container: "#43426D"
    tertiary: "#511C00"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#752C00"
    on-tertiary-container: "#FFDBCC"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FCF8FF"
    on-background: "#1B1B22"
    surface: "#FCF8FF"
    surface-dim: "#DCD8E3"
    surface-bright: "#FCF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F6F2FC"
    surface-container: "#F0ECF6"
    surface-container-high: "#EAE6F1"
    surface-container-highest: "#E4E1EB"
    on-surface: "#1B1B22"
    surface-variant: "#E4E0F1"
    on-surface-variant: "#464553"
    outline: "#777584"
    outline-variant: "#C8C4D5"
    inverse-surface: "#303037"
    inverse-on-surface: "#F3EFF9"
    inverse-primary: "#C3C0FF"
  dark:
    primary: "#C3C0FF"
    on-primary: "#231691"
    primary-container: "#3730A3"
    on-primary-container: "#E2DFFF"
    secondary: "#C4C1F5"
    on-secondary: "#2D2C55"
    secondary-container: "#43426D"
    on-secondary-container: "#E2DFFF"
    tertiary: "#FFB694"
    on-tertiary: "#571F00"
    tertiary-container: "#752C00"
    on-tertiary-container: "#FFDBCC"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#13131A"
    on-background: "#E4E1EB"
    surface: "#13131A"
    surface-dim: "#13131A"
    surface-bright: "#393840"
    surface-container-lowest: "#0E0D14"
    surface-container-low: "#1B1B22"
    surface-container: "#1F1F26"
    surface-container-high: "#2A2931"
    surface-container-highest: "#35343C"
    on-surface: "#E4E1EB"
    surface-variant: "#464553"
    on-surface-variant: "#C8C4D5"
    outline: "#918F9E"
    outline-variant: "#464553"
    inverse-surface: "#E4E1EB"
    inverse-on-surface: "#303037"
    inverse-primary: "#544FC0"
```

## Typography

WorkRadar pairs **Red Hat Text** for crisp, structured headings and section titles with **Instrument Sans** for highly legible body summaries and feed items. **Spline Sans Mono** is used for ticket IDs, PR numbers, timestamps, and source metadata so engineering identifiers align cleanly with `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Red Hat Text"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Red Hat Text"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Red Hat Text"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Red Hat Text"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Red Hat Text"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop-first **Fixed-Sidebar + Fluid Main Canvas** layout. A persistent 240px left sidebar houses brand identity and primary navigation (`Dashboard`, `Priority Feed`, `Search`), while the main content area uses a 12-column responsive grid (max width 1280px) with 24px page margins and 16px–24px card gutters. A strict 4px/8px spacing scale keeps card internals airy and scannable.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

WorkRadar uses **Low-Contrast Outlines** and **Tonal Layers** rather than shadows. Cards sit on `#FFFFFF` (`surface-container-lowest`) against the `#FCF8FF` (`surface`) canvas, separated by crisp `1px` borders in `outline-variant` (`#C8C4D5`). Heavy drop shadows are explicitly avoided so dense engineering briefs remain calm and flat.

## Shapes

Rounded corners soften the technical density without feeling playful. Cards use `12px` (`md`), interactive buttons and source chips use `8px` (`DEFAULT`), and status pills use `9999px` (`full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, quiet, and functional. Hover states on cards, source links, and sidebar items transition color and border within `120ms`. Nothing loops, bounces, or animates layout properties.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy is **concise, factual, and action-oriented**—written for an engineering manager scanning between standup and 1:1s.

- **Capitalisation:** Sentence case for all headings, card titles, buttons, and status chips.
- **Source attribution:** Every AI brief item names its concrete artifact (`PR #1428`, `ENG-412`, `#eng-platform`, `Re: Q4 Infra Cutover`) and links directly to its source (GitHub, Jira, Slack, Email).
- **Timestamps & metrics:** Always use `tabular-nums` and concise relative times (`18m ago`, `2h ago`, `Since Tue 14:00`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
