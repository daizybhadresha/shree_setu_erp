"""Remove order, stock allocation, reconciliation, and audit tables.

Revision ID: 9f31c72e4ad1
Revises: 8a42d9c1b671
"""

from alembic import op
import sqlalchemy as sa


revision = "9f31c72e4ad1"
down_revision = "8a42d9c1b671"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Drop child tables first so foreign-key restrictions are never involved.
    for table in (
        "stock_allocation_events",
        "stock_lot_assignments",
        "stock_movements",
        "receipt_reconciliations",
        "customer_order_lines",
        "customer_orders",
        "party_roles",
        "audit_events",
    ):
        op.execute(sa.text(f"DROP TABLE IF EXISTS {table} CASCADE"))



def downgrade() -> None:
    # The simplified schema has no supported downgrade path for removed workflows.
    raise NotImplementedError("Downgrade is not available for the inward-only schema")
