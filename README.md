# Tagvello

**Find it once. Track it automatically. Buy it when the price is right.**

Tagvello is a web app that tracks the prices of products you want across different stores, records how those prices change over time, and emails you when a price drops below your target.

![Status](https://img.shields.io/badge/status-live-brightgreen)
![Platform](https://img.shields.io/badge/platform-Web-blue)
![Backend](https://img.shields.io/badge/backend-FastAPI-009688)
![Database](https://img.shields.io/badge/database-PostgreSQL-336791)
![Cloud](https://img.shields.io/badge/cloud-AWS-FF9900)

> ✅ **Status:** Live at **https://dcon3r5vx9tzi.cloudfront.net/** (try `/demo` without signing in). Final project for BYU C S 452 (Database Modeling Concepts).
>
> 🎥 **[Demo video](https://youtu.be/s8xEiFFyg1o)** · 📄 **[Final report](FINAL_REPORT.md)** · 📒 Hours: [`PROJECT_LOG.md`](PROJECT_LOG.md)

[![Watch the Tagvello demo on YouTube](https://img.youtube.com/vi/s8xEiFFyg1o/hqdefault.jpg)](https://youtu.be/s8xEiFFyg1o)

### Screenshots

<sub>From the live site's demo mode (sample data).</sub>

| | |
|:---:|:---:|
| ![Landing page: "Buy it when the price is right."](docs/images/screenshots/landing.jpg) | ![Dashboard: best deal, top deals on your list, and tracked products](docs/images/screenshots/dashboard.jpg) |
| **Landing page** | **Dashboard:** today's best deal and the top deals on your list |
| ![Product page: "Should I buy it?" says this sale isn't a deal](docs/images/screenshots/product.jpg) | ![Shopping list: where to shop and the list grouped by store](docs/images/screenshots/shopping-list.jpg) |
| **Product page:** "Should I buy it?" catches a sale that isn't a real deal | **Shopping list:** which store to go to, ready to print |

---

## Contents

1. [Project Summary](#1-project-summary)
2. [System Design](#2-system-design)
3. [Database Design (ERD)](#3-database-design-erd)
4. [My Goals](#4-my-goals)
5. [Daily Plan](#5-daily-plan-nov-20--dec-10)
6. [Technical Details](#6-technical-details)

---

## 1. Project Summary

### Purpose

- **Make price tracking across stores easy.** Save a product once instead of checking several store websites.
- **Get notified of price drops.** An email arrives when a price falls below the target you set.
- **See if "on sale" is actually a good price.** Compare today's price to the lowest, highest, and average prices recorded over time.
- **Know which store has the best price** for the same product right now.

### UI mockup

![Tagvello UI mockup showing the Watchlist and Product Details screens](docs/images/ui-mockup.png)

*Early concept with sample data. Source: [`docs/mockup/mockup.html`](docs/mockup/mockup.html)*

### How it's different from other price trackers

| Most price trackers | Tagvello |
|---|---|
| Follow one online retailer (Keepa and camelcamelcamel track Amazon) | Tracks **individual physical stores and online stores together**, so Provo Smith's, North Ogden Smith's, and Walmart.com are compared side by side |
| Focus on electronics and online goods | Starts with **groceries and household items** that people buy every week |
| Show the price the retailer advertises | Stores the **regular price and the promo price separately**, so a "sale" is checked against real history |
| Alert on one product at one retailer | **One alert watches every store** that carries the product |
| Keep their price history private | Builds **your own price dataset** that you can query and chart |

### MVP features

| Feature | What it does |
|---|---|
| 🔎 **Product search** | Search Smith's (Kroger) products by keyword and see the current price at nearby stores. Tracked products are matched to Walmart.com by UPC. |
| ⭐ **Watchlist** | Save the products you care about. Requires Google sign-in. |
| ⏰ **Automatic price checks** | A background job records the price of every watched product on a schedule, even when nobody has the site open. |
| 📈 **Price history** | A chart plus lowest, highest, and average prices, calculated with SQL from real recorded prices. |
| 🏪 **Store comparison** | The same product's price at each Smith's store and on Walmart.com, cheapest first, with a link to each store's product page. |
| 🔔 **Price alerts** | Set a target price and get an email when any store drops below it. |

### Goals for the app

- **Automate product research.** Stop re-checking store websites by hand.
- **Find the best deal** across nearby stores without visiting each one.
- **Buy at the right time.** Know whether to buy now or wait, based on real price history.
- **Save money on everyday purchases** by catching drops on groceries and household items.
- **Build a personal price dataset** that becomes more useful the longer it runs.

---

## 2. System Design

Tagvello has **two paths that share one database**:

- **User path:** what happens when you click something on the website.
- **Background path:** what runs on a timer to collect prices and send alerts, even when the site is closed.

Alert emails link back to the product's page on the website, which connects the two paths for the user.

![Tagvello system design: the user path and the background path share one PostgreSQL database](docs/images/system-design.png)

*Diagram source: [`docs/mockup/system-design.html`](docs/mockup/system-design.html)*

### Technologies at a glance

| Part | Technology | Role |
|---|---|---|
| Website | React + Vite, Recharts | Pages, forms, and price charts |
| Sign-in | Amazon Cognito (OAuth 2.0 with Google) | Lets users log in with their Google account |
| API | Python + FastAPI on AWS Lambda, behind API Gateway | Handles every request from the website |
| Database | PostgreSQL on Amazon RDS | Stores products, prices, watchlists, and alerts |
| Background job | EventBridge Scheduler + a worker Lambda | Collects prices and checks alerts on a timer |
| Price data | Kroger Public API (5 Smith's stores in Utah) and Walmart I/O Affiliate API (Walmart.com) | Real store-by-store prices, plus Walmart's own online price |
| Email | Amazon SES | Sends price-drop alerts |
| Infrastructure | AWS SAM | Defines all the AWS resources in one file |

---

## 3. Database Design (ERD)

The database is built around one main idea: a **product** (what something *is*, like a 2 lb block of cheddar) is stored separately from a **listing** (*where* it's sold, like that cheddar at Orem Smith's). Prices are recorded on listings, so the same product can have a different price at every store.

```mermaid
erDiagram
    RETAILERS ||--o{ STORES : operates
    PRODUCTS ||--o{ LISTINGS : "sold as"
    RETAILERS ||--o{ LISTINGS : offers
    STORES |o--o{ LISTINGS : "priced at"
    LISTINGS ||--o{ PRICE_OBSERVATIONS : records
    INGESTION_RUNS ||--o{ PRICE_OBSERVATIONS : produced
    USERS ||--o{ WATCHLIST_ITEMS : saves
    PRODUCTS ||--o{ WATCHLIST_ITEMS : "tracked in"
    WATCHLIST_ITEMS ||--o| ALERT_RULES : configures
    ALERT_RULES ||--o{ NOTIFICATION_EVENTS : triggers
    PRICE_OBSERVATIONS ||--o{ NOTIFICATION_EVENTS : "caused by"
    USERS ||--o{ DEVICE_TOKENS : "registers (later)"

    PRODUCTS {
        bigint id PK
        text name
        text brand
        text gtin UK "UPC-A, 12 digits (matches retailers)"
        text size
        text category
        text image_url
        timestamptz created_at
    }
    RETAILERS {
        int id PK
        text name UK
        text website
    }
    STORES {
        int id PK
        int retailer_id FK, UK "unique with external_location_id"
        text external_location_id UK "Kroger locationId, or 'online'"
        text name
        boolean is_online "true = website (Walmart.com)"
        text address_line1
        text city
        text state
        text postal_code
    }
    LISTINGS {
        bigint id PK
        bigint product_id FK "indexed"
        int retailer_id FK, UK "unique with store + external id"
        int store_id FK, UK "null if online only"
        text external_product_id UK "Kroger productId or Walmart itemId"
        text url "store's product page"
        timestamptz last_checked_at "null = never checked"
        timestamptz created_at
    }
    PRICE_OBSERVATIONS {
        bigint id PK
        bigint listing_id FK, UK "one price per listing per run"
        bigint ingestion_run_id FK, UK
        numeric regular_price "NUMERIC(10,2), > 0"
        numeric promo_price "sale price, null = no sale"
        text source "kroger_api / walmart_api / user_report (CHECK)"
        timestamptz observed_at "indexed with listing_id"
    }
    INGESTION_RUNS {
        bigint id PK
        timestamptz started_at
        timestamptz finished_at
        text status "running / succeeded / failed (CHECK)"
        int listings_checked
        int failures
    }
    USERS {
        uuid id PK
        text cognito_sub UK "Google login ID"
        text email
        boolean emails_enabled "false = all emails paused"
        timestamptz created_at
    }
    WATCHLIST_ITEMS {
        bigint id PK
        uuid user_id FK, UK "a user watches a product once"
        bigint product_id FK, UK
        bool active "false = removed (soft delete)"
        timestamptz created_at
    }
    ALERT_RULES {
        bigint id PK
        bigint watchlist_item_id FK, UK "one alert per item"
        numeric target_price "NUMERIC(10,2), > 0"
        bool enabled "false = emails off, target kept"
        timestamptz created_at
    }
    NOTIFICATION_EVENTS {
        bigint id PK
        bigint alert_rule_id FK, UK "one email per rule per price row"
        bigint triggering_observation_id FK, UK
        text status "pending / sent / failed (CHECK)"
        text error_message "why a send failed"
        timestamptz created_at
        timestamptz sent_at "set only when sent (CHECK)"
    }
    DEVICE_TOKENS {
        bigint id PK "planned, not in schema.sql yet"
        uuid user_id FK
        text push_token
    }
```

### The tables in groups

| Group | Tables | Question it answers |
|---|---|---|
| 🏪 **What is being sold** | `products`, `retailers`, `stores`, `listings` | What is it, and where can I buy it? |
| 💲 **Price data** | `price_observations`, `ingestion_runs` | What did it cost, and when did we check? |
| 👤 **Users and intent** | `users`, `watchlist_items`, `alert_rules` | Who wants what, at what price, and do they want emails right now? |
| 🔔 **Alert output** | `notification_events` | Who did we notify, and did the email send? |
| 📱 *Later* | `device_tokens` | Phone push notifications for a future mobile app |

### How the tables connect

*Example values are made up for illustration.*

| Relationship | Type | Example |
|---|---|---|
| Retailer → Stores | One to many | Smith's operates **Provo Smith's** and **Orem Smith's**. Walmart has one online store, **Walmart.com** (`is_online = true`) |
| Product → Listings | One to many | *Tillamook Medium Cheddar* is sold at 5 Smith's stores and on Walmart.com, so it has **6 listings**. A Kroger store brand has no Walmart listing |
| Store → Listings | One to many | Orem Smith's has thousands of listings. Online listings belong to the **Walmart.com** store row, so every listing has a store |
| Listing → Price observations | One to many | Cheddar at Orem Smith's: $9.99 Monday, $9.99 Tuesday, **$8.49 Wednesday** |
| Ingestion run → Price observations | One to many | The 6:00 AM run saved 40 prices |
| Users ↔ Products (through watchlist items) | Many to many | Bob watches cheddar and eggs, and many users can watch cheddar |
| Watchlist item → Alert rule | One to one (optional) | "Email me when cheddar is under **$9.00**". Setting a new target replaces the old one |
| Alert rule → Notification events | One to many | One email for each price drop that meets the rule |
| User → Everything they own | Cascading delete | Deleting Bob's account removes his watchlist items, alert rules, and notification events. Products and price history stay, because they aren't tied to a user |
| Price observation → Notification events | One to many | The **$8.49** price is the one that triggered Bob's email |

### Example: following one price drop through the database

1. At 6:00 AM, an **ingestion run** checks cheddar at Orem Smith's and saves a new row in `price_observations`: **$8.49**.
2. The worker finds Bob's **alert rule** ("under $9.00"), which belongs to his **watchlist item** for cheddar.
3. It creates one `notification_events` row that links Bob's alert rule to the exact $8.49 price row, then sends the email.
4. If the job runs again, a unique rule on (alert rule, price row) stops a second email.

### Schema changes after the class (Dec 14)

Plain SQL migrations in [`backend/migrations/`](backend/migrations/), each safe to run twice. `schema.sql` and `seed.sql` already include them for new databases.

| Migration | Change | Why |
|---|---|---|
| `002_north_ogden_store.sql` | Adds **North Ogden Smith's** and a listing there for every product already tracked | A new store only gets listings for products tracked after it exists, so existing products are backfilled with `INSERT ... SELECT DISTINCT` |
| `003_walmart.sql` | Adds `stores.is_online`, the **Walmart** retailer, and a **Walmart.com** store row (`external_location_id = 'online'`) | Online prices fit the same listing model as store prices |
| | Adds `price_observations.source` (`kroger_api`, `walmart_api`, `user_report`) | Every price says where it came from; `user_report` is ready for user-reported prices |
| | Converts `products.gtin` to **12-digit UPC-A** with the check digit, in SQL (`generate_series` over the digits) | Kroger sends 13 digits without a check digit, Walmart sends UPC-A, so one format makes matching a plain `=` |

**Design decision: an online store row instead of `store_id = NULL`.** `listings.store_id` could already be NULL for online listings, but ten queries join `stores` with an inner join, so NULL listings would silently disappear from comparisons, the shopping list, and alerts. A Walmart.com row in `stores`, marked with `is_online`, keeps every query working and lets the website label it "Online" instead of a city. The tradeoff is that `stores` now means "places you can buy," not only buildings.

**Walmart prices are only recorded when Walmart itself sells the item.** Walmart's API returns whichever seller holds the listing, which is often an outside seller charging much more (a Coke 12-pack at $17.99 vs $8.42 from Walmart). Those offers get no price; the website links to the product page instead.

---

## 4. My Goals

### What I want to learn

- **Database design for time-based data.** Model prices that change over time, and write SQL that answers real questions: window functions, indexes, and `EXPLAIN ANALYZE`.
- **OAuth 2.0 from start to finish.** Google sign-in through Amazon Cognito, login tokens (JWTs), and protecting API routes.
- **Deploying on AWS.** Lambda, API Gateway, EventBridge, RDS, and SES, all defined as infrastructure as code with AWS SAM.
- **Reliable background jobs.** Scheduled work that handles retries and API rate limits, and never sends the same alert twice.
- **Working with a third-party API.** The Kroger API, including its OAuth client-credentials flow.

### What I want finished by December 10

- [x] A deployed website where I can sign in with Google, search Smith's products, and add them to my watchlist
- [x] A scheduled worker collecting real prices from at least 2 Smith's stores (4 stores, daily at 6 AM)
- [x] A price history chart and store comparison on each product's page
- [x] An email alert when a price drops below my target
- [ ] A final report, a demo video, and 30–40 logged hours ([report](FINAL_REPORT.md))

---

## 5. Daily Plan (Nov 20 – Dec 10)

**Goal: 40 hours by December 10.** Fridays are the long work days (4 hours), and most other days are 2 hours. Sundays and Thanksgiving are off.

| Week | Mon | Tue | Wed | Thu | Fri | Sat | Hours | Milestone |
|---|---|---|---|---|---|---|---:|---|
| **Nov 16–21** | | | | ✅ Planning and initial design | Get a Kroger API key and test a price request; find Provo and Orem Smith's store IDs; Postgres in Docker; write the schema by hand **(4h)** | Alembic migrations; add the first retailer and store rows **(2h)** | 6 | Data access works |
| **Nov 23–28** | Kroger adapter: search products and get prices **(2h)** | Ingestion script saves prices for 10+ products at 2 stores. Run it daily from now on **(2h)** | SQL analytics: latest price, lows and averages with window functions; indexes and `EXPLAIN ANALYZE` **(2h)** | 🦃 Thanksgiving | FastAPI endpoints: search, watchlist, price history, store comparison, alert rules **(4h)** | pytest tests against a real Postgres **(2h)** | 12 | Backend works locally |
| **Nov 30–Dec 5** | AWS budget alert; Cognito user pool with Google sign-in **(2h)** | SAM template: RDS and the API Lambda; deploy and run migrations **(2h)** | EventBridge plus the worker Lambda: price checks run in the cloud **(2h)** | Alert checks without duplicates; SES email **(2h)** | React: Google login, search, watchlist, product page with chart and store comparison, alert settings **(4h)** | Host the site on S3 + CloudFront; test that a price drop sends an email **(2h)** | 14 | Full app runs on AWS |
| **Dec 7–10** | Polish: stale-data labels and error messages **(2h)** | Record a demo video; update the README and diagrams **(2h)** | Final report: what I learned, how I used AI, scaling, authentication, concurrency **(2h)** | Class channel post, final log, submit 🎉 **(1h)** | | | 7 | **Final project due Dec 10** |

**Planned: 39 hours from Nov 20 on, plus 3 hours logged through Nov 19 = 42 hours.**

---

## 6. Technical Details

<details>
<summary><b>Data sources</b></summary>

| Source | Status | Notes |
|---|---|---|
| **Kroger Public API** (Smith's in Utah) | 🟢 Live | Free developer account using OAuth 2.0 client credentials. Prices are per store, with regular and promo prices. **Primary MVP source.** |
| **Walmart I/O Affiliate API** (Walmart.com) | 🟢 Live | Free; requests are signed with an RSA key. One national online price per item, looked up by UPC (20 items per call). Only Walmart-sold offers are recorded. |
| **Walmart OPD API** (local Walmart stores) | 🔵 Later | Prices for a specific Walmart store or ZIP code. Invite-only: needs an Impact affiliate account and approval. |
| **Best Buy Products API** | 🟡 Pending | Requires approval. No longer issues keys to Gmail- or Yahoo-type addresses. |
| **eBay / Amazon** | ⚪ Not in MVP | Access requirements don't fit the timeline. |

No unauthorized scraping. Every saved price records where it came from and when it was checked.
</details>

<details>
<summary><b>Engineering highlights</b></summary>

- **One request per listing.** If 100 users watch the same product, the worker fetches its price once per run, not 100 times. Walmart.com listings are batched, 20 items per API call.
- **Exact UPC matching across retailers.** A Walmart result only counts if its UPC-A equals the product's, so similar items (a single banana for a bunch) are rejected.
- **No duplicate alerts.** A unique rule on (alert rule, triggering price) means a retried job can't send the same email twice.
- **SQL price analytics.** Window functions calculate price changes, lows, and averages inside the database.
- **Money stored as `NUMERIC`**, never floating point. All times are stored in UTC.
- **Fast latest-price lookups** using an index on (listing, observed time).
</details>

<details>
<summary><b>Keeping AWS costs low</b></summary>

- **No NAT gateway.** It would be the most expensive item for a project this size.
- **Pay-per-use services.** Lambda, API Gateway, EventBridge, and SES cost almost nothing at this scale. Cognito is free up to 10,000 monthly users.
- **The database is the main cost.** It runs on one small instance paid from AWS Free Tier credits.
- **An AWS Budget alert** is set up from day one.
</details>

<details>
<summary><b>Planned repository structure</b></summary>

```text
tagvello/
├── backend/
│   ├── app/          # FastAPI routes, Kroger and Walmart adapters, pricing, alert logic
│   ├── worker/       # Scheduled price-collection job
│   ├── migrations/   # Plain SQL migrations (001-003)
│   ├── tests/
│   └── template.yaml # AWS SAM infrastructure
├── web/              # React + Vite website
├── docs/             # Project brief, mockups, images
├── PROJECT_LOG.md
└── README.md
```
</details>

<details>
<summary><b>After the class</b></summary>

- Alerts for a minimum percentage drop
- A mobile app (React Native + Expo) with push notifications, using the same API
- ~~A second retailer~~ Walmart.com added Dec 14; Best Buy and local Walmart stores (OPD API) next
- More Smith's stores: North Ogden added Dec 14
- Deal scores such as "lowest price in 30 days"
</details>

---

Built by **Madalyn Keyes Acevedo** · BYU Software Engineering · C S 452 Final Project
