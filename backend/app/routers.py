"""Organisation login, simple masters, and inward receipt routes."""

from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated, TypeVar
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query
from sqlalchemy import Select, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.dependencies import CurrentUser, DbSession, require_roles
from app.models import (
    Broker,
    BrokerLedgerEntry,
    Factory,
    InwardReceipt,
    InwardReceiptItemDetail,
    InwardReceiptLine,
    Item,
    ItemCategory,
    LegalEntity,
    Organisation,
    OutwardDocument,
    OutwardDocumentLine,
    Party,
    PartyItemRate,
    User,
)
from app.schemas import (
    BrokerCreate,
    BrokerOut,
    BrokerUpdate,
    AvailableStockOut,
    FactoryCreate,
    FactoryOut,
    MasterStatusUpdate,
    FactoryUpdate,
    ItemCreate,
    ItemCategoryCreate,
    ItemCategoryOut,
    ItemOut,
    ItemUpdate,
    LegalEntityCreate,
    LegalEntityOut,
    OutwardCreate,
    OutwardLineOut,
    OutwardOut,
    PairedOutwardCreate,
    PairedOutwardOut,
    AvailableStockItemOut,
    PartyItemRateOut,
    PartyItemRateUpsert,
    BrokerPaymentCreate,
    BrokerLedgerEntryOut,
    BrokerLedgerOut,
    LoginRequest,
    PartyCreate,
    PartyOut,
    PartyUpdate,
    ReceiptChallanUpdate,
    ReceiptCreate,
    ReceiptItemDetailOut,
    ReceiptUpdate,
    ReceiptLineOut,
    ReceiptOut,
    TokenOut,
    UserOut,
)
from app.security import (
    create_access_token,
    verify_password,
    verify_unknown_user_password,
)

api = APIRouter(prefix="/api")
InventoryUser = Annotated[User, Depends(require_roles("admin", "inventory"))]
AdminUser = Annotated[User, Depends(require_roles("admin"))]

MasterRecord = TypeVar("MasterRecord", Party, Broker, Item, ItemCategory, LegalEntity)


def get_master_for_update(db: Session, model: type[MasterRecord], record_id: UUID, user: User, label: str) -> MasterRecord:
    record = db.scalar(
        select(model).where(model.id == record_id, model.organisation_id == user.organisation_id).with_for_update()
    )
    if record is None:
        raise HTTPException(status_code=404, detail=f"{label} not found")
    return record


def delete_unused_master(
    db: Session,
    record: Party | Broker | Item | ItemCategory | LegalEntity,
    references: list[Select[tuple[UUID]]],
    label: str,
) -> None:
    message = f"{label} is used by existing records and cannot be deleted. Deactivate it instead."
    if any(db.scalar(query.limit(1)) is not None for query in references):
        raise HTTPException(status_code=409, detail=message)
    db.delete(record)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=message) from None


def has_inactive_bale_items(db: Session, organisation_id: UUID, line_ids: set[UUID]) -> bool:
    if not line_ids:
        return False
    line_items = select(InwardReceiptLine.item_id).where(
        InwardReceiptLine.organisation_id == organisation_id,
        InwardReceiptLine.id.in_(line_ids),
    )
    detail_items = select(InwardReceiptItemDetail.item_id).where(
        InwardReceiptItemDetail.organisation_id == organisation_id,
        InwardReceiptItemDetail.receipt_line_id.in_(line_ids),
    )
    return db.scalar(
        select(Item.id).where(
            Item.organisation_id == organisation_id,
            Item.is_active.is_(False),
            Item.id.in_(line_items) | Item.id.in_(detail_items),
        ).limit(1)
    ) is not None


def receipts_out(db, receipts: list[InwardReceipt]) -> list[ReceiptOut]:
    """Build receipt responses using two bulk queries instead of per-receipt queries."""
    if not receipts:
        return []
    organisation_ids = {receipt.organisation_id for receipt in receipts}
    receipt_ids = [receipt.id for receipt in receipts]
    lines = db.scalars(
        select(InwardReceiptLine)
        .where(
            InwardReceiptLine.organisation_id.in_(organisation_ids),
            InwardReceiptLine.receipt_id.in_(receipt_ids),
        )
        .order_by(InwardReceiptLine.receipt_id, InwardReceiptLine.bale_number)
    ).all()
    line_ids = [line.id for line in lines]
    detail_rows = db.execute(
        select(InwardReceiptItemDetail, Item.name)
        .join(
            Item,
            (Item.id == InwardReceiptItemDetail.item_id)
            & (Item.organisation_id == InwardReceiptItemDetail.organisation_id),
        )
        .where(
            InwardReceiptItemDetail.organisation_id.in_(organisation_ids),
            InwardReceiptItemDetail.receipt_line_id.in_(line_ids),
        )
        .order_by(InwardReceiptItemDetail.receipt_line_id, Item.name)
    ).all() if line_ids else []

    details_by_line: dict[UUID, list[ReceiptItemDetailOut]] = {}
    for detail, item_name in detail_rows:
        details_by_line.setdefault(detail.receipt_line_id, []).append(
            ReceiptItemDetailOut(
                id=detail.id,
                item_id=detail.item_id,
                item_name=item_name,
                quantity=detail.quantity,
            )
        )

    lines_by_receipt: dict[UUID, list[ReceiptLineOut]] = {}
    for line in lines:
        lines_by_receipt.setdefault(line.receipt_id, []).append(
            ReceiptLineOut(
                id=line.id,
                item_id=line.item_id,
                bale_number=line.bale_number,
                quantity_received=line.quantity_received,
                item_details=details_by_line.get(line.id, []),
            )
        )

    return [
        ReceiptOut(
            id=receipt.id,
            receipt_number=receipt.receipt_number,
            factory_id=receipt.factory_id,
            party_id=receipt.party_id,
            receipt_date=receipt.receipt_date,
            lr_number=receipt.lr_number,
            lr_date=receipt.lr_date,
            saree_description=receipt.saree_description,
            challan_number=receipt.challan_number,
            challan_date=receipt.challan_date,
            total_item_quantity=receipt.total_item_quantity,
            notes=receipt.notes,
            lines=lines_by_receipt.get(receipt.id, []),
        )
        for receipt in receipts
    ]


def receipt_out(db, receipt: InwardReceipt) -> ReceiptOut:
    return receipts_out(db, [receipt])[0]


def outward_documents_out(db, documents: list[OutwardDocument]) -> list[OutwardOut]:
    if not documents:
        return []
    organisation_ids = {document.organisation_id for document in documents}
    document_ids = [document.id for document in documents]
    lines = db.scalars(
        select(OutwardDocumentLine)
        .where(
            OutwardDocumentLine.organisation_id.in_(organisation_ids),
            OutwardDocumentLine.document_id.in_(document_ids),
        )
        .order_by(OutwardDocumentLine.document_id, OutwardDocumentLine.id)
    ).all()
    lines_by_document: dict[UUID, list[OutwardLineOut]] = {}
    for line in lines:
        lines_by_document.setdefault(line.document_id, []).append(
            OutwardLineOut.model_validate(line)
        )

    return [
        OutwardOut(
            id=document.id,
            document_type=document.document_type,
            document_number=document.document_number,
            document_date=document.document_date,
            due_date=document.due_date,
            entity_id=document.entity_id,
            entity_name=document.entity_name,
            entity_address=document.entity_address,
            entity_mobile_number=document.entity_mobile_number,
            entity_email=document.entity_email,
            entity_bank_account_holder=document.entity_bank_account_holder,
            entity_bank_name=document.entity_bank_name,
            entity_bank_branch=document.entity_bank_branch,
            entity_bank_account_number=document.entity_bank_account_number,
            entity_bank_ifsc=document.entity_bank_ifsc,
            entity_pan=document.entity_pan,
            entity_gstin=document.entity_gstin,
            entity_type=document.entity_type,
            delivery_challan_number=document.delivery_challan_number,
            party_id=document.party_id,
            party_name=document.party_name,
            party_address=document.party_address,
            party_phone=document.party_phone,
            party_gst_number=document.party_gst_number,
            subtotal=document.subtotal,
            tax_total=document.tax_total,
            grand_total=document.grand_total,
            broker_id=document.broker_id,
            brokerage_payer=document.brokerage_payer,
            brokerage_rate=document.brokerage_rate,
            brokerage_amount=document.brokerage_amount,
            tax_type=document.tax_type,
            taxable_amount=document.taxable_amount,
            notes=document.notes,
            deleted_at=document.deleted_at,
            lines=lines_by_document.get(document.id, []),
        )
        for document in documents
    ]


def outward_document_out(db, document: OutwardDocument) -> OutwardOut:
    return outward_documents_out(db, [document])[0]


def resolve_brokerage(
    db,
    party: Party,
    organisation_id: UUID,
    add_brokerage: bool,
    broker_id: UUID | None,
    brokerage_payer: str | None,
    brokerage_rate: Decimal | None,
) -> tuple[Broker | None, str | None, Decimal | None]:
    if not add_brokerage:
        return None, None, None

    selected_broker_id = broker_id
    broker = None
    if selected_broker_id is not None:
        broker = db.scalar(
            select(Broker).where(
                Broker.id == selected_broker_id,
                Broker.organisation_id == organisation_id,
                Broker.is_active.is_(True),
            )
        )
        if broker is None:
            raise HTTPException(status_code=422, detail="Broker is invalid")

    payer = brokerage_payer
    rate = brokerage_rate
    if broker is not None:
        payer = payer or "PARTY"
        if rate is None:
            rate = broker.default_brokerage_rate
    else:
        payer = None
        rate = None
    return broker, payer, rate


def apply_invoice_brokerage_and_tax(
    prepared_lines: list[dict],
    subtotal: Decimal,
    tax_type: str,
    brokerage_amount: Decimal,
) -> tuple[Decimal, Decimal, Decimal]:
    subtotal = subtotal.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    brokerage_amount = brokerage_amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    taxable_amount = (subtotal - brokerage_amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if taxable_amount < 0:
        raise HTTPException(status_code=422, detail="Brokerage cannot exceed the invoice subtotal")

    tax_total = Decimal("0.00")
    allocated_brokerage = Decimal("0.00")
    for index, line in enumerate(prepared_lines):
        line_subtotal = line["line_subtotal"]
        if brokerage_amount and subtotal:
            if index == len(prepared_lines) - 1:
                line_brokerage = brokerage_amount - allocated_brokerage
            else:
                line_brokerage = (
                    brokerage_amount * line_subtotal / subtotal
                ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                allocated_brokerage += line_brokerage
        else:
            line_brokerage = Decimal("0.00")
        taxable_line = (line_subtotal - line_brokerage).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if tax_type == "NONE":
            line_tax = Decimal("0.00")
        else:
            line_tax = (taxable_line * line["tax_rate"] / Decimal("100")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        line["line_subtotal"] = line_subtotal
        line["tax_amount"] = line_tax
        line["line_total"] = taxable_line + line_tax
        tax_total += line_tax
    return taxable_amount, tax_total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), subtotal


def add_broker_ledger_entry(
    db,
    user: User,
    broker_id: UUID,
    document_id: UUID,
    entry_type: str,
    entry_date: date,
    signed_amount: Decimal,
    reference: str | None = None,
) -> BrokerLedgerEntry:
    entry = BrokerLedgerEntry(
        organisation_id=user.organisation_id,
        broker_id=broker_id,
        outward_document_id=document_id,
        entry_type=entry_type,
        entry_date=entry_date,
        signed_amount=signed_amount,
        reference=reference,
        created_by=user.id,
    )
    db.add(entry)
    return entry


def name_initials(name: str) -> str:
    words = "".join(character for character in name.upper() if character.isalnum() or character.isspace()).split()
    if len(words) >= 2:
        return (words[0][0] + words[1][0])
    letters = "".join(words)
    return (letters[:2] if letters else "XX")


def latest_numeric_sequence(numbers: list[str]) -> int:
    sequences = (number.rsplit("-", 1)[1] for number in numbers)
    return max((int(sequence) for sequence in sequences if sequence.isdigit()), default=0)


def next_invoice_number(db, organisation_id: UUID, entity: LegalEntity, document_date: date) -> str:
    entity_code = name_initials(entity.legal_name)
    prefix = f"INV-{document_date.year}-"
    existing_numbers = db.scalars(
        select(OutwardDocument.document_number).where(
            OutwardDocument.organisation_id == organisation_id,
            OutwardDocument.entity_id == entity.id,
            OutwardDocument.document_type == "SUPPLIER_INVOICE",
            OutwardDocument.document_number.like(f"{prefix}%"),
        )
    ).all()
    latest_sequence = latest_numeric_sequence(existing_numbers)
    return f"INV-{document_date.year}-{entity_code}-{latest_sequence + 1:04d}"


def next_challan_number(db, organisation_id: UUID, entity: LegalEntity, document_date: date) -> str:
    entity_code = name_initials(entity.legal_name)
    prefix = f"DC-{document_date.year}-"
    existing_numbers = db.scalars(
        select(OutwardDocument.document_number).where(
            OutwardDocument.organisation_id == organisation_id,
            OutwardDocument.entity_id == entity.id,
            OutwardDocument.document_type == "DELIVERY_CHALLAN",
            OutwardDocument.document_number.like(f"{prefix}%"),
        )
    ).all()
    latest_sequence = latest_numeric_sequence(existing_numbers)
    return f"DC-{document_date.year}-{entity_code}-{latest_sequence + 1:04d}"


def configure_api(app: FastAPI) -> None:
    app.include_router(api)


@api.post("/auth/login", response_model=TokenOut)
def login(payload: LoginRequest, db: DbSession) -> TokenOut:
    organisation = db.scalar(
        select(Organisation).where(Organisation.slug == payload.organisation_slug.lower())
    )
    user = None
    if organisation is not None:
        user = db.scalar(
            select(User).where(
                User.organisation_id == organisation.id,
                User.email == payload.email.lower(),
                User.is_active.is_(True),
            )
        )
    if user is None:
        verify_unknown_user_password(payload.password)
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return TokenOut(
        access_token=create_access_token(user.id),
        user=UserOut.model_validate(user),
    )


@api.get("/auth/me", response_model=UserOut)
def who_am_i(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@api.get("/brokers", response_model=list[BrokerOut])
def list_brokers(db: DbSession, user: CurrentUser, include_inactive: bool = False) -> list[BrokerOut]:
    query = select(Broker).where(Broker.organisation_id == user.organisation_id)
    if not include_inactive:
        query = query.where(Broker.is_active.is_(True))
    brokers = db.scalars(
        query.order_by(Broker.name)
    ).all()
    return [BrokerOut.model_validate(broker) for broker in brokers]


@api.post("/brokers", response_model=BrokerOut, status_code=201)
def create_broker(payload: BrokerCreate, db: DbSession, user: CurrentUser) -> BrokerOut:
    broker = Broker(
        organisation_id=user.organisation_id,
        name=payload.name,
        phone=payload.phone,
        address=payload.address,
        default_brokerage_rate=payload.default_brokerage_rate,
        is_active=True,
    )
    db.add(broker)
    try:
        db.commit()
        db.refresh(broker)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Broker name already exists") from None
    return BrokerOut.model_validate(broker)


@api.patch("/brokers/{broker_id}", response_model=BrokerOut)
def update_broker(
    broker_id: UUID,
    payload: BrokerUpdate,
    db: DbSession,
    user: AdminUser,
) -> BrokerOut:
    broker = db.scalar(
        select(Broker).where(
            Broker.id == broker_id,
            Broker.organisation_id == user.organisation_id,
        )
    )
    if broker is None:
        raise HTTPException(status_code=404, detail="Broker not found")

    broker.name = payload.name
    broker.phone = payload.phone
    broker.address = payload.address
    broker.default_brokerage_rate = payload.default_brokerage_rate
    try:
        db.commit()
        db.refresh(broker)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Broker name already exists") from None
    return BrokerOut.model_validate(broker)


@api.patch("/brokers/{broker_id}/status", response_model=BrokerOut)
def update_broker_status(broker_id: UUID, payload: MasterStatusUpdate, db: DbSession, user: AdminUser) -> BrokerOut:
    broker = get_master_for_update(db, Broker, broker_id, user, "Broker")
    broker.is_active = payload.is_active
    db.commit()
    db.refresh(broker)
    return BrokerOut.model_validate(broker)


@api.delete("/brokers/{broker_id}", status_code=204)
def delete_broker(broker_id: UUID, db: DbSession, user: AdminUser) -> None:
    broker = get_master_for_update(db, Broker, broker_id, user, "Broker")
    delete_unused_master(db, broker, [
        select(OutwardDocument.id).where(OutwardDocument.broker_id == broker.id),
        select(BrokerLedgerEntry.id).where(BrokerLedgerEntry.broker_id == broker.id),
    ], "Broker")


@api.get("/brokers/{broker_id}/ledger", response_model=BrokerLedgerOut)
def list_broker_ledger(
    broker_id: UUID,
    db: DbSession,
    user: CurrentUser,
) -> BrokerLedgerOut:
    broker = db.scalar(
        select(Broker).where(
            Broker.id == broker_id,
            Broker.organisation_id == user.organisation_id,
        )
    )
    if broker is None:
        raise HTTPException(status_code=404, detail="Broker not found")
    entries = db.scalars(
        select(BrokerLedgerEntry)
        .where(
            BrokerLedgerEntry.organisation_id == user.organisation_id,
            BrokerLedgerEntry.broker_id == broker_id,
        )
        .order_by(BrokerLedgerEntry.entry_date.desc(), BrokerLedgerEntry.created_at.desc())
    ).all()
    balance = sum((entry.signed_amount for entry in entries), Decimal("0.00")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    party_paid_documents = db.scalars(
        select(OutwardDocument)
        .where(
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.broker_id == broker_id,
            OutwardDocument.brokerage_payer == "PARTY",
            OutwardDocument.deleted_at.is_(None),
            OutwardDocument.document_type == "SUPPLIER_INVOICE",
            OutwardDocument.brokerage_amount > 0,
        )
        .order_by(OutwardDocument.document_date.desc(), OutwardDocument.created_at.desc())
    ).all()
    document_ids = {entry.outward_document_id for entry in entries if entry.outward_document_id is not None}
    documents = db.scalars(
        select(OutwardDocument).where(
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.id.in_(document_ids),
        )
    ).all() if document_ids else []
    documents_by_id = {document.id: document for document in documents}
    ledger_entries = []
    for entry in entries:
        document = documents_by_id.get(entry.outward_document_id)
        ledger_entry = BrokerLedgerEntryOut.model_validate(entry)
        if document is not None:
            ledger_entry.reference = entry.reference or document.document_number
            ledger_entry.party_name = document.party_name
            ledger_entry.brokerage_amount = document.brokerage_amount
        ledger_entries.append(ledger_entry)
    ledger_entries.extend([
        BrokerLedgerEntryOut(
            id=document.id,
            outward_document_id=document.id,
            entry_type="PARTY_PAID",
            entry_date=document.document_date,
            signed_amount=Decimal("0.00"),
            brokerage_amount=document.brokerage_amount,
            party_name=document.party_name,
            reference=document.document_number,
            notes="Paid by party; excluded from broker balance",
        )
        for document in party_paid_documents
    ])
    ledger_entries.sort(key=lambda entry: entry.entry_date, reverse=True)
    return BrokerLedgerOut(balance=balance, entries=ledger_entries)


@api.post("/brokers/{broker_id}/payments", response_model=BrokerLedgerEntryOut, status_code=201)
def create_broker_payment(
    broker_id: UUID,
    payload: BrokerPaymentCreate,
    db: DbSession,
    user: AdminUser,
) -> BrokerLedgerEntryOut:
    broker = db.scalar(
        select(Broker).where(
            Broker.id == broker_id,
            Broker.organisation_id == user.organisation_id,
        )
    )
    if broker is None:
        raise HTTPException(status_code=404, detail="Broker not found")
    if not broker.is_active:
        raise HTTPException(status_code=409, detail="Reactivate the broker before recording a payment")
    entry = BrokerLedgerEntry(
        organisation_id=user.organisation_id,
        broker_id=broker_id,
        outward_document_id=None,
        entry_type="PAYMENT",
        entry_date=payload.entry_date,
        signed_amount=-payload.amount,
        reference=payload.reference,
        notes=payload.notes,
        created_by=user.id,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return BrokerLedgerEntryOut.model_validate(entry)


@api.get("/legal-entities", response_model=list[LegalEntityOut])
def list_legal_entities(db: DbSession, user: CurrentUser) -> list[LegalEntityOut]:
    entities = db.scalars(
        select(LegalEntity)
        .where(LegalEntity.organisation_id == user.organisation_id)
        .order_by(LegalEntity.legal_name)
    ).all()
    return [LegalEntityOut.model_validate(entity) for entity in entities]


@api.post("/legal-entities", response_model=LegalEntityOut, status_code=201)
def create_legal_entity(
    payload: LegalEntityCreate,
    db: DbSession,
    user: AdminUser,
) -> LegalEntityOut:
    entity = LegalEntity(
        organisation_id=user.organisation_id,
        legal_name=payload.legal_name,
        address=payload.address,
        mobile_number=payload.mobile_number,
        email=payload.email,
        bank_account_holder=payload.bank_account_holder,
        bank_name=payload.bank_name,
        bank_branch=payload.bank_branch,
        bank_account_number=payload.bank_account_number,
        bank_ifsc=payload.bank_ifsc,
        pan=payload.pan,
        gstin=payload.gstin,
        entity_type=payload.entity_type,
        status=payload.status,
    )
    db.add(entity)
    try:
        db.commit()
        db.refresh(entity)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A legal entity with this PAN already exists") from None
    return LegalEntityOut.model_validate(entity)


@api.patch("/legal-entities/{entity_id}", response_model=LegalEntityOut)
def update_legal_entity(
    entity_id: UUID,
    payload: LegalEntityCreate,
    db: DbSession,
    user: AdminUser,
) -> LegalEntityOut:
    entity = db.scalar(
        select(LegalEntity).where(
            LegalEntity.id == entity_id,
            LegalEntity.organisation_id == user.organisation_id,
        )
    )
    if entity is None:
        raise HTTPException(status_code=404, detail="Legal entity not found")
    pan_owner = db.scalar(
        select(LegalEntity).where(
            LegalEntity.organisation_id == user.organisation_id,
            LegalEntity.pan == payload.pan,
            LegalEntity.id != entity_id,
        )
    )
    if pan_owner is not None:
        raise HTTPException(status_code=409, detail="A legal entity with this PAN already exists")
    if payload.gstin is not None:
        gstin_owner = db.scalar(
            select(LegalEntity).where(
                LegalEntity.organisation_id == user.organisation_id,
                LegalEntity.gstin == payload.gstin,
                LegalEntity.id != entity_id,
            )
        )
        if gstin_owner is not None:
            raise HTTPException(status_code=409, detail="A legal entity with this GSTIN already exists")
    entity.legal_name = payload.legal_name
    entity.address = payload.address
    entity.mobile_number = payload.mobile_number
    entity.email = payload.email
    entity.bank_account_holder = payload.bank_account_holder
    entity.bank_name = payload.bank_name
    entity.bank_branch = payload.bank_branch
    entity.bank_account_number = payload.bank_account_number
    entity.bank_ifsc = payload.bank_ifsc
    entity.pan = payload.pan
    entity.gstin = payload.gstin
    entity.entity_type = payload.entity_type
    entity.status = payload.status
    try:
        db.commit()
        db.refresh(entity)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A legal entity with this PAN already exists") from None
    return LegalEntityOut.model_validate(entity)


@api.patch("/legal-entities/{entity_id}/status", response_model=LegalEntityOut)
def update_legal_entity_status(entity_id: UUID, payload: MasterStatusUpdate, db: DbSession, user: AdminUser) -> LegalEntityOut:
    entity = get_master_for_update(db, LegalEntity, entity_id, user, "Legal entity")
    entity.status = "ACTIVE" if payload.is_active else "INACTIVE"
    db.commit()
    db.refresh(entity)
    return LegalEntityOut.model_validate(entity)


@api.delete("/legal-entities/{entity_id}", status_code=204)
def delete_legal_entity(entity_id: UUID, db: DbSession, user: AdminUser) -> None:
    entity = get_master_for_update(db, LegalEntity, entity_id, user, "Legal entity")
    delete_unused_master(db, entity, [
        select(OutwardDocument.id).where(OutwardDocument.entity_id == entity.id),
    ], "Legal entity")


@api.get("/party-item-rates", response_model=list[PartyItemRateOut])
def list_party_item_rates(
    db: DbSession,
    user: CurrentUser,
    party_id: UUID | None = None,
) -> list[PartyItemRateOut]:
    statement = select(PartyItemRate).where(
        PartyItemRate.organisation_id == user.organisation_id,
    )
    if party_id is not None:
        statement = statement.where(PartyItemRate.party_id == party_id)
    rates = db.scalars(statement.order_by(PartyItemRate.party_id, PartyItemRate.item_id)).all()
    return [PartyItemRateOut.model_validate(rate) for rate in rates]


@api.put("/parties/{party_id}/item-rates/{item_id}", response_model=PartyItemRateOut)
def upsert_party_item_rate(
    party_id: UUID,
    item_id: UUID,
    payload: PartyItemRateUpsert,
    db: DbSession,
    user: AdminUser,
) -> PartyItemRateOut:
    party = db.scalar(
        select(Party).where(
            Party.id == party_id,
            Party.organisation_id == user.organisation_id,
        )
    )
    item = db.scalar(
        select(Item).where(
            Item.id == item_id,
            Item.organisation_id == user.organisation_id,
        )
    )
    if party is None or item is None:
        raise HTTPException(status_code=404, detail="Party or item not found")
    if not party.is_active or not item.is_active:
        raise HTTPException(status_code=409, detail="Reactivate the party and item before changing rates")

    rate = db.scalar(
        select(PartyItemRate).where(
            PartyItemRate.organisation_id == user.organisation_id,
            PartyItemRate.party_id == party_id,
            PartyItemRate.item_id == item_id,
        )
    )
    if rate is None:
        rate = PartyItemRate(
            organisation_id=user.organisation_id,
            party_id=party_id,
            item_id=item_id,
            agreed_rate=payload.agreed_rate,
            effective_from=payload.effective_from,
            is_active=payload.is_active,
        )
        db.add(rate)
    else:
        rate.agreed_rate = payload.agreed_rate
        rate.effective_from = payload.effective_from
        rate.is_active = payload.is_active
    try:
        db.commit()
        db.refresh(rate)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save party item rate") from None
    return PartyItemRateOut.model_validate(rate)


@api.get("/parties", response_model=list[PartyOut])
def list_parties(db: DbSession, user: CurrentUser, include_inactive: bool = False) -> list[PartyOut]:
    query = select(Party).where(Party.organisation_id == user.organisation_id)
    if not include_inactive:
        query = query.where(Party.is_active.is_(True))
    parties = db.scalars(
        query.order_by(Party.name)
    ).all()
    return [PartyOut.model_validate(party) for party in parties]


@api.post("/parties", response_model=PartyOut, status_code=201)
def create_party(payload: PartyCreate, db: DbSession, user: CurrentUser) -> PartyOut:
    party = Party(
        organisation_id=user.organisation_id,
        name=payload.name,
        phone=payload.phone,
        address=payload.address,
        gst_number=payload.gst_number,
        is_active=True,
    )
    db.add(party)
    try:
        db.commit()
        db.refresh(party)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Party name already exists") from None
    return PartyOut.model_validate(party)


@api.patch("/parties/{party_id}", response_model=PartyOut)
def update_party(
    party_id: UUID,
    payload: PartyUpdate,
    db: DbSession,
    user: AdminUser,
) -> PartyOut:
    party = db.scalar(
        select(Party).where(
            Party.id == party_id,
            Party.organisation_id == user.organisation_id,
        )
    )
    if party is None:
        raise HTTPException(status_code=404, detail="Party not found")

    party.name = payload.name
    party.phone = payload.phone
    party.address = payload.address
    party.gst_number = payload.gst_number
    try:
        db.commit()
        db.refresh(party)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Party name already exists") from None
    return PartyOut.model_validate(party)


@api.patch("/parties/{party_id}/status", response_model=PartyOut)
def update_party_status(party_id: UUID, payload: MasterStatusUpdate, db: DbSession, user: AdminUser) -> PartyOut:
    party = get_master_for_update(db, Party, party_id, user, "Party")
    party.is_active = payload.is_active
    db.commit()
    db.refresh(party)
    return PartyOut.model_validate(party)


@api.delete("/parties/{party_id}", status_code=204)
def delete_party(party_id: UUID, db: DbSession, user: AdminUser) -> None:
    party = get_master_for_update(db, Party, party_id, user, "Party")
    delete_unused_master(db, party, [
        select(InwardReceipt.id).where(InwardReceipt.party_id == party.id),
        select(OutwardDocument.id).where(OutwardDocument.party_id == party.id),
        select(PartyItemRate.id).where(PartyItemRate.party_id == party.id),
    ], "Party")


@api.get("/factories", response_model=list[FactoryOut])
def list_factories(
    db: DbSession, user: CurrentUser, include_inactive: bool = False
) -> list[FactoryOut]:
    query = select(Factory).where(Factory.organisation_id == user.organisation_id)
    if not include_inactive:
        query = query.where(Factory.is_active.is_(True))
    factories = db.scalars(
        query.order_by(Factory.name)
    ).all()
    return [FactoryOut.model_validate(factory) for factory in factories]


@api.post("/factories", response_model=FactoryOut, status_code=201)
def create_factory(payload: FactoryCreate, db: DbSession, user: CurrentUser) -> FactoryOut:
    factory = Factory(
        organisation_id=user.organisation_id,
        name=payload.name,
        address=payload.address,
        is_active=True,
    )
    db.add(factory)
    try:
        db.commit()
        db.refresh(factory)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Factory name already exists") from None
    return FactoryOut.model_validate(factory)


@api.patch("/factories/{factory_id}", response_model=FactoryOut)
def update_factory(
    factory_id: UUID,
    payload: FactoryUpdate,
    db: DbSession,
    user: AdminUser,
) -> FactoryOut:
    factory = db.scalar(
        select(Factory).where(
            Factory.id == factory_id,
            Factory.organisation_id == user.organisation_id,
        )
    )
    if factory is None:
        raise HTTPException(status_code=404, detail="Factory not found")

    factory.name = payload.name
    factory.address = payload.address
    try:
        db.commit()
        db.refresh(factory)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Factory name already exists") from None
    return FactoryOut.model_validate(factory)


@api.patch("/factories/{factory_id}/status", response_model=FactoryOut)
def update_factory_status(
    factory_id: UUID,
    payload: MasterStatusUpdate,
    db: DbSession,
    user: AdminUser,
) -> FactoryOut:
    factory = db.scalar(
        select(Factory).where(
            Factory.id == factory_id,
            Factory.organisation_id == user.organisation_id,
        )
    )
    if factory is None:
        raise HTTPException(status_code=404, detail="Factory not found")
    factory.is_active = payload.is_active
    db.commit()
    db.refresh(factory)
    return FactoryOut.model_validate(factory)


@api.delete("/factories/{factory_id}", status_code=204)
def delete_factory(factory_id: UUID, db: DbSession, user: AdminUser) -> None:
    factory = db.scalar(
        select(Factory).where(
            Factory.id == factory_id,
            Factory.organisation_id == user.organisation_id,
        )
    )
    if factory is None:
        raise HTTPException(status_code=404, detail="Factory not found")
    used = db.scalar(select(InwardReceipt.id).where(InwardReceipt.factory_id == factory.id).limit(1))
    if used is not None:
        raise HTTPException(
            status_code=409,
            detail="Factory is used by inward receipts and cannot be deleted. Deactivate it instead.",
        )
    db.delete(factory)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Factory is used by inward receipts and cannot be deleted. Deactivate it instead.",
        ) from None


@api.get("/item-categories", response_model=list[ItemCategoryOut])
def list_item_categories(db: DbSession, user: CurrentUser, include_inactive: bool = False) -> list[ItemCategoryOut]:
    query = select(ItemCategory).where(ItemCategory.organisation_id == user.organisation_id)
    if not include_inactive:
        query = query.where(ItemCategory.is_active.is_(True))
    categories = db.scalars(
        query.order_by(ItemCategory.name)
    ).all()
    return [ItemCategoryOut.model_validate(category) for category in categories]


@api.post("/item-categories", response_model=ItemCategoryOut, status_code=201)
def create_item_category(
    payload: ItemCategoryCreate,
    db: DbSession,
    user: AdminUser,
) -> ItemCategoryOut:
    existing = db.scalar(
        select(ItemCategory.id).where(
            ItemCategory.organisation_id == user.organisation_id,
            func.lower(ItemCategory.name) == payload.name.lower(),
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Item category already exists")

    category = ItemCategory(
        organisation_id=user.organisation_id,
        name=payload.name,
        is_active=True,
    )
    db.add(category)
    try:
        db.commit()
        db.refresh(category)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Item category already exists") from None
    return ItemCategoryOut.model_validate(category)


@api.patch("/item-categories/{category_id}", response_model=ItemCategoryOut)
def update_item_category(category_id: UUID, payload: ItemCategoryCreate, db: DbSession, user: AdminUser) -> ItemCategoryOut:
    category = get_master_for_update(db, ItemCategory, category_id, user, "Item category")
    existing = db.scalar(select(ItemCategory.id).where(
        ItemCategory.organisation_id == user.organisation_id,
        ItemCategory.id != category_id,
        func.lower(ItemCategory.name) == payload.name.lower(),
    ))
    if existing is not None:
        raise HTTPException(status_code=409, detail="Item category already exists")
    category.name = payload.name
    try:
        db.commit()
        db.refresh(category)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Item category already exists") from None
    return ItemCategoryOut.model_validate(category)


@api.patch("/item-categories/{category_id}/status", response_model=ItemCategoryOut)
def update_item_category_status(category_id: UUID, payload: MasterStatusUpdate, db: DbSession, user: AdminUser) -> ItemCategoryOut:
    category = get_master_for_update(db, ItemCategory, category_id, user, "Item category")
    category.is_active = payload.is_active
    db.commit()
    db.refresh(category)
    return ItemCategoryOut.model_validate(category)


@api.delete("/item-categories/{category_id}", status_code=204)
def delete_item_category(category_id: UUID, db: DbSession, user: AdminUser) -> None:
    category = get_master_for_update(db, ItemCategory, category_id, user, "Item category")
    delete_unused_master(db, category, [
        select(Item.id).where(Item.category_id == category.id),
    ], "Item category")


@api.get("/items", response_model=list[ItemOut])
def list_items(db: DbSession, user: CurrentUser, include_inactive: bool = False) -> list[ItemOut]:
    query = select(Item).where(Item.organisation_id == user.organisation_id)
    if not include_inactive:
        query = query.where(Item.is_active.is_(True))
    items = db.scalars(
        query.order_by(Item.name)
    ).all()
    return [ItemOut.model_validate(item) for item in items]


@api.post("/items", response_model=ItemOut, status_code=201)
def create_item(payload: ItemCreate, db: DbSession, user: AdminUser) -> ItemOut:
    category = db.scalar(
        select(ItemCategory).where(
            ItemCategory.id == payload.category_id,
            ItemCategory.organisation_id == user.organisation_id,
            ItemCategory.is_active.is_(True),
        )
    )
    if category is None:
        raise HTTPException(status_code=422, detail="Select a valid active item category")
    item = Item(
        organisation_id=user.organisation_id,
        name=payload.name,
        category_id=category.id,
        description=payload.description,
        base_uom=payload.base_uom.upper(),
        default_rate=payload.default_rate,
        is_active=True,
    )
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Program type name already exists") from None
    return ItemOut.model_validate(item)


@api.patch("/items/{item_id}", response_model=ItemOut)
def update_item(
    item_id: UUID,
    payload: ItemUpdate,
    db: DbSession,
    user: AdminUser,
) -> ItemOut:
    item = db.scalar(
        select(Item).where(
            Item.id == item_id,
            Item.organisation_id == user.organisation_id,
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Item not found")
    category = db.scalar(
        select(ItemCategory).where(
            ItemCategory.id == payload.category_id,
            ItemCategory.organisation_id == user.organisation_id,
            (ItemCategory.is_active.is_(True) | (ItemCategory.id == item.category_id)),
        )
    )
    if category is None:
        raise HTTPException(status_code=422, detail="Select a valid active item category")
    item.name = payload.name
    item.category_id = category.id
    item.description = payload.description
    item.base_uom = payload.base_uom.upper()
    if "default_rate" in payload.model_fields_set:
        item.default_rate = payload.default_rate
    try:
        db.commit()
        db.refresh(item)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Program type name already exists") from None
    return ItemOut.model_validate(item)


@api.patch("/items/{item_id}/status", response_model=ItemOut)
def update_item_status(item_id: UUID, payload: MasterStatusUpdate, db: DbSession, user: AdminUser) -> ItemOut:
    item = get_master_for_update(db, Item, item_id, user, "Item")
    item.is_active = payload.is_active
    db.commit()
    db.refresh(item)
    return ItemOut.model_validate(item)


@api.delete("/items/{item_id}", status_code=204)
def delete_item(item_id: UUID, db: DbSession, user: AdminUser) -> None:
    item = get_master_for_update(db, Item, item_id, user, "Item")
    delete_unused_master(db, item, [
        select(Item.id).where(Item.parent_item_id == item.id),
        select(InwardReceiptLine.id).where(InwardReceiptLine.item_id == item.id),
        select(InwardReceiptItemDetail.id).where(InwardReceiptItemDetail.item_id == item.id),
        select(OutwardDocumentLine.id).where(OutwardDocumentLine.item_id == item.id),
        select(PartyItemRate.id).where(PartyItemRate.item_id == item.id),
    ], "Item")


@api.get("/outward/stock", response_model=list[AvailableStockOut])
def list_available_stock(db: DbSession, user: CurrentUser) -> list[AvailableStockOut]:
    parent_item = aliased(Item)
    item_display_name = func.coalesce(parent_item.name + " - " + Item.name, Item.name, "Saree")
    stock_lines = db.execute(
        select(
            InwardReceiptLine,
            item_display_name,
            InwardReceipt,
            Party.name,
        )
        .outerjoin(
            Item,
            (Item.id == InwardReceiptLine.item_id)
            & (Item.organisation_id == InwardReceiptLine.organisation_id),
        )
        .outerjoin(
            parent_item,
            (parent_item.id == Item.parent_item_id) & (parent_item.organisation_id == Item.organisation_id),
        )
        .join(InwardReceipt, InwardReceipt.id == InwardReceiptLine.receipt_id)
        .join(Party, Party.id == InwardReceipt.party_id)
        .where(
            InwardReceiptLine.organisation_id == user.organisation_id,
            InwardReceipt.organisation_id == user.organisation_id,
            Party.organisation_id == user.organisation_id,
        )
        .order_by(InwardReceipt.receipt_date, InwardReceiptLine.bale_number)
    ).all()
    line_ids = [line.id for line, _item_name, _receipt, _party_name in stock_lines]
    detail_parent_item = aliased(Item)
    detail_item_name = func.coalesce(detail_parent_item.name + " - " + Item.name, Item.name)
    detail_rows = db.execute(
        select(
            InwardReceiptItemDetail.receipt_line_id,
            InwardReceiptItemDetail.item_id,
            detail_item_name,
            InwardReceiptItemDetail.quantity,
        )
        .join(
            Item,
            (Item.id == InwardReceiptItemDetail.item_id)
            & (Item.organisation_id == InwardReceiptItemDetail.organisation_id),
        )
        .outerjoin(
            detail_parent_item,
            (detail_parent_item.id == Item.parent_item_id)
            & (detail_parent_item.organisation_id == Item.organisation_id),
        )
        .where(
            InwardReceiptItemDetail.organisation_id == user.organisation_id,
            InwardReceiptItemDetail.receipt_line_id.in_(line_ids),
        )
    ).all() if line_ids else []
    details_by_line: dict[UUID, dict[UUID, tuple[str, int]]] = {}
    for receipt_line_id, item_id, item_name, quantity in detail_rows:
        line_details = details_by_line.setdefault(receipt_line_id, {})
        existing_name, existing_quantity = line_details.get(item_id, (item_name, 0))
        line_details[item_id] = (existing_name, existing_quantity + int(quantity))

    usage_rows = db.execute(
        select(
            OutwardDocumentLine.receipt_line_id,
            OutwardDocument.document_type,
            func.sum(OutwardDocumentLine.quantity),
        )
        .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
        .where(
            OutwardDocumentLine.organisation_id == user.organisation_id,
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.deleted_at.is_(None),
            OutwardDocumentLine.receipt_line_id.is_not(None),
            OutwardDocument.document_type.in_(("DELIVERY_CHALLAN", "SUPPLIER_INVOICE")),
        )
        .group_by(OutwardDocumentLine.receipt_line_id, OutwardDocument.document_type)
    ).all()
    usage_by_line = {
        (line_id, document_type): int(quantity)
        for line_id, document_type, quantity in usage_rows
    }
    issued_by_line = {
        line_id: quantity
        for (line_id, document_type), quantity in usage_by_line.items()
        if document_type == "DELIVERY_CHALLAN"
    }
    invoiced_by_line = {
        line_id: quantity
        for (line_id, document_type), quantity in usage_by_line.items()
        if document_type == "SUPPLIER_INVOICE"
    }

    item_usage_rows = db.execute(
        select(
            OutwardDocumentLine.receipt_line_id,
            OutwardDocumentLine.item_id,
            OutwardDocument.document_type,
            func.sum(OutwardDocumentLine.quantity),
        )
        .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
        .where(
            OutwardDocumentLine.organisation_id == user.organisation_id,
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.deleted_at.is_(None),
            OutwardDocumentLine.receipt_line_id.in_(line_ids),
            OutwardDocumentLine.item_id.is_not(None),
        )
        .group_by(
            OutwardDocumentLine.receipt_line_id,
            OutwardDocumentLine.item_id,
            OutwardDocument.document_type,
        )
    ).all() if line_ids else []
    item_used: dict[tuple[UUID, UUID, str], int] = {
        (line_id, item_id, document_type): int(quantity)
        for line_id, item_id, document_type, quantity in item_usage_rows
    }

    return [
        AvailableStockOut(
            receipt_line_id=line.id,
            item_id=line.item_id,
            item_name=item_name,
            bale_number=line.bale_number,
            receipt_number=receipt.receipt_number,
            receipt_date=receipt.receipt_date,
            party_id=receipt.party_id,
            party_name=party_name,
            lr_number=receipt.lr_number,
            challan_number=receipt.challan_number,
            challan_date=receipt.challan_date,
            received_quantity=receipt.total_item_quantity or line.quantity_received,
            available_quantity=max(
                0,
                (receipt.total_item_quantity or line.quantity_received) - issued_by_line.get(line.id, 0),
            ),
            invoice_available_quantity=max(
                0,
                (receipt.total_item_quantity or line.quantity_received) - invoiced_by_line.get(line.id, 0),
            ),
            paired_available_quantity=max(
                0,
                min(
                    (receipt.total_item_quantity or line.quantity_received) - issued_by_line.get(line.id, 0),
                    (receipt.total_item_quantity or line.quantity_received) - invoiced_by_line.get(line.id, 0),
                ),
            ),
            item_details=[
                AvailableStockItemOut(
                    item_id=item_id,
                    item_name=item_name,
                    quantity=quantity,
                    invoice_available_quantity=max(
                        0,
                        quantity - item_used.get((line.id, item_id, "SUPPLIER_INVOICE"), 0),
                    ),
                    delivery_available_quantity=max(
                        0,
                        quantity - item_used.get((line.id, item_id, "DELIVERY_CHALLAN"), 0),
                    ),
                    paired_available_quantity=max(
                        0,
                        min(
                            quantity - item_used.get((line.id, item_id, "SUPPLIER_INVOICE"), 0),
                            quantity - item_used.get((line.id, item_id, "DELIVERY_CHALLAN"), 0),
                            (receipt.total_item_quantity or line.quantity_received)
                            - issued_by_line.get(line.id, 0),
                            (receipt.total_item_quantity or line.quantity_received)
                            - invoiced_by_line.get(line.id, 0),
                        ),
                    ),
                )
                for item_id, (item_name, quantity) in details_by_line.get(line.id, {}).items()
            ],
        )
        for line, item_name, receipt, party_name in stock_lines
        if (
            (receipt.total_item_quantity or line.quantity_received) - issued_by_line.get(line.id, 0) > 0
            or (receipt.total_item_quantity or line.quantity_received) - invoiced_by_line.get(line.id, 0) > 0
        )
    ]


@api.get("/outward", response_model=list[OutwardOut])
def list_outward_documents(
    db: DbSession,
    user: CurrentUser,
    limit: int = Query(default=100, ge=1, le=500),
) -> list[OutwardOut]:
    documents = db.scalars(
        select(OutwardDocument)
        .where(
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.deleted_at.is_(None),
        )
        .order_by(OutwardDocument.document_date.desc(), OutwardDocument.created_at.desc())
        .limit(limit)
    ).all()
    return outward_documents_out(db, documents)


@api.get("/outward/deleted", response_model=list[OutwardOut])
def list_deleted_outward_documents(
    db: DbSession,
    user: InventoryUser,
    limit: int = Query(default=100, ge=1, le=500),
) -> list[OutwardOut]:
    documents = db.scalars(
        select(OutwardDocument)
        .where(
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.deleted_at.is_not(None),
        )
        .order_by(OutwardDocument.deleted_at.desc(), OutwardDocument.id)
        .limit(limit)
    ).all()
    return outward_documents_out(db, documents)


def outward_document_group(db, organisation_id: UUID, document_id: UUID) -> list[OutwardDocument]:
    document = db.scalar(
        select(OutwardDocument).where(
            OutwardDocument.id == document_id,
            OutwardDocument.organisation_id == organisation_id,
        )
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Outward document not found")
    db.scalar(
        select(LegalEntity)
        .where(LegalEntity.id == document.entity_id, LegalEntity.organisation_id == organisation_id)
        .with_for_update()
    )
    if document.document_type == "SUPPLIER_INVOICE":
        partner_condition = (
            (OutwardDocument.document_type == "DELIVERY_CHALLAN")
            & (OutwardDocument.document_number == document.delivery_challan_number)
        )
    else:
        partner_condition = (
            (OutwardDocument.document_type == "SUPPLIER_INVOICE")
            & (OutwardDocument.delivery_challan_number == document.document_number)
        )
    partners = db.scalars(
        select(OutwardDocument)
        .where(
            OutwardDocument.organisation_id == organisation_id,
            OutwardDocument.entity_id == document.entity_id,
            partner_condition,
        )
        .execution_options(populate_existing=True)
        .with_for_update()
    ).all()
    if len(partners) > 1 or (
        document.document_type == "SUPPLIER_INVOICE"
        and document.delivery_challan_number is not None
        and not partners
    ):
        raise HTTPException(status_code=409, detail="Linked outward documents could not be found uniquely")
    document = db.scalar(
        select(OutwardDocument)
        .where(OutwardDocument.id == document_id)
        .execution_options(populate_existing=True)
        .with_for_update()
    )
    group = [document, *partners]
    if any(partner.party_id != document.party_id for partner in partners):
        raise HTTPException(status_code=409, detail="Linked outward documents have different parties")
    return group


def lock_outward_sources(db, organisation_id: UUID, documents: list[OutwardDocument]) -> list[OutwardDocumentLine]:
    lines = db.scalars(
        select(OutwardDocumentLine).where(
            OutwardDocumentLine.organisation_id == organisation_id,
            OutwardDocumentLine.document_id.in_([document.id for document in documents]),
        )
    ).all()
    receipt_line_ids = {line.receipt_line_id for line in lines if line.receipt_line_id is not None}
    if receipt_line_ids:
        db.scalars(
            select(InwardReceiptLine)
            .where(
                InwardReceiptLine.organisation_id == organisation_id,
                InwardReceiptLine.id.in_(receipt_line_ids),
            )
            .order_by(InwardReceiptLine.id)
            .with_for_update()
        ).all()
    return lines


@api.delete("/outward/{document_id}", response_model=list[OutwardOut])
def delete_outward_document(document_id: UUID, db: DbSession, user: InventoryUser) -> list[OutwardOut]:
    documents = outward_document_group(db, user.organisation_id, document_id)
    if any(document.deleted_at is not None for document in documents):
        raise HTTPException(status_code=409, detail="Document is already deleted or its linked document has a different status")
    lock_outward_sources(db, user.organisation_id, documents)
    deleted_at = datetime.now(timezone.utc)
    for document in documents:
        document.deleted_at = deleted_at
    if not any(document.document_type == "SUPPLIER_INVOICE" for document in documents):
        db.commit()
    else:
        for document in documents:
            if (
                document.document_type == "SUPPLIER_INVOICE"
                and document.broker_id is not None
                and document.brokerage_payer == "COMPANY"
                and document.brokerage_amount > 0
            ):
                add_broker_ledger_entry(
                    db,
                    user,
                    document.broker_id,
                    document.id,
                    "REVERSAL",
                    deleted_at.date(),
                    -document.brokerage_amount,
                )
        db.commit()
    return outward_documents_out(db, documents)


@api.post("/outward/{document_id}/restore", response_model=list[OutwardOut])
def restore_outward_document(document_id: UUID, db: DbSession, user: InventoryUser) -> list[OutwardOut]:
    documents = outward_document_group(db, user.organisation_id, document_id)
    if any(document.deleted_at is None for document in documents):
        raise HTTPException(status_code=409, detail="Document is not deleted or its linked document has a different status")
    lines = lock_outward_sources(db, user.organisation_id, documents)
    entity_ids = {document.entity_id for document in documents}
    party_ids = {document.party_id for document in documents}
    broker_ids = {document.broker_id for document in documents if document.broker_id is not None}
    item_ids = {line.item_id for line in lines if line.item_id is not None}
    inactive = (
        db.scalar(select(LegalEntity.id).where(LegalEntity.organisation_id == user.organisation_id, LegalEntity.id.in_(entity_ids), LegalEntity.status != "ACTIVE").limit(1))
        or db.scalar(select(Party.id).where(Party.organisation_id == user.organisation_id, Party.id.in_(party_ids), Party.is_active.is_(False)).limit(1))
        or db.scalar(select(Broker.id).where(Broker.organisation_id == user.organisation_id, Broker.id.in_(broker_ids), Broker.is_active.is_(False)).limit(1))
        or db.scalar(select(Item.id).where(Item.organisation_id == user.organisation_id, Item.id.in_(item_ids), Item.is_active.is_(False)).limit(1))
    )
    if inactive is not None:
        raise HTTPException(status_code=409, detail="Reactivate the document's party, legal entity, broker, and items before restoring it")
    unspecified_bales = {
        line.receipt_line_id for line in lines if line.receipt_line_id is not None and line.item_id is None
    }
    if has_inactive_bale_items(db, user.organisation_id, unspecified_bales):
        raise HTTPException(status_code=409, detail="Reactivate the bale's items before restoring the document")
    source_ids = {line.receipt_line_id for line in lines if line.receipt_line_id is not None}
    sources = db.execute(
        select(InwardReceiptLine, InwardReceipt)
        .join(InwardReceipt, InwardReceipt.id == InwardReceiptLine.receipt_id)
        .where(
            InwardReceiptLine.organisation_id == user.organisation_id,
            InwardReceipt.organisation_id == user.organisation_id,
            InwardReceiptLine.id.in_(source_ids),
        )
    ).all() if source_ids else []
    sources_by_id = {line.id: (line, receipt) for line, receipt in sources}
    if len(sources_by_id) != len(source_ids):
        raise HTTPException(status_code=409, detail="A source parcel no longer exists")
    documents_by_id = {document.id: document for document in documents}
    for line in lines:
        if line.receipt_line_id is None:
            continue
        source, receipt = sources_by_id[line.receipt_line_id]
        if receipt.party_id != documents_by_id[line.document_id].party_id or (
            line.bale_number is not None and line.bale_number != source.bale_number
        ):
            raise HTTPException(status_code=409, detail="A source parcel's party or bale has changed")
    details = db.scalars(
        select(InwardReceiptItemDetail).where(
            InwardReceiptItemDetail.organisation_id == user.organisation_id,
            InwardReceiptItemDetail.receipt_line_id.in_(source_ids),
        )
    ).all() if source_ids else []
    item_limits: dict[UUID, dict[UUID, int]] = {}
    for detail in details:
        items = item_limits.setdefault(detail.receipt_line_id, {})
        items[detail.item_id] = items.get(detail.item_id, 0) + detail.quantity
    active_lines = db.execute(
        select(OutwardDocumentLine, OutwardDocument.document_type)
        .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
        .where(
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocumentLine.organisation_id == user.organisation_id,
            OutwardDocument.deleted_at.is_(None),
            OutwardDocumentLine.receipt_line_id.in_(source_ids),
        )
    ).all() if source_ids else []
    document_types = {document.id: document.document_type for document in documents}
    all_lines = list(active_lines) + [(line, document_types[line.document_id]) for line in lines]
    totals: dict[tuple[UUID, str], int] = {}
    item_totals: dict[tuple[UUID, UUID, str], int] = {}
    for line, document_type in all_lines:
        if line.receipt_line_id is None:
            continue
        key = (line.receipt_line_id, document_type)
        totals[key] = totals.get(key, 0) + line.quantity
        if line.item_id is not None:
            item_key = (line.receipt_line_id, line.item_id, document_type)
            item_totals[item_key] = item_totals.get(item_key, 0) + line.quantity
    for (source_id, _document_type), quantity in totals.items():
        source, receipt = sources_by_id[source_id]
        if quantity > (receipt.total_item_quantity or source.quantity_received):
            raise HTTPException(status_code=409, detail=f"Bale {source.bale_number} no longer has enough available quantity to restore")
    for (source_id, item_id, _document_type), quantity in item_totals.items():
        limits = item_limits.get(source_id)
        if limits and quantity > limits.get(item_id, 0):
            raise HTTPException(status_code=409, detail="An item no longer has enough available quantity to restore")
    for document in documents:
        document.deleted_at = None
        if (
            document.document_type == "SUPPLIER_INVOICE"
            and document.broker_id is not None
            and document.brokerage_payer == "COMPANY"
            and document.brokerage_amount > 0
        ):
            add_broker_ledger_entry(
                db,
                user,
                document.broker_id,
                document.id,
                "ACCRUAL",
                document.document_date,
                document.brokerage_amount,
            )
    db.commit()
    return outward_documents_out(db, documents)


@api.post("/outward", response_model=OutwardOut, status_code=201)
def create_outward_document(
    payload: OutwardCreate,
    db: DbSession,
    user: InventoryUser,
) -> OutwardOut:
    entity_query = select(LegalEntity).where(
        LegalEntity.id == payload.entity_id,
        LegalEntity.organisation_id == user.organisation_id,
        LegalEntity.status == "ACTIVE",
    )
    if payload.document_type == "SUPPLIER_INVOICE":
        entity_query = entity_query.with_for_update()
    entity = db.scalar(entity_query)
    party = db.scalar(
        select(Party).where(
            Party.id == payload.party_id,
            Party.organisation_id == user.organisation_id,
            Party.is_active.is_(True),
        )
    )
    if entity is None:
        raise HTTPException(status_code=422, detail="An active legal entity is required")
    if party is None:
        raise HTTPException(status_code=422, detail="Party is invalid")

    broker, brokerage_payer, brokerage_rate = (
        resolve_brokerage(
            db,
            party,
            user.organisation_id,
            payload.add_brokerage,
            payload.broker_id,
            payload.brokerage_payer,
            payload.brokerage_rate,
        )
        if payload.document_type == "SUPPLIER_INVOICE"
        else (None, None, None)
    )

    prepared_lines: list[dict] = []
    subtotal = Decimal("0.00")
    tax_total = Decimal("0.00")
    if payload.document_type == "SUPPLIER_INVOICE":
        item_ids = {line.item_id for line in payload.lines if line.item_id is not None}
        items = db.scalars(
            select(Item).where(
                Item.organisation_id == user.organisation_id,
                Item.id.in_(item_ids),
                Item.is_active.is_(True),
            )
        ).all()
        item_by_id = {item.id: item for item in items}
        if len(item_by_id) != len(item_ids):
            raise HTTPException(status_code=422, detail="One or more invoice items are invalid")
        parent_ids = {
            item.parent_item_id for item in item_by_id.values()
            if item.parent_item_id is not None
        }
        parent_items = db.scalars(
            select(Item).where(
                Item.organisation_id == user.organisation_id,
                Item.id.in_(parent_ids),
            )
        ).all() if parent_ids else []
        parent_by_id = {item.id: item for item in parent_items}

        invoice_lines_by_receipt: dict[UUID, int] = {}
        for line in payload.lines:
            if line.receipt_line_id is not None:
                invoice_lines_by_receipt[line.receipt_line_id] = (
                    invoice_lines_by_receipt.get(line.receipt_line_id, 0) + line.quantity
                )
        receipt_by_line_id = {}
        if invoice_lines_by_receipt:
            source_rows = db.execute(
                select(InwardReceiptLine, InwardReceipt)
                .join(InwardReceipt, InwardReceipt.id == InwardReceiptLine.receipt_id)
                .where(
                    InwardReceiptLine.organisation_id == user.organisation_id,
                    InwardReceipt.organisation_id == user.organisation_id,
                    InwardReceiptLine.id.in_(invoice_lines_by_receipt),
                )
                .with_for_update()
            ).all()
            receipt_by_line_id = {stock_line.id: (stock_line, receipt) for stock_line, receipt in source_rows}
            if len(receipt_by_line_id) != len(invoice_lines_by_receipt):
                raise HTTPException(status_code=422, detail="One or more selected bales are invalid")
            if any(receipt.party_id != party.id for _, receipt in receipt_by_line_id.values()):
                raise HTTPException(status_code=422, detail="Selected bales must belong to the invoice party")

            invoiced_rows = db.execute(
                select(
                    OutwardDocumentLine.receipt_line_id,
                    func.sum(OutwardDocumentLine.quantity),
                )
                .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
                .where(
                    OutwardDocumentLine.organisation_id == user.organisation_id,
                    OutwardDocument.organisation_id == user.organisation_id,
                    OutwardDocument.deleted_at.is_(None),
                    OutwardDocument.document_type == "SUPPLIER_INVOICE",
                    OutwardDocumentLine.receipt_line_id.in_(invoice_lines_by_receipt),
                )
                .group_by(OutwardDocumentLine.receipt_line_id)
            ).all()
            invoiced_by_line = {line_id: int(quantity) for line_id, quantity in invoiced_rows}
            for receipt_line_id, requested_quantity in invoice_lines_by_receipt.items():
                stock_line, source_receipt = receipt_by_line_id[receipt_line_id]
                total_quantity = source_receipt.total_item_quantity or stock_line.quantity_received
                available = total_quantity - invoiced_by_line.get(receipt_line_id, 0)
                if requested_quantity > available:
                    raise HTTPException(
                        status_code=422,
                        detail=f"Bale {stock_line.bale_number} has only {available} pieces available to invoice",
                    )

        for line in payload.lines:
            if line.item_id is None:
                raise HTTPException(status_code=422, detail="Select an invoice item")
            item = item_by_id[line.item_id]
            parent = parent_by_id.get(item.parent_item_id)
            item_name = f"{parent.name} - {item.name}" if parent is not None else item.name
            source = receipt_by_line_id.get(line.receipt_line_id) if line.receipt_line_id is not None else None
            stock_line, source_receipt = source if source is not None else (None, None)
            line_subtotal = (line.unit_rate * line.quantity).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            line_tax = (line_subtotal * line.tax_rate / Decimal("100")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            subtotal += line_subtotal
            tax_total += line_tax
            prepared_lines.append(
                {
                    "item_id": item.id,
                    "receipt_line_id": stock_line.id if stock_line is not None else None,
                    "item_name": item_name,
                    "bale_number": stock_line.bale_number if stock_line is not None else None,
                    "source_challan_number": (
                        source_receipt.challan_number if source_receipt is not None else None
                    ),
                    "source_challan_date": (
                        source_receipt.challan_date if source_receipt is not None else None
                    ),
                    "quantity": line.quantity,
                    "unit_rate": line.unit_rate,
                    "tax_rate": line.tax_rate,
                    "line_subtotal": line_subtotal,
                    "tax_amount": line_tax,
                    "line_total": line_subtotal + line_tax,
                }
            )
    else:
        receipt_line_ids = [line.receipt_line_id for line in payload.lines]
        if len(set(receipt_line_ids)) != len(receipt_line_ids):
            raise HTTPException(status_code=422, detail="A bale can only appear once per challan")

        stock_lines = db.scalars(
            select(InwardReceiptLine)
            .where(
                InwardReceiptLine.organisation_id == user.organisation_id,
                InwardReceiptLine.id.in_(receipt_line_ids),
            )
            .with_for_update()
        ).all()
        stock_by_id = {line.id: line for line in stock_lines}
        if len(stock_by_id) != len(receipt_line_ids):
            raise HTTPException(status_code=422, detail="One or more selected bales are invalid")

        if has_inactive_bale_items(db, user.organisation_id, {line.id for line in stock_lines}):
            raise HTTPException(status_code=422, detail="Reactivate the bale's items before dispatch")

        used_rows = db.execute(
            select(
                OutwardDocumentLine.receipt_line_id,
                func.sum(OutwardDocumentLine.quantity),
            )
            .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
            .where(
                OutwardDocumentLine.organisation_id == user.organisation_id,
                OutwardDocument.organisation_id == user.organisation_id,
                OutwardDocument.deleted_at.is_(None),
                OutwardDocument.document_type == "DELIVERY_CHALLAN",
                OutwardDocumentLine.receipt_line_id.in_(receipt_line_ids),
            )
            .group_by(OutwardDocumentLine.receipt_line_id)
        ).all()
        used_by_id = {line_id: int(quantity) for line_id, quantity in used_rows}
        item_ids = {
            stock_line.item_id for stock_line in stock_lines
            if stock_line.item_id is not None
        }
        items = db.scalars(
            select(Item).where(
                Item.organisation_id == user.organisation_id,
                Item.id.in_(item_ids),
            )
        ).all() if item_ids else []
        item_by_id = {item.id: item for item in items}
        receipts_by_id = {
            receipt.id: receipt
            for receipt in db.scalars(
                select(InwardReceipt).where(
                    InwardReceipt.organisation_id == user.organisation_id,
                    InwardReceipt.id.in_({stock_line.receipt_id for stock_line in stock_lines}),
                )
            ).all()
        }
        if len(receipts_by_id) != len({stock_line.receipt_id for stock_line in stock_lines}):
            raise HTTPException(status_code=422, detail="One or more selected bales are invalid")
        if any(receipts_by_id[stock_line.receipt_id].party_id != party.id for stock_line in stock_lines):
            raise HTTPException(status_code=422, detail="Selected bales must belong to the challan party")
        for line in payload.lines:
            stock_line = stock_by_id[line.receipt_line_id]
            source_receipt = receipts_by_id[stock_line.receipt_id]
            total_quantity = source_receipt.total_item_quantity or stock_line.quantity_received
            available = total_quantity - used_by_id.get(stock_line.id, 0)
            if line.quantity > available:
                raise HTTPException(
                    status_code=422,
                    detail=f"Bale {stock_line.bale_number} has only {available} pieces available",
                )
            item = item_by_id.get(stock_line.item_id) if stock_line.item_id is not None else None
            if stock_line.item_id is not None and item is None:
                raise HTTPException(status_code=422, detail="A selected bale has an invalid item")
            prepared_lines.append(
                {
                    "item_id": item.id if item is not None else None,
                    "receipt_line_id": stock_line.id,
                    "item_name": "Reject Return" if line.is_reject_return else (
                        item.name if item is not None else "Saree"
                    ),
                    "bale_number": stock_line.bale_number,
                    "source_challan_number": source_receipt.challan_number,
                    "source_challan_date": source_receipt.challan_date,
                    "quantity": line.quantity,
                    "is_reject_return": line.is_reject_return,
                    "unit_rate": Decimal("0.00"),
                    "tax_rate": Decimal("0.00"),
                    "line_subtotal": Decimal("0.00"),
                    "tax_amount": Decimal("0.00"),
                    "line_total": Decimal("0.00"),
                }
            )

    subtotal = subtotal.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    brokerage_amount = (
        (subtotal * brokerage_rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if payload.document_type == "SUPPLIER_INVOICE" and brokerage_rate is not None
        else Decimal("0.00")
    )
    invoice_deduction = brokerage_amount if brokerage_payer == "PARTY" else Decimal("0.00")
    if payload.document_type == "SUPPLIER_INVOICE":
        taxable_amount, tax_total, subtotal = apply_invoice_brokerage_and_tax(
            prepared_lines,
            subtotal,
            payload.tax_type,
            invoice_deduction,
        )
    else:
        taxable_amount = subtotal
        tax_total = tax_total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if payload.document_type == "SUPPLIER_INVOICE":
        document_number = next_invoice_number(
            db,
            user.organisation_id,
            entity,
            payload.document_date,
        )
    else:
        document_number = next_challan_number(
            db,
            user.organisation_id,
            entity,
            payload.document_date,
        )
    document = OutwardDocument(
        organisation_id=user.organisation_id,
        entity_id=entity.id,
        party_id=party.id,
        document_type=payload.document_type,
        document_number=document_number,
        document_date=payload.document_date,
        due_date=payload.due_date,
        entity_name=entity.legal_name,
        entity_address=entity.address,
        entity_mobile_number=entity.mobile_number,
        entity_email=entity.email,
        entity_bank_account_holder=entity.bank_account_holder,
        entity_bank_name=entity.bank_name,
        entity_bank_branch=entity.bank_branch,
        entity_bank_account_number=entity.bank_account_number,
        entity_bank_ifsc=entity.bank_ifsc,
        entity_pan=entity.pan,
        entity_gstin=entity.gstin,
        entity_type=entity.entity_type,
        delivery_challan_number=None,
        party_name=party.name,
        party_address=party.address,
        party_phone=party.phone,
        party_gst_number=party.gst_number,
        subtotal=subtotal,
        tax_total=tax_total,
        grand_total=(taxable_amount + tax_total),
        broker_id=broker.id if broker is not None else None,
        brokerage_payer=brokerage_payer,
        brokerage_rate=brokerage_rate,
        brokerage_amount=brokerage_amount,
        tax_type=payload.tax_type if payload.document_type == "SUPPLIER_INVOICE" else "NONE",
        taxable_amount=taxable_amount if payload.document_type == "SUPPLIER_INVOICE" else None,
        notes=payload.notes,
        created_by=user.id,
    )
    db.add(document)
    try:
        db.flush()
        for line in prepared_lines:
            db.add(
                OutwardDocumentLine(
                    organisation_id=user.organisation_id,
                    document_id=document.id,
                    **line,
                )
            )
        if payload.document_type == "SUPPLIER_INVOICE":
            rates_by_item = {line.item_id: line.unit_rate for line in payload.lines}
            for item_id, agreed_rate in rates_by_item.items():
                rate = db.scalar(
                    select(PartyItemRate).where(
                        PartyItemRate.organisation_id == user.organisation_id,
                        PartyItemRate.party_id == party.id,
                        PartyItemRate.item_id == item_id,
                    )
                )
                # Billing at the master default must not create or revive a party override.
                if agreed_rate == item_by_id[item_id].default_rate and (
                    rate is None or not rate.is_active or rate.effective_from > payload.document_date
                ):
                    continue
                if rate is None:
                    db.add(
                        PartyItemRate(
                            organisation_id=user.organisation_id,
                            party_id=party.id,
                            item_id=item_id,
                            agreed_rate=agreed_rate,
                            effective_from=payload.document_date,
                            is_active=True,
                        )
                    )
                else:
                    rate.agreed_rate = agreed_rate
                    rate.effective_from = payload.document_date
                    rate.is_active = True
        if broker is not None and brokerage_payer == "COMPANY" and brokerage_amount > 0:
            add_broker_ledger_entry(
                db,
                user,
                broker.id,
                document.id,
                "ACCRUAL",
                payload.document_date,
                brokerage_amount,
            )
        db.commit()
        db.refresh(document)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save outward document") from None
    return outward_document_out(db, document)


@api.post("/outward/paired", response_model=PairedOutwardOut, status_code=201)
def create_paired_outward_documents(
    payload: PairedOutwardCreate,
    db: DbSession,
    user: InventoryUser,
) -> PairedOutwardOut:
    entity = db.scalar(
        select(LegalEntity)
        .where(
            LegalEntity.id == payload.entity_id,
            LegalEntity.organisation_id == user.organisation_id,
            LegalEntity.status == "ACTIVE",
        )
        .with_for_update()
    )
    party = db.scalar(
        select(Party).where(
            Party.id == payload.party_id,
            Party.organisation_id == user.organisation_id,
            Party.is_active.is_(True),
        )
    )
    if entity is None:
        raise HTTPException(status_code=422, detail="An active legal entity is required")
    if party is None:
        raise HTTPException(status_code=422, detail="Party is invalid")

    broker, brokerage_payer, brokerage_rate = resolve_brokerage(
        db,
        party,
        user.organisation_id,
        payload.add_brokerage,
        payload.broker_id,
        payload.brokerage_payer,
        payload.brokerage_rate,
    )

    receipt_line_ids = {line.receipt_line_id for line in payload.lines}
    item_ids = {line.item_id for line in payload.lines if line.item_id is not None}
    source_rows = db.execute(
        select(InwardReceiptLine, InwardReceipt)
        .join(InwardReceipt, InwardReceipt.id == InwardReceiptLine.receipt_id)
        .where(
            InwardReceiptLine.organisation_id == user.organisation_id,
            InwardReceipt.organisation_id == user.organisation_id,
            InwardReceiptLine.id.in_(receipt_line_ids),
        )
        .with_for_update()
    ).all()
    source_by_id = {line.id: (line, receipt) for line, receipt in source_rows}
    if len(source_by_id) != len(receipt_line_ids):
        raise HTTPException(status_code=422, detail="One or more selected bales are invalid")
    if any(receipt.party_id != party.id for _, receipt in source_by_id.values()):
        raise HTTPException(status_code=422, detail="Selected bales must belong to the selected party")
    reject_bales = {line.receipt_line_id for line in payload.lines if line.is_reject_return}
    if has_inactive_bale_items(db, user.organisation_id, reject_bales):
        raise HTTPException(status_code=422, detail="Reactivate the bale's items before returning them")

    items = db.scalars(
        select(Item).where(
            Item.organisation_id == user.organisation_id,
            Item.id.in_(item_ids),
            Item.is_active.is_(True),
        )
    ).all()
    item_by_id = {item.id: item for item in items}
    if len(item_by_id) != len(item_ids):
        raise HTTPException(status_code=422, detail="One or more selected items are invalid")
    if any(item.base_uom.upper() != "PCS" for item in items):
        raise HTTPException(status_code=422, detail="Outward saree items must use the PCS unit")
    parent_ids = {item.parent_item_id for item in items if item.parent_item_id is not None}
    parents = db.scalars(
        select(Item).where(
            Item.organisation_id == user.organisation_id,
            Item.id.in_(parent_ids),
        )
    ).all() if parent_ids else []
    parent_by_id = {item.id: item for item in parents}

    detail_rows = db.scalars(
        select(InwardReceiptItemDetail).where(
            InwardReceiptItemDetail.organisation_id == user.organisation_id,
            InwardReceiptItemDetail.receipt_line_id.in_(receipt_line_ids),
        )
    ).all()
    details_by_line: dict[UUID, dict[UUID, int]] = {}
    for detail in detail_rows:
        line_details = details_by_line.setdefault(detail.receipt_line_id, {})
        line_details[detail.item_id] = line_details.get(detail.item_id, 0) + detail.quantity

    requested_invoice_by_line: dict[UUID, int] = {}
    requested_delivery_by_line: dict[UUID, int] = {}
    requested_by_item: dict[tuple[UUID, UUID], int] = {}
    for line in payload.lines:
        requested_delivery_by_line[line.receipt_line_id] = (
            requested_delivery_by_line.get(line.receipt_line_id, 0) + line.quantity
        )
        requested_invoice_by_line[line.receipt_line_id] = (
            requested_invoice_by_line.get(line.receipt_line_id, 0) + line.quantity
        )
        if not line.is_reject_return:
            if line.item_id is None:
                raise HTTPException(status_code=422, detail="Select an item for each invoice line")
            item_key = (line.receipt_line_id, line.item_id)
            requested_by_item[item_key] = requested_by_item.get(item_key, 0) + line.quantity
        linked_items = details_by_line.get(line.receipt_line_id, {})
        if not line.is_reject_return and linked_items and line.item_id not in linked_items:
            raise HTTPException(
                status_code=422,
                detail="Selected item is not listed in the selected bale",
            )

    usage_rows = db.execute(
        select(
            OutwardDocumentLine.receipt_line_id,
            OutwardDocumentLine.item_id,
            OutwardDocument.document_type,
            func.sum(OutwardDocumentLine.quantity),
        )
        .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
        .where(
            OutwardDocumentLine.organisation_id == user.organisation_id,
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.deleted_at.is_(None),
            OutwardDocumentLine.receipt_line_id.in_(receipt_line_ids),
        )
        .group_by(
            OutwardDocumentLine.receipt_line_id,
            OutwardDocumentLine.item_id,
            OutwardDocument.document_type,
        )
    ).all()
    used_by_line: dict[tuple[UUID, str], int] = {}
    used_by_item: dict[tuple[UUID, UUID, str], int] = {}
    for receipt_line_id, item_id, document_type, quantity in usage_rows:
        key = (receipt_line_id, document_type)
        used_by_line[key] = used_by_line.get(key, 0) + int(quantity)
        if item_id is not None:
            item_key = (receipt_line_id, item_id, document_type)
            used_by_item[item_key] = used_by_item.get(item_key, 0) + int(quantity)

    for receipt_line_id in requested_delivery_by_line.keys() | requested_invoice_by_line.keys():
        stock_line, receipt = source_by_id[receipt_line_id]
        received = receipt.total_item_quantity or stock_line.quantity_received
        invoice_available = received - used_by_line.get(
            (receipt_line_id, "SUPPLIER_INVOICE"), 0
        )
        delivery_available = received - used_by_line.get(
            (receipt_line_id, "DELIVERY_CHALLAN"), 0
        )
        invoice_requested = requested_invoice_by_line.get(receipt_line_id, 0)
        delivery_requested = requested_delivery_by_line.get(receipt_line_id, 0)
        if invoice_requested > invoice_available:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Bale {stock_line.bale_number} has only {max(0, invoice_available)} pieces "
                    "available to invoice"
                ),
            )
        if delivery_requested > delivery_available:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Bale {stock_line.bale_number} has only {max(0, delivery_available)} pieces "
                    "available to dispatch"
                ),
            )

    for (receipt_line_id, item_id), requested_quantity in requested_by_item.items():
        item_quantities = details_by_line.get(receipt_line_id)
        if not item_quantities:
            continue
        item_quantity = item_quantities[item_id]
        invoice_available = item_quantity - used_by_item.get(
            (receipt_line_id, item_id, "SUPPLIER_INVOICE"), 0
        )
        delivery_available = item_quantity - used_by_item.get(
            (receipt_line_id, item_id, "DELIVERY_CHALLAN"), 0
        )
        if requested_quantity > min(invoice_available, delivery_available):
            raise HTTPException(
                status_code=422,
                detail=f"Selected item has only {max(0, min(invoice_available, delivery_available))} pieces available",
            )

    invoice_subtotal = Decimal("0.00")
    invoice_tax_total = Decimal("0.00")
    invoice_lines: list[dict] = []
    challan_lines: list[dict] = []
    for line in payload.lines:
        stock_line, receipt = source_by_id[line.receipt_line_id]
        if line.is_reject_return:
            reject_line = {
                "item_id": None,
                "receipt_line_id": stock_line.id,
                "item_name": "Reject Return",
                "bale_number": stock_line.bale_number,
                "source_challan_number": receipt.challan_number,
                "source_challan_date": receipt.challan_date,
                "quantity": line.quantity,
                "unit_rate": Decimal("0.00"),
                "tax_rate": Decimal("0.00"),
                "line_subtotal": Decimal("0.00"),
                "tax_amount": Decimal("0.00"),
                "line_total": Decimal("0.00"),
                "is_reject_return": True,
            }
            invoice_lines.append(reject_line)
            challan_lines.append(reject_line)
            continue
        if line.item_id is None:
            raise HTTPException(status_code=422, detail="Select an item for each invoice line")
        item = item_by_id[line.item_id]
        parent = parent_by_id.get(item.parent_item_id)
        item_name = f"{parent.name} - {item.name}" if parent is not None else item.name
        line_subtotal = (line.unit_rate * line.quantity).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        line_tax = (line_subtotal * line.tax_rate / Decimal("100")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        invoice_subtotal += line_subtotal
        invoice_tax_total += line_tax
        source = {
            "item_id": item.id,
            "receipt_line_id": stock_line.id,
            "item_name": item_name,
            "bale_number": stock_line.bale_number,
            "source_challan_number": receipt.challan_number,
            "source_challan_date": receipt.challan_date,
            "quantity": line.quantity,
            "is_reject_return": False,
        }
        invoice_lines.append({
            **source,
            "unit_rate": line.unit_rate,
            "tax_rate": line.tax_rate,
            "line_subtotal": line_subtotal,
            "tax_amount": line_tax,
            "line_total": line_subtotal + line_tax,
        })
        challan_lines.append({
            **source,
            "unit_rate": Decimal("0.00"),
            "tax_rate": Decimal("0.00"),
            "line_subtotal": Decimal("0.00"),
            "tax_amount": Decimal("0.00"),
            "line_total": Decimal("0.00"),
        })

    invoice_subtotal = invoice_subtotal.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    invoice_brokerage_amount = (
        (invoice_subtotal * brokerage_rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if brokerage_rate is not None
        else Decimal("0.00")
    )
    invoice_deduction = invoice_brokerage_amount if brokerage_payer == "PARTY" else Decimal("0.00")
    invoice_taxable_amount, invoice_tax_total, invoice_subtotal = apply_invoice_brokerage_and_tax(
        invoice_lines,
        invoice_subtotal,
        payload.tax_type,
        invoice_deduction,
    )
    delivery_challan_number = next_challan_number(
        db,
        user.organisation_id,
        entity,
        payload.document_date,
    )
    invoice = OutwardDocument(
        organisation_id=user.organisation_id,
        entity_id=entity.id,
        party_id=party.id,
        document_type="SUPPLIER_INVOICE",
        document_number=next_invoice_number(db, user.organisation_id, entity, payload.document_date),
        document_date=payload.document_date,
        due_date=None,
        delivery_challan_number=delivery_challan_number,
        entity_name=entity.legal_name,
        entity_address=entity.address,
        entity_mobile_number=entity.mobile_number,
        entity_email=entity.email,
        entity_bank_account_holder=entity.bank_account_holder,
        entity_bank_name=entity.bank_name,
        entity_bank_branch=entity.bank_branch,
        entity_bank_account_number=entity.bank_account_number,
        entity_bank_ifsc=entity.bank_ifsc,
        entity_pan=entity.pan,
        entity_gstin=entity.gstin,
        entity_type=entity.entity_type,
        party_name=party.name,
        party_address=party.address,
        party_phone=party.phone,
        party_gst_number=party.gst_number,
        subtotal=invoice_subtotal,
        tax_total=invoice_tax_total,
        grand_total=invoice_taxable_amount + invoice_tax_total,
        broker_id=broker.id if broker is not None else None,
        brokerage_payer=brokerage_payer,
        brokerage_rate=brokerage_rate,
        brokerage_amount=invoice_brokerage_amount,
        tax_type=payload.tax_type,
        taxable_amount=invoice_taxable_amount,
        notes=payload.notes,
        created_by=user.id,
    )
    delivery_challan = OutwardDocument(
        organisation_id=user.organisation_id,
        entity_id=entity.id,
        party_id=party.id,
        document_type="DELIVERY_CHALLAN",
        document_number=delivery_challan_number,
        document_date=payload.document_date,
        due_date=None,
        delivery_challan_number=None,
        entity_name=entity.legal_name,
        entity_address=entity.address,
        entity_mobile_number=entity.mobile_number,
        entity_email=entity.email,
        entity_bank_account_holder=entity.bank_account_holder,
        entity_bank_name=entity.bank_name,
        entity_bank_branch=entity.bank_branch,
        entity_bank_account_number=entity.bank_account_number,
        entity_bank_ifsc=entity.bank_ifsc,
        entity_pan=entity.pan,
        entity_gstin=entity.gstin,
        entity_type=entity.entity_type,
        party_name=party.name,
        party_address=party.address,
        party_phone=party.phone,
        party_gst_number=party.gst_number,
        subtotal=Decimal("0.00"),
        tax_total=Decimal("0.00"),
        grand_total=Decimal("0.00"),
        notes=payload.notes,
        created_by=user.id,
    )
    db.add_all([invoice, delivery_challan])
    try:
        db.flush()
        db.add_all([
            OutwardDocumentLine(
                organisation_id=user.organisation_id,
                document_id=invoice.id,
                **line,
            )
            for line in invoice_lines
        ])
        db.add_all([
            OutwardDocumentLine(
                organisation_id=user.organisation_id,
                document_id=delivery_challan.id,
                **line,
            )
            for line in challan_lines
        ])
        for item_id, agreed_rate in {
            line.item_id: line.unit_rate
            for line in payload.lines
            if not line.is_reject_return and line.item_id is not None
        }.items():
            rate = db.scalar(
                select(PartyItemRate).where(
                    PartyItemRate.organisation_id == user.organisation_id,
                    PartyItemRate.party_id == party.id,
                    PartyItemRate.item_id == item_id,
                )
            )
            # Billing at the master default must not create or revive a party override.
            if agreed_rate == item_by_id[item_id].default_rate and (
                rate is None or not rate.is_active or rate.effective_from > payload.document_date
            ):
                continue
            if rate is None:
                db.add(PartyItemRate(
                    organisation_id=user.organisation_id,
                    party_id=party.id,
                    item_id=item_id,
                    agreed_rate=agreed_rate,
                    effective_from=payload.document_date,
                    is_active=True,
                ))
            else:
                rate.agreed_rate = agreed_rate
                rate.effective_from = payload.document_date
                rate.is_active = True
        if broker is not None and brokerage_payer == "COMPANY" and invoice_brokerage_amount > 0:
            add_broker_ledger_entry(
                db,
                user,
                broker.id,
                invoice.id,
                "ACCRUAL",
                payload.document_date,
                invoice_brokerage_amount,
            )
        db.commit()
        db.refresh(invoice)
        db.refresh(delivery_challan)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save outward documents") from None

    return PairedOutwardOut(
        invoice=outward_document_out(db, invoice),
        delivery_challan=outward_document_out(db, delivery_challan),
    )


@api.post("/receipts", response_model=ReceiptOut, status_code=201)
def create_receipt(payload: ReceiptCreate, db: DbSession, user: InventoryUser) -> ReceiptOut:
    factory = db.scalar(
        select(Factory).where(
            Factory.id == payload.factory_id,
            Factory.organisation_id == user.organisation_id,
            Factory.is_active.is_(True),
        )
    )
    party = db.scalar(
        select(Party).where(
            Party.id == payload.party_id,
            Party.organisation_id == user.organisation_id,
            Party.is_active.is_(True),
        )
    )
    if factory is None or (payload.party_id is not None and party is None):
        raise HTTPException(status_code=404, detail="Factory or party not found")

    item_ids = {line.item_id for line in payload.lines if line.item_id is not None}
    item_ids.update(detail.item_id for line in payload.lines for detail in line.item_details)
    items = db.scalars(
        select(Item).where(
            Item.organisation_id == user.organisation_id,
            Item.id.in_(item_ids),
            Item.is_active.is_(True),
        )
    ).all()
    if len(items) != len(item_ids):
        raise HTTPException(status_code=422, detail="One or more items are invalid")
    item_by_id = {item.id: item for item in items}
    if any(item_by_id[detail.item_id].base_uom.upper() != "PCS"
           for line in payload.lines for detail in line.item_details):
        raise HTTPException(status_code=422, detail="Saree item details must use the PCS unit")

    bale_numbers = [line.bale_number for line in payload.lines]
    if len(set(bale_numbers)) != len(bale_numbers):
        raise HTTPException(status_code=422, detail="Bale numbers must be unique")

    factory_code = name_initials(factory.name)
    prefix = f"PAR-{payload.receipt_date.year}-{factory_code}"
    existing_numbers = db.scalars(
        select(InwardReceipt.receipt_number).where(
            InwardReceipt.organisation_id == user.organisation_id,
            InwardReceipt.factory_id == factory.id,
            InwardReceipt.receipt_number.like(f"{prefix}-%"),
        )
    ).all()
    latest_sequence = latest_numeric_sequence(existing_numbers)

    receipt = InwardReceipt(
        organisation_id=user.organisation_id,
        factory_id=factory.id,
        party_id=payload.party_id,
        receipt_number=f"{prefix}-{latest_sequence + 1:04d}",
        receipt_date=payload.receipt_date,
        lr_number=payload.lr_number,
        lr_date=payload.lr_date,
        saree_description=payload.saree_description,
        challan_number=payload.challan_number,
        challan_date=payload.challan_date,
        total_item_quantity=payload.total_item_quantity or (
            sum(detail.quantity for line in payload.lines for detail in line.item_details) or None
        ),
        notes=payload.notes,
        created_by=user.id,
    )
    db.add(receipt)
    try:
        db.flush()
        created_lines: list[InwardReceiptLine] = []
        for line in payload.lines:
            receipt_line = InwardReceiptLine(
                organisation_id=user.organisation_id,
                receipt_id=receipt.id,
                item_id=line.item_id,
                bale_number=line.bale_number,
                quantity_received=line.quantity_received,
            )
            db.add(receipt_line)
            created_lines.append(receipt_line)
        db.flush()
        for receipt_line, payload_line in zip(created_lines, payload.lines, strict=True):
            for detail in payload_line.item_details:
                db.add(
                    InwardReceiptItemDetail(
                        organisation_id=user.organisation_id,
                        receipt_line_id=receipt_line.id,
                        item_id=detail.item_id,
                        quantity=detail.quantity,
                    )
                )
        db.commit()
        db.refresh(receipt)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save the inward receipt") from None
    return receipt_out(db, receipt)


@api.get("/receipts", response_model=list[ReceiptOut])
def list_receipts(
    db: DbSession,
    user: CurrentUser,
    limit: int = Query(default=100, ge=1, le=500),
) -> list[ReceiptOut]:
    receipts = db.scalars(
        select(InwardReceipt)
        .where(InwardReceipt.organisation_id == user.organisation_id)
        .order_by(InwardReceipt.receipt_date.desc(), InwardReceipt.created_at.desc())
        .limit(limit)
    ).all()
    return receipts_out(db, receipts)


@api.put("/receipts/{receipt_id}", response_model=ReceiptOut)
def update_receipt(
    receipt_id: UUID,
    payload: ReceiptUpdate,
    db: DbSession,
    user: InventoryUser,
) -> ReceiptOut:
    receipt = db.scalar(
        select(InwardReceipt).where(
            InwardReceipt.id == receipt_id,
            InwardReceipt.organisation_id == user.organisation_id,
        )
    )
    if receipt is None:
        raise HTTPException(status_code=404, detail="Receipt not found")

    factory = db.scalar(
        select(Factory).where(
            Factory.id == payload.factory_id,
            Factory.organisation_id == user.organisation_id,
            (Factory.is_active.is_(True) | (Factory.id == receipt.factory_id)),
        )
    )
    party = db.scalar(
        select(Party).where(
            Party.id == payload.party_id,
            Party.organisation_id == user.organisation_id,
            (Party.is_active.is_(True) | (Party.id == receipt.party_id)),
        )
    )
    if factory is None or (payload.party_id is not None and party is None):
        raise HTTPException(status_code=404, detail="Factory or party not found")

    existing_lines = db.scalars(
        select(InwardReceiptLine)
        .where(InwardReceiptLine.receipt_id == receipt.id)
        .order_by(InwardReceiptLine.id)
        .with_for_update()
    ).all()
    if len(existing_lines) != 1 or len(payload.lines) != 1:
        raise HTTPException(status_code=422, detail="This receipt must contain exactly one bale")
    existing_line = existing_lines[0]
    existing_details = db.scalars(
        select(InwardReceiptItemDetail).where(
            InwardReceiptItemDetail.organisation_id == user.organisation_id,
            InwardReceiptItemDetail.receipt_line_id == existing_line.id,
        )
    ).all()
    existing_item_ids = {detail.item_id for detail in existing_details}
    if existing_line.item_id is not None:
        existing_item_ids.add(existing_line.item_id)

    item_ids = {line.item_id for line in payload.lines if line.item_id is not None}
    item_ids.update(detail.item_id for line in payload.lines for detail in line.item_details)
    items = db.scalars(
        select(Item).where(
            Item.organisation_id == user.organisation_id,
            Item.id.in_(item_ids),
            (Item.is_active.is_(True) | Item.id.in_(existing_item_ids)),
        )
    ).all()
    if len(items) != len(item_ids):
        raise HTTPException(status_code=422, detail="One or more items are invalid")
    item_by_id = {item.id: item for item in items}
    if any(item_by_id[detail.item_id].base_uom.upper() != "PCS"
           for line in payload.lines for detail in line.item_details):
        raise HTTPException(status_code=422, detail="Saree item details must use the PCS unit")

    bale_numbers = [line.bale_number for line in payload.lines]
    if len(set(bale_numbers)) != len(bale_numbers):
        raise HTTPException(status_code=422, detail="Bale numbers must be unique")

    payload_line = payload.lines[0]
    issued_rows = db.execute(
        select(
            OutwardDocument.document_type,
            func.sum(OutwardDocumentLine.quantity),
        )
        .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
        .where(
            OutwardDocumentLine.organisation_id == user.organisation_id,
            OutwardDocument.organisation_id == user.organisation_id,
            OutwardDocument.deleted_at.is_(None),
            OutwardDocumentLine.receipt_line_id == existing_line.id,
        )
        .group_by(OutwardDocument.document_type)
    ).all()
    issued_by_type = {document_type: int(quantity) for document_type, quantity in issued_rows}
    issued_quantity = max(
        issued_by_type.get("DELIVERY_CHALLAN", 0),
        issued_by_type.get("SUPPLIER_INVOICE", 0),
    )
    detail_quantities = [
        detail.quantity
        for line in payload.lines
        for detail in line.item_details
    ]
    new_total_quantity = payload.total_item_quantity or sum(detail_quantities) or None
    new_stock_quantity = new_total_quantity or payload_line.quantity_received

    old_allocation: dict[UUID, int] = {}
    for detail in existing_details:
        old_allocation[detail.item_id] = old_allocation.get(detail.item_id, 0) + detail.quantity
    new_allocation: dict[UUID, int] = {}
    for detail in payload_line.item_details:
        new_allocation[detail.item_id] = new_allocation.get(detail.item_id, 0) + detail.quantity
    if new_allocation and new_allocation != old_allocation:
        used_rows = db.execute(
            select(OutwardDocumentLine.item_id, func.sum(OutwardDocumentLine.quantity))
            .join(OutwardDocument, OutwardDocument.id == OutwardDocumentLine.document_id)
            .where(
                OutwardDocumentLine.organisation_id == user.organisation_id,
                OutwardDocument.organisation_id == user.organisation_id,
                OutwardDocument.deleted_at.is_(None),
                OutwardDocumentLine.receipt_line_id == existing_line.id,
                OutwardDocumentLine.item_id.is_not(None),
            )
            .group_by(OutwardDocumentLine.item_id, OutwardDocument.document_type)
        ).all()
        if any(new_allocation.get(item_id, 0) < int(quantity) for item_id, quantity in used_rows):
            raise HTTPException(
                status_code=422,
                detail="Program allocation must cover the quantities already dispatched or invoiced",
            )

    if issued_quantity:
        if new_stock_quantity < issued_quantity:
            raise HTTPException(
                status_code=422,
                detail=f"Quantity cannot be lower than the {issued_quantity} already dispatched or invoiced",
            )
        if (
            receipt.factory_id != payload.factory_id
            or receipt.party_id != payload.party_id
            or existing_line.item_id != payload_line.item_id
            or existing_line.bale_number != payload_line.bale_number
        ):
            raise HTTPException(
                status_code=422,
                detail="Party, factory, item, and bale cannot change after dispatch has started",
            )

    receipt.factory_id = payload.factory_id
    receipt.party_id = payload.party_id
    receipt.receipt_date = payload.receipt_date
    receipt.lr_number = payload.lr_number
    if "lr_date" in payload.model_fields_set:
        receipt.lr_date = payload.lr_date
    if "saree_description" in payload.model_fields_set:
        receipt.saree_description = payload.saree_description
    receipt.challan_number = payload.challan_number
    receipt.challan_date = payload.challan_date
    receipt.total_item_quantity = new_total_quantity
    receipt.notes = payload.notes
    existing_line.item_id = payload_line.item_id
    existing_line.bale_number = payload_line.bale_number
    existing_line.quantity_received = payload_line.quantity_received

    try:
        for detail in existing_details:
            db.delete(detail)
        db.flush()
        for detail in payload_line.item_details:
            db.add(
                InwardReceiptItemDetail(
                    organisation_id=user.organisation_id,
                    receipt_line_id=existing_line.id,
                    item_id=detail.item_id,
                    quantity=detail.quantity,
                )
            )
        db.commit()
        db.refresh(receipt)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save the inward receipt") from None
    return receipt_out(db, receipt)


@api.delete("/receipts/{receipt_id}", status_code=204)
def delete_receipt(
    receipt_id: UUID,
    db: DbSession,
    user: InventoryUser,
) -> None:
    receipt = db.scalar(
        select(InwardReceipt).where(
            InwardReceipt.id == receipt_id,
            InwardReceipt.organisation_id == user.organisation_id,
        )
    )
    if receipt is None:
        raise HTTPException(status_code=404, detail="Receipt not found")

    lines = db.scalars(
        select(InwardReceiptLine).where(InwardReceiptLine.receipt_id == receipt.id)
    ).all()
    line_ids = [line.id for line in lines]
    if line_ids:
        linked_outward = db.scalar(
            select(OutwardDocumentLine.id)
            .where(
                OutwardDocumentLine.organisation_id == user.organisation_id,
                OutwardDocumentLine.receipt_line_id.in_(line_ids),
            )
            .limit(1)
        )
        if linked_outward is not None:
            raise HTTPException(
                status_code=409,
                detail="This parcel cannot be deleted because it is linked to an outward document",
            )

    try:
        if line_ids:
            details = db.scalars(
                select(InwardReceiptItemDetail).where(
                    InwardReceiptItemDetail.organisation_id == user.organisation_id,
                    InwardReceiptItemDetail.receipt_line_id.in_(line_ids),
                )
            ).all()
            for detail in details:
                db.delete(detail)
        for line in lines:
            db.delete(line)
        db.flush()
        db.delete(receipt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not delete the inward receipt") from None


@api.patch("/receipts/{receipt_id}/challan", response_model=ReceiptOut)
def update_challan(
    receipt_id: UUID,
    payload: ReceiptChallanUpdate,
    db: DbSession,
    user: CurrentUser,
) -> ReceiptOut:
    receipt = db.scalar(
        select(InwardReceipt).where(
            InwardReceipt.id == receipt_id,
            InwardReceipt.organisation_id == user.organisation_id,
        )
    )
    if receipt is None:
        raise HTTPException(status_code=404, detail="Receipt not found")
    receipt.challan_number = payload.challan_number.strip()
    receipt.challan_date = payload.challan_date
    db.commit()
    db.refresh(receipt)
    return receipt_out(db, receipt)
