"""Test the minimal inward receipt workflow."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.dependencies import get_current_user
from app.main import app
from app.models import Factory, Item, ItemCategory, Organisation, Party, User


@pytest.fixture
def api_client() -> Iterator[tuple[TestClient, User, Factory, Party, Item]]:
    engine = create_engine(
        "sqlite+pysqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    test_sessions = sessionmaker(bind=engine, expire_on_commit=False)

    with test_sessions() as db:
        organisation = Organisation(name="Test", slug="test")
        db.add(organisation)
        db.flush()
        user = User(
            organisation_id=organisation.id,
            email="admin@example.com",
            display_name="Admin",
            password_hash="test-hash",
            role="admin",
            is_active=True,
        )
        factory = Factory(organisation_id=organisation.id, name="Main", is_active=True)
        party = Party(organisation_id=organisation.id, name="Customer A", is_active=True)
        category = ItemCategory(
            organisation_id=organisation.id,
            name="Sarees",
            is_active=True,
        )
        db.add(category)
        db.flush()
        item = Item(
            organisation_id=organisation.id,
            name="Saree",
            category_id=category.id,
            base_uom="PCS",
            is_active=True,
        )
        db.add_all([user, factory, party, item])
        db.commit()

    def override_get_db() -> Iterator:
        with test_sessions() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: user
    try:
        yield TestClient(app), user, factory, party, item
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_inward_receipt_can_be_created_and_listed(api_client) -> None:
    client, _user, factory, party, item = api_client

    missing_lr = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
        },
    )
    assert missing_lr.status_code == 422

    created = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": " LR-001 ",
            "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert body["lr_number"] == "LR-001"
    assert body["receipt_number"] == "PAR-2026-MA-0001"
    assert body["lines"][0]["bale_number"] == "100"

    receipts = client.get("/api/receipts")
    assert receipts.status_code == 200
    assert receipts.json()[0]["id"] == body["id"]


def test_inward_item_details_are_optional_and_sum_to_total_quantity(api_client) -> None:
    client, _user, factory, party, item = api_client
    category_id = client.get("/api/item-categories").json()[0]["id"]
    second_item = client.post(
        "/api/items",
        json={
            "name": "Hakoba",
            "category_id": category_id,
            "base_uom": "PCS",
        },
    )
    assert second_item.status_code == 201

    created = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-ITEMS",
            "challan_number": "CH-ITEMS",
            "challan_date": "2026-12-18",
            "lines": [{
                "item_id": None,
                "bale_number": "ITEM-100",
                "quantity_received": 8,
                "item_details": [
                    {"item_id": str(item.id), "quantity": 3},
                    {"item_id": second_item.json()["id"], "quantity": 4},
                ],
            }],
        },
    )

    assert created.status_code == 201
    body = created.json()
    assert body["total_item_quantity"] == 7
    assert body["lines"][0]["item_id"] is None
    assert [(detail["item_name"], detail["quantity"]) for detail in body["lines"][0]["item_details"]] == [
        ("Hakoba", 4),
        ("Saree", 3),
    ]

    mismatched_total = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-ITEMS-2",
            "total_item_quantity": 8,
            "lines": [{
                "item_id": None,
                "bale_number": "ITEM-101",
                "quantity_received": 8,
                "item_details": [{"item_id": str(item.id), "quantity": 7}],
            }],
        },
    )
    assert mismatched_total.status_code == 422


def test_same_bale_number_can_be_used_on_separate_receipts(api_client) -> None:
    client, _user, factory, party, item = api_client

    for lr_number in ("LR-001", "LR-002"):
        response = client.post(
            "/api/receipts",
            json={
                "factory_id": str(factory.id),
                "party_id": str(party.id),
                "receipt_date": "2026-12-18",
                "lr_number": lr_number,
                "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
            },
        )
        assert response.status_code == 201


def test_broker_can_be_created_and_assigned_to_party(api_client) -> None:
    client, _user, _factory, _party, _item = api_client

    broker = client.post(
        "/api/brokers",
        json={"name": "Broker A", "phone": "+91 9876543210", "address": "Market Road"},
    )
    assert broker.status_code == 201
    broker_id = broker.json()["id"]

    party = client.post(
        "/api/parties",
        json={
            "name": "Broker-linked Party",
            "phone": "+91 1234567890",
            "address": "Party Road",
            "gst_number": None,
            "broker_id": broker_id,
        },
    )
    assert party.status_code == 201
    assert party.json()["broker_id"] == broker_id


def test_legal_entity_and_supplier_invoice_are_saved_with_calculated_totals(api_client) -> None:
    client, _user, _factory, party, item = api_client
    invalid_entity = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Invalid PAN Entity",
            "pan": "not-a-pan",
            "entity_type": "PROPRIETORSHIP",
        },
    )
    assert invalid_entity.status_code == 422

    entity = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Kankai Textiles Private Limited",
            "pan": "ABCDE1234F",
            "gstin": "22abcde1234f1z5",
            "entity_type": "PRIVATE_LIMITED_COMPANY",
        },
    )
    assert entity.status_code == 201
    assert entity.json()["status"] == "ACTIVE"
    assert entity.json()["gstin"] == "22ABCDE1234F1Z5"

    invoice = client.post(
        "/api/outward",
        json={
            "document_type": "SUPPLIER_INVOICE",
            "entity_id": entity.json()["id"],
            "party_id": str(party.id),
            "document_date": "2026-12-19",
            "due_date": "2027-01-18",
            "lines": [
                {
                    "item_id": str(item.id),
                    "quantity": 2,
                    "unit_rate": "100.00",
                    "tax_rate": "5.00",
                }
            ],
        },
    )

    assert invoice.status_code == 201
    assert invoice.json()["document_number"].startswith("INV-")
    assert invoice.json()["subtotal"] == "200.00"
    assert invoice.json()["tax_total"] == "10.00"
    assert invoice.json()["grand_total"] == "210.00"


def test_supplier_invoice_can_select_party_bale_and_tracks_invoice_balance(api_client) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Parcel Invoice Entity",
            "pan": "ABCDE1234F",
            "entity_type": "PROPRIETORSHIP",
        },
    )
    assert entity.status_code == 201
    receipt = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-INVOICE",
            "challan_number": "CH-INVOICE",
            "challan_date": "2026-12-18",
            "total_item_quantity": 7,
            "lines": [{
                "item_id": None,
                "bale_number": "INV-100",
                "quantity_received": 8,
            }],
        },
    )
    assert receipt.status_code == 201
    receipt_line_id = receipt.json()["lines"][0]["id"]
    payload = {
        "document_type": "SUPPLIER_INVOICE",
        "entity_id": entity.json()["id"],
        "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [{
            "item_id": str(item.id),
            "receipt_line_id": receipt_line_id,
            "quantity": 4,
            "unit_rate": "100.00",
            "tax_rate": "0.00",
        }],
    }

    invoice = client.post("/api/outward", json=payload)

    assert invoice.status_code == 201
    assert invoice.json()["lines"][0]["bale_number"] == "INV-100"
    assert invoice.json()["lines"][0]["source_challan_number"] == "CH-INVOICE"
    stock = client.get("/api/outward/stock").json()[0]
    assert stock["party_id"] == str(party.id)
    assert stock["challan_number"] == "CH-INVOICE"
    assert stock["invoice_available_quantity"] == 3

    over_invoice = client.post("/api/outward", json=payload)
    assert over_invoice.status_code == 422
    assert "only 3 pieces available to invoice" in over_invoice.json()["detail"]


def test_paired_outward_documents_share_itemized_bale_quantities_atomically(api_client) -> None:
    client, _user, factory, party, item = api_client
    category_id = client.get("/api/item-categories").json()[0]["id"]
    hakoba = client.post(
        "/api/items",
        json={"name": "Hakoba", "category_id": category_id, "base_uom": "PCS"},
    )
    unrelated_item = client.post(
        "/api/items",
        json={"name": "Thread", "category_id": category_id, "base_uom": "PCS"},
    )
    entity = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Paired Documents Entity",
            "address": "12 Textile Road",
            "mobile_number": "+91 9876543210",
            "pan": "ABCDE1234F",
            "entity_type": "PROPRIETORSHIP",
        },
    )
    receipt = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-PAIR",
            "challan_number": "CH-PAIR",
            "challan_date": "2026-12-18",
            "lines": [{
                "item_id": None,
                "bale_number": "PAIR-100",
                "quantity_received": 7,
                "item_details": [
                    {"item_id": str(item.id), "quantity": 3},
                    {"item_id": hakoba.json()["id"], "quantity": 4},
                ],
            }],
        },
    )
    assert entity.status_code == 201
    assert receipt.status_code == 201
    receipt_line_id = receipt.json()["lines"][0]["id"]
    payload = {
        "entity_id": entity.json()["id"],
        "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [
            {
                "item_id": str(item.id),
                "receipt_line_id": receipt_line_id,
                "quantity": 2,
                "unit_rate": "10.00",
                "tax_rate": "5.00",
            },
            {
                "item_id": hakoba.json()["id"],
                "receipt_line_id": receipt_line_id,
                "quantity": 3,
                "unit_rate": "20.00",
                "tax_rate": "5.00",
            },
            {
                "item_id": None,
                "receipt_line_id": receipt_line_id,
                "quantity": 1,
                "unit_rate": "0.00",
                "tax_rate": "0.00",
                "is_reject_return": True,
            },
        ],
    }

    paired = client.post("/api/outward/paired", json=payload)

    assert paired.status_code == 201
    body = paired.json()
    assert body["invoice"]["document_type"] == "SUPPLIER_INVOICE"
    assert body["delivery_challan"]["document_type"] == "DELIVERY_CHALLAN"
    assert body["invoice"]["delivery_challan_number"] == body["delivery_challan"]["document_number"]
    assert body["delivery_challan"]["document_number"].endswith("-0001")
    assert body["delivery_challan"]["entity_address"] == "12 Textile Road"
    assert body["delivery_challan"]["entity_mobile_number"] == "+91 9876543210"
    assert body["invoice"]["subtotal"] == "80.00"
    assert {
        line["item_id"]: line["quantity"] for line in body["invoice"]["lines"]
    } == {
        str(item.id): 2,
        hakoba.json()["id"]: 3,
    }
    assert {
        line["item_id"]: line["quantity"]
        for line in body["delivery_challan"]["lines"]
        if not line["is_reject_return"]
    } == {
        str(item.id): 2,
        hakoba.json()["id"]: 3,
    }
    reject_line = next(
        line for line in body["delivery_challan"]["lines"] if line["is_reject_return"]
    )
    assert reject_line["item_name"] == "Reject Return"
    assert reject_line["item_id"] is None
    assert reject_line["quantity"] == 1
    assert reject_line["unit_rate"] == "0.00"
    assert not any(line["is_reject_return"] for line in body["invoice"]["lines"])
    stock = client.get("/api/outward/stock").json()[0]
    assert stock["available_quantity"] == 1
    assert stock["invoice_available_quantity"] == 2
    assert stock["paired_available_quantity"] == 1
    assert {
        detail["item_id"]: detail["paired_available_quantity"]
        for detail in stock["item_details"]
    } == {
        str(item.id): 1,
        hakoba.json()["id"]: 1,
    }

    invalid_item = client.post(
        "/api/outward/paired",
        json={
            **payload,
            "lines": [{
                **payload["lines"][0],
                "item_id": unrelated_item.json()["id"],
                "quantity": 1,
            }],
        },
    )
    over_item_balance = client.post(
        "/api/outward/paired",
        json={
            **payload,
            "lines": [{
                **payload["lines"][0],
                "quantity": 2,
            }],
        },
    )

    assert invalid_item.status_code == 422
    assert "not listed in the selected bale" in invalid_item.json()["detail"]
    assert over_item_balance.status_code == 422
    assert "only 1 pieces available" in over_item_balance.json()["detail"]
    assert len(client.get("/api/outward").json()) == 2


def test_paired_document_sequences_are_scoped_to_each_legal_entity(api_client) -> None:
    client, _user, factory, party, item = api_client
    entities = []
    for name, pan in (
        ("Janak Art", "ABCDE1234F"),
        ("Kankai Art", "PQRSX5678L"),
    ):
        response = client.post(
            "/api/legal-entities",
            json={
                "legal_name": name,
                "pan": pan,
                "entity_type": "PROPRIETORSHIP",
            },
        )
        assert response.status_code == 201
        entities.append(response.json())

    receipt = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-SEQUENCE",
            "lines": [{
                "item_id": None,
                "bale_number": "SEQ-100",
                "quantity_received": 5,
            }],
        },
    )
    assert receipt.status_code == 201
    receipt_line_id = receipt.json()["lines"][0]["id"]

    def create_pair(entity: dict, quantity: int = 1):
        return client.post(
            "/api/outward/paired",
            json={
                "entity_id": entity["id"],
                "party_id": str(party.id),
                "document_date": "2026-12-19",
                "lines": [{
                    "item_id": str(item.id),
                    "receipt_line_id": receipt_line_id,
                    "quantity": quantity,
                    "unit_rate": "10.00",
                    "tax_rate": "0.00",
                }],
            },
        )

    first_entity_first = create_pair(entities[0])
    second_entity_first = create_pair(entities[1])
    assert first_entity_first.status_code == 201
    assert second_entity_first.status_code == 201

    renamed = client.patch(
        f"/api/legal-entities/{entities[0]['id']}",
        json={
            "legal_name": "Updated Janak Art",
            "pan": "ABCDE1234F",
            "entity_type": "PROPRIETORSHIP",
            "status": "ACTIVE",
        },
    )
    assert renamed.status_code == 200
    first_entity_second = create_pair(renamed.json())
    assert first_entity_second.status_code == 201

    first_dc = first_entity_first.json()["delivery_challan"]
    second_dc = second_entity_first.json()["delivery_challan"]
    next_first_entity_dc = first_entity_second.json()["delivery_challan"]
    assert first_dc["document_number"].endswith("-0001")
    assert second_dc["document_number"].endswith("-0001")
    assert next_first_entity_dc["document_number"].endswith("-0002")
    assert first_entity_first.json()["invoice"]["document_number"].endswith("-0001")
    assert second_entity_first.json()["invoice"]["document_number"].endswith("-0001")
    assert first_entity_second.json()["invoice"]["document_number"].endswith("-0002")


def test_party_item_rate_prefills_and_updates_from_invoice_price(api_client) -> None:
    client, _user, _factory, party, _item = api_client
    category_id = client.get("/api/item-categories").json()[0]["id"]
    entity = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Rate Test Entity",
            "pan": "ABCDE1234F",
            "entity_type": "PROPRIETORSHIP",
        },
    )
    assert entity.status_code == 201

    product = client.post(
        "/api/items",
        json={
            "name": "Super Net Hakoba Scut",
            "category_id": category_id,
            "description": "Super net Hakoba saree",
            "base_uom": "PCS",
        },
    )
    assert product.status_code == 201
    assert product.json()["category"] == "Sarees"
    assert product.json()["base_uom"] == "PCS"

    rate = client.put(
        f"/api/parties/{party.id}/item-rates/{product.json()['id']}",
        json={
            "agreed_rate": "160.00",
            "effective_from": "2026-11-01",
            "is_active": True,
        },
    )
    assert rate.status_code == 200
    assert rate.json()["agreed_rate"] == "160.00"

    invoice = client.post(
        "/api/outward",
        json={
            "document_type": "SUPPLIER_INVOICE",
            "entity_id": entity.json()["id"],
            "party_id": str(party.id),
            "document_date": "2026-12-19",
            "lines": [{
                "item_id": product.json()["id"],
                "quantity": 2,
                "unit_rate": "175.00",
                "tax_rate": "0.00",
            }],
        },
    )
    assert invoice.status_code == 201
    assert invoice.json()["document_number"] == "INV-2026-RT-0001"
    assert invoice.json()["lines"][0]["unit_rate"] == "175.00"

    def create_invoice(entity_id: str, document_date: str):
        return client.post(
            "/api/outward",
            json={
                "document_type": "SUPPLIER_INVOICE",
                "entity_id": entity_id,
                "party_id": str(party.id),
                "document_date": document_date,
                "lines": [{
                    "item_id": product.json()["id"],
                    "quantity": 1,
                    "unit_rate": "175.00",
                    "tax_rate": "0.00",
                }],
            },
        )

    next_invoice = create_invoice(entity.json()["id"], "2027-03-31")
    assert next_invoice.status_code == 201
    assert next_invoice.json()["document_number"] == "INV-2027-RT-0001"

    next_financial_year_invoice = create_invoice(entity.json()["id"], "2027-04-01")
    assert next_financial_year_invoice.status_code == 201
    assert next_financial_year_invoice.json()["document_number"] == "INV-2027-RT-0002"

    second_entity = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Second Rate Test Entity",
            "pan": "PQRSX5678L",
            "entity_type": "PROPRIETORSHIP",
        },
    )
    assert second_entity.status_code == 201
    second_entity_invoice = create_invoice(second_entity.json()["id"], "2026-12-19")
    assert second_entity_invoice.status_code == 201
    assert second_entity_invoice.json()["document_number"] == "INV-2026-SR-0001"

    rates = client.get("/api/party-item-rates", params={"party_id": str(party.id)})
    assert rates.status_code == 200
    assert rates.json() == [{
        **rate.json(),
        "agreed_rate": "175.00",
        "effective_from": "2026-12-19",
    }]


def test_item_master_creates_and_updates_item_details(api_client) -> None:
    client, _user, _factory, _party, _item = api_client
    category_id = client.get("/api/item-categories").json()[0]["id"]

    created = client.post(
        "/api/items",
        json={
            "name": "Plain Silk Saree",
            "category_id": category_id,
            "description": "Plain silk saree",
            "base_uom": "pcs",
        },
    )
    assert created.status_code == 201
    assert created.json()["parent_item_id"] is None
    assert created.json()["name"] == "Plain Silk Saree"
    assert created.json()["base_uom"] == "PCS"

    updated = client.patch(
        f"/api/items/{created.json()['id']}",
        json={
            "name": "Plain Silk Saree",
            "category_id": category_id,
            "description": "Premium plain silk saree",
            "base_uom": "PCS",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["description"] == "Premium plain silk saree"


def test_item_categories_are_organisation_managed_and_uom_is_restricted(api_client) -> None:
    client, _user, _factory, _party, _item = api_client

    created = client.post("/api/item-categories", json={"name": " Raw Materials "})
    assert created.status_code == 201
    assert created.json()["name"] == "Raw Materials"

    duplicate = client.post("/api/item-categories", json={"name": "raw materials"})
    assert duplicate.status_code == 409

    invalid_uom = client.post(
        "/api/items",
        json={
            "name": "Silk Thread",
            "category_id": created.json()["id"],
            "base_uom": "YARD",
        },
    )
    assert invalid_uom.status_code == 422


def test_legal_entity_gstin_must_match_pan(api_client) -> None:
    client, _user, _factory, _party, _item = api_client

    response = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "GSTIN PAN Mismatch",
            "pan": "ABCDE1234F",
            "gstin": "22PQRSX5678L1Z5",
            "entity_type": "PROPRIETORSHIP",
        },
    )

    assert response.status_code == 422
    assert "must contain the legal entity's PAN" in str(response.json()["detail"])


def test_legal_entity_can_be_updated_with_gstin(api_client) -> None:
    client, _user, _factory, _party, _item = api_client

    created = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Kankai Textiles",
            "pan": "ABCDE1234F",
            "gstin": None,
            "entity_type": "PRIVATE_LIMITED_COMPANY",
        },
    )
    assert created.status_code == 201

    updated = client.patch(
        f"/api/legal-entities/{created.json()['id']}",
        json={
            "legal_name": "Kankai Textiles Private Limited",
            "pan": "ABCDE1234F",
            "gstin": "22ABCDE1234F1Z5",
            "entity_type": "PRIVATE_LIMITED_COMPANY",
            "status": "ACTIVE",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["gstin"] == "22ABCDE1234F1Z5"
    assert updated.json()["legal_name"] == "Kankai Textiles Private Limited"


def test_delivery_challan_consumes_available_bale_quantity(api_client) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Kankai Arts",
            "pan": "PQRSX5678L",
            "entity_type": "PROPRIETORSHIP",
        },
    )
    assert entity.status_code == 201

    receipt = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-19",
            "lr_number": "LR-OUT-001",
            "lines": [{"item_id": str(item.id), "bale_number": "303", "quantity_received": 3}],
        },
    )
    assert receipt.status_code == 201
    receipt_line_id = receipt.json()["lines"][0]["id"]
    payload = {
        "document_type": "DELIVERY_CHALLAN",
        "entity_id": entity.json()["id"],
        "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [{"receipt_line_id": receipt_line_id, "quantity": 2}],
    }

    challan = client.post("/api/outward", json=payload)
    assert challan.status_code == 201
    assert challan.json()["document_number"].startswith("DC-2026-KA-")
    assert challan.json()["lines"][0]["bale_number"] == "303"
    assert client.get("/api/outward/stock").json()[0]["available_quantity"] == 1

    payload["lines"] = [{"receipt_line_id": receipt_line_id, "quantity": 2}]
    over_issue = client.post("/api/outward", json=payload)
    assert over_issue.status_code == 422
    assert "only 1 pieces available" in over_issue.json()["detail"]


def test_challan_details_can_be_added_to_an_existing_receipt(api_client) -> None:
    client, _user, factory, party, item = api_client
    created = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-001",
            "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
        },
    )
    assert created.status_code == 201
    receipt_id = created.json()["id"]

    updated = client.patch(
        f"/api/receipts/{receipt_id}/challan",
        json={"challan_number": " CH-001 ", "challan_date": "2026-12-19"},
    )

    assert updated.status_code == 200
    assert updated.json()["challan_number"] == "CH-001"
    assert updated.json()["challan_date"] == "2026-12-19"

    blank_number = client.patch(
        f"/api/receipts/{receipt_id}/challan",
        json={"challan_number": "   ", "challan_date": None},
    )
    assert blank_number.status_code == 422


def test_full_inward_receipt_details_can_be_updated(api_client) -> None:
    client, _user, factory, party, item = api_client
    created = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-001",
            "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
        },
    )
    assert created.status_code == 201

    updated = client.put(
        f"/api/receipts/{created.json()['id']}",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-20",
            "lr_number": " LR-CORRECTED ",
            "challan_number": " CH-001 ",
            "challan_date": "2026-12-19",
            "total_item_quantity": 10,
            "notes": "Corrected entry",
            "lines": [{"item_id": str(item.id), "bale_number": "101", "quantity_received": 10}],
        },
    )

    assert updated.status_code == 200
    assert updated.json()["lr_number"] == "LR-CORRECTED"
    assert updated.json()["challan_number"] == "CH-001"
    assert updated.json()["total_item_quantity"] == 10
    assert updated.json()["lines"][0]["bale_number"] == "101"
    assert updated.json()["lines"][0]["quantity_received"] == 10


def test_inward_update_cannot_reduce_below_dispatched_quantity(api_client) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post(
        "/api/legal-entities",
        json={"legal_name": "Kankai Arts", "pan": "PQRSX5678L", "entity_type": "PROPRIETORSHIP"},
    )
    assert entity.status_code == 201

    created = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-001",
            "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
        },
    )
    receipt = created.json()

    dispatched = client.post(
        "/api/outward",
        json={
            "document_type": "DELIVERY_CHALLAN",
            "entity_id": entity.json()["id"],
            "party_id": str(party.id),
            "document_date": "2026-12-19",
            "lines": [{"receipt_line_id": receipt["lines"][0]["id"], "quantity": 5}],
        },
    )
    assert dispatched.status_code == 201

    updated = client.put(
        f"/api/receipts/{receipt['id']}",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-001",
            "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 3}],
        },
    )
    assert updated.status_code == 422
    assert "already dispatched" in updated.json()["detail"]


def test_inward_receipt_can_be_deleted_when_not_dispatched(api_client) -> None:
    client, _user, factory, party, item = api_client
    created = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-DELETE",
            "lines": [{"item_id": str(item.id), "bale_number": "DELETE-100", "quantity_received": 8}],
        },
    )
    assert created.status_code == 201

    deleted = client.delete(f"/api/receipts/{created.json()['id']}")

    assert deleted.status_code == 204
    remaining = client.get("/api/receipts").json()
    assert all(receipt["id"] != created.json()["id"] for receipt in remaining)


def test_inward_receipt_cannot_be_deleted_after_dispatch(api_client) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post(
        "/api/legal-entities",
        json={"legal_name": "Kankai Arts", "pan": "PQRSX5678L", "entity_type": "PROPRIETORSHIP"},
    )
    assert entity.status_code == 201

    created = client.post(
        "/api/receipts",
        json={
            "factory_id": str(factory.id),
            "party_id": str(party.id),
            "receipt_date": "2026-12-18",
            "lr_number": "LR-KEEP",
            "lines": [{"item_id": str(item.id), "bale_number": "KEEP-100", "quantity_received": 8}],
        },
    )
    assert created.status_code == 201

    dispatched = client.post(
        "/api/outward",
        json={
            "document_type": "DELIVERY_CHALLAN",
            "entity_id": entity.json()["id"],
            "party_id": str(party.id),
            "document_date": "2026-12-19",
            "lines": [{"receipt_line_id": created.json()["lines"][0]["id"], "quantity": 2}],
        },
    )
    assert dispatched.status_code == 201

    deleted = client.delete(f"/api/receipts/{created.json()['id']}")

    assert deleted.status_code == 409
    assert "linked to an outward document" in deleted.json()["detail"]


def test_party_contact_details_are_saved(api_client) -> None:
    client, _user, _factory, _party, _item = api_client

    response = client.post(
        "/api/parties",
        json={
            "name": "  New Customer  ",
            "phone": " +91 1234567890 ",
            "address": " Main Road ",
            "gst_number": "22AAAAA0000A1Z5",
        },
    )

    assert response.status_code == 201
    assert response.json()["name"] == "New Customer"
    assert response.json()["phone"] == "+911234567890"
    assert response.json()["address"] == "Main Road"
    assert response.json()["gst_number"] == "22AAAAA0000A1Z5"


def test_party_phone_requires_country_code(api_client) -> None:
    client, _user, _factory, _party, _item = api_client

    response = client.post(
        "/api/parties",
        json={"name": "Invalid Contact", "phone": "9876543210"},
    )

    assert response.status_code == 422
    assert "country code" in str(response.json()["detail"])


def test_admin_can_update_party_details(api_client) -> None:
    client, _user, _factory, party, _item = api_client

    response = client.patch(
        f"/api/parties/{party.id}",
        json={
            "name": "  Updated Customer  ",
            "phone": " +91 9876543210 ",
            "address": " New Road ",
            "gst_number": "22BBBBB0000B1Z5",
        },
    )

    assert response.status_code == 200
    assert response.json()["id"] == str(party.id)
    assert response.json()["name"] == "Updated Customer"
    assert response.json()["phone"] == "+919876543210"
    assert response.json()["address"] == "New Road"
    assert response.json()["gst_number"] == "22BBBBB0000B1Z5"


def test_non_admin_cannot_update_party(api_client) -> None:
    client, user, _factory, party, _item = api_client
    user.role = "staff"

    response = client.patch(
        f"/api/parties/{party.id}",
        json={
            "name": "Updated Customer",
            "phone": None,
            "address": None,
            "gst_number": None,
        },
    )

    assert response.status_code == 403


def test_factory_can_be_created_with_address_and_updated_by_admin(api_client) -> None:
    client, _user, _factory, _party, _item = api_client

    created = client.post(
        "/api/factories",
        json={"name": "  West Factory  ", "address": "  Main Road  "},
    )

    assert created.status_code == 201
    assert created.json()["name"] == "West Factory"
    assert created.json()["address"] == "Main Road"

    updated = client.patch(
        f"/api/factories/{created.json()['id']}",
        json={"name": "West Factory", "address": "New Road"},
    )

    assert updated.status_code == 200
    assert updated.json()["address"] == "New Road"


def test_non_admin_cannot_update_factory(api_client) -> None:
    client, user, factory, _party, _item = api_client
    user.role = "staff"

    response = client.patch(
        f"/api/factories/{factory.id}",
        json={"name": "Updated Factory", "address": "New Road"},
    )

    assert response.status_code == 403
