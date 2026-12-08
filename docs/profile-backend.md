# Profile page backend

The profile page (`web/src/pages/Profile.jsx`) uses four endpoints in `backend/app/routers/me.py`. All of them require Google sign-in (they're covered by the `/{proxy+}` route's JWT authorizer).

| Call | Body | Returns |
|---|---|---|
| `GET /me` | none | `Me` |
| `POST /me/settings` | `{"emails_enabled": false}` | `Me`, after saving |
| `GET /me/export` | none | CSV (`text/csv`): `product,size,store,price,observed_at` |
| `DELETE /me` | none | `204 No Content` |

`Me` is `{email, created_at, emails_enabled, items_tracked, alerts_on, emails_sent}`.

`POST` instead of `PATCH` for settings is on purpose: the API Gateway CORS config only allows `GET, POST, DELETE`.

## What changed

- **Database:** `users.emails_enabled BOOLEAN NOT NULL DEFAULT true` (in `schema.sql`, and as `backend/migrations/001_emails_enabled.sql` for existing databases).
- **`GET /me`:** one query with three scalar subqueries: active watchlist items, enabled alerts on active items, and `notification_events` with `status = 'sent'`.
- **`POST /me/settings`:** updates `emails_enabled`, then returns the same thing as `GET /me` (shared `fetch_me` helper).
- **`GET /me/export`:** joins the user's active watchlist to products, listings, stores and price observations; price is `COALESCE(promo_price, regular_price)`, the same rule as `pricing.py`. Written with Python's `csv` module.
- **`DELETE /me`:** deletes the user row. Foreign keys cascade `users -> watchlist_items -> alert_rules -> notification_events`. Products and price history aren't tied to a user, so they stay.
- **Alert checker:** `create_alert_events` joins `users` and skips anyone with `emails_enabled = false`. It skips at event creation, not at sending, so paused alerts don't pile up and arrive all at once when emails are turned back on.
- **Tests:** `tests/test_me.py` (9 tests): zero counts for a new user, counts follow the watchlist and alerts, pause and resume, CSV header and row count, export only shows your own data, delete removes your data but keeps shared data, delete doesn't touch other users, and the alert checker skips paused users but not active ones.

## Known limits

- Signing in again after deleting creates a new, empty account, because `get_current_user` inserts the user on first request.
- The Cognito login isn't removed. That would need `cognito-idp:AdminDeleteUser` on the API Lambda's role plus a boto3 call.

## Running the migration

See "Database migrations" in `backend/migrations/README.md`.
