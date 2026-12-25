"""Allow the same bale number on separate inward receipts.

Revision ID: a1b2c3d4e5f6
Revises: 68ca2f10b49d
"""

from alembic import op


revision = "a1b2c3d4e5f6"
down_revision = "68ca2f10b49d"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint(
        "inward_receipt_lines_organisation_id_bale_number_key",
        "inward_receipt_lines",
        type_="unique",
    )


def downgrade() -> None:
    op.create_unique_constraint(
        "inward_receipt_lines_organisation_id_bale_number_key",
        "inward_receipt_lines",
        ["organisation_id", "bale_number"],
    )
