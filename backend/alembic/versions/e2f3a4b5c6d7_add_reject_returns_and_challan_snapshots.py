"""Add reject-return lines and legal-entity delivery-challan snapshots.

Revision ID: e2f3a4b5c6d7
Revises: d6e7f8a9b0c1
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e2f3a4b5c6d7"
down_revision: Union[str, None] = "d6e7f8a9b0c1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("legal_entities", sa.Column("address", sa.Text(), nullable=True))
    op.add_column("legal_entities", sa.Column("mobile_number", sa.String(length=40), nullable=True))
    op.add_column("outward_documents", sa.Column("entity_address", sa.Text(), nullable=True))
    op.add_column(
        "outward_documents",
        sa.Column("entity_mobile_number", sa.String(length=40), nullable=True),
    )
    op.add_column(
        "outward_documents",
        sa.Column("delivery_challan_number", sa.String(length=50), nullable=True),
    )
    op.add_column(
        "outward_document_lines",
        sa.Column(
            "is_reject_return",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )


def downgrade() -> None:
    op.drop_column("outward_document_lines", "is_reject_return")
    op.drop_column("outward_documents", "delivery_challan_number")
    op.drop_column("outward_documents", "entity_mobile_number")
    op.drop_column("outward_documents", "entity_address")
    op.drop_column("legal_entities", "mobile_number")
    op.drop_column("legal_entities", "address")
