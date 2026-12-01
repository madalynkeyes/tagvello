from decimal import Decimal
import pytest
from app.kroger import KrogerError


def test_store_with_price_returns_product(fake_kroger):
    # Arrange
    fake_kroger.prices["111"] = Decimal("4.99")

    # Act
    product = fake_kroger.get_product("0001", "111")

    # Assert
    assert product.regular_price == Decimal("4.99")
    assert product.location_id == "111"
    assert fake_kroger.calls == [("0001", "111")]

def test_store_not_in_prices_returns_none(fake_kroger):
    product = fake_kroger.get_product("0001", "111")
    assert product is None

def test_pretend_Kroger_broken(fake_kroger):
    with pytest.raises(KrogerError):
        fake_kroger.prices["111"] = Decimal("4.99")
        fake_kroger.fail_at.add("111")
        fake_kroger.get_product("0001", "111")
    assert fake_kroger.calls == [("0001", "111")]