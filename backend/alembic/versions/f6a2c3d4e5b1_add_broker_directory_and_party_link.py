"""Add broker directory and optional broker link for parties.

Revision ID: f6a2c3d4e5b1
Revises: e41b7c6d2f10
Create Date: 2026-12-19
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f6a2c3d4e5b1"
down_revision: Union[str, None] = "e41b7c6d2f10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "brokers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organisation_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "id"),
        sa.UniqueConstraint("organisation_id", "name"),
    )
    op.add_column("parties", sa.Column("broker_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_parties_org_broker",
        "parties",
        "brokers",
        ["organisation_id", "broker_id"],
        ["organisation_id", "id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_parties_org_broker", "parties", type_="foreignkey")
    op.drop_column("parties", "broker_id")
    op.drop_table("brokers")
