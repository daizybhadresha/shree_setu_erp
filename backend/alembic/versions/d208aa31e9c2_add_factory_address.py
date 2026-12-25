"""Add an optional address to factories.

Revision ID: d208aa31e9c2
Revises: c7a013bfe204
"""

from alembic import op
import sqlalchemy as sa


revision = "d208aa31e9c2"
down_revision = "c7a013bfe204"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("factories", sa.Column("address", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("factories", "address")
