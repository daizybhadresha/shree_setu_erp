"""Add named Saree variants to the item catalog.

Revision ID: f2a3b4c5d6e7
Revises: e1a2b3c4d5e6
Create Date: 2026-12-20
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f2a3b4c5d6e7"
down_revision: Union[str, None] = "e1a2b3c4d5e6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("items", sa.Column("parent_item_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_items_org_parent_item",
        "items",
        "items",
        ["organisation_id", "parent_item_id"],
        ["organisation_id", "id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint("fk_items_org_parent_item", "items", type_="foreignkey")
    op.drop_column("items", "parent_item_id")
