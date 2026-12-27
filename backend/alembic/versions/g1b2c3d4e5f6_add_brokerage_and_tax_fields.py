"""Add brokerage settings, invoice snapshots, tax mode, and broker ledger.

Revision ID: g1b2c3d4e5f6
Revises: f7a8b9c0d1e2
Create Date: 2026-12-26
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "g1b2c3d4e5f6"
down_revision: Union[str, None] = "f7a8b9c0d1e2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("brokers", sa.Column("default_brokerage_rate", sa.Numeric(5, 2), nullable=False, server_default="2.00"))
    op.add_column("parties", sa.Column("brokerage_payer", sa.String(length=20), nullable=True))
    op.add_column("parties", sa.Column("brokerage_rate", sa.Numeric(5, 2), nullable=True))

    op.create_check_constraint("ck_brokers_brokerage_rate", "brokers", "default_brokerage_rate >= 0 AND default_brokerage_rate <= 100")
    op.create_check_constraint("ck_parties_brokerage_payer", "parties", "brokerage_payer IS NULL OR brokerage_payer IN ('PARTY', 'COMPANY')")
    op.create_check_constraint("ck_parties_brokerage_rate", "parties", "brokerage_rate IS NULL OR (brokerage_rate >= 0 AND brokerage_rate <= 100)")

    op.add_column("outward_documents", sa.Column("broker_id", sa.Uuid(), nullable=True))
    op.add_column("outward_documents", sa.Column("brokerage_payer", sa.String(length=20), nullable=True))
    op.add_column("outward_documents", sa.Column("brokerage_rate", sa.Numeric(5, 2), nullable=True))
    op.add_column("outward_documents", sa.Column("brokerage_amount", sa.Numeric(14, 2), nullable=False, server_default="0.00"))
    op.add_column("outward_documents", sa.Column("tax_type", sa.String(length=20), nullable=False, server_default="CGST_SGST"))
    op.add_column("outward_documents", sa.Column("taxable_amount", sa.Numeric(14, 2), nullable=True))

    op.create_check_constraint("ck_outward_documents_brokerage_payer", "outward_documents", "brokerage_payer IS NULL OR brokerage_payer IN ('PARTY', 'COMPANY')")
    op.create_check_constraint("ck_outward_documents_brokerage_rate", "outward_documents", "brokerage_rate IS NULL OR (brokerage_rate >= 0 AND brokerage_rate <= 100)")
    op.create_check_constraint("ck_outward_documents_tax_type", "outward_documents", "tax_type IN ('NONE', 'CGST_SGST', 'IGST')")
    op.create_foreign_key(
        "fk_outward_documents_org_broker",
        "outward_documents",
        "brokers",
        ["organisation_id", "broker_id"],
        ["organisation_id", "id"],
        ondelete="SET NULL",
    )

    op.create_table(
        "broker_ledger_entries",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("organisation_id", sa.Uuid(), nullable=False),
        sa.Column("broker_id", sa.Uuid(), nullable=False),
        sa.Column("outward_document_id", sa.Uuid(), nullable=True),
        sa.Column("entry_type", sa.String(length=20), nullable=False),
        sa.Column("entry_date", sa.Date(), nullable=False),
        sa.Column("signed_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("reference", sa.String(length=100), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.CheckConstraint("entry_type IN ('ACCRUAL', 'REVERSAL', 'PAYMENT', 'ADJUSTMENT')", name="ck_broker_ledger_entry_type"),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "broker_id"], ["brokers.organisation_id", "brokers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "outward_document_id"], ["outward_documents.organisation_id", "outward_documents.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "id"),
    )
    op.create_index("ix_broker_ledger_org_broker_date", "broker_ledger_entries", ["organisation_id", "broker_id", "entry_date"])


def downgrade() -> None:
    op.drop_index("ix_broker_ledger_org_broker_date", table_name="broker_ledger_entries")
    op.drop_table("broker_ledger_entries")
    op.drop_constraint("fk_outward_documents_org_broker", "outward_documents", type_="foreignkey")
    op.drop_constraint("ck_outward_documents_tax_type", "outward_documents", type_="check")
    op.drop_constraint("ck_outward_documents_brokerage_rate", "outward_documents", type_="check")
    op.drop_constraint("ck_outward_documents_brokerage_payer", "outward_documents", type_="check")
    op.drop_column("outward_documents", "taxable_amount")
    op.drop_column("outward_documents", "tax_type")
    op.drop_column("outward_documents", "brokerage_amount")
    op.drop_column("outward_documents", "brokerage_rate")
    op.drop_column("outward_documents", "brokerage_payer")
    op.drop_column("outward_documents", "broker_id")
    op.drop_constraint("ck_parties_brokerage_rate", "parties", type_="check")
    op.drop_constraint("ck_parties_brokerage_payer", "parties", type_="check")
    op.drop_constraint("ck_brokers_brokerage_rate", "brokers", type_="check")
    op.drop_column("parties", "brokerage_rate")
    op.drop_column("parties", "brokerage_payer")
    op.drop_column("brokers", "default_brokerage_rate")
