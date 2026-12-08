---
version: 1
slug: "web-src-pages-landing-jsx"
primary_target: "web/src/pages/Landing.jsx"
related_targets: ["web/src/pages/Watchlist.jsx","web/src/pages/Product.jsx","web/src/pages/Alerts.jsx"]
---

Scope: the public landing page (Persuade) and the signed-in app screens (Operate: watchlist, product detail, alerts) of the Tagvello website.

Audience: everyday Smith's shoppers deciding whether to sign in; recruiters reviewing a portfolio; classmates at the Dec 16 demo. Action: search a real Smith's product and see its price, then sign in with Google to track it. Proof: live Kroger prices from the public search endpoint; sample data is labeled as sample. Constraints: no invented user counts, savings totals or testimonials.

## Direction contract

THESIS: The price line crossing your target is the whole product. The page refuses the category default of a headline beside a dashboard screenshot over a row of feature cards; instead one large, live price line steps down across the hero and crosses a dashed target, and the email it triggers lands.

OWN-WORLD: Warm light grays (#ECEBE7 canvas, #E2E1DC trays, #F8F8F6 surfaces), near-black ink, one electric violet for targets and the action, a separate deep green only for money saved. Geist type, tabular figures everywhere a price appears. Soft trays holding white sheets, black pill actions, step-shaped price lines, dashed target rules.

STORY: The visitor sees a price fall below a target and an email arrive, understands Tagvello watches every nearby store each morning, tries a real search, and signs in with Google to track it.

FIRST VIEWPORT: Left-aligned display headline "Buy it when the price is right." at about 5.5rem; one-line subcopy; a working search field with a black "Search Smith's" action directly under it, plus a quiet Google sign-in link. Behind and to the right, spanning about 60% of the width, the animated violet step line descends past the dashed target, and an email notification sheet slides in where it crosses.

FORM: Category standard played straight (standing exit, chosen by the user over two rolled directions), craft bar Apple and Stripe. seed:027de1d7ac7af2f1. Signature interaction: the price line draws in steps and crosses the target, triggering the alert sheet; in the app, the same line is the product detail chart. Motion grammar: exponential ease-out, one orchestrated hero moment, reduced-motion shows the end state.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
