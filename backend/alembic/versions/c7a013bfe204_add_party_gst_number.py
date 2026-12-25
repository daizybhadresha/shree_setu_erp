"""Add optional GSTIN to parties.

Revision ID: c7a013bfe204
Revises: 9f31c72e4ad1
"""

from alembic import op
import sqlalchemy as sa


revision = "c7a013bfe204"
down_revision = "9f31c72e4ad1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("parties", sa.Column("gst_number", sa.String(length=15), nullable=True))


def downgrade() -> None:
    op.drop_column("parties", "gst_number")
