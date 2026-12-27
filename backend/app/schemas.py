"""Input and output shapes for the inward-only API."""

import uuid
from datetime import date, datetime
from decimal import Decimal
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class APIModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def validate_international_phone(value: str | None) -> str | None:
    if value is None:
        return None
    phone = re.sub(r"[\s().-]", "", value.strip())
    if not phone:
        return None
    if not re.fullmatch(r"\+[1-9]\d{7,14}", phone):
        raise ValueError("Phone number must include the country code, for example +91 9876543210")
    return phone


class LoginRequest(BaseModel):
    organisation_slug: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(APIModel):
    id: uuid.UUID
    email: EmailStr
    display_name: str
    role: Literal["admin", "inventory", "staff"]
    is_active: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class PartyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = None
    gst_number: str | None = Field(default=None, max_length=15)

    @field_validator("name")
    @classmethod
    def clean_party_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Party name is required")
        return value

    @field_validator("phone", "address", "gst_number")
    @classmethod
    def clean_optional_party_fields(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @field_validator("phone")
    @classmethod
    def validate_party_phone(cls, value: str | None) -> str | None:
        return validate_international_phone(value)


class PartyUpdate(PartyCreate):
    pass


class PartyOut(APIModel):
    id: uuid.UUID
    name: str
    phone: str | None
    address: str | None
    gst_number: str | None
    is_active: bool


class BrokerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = None
    default_brokerage_rate: Decimal = Field(default=Decimal("2.00"), ge=0, le=100, max_digits=5, decimal_places=2)

    @field_validator("name")
    @classmethod
    def clean_broker_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Broker name is required")
        return value

    @field_validator("phone", "address")
    @classmethod
    def clean_optional_broker_fields(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @field_validator("phone")
    @classmethod
    def validate_broker_phone(cls, value: str | None) -> str | None:
        return validate_international_phone(value)


class BrokerUpdate(BrokerCreate):
    pass


class BrokerOut(APIModel):
    id: uuid.UUID
    name: str
    phone: str | None
    address: str | None
    default_brokerage_rate: Decimal
    is_active: bool


class BrokerPaymentCreate(BaseModel):
    entry_date: date
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    reference: str | None = Field(default=None, max_length=100)
    notes: str | None = None


class BrokerLedgerEntryOut(APIModel):
    id: uuid.UUID
    outward_document_id: uuid.UUID | None
    entry_type: Literal["ACCRUAL", "REVERSAL", "PAYMENT", "ADJUSTMENT", "PARTY_PAID"]
    entry_date: date
    signed_amount: Decimal
    brokerage_amount: Decimal = Decimal("0.00")
    party_name: str | None = None
    reference: str | None
    notes: str | None


class BrokerLedgerOut(BaseModel):
    balance: Decimal
    entries: list[BrokerLedgerEntryOut]


class FactoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    address: str | None = None

    @field_validator("name")
    @classmethod
    def clean_factory_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Factory name is required")
        return value

    @field_validator("address")
    @classmethod
    def clean_factory_address(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None


class FactoryUpdate(FactoryCreate):
    pass


class MasterStatusUpdate(BaseModel):
    is_active: bool


class FactoryOut(APIModel):
    id: uuid.UUID
    name: str
    address: str | None
    is_active: bool


ItemUOM = Literal[
    "PCS", "MTR", "KG", "G", "LTR", "ML", "CONE", "SET",
    "DOZEN", "ROLL", "BOX", "PAIR", "BUNDLE",
]


class ItemCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def clean_category_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Category name is required")
        return value


class ItemCategoryOut(APIModel):
    id: uuid.UUID
    name: str
    is_active: bool


class ItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category_id: uuid.UUID
    description: str | None = None
    base_uom: ItemUOM = "PCS"
    default_rate: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)

    @field_validator("name")
    @classmethod
    def clean_item_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value

    @field_validator("base_uom", mode="before")
    @classmethod
    def normalize_base_uom(cls, value: str) -> str:
        if not isinstance(value, str):
            raise ValueError("Select a valid base UOM")
        return value.strip().upper()

    @field_validator("description")
    @classmethod
    def clean_item_description(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None


class ItemUpdate(ItemCreate):
    pass


class ItemOut(APIModel):
    id: uuid.UUID
    parent_item_id: uuid.UUID | None
    name: str
    category_id: uuid.UUID
    category: str
    description: str | None
    base_uom: str
    default_rate: Decimal | None
    is_active: bool


class LegalEntityCreate(BaseModel):
    legal_name: str = Field(min_length=1, max_length=200)
    address: str | None = None
    mobile_number: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=254)
    bank_account_holder: str | None = Field(default=None, max_length=200)
    bank_name: str | None = Field(default=None, max_length=160)
    bank_branch: str | None = Field(default=None, max_length=120)
    bank_account_number: str | None = Field(default=None, max_length=80)
    bank_ifsc: str | None = Field(default=None, max_length=11)
    pan: str = Field(min_length=10, max_length=10)
    gstin: str | None = Field(default=None, max_length=15)
    entity_type: str = Field(min_length=1, max_length=80)
    status: Literal["ACTIVE", "INACTIVE"] = "ACTIVE"

    @field_validator("legal_name", "entity_type")
    @classmethod
    def clean_required_entity_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value

    @field_validator(
        "address",
        "mobile_number",
        "email",
        "bank_account_holder",
        "bank_name",
        "bank_branch",
        "bank_account_number",
    )
    @classmethod
    def clean_optional_entity_fields(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @field_validator("bank_ifsc", mode="before")
    @classmethod
    def clean_bank_ifsc(cls, value: object) -> object:
        if value is None:
            return None
        if not isinstance(value, str):
            return value
        cleaned = value.strip().upper()
        if not cleaned:
            return None
        if re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", cleaned) is None:
            raise ValueError("IFSC must be a valid 11-character code (e.g., SBIN0001234)")
        return cleaned

    @field_validator("pan")
    @classmethod
    def clean_pan(cls, value: str) -> str:
        value = value.strip().upper()
        if re.fullmatch(r"[A-Z]{5}[0-9]{4}[A-Z]", value) is None:
            raise ValueError("PAN must use the format ABCDE1234F")
        return value

    @field_validator("gstin")
    @classmethod
    def clean_gstin(cls, value: str | None) -> str | None:
        value = value.strip().upper() if value is not None else None
        if not value:
            return None
        if re.fullmatch(r"[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]", value) is None:
            raise ValueError("GSTIN must be a valid 15-character GST identification number")
        return value

    @model_validator(mode="after")
    def gstin_must_match_pan(self) -> "LegalEntityCreate":
        if self.gstin is not None and self.gstin[2:12] != self.pan:
            raise ValueError("GSTIN must contain the legal entity's PAN")
        return self


class LegalEntityOut(APIModel):
    id: uuid.UUID
    legal_name: str
    address: str | None
    mobile_number: str | None
    email: str | None
    bank_account_holder: str | None
    bank_name: str | None
    bank_branch: str | None
    bank_account_number: str | None
    bank_ifsc: str | None
    pan: str
    gstin: str | None
    entity_type: str
    status: Literal["ACTIVE", "INACTIVE"]


class PartyItemRateUpsert(BaseModel):
    agreed_rate: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    effective_from: date
    is_active: bool = True


class PartyItemRateOut(APIModel):
    id: uuid.UUID
    party_id: uuid.UUID
    item_id: uuid.UUID
    agreed_rate: Decimal
    effective_from: date
    is_active: bool


class OutwardLineCreate(BaseModel):
    item_id: uuid.UUID | None = None
    receipt_line_id: uuid.UUID | None = None
    quantity: int = Field(gt=0, le=2**63 - 1)
    unit_rate: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    tax_rate: Decimal = Field(default=Decimal("0"), ge=0, le=100, max_digits=5, decimal_places=2)
    is_reject_return: bool = False


class OutwardCreate(BaseModel):
    document_type: Literal["SUPPLIER_INVOICE", "DELIVERY_CHALLAN"]
    entity_id: uuid.UUID
    party_id: uuid.UUID
    document_date: date
    due_date: date | None = None
    tax_type: Literal["NONE", "CGST_SGST", "IGST"] = "CGST_SGST"
    add_brokerage: bool = False
    broker_id: uuid.UUID | None = None
    brokerage_payer: Literal["PARTY", "COMPANY"] | None = None
    brokerage_rate: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    notes: str | None = None
    lines: list[OutwardLineCreate] = Field(min_length=1)

    @field_validator("notes")
    @classmethod
    def clean_outward_notes(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @model_validator(mode="after")
    def validate_line_type(self):
        if self.document_type == "SUPPLIER_INVOICE":
            if any(line.item_id is None or line.is_reject_return for line in self.lines):
                raise ValueError("Supplier invoice lines require an item")
        else:
            if any(
                line.receipt_line_id is None
                or (line.is_reject_return and (line.unit_rate != 0 or line.tax_rate != 0))
                or (line.is_reject_return and line.item_id is not None)
                for line in self.lines
            ):
                raise ValueError("Delivery challan lines must reference an inward bale")
            if self.due_date is not None:
                raise ValueError("Delivery challans cannot have a due date")
        return self


class PairedOutwardLineCreate(BaseModel):
    item_id: uuid.UUID | None = None
    receipt_line_id: uuid.UUID
    quantity: int = Field(gt=0, le=2**63 - 1)
    unit_rate: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    tax_rate: Decimal = Field(default=Decimal("0"), ge=0, le=100, max_digits=5, decimal_places=2)
    is_reject_return: bool = False

    @model_validator(mode="after")
    def validate_reject_return(self) -> "PairedOutwardLineCreate":
        if self.is_reject_return:
            if self.item_id is not None or self.unit_rate != 0 or self.tax_rate != 0:
                raise ValueError("Reject returns must not have an item, rate, or tax")
        elif self.item_id is None:
            raise ValueError("Select an item for each non-reject line")
        return self


class PairedOutwardCreate(BaseModel):
    entity_id: uuid.UUID
    party_id: uuid.UUID
    document_date: date
    tax_type: Literal["NONE", "CGST_SGST", "IGST"] = "CGST_SGST"
    add_brokerage: bool = False
    broker_id: uuid.UUID | None = None
    brokerage_payer: Literal["PARTY", "COMPANY"] | None = None
    brokerage_rate: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    notes: str | None = None
    lines: list[PairedOutwardLineCreate] = Field(min_length=1)

    @field_validator("notes")
    @classmethod
    def clean_paired_outward_notes(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @model_validator(mode="after")
    def require_invoice_items(self) -> "PairedOutwardCreate":
        if not any(not line.is_reject_return for line in self.lines):
            raise ValueError("At least one invoice item is required")
        return self


class OutwardLineOut(APIModel):
    id: uuid.UUID
    item_id: uuid.UUID | None
    receipt_line_id: uuid.UUID | None
    item_name: str
    bale_number: str | None
    source_challan_number: str | None
    source_challan_date: date | None
    is_reject_return: bool
    quantity: int
    unit_rate: Decimal
    tax_rate: Decimal
    line_subtotal: Decimal
    tax_amount: Decimal
    line_total: Decimal


class OutwardOut(APIModel):
    id: uuid.UUID
    document_type: Literal["SUPPLIER_INVOICE", "DELIVERY_CHALLAN"]
    document_number: str
    document_date: date
    due_date: date | None
    entity_id: uuid.UUID
    entity_name: str
    entity_address: str | None
    entity_mobile_number: str | None
    entity_email: str | None
    entity_bank_account_holder: str | None
    entity_bank_name: str | None
    entity_bank_branch: str | None
    entity_bank_account_number: str | None
    entity_bank_ifsc: str | None
    entity_pan: str
    entity_gstin: str | None
    entity_type: str
    delivery_challan_number: str | None
    party_id: uuid.UUID
    party_name: str
    party_address: str | None
    party_phone: str | None
    party_gst_number: str | None
    subtotal: Decimal
    tax_total: Decimal
    grand_total: Decimal
    broker_id: uuid.UUID | None
    brokerage_payer: Literal["PARTY", "COMPANY"] | None
    brokerage_rate: Decimal | None
    brokerage_amount: Decimal
    tax_type: Literal["NONE", "CGST_SGST", "IGST"]
    taxable_amount: Decimal | None
    notes: str | None
    deleted_at: datetime | None
    lines: list[OutwardLineOut]


class PairedOutwardOut(BaseModel):
    invoice: OutwardOut
    delivery_challan: OutwardOut


class AvailableStockItemOut(BaseModel):
    item_id: uuid.UUID
    item_name: str
    quantity: int
    invoice_available_quantity: int
    delivery_available_quantity: int
    paired_available_quantity: int


class AvailableStockOut(BaseModel):
    receipt_line_id: uuid.UUID
    item_id: uuid.UUID | None
    item_name: str
    bale_number: str
    receipt_number: str
    receipt_date: date
    party_id: uuid.UUID
    party_name: str
    lr_number: str
    challan_number: str | None
    challan_date: date | None
    received_quantity: int
    available_quantity: int
    invoice_available_quantity: int
    paired_available_quantity: int
    item_details: list[AvailableStockItemOut]


class ReceiptItemDetailCreate(BaseModel):
    item_id: uuid.UUID
    quantity: int = Field(gt=0, le=2**63 - 1)


class ReceiptLineCreate(BaseModel):
    item_id: uuid.UUID | None = None
    bale_number: str = Field(min_length=1, max_length=100)
    quantity_received: int = Field(gt=0, le=2**63 - 1)
    item_details: list[ReceiptItemDetailCreate] = Field(default_factory=list)

    @field_validator("bale_number")
    @classmethod
    def clean_bale_number(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Bale number is required")
        return value


class ReceiptCreate(BaseModel):
    factory_id: uuid.UUID
    party_id: uuid.UUID | None = None
    receipt_date: date
    lr_number: str = Field(min_length=1, max_length=100)
    lr_date: date | None = None
    saree_description: str | None = Field(default=None, max_length=500)
    challan_number: str | None = Field(default=None, max_length=100)
    challan_date: date | None = None
    total_item_quantity: int | None = Field(default=None, gt=0, le=2**63 - 1)
    notes: str | None = None
    lines: list[ReceiptLineCreate] = Field(min_length=1)

    @field_validator("lr_number")
    @classmethod
    def clean_lr_number(cls, value: str) -> str:
        return value.strip()

    @field_validator("challan_number", "saree_description")
    @classmethod
    def clean_optional_receipt_text(cls, value: str | None) -> str | None:
        return value.strip() if value and value.strip() else None

    @model_validator(mode="after")
    def validate_l_r_and_challan(self):
        if not self.lr_number:
            raise ValueError("LR number is required")
        if self.challan_date is not None and self.challan_number is None:
            raise ValueError("A challan date requires a challan number")
        detail_quantities = [
            detail.quantity
            for line in self.lines
            for detail in line.item_details
        ]
        if self.total_item_quantity is not None and sum(detail_quantities) > self.total_item_quantity:
            raise ValueError("Programmed quantity cannot exceed the received quantity")
        return self


class ReceiptUpdate(ReceiptCreate):
    pass


class ReceiptChallanUpdate(BaseModel):
    challan_number: str = Field(min_length=1, max_length=100)
    challan_date: date | None = None

    @field_validator("challan_number")
    @classmethod
    def clean_challan_number(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Challan number is required")
        return value


class ReceiptItemDetailOut(APIModel):
    id: uuid.UUID
    item_id: uuid.UUID
    item_name: str
    quantity: int


class ReceiptLineOut(APIModel):
    id: uuid.UUID
    item_id: uuid.UUID | None
    bale_number: str
    quantity_received: int
    item_details: list[ReceiptItemDetailOut]


class ReceiptOut(APIModel):
    id: uuid.UUID
    receipt_number: str
    factory_id: uuid.UUID
    party_id: uuid.UUID | None
    receipt_date: date
    lr_number: str
    lr_date: date | None
    saree_description: str | None
    challan_number: str | None
    challan_date: date | None
    total_item_quantity: int | None
    notes: str | None
    lines: list[ReceiptLineOut]
