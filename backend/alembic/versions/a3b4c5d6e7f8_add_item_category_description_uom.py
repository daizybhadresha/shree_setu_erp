"""Add item category, description, and base unit of measure.

Revision ID: a3b4c5d6e7f8
Revises: f2a3b4c5d6e7
Create Date: 2026-12-20
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a3b4c5d6e7f8"
down_revision: Union[str, None] = "f2a3b4c5d6e7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("items", sa.Column("category", sa.String(length=100), nullable=True))
    op.add_column("items", sa.Column("description", sa.Text(), nullable=True))
    op.alter_column(
        "items",
        "unit_code",
        new_column_name="base_uom",
        existing_type=sa.String(length=20),
        existing_nullable=False,
    )
    op.execute(
        """
        UPDATE items AS item
        SET category = CASE
            WHEN item.parent_item_id IS NOT NULL THEN (
                SELECT parent.name
                FROM items AS parent
                WHERE parent.organisation_id = item.organisation_id
                  AND parent.id = item.parent_item_id
            )
            WHEN lower(item.name) = 'saree' THEN 'Saree'
            ELSE 'General'
        END
        """
    )
    op.execute(
        """
        UPDATE items
        SET base_uom = CASE
            WHEN lower(base_uom) IN ('piece', 'pieces', 'pc', 'pcs') THEN 'PCS'
            ELSE upper(base_uom)
        END
        """
    )
    op.alter_column(
        "items",
        "category",
        existing_type=sa.String(length=100),
        nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        "items",
        "base_uom",
        new_column_name="unit_code",
        existing_type=sa.String(length=20),
        existing_nullable=False,
    )
    op.drop_column("items", "description")
    op.drop_column("items", "category")
