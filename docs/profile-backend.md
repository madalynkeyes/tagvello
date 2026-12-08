# Profile page: backend guide

The profile page (`web/src/pages/Profile.jsx`) is built and works in the demo. It calls four endpoints that don't exist yet. This guide walks through adding them. The SQL and endpoint bodies are yours to write; the shapes below are what the frontend expects, so keep them exactly.

Estimated time: 2–3 hours, including tests.

## The API contract

| Call | Body | Returns |
|---|---|---|
| `GET /me` | none | `Me` (below) |
| `POST /me/settings` | `{"emails_enabled": false}` | `Me`, after saving |
| `GET /me/export` | none | CSV text (`text/csv`), columns `product,size,store,price,observed_at` |
| `DELETE /me` | none | `204 No Content` |

`Me` is:

```json
{
  "email": "you@gmail.com",
  "created_at": "2026-11-20T18:02:11Z",
  "emails_enabled": true,
  "items_tracked": 6,
  "alerts_on": 5,
  "emails_sent": 7
}
```

`POST` instead of `PATCH` for settings is on purpose: your API Gateway CORS config only allows `GET, POST, DELETE`. `/me` routes are covered by the `/{proxy+}` route, so they already require a Google sign-in. No template changes needed.

## Step 1: add the column

There's no Alembic yet, so this is a plain SQL change in two places:

1. Add `emails_enabled BOOLEAN NOT NULL DEFAULT true` to the `users` table in `schema.sql`, so new databases get it.
2. Run the matching `ALTER TABLE users ADD COLUMN ...` once against your local Docker database, your `tagvello_test` database, and RDS.

Why `NOT NULL DEFAULT true`: existing users keep getting emails, and the app never has to handle a null.

## Step 2: schemas

In `app/schemas.py`, add two Pydantic models:

- `Me`: the six fields above. `created_at` is a `datetime`, the three counts are `int`.
- `MeSettings`: just `emails_enabled: bool`.

## Step 3: the router

Create `app/routers/me.py` with `router = APIRouter(prefix="/me", tags=["me"])`, and register it in `app/main.py` next to the other `include_router` lines. Every endpoint takes `user: dict = Depends(get_current_user)` and `conn = Depends(get_conn)`, like `alerts.py`.

**`GET /me`.** One query that returns the user's row plus three counts. Hints:
- `items_tracked`: count of the user's `watchlist_items` where `active = true`.
- `alerts_on`: count of `alert_rules` that are `enabled`, joined through active watchlist items.
- `emails_sent`: count of `notification_events` with `status = 'sent'`, joined `notification_events → alert_rules → watchlist_items`.
- Scalar subqueries in the `SELECT` (`(SELECT count(*) FROM ...) AS items_tracked`) keep it to one round trip.

**`POST /me/settings`.** `UPDATE users SET emails_enabled = %s WHERE id = %s`, then return the same thing `GET /me` returns. Pulling the `GET /me` query into a helper function (like `fetch_watchlist` in `watchlist.py`) lets both endpoints share it.

**`GET /me/export`.** Join the user's active watchlist items to `products`, `listings`, `stores` and `price_observations`, ordered by product name, then store, then time. Use the observation's effective price (promo if present, else regular), the same rule `pricing.py` uses. Write the rows with Python's `csv` module into an `io.StringIO`, and return:

```python
Response(
    content=buffer.getvalue(),
    media_type="text/csv",
    headers={"Content-Disposition": 'attachment; filename="tagvello-price-history.csv"'},
)
```

**`DELETE /me`.** `DELETE FROM users WHERE id = %s`, return `Response(status_code=204)`. Your foreign keys already cascade: `users → watchlist_items → alert_rules → notification_events` are all `ON DELETE CASCADE`, so one delete removes everything that belongs to the user. Products, listings and price observations aren't tied to a user, so they stay.

Two things to know about delete:
- `get_current_user` creates a user row on first request, so if the person signs in again they get a fresh, empty account. That's the expected behavior.
- Their Cognito login still exists. Fully removing it needs `cognito-idp:AdminDeleteUser` permission on the API Lambda plus a boto3 call. That's optional; for the class project, deleting the data is enough.

## Step 4: respect the switch in the alert checker

In `app/alerting.py`, `create_alert_events` decides who gets an email. Join `users` there (through `watchlist_items.user_id`) and only create events when `u.emails_enabled` is true.

Do it in `create_alert_events`, not `send_pending_alerts`. If you skip at the send step, pending events pile up while emails are paused, and the person gets a burst of old alerts the moment they turn emails back on.

## Step 5: tests

Add `tests/test_me.py`. Suggested cases, using the existing `client`, `fake_kroger`, `store_ids` and `login_as` fixtures:

1. `GET /me` for a new user: `emails_enabled` is true, all counts are 0.
2. After adding a product and an alert, `items_tracked` is 1 and `alerts_on` is 1; turning the alert off makes `alerts_on` 0.
3. `POST /me/settings` with `false` returns `emails_enabled: false`, and `GET /me` agrees.
4. `GET /me/export` returns `text/csv`, the header row is `product,size,store,price,observed_at`, and there's one row per recorded price.
5. `DELETE /me` returns 204, and afterwards `GET /watchlist` is empty (a new user row).
6. Bob can't see the dev user's export (log in as Bob, export, expect only the header row).
7. Alert checker: with `emails_enabled = false`, `create_alert_events` creates no events for that user. (Look at how existing alert tests set up a price drop, or set prices with `fake_kroger` and run the ingest.)

Run them against your Docker Postgres:

```powershell
$env:TEST_DATABASE_URL = "postgresql://tagvello:tagvello@localhost:5432/tagvello_test"
python -m pytest tests -q
```

## Step 6: deploy

`sam build` and `sam deploy` as usual, and run the `ALTER TABLE` on RDS before or right after deploying. Then the profile page on the real site works without any frontend changes.
