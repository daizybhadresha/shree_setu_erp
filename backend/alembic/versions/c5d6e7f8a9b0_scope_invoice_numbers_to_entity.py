"""Scope outward document numbers to a legal entity.

Revision ID: c5d6e7f8a9b0
Revises: b4c5d6e7f8a9
Create Date: 2026-12-20
"""

from typing import Sequence, Union

from alembic import op


revision: str = "c5d6e7f8a9b0"
down_revision: Union[str, None] = "b4c5d6e7f8a9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint(
        "outward_documents_organisation_id_document_number_key",
        "outward_documents",
        type_="unique",
    )
    op.create_unique_constraint(
        "uq_outward_documents_org_entity_document_number",
        "outward_documents",
        ["organisation_id", "entity_id", "document_number"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_outward_documents_org_entity_document_number",
        "outward_documents",
        type_="unique",
    )
    op.create_unique_constraint(
        "outward_documents_organisation_id_document_number_key",
        "outward_documents",
        ["organisation_id", "document_number"],
    )
