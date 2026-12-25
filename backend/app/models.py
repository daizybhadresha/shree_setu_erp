"""Small database model set for organisation login and inward receipts."""

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKeyConstraint, Index, Numeric, String, Text, UniqueConstraint, Uuid
from sqlalchemy import func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TimestampMixin:
    """Fields shared by records that can be reviewed or changed over time."""

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class Organisation(TimestampMixin, Base):
    """One signed-in workspace."""

    __tablename__ = "organisations"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)


class User(TimestampMixin, Base):
    """Organisation member who can record inward receipts."""

    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    email: Mapped[str] = mapped_column(String(254), nullable=False)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(512), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        CheckConstraint("role IN ('admin', 'inventory', 'staff')", name="ck_users_role"),
        UniqueConstraint("organisation_id", "email"),
        UniqueConstraint("organisation_id", "id"),
    )


class Broker(TimestampMixin, Base):
    """Optional intermediary linked to a party."""

    __tablename__ = "brokers"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(40))
    address: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        UniqueConstraint("organisation_id", "id"),
        Index(
            "uq_item_categories_org_name_lower",
            "organisation_id",
            func.lower(name),
            unique=True,
        ),
    )


class Party(TimestampMixin, Base):
    """Business party and its contact details."""

    __tablename__ = "parties"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(40))
    address: Mapped[str | None] = mapped_column(Text)
    gst_number: Mapped[str | None] = mapped_column(String(15))
    broker_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(
            ["organisation_id", "broker_id"],
            ["brokers.organisation_id", "brokers.id"],
            ondelete="SET NULL",
        ),
        UniqueConstraint("organisation_id", "id"),
        UniqueConstraint("organisation_id", "name"),
    )


class Factory(TimestampMixin, Base):
    """Receiving location."""

    __tablename__ = "factories"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    address: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        UniqueConstraint("organisation_id", "id"),
        UniqueConstraint("organisation_id", "name"),
    )


class ItemCategory(TimestampMixin, Base):
    """Organisation-specific item category."""

    __tablename__ = "item_categories"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        UniqueConstraint("organisation_id", "id"),
        UniqueConstraint("organisation_id", "name"),
    )


class Item(TimestampMixin, Base):
    """Inventory item recorded on a receipt."""

    __tablename__ = "items"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    parent_item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    base_uom: Mapped[str] = mapped_column(String(20), default="PCS", nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)
    category_record: Mapped[ItemCategory] = relationship()

    @property
    def category(self) -> str:
        return self.category_record.name

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(
            ["organisation_id", "category_id"],
            ["item_categories.organisation_id", "item_categories.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "parent_item_id"],
            ["items.organisation_id", "items.id"],
            ondelete="RESTRICT",
        ),
        UniqueConstraint("organisation_id", "id"),
        UniqueConstraint("organisation_id", "name"),
    )


class LegalEntity(TimestampMixin, Base):
    """A legal business identity belonging to an organisation workspace."""

    __tablename__ = "legal_entities"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    address: Mapped[str | None] = mapped_column(Text)
    mobile_number: Mapped[str | None] = mapped_column(String(40))
    bank_account_holder: Mapped[str | None] = mapped_column(String(200))
    bank_name: Mapped[str | None] = mapped_column(String(160))
    bank_branch: Mapped[str | None] = mapped_column(String(120))
    bank_account_number: Mapped[str | None] = mapped_column(String(80))
    bank_ifsc: Mapped[str | None] = mapped_column(String(11))
    pan: Mapped[str] = mapped_column(String(10), nullable=False)
    gstin: Mapped[str | None] = mapped_column(String(15))
    entity_type: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        CheckConstraint("status IN ('ACTIVE', 'INACTIVE')", name="ck_legal_entities_status"),
        UniqueConstraint("organisation_id", "id"),
        UniqueConstraint("organisation_id", "pan"),
        UniqueConstraint("organisation_id", "gstin"),
    )


class PartyItemRate(TimestampMixin, Base):
    """Current agreed unit rate for an item and party."""

    __tablename__ = "party_item_rates"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    party_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    item_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    agreed_rate: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(
            ["organisation_id", "party_id"],
            ["parties.organisation_id", "parties.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "item_id"],
            ["items.organisation_id", "items.id"],
            ondelete="RESTRICT",
        ),
        UniqueConstraint("organisation_id", "party_id", "item_id"),
        UniqueConstraint("organisation_id", "id"),
    )


class InwardReceipt(TimestampMixin, Base):
    """Header for goods received into a factory."""

    __tablename__ = "inward_receipts"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    factory_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    party_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    receipt_number: Mapped[str] = mapped_column(String(40), nullable=False)
    receipt_date: Mapped[date] = mapped_column(Date, nullable=False)
    lr_number: Mapped[str] = mapped_column(String(100), nullable=False)
    challan_number: Mapped[str | None] = mapped_column(String(100))
    challan_date: Mapped[date | None] = mapped_column(Date)
    total_item_quantity: Mapped[int | None] = mapped_column(BigInteger)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["factory_id"], ["factories.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(["party_id"], ["parties.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        UniqueConstraint("organisation_id", "id"),
        UniqueConstraint("organisation_id", "receipt_number"),
        Index("ix_receipts_org_date", "organisation_id", "receipt_date"),
    )


class InwardReceiptLine(Base):
    """One bale or parcel recorded on an inward receipt."""

    __tablename__ = "inward_receipt_lines"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    receipt_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    bale_number: Mapped[str] = mapped_column(String(100), nullable=False)
    quantity_received: Mapped[int] = mapped_column(BigInteger, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(["receipt_id"], ["inward_receipts.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(["item_id"], ["items.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        CheckConstraint("quantity_received > 0", name="ck_receipt_lines_quantity_positive"),
        UniqueConstraint("organisation_id", "id"),
    )


class InwardReceiptItemDetail(Base):
    """Optional item breakdown for a received bale."""

    __tablename__ = "inward_receipt_item_details"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    receipt_line_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    item_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    quantity: Mapped[int] = mapped_column(BigInteger, nullable=False)

    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "receipt_line_id"],
            ["inward_receipt_lines.organisation_id", "inward_receipt_lines.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "item_id"],
            ["items.organisation_id", "items.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        CheckConstraint("quantity > 0", name="ck_receipt_item_details_quantity_positive"),
        UniqueConstraint("organisation_id", "id"),
        Index("ix_receipt_item_details_org_receipt_line", "organisation_id", "receipt_line_id"),
    )


class OutwardDocument(TimestampMixin, Base):
    """Supplier invoice or stock delivery challan prepared by a legal entity."""

    __tablename__ = "outward_documents"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    entity_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    party_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    document_type: Mapped[str] = mapped_column(String(30), nullable=False)
    document_number: Mapped[str] = mapped_column(String(50), nullable=False)
    document_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[date | None] = mapped_column(Date)
    entity_name: Mapped[str] = mapped_column(String(200), nullable=False)
    entity_address: Mapped[str | None] = mapped_column(Text)
    entity_mobile_number: Mapped[str | None] = mapped_column(String(40))
    entity_bank_account_holder: Mapped[str | None] = mapped_column(String(200))
    entity_bank_name: Mapped[str | None] = mapped_column(String(160))
    entity_bank_branch: Mapped[str | None] = mapped_column(String(120))
    entity_bank_account_number: Mapped[str | None] = mapped_column(String(80))
    entity_bank_ifsc: Mapped[str | None] = mapped_column(String(11))
    entity_pan: Mapped[str] = mapped_column(String(10), nullable=False)
    entity_gstin: Mapped[str | None] = mapped_column(String(15))
    entity_type: Mapped[str] = mapped_column(String(80), nullable=False)
    delivery_challan_number: Mapped[str | None] = mapped_column(String(50))
    party_name: Mapped[str] = mapped_column(String(200), nullable=False)
    party_address: Mapped[str | None] = mapped_column(Text)
    party_phone: Mapped[str | None] = mapped_column(String(40))
    party_gst_number: Mapped[str | None] = mapped_column(String(15))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    tax_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        CheckConstraint(
            "document_type IN ('SUPPLIER_INVOICE', 'DELIVERY_CHALLAN')",
            name="ck_outward_documents_type",
        ),
        ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        ForeignKeyConstraint(
            ["organisation_id", "entity_id"],
            ["legal_entities.organisation_id", "legal_entities.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "party_id"],
            ["parties.organisation_id", "parties.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        UniqueConstraint("organisation_id", "id"),
        UniqueConstraint("organisation_id", "entity_id", "document_number"),
        Index("ix_outward_documents_org_date", "organisation_id", "document_date"),
    )


class OutwardDocumentLine(Base):
    """One invoice item or inward bale on an outward document."""

    __tablename__ = "outward_document_lines"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    organisation_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    document_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    receipt_line_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    bale_number: Mapped[str | None] = mapped_column(String(100))
    source_challan_number: Mapped[str | None] = mapped_column(String(100))
    is_reject_return: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    quantity: Mapped[int] = mapped_column(BigInteger, nullable=False)
    unit_rate: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    tax_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    line_subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    tax_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_outward_document_lines_quantity_positive"),
        ForeignKeyConstraint(
            ["organisation_id", "document_id"],
            ["outward_documents.organisation_id", "outward_documents.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "item_id"],
            ["items.organisation_id", "items.id"],
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "receipt_line_id"],
            ["inward_receipt_lines.organisation_id", "inward_receipt_lines.id"],
            ondelete="RESTRICT",
        ),
        UniqueConstraint("organisation_id", "id"),
        Index("ix_outward_document_lines_org_receipt_line", "organisation_id", "receipt_line_id"),
    )
