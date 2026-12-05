"""Who is making the request.

On AWS, API Gateway's JWT authorizer has already checked the Cognito ID token
(signature, expiry, issuer, audience) before the request reaches Lambda. Mangum
passes the original API Gateway event along in request.scope["aws.event"], so
this file only reads the verified claims: `sub` (the stable user id) and `email`.

Locally (AUTH_MODE unset or "dev"), every request is the same "dev" user, so the
API can be tried at http://127.0.0.1:8000/docs without signing in.
"""

import os

import psycopg
from fastapi import Depends, HTTPException, Request

from app.db import get_conn

DEV_USER_SUB = "dev-user"
DEV_USER_EMAIL = "dev@tagvello.local"


def _jwt_claims(request: Request) -> dict | None:
    """The token claims API Gateway verified, or None when not running behind it."""
    event = request.scope.get("aws.event") or {}
    return event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims")


def get_current_user(request: Request, conn: psycopg.Connection = Depends(get_conn)) -> dict:
    """Return the signed-in user's row, creating it on first sign-in."""
    claims = _jwt_claims(request)
    if claims and claims.get("sub") and claims.get("email"):
        sub, email = claims["sub"], claims["email"]
    elif os.getenv("AUTH_MODE", "dev") == "dev":
        sub, email = DEV_USER_SUB, DEV_USER_EMAIL
    else:
        # No email claim usually means the website sent the access token; send the ID token.
        raise HTTPException(status_code=401, detail="Sign in with Google and send the ID token")

    return conn.execute(
        """
        INSERT INTO users (cognito_sub, email)
        VALUES (%s, %s)
        ON CONFLICT (cognito_sub) DO UPDATE SET email = EXCLUDED.email
        RETURNING id, email
        """,
        (sub, email),
    ).fetchone()
