# V1 API parity checklist — Node.js / MySQL branch

Source contract: FastAPI routes in `v1` (`backend/app/routers.py`).
Target implementation: Express 5 + TypeScript under `backend-node/src/routes`.
The Angular frontend and the V1 branch are left unchanged.

| V1 route | V2 route | Target module |
|---|---|---|
| POST /auth/login | POST /api/auth/login | auth |
| GET /auth/me | GET /api/auth/me | auth |
| GET /brokers | GET /api/brokers | master data |
| POST /brokers | POST /api/brokers | master data |
| PATCH /brokers/{broker_id} | PATCH /api/brokers/:broker_id | master data |
| PATCH /brokers/{broker_id}/status | PATCH /api/brokers/:broker_id/status | master data |
| DELETE /brokers/{broker_id} | DELETE /api/brokers/:broker_id | master data |
| GET /brokers/{broker_id}/ledger | GET /api/brokers/:broker_id/ledger | outward / ledger |
| POST /brokers/{broker_id}/payments | POST /api/brokers/:broker_id/payments | outward / ledger |
| GET /legal-entities | GET /api/legal-entities | master data |
| POST /legal-entities | POST /api/legal-entities | master data |
| PATCH /legal-entities/{entity_id} | PATCH /api/legal-entities/:entity_id | master data |
| PATCH /legal-entities/{entity_id}/status | PATCH /api/legal-entities/:entity_id/status | master data |
| DELETE /legal-entities/{entity_id} | DELETE /api/legal-entities/:entity_id | master data |
| GET /party-item-rates | GET /api/party-item-rates | master data |
| PUT /parties/{party_id}/item-rates/{item_id} | PUT /api/parties/:party_id/item-rates/:item_id | master data |
| GET /parties | GET /api/parties | master data |
| POST /parties | POST /api/parties | master data |
| PATCH /parties/{party_id} | PATCH /api/parties/:party_id | master data |
| PATCH /parties/{party_id}/status | PATCH /api/parties/:party_id/status | master data |
| DELETE /parties/{party_id} | DELETE /api/parties/:party_id | master data |
| GET /factories | GET /api/factories | master data |
| POST /factories | POST /api/factories | master data |
| PATCH /factories/{factory_id} | PATCH /api/factories/:factory_id | master data |
| PATCH /factories/{factory_id}/status | PATCH /api/factories/:factory_id/status | master data |
| DELETE /factories/{factory_id} | DELETE /api/factories/:factory_id | master data |
| GET /item-categories | GET /api/item-categories | master data |
| POST /item-categories | POST /api/item-categories | master data |
| PATCH /item-categories/{category_id} | PATCH /api/item-categories/:category_id | master data |
| PATCH /item-categories/{category_id}/status | PATCH /api/item-categories/:category_id/status | master data |
| DELETE /item-categories/{category_id} | DELETE /api/item-categories/:category_id | master data |
| GET /items | GET /api/items | master data |
| POST /items | POST /api/items | master data |
| PATCH /items/{item_id} | PATCH /api/items/:item_id | master data |
| PATCH /items/{item_id}/status | PATCH /api/items/:item_id/status | master data |
| DELETE /items/{item_id} | DELETE /api/items/:item_id | master data |
| GET /outward/stock | GET /api/outward/stock | outward |
| GET /outward | GET /api/outward | outward |
| GET /outward/deleted | GET /api/outward/deleted | outward |
| DELETE /outward/{document_id} | DELETE /api/outward/:document_id | outward |
| POST /outward/{document_id}/restore | POST /api/outward/:document_id/restore | outward |
| POST /outward | POST /api/outward | outward |
| POST /outward/paired | POST /api/outward/paired | outward |
| POST /receipts | POST /api/receipts | receipts |
| GET /receipts | GET /api/receipts | receipts |
| PUT /receipts/{receipt_id} | PUT /api/receipts/:receipt_id | receipts |
| DELETE /receipts/{receipt_id} | DELETE /api/receipts/:receipt_id | receipts |
| PATCH /receipts/{receipt_id}/challan | PATCH /api/receipts/:receipt_id/challan | receipts |

## Ported platform behaviour

- JWT HS256 signature, issuer, audience, subject, issue time and expiry checks match V1.
- Argon2 password hashes are verified in Node.js; V1 hashes do not need to be reset.
- Tenant scoping uses `organisation_id` on business queries.
- V1 role gates are retained for the administrative and inventory write operations.
- Monetary values use Prisma Decimal and MySQL DECIMAL columns; quantity columns use BIGINT.
- Receipt and document numbering is generated under row locks.
- Outward stock, invoice, challan, paired-document and broker-ledger updates use transactions.
- Soft-delete / restore keeps linked invoice and delivery-challan documents together.
- API response field names remain snake_case for the existing Angular client.

## Validation status

Route implementations and MySQL migrations are present in this branch. The CI
workflow runs Prisma validation, TypeScript typechecks (including the data
import utility), and a TypeScript build when GitHub Actions executes it. Before
production, run the workflow, add database-backed parity tests for every route,
perform a test data import, reconcile business totals and rehearse rollback.
This document is a coverage inventory, not a claim that production acceptance
testing has passed.
