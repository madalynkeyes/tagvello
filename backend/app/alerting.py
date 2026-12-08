"""Price-drop alerts. Called by the daily worker after it records prices.

1. create_alert_events: find who should get an email, and save a 'pending'
   row in notification_events for each one (step 1: you).
2. send_pending_alerts: email each pending row through SES and mark it
   'sent' or 'failed' (step 3: together).

The UNIQUE (alert_rule_id, triggering_observation_id) rule on
notification_events means running this twice never creates duplicates.
"""

import logging
import os 

import psycopg
from psycopg.rows import tuple_row
from app.mailer import send_email
from itertools import groupby

log = logging.getLogger(__name__)


def create_alert_events(conn: psycopg.Connection, run_id: int) -> list[int]:
    """Create a 'pending' notification for every alert that should fire
    because of prices recorded in this run. Returns the new notification ids.

    Skips users who paused emails on their profile page, so paused alerts
    don't pile up and arrive all at once when they turn emails back on.

    Fires when this run's price is at or below the target AND either:
      - the previous price at that store was above the target (it just dropped), or
      - this alert has never notified for that store before.

    Doesn't commit; the caller decides when.
    """
    with conn.cursor(row_factory=tuple_row) as cur:
        rows = cur.execute(
            """
            WITH history AS (
                -- every observation with its price and the previous price at the same store
                SELECT
                    id AS observation_id,
                    listing_id,
                    ingestion_run_id,
                    COALESCE(promo_price,regular_price) AS price,          -- the sale price if there is one
                    LAG(COALESCE(promo_price, regular_price)) OVER (PARTITION BY listing_id ORDER BY observed_at) AS prev_price      -- LAG, one history per store (listing)
                FROM price_observations
            )
            INSERT INTO notification_events (alert_rule_id, triggering_observation_id)
            SELECT ar.id, h.observation_id
            FROM alert_rules ar
            JOIN watchlist_items wi ON ar.watchlist_item_id = wi.id
            JOIN users u            ON wi.user_id = u.id
            JOIN listings l         ON wi.product_id = l.product_id
            JOIN history h          ON l.id = h.listing_id
            WHERE h.ingestion_run_id = %s
              AND ar.enabled
              AND wi.active
              AND u.emails_enabled              -- skip users who paused all emails (profile page)
              AND h.price <= ar.target_price    -- price at or below the target
              AND (
                    h.prev_price > ar.target_price      -- the previous price was above the target
                 OR NOT EXISTS (
                        SELECT 1
                        FROM notification_events ne
                        JOIN price_observations po ON ne.triggering_observation_id = po.id
                        WHERE ne.alert_rule_id = ar.id
                            AND po.listing_id = h.listing_id        -- same alert rule, same store, has this alert sent a notification for this store before
                    )
              )
            ON CONFLICT (alert_rule_id, triggering_observation_id) DO NOTHING
            RETURNING id
            """,
            (run_id,),
        ).fetchall()
    return [row[0] for row in rows]


def send_pending_alerts(conn: psycopg.Connection) -> tuple[int, int]:
    """Email every 'pending' notification and mark it 'sent' or 'failed'.
    Commits after each one. Returns (sent, failed)."""
    with conn.cursor(row_factory=tuple_row) as cur:
        pending = cur.execute(
            """
            SELECT ne.id, u.email, p.id, p.name, s.name,
                   COALESCE(po.promo_price,po.regular_price) AS price,                -- the price that triggered it
                   ar.target_price
            FROM notification_events ne
            JOIN price_observations po ON ne.triggering_observation_id = po.id
            JOIN listings l            ON po.listing_id = l.id
            JOIN products p            ON l.product_id = p.id
            JOIN stores s              ON l.store_id = s.id
            JOIN alert_rules ar        ON ne.alert_rule_id = ar.id
            JOIN watchlist_items wi    ON ar.watchlist_item_id = wi.id
            JOIN users u               ON wi.user_id = u.id
            WHERE ne.status = 'pending'
            ORDER BY u.email, p.name, price
            """
        ).fetchall()

    web = os.getenv("WEB_ORIGIN", "http://localhost:5173")
    sent = failed = 0

    for to, group in groupby(pending, key=lambda row: row[1]):     # row[1] is u.email
        rows = list(group)
        event_ids = [row[0] for row in rows]

        lines = [
            f"- {product_name}: ${price} at {store_name} (your target: ${target})"
            for _, _, product_id, product_name, store_name, price, target in rows
        ]
        subject = f"Tagvello: {len(rows)} price drop{'s' if len(rows) > 1 else ''} on your watchlist"
        body = (
            "Good news! These prices are at or below your targets:\n\n"
            + "\n".join(lines)
            + f"\n\nSee your watchlist: {web}/watchlist\n\n- Tagvello"
        )

        try:
            send_email(to, subject, body)
        except Exception as e:
            conn.execute(
                """
                UPDATE notification_events
                SET status = 'failed', error_message = %s
                WHERE id = ANY(%s)
                """, (str(e)[:500], event_ids))      # mark ALL of them failed
            conn.commit()
            failed += len(event_ids)
            log.exception("Alert email to %s failed", to)
            continue

        conn.execute(
            """
            UPDATE notification_events
            SET status = 'sent', sent_at = now()
            WHERE id = ANY(%s)
            """, (event_ids,))                       # mark ALL of them sent
        conn.commit()
        sent += len(event_ids)

    return sent, failed