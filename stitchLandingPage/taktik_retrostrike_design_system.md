---
name: "Taktik:RetroStrike"
description: "Tactical early-2000s retro FPS design system combining deep tactical charcoal surfaces, terminal HUD green, sandstone amber, and crisp monospace telemetry."
---

## Overview

**Taktik:RetroStrike** is a tactical 5v5 first-person shooter inspired by the early-2000s competitive era: low-poly 3D geometry, unfiltered pixel textures, round-based bomb defusal without respawns, and a classic economy buy-menu. The interface feels like an authentic, sharp tactical HUD overlaid on sun-baked sandstone battlefields and rain-slicked harbors.

- **Brand Personality:** Disciplined, nostalgic, sharp, tactical.
- **Target Audience:** Competitive FPS players, retro-shooter enthusiasts, and tactical LAN-era fans.
- **Design Style:** Dark-mode Retro-HUD & Technical Brutalism—deep charcoal surfaces (`#0B1012`, `#141C1F`) with crisp 1px hairlines, terminal-green (`#39FF14`) telemetry, sandstone amber (`#D9B382`, `#EAB308`) accents, and alarm-red (`#EF4444`) bombsite markers. No soft glassmorphism blurs on HUD cards; sharp 2px–4px corners and pixel-crisp hierarchy.

## Colors

The palette is anchored in deep tactical charcoal (`#0B1012` and `#141C1F`) to make terminal-green HUD indicators (`#39FF14`, `#4ADE80`) and sandstone-amber callouts (`#D9B382`, `#EAB308`) pop without halation.

- **Primary (Retro-HUD):** `#39FF14` and `#4ADE80` for primary actions, active radar sweeps, crosshair accents, and status indicators. Paired with `#022100` (`on-primary`) for high-contrast button labels.
- **Secondary (Wüsten-Amber / Sandstein):** `#D9B382` and `#EAB308` for desert architecture highlights, weapon prices, and economy badges.
- **Alarm-Rot:** `#EF4444` reserved strictly for Bombsite A/B markers, combat highlights, and danger states.

```yaml
colors:
  surface: "#0B1012"
  surface-container: "#141C1F"
  surface-container-low: "#101618"
  surface-container-high: "#1C262A"
  on-surface: "#DFE3E6"
  on-surface-variant: "#A7ACAE"
  outline: "#73787A"
  outline-variant: "#2C3539"
  primary: "#39FF14"
  on-primary: "#022100"
  primary-soft: "#4ADE80"
  primary-container: "#053900"
  on-primary-container: "#79FF5B"
  secondary: "#D9B382"
  on-secondary: "#291800"
  desert-amber: "#EAB308"
  secondary-container: "#432C06"
  on-secondary-container: "#FFDDB4"
  error: "#EF4444"
  on-error: "#410004"
  error-container: "#68000A"
  on-error-container: "#FFDAD7"
```

## Typography

A dual-technical pairing built for immediate readability at tactical glance speeds: **Archivo** delivers bold, blocky grotesque headlines; **Commissioner** keeps body copy clean and legible; **Spline Sans Mono** powers all HUD readouts, prices (`$4750`), round timers, keybinds (`[B]`, `[E]`), and tactical badges with `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Archivo"
    fontSize: 64px
    fontWeight: 800
    lineHeight: 68px
    letterSpacing: -1px
  display-lg-mobile:
    fontFamily: "Archivo"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Archivo"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Archivo"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Archivo"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Archivo"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Commissioner"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Spline Sans Mono"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0.5px
  label-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.5px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.25px
```

## Layout & Spacing

The landing page uses a **12-column responsive grid** capped at `1280px` max-width on desktop with `24px` page margins and `24px` column gutters, collapsing cleanly to single-column stacks on mobile (`390px`). A strict `4px`/`8px` spatial rhythm keeps HUD panels, buy-menu rows, and map cards tightly aligned.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 24px
```

## Elevation & Depth

Depth is achieved through **tonal stepping and crisp 1px borders** rather than heavy drop shadows:
- Base canvas sits at `surface` (`#0B1012`).
- Interactive HUD panels and cards step up to `surface-container` (`#141C1F`) with a 1px `outline-variant` (`#2C3539`) border.
- Active or selected items (such as the active Buy-Menü slot or selected weapon skin) highlight with a crisp 1px `primary` (`#39FF14`) border.

## Shapes

Sharp, utilitarian corners echo early-2000s tactical HUD frames and low-poly geometry.

```yaml
rounded:
  none: 0px
  sm: 2px
  DEFAULT: 4px
  md: 6px
  lg: 8px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate and mechanical, like clicking through a tactical buy-menu in the 15-second freeze time before a round starts.

```yaml
motion:
  state-change:
    duration: 90ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Language:** German (`de`), authentic to early-2000s German LAN-party and tactical shooter terminology.
- **Tone of voice:** Direct, tactical, concise, free of marketing fluff.
- **Numbers & Telemetry:** Always use `tabular-nums` and monospace (`Spline Sans Mono`) for prices (`$4750`), timers (`01:45`), K/D stats, and keybinds (`[B]`, `[I]`, `[E]`).
- **Do's and Don'ts:**
  - Do use crisp 1px borders and high-contrast terminal green (`#39FF14`) on dark charcoal (`#0B1012`, `#141C1F`).
  - Do not use purple/indigo gradients, soft glassmorphism blurs on cards, or rounded pill-heavy SaaS aesthetics.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
