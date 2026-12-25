"""Link order lines to their requested inward bale.

Revision ID: 8a42d9c1b671
Revises: 214dde52c23f
Create Date: 2026-11-21
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "8a42d9c1b671"
down_revision: Union[str, None] = "214dde52c23f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("customer_order_lines", sa.Column("receipt_line_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_order_lines_receipt_bale",
        "customer_order_lines",
        "inward_receipt_lines",
        ["organisation_id", "receipt_line_id"],
        ["organisation_id", "id"],
        ondelete="RESTRICT",
    )
    op.create_index(
        "ix_order_lines_org_receipt_line",
        "customer_order_lines",
        ["organisation_id", "receipt_line_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_order_lines_org_receipt_line", table_name="customer_order_lines")
    op.drop_constraint("fk_order_lines_receipt_bale", "customer_order_lines", type_="foreignkey")
    op.drop_column("customer_order_lines", "receipt_line_id")
