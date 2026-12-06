"""Who is making the request.

TODO (Madalyn): Google sign-in. Until it's built, every request (locally AND on
AWS) is the same "dev" user. Endpoints already depend on get_current_user, so switching to real
Google sign-in later only changes this file: it will read the Cognito JWT from
the Authorization header and use its `sub` claim instead of DEV_USER_SUB.
"""
import os
import psycopg
from fastapi import Depends, HTTPException, Request

from app.db import get_conn

DEV_USER_SUB = "dev-user"
DEV_USER_EMAIL = "dev@tagvello.local"

def _jwt_claims(request: Request) -> dict | None:
    """The token claims API Gateway checked, or None when not running behind it."""
    event = request.scope.get("aws.event") or {}
    return event.get("requestContext",{}).get("authorizer",{}).get("jwt",{}).get("claims",None)   # dig down to the claims; return None if any level is missing



def get_current_user(request: Request,conn: psycopg.Connection = Depends(get_conn)) -> dict:
    """Return the signed-in user's row, creating it on first sign-in."""
    claims = _jwt_claims(request)
    if claims:
        sub, email = claims.get("sub",None),claims.get("email",None)
    elif os.getenv("AUTH_MODE", "dev") == "dev":
        sub, email = DEV_USER_SUB, DEV_USER_EMAIL
    else:
        raise HTTPException(status_code=401, detail="Sign in required")
    return conn.execute(
        """
        INSERT INTO users (cognito_sub, email)
        VALUES (%s, %s)
        ON CONFLICT (cognito_sub) DO UPDATE SET email = EXCLUDED.email
        RETURNING id, email
        """,
        (sub,email),
    ).fetchone()
