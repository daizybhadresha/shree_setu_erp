"""Add total item quantity to inward receipts.

Revision ID: e41b7c6d2f10
Revises: d208aa31e9c2
Create Date: 2026-12-19
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e41b7c6d2f10"
down_revision: Union[str, None] = "d208aa31e9c2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "inward_receipts",
        sa.Column("total_item_quantity", sa.BigInteger(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("inward_receipts", "total_item_quantity")
