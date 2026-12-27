from types import SimpleNamespace

from app.routers import resolve_brokerage


def test_brokerage_is_zero_when_not_added() -> None:
    party = SimpleNamespace(
        broker_id="broker-id",
        brokerage_payer="PARTY",
        brokerage_rate=__import__("decimal").Decimal("2.00"),
    )

    broker, payer, rate = resolve_brokerage(
        db=None,
        party=party,
        organisation_id="org-id",
        add_brokerage=False,
        broker_id="broker-id",
        brokerage_payer="PARTY",
        brokerage_rate=__import__("decimal").Decimal("2.00"),
    )

    assert broker is None
    assert payer is None
    assert rate is None
