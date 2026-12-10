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

This shows each table's keys; the full ERD with every column and constraint is in the [README](README.md#3-database-design-erd). The core idea: a **product** (what something is) is separate from a **listing** (where it's sold), and prices are recorded on listings as **price observations**, so the same product can have a different price history at every store.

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
    PRODUCTS {
        bigint id PK
        text gtin UK
    }
    STORES {
        int id PK
        text city
    }
    LISTINGS {
        bigint id PK
        bigint product_id FK
        int store_id FK
    }
    PRICE_OBSERVATIONS {
        bigint id PK
        bigint listing_id FK
        bigint ingestion_run_id FK
        numeric regular_price
        numeric promo_price
        timestamptz observed_at
    }
    INGESTION_RUNS {
        bigint id PK
        text status
    }
    USERS {
        uuid id PK
        text email
    }
    WATCHLIST_ITEMS {
        bigint id PK
        uuid user_id FK
        bigint product_id FK
        bool active
    }
    ALERT_RULES {
        bigint id PK
        bigint watchlist_item_id FK
        numeric target_price
    }
    NOTIFICATION_EVENTS {
        bigint id PK
        bigint alert_rule_id FK
        bigint triggering_observation_id FK
        text status
    }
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

1. **Taking an app from my laptop to the internet.** I started with Postgres in a local Docker container, moved it to AWS, and ended with a live website where people can create an account and use it. I ran and debugged every deploy, and I now understand how the pieces connect (database, API, background worker, schedule, sign-in, hosting). AI wrote most of the original AWS configuration, and I couldn't recreate all of it on my own yet, but I wrote the website hosting and sign-in parts myself.
2. **Turning a database into an API.** I learned to build endpoints around the data a feature needs, like the watchlist, alerts, and removing items without losing their history.
3. **Writing complex SQL queries.** For example: the latest price per store, price changes over time, and deciding whether a sale is actually a good price, with the database doing the math instead of Python.
4. **Writing tests.** I set up a separate test database and wrote tests that check real behavior, including what happens when a store's API fails. My own tests caught bugs in my code.
5. **How sign-in works (OAuth).** I set up Google sign-in, looked inside the tokens it returns, and protected the API so each person only sees their own data. I also debugged two sign-in problems myself: the dashboard not loading after sign-in, and sign-out sending me back to the page I was on.
6. **How data pipelines, APIs, and workers fit together, and what they cost.** A scheduled worker collects prices every morning so the website only reads from my own database. I compared hosting options to keep costs low, and learned that a "free" cloud account still spends credits (my database uses most of them).
7. **Requests vs. queries, and why batching matters.** When my dashboard got slow with 17 products, I learned the difference between a request from the browser, a database query, and a call to an outside API, and why one request that gets everything beats one request per item.
8. **How to work with AI on a real project.** I learned to give AI clear product and design direction (I directed the whole frontend design without writing it), and to decide which parts to do myself so I'd actually learn them.
9. **Real projects take a long time, even with AI.** Most of the time went to planning, finding the right resources, piecing them together, testing each piece, understanding how they fit, and deciding what to do myself versus what to hand off.

### Where I grew, and what I'd do differently

I'm most proud of the **schema, the SQL queries, the endpoints, and the tests**, because I wrote them and can explain every line. If I started over, I would **design the original schema and system myself first** and then ask AI to review it. Early on, I asked for advice and got a finished design back. It worked well, but I missed the chance to learn from my own database design mistakes, which is the skill I most want to grow next.

---

## 5. Does the project integrate with AI?

**Not yet.** Tagvello's features are built on SQL and explicit rules, not AI. The "is this a good deal?" verdict, for example, is a transparent `CASE` expression over recorded prices, so a user can see exactly why it says "buy" or "wait."

**Planned AI features** (in my roadmap):
- **"You might also like" suggestions**, starting with simple same-category recommendations, then embeddings of product names stored with pgvector to find similar items.
- **Paste any product link**: use a model to identify the product from a retailer page so it can be matched across stores.

---

## 6. How I used AI to build the project

I used **Claude** (Anthropic) as a pair programmer throughout. I chose what to hand off based on what I wanted to learn:

| Mostly me | Mostly Claude (I directed and reviewed) |
|---|---|
| Endpoints: watchlist, alerts, removing items, the batch endpoints | Original system design and schema (I asked for advice and got a design back; I then wrote parts of the schema by hand) |
| SQL: analytics, alert matching, and the deal verdict query | The website: every page, from my design direction |
| The test setup and most watchlist and alert tests | The first AWS configuration, the Kroger API client, and the email sender |
| Google sign-in, website hosting, deploying and debugging | Some tests, code reviews of my work, and diagnosing a slow-dashboard bug |

**How it helped:**
- **Learning by asking.** For the parts I wanted to learn, I asked for the approach, wrote the code, and asked questions until I understood it. Claude reviewed my work and usually pointed out my bugs for me to fix, though sometimes it handed me corrected code.
- **Speed where I didn't need depth.** Handing off the frontend let me spend my hours on the database, the backend, and AWS.
- **A second set of eyes.** Reviews caught things I would have missed, like a wrong import that would have crashed the API.

**What I watched out for:** I checked AI-written code by running it, testing it against a real database, and looking at the site before committing. The AI made small mistakes too (a wrong expected value in a test, a style that broke another page), and testing caught them.

---

## 7. Why this project is interesting to me

Life is full of small decisions I don't have time to research, and buying groceries is one I make every week. Is this sale actually a good price? Which store has it cheapest? Did I miss the week it was on sale? Tagvello answers those questions for me. It watches the items my husband and I buy, tells me when one reaches my price, shows whether a sale is really a deal, and builds a shopping list for the cheapest trip. We shop online a lot, so we wanted one place that keeps all our favorite and wanted items and does the tracking for us.

I also wanted to build something from start to finish that real people can use and enjoy, not just an assignment, and to learn technologies I hadn't used before, like AWS, Google sign-in, and cloud databases.

---

## 8. Failover, scaling, performance, authentication, and concurrency

### Failover
- **Retry, then give up gracefully.** Calls to outside services are retried a few times. If one store still fails, the app works with the stores that answered.
- **One failure doesn't stop the job.** The daily worker saves each price on its own, so one bad item is skipped and logged while the rest still save.
- **Never send the same email twice.** Each alert is recorded before it's sent, so a crash or retry can't email someone twice for the same price drop.
- **Known limit:** the database runs on one small server with short backups to keep costs low. Real users would need a standby copy and longer backups.

### Scaling
- **Serverless.** The API and worker run only when needed and scale automatically.
- **Work grows with products, not users.** Each product's price is fetched once a day, no matter how many people watch it.
- **Batch, don't loop.** A page asks for everything it needs in one request instead of one per item, so a long list costs the same as a short one (dashboard: 19 requests → 3).
- **Next limit:** many users at once would need database connection pooling and a higher limit on simultaneous requests.

### Performance
- **Indexes on the most common lookups**, like "latest price for this item at this store."
- **Let the database do the math.** Averages, price changes, and deal verdicts are calculated in SQL, close to the data.
- **Cache what rarely changes.** Prices update once a day, so the website reuses recent answers for a few minutes instead of asking again.

### Authentication
- **Sign in with Google** through a trusted provider (Amazon Cognito), so Tagvello never stores passwords.
- **Every request is checked.** The API verifies the sign-in token before any private data is touched.
- **You only see your own data.** Every query for personal data is limited to the signed-in user, and tests check that users can't see or change each other's items.

### Concurrency
- **The database enforces the rules.** Unique constraints mean two requests at the same moment can't create duplicates (for example, adding the same product twice keeps one item).
- **Keep transactions short.** Slow calls to outside services happen after saving, so they never hold the database up.

---

## 9. Testing

**55 automated tests** run against a real PostgreSQL test database, with a fake Kroger API so tests don't depend on the internet. They cover the watchlist, alerts, the profile page, every deal-verdict rule, the batch endpoints, and users only seeing their own data. I built the test setup and wrote most of the watchlist and alert tests; Claude wrote the profile and batch tests and some of the deal-verdict tests. Tests refuse to run against anything but the test database, so they can never touch real data.

---

## 10. What's next

Tagvello is live, and I plan to keep using and improving it after the class. Smith's was the starting point because Kroger offers a free public API; next I want to add the stores we actually shop at (through official APIs), a custom domain and branded emails, filtering the watchlist by store, a feedback form, better alert emails, a first-time tutorial, an admin dashboard for errors and costs, and eventually AI product suggestions and a mobile app.
