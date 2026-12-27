"""Add optional legal entity email and invoice snapshot.

Revision ID: k1l2m3n4o5p6
Revises: j1k2l3m4n5o6
Create Date: 2026-12-26
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "k1l2m3n4o5p6"
down_revision: Union[str, None] = "j1k2l3m4n5o6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("legal_entities", sa.Column("email", sa.String(length=254), nullable=True))
    op.add_column("outward_documents", sa.Column("entity_email", sa.String(length=254), nullable=True))


def downgrade() -> None:
    op.drop_column("outward_documents", "entity_email")
    op.drop_column("legal_entities", "email")
