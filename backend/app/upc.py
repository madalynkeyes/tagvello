"""UPC helpers shared by every retailer adapter."""

from __future__ import annotations


def upc_check_digit(first11: str) -> str:
    """UPC-A check digit: 3x the digits in odd positions + the even ones, then round up to 10."""
    odd = sum(int(d) for d in first11[0::2])
    even = sum(int(d) for d in first11[1::2])
    return str((10 - (odd * 3 + even) % 10) % 10)


def to_upca(upc: str | None) -> str | None:
    """Turn a Kroger or Walmart UPC into the 12-digit UPC-A printed on the package.

    Kroger sends 13 digits, zero-padded, WITHOUT the check digit:
        "0001111050158" -> pad + "01111050158" (0 | 11110 = Kroger brand | 50158) -> add check -> "011110501585"
    Walmart sends the normal 12-digit UPC-A (check digit included), sometimes without leading zeros.
    Use this as the matching key between retailers.
    """
    if not upc:
        return None
    digits = "".join(ch for ch in upc if ch.isdigit())
    if len(digits) == 13:                       # Kroger style: no check digit
        first11 = digits[-11:]
        return first11 + upc_check_digit(first11)
    if 0 < len(digits) <= 12:                   # already UPC-A; restore dropped leading zeros
        return digits.zfill(12)
    return None
