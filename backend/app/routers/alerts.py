"""Price-drop alert rules for products on the user's watchlist."""

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Response

from app.auth import get_current_user
from app.db import get_conn
from app.schemas import AlertCreate, AlertRule

router = APIRouter(tags=["alerts"])


# get a list of all the alerts a user has for their watchlist items
@router.get("/alerts", response_model=list[AlertRule])
def list_alerts(
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """All of the user's alert rules."""
    alerts = conn.execute(
        """
        SELECT ar.id, ar.target_price, ar.enabled, wi.product_id, ar.created_at
        FROM alert_rules ar
        JOIN watchlist_items wi ON ar.watchlist_item_id = wi.id
        WHERE wi.user_id = %s
            AND wi.active = true
        ORDER BY product_id
        """,(user["id"],)
    ).fetchall()
    return alerts


# create an alert rule for item on watchlist with target price in the body
@router.post("/watchlist/{product_id}/alerts", response_model=AlertRule, status_code=201)
def create_alert(
    product_id: int,
    body: AlertCreate,
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """'Email me when this drops below $X.'"""
    # Find the user's active watchlist item for this product (404 if none),
    # One alert per item: a second POST replaces the target price
    watchlist_item = conn.execute(
        """
        SELECT id
        FROM watchlist_items
        WHERE product_id = %s
            AND user_id = %s
            AND active = true
        """, (product_id,user["id"])
    ).fetchone()
    if watchlist_item is None:
        raise HTTPException(status_code=404,detail="This product isn't on your watchlist")
    alert = conn.execute(
        """
        INSERT INTO alert_rules (watchlist_item_id,target_price)
        VALUES (%s,%s)
        ON CONFLICT (watchlist_item_id) DO UPDATE SET target_price =
        EXCLUDED.target_price, enabled = true
        RETURNING id,target_price, enabled, created_at
        """,(watchlist_item["id"],body.target_price)
    ).fetchone()
    alert["product_id"]=product_id
    return alert


# TODO (Madalyn)
@router.delete("/alerts/{alert_id}", status_code=204)
def delete_alert(
    alert_id: int,
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """Delete one of the user's alert rules."""
    # Important: only delete it if it belongs to this user. Otherwise anyone could
    # delete anyone's alerts by guessing ids. (DELETE ... USING watchlist_items ...)
    # 404 if nothing was deleted (cur.rowcount == 0).
    raise HTTPException(status_code=501, detail="Not implemented yet")
    return Response(status_code=204)
