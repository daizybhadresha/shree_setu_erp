"""Add 1:1 bank details to legal entities and outward snapshots.

Revision ID: f7a8b9c0d1e2
Revises: e2f3a4b5c6d7
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f7a8b9c0d1e2"
down_revision: Union[str, None] = "e2f3a4b5c6d7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("legal_entities", sa.Column("bank_account_holder", sa.String(length=200), nullable=True))
    op.add_column("legal_entities", sa.Column("bank_name", sa.String(length=160), nullable=True))
    op.add_column("legal_entities", sa.Column("bank_branch", sa.String(length=120), nullable=True))
    op.add_column("legal_entities", sa.Column("bank_account_number", sa.String(length=80), nullable=True))
    op.add_column("legal_entities", sa.Column("bank_ifsc", sa.String(length=11), nullable=True))

    op.add_column(
        "outward_documents",
        sa.Column("entity_bank_account_holder", sa.String(length=200), nullable=True),
    )
    op.add_column(
        "outward_documents",
        sa.Column("entity_bank_name", sa.String(length=160), nullable=True),
    )
    op.add_column(
        "outward_documents",
        sa.Column("entity_bank_branch", sa.String(length=120), nullable=True),
    )
    op.add_column(
        "outward_documents",
        sa.Column("entity_bank_account_number", sa.String(length=80), nullable=True),
    )
    op.add_column(
        "outward_documents",
        sa.Column("entity_bank_ifsc", sa.String(length=11), nullable=True),
    )
    op.add_column(
        "outward_documents",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("outward_documents", "deleted_at")
    op.drop_column("outward_documents", "entity_bank_ifsc")
    op.drop_column("outward_documents", "entity_bank_account_number")
    op.drop_column("outward_documents", "entity_bank_branch")
    op.drop_column("outward_documents", "entity_bank_name")
    op.drop_column("outward_documents", "entity_bank_account_holder")

    op.drop_column("legal_entities", "bank_ifsc")
    op.drop_column("legal_entities", "bank_account_number")
    op.drop_column("legal_entities", "bank_branch")
    op.drop_column("legal_entities", "bank_name")
    op.drop_column("legal_entities", "bank_account_holder")
