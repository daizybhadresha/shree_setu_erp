"""Link outward challan lines to their source inward stock lines.

Revision ID: 68ca2f10b49d
Revises: 57bd8c1a4e02
Create Date: 2026-12-19
"""

from typing import Sequence, Union

from alembic import op


revision: str = "68ca2f10b49d"
down_revision: Union[str, None] = "57bd8c1a4e02"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_foreign_key(
        "fk_outward_lines_org_receipt_line",
        "outward_document_lines",
        "inward_receipt_lines",
        ["organisation_id", "receipt_line_id"],
        ["organisation_id", "id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_outward_lines_org_receipt_line",
        "outward_document_lines",
        type_="foreignkey",
    )
