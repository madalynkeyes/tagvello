# Tagvello: Final Report

**C S 452: Database Modeling Concepts · Madalyn Keyes Acevedo · December 2026**

🌐 **Live site:** https://dcon3r5vx9tzi.cloudfront.net/ (try the demo without signing in at `/demo`)
📒 **Hours log:** [`PROJECT_LOG.md`](PROJECT_LOG.md) · 📘 **Design and ERD:** [`README.md`](README.md)

---

## 1. Project summary

Tagvello is a web app that tracks the prices of groceries and household items at every Smith's store near me, records each price in PostgreSQL every morning, and emails me when an item drops to my target price. Because it keeps the full price history, it can also tell whether an "on sale" price is actually a good deal, and which store to shop at for my whole list.

---

## 2. Diagrams

### System design

Two paths share one database: the **user path** (website → API → database) and the **background path** (a daily worker that collects prices from Kroger and sends alert emails).

![Tagvello system design](docs/images/system-design.png)

### Database (ERD)

The full ERD with every column, key, and constraint is in the [README](README.md#3-database-design-erd). The core idea: a **product** (what something is) is separate from a **listing** (where it's sold), and prices are recorded on listings as **price observations**, so the same product can have a different price history at every store.

```mermaid
erDiagram
    PRODUCTS ||--o{ LISTINGS : "sold as"
    STORES |o--o{ LISTINGS : "priced at"
    LISTINGS ||--o{ PRICE_OBSERVATIONS : records
    INGESTION_RUNS ||--o{ PRICE_OBSERVATIONS : produced
    USERS ||--o{ WATCHLIST_ITEMS : saves
    PRODUCTS ||--o{ WATCHLIST_ITEMS : "tracked in"
    WATCHLIST_ITEMS ||--o| ALERT_RULES : configures
    ALERT_RULES ||--o{ NOTIFICATION_EVENTS : triggers
    PRICE_OBSERVATIONS ||--o{ NOTIFICATION_EVENTS : "caused by"
```

### How "Is this sale a good price?" is decided

One SQL query per request computes this for every store. The `CASE` checks the rules in order, and the first match wins:

```mermaid
flowchart LR
    A[Latest price at a store] --> B{Fewer than 3 checks<br/>or under 7 days?}
    B -- yes --> N[Still learning]
    B -- no --> C{Lowest recorded,<br/>or 5%+ below average?}
    C -- yes --> Y[Good price: buy now]
    C -- no --> D{On sale but less than<br/>2% below average?}
    D -- yes --> F[Sale, not a deal]
    D -- no --> E{5%+ above average?}
    E -- yes --> W[Above usual: wait]
    E -- no --> R[Normal price]
```

---

## 3. Demo

> 🎥 **TODO: add the demo video or GIF link here.**
> Suggested flow (about 2 minutes): landing page → demo mode → dashboard with deal tags and top deals → a product page with the price history and the "Should I buy it?" verdict → shopping list (where to shop, print) → price alerts → sign in with Google and track a real product → the alert email.

---

## 4. What I learned

1. **Designing a database for data that changes over time.** Separating *products* from *listings* from *price observations* is what made everything else possible: per-store prices, history charts, and deal scores all come from the same `price_observations` table. I stored money as `NUMERIC(10,2)` (never floats) and times in UTC, and learned the SQL that makes time-series data useful: `DISTINCT ON` for "latest price per listing," `LAG()` window functions for price changes, CTEs to build a query in steps, and an index on `(listing_id, observed_at DESC)` that I checked with `EXPLAIN ANALYZE`. A small but real lesson: a column alias can't be used in the same `SELECT` that defines it, so to classify `pct_vs_avg` with a `CASE` I had to compute it in one CTE and decide in the next.

2. **Letting the database enforce the rules.** Unique constraints and `ON CONFLICT` turned problems that are hard in application code into one line of SQL: a user can't watch the same product twice, a product has only one alert rule, a worker run can't record the same listing twice, and the same price drop can never send a second email (`UNIQUE (alert_rule_id, triggering_observation_id)`). Writing tests against a **real** Postgres database (not mocks) caught bugs I wouldn't have found otherwise, including a wrong condition in my own Kroger-failure handling and a wrong expected value in one of my own tests.

3. **OAuth 2.0 and authentication from start to finish.** I set up Google sign-in through Amazon Cognito, traded an authorization code for tokens by hand, decoded the ID token's claims (`iss`, `aud`, `sub`, `exp`), and protected the API with a JWT authorizer. Debugging taught me the most: the dashboard failed because the browser's CORS **preflight** (`OPTIONS`) request is sent *without* a token, so the authorizer rejected it. That needed its own unauthenticated route.

4. **Infrastructure as code on AWS.** Everything (RDS Postgres, two Lambdas, API Gateway, EventBridge Scheduler, Cognito, SES, S3 + CloudFront) is defined in one AWS SAM template, so one command deploys it all. I learned to read CloudFormation errors (my first deploy failed because a Postgres version wasn't offered in `us-west-2`), the difference between `!Ref` and `!GetAtt`, and how to keep costs near zero (no NAT gateway, pay-per-use services, a budget alert).

5. **Performance problems show up at real scale, and the fix is often "do it in one query."** With 17 products on my own list, some dashboard cards were missing their verdict. The dashboard was sending 17 requests at the same moment, one per product, and my AWS account's Lambda concurrency limit (about 10 at once) rejected the extras. This is the classic **N+1 request problem**. I fixed it by rewriting the queries to take a *list* of product IDs (`WHERE product_id = ANY(%s)`), adding batch endpoints for the whole watchlist, and caching reads for 5 minutes in the browser. The dashboard went from **19 API calls to 3**, and switching back to a page makes **0**.

---

## 5. Does the project integrate with AI?

**Not yet.** Tagvello's features are built on SQL and explicit rules, not AI. The "is this a good deal?" verdict, for example, is a transparent `CASE` expression over recorded prices, so a user can see exactly why it says "buy" or "wait."

**Planned AI features** (in my roadmap):
- **"You might also like" suggestions**, starting with simple same-category recommendations, then embeddings of product names stored with pgvector to find similar items.
- **Paste any product link**: use a model to identify the product from a retailer page so it can be matched across stores.

---

## 6. How I used AI to build the project

I used **Claude** (Anthropic) as a pair programmer throughout, in Claude Code and the Claude app. I split the work deliberately based on what I wanted to learn:

| I wrote (with step-by-step guidance and reviews) | Claude wrote (with me directing and reviewing) |
|---|---|
| The schema, the analytics SQL, and the deal-score query | The React frontend: landing page, dashboard, product page, shopping list, alerts, profile |
| Watchlist and alert endpoints, alert matching SQL, the batch endpoints | The SES email sender and the profile page backend |
| Google sign-in (Cognito, JWT authorizer, `auth.py`) | Most of the first AWS SAM template, which I then deployed and debugged |
| The S3 + CloudFront hosting template | UI fixes, the demo mode, and the browser-side cache |
| Real-Postgres tests (fixtures, most test cases) | Additional test cases and reviews of mine |

**How it helped:**
- **Planning and design.** Brainstorming the project, choosing data sources, cost-checking AWS vs. other hosts, designing the ERD, and building a day-by-day plan.
- **Learning by doing.** For the parts I wanted to learn, I asked for the *approach* and wrote the code myself. Claude reviewed it and explained my mistakes (for example, using a numeric column as a boolean, and a backwards comparison in my fake-sale rule) instead of rewriting it.
- **Debugging.** Claude helped me trace the CORS preflight failure, a sign-out race condition, and the Lambda concurrency throttling by reading browser and network output.
- **Speed on the parts I cared less about learning.** The frontend would have taken me far longer than the time I had; directing and reviewing it let me spend my hours on the database and AWS.

**What I watched out for:** I checked AI-written code by running it, testing it against a real database, and reading the diffs before committing. AI suggestions were sometimes wrong in small ways (an expected value off by a cent of rounding, a CSS class that collided with another page), and the tests and visual checks caught them.

---

## 7. Why this project is interesting to me

> ✏️ **Draft. Rewrite this in your own words.**

I'm the person who checks a store's website three times before buying something, and I never know whether a "sale" is actually a good price or the normal price with a yellow tag. Existing price trackers focus on Amazon and electronics, but most of my spending is on groceries and household items, and those prices are different at every store. I also love turning my own data into something useful and good-looking. Tagvello combines all of that: a real database of prices that becomes more valuable every day it runs, a design I'm proud of, and a tool my family and I will keep using after the class ends. It was also a chance to learn AWS, OAuth, and production SQL on a project I actually care about.

---

## 8. Failover, scaling, performance, authentication, and concurrency

### Failover and reliability

- **Retries with backoff for the Kroger API.** The Kroger client retries `429` and `5xx` responses up to 3 times, honoring `Retry-After`, and refreshes its OAuth token once on a `401`.
- **One store failing doesn't break the app.** When a user adds a product, a Kroger error at one store is counted and skipped. The API returns `404` only when every store answered and none carry it, and `503` ("try again") when some store didn't answer.
- **The daily worker survives partial failures.** Each run is recorded in `ingestion_runs` *before* it starts, and each listing is saved in its own transaction. One failed listing is rolled back and counted in `failures` while the rest of the run continues. The run's status (`succeeded` / `failed`) and counts show exactly what happened.
- **Alert emails are at-least-once, never duplicated.** A `notification_events` row is created with `ON CONFLICT DO NOTHING` against a unique rule, then marked `sent` or `failed` (with the error saved) and committed per email, so a crash or retry never sends the same drop twice.
- **The website retries busy responses.** Reads that get a `503`/`429` from AWS retry up to 3 times with growing, jittered waits.
- **Known limits (cost tradeoffs for a class project):** the database is a single `db.t4g.micro` RDS instance without Multi-AZ, with 1-day automated backups. For real users, the next steps are Multi-AZ or a read replica, longer backup retention, and CloudWatch alarms on errors.

### Scaling

- **Serverless where possible.** The API and worker are AWS Lambda functions behind API Gateway, which scale automatically and cost nothing when idle. The website is static files on S3 + CloudFront.
- **Work scales with listings, not users.** The worker fetches each listing's price **once per run**, no matter how many users watch that product. 100 users watching the same cheese is one API call, not 100.
- **Batch endpoints instead of N+1 requests.** The dashboard and shopping list each load a user's whole watchlist with one request and one set-based query (`WHERE product_id = ANY(%s)`), so a 100-item list costs the same number of requests as a 1-item list.
- **What would need to change at larger scale:** each Lambda opens its own database connection, so many concurrent users would need **RDS Proxy** (connection pooling), plus a higher Lambda concurrency quota. More stores would multiply Kroger calls per run, so the worker would need batching within Kroger's rate limits.

### Performance

- **Indexes for the hot queries:** `(listing_id, observed_at DESC)` on `price_observations` makes "latest price per listing" (`DISTINCT ON`) fast, and `listings(product_id)` speeds up per-product lookups. I checked query plans with `EXPLAIN ANALYZE`.
- **Analytics in SQL, not Python.** Averages, lows, highs, price changes (`LAG`), and deal verdicts are calculated inside Postgres and returned ready to display.
- **Fewer, cheaper requests.** Measured on the live site: dashboard **19 → 3** API calls, shopping list **1** new call, **0** when switching back within 5 minutes (browser cache; any change the user makes clears it). Prices only change once a day, so caching reads is safe.
- **Static assets** are cached by CloudFront for a year (file names are hashed), while `index.html` is never cached, so deploys show up immediately.

### Authentication and authorization

- **Google sign-in through Amazon Cognito** using the OAuth 2.0 **authorization code flow with PKCE** (no client secret in the browser).
- **API Gateway verifies every token** with a JWT authorizer (signature, issuer, audience, expiry) before the request reaches my code. `auth.py` then reads the verified claims (`sub`, `email`) and creates the user on first sign-in.
- **Public vs. private routes:** product search, price history, and stats are public (they're about products, not people). Watchlists, alerts, and profile routes require a token. CORS preflight (`OPTIONS`) has its own unauthenticated route.
- **Every user-data query is scoped to the signed-in user** (`WHERE user_id = %s`), and tests prove users can't see, change, or delete each other's items or alerts.
- **No dev shortcuts in production:** an `AUTH_MODE` setting makes sure the cloud never falls back to the local test user.
- **Deleting an account cascades** to that user's watchlist, alerts, and notifications, while shared product and price history stays.

### Concurrency

- **Constraints instead of locks.** Uniqueness is enforced by the database, so two requests racing to do the same thing can't create duplicates:
  - `UNIQUE (user_id, product_id)` with `ON CONFLICT DO UPDATE` for watchlist adds (re-adding a removed item reactivates it)
  - `UNIQUE (gtin)` for products, so two users tracking the same item share one product row
  - `UNIQUE (watchlist_item_id)` for alert rules (one target per item, upserted)
  - `UNIQUE (listing_id, ingestion_run_id)`, so a worker retry can't record a price twice
  - `UNIQUE (alert_rule_id, triggering_observation_id)`, so the same drop can't trigger two emails
- **Short transactions.** The watchlist add commits the item *before* calling Kroger for first prices, so a slow or failed external call never holds a transaction open. The worker commits per listing.
- **Soft delete** (`active = false`) avoids races between removing an item and the alert checker reading it. The checker skips inactive items.
- **Client-side limits.** Where the site still makes several requests (fallback paths), it sends at most 4 at a time.

---

## 9. Testing

**55 automated tests** run against a real PostgreSQL test database (in Docker), with a fake Kroger client swapped in through FastAPI dependency overrides. They cover the watchlist (adding, removing, re-adding, Kroger failures at one or all stores), user isolation, alerts and toggles, the profile endpoints, every deal-verdict rule, and the batch endpoints. A guard refuses to run unless the database name ends in `_test`, so tests can never touch real data.

---

## 10. What's next

Tagvello is live, and I plan to keep using and improving it after the class: a custom domain and branded emails, more stores and retailers (through official APIs), filtering the watchlist by store, a feedback form, better alert emails, a first-time tutorial, an admin dashboard for errors and costs, and eventually AI product suggestions and a mobile app.
