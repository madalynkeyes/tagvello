"""Shared dependencies."""

from functools import lru_cache

from app.kroger import KrogerClient
from app.walmart import WalmartClient


@lru_cache
def get_kroger() -> KrogerClient:
    """One Kroger client for the whole app, so its OAuth token is reused across requests."""
    return KrogerClient.from_env()

@lru_cache
def get_walmart() -> WalmartClient:
    """One Walmart client for the whole app (loads the private key once)."""
    return WalmartClient.from_env()