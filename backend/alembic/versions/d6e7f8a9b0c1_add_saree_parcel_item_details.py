"""Allow optional item breakdowns and link invoices to inward parcels.

Revision ID: d6e7f8a9b0c1
Revises: c5d6e7f8a9b0
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d6e7f8a9b0c1"
down_revision: Union[str, None] = "c5d6e7f8a9b0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "inward_receipt_lines",
        "item_id",
        existing_type=sa.Uuid(),
        nullable=True,
    )
    op.alter_column(
        "outward_document_lines",
        "item_id",
        existing_type=sa.Uuid(),
        nullable=True,
    )
    op.add_column(
        "outward_document_lines",
        sa.Column("source_challan_number", sa.String(length=100), nullable=True),
    )
    op.create_table(
        "inward_receipt_item_details",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organisation_id", sa.Uuid(), nullable=False),
        sa.Column("receipt_line_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("quantity", sa.BigInteger(), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_receipt_item_details_quantity_positive"),
        sa.ForeignKeyConstraint(
            ["organisation_id"],
            ["organisations.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["organisation_id", "item_id"],
            ["items.organisation_id", "items.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["organisation_id", "receipt_line_id"],
            ["inward_receipt_lines.organisation_id", "inward_receipt_lines.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "id"),
    )
    op.create_index(
        "ix_receipt_item_details_org_receipt_line",
        "inward_receipt_item_details",
        ["organisation_id", "receipt_line_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_receipt_item_details_org_receipt_line",
        table_name="inward_receipt_item_details",
    )
    op.drop_table("inward_receipt_item_details")
    op.drop_column("outward_document_lines", "source_challan_number")
    op.alter_column(
        "outward_document_lines",
        "item_id",
        existing_type=sa.Uuid(),
        nullable=False,
    )
    op.alter_column(
        "inward_receipt_lines",
        "item_id",
        existing_type=sa.Uuid(),
        nullable=False,
    )
