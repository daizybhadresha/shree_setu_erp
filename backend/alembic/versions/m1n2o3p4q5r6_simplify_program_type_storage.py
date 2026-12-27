"""Remove redundant fields from program types.

Revision ID: m1n2o3p4q5r6
Revises: l1m2n3o4p5q6
Create Date: 2026-12-27
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "m1n2o3p4q5r6"
down_revision: Union[str, None] = "l1m2n3o4p5q6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("fk_items_org_category", "items", type_="foreignkey")
    op.drop_column("items", "category_id")
    op.drop_column("items", "description")
    op.drop_column("items", "base_uom")


def downgrade() -> None:
    op.add_column("items", sa.Column("category_id", sa.Uuid(), nullable=True))
    op.add_column("items", sa.Column("description", sa.Text(), nullable=True))
    op.add_column(
        "items",
        sa.Column("base_uom", sa.String(length=20), server_default="PCS", nullable=False),
    )

    op.execute(
        """
        INSERT INTO item_categories (id, organisation_id, name, is_active)
        SELECT gen_random_uuid(), programme_organisations.organisation_id, 'Sarees', true
        FROM (SELECT DISTINCT organisation_id FROM items) AS programme_organisations
        WHERE NOT EXISTS (
            SELECT 1
            FROM item_categories
            WHERE item_categories.organisation_id = programme_organisations.organisation_id
        )
        """
    )
    op.execute(
        """
        UPDATE items
        SET category_id = (
            SELECT category.id
            FROM item_categories AS category
            WHERE category.organisation_id = items.organisation_id
            ORDER BY
                CASE WHEN lower(category.name) = 'sarees' THEN 0 ELSE 1 END,
                category.name
            LIMIT 1
        )
        """
    )

    op.alter_column("items", "category_id", nullable=False, existing_type=sa.Uuid())
    op.create_foreign_key(
        "fk_items_org_category",
        "items",
        "item_categories",
        ["organisation_id", "category_id"],
        ["organisation_id", "id"],
        ondelete="RESTRICT",
    )
    op.alter_column("items", "base_uom", server_default=None, existing_type=sa.String(length=20))
