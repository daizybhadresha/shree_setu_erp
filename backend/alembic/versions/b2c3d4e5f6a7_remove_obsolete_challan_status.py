"""Remove the obsolete inbound challan status column.

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
"""

from alembic import op
import sqlalchemy as sa


revision = "b2c3d4e5f6a7"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint(
        "ck_receipts_challan_status",
        "inward_receipts",
        type_="check",
    )
    op.drop_column("inward_receipts", "challan_status")


def downgrade() -> None:
    op.add_column(
        "inward_receipts",
        sa.Column(
            "challan_status",
            sa.String(length=20),
            nullable=False,
            server_default="pending",
        ),
    )
    op.create_check_constraint(
        "ck_receipts_challan_status",
        "inward_receipts",
        "challan_status IN ('pending', 'linked', 'reconciled')",
    )
