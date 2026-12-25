"""Add entity GSTIN snapshot to outward documents.

Revision ID: d7e8f9a0b1c2
Revises: c3d4e5f6a7b8
Create Date: 2026-12-20
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d7e8f9a0b1c2"
down_revision: Union[str, None] = "c3d4e5f6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "outward_documents",
        sa.Column("entity_gstin", sa.String(length=15), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("outward_documents", "entity_gstin")
