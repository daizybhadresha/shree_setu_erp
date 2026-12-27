"""Test the minimal inward receipt workflow."""

from collections.abc import Iterator
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.dependencies import get_current_user
from app.main import app
from app.models import Factory, Item, ItemCategory, Organisation, OutwardDocumentLine, Party, User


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
            "total_item_quantity": 6,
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


def test_broker_can_be_created_without_party_assignment(api_client) -> None:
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
    assert "broker_id" not in party.json()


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


def test_broker_ledger_separates_party_paid_from_payable(api_client) -> None:
    client, _user, _factory, party, item = api_client
    broker = client.post("/api/brokers", json={"name": "Ledger Broker"}).json()
    entity = client.post("/api/legal-entities", json={
        "legal_name": "Ledger Entity", "pan": "ABCDE1234F", "entity_type": "PROPRIETORSHIP",
    }).json()
    invoices = []
    for payer in ("COMPANY", "PARTY"):
        response = client.post("/api/outward", json={
            "document_type": "SUPPLIER_INVOICE",
            "entity_id": entity["id"],
            "party_id": str(party.id),
            "document_date": "2026-12-19",
            "add_brokerage": True,
            "broker_id": broker["id"],
            "brokerage_payer": payer,
            "brokerage_rate": "2.00",
            "lines": [{"item_id": str(item.id), "quantity": 2, "unit_rate": "100.00"}],
        })
        assert response.status_code == 201
        invoices.append(response.json())

    response = client.get(f"/api/brokers/{broker['id']}/ledger")
    assert response.status_code == 200
    ledger = response.json()
    assert ledger["balance"] == "4.00"
    entries = {entry["entry_type"]: entry for entry in ledger["entries"]}
    assert entries["ACCRUAL"]["reference"] == invoices[0]["document_number"]
    assert entries["ACCRUAL"]["party_name"] == party.name
    assert entries["ACCRUAL"]["brokerage_amount"] == "4.00"
    assert entries["PARTY_PAID"]["reference"] == invoices[1]["document_number"]
    assert entries["PARTY_PAID"]["signed_amount"] == "0.00"
    assert entries["PARTY_PAID"]["brokerage_amount"] == "4.00"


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
        if not line["is_reject_return"]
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
    invoice_reject = next(line for line in body["invoice"]["lines"] if line["is_reject_return"])
    assert invoice_reject["item_name"] == "Reject Return"
    assert invoice_reject["quantity"] == 1
    assert invoice_reject["unit_rate"] == "0.00"
    assert invoice_reject["tax_rate"] == "0.00"
    assert invoice_reject["line_total"] == "0.00"
    assert sum(line["quantity"] for line in body["invoice"]["lines"]) == 6
    assert body["invoice"]["grand_total"] == "84.00"
    stock = client.get("/api/outward/stock").json()[0]
    assert stock["available_quantity"] == 1
    assert stock["invoice_available_quantity"] == 1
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


def test_reject_return_cannot_exceed_invoice_balance(api_client) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post("/api/legal-entities", json={
        "legal_name": "Balance Entity", "pan": "ABCDE1234F", "entity_type": "PROPRIETORSHIP",
    }).json()
    receipt = client.post("/api/receipts", json={
        "factory_id": str(factory.id),
        "party_id": str(party.id),
        "receipt_date": "2026-12-18",
        "lr_number": "LR-BALANCE",
        "lines": [{"bale_number": "B-1", "quantity_received": 3}],
    }).json()
    source_id = receipt["lines"][0]["id"]
    invoice = client.post("/api/outward", json={
        "document_type": "SUPPLIER_INVOICE",
        "entity_id": entity["id"],
        "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [{"item_id": str(item.id), "receipt_line_id": source_id, "quantity": 2}],
    })
    assert invoice.status_code == 201
    paired = client.post("/api/outward/paired", json={
        "entity_id": entity["id"],
        "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [
            {"item_id": str(item.id), "receipt_line_id": source_id, "quantity": 1},
            {"receipt_line_id": source_id, "quantity": 1, "is_reject_return": True},
        ],
    })
    assert paired.status_code == 422
    assert "only 1 pieces available to invoice" in paired.json()["detail"]
    assert len(client.get("/api/outward").json()) == 1


def test_reject_return_backfill_preserves_existing_lines_and_deleted_documents(api_client, monkeypatch) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post("/api/legal-entities", json={
        "legal_name": "Backfill Entity", "pan": "ABCDE1234F", "entity_type": "PROPRIETORSHIP",
    }).json()
    receipt = client.post("/api/receipts", json={
        "factory_id": str(factory.id),
        "party_id": str(party.id),
        "receipt_date": "2026-12-18",
        "lr_number": "LR-BACKFILL",
        "lines": [{"bale_number": "B-1", "quantity_received": 5}],
    }).json()
    source_id = receipt["lines"][0]["id"]
    pair = client.post("/api/outward/paired", json={
        "entity_id": entity["id"],
        "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [
            {"item_id": str(item.id), "receipt_line_id": source_id, "quantity": 1, "unit_rate": "10"},
            {"receipt_line_id": source_id, "quantity": 1, "is_reject_return": True},
            {"receipt_line_id": source_id, "quantity": 1, "is_reject_return": True},
        ],
    }).json()
    invoice = pair["invoice"]
    reject_ids = [line["id"] for line in invoice["lines"] if line["is_reject_return"]]
    assert len(reject_ids) == 2
    assert client.delete(f"/api/outward/{invoice['id']}").status_code == 200

    migration_path = Path(__file__).parents[1] / "alembic/versions/a8b9c0d1e2f3_copy_reject_returns_to_invoices.py"
    spec = spec_from_file_location("reject_backfill", migration_path)
    assert spec is not None and spec.loader is not None
    migration = module_from_spec(spec)
    spec.loader.exec_module(migration)
    db_generator = app.dependency_overrides[get_db]()
    db = next(db_generator)
    try:
        db.execute(delete(OutwardDocumentLine).where(OutwardDocumentLine.id == UUID(reject_ids[0])))
        db.commit()
        monkeypatch.setattr(migration.op, "get_bind", lambda: db.connection())
        migration.upgrade()
        migration.upgrade()
        db.commit()
    finally:
        db_generator.close()

    deleted = client.get("/api/outward/deleted").json()
    restored_invoice = next(document for document in deleted if document["id"] == invoice["id"])
    assert len([line for line in restored_invoice["lines"] if line["is_reject_return"]]) == 2
    assert restored_invoice["grand_total"] == invoice["grand_total"] == "10.00"


def test_outward_pair_deletion_recovery_and_reused_stock(api_client) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post("/api/legal-entities", json={
        "legal_name": "Recovery Entity",
        "pan": "ABCDE1234F",
        "entity_type": "PROPRIETORSHIP",
    }).json()
    receipt = client.post("/api/receipts", json={
        "factory_id": str(factory.id),
        "party_id": str(party.id),
        "receipt_date": "2026-12-18",
        "lr_number": "LR-RECOVER",
        "lines": [{
            "bale_number": "RECOVER-1",
            "quantity_received": 5,
            "item_details": [{"item_id": str(item.id), "quantity": 5}],
        }],
    }).json()
    payload = {
        "entity_id": entity["id"],
        "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [{
            "item_id": str(item.id),
            "receipt_line_id": receipt["lines"][0]["id"],
            "quantity": 4,
            "unit_rate": "10.00",
            "tax_rate": "0.00",
        }],
    }
    pair = client.post("/api/outward/paired", json=payload).json()
    invoice_id = pair["invoice"]["id"]
    challan_id = pair["delivery_challan"]["id"]
    assert client.get("/api/outward/stock").json()[0]["paired_available_quantity"] == 1

    deleted = client.delete(f"/api/outward/{challan_id}")
    assert deleted.status_code == 200
    assert {document["id"] for document in deleted.json()} == {invoice_id, challan_id}
    assert all(document["deleted_at"] for document in deleted.json())
    assert client.get("/api/outward").json() == []
    assert len(client.get("/api/outward/deleted").json()) == 2
    assert client.get("/api/outward/stock").json()[0]["paired_available_quantity"] == 5

    replacement = client.post("/api/outward/paired", json=payload)
    assert replacement.status_code == 201
    assert replacement.json()["invoice"]["document_number"].endswith("-0002")
    assert replacement.json()["delivery_challan"]["document_number"].endswith("-0002")
    blocked = client.post(f"/api/outward/{invoice_id}/restore")
    assert blocked.status_code == 409
    assert "enough available quantity" in blocked.json()["detail"]
    assert len(client.get("/api/outward/deleted").json()) == 2
    assert len(client.get("/api/outward").json()) == 2

    assert client.delete(f"/api/outward/{replacement.json()['invoice']['id']}").status_code == 200
    restored = client.post(f"/api/outward/{challan_id}/restore")
    assert restored.status_code == 200
    assert {document["id"] for document in restored.json()} == {invoice_id, challan_id}
    assert all(document["deleted_at"] is None for document in restored.json())
    assert client.get("/api/outward/stock").json()[0]["paired_available_quantity"] == 1
    assert client.post(f"/api/outward/{invoice_id}/restore").status_code == 409
    assert client.delete(f"/api/outward/{invoice_id}").status_code == 200
    category_id = client.get("/api/item-categories").json()[0]["id"]
    another_item = client.post("/api/items", json={
        "name": "Another saree", "category_id": category_id, "base_uom": "PCS",
    }).json()
    updated = client.put(f"/api/receipts/{receipt['id']}", json={
        "factory_id": str(factory.id),
        "party_id": str(party.id),
        "receipt_date": "2026-12-18",
        "lr_number": "LR-RECOVER",
        "lines": [{
            "bale_number": "RECOVER-1",
            "quantity_received": 5,
            "item_details": [
                {"item_id": str(item.id), "quantity": 1},
                {"item_id": another_item["id"], "quantity": 4},
            ],
        }],
    })
    assert updated.status_code == 200
    blocked_item = client.post(f"/api/outward/{invoice_id}/restore")
    assert blocked_item.status_code == 409
    assert "item no longer has enough" in blocked_item.json()["detail"]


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


def test_legal_entity_bank_details_are_saved_updated_and_snapshotted(api_client) -> None:
    client, _user, _factory, party, item = api_client

    invalid_ifsc = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Invalid IFSC Entity",
            "pan": "ABCDE1234F",
            "entity_type": "PROPRIETORSHIP",
            "bank_ifsc": "bad-ifsc",
        },
    )
    assert invalid_ifsc.status_code == 422
    assert "IFSC" in str(invalid_ifsc.json()["detail"])

    created = client.post(
        "/api/legal-entities",
        json={
            "legal_name": "Kankai Textiles",
            "pan": "ABCDE1234F",
            "entity_type": "PRIVATE_LIMITED_COMPANY",
            "bank_account_holder": " Kankai Textiles ",
            "bank_name": " State Bank of India ",
            "bank_branch": " Surat Main ",
            "bank_account_number": " 123456789012 ",
            "bank_ifsc": " sbin0001234 ",
        },
    )
    assert created.status_code == 201
    entity = created.json()
    assert entity["bank_account_holder"] == "Kankai Textiles"
    assert entity["bank_name"] == "State Bank of India"
    assert entity["bank_branch"] == "Surat Main"
    assert entity["bank_account_number"] == "123456789012"
    assert entity["bank_ifsc"] == "SBIN0001234"

    invoice = client.post(
        "/api/outward",
        json={
            "document_type": "SUPPLIER_INVOICE",
            "entity_id": entity["id"],
            "party_id": str(party.id),
            "document_date": "2026-12-25",
            "lines": [
                {
                    "item_id": str(item.id),
                    "quantity": 1,
                    "unit_rate": "100.00",
                    "tax_rate": "5.00",
                }
            ],
        },
    )
    assert invoice.status_code == 201
    invoice_body = invoice.json()
    assert invoice_body["entity_bank_account_holder"] == "Kankai Textiles"
    assert invoice_body["entity_bank_name"] == "State Bank of India"
    assert invoice_body["entity_bank_branch"] == "Surat Main"
    assert invoice_body["entity_bank_account_number"] == "123456789012"
    assert invoice_body["entity_bank_ifsc"] == "SBIN0001234"
    assert invoice_body["deleted_at"] is None

    updated = client.patch(
        f"/api/legal-entities/{entity['id']}",
        json={
            "legal_name": "Kankai Textiles",
            "pan": "ABCDE1234F",
            "entity_type": "PRIVATE_LIMITED_COMPANY",
            "bank_account_holder": "Kankai Textiles Pvt Ltd",
            "bank_name": "HDFC Bank",
            "bank_branch": "Ring Road",
            "bank_account_number": "999988887777",
            "bank_ifsc": "hdfc0004321",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["bank_name"] == "HDFC Bank"
    assert updated.json()["bank_ifsc"] == "HDFC0004321"

    saved_invoice = client.get("/api/outward").json()[0]
    assert saved_invoice["entity_bank_name"] == "State Bank of India"
    assert saved_invoice["entity_bank_account_number"] == "123456789012"
    assert saved_invoice["entity_bank_ifsc"] == "SBIN0001234"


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


def test_admin_can_delete_unused_factory_but_not_one_used_by_receipts(api_client) -> None:
    client, _user, factory, party, item = api_client
    unused = client.post("/api/factories", json={"name": "Unused"}).json()
    assert client.delete(f"/api/factories/{unused['id']}").status_code == 204
    assert client.delete(f"/api/factories/{unused['id']}").status_code == 404

    receipt = client.post("/api/receipts", json={
        "factory_id": str(factory.id),
        "party_id": str(party.id),
        "receipt_date": "2026-12-18",
        "lr_number": "LR-001",
        "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
    })
    assert receipt.status_code == 201
    response = client.delete(f"/api/factories/{factory.id}")
    assert response.status_code == 409
    assert "Deactivate" in response.json()["detail"]
    assert client.get("/api/receipts").json()[0]["factory_id"] == str(factory.id)


def test_inactive_factory_remains_on_existing_receipts_but_not_new_ones(api_client) -> None:
    client, _user, factory, party, item = api_client
    payload = {
        "factory_id": str(factory.id),
        "party_id": str(party.id),
        "receipt_date": "2026-12-18",
        "lr_number": "LR-001",
        "lines": [{"item_id": str(item.id), "bale_number": "100", "quantity_received": 8}],
    }
    receipt = client.post("/api/receipts", json=payload)
    assert receipt.status_code == 201
    factory_id = str(factory.id)
    assert client.patch(f"/api/factories/{factory_id}/status", json={"is_active": False}).json()["is_active"] is False
    assert client.get("/api/factories").json() == []
    assert client.get("/api/factories?include_inactive=true").json()[0]["is_active"] is False
    assert client.post("/api/receipts", json=payload).status_code == 404

    payload["lr_number"] = "LR-UPDATED"
    assert client.put(f"/api/receipts/{receipt.json()['id']}", json=payload).status_code == 200
    other_factory = client.post("/api/factories", json={"name": "Other"}).json()
    other_receipt = client.post("/api/receipts", json={**payload, "factory_id": other_factory["id"]})
    assert other_receipt.status_code == 201
    assert client.put(f"/api/receipts/{other_receipt.json()['id']}", json=payload).status_code == 404
    assert client.patch(f"/api/factories/{factory_id}/status", json={"is_active": True}).json()["is_active"] is True
    assert len(client.get("/api/factories").json()) == 2


def test_factory_delete_and_status_require_admin_and_own_organisation(api_client) -> None:
    client, user, factory, _party, _item = api_client
    user.role = "staff"
    assert client.patch(f"/api/factories/{factory.id}/status", json={"is_active": False}).status_code == 403
    assert client.delete(f"/api/factories/{factory.id}").status_code == 403
    user.role = "admin"
    original_org = user.organisation_id
    user.organisation_id = UUID("00000000-0000-0000-0000-000000000001")
    try:
        assert client.patch(f"/api/factories/{factory.id}/status", json={"is_active": False}).status_code == 404
        assert client.delete(f"/api/factories/{factory.id}").status_code == 404
    finally:
        user.organisation_id = original_org


@pytest.mark.parametrize(
    ("path", "payload"),
    [
        ("/parties", {"name": "Unused party"}),
        ("/brokers", {"name": "Unused broker"}),
        ("/legal-entities", {"legal_name": "Unused entity", "pan": "ABCDE1234F", "entity_type": "COMPANY"}),
        ("/item-categories", {"name": "Unused category"}),
        ("/items", {"name": "Unused item"}),
    ],
)
def test_master_management_requires_admin_and_own_organisation(api_client, path, payload) -> None:
    client, user, _factory, _party, item = api_client
    if path == "/items":
        payload = {**payload, "category_id": str(item.category_id)}
    response = client.post(f"/api{path}", json=payload)
    assert response.status_code == 201
    record_id = response.json()["id"]
    status_path = f"/api{path}/{record_id}/status"
    delete_path = f"/api{path}/{record_id}"

    user.role = "staff"
    assert client.patch(status_path, json={"is_active": False}).status_code == 403
    assert client.delete(delete_path).status_code == 403
    user.role = "admin"
    organisation_id = user.organisation_id
    user.organisation_id = UUID("00000000-0000-0000-0000-000000000001")
    try:
        assert client.patch(status_path, json={"is_active": False}).status_code == 404
        assert client.delete(delete_path).status_code == 404
    finally:
        user.organisation_id = organisation_id

    deactivated = client.patch(status_path, json={"is_active": False})
    assert deactivated.status_code == 200
    assert deactivated.json().get("is_active", deactivated.json().get("status")) in (False, "INACTIVE")
    all_records = client.get(f"/api{path}?include_inactive=true").json()
    assert any(record["id"] == record_id for record in all_records)
    if path != "/legal-entities":
        assert all(record["id"] != record_id for record in client.get(f"/api{path}").json())
    reactivated = client.patch(status_path, json={"is_active": True})
    assert reactivated.status_code == 200
    assert reactivated.json().get("is_active", reactivated.json().get("status")) in (True, "ACTIVE")
    assert client.delete(delete_path).status_code == 204
    assert client.delete(delete_path).status_code == 404


def test_inactive_party_and_item_preserve_receipts_but_require_reactivation_for_new_work(api_client) -> None:
    client, _user, factory, party, item = api_client
    payload = {
        "factory_id": str(factory.id),
        "party_id": str(party.id),
        "receipt_date": "2026-12-18",
        "lr_number": "LR-001",
        "lines": [{
            "item_id": str(item.id), "bale_number": "100", "quantity_received": 8,
            "item_details": [{"item_id": str(item.id), "quantity": 8}],
        }],
    }
    receipt = client.post("/api/receipts", json=payload)
    assert receipt.status_code == 201
    assert client.delete(f"/api/parties/{party.id}").status_code == 409
    assert client.delete(f"/api/items/{item.id}").status_code == 409
    assert client.patch(f"/api/parties/{party.id}/status", json={"is_active": False}).status_code == 200
    assert client.patch(f"/api/items/{item.id}/status", json={"is_active": False}).status_code == 200
    assert client.get("/api/receipts").json()[0]["lines"][0]["item_details"][0]["item_name"] == item.name
    assert client.post("/api/receipts", json=payload).status_code == 404
    assert client.put(f"/api/receipts/{receipt.json()['id']}", json={**payload, "lr_number": "LR-CORRECTED"}).status_code == 200
    assert client.put(f"/api/parties/{party.id}/item-rates/{item.id}", json={
        "agreed_rate": "100.00", "effective_from": "2026-12-18",
    }).status_code == 409
    assert client.patch(f"/api/parties/{party.id}/status", json={"is_active": True}).status_code == 200
    assert client.post("/api/receipts", json={**payload, "lr_number": "LR-002"}).status_code == 422
    assert client.patch(f"/api/items/{item.id}/status", json={"is_active": True}).status_code == 200
    assert client.post("/api/receipts", json={**payload, "lr_number": "LR-002"}).status_code == 201


def test_category_edit_and_status_preserve_existing_items(api_client) -> None:
    client, _user, _factory, _party, item = api_client
    category_id = str(item.category_id)
    assert client.delete(f"/api/item-categories/{category_id}").status_code == 409
    assert client.patch(f"/api/item-categories/{category_id}", json={"name": "Fabric"}).status_code == 200
    assert client.get("/api/items").json()[0]["category"] == "Fabric"
    assert client.patch(f"/api/item-categories/{category_id}/status", json={"is_active": False}).status_code == 200
    assert client.post("/api/items", json={"name": "New", "category_id": category_id}).status_code == 422
    assert client.patch(f"/api/items/{item.id}", json={
        "name": item.name, "category_id": category_id, "base_uom": "PCS",
    }).status_code == 200


def test_broker_payment_and_referenced_entity_require_reactivation(api_client) -> None:
    client, _user, _factory, party, item = api_client
    broker = client.post("/api/brokers", json={"name": "Broker"}).json()
    payment = {"entry_date": "2026-12-18", "amount": "50.00"}
    assert client.post(f"/api/brokers/{broker['id']}/payments", json=payment).status_code == 201
    assert client.delete(f"/api/brokers/{broker['id']}").status_code == 409
    assert client.patch(f"/api/brokers/{broker['id']}/status", json={"is_active": False}).status_code == 200
    assert client.get(f"/api/brokers/{broker['id']}/ledger").status_code == 200
    assert client.post(f"/api/brokers/{broker['id']}/payments", json=payment).status_code == 409
    assert client.patch(f"/api/brokers/{broker['id']}/status", json={"is_active": True}).status_code == 200
    assert client.post(f"/api/brokers/{broker['id']}/payments", json=payment).status_code == 201

    entity = client.post("/api/legal-entities", json={
        "legal_name": "Entity", "pan": "ABCDE1234F", "entity_type": "COMPANY",
    }).json()
    invoice = client.post("/api/outward", json={
        "document_type": "SUPPLIER_INVOICE", "entity_id": entity["id"], "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [{"item_id": str(item.id), "quantity": 2, "unit_rate": "100.00", "tax_rate": "5.00"}],
    })
    assert invoice.status_code == 201
    assert client.delete(f"/api/legal-entities/{entity['id']}").status_code == 409
    assert client.patch(f"/api/legal-entities/{entity['id']}/status", json={"is_active": False}).status_code == 200
    assert client.delete(f"/api/outward/{invoice.json()['id']}").status_code == 200
    assert client.post(f"/api/outward/{invoice.json()['id']}/restore").status_code == 409
    assert client.patch(f"/api/legal-entities/{entity['id']}/status", json={"is_active": True}).status_code == 200
    assert client.post(f"/api/outward/{invoice.json()['id']}/restore").status_code == 200


def test_inactive_item_blocks_dispatch_and_document_restoration(api_client) -> None:
    client, _user, factory, party, item = api_client
    entity = client.post("/api/legal-entities", json={
        "legal_name": "Entity", "pan": "ABCDE1234F", "entity_type": "COMPANY",
    }).json()
    receipt = client.post("/api/receipts", json={
        "factory_id": str(factory.id), "party_id": str(party.id),
        "receipt_date": "2026-12-18", "lr_number": "LR-001",
        "lines": [{
            "item_id": None, "bale_number": "100", "quantity_received": 2,
            "item_details": [{"item_id": str(item.id), "quantity": 2}],
        }],
    })
    assert receipt.status_code == 201
    invoice = client.post("/api/outward", json={
        "document_type": "SUPPLIER_INVOICE", "entity_id": entity["id"], "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [{"item_id": str(item.id), "quantity": 1, "unit_rate": "100", "tax_rate": "0"}],
    })
    assert invoice.status_code == 201
    assert client.delete(f"/api/outward/{invoice.json()['id']}").status_code == 200
    assert client.patch(f"/api/items/{item.id}/status", json={"is_active": False}).status_code == 200
    challan = {
        "document_type": "DELIVERY_CHALLAN", "entity_id": entity["id"], "party_id": str(party.id),
        "document_date": "2026-12-19",
        "lines": [{"receipt_line_id": receipt.json()["lines"][0]["id"], "quantity": 1}],
    }
    assert client.post("/api/outward", json=challan).status_code == 422
    assert client.post(f"/api/outward/{invoice.json()['id']}/restore").status_code == 409
    assert client.patch(f"/api/items/{item.id}/status", json={"is_active": True}).status_code == 200
    dispatched = client.post("/api/outward", json=challan)
    assert dispatched.status_code == 201
    assert client.post(f"/api/outward/{invoice.json()['id']}/restore").status_code == 200
    assert client.delete(f"/api/outward/{dispatched.json()['id']}").status_code == 200
    assert client.patch(f"/api/items/{item.id}/status", json={"is_active": False}).status_code == 200
    assert client.post(f"/api/outward/{dispatched.json()['id']}/restore").status_code == 409
    assert client.patch(f"/api/items/{item.id}/status", json={"is_active": True}).status_code == 200
    assert client.post(f"/api/outward/{dispatched.json()['id']}/restore").status_code == 200


def test_party_paid_broker_with_document_cannot_be_deleted(api_client) -> None:
    client, _user, _factory, party, item = api_client
    broker = client.post("/api/brokers", json={"name": "Broker"}).json()
    entity = client.post("/api/legal-entities", json={
        "legal_name": "Entity", "pan": "ABCDE1234F", "entity_type": "COMPANY",
    }).json()
    invoice = client.post("/api/outward", json={
        "document_type": "SUPPLIER_INVOICE", "entity_id": entity["id"], "party_id": str(party.id),
        "document_date": "2026-12-19", "add_brokerage": True,
        "broker_id": broker["id"], "brokerage_payer": "PARTY", "brokerage_rate": 2,
        "lines": [{"item_id": str(item.id), "quantity": 1, "unit_rate": "100", "tax_rate": "0"}],
    })
    assert invoice.status_code == 201
    assert client.delete(f"/api/brokers/{broker['id']}").status_code == 409
    assert client.get(f"/api/brokers/{broker['id']}/ledger").status_code == 200
