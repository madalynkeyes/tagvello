"""The signed-in user's profile: summary, email setting, data export, account deletion."""

import csv
import io

import psycopg
from fastapi import APIRouter, Depends, Response

from app.auth import get_current_user
from app.db import get_conn
from app.schemas import Me, MeSettings

router = APIRouter(prefix="/me", tags=["me"])


def fetch_me(conn: psycopg.Connection, user_id) -> dict:
    """The user's row plus three counts for the profile page, in one query."""
    return conn.execute(
        """
        SELECT
            u.email,
            u.created_at,
            u.emails_enabled,
            (SELECT count(*)
               FROM watchlist_items wi
              WHERE wi.user_id = u.id AND wi.active) AS items_tracked,
            (SELECT count(*)
               FROM alert_rules ar
               JOIN watchlist_items wi ON ar.watchlist_item_id = wi.id
              WHERE wi.user_id = u.id AND wi.active AND ar.enabled) AS alerts_on,
            (SELECT count(*)
               FROM notification_events ne
               JOIN alert_rules ar     ON ne.alert_rule_id = ar.id
               JOIN watchlist_items wi ON ar.watchlist_item_id = wi.id
              WHERE wi.user_id = u.id AND ne.status = 'sent') AS emails_sent
        FROM users u
        WHERE u.id = %s
        """,
        (user_id,),
    ).fetchone()


# profile summary
@router.get("", response_model=Me)
def get_me(user: dict = Depends(get_current_user), conn: psycopg.Connection = Depends(get_conn)):
    """Who you are, your email setting, and a few counts."""
    return fetch_me(conn, user["id"])


# pause or resume every price-drop email
# (POST rather than PATCH so the API Gateway CORS settings don't need to change)
@router.post("/settings", response_model=Me)
def save_settings(
    body: MeSettings,
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """Turn all price-drop emails on or off. Targets and alerts are kept."""
    conn.execute("UPDATE users SET emails_enabled = %s WHERE id = %s", (body.emails_enabled, user["id"]))
    return fetch_me(conn, user["id"])


# every recorded price for the user's watchlist, as a CSV download
@router.get("/export")
def export_csv(user: dict = Depends(get_current_user), conn: psycopg.Connection = Depends(get_conn)):
    """Your watchlist's full price history: product, size, store, price, observed_at."""
    rows = conn.execute(
        """
        SELECT
            p.name                                    AS product,
            p.size,
            CONCAT_WS(', ', s.name, s.city)           AS store,
            COALESCE(po.promo_price, po.regular_price) AS price,   -- what you'd pay: promo if on sale
            po.observed_at
        FROM watchlist_items wi
        JOIN products p            ON wi.product_id = p.id
        JOIN listings l            ON l.product_id = p.id
        LEFT JOIN stores s         ON l.store_id = s.id
        JOIN price_observations po ON po.listing_id = l.id
        WHERE wi.user_id = %s
          AND wi.active
        ORDER BY p.name, store, po.observed_at
        """,
        (user["id"],),
    ).fetchall()

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["product", "size", "store", "price", "observed_at"])
    for r in rows:
        writer.writerow([r["product"], r["size"], r["store"], r["price"], r["observed_at"].isoformat()])

    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="tagvello-price-history.csv"'},
    )


# delete the account and everything that belongs to it
@router.delete("", status_code=204)
def delete_me(user: dict = Depends(get_current_user), conn: psycopg.Connection = Depends(get_conn)):
    """Delete the user. Foreign keys cascade: users -> watchlist_items -> alert_rules
    -> notification_events. Products and price history aren't tied to a user, so they stay.

    Signing in again creates a new, empty account (get_current_user inserts on first request).
    The Cognito login itself is not removed here.
    """
    conn.execute("DELETE FROM users WHERE id = %s", (user["id"],))
    return Response(status_code=204)
