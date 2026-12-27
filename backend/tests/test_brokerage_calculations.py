from decimal import Decimal

from app.routers import apply_invoice_brokerage_and_tax


def test_party_brokerage_is_deducted_before_cgst_sgst() -> None:
    lines = [{
        "line_subtotal": Decimal("10000.00"),
        "tax_rate": Decimal("5.00"),
        "tax_amount": Decimal("500.00"),
        "line_total": Decimal("10500.00"),
    }]

    taxable, tax_total, subtotal = apply_invoice_brokerage_and_tax(
        lines,
        Decimal("10000.00"),
        "CGST_SGST",
        Decimal("200.00"),
    )

    assert subtotal == Decimal("10000.00")
    assert taxable == Decimal("9800.00")
    assert tax_total == Decimal("490.00")
    assert lines[0]["line_subtotal"] == Decimal("10000.00")
    assert lines[0]["line_total"] == Decimal("10290.00")


def test_igst_and_no_tax_modes() -> None:
    igst_lines = [{
        "line_subtotal": Decimal("10000.00"),
        "tax_rate": Decimal("12.00"),
        "tax_amount": Decimal("1200.00"),
        "line_total": Decimal("11200.00"),
    }]
    _taxable, igst, _subtotal = apply_invoice_brokerage_and_tax(
        igst_lines,
        Decimal("10000.00"),
        "IGST",
        Decimal("200.00"),
    )
    assert igst == Decimal("1176.00")

    no_tax_lines = [{
        "line_subtotal": Decimal("10000.00"),
        "tax_rate": Decimal("12.00"),
        "tax_amount": Decimal("1200.00"),
        "line_total": Decimal("11200.00"),
    }]
    _taxable, no_tax, _subtotal = apply_invoice_brokerage_and_tax(
        no_tax_lines,
        Decimal("10000.00"),
        "NONE",
        Decimal("200.00"),
    )
    assert no_tax == Decimal("0.00")
