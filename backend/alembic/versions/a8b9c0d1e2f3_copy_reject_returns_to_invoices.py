"""Copy reject-return quantities from linked challans to existing invoices.

Revision ID: a8b9c0d1e2f3
Revises: f7a8b9c0d1e2
"""

from collections import Counter
from uuid import uuid4

from alembic import op
import sqlalchemy as sa


revision = "a8b9c0d1e2f3"
down_revision = "f7a8b9c0d1e2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    db = op.get_bind()
    metadata = sa.MetaData()
    documents = sa.Table("outward_documents", metadata, autoload_with=db, resolve_fks=False)
    lines = sa.Table(
        "outward_document_lines",
        metadata,
        sa.Column("id", sa.Uuid(), primary_key=True),
        autoload_with=db,
        resolve_fks=False,
    )
    invoice = documents.alias("invoice")
    challan = documents.alias("challan")
    linked = db.execute(
        sa.select(invoice.c.id, challan.c.id)
        .join(
            challan,
            sa.and_(
                challan.c.organisation_id == invoice.c.organisation_id,
                challan.c.entity_id == invoice.c.entity_id,
                challan.c.party_id == invoice.c.party_id,
                challan.c.document_type == "DELIVERY_CHALLAN",
                challan.c.document_number == invoice.c.delivery_challan_number,
            ),
        )
        .where(invoice.c.document_type == "SUPPLIER_INVOICE")
    ).all()
    challan_counts = Counter(challan_id for _invoice_id, challan_id in linked)
    if any(count > 1 for count in challan_counts.values()):
        raise RuntimeError("Cannot copy reject returns: a challan is linked to multiple invoices")

    for invoice_id, challan_id in linked:
        existing = Counter(
            (row.receipt_line_id, row.quantity)
            for row in db.execute(
                sa.select(lines.c.receipt_line_id, lines.c.quantity).where(
                    lines.c.document_id == invoice_id,
                    lines.c.is_reject_return.is_(True),
                )
            )
        )
        reject_lines = db.execute(
            sa.select(lines).where(
                lines.c.document_id == challan_id,
                lines.c.is_reject_return.is_(True),
            )
        ).mappings()
        for line in reject_lines:
            key = (line["receipt_line_id"], line["quantity"])
            if existing[key]:
                existing[key] -= 1
                continue
            db.execute(
                lines.insert().values(
                    id=uuid4(),
                    organisation_id=line["organisation_id"],
                    document_id=invoice_id,
                    item_id=None,
                    receipt_line_id=line["receipt_line_id"],
                    item_name="Reject Return",
                    bale_number=line["bale_number"],
                    source_challan_number=line["source_challan_number"],
                    is_reject_return=True,
                    quantity=line["quantity"],
                    unit_rate=0,
                    tax_rate=0,
                    line_subtotal=0,
                    tax_amount=0,
                    line_total=0,
                )
            )


def downgrade() -> None:
    # Keep invoice history rather than deleting indistinguishable document lines.
    pass
