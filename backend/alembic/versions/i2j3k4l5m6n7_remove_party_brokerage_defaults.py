"""Remove party-level brokerage payer and rate defaults.

Revision ID: i2j3k4l5m6n7
Revises: h1i2j3k4l5m6
Create Date: 2026-12-26
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "i2j3k4l5m6n7"
down_revision: Union[str, None] = "h1i2j3k4l5m6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("fk_parties_org_broker", "parties", type_="foreignkey")
    op.drop_constraint("ck_parties_brokerage_rate", "parties", type_="check")
    op.drop_constraint("ck_parties_brokerage_payer", "parties", type_="check")
    op.drop_column("parties", "brokerage_rate")
    op.drop_column("parties", "brokerage_payer")
    op.drop_column("parties", "broker_id")


def downgrade() -> None:
    op.add_column("parties", sa.Column("broker_id", sa.Uuid(), nullable=True))
    op.add_column("parties", sa.Column("brokerage_payer", sa.String(length=20), nullable=True))
    op.add_column("parties", sa.Column("brokerage_rate", sa.Numeric(5, 2), nullable=True))
    op.create_foreign_key(
        "fk_parties_org_broker",
        "parties",
        "brokers",
        ["organisation_id", "broker_id"],
        ["organisation_id", "id"],
        ondelete="SET NULL",
    )
