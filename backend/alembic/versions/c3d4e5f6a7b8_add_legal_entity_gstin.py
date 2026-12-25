"""Add an optional GSTIN to each legal entity.

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
"""

from alembic import op
import sqlalchemy as sa


revision = "c3d4e5f6a7b8"
down_revision = "b2c3d4e5f6a7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("legal_entities", sa.Column("gstin", sa.String(length=15), nullable=True))
    op.create_unique_constraint(
        "legal_entities_organisation_id_gstin_key",
        "legal_entities",
        ["organisation_id", "gstin"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "legal_entities_organisation_id_gstin_key",
        "legal_entities",
        type_="unique",
    )
    op.drop_column("legal_entities", "gstin")
