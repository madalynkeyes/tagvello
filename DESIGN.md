---
name: Tagvello
colors:
  canvas: "#e7eaf0"
  panel: "#dce1ea"
  soft: "#f3f5f8"
  white: "#ffffff"
  line: "#e3e6ec"
  ink: "#1d2232"
  ink-secondary: "#3a4054"
  stone: "#646b84"
  signal: "#e8492c"
  signal-ink: "#b5321a"
  signal-wash: "#fce6e1"
  sky: "#7ba2d6"
  sky-ink: "#2f5d9a"
  sky-wash: "#e3ecf8"
  savings-green: "#23835a"
  savings-wash: "#ddf0e6"
  caution-ink: "#8a5300"
  caution-wash: "#f6e8cf"
typography:
  display:
    fontFamily: "Geist Variable"
    fontSize: "5.5rem"
    fontWeight: 620
    lineHeight: 0.98
    letterSpacing: "-0.04em"
  section-heading:
    fontFamily: "Geist Variable"
    fontSize: "3.75rem"
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: "-0.04em"
  page-title:
    fontFamily: "Geist Variable"
    fontSize: "3rem"
    fontWeight: 560
    lineHeight: 1
    letterSpacing: "-0.04em"
  big-number:
    fontFamily: "Geist Variable"
    fontSize: "3.75rem"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.045em"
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
  md: "16px"
  lg: "22px"
  card: "28px"
  frame: "36px"
  pill: "999px"
spacing:
  frame-pad: "12px"
  card-pad: "22px"
  grid-gap: "12px"
  band-gap: "150px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
    height: "44px"
  button-accent:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
    height: "52px"
  button-white:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  frame:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.frame}"
    padding: "{spacing.frame-pad}"
  card:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-pad}"
  product-card:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.card}"
    padding: "8px"
  pill-good:
    backgroundColor: "{colors.savings-wash}"
    textColor: "{colors.savings-green}"
    rounded: "{rounded.pill}"
    height: "26px"
---

# Design System: Tagvello

## Overview

A friendly, photo-led grocery tracker in a cool slate palette with one signal red, modeled on the Twisty dashboard the user chose (Dec 8, 2026), with layout ideas from Somnia (phone hero), Pallet Ross (fanned product cards), Dream Decor (rounded photo grid with hover action), and Uifry/Imacof (featured banner, big numbers). Product photos carry the visual interest; the interface stays quiet around them.

Source of truth: `web/src/styles.css`, `web/src/pages/landing.css`, `web/src/pages/app.css`.

## Colors

### Primary

- **Signal red `#e8492c`**: the brand mark, the main call to action (Sign in with Google, Set target), your target line and chip, the cheapest-store highlight, the "lowest" badge. Text on its wash uses `#b5321a`.

### Secondary

- **Ink `#1d2232`** for text, primary buttons, and dark feature panels (best-deal banner, closing panel, selected store pill).
- **Sky `#7ba2d6`** for chart points that are not the highlight; on `#e3ecf8` for informational pills (Demo, Sample prices).
- **Savings green `#23835a`** only for at-or-below-target, savings and "good time to buy".

### Neutral

Canvas `#e7eaf0` page, panel `#dce1ea` for the large rounded frames that hold each page, soft `#f3f5f8` insets, white cards, line `#e3e6ec` hairlines, stone `#646b84` secondary text.

### Named Rules

- **Red is the action and the target.** Don't use it for errors or decoration.
- **Product tints are per product**, soft pastel tiles behind packshots (`tint` in `src/lib/sample.js`), never page-level color.
- **Sample data says so.**

## Typography

Geist (variable, self-hosted). Tabular figures on every price.

### Hierarchy

- Landing display 5.5rem / 620 / -0.04em, max 10ch, with the last word in signal red.
- Section headings 3.75rem / 620.
- App page title 3rem / 560.
- Big numbers (savings, product price) 3.75–4.25rem / 500–600 / -0.045em.
- Card titles 20px / 560; body 16px; labels 13px stone.

### Named Rules

- **No eyebrows or kickers.** Sentence case everywhere.

## Layout

- Pages sit inside a large rounded **frame** (panel color, 32–36px radius, 12px inset), with white cards on a 12px grid gap. This frame-and-cards rhythm is the Twisty signature.
- Landing: framed hero (copy left, phone and floating cards right), then a centered fanned-card section with live search, then alternating card sections, a three-card "how it works" row ending in an ink card, the build diagram, and an ink closing panel.
- Dashboard: title row; best-deal ink banner beside the price tracker (big number plus lollipop chart); product photo grid beside a side column (status tick bars, mini alert list).
- Product page: big tinted photo panel beside a white details card (brand, name, huge price, store pills, target form), then a full-width price history card with the 30-day range.

## Elevation & Depth

Depth comes from frame, card and photo tile nesting. Shadows only on floating things: hero floating cards and phone, fanned cards, hover-lifted product cards, menus and toasts.

- Float: `0 2px 6px rgba(29,34,50,.06), 0 30px 60px -22px rgba(29,34,50,.38)`.
- Sheet (search bars): `0 1px 2px rgba(29,34,50,.05), 0 12px 32px -14px rgba(29,34,50,.2)`.

## Shapes

Frames 32–36px, cards 28px, photo tiles 22px (inside cards, so the nested radius stays concentric), small thumbnails 12–18px or circles, buttons and inputs pills.

## Components

### Logo

Rounded capital T inside a left-pointing price tag with a punched hole (`src/components/Logo.jsx`), signal red, white letter; wordmark "tagvello" in Geist 620. Favicon: inverted on a red squircle.

### Buttons

Pills. Primary ink; accent signal red for the one main action per view; white on tinted or dark grounds; quiet and ghost for secondary.

### Product card

White 28px card, 8px padding, square photo tile on the product's tint, status pill top-left, "View details" white pill that rises in on hover or focus (always visible on touch), name, big price, store.

### Store pills

Selectable cards with store and price; the selected one is ink; the cheapest carries a red "Lowest" tab.

### Price line

Step chart. Highlighted store in ink, others gray, dashed red target with its label, end dot green when at or below target with the price beside it.

### Price tracker

Big savings number plus a lollipop per product (photo at the base, height by how far below usual); the deepest discount gets an ink stem, red dot and a "−17%" tag.

## Do's and Don'ts

- Do lead with product photos; real Kroger packshots in production, labeled sample data in the demo.
- Do keep one orchestrated motion moment on the landing hero (phone rises, notification drops, chart draws, cards float in) and respect reduced motion.
- Don't invent user counts, savings totals or testimonials.
- Don't use gradient text, glass as decoration, one-sided accent borders, or nested cards beyond frame → card → photo tile.
