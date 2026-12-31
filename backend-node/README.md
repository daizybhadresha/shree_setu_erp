# Shree Setu API — Node.js / MySQL (V2)

This is the replacement backend for the V1 FastAPI/PostgreSQL service.
The Angular frontend remains in `../frontend` and is intentionally unchanged
during the backend migration.

## Stack

- Node.js + TypeScript
- Express 5
- Prisma ORM
- MySQL 8+
- Zod environment validation

## Local setup

1. Install Node.js 22 LTS and MySQL 8+.
2. Create a MySQL database and application user.
3. Copy `.env.example` to `.env` and set a strong `JWT_SECRET`.
4. Run:

```bash
npm install
npm run db:generate
npm run db:dev
npm run dev
```

The health endpoint is `GET /health`. The `/api` fallback intentionally
returns HTTP 501 until individual V1 endpoints have been migrated.

## Migration rules

- Do not change V1 or its PostgreSQL database as part of V2 work.
- Preserve API paths, request/response contracts, validation and business rules.
- Migrate schema constraints, indexes, uniqueness, soft-delete behaviour and
  transaction boundaries explicitly; do not rely on ORM defaults.
- Add each domain only with parity tests and a reversible data-migration plan.
- Never point this service at the V1 production database.


## Copy existing PostgreSQL data (one-time, opt-in)

The schema migrations create an empty MySQL schema. The V2 branch also includes
a one-shot importer for the current V1 tables. It preserves UUIDs, timestamps,
money/quantity values and password hashes, and verifies table row counts.

**Before running it:**

- Take and test a backup of the V1 PostgreSQL database.
- Provision a new, empty MySQL database and run `npm run db:migrate` first.
- Use a read-only PostgreSQL credential and a MySQL credential scoped only to
  the new target database.
- Never point the Node.js application at the V1 database.

Set these two variables in the shell (do not commit credentials):

```bash
export SOURCE_POSTGRES_URL='postgresql://readonly_user:password@host:5432/source_db?sslmode=require'
export TARGET_MYSQL_URL='mysql://migration_user:password@host:3306/shree_setu'
npm run db:migrate-data
```

The importer refuses to write into a non-empty target. If it fails part-way
through, discard and recreate the target database, rerun `npm run db:migrate`,
then retry the import. Do not retry against a partially imported database.
After a successful row-count check, reconcile representative business records
and rehearse backup/restore before any production cutover. V1 remains the
rollback system until acceptance is complete.
