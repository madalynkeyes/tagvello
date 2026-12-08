---
name: Tagvello
colors:
  canvas: "#ecebe7"
  tray: "#e2e1dc"
  tray-line: "#d6d5cf"
  sheet: "#f8f8f6"
  white: "#ffffff"
  ink: "#161616"
  ink-secondary: "#3b3a37"
  stone: "#67665f"
  violet: "#4b3bff"
  violet-ink: "#2a1fb8"
  violet-wash: "#e6e3ff"
  savings-green: "#0f7a55"
  savings-wash: "#dcefe5"
  caution-ink: "#8a5300"
  caution-wash: "#f6e8cf"
  error-ink: "#a12a22"
typography:
  display:
    fontFamily: "Geist Variable"
    fontSize: "5.5rem"
    fontWeight: 600
    lineHeight: 0.98
    letterSpacing: "-0.04em"
  section-heading:
    fontFamily: "Geist Variable"
    fontSize: "3.6rem"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  page-title:
    fontFamily: "Geist Variable"
    fontSize: "2.75rem"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  price-hero:
    fontFamily: "Geist Variable"
    fontSize: "3.5rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Geist Variable"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist Variable"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "28px"
  pill: "999px"
spacing:
  tray-pad: "8px"
  sheet-pad: "20px"
  band-gap: "150px"
  page-gutter: "24px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-quiet:
    backgroundColor: "{colors.tray}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
  tray:
    backgroundColor: "{colors.tray}"
    rounded: "{rounded.xl}"
    padding: "{spacing.tray-pad}"
  sheet:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.lg}"
  pill-good:
    backgroundColor: "{colors.savings-wash}"
    textColor: "{colors.savings-green}"
    rounded: "{rounded.pill}"
    height: "26px"
  pill-target:
    backgroundColor: "{colors.violet-wash}"
    textColor: "{colors.violet-ink}"
    rounded: "{rounded.pill}"
    height: "26px"
---

# Design System: Tagvello

## Overview

A calm, precise workspace for watching grocery prices, played as the polished category standard at the craft level of Apple and Stripe. Warm light grays carry the page; content sits on white sheets nested inside soft gray trays. One electric violet means "your target" and the primary action's focus; a separate deep green means money saved. The signature element is the step-shaped price line crossing a dashed target, used both as the landing hero and as every product's chart.

Built from the user's reference image (palette and type pinned by the user). Source of truth: `web/src/styles.css`, `web/src/pages/landing.css`, `web/src/pages/app.css`.

## Colors

### Primary

- **Violet `#4b3bff`**: targets (dashed target rules, target labels), the emphasized price line, focus rings, text selection. Never a fill for large regions. Text on violet washes uses violet-ink `#2a1fb8`.

### Secondary

- **Savings green `#0f7a55`**: only for a price at or below target, the cheapest store, and "good time to buy". On `#dcefe5` washes.

### Neutral

- Canvas `#ecebe7` page ground, tray `#e2e1dc` section panels, sheet `#f8f8f6` placeholder and thumbnail grounds, white for content sheets.
- Ink `#161616` text and primary buttons; ink-secondary `#3b3a37` supporting copy; stone `#67665f` captions, axis ticks, metadata.
- Caution `#8a5300` on `#f6e8cf` for stale prices and "above usual price".

### Named Rules

- **One meaning per color.** Violet is the user's target, green is savings. A price that reaches target turns green, not violet.
- **Sample data says so.** Any illustrative price is labeled as sample next to it.

## Typography

Geist (variable, self-hosted via `@fontsource-variable/geist`) for everything. Every price uses tabular figures (`.num`).

### Hierarchy

- Display (landing hero): 5.5rem / 600 / 0.98 / -0.04em, max 11ch.
- Section heading: up to 3.6rem / 600 / -0.035em.
- Page title (app): up to 2.75rem / 600.
- Price hero: up to 3.5rem / 600 / -0.04em, tabular.
- Body 16px / 400 / 1.5; supporting copy in ink-secondary; labels 13px stone.

### Named Rules

- **No eyebrows or kickers.** Headings carry themselves.
- **Sentence case everywhere**, including buttons and pills.

## Layout

- Content width `min(1200px, 100% - 48px)`. Landing bands separated by `clamp(88px, 12vw, 150px)`.
- Section heads are a two-column grid: heading left, one paragraph right, aligned to the bottom; single column under 960px.
- The landing hero is a stacked composition, not a split: copy and the working search on top, a full-bleed price panorama beneath, with the alert email sheet floating in the empty space at right.
- App pages: sticky blurred header, page title, then trays. Lists are rows in one sheet, never a grid of identical cards.

## Elevation & Depth

Depth comes from the tray-and-sheet nesting first; shadows are reserved for floating things.

### Shadow Vocabulary

- Sheet shadow (search bars): `0 1px 2px rgba(22,22,22,.05), 0 12px 32px -12px rgba(22,22,22,.18)`.
- Float shadow (popovers, alert email sheet, toast): `0 2px 6px rgba(22,22,22,.06), 0 28px 60px -20px rgba(22,22,22,.32)`.

### Named Rules

- **Border or shadow, never both.** Sheets in trays have neither.

## Shapes

Trays 28px, sheets 20px, rows and thumbnails 14px, inputs 10px, buttons, search bars, pills and segmented controls fully rounded.

## Components

### Buttons

Pill shaped, 44px (36px small, 52px large). Primary is ink on white text; quiet is tray gray; ghost is transparent with a 6% ink hover. Press scales to 0.97.

### Chips

Status pills, 26px: good (green), target (violet), watch (gray), stale (amber). A leading dot only on "good".

### Cards / Containers

Tray (gray, 8px padding, 28px radius) holding a white sheet (20px radius). The tray's head row holds a 16px title and any filter control.

### Inputs / Fields

Search is a white pill with sheet shadow and a violet focus wash. Money inputs are pills with a leading "$" and tabular digits.

### Navigation

Landing: logo, four anchor links, ghost "Sign in", primary "Try the demo". App: logo, pill tabs (active tab is a white pill), user email and sign out.

### Price line

Step chart: holds flat between observations, steps on change. Emphasized store in violet 3px; other stores 1.25px gray at 75% opacity; dashed violet target with its label; end dot green when at or below target, with an optional end price label.

## Do's and Don'ts

- Do keep exactly one orchestrated motion moment per page (the landing line reveal, end dot, then email sheet). Respect reduced motion with fades and end states.
- Do label sample prices. Don't invent user counts, savings totals or testimonials.
- Don't use gradient text, glass as decoration, one-sided accent borders, or sparklines in place of real charts.
- Don't nest cards inside cards; a sheet inside a tray is the only nesting.
