"""Optional party, LR date, program allocation, and default program rates."""

from test_receipt_order_workflow import api_client  # noqa: F401


def inward(factory, **overrides) -> dict:
    return {
        "factory_id": str(factory.id),
        "receipt_date": "2026-12-27",
        "lr_number": "LR-1",
        "lr_date": "2026-12-26",
        "total_item_quantity": 250,
        "lines": [{"bale_number": "303, 304", "quantity_received": 2}],
        **overrides,
    }


def allocated(*rows) -> list[dict]:
    return [{
        "bale_number": "303",
        "quantity_received": 1,
        "item_details": [{"item_id": str(item_id), "quantity": quantity} for item_id, quantity in rows],
    }]


def add_program(client, item, name: str, default_rate: str | None = None) -> str:
    response = client.post("/api/items", json={
        "name": name, "category_id": str(item.category_id), "default_rate": default_rate,
    })
    assert response.status_code == 201
    return response.json()["id"]


def test_inward_saves_without_party_or_allocation(api_client) -> None:  # noqa: F811
    client, _user, factory, _party, _item = api_client

    response = client.post("/api/receipts", json=inward(factory, saree_description="  Silk  "))

    assert response.status_code == 201
    body = response.json()
    assert body["party_id"] is None
    assert body["lr_date"] == "2026-12-26"
    assert body["saree_description"] == "Silk"
    assert body["total_item_quantity"] == 250
    assert body["lines"][0]["quantity_received"] == 2
    assert body["lines"][0]["item_details"] == []
    assert client.get("/api/outward/stock").json() == []


def test_partial_allocation_can_be_completed_later_and_cannot_exceed_received(api_client) -> None:  # noqa: F811
    client, _user, factory, party, item = api_client
    hakoba = add_program(client, item, "Hakoba")
    payload = inward(factory, party_id=str(party.id), lines=allocated((hakoba, 100), (item.id, 120)))

    created = client.post("/api/receipts", json=payload)
    assert created.status_code == 201
    assert created.json()["total_item_quantity"] == 250
    assert sum(row["quantity"] for row in created.json()["lines"][0]["item_details"]) == 220

    url = f"/api/receipts/{created.json()['id']}"
    payload["lines"] = allocated((hakoba, 130), (item.id, 120))
    assert client.put(url, json=payload).status_code == 200

    payload["lines"] = allocated((hakoba, 131), (item.id, 120))
    exceeded = client.put(url, json=payload)
    assert exceeded.status_code == 422
    assert "cannot exceed" in exceeded.text
    assert client.post("/api/receipts", json=payload).status_code == 422


def test_update_without_new_fields_keeps_them(api_client) -> None:  # noqa: F811
    client, _user, factory, _party, _item = api_client
    payload = inward(factory, saree_description="Silk")
    receipt_id = client.post("/api/receipts", json=payload).json()["id"]
    del payload["lr_date"], payload["saree_description"]

    updated = client.put(f"/api/receipts/{receipt_id}", json=payload)

    assert updated.status_code == 200
    assert updated.json()["lr_date"] == "2026-12-26"
    assert updated.json()["saree_description"] == "Silk"


def test_default_rate_billing_keeps_history_and_creates_no_party_override(api_client) -> None:  # noqa: F811
    client, _user, factory, party, item = api_client
    hakoba = add_program(client, item, "Hakoba", "40.00")
    entity = client.post("/api/legal-entities", json={
        "legal_name": "Entity", "pan": "ABCDE1234F", "entity_type": "FIRM",
    }).json()
    receipt = client.post("/api/receipts", json=inward(
        factory, party_id=str(party.id), lines=allocated((hakoba, 100)),
    )).json()

    def bill(rate: str) -> dict:
        response = client.post("/api/outward/paired", json={
            "entity_id": entity["id"],
            "party_id": str(party.id),
            "document_date": "2026-12-27",
            "lines": [{
                "item_id": hakoba, "receipt_line_id": receipt["lines"][0]["id"],
                "quantity": 10, "unit_rate": rate,
            }],
        })
        assert response.status_code == 201
        return response.json()["invoice"]

    bill("40.00")
    assert client.get("/api/party-item-rates").json() == []

    client.patch(f"/api/items/{hakoba}", json={
        "name": "Hakoba", "category_id": str(item.category_id), "default_rate": "55.00",
    })
    invoices = [doc for doc in client.get("/api/outward").json() if doc["document_type"] == "SUPPLIER_INVOICE"]
    assert invoices[0]["lines"][0]["unit_rate"] == "40.00"

    bill("50.00")
    assert client.get("/api/party-item-rates").json()[0]["agreed_rate"] == "50.00"

    update = inward(factory, party_id=str(party.id), lines=allocated((hakoba, 19)))
    rejected = client.put(f"/api/receipts/{receipt['id']}", json=update)
    assert rejected.status_code == 422
    assert "already dispatched" in rejected.text
