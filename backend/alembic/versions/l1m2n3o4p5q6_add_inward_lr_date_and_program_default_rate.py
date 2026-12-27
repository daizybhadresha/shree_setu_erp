"""Add LR date, saree description, optional party, and program default rate.

Revision ID: l1m2n3o4p5q6
Revises: k1l2m3n4o5p6
Create Date: 2026-12-27
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "l1m2n3o4p5q6"
down_revision: Union[str, None] = "k1l2m3n4o5p6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("inward_receipts", sa.Column("lr_date", sa.Date(), nullable=True))
    op.add_column("inward_receipts", sa.Column("saree_description", sa.String(500), nullable=True))
    op.alter_column("inward_receipts", "party_id", existing_type=sa.Uuid(), nullable=True)
    op.add_column("items", sa.Column("default_rate", sa.Numeric(14, 2), nullable=True))
    op.create_check_constraint("ck_items_default_rate_non_negative", "items", "default_rate >= 0")


def downgrade() -> None:
    # Fails while receipts without a party exist; assign one first rather than losing rows.
    op.alter_column("inward_receipts", "party_id", existing_type=sa.Uuid(), nullable=False)
    op.drop_constraint("ck_items_default_rate_non_negative", "items", type_="check")
    op.drop_column("items", "default_rate")
    op.drop_column("inward_receipts", "saree_description")
    op.drop_column("inward_receipts", "lr_date")
