"""Snapshot inward challan date on outward document lines.

Revision ID: j1k2l3m4n5o6
Revises: i2j3k4l5m6n7
Create Date: 2026-12-26
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "j1k2l3m4n5o6"
down_revision: Union[str, None] = "i2j3k4l5m6n7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("outward_document_lines", sa.Column("source_challan_date", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("outward_document_lines", "source_challan_date")
