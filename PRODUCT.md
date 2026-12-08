# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite single-page app in `web/`, Recharts for price charts (planned in README). Talks to the existing FastAPI API (AWS Lambda + API Gateway) with Amazon Cognito Google sign-in. Hosting: S3 + CloudFront (confirmed Dec 8, 2026).

## Users

Shoppers who buy groceries and household items every week and would rather wait for a real deal than re-check store websites. Today that means Smith's (Kroger) stores in Utah (for example Provo and Orem); the stated direction is broader shoppers and more retailers later. The builder (a BYU software engineering student) is also a daily user.

The public landing page speaks to three audiences at once: real new users deciding whether to sign in, recruiters looking at it as a portfolio piece, and classmates at the C S 452 demo (Dec 16, 2026).

## Product Purpose

Find it once. Track it automatically. Buy it when the price is right. Tagvello saves products to a watchlist, records every observed price at every nearby store on a schedule, and emails the user when any store drops to or below their target. Success: the user stops checking store sites by hand and buys at a price they know is genuinely good.

## Positioning

- Compares individual physical stores side by side (Provo Smith's vs Orem Smith's), not one online retailer.
- Starts with groceries and household items bought every week, not electronics.
- Stores regular price and promo price separately, so a "sale" is judged against real recorded history.
- One alert watches every store that carries the product.
- Builds the user's own price dataset (lowest, highest, average computed in SQL from recorded prices).

## Operating Context

- Background worker checks prices daily (AWS Lambda); data comes from the Kroger Public API.
- Alert emails (Amazon SES) link back to the product's page on the website.
- Alert behavior: email once when a price drops to or below target; email again only after it rises above and drops again.
- Removing a watchlist item is a soft delete.

## Capabilities and Constraints

API endpoints available: product search (`/products/search`), store comparison (`/products/{id}/stores`), price history (`/products/{id}/history`), deal stats (`/products/{id}/stats`), watchlist list/add/remove (`/watchlist`), alerts list/create/delete (`/alerts`, `/watchlist/{id}/alerts`). Watchlist and alerts require Google sign-in.

Pricing can be current, stale, or unavailable; the UI must distinguish these. Price history is daily observations, so prices change in steps.

## Brand Commitments

- Name: Tagvello. Tagline: "Find it once. Track it automatically. Buy it when the price is right."
- Visual standard (chosen Dec 8, 2026, over two rolled concept directions): the calm, polished category standard, played straight, at the craft level of Apple and Stripe. Palette and type pinned by the user's reference: warm light grays, near-black, one electric violet accent, a clean grotesk sans.
- Logo concept the user likes: a V whose right stroke carries a price tag (to be recolored; final mark drawn by the user in Illustrator).

## Evidence on Hand

- Real store-by-store prices from the Kroger API for products the user tracks. Product images come from the Kroger API.
- No testimonials, user counts, or savings totals exist. Do not invent them.

## Product Principles

1. Trust the history, not the sticker: every claim about a deal comes from recorded prices.
2. Effortless after the first save: the product does the checking.
3. Store-level truth: show where the price is, not just what it is.
4. Quiet until it matters: alerts are rare and meaningful.
