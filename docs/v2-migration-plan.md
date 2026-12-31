# Shree Setu V2 migration plan

## Baseline

- Source: `v1` branch.
- Frontend: Angular; retain initially to avoid coupling a UI rewrite to the API/DB migration.
- Backend: FastAPI + SQLAlchemy + Alembic -> Node.js + TypeScript + Express + Prisma.
- Database: PostgreSQL -> MySQL 8+.

## Migration sequence

1. Inventory every FastAPI route, dependency, schema, service, model, permission check and test.
2. Build a PostgreSQL-to-MySQL schema mapping from SQLAlchemy models, all Alembic revisions, the database schema guide and ER diagram.
3. Define API contract fixtures from V1 (paths, status codes, JSON shapes, validation and error behaviour).
4. Implement shared platform foundations: configuration, logging, request validation, error handling, database lifecycle, authentication and organisation scoping.
5. Migrate master data and organisation/legal entity/factory/billing/user access domains.
6. Migrate parties and supporting master data.
7. Migrate inward receipts, bales/parcels, inventory allocations and outward/challan workflows.
8. Add parity tests for each route and business rule; test concurrent numbering and transactional stock movements.
9. Prepare a one-time ETL/import path with row counts, checksums and reconciliation reports.
10. Cut over only after restore rehearsal, end-to-end tests and acceptance; keep V1 available for rollback.

## Important PostgreSQL -> MySQL checks

- UUID and identity/serial columns: choose stable compatible key representations and preserve existing IDs.
- Numeric precision: explicitly map monetary and quantity decimals; never convert business decimals to floating point.
- Case sensitivity/collation: preserve business-key uniqueness semantics.
- JSON, enums, timezone-aware timestamps and booleans: define explicit mappings.
- Partial/functional indexes, check constraints and deferrable constraints: verify MySQL support and replace carefully where needed.
- Foreign-key delete/update actions and nullable uniqueness require deliberate review.
- Review all raw SQL, PostgreSQL-specific operators, sequences and `RETURNING` usage.
- Preserve transaction boundaries for receipt creation, bale allocation, invoice/challan numbering and stock updates.

## Completion criteria

- Every V1 API route has a documented V2 implementation or an explicitly accepted exception.
- API contract tests pass for success, validation, authorization and error cases.
- Database schema constraints and representative records reconcile.
- Frontend smoke tests pass against V2 without unintended UI changes.
- Backup/restore, health checks, graceful shutdown and deployment are rehearsed.
