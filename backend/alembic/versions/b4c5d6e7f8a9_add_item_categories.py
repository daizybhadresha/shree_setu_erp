"""Add organisation-managed item categories.

Revision ID: b4c5d6e7f8a9
Revises: a3b4c5d6e7f8
Create Date: 2026-12-20
"""

import uuid
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b4c5d6e7f8a9"
down_revision: Union[str, None] = "a3b4c5d6e7f8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


DEFAULT_CATEGORIES = ("Sarees", "Thread", "Raw Materials", "Accessories", "Packaging")


def _canonical_category(name: str) -> str:
    cleaned = name.strip()
    return "Sarees" if cleaned.casefold() == "saree" else cleaned


def upgrade() -> None:
    op.create_table(
        "item_categories",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organisation_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "id"),
    )
    op.create_index(
        "uq_item_categories_org_name_lower",
        "item_categories",
        ["organisation_id", sa.text("lower(name)")],
        unique=True,
    )
    op.add_column("items", sa.Column("category_id", sa.Uuid(), nullable=True))

    connection = op.get_bind()
    organisations = connection.execute(sa.text("SELECT id FROM organisations")).scalars().all()
    existing_categories = connection.execute(
        sa.text("SELECT organisation_id, category FROM items")
    ).all()
    names_by_organisation: dict[uuid.UUID, dict[str, str]] = {
        organisation_id: {name.casefold(): name for name in DEFAULT_CATEGORIES}
        for organisation_id in organisations
    }
    for organisation_id, name in existing_categories:
        canonical_name = _canonical_category(name)
        names_by_organisation[organisation_id].setdefault(
            canonical_name.casefold(),
            canonical_name,
        )

    category_ids: dict[tuple[uuid.UUID, str], uuid.UUID] = {}
    category_rows = []
    for organisation_id, names in names_by_organisation.items():
        for normalized_name, name in names.items():
            category_id = uuid.uuid4()
            category_ids[(organisation_id, normalized_name)] = category_id
            category_rows.append(
                {
                    "id": category_id,
                    "organisation_id": organisation_id,
                    "name": name,
                    "is_active": True,
                }
            )
    if category_rows:
        op.bulk_insert(
            sa.table(
                "item_categories",
                sa.column("id", sa.Uuid()),
                sa.column("organisation_id", sa.Uuid()),
                sa.column("name", sa.String()),
                sa.column("is_active", sa.Boolean()),
            ),
            category_rows,
        )

    for organisation_id, name in existing_categories:
        canonical_name = _canonical_category(name)
        category_id = category_ids[(organisation_id, canonical_name.casefold())]
        connection.execute(
            sa.text(
                "UPDATE items SET category_id = :category_id "
                "WHERE organisation_id = :organisation_id AND lower(trim(category)) = :legacy_name"
            ),
            {
                "category_id": category_id,
                "organisation_id": organisation_id,
                "legacy_name": name.strip().casefold(),
            },
        )

    op.alter_column("items", "category_id", nullable=False)
    op.create_foreign_key(
        "fk_items_org_category",
        "items",
        "item_categories",
        ["organisation_id", "category_id"],
        ["organisation_id", "id"],
        ondelete="RESTRICT",
    )
    op.drop_column("items", "category")


def downgrade() -> None:
    op.add_column("items", sa.Column("category", sa.String(length=100), nullable=True))
    connection = op.get_bind()
    connection.execute(
        sa.text(
            "UPDATE items SET category = item_categories.name "
            "FROM item_categories "
            "WHERE items.organisation_id = item_categories.organisation_id "
            "AND items.category_id = item_categories.id"
        )
    )
    op.alter_column("items", "category", nullable=False)
    op.drop_constraint("fk_items_org_category", "items", type_="foreignkey")
    op.drop_column("items", "category_id")
    op.drop_table("item_categories")
