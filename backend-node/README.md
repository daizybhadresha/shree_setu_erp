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
