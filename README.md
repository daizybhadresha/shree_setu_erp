# Shree Setu Inward

## Application

Shree Setu Inward is a small, organisation-scoped Angular application for
recording inward receipts, bale/parcel quantities, LR numbers, and challan
details.

The backend API supports organisation-scoped authentication, so the sign-in screen requires the organisation slug, administrator email, and password created during backend bootstrap.

## Run locally

Start PostgreSQL locally (create the container once, then use `docker start` for later runs):

```sh
docker run -d --name shree-setu-postgres \
  -e POSTGRES_USER=shree_setu \
  -e POSTGRES_PASSWORD=change-me \
  -e POSTGRES_DB=shree_setu \
  -p 5432:5432 \
  postgres:16-alpine
```

If the container already exists, start it with:

```sh
docker start shree-setu-postgres
```

Then configure and start the backend:

```sh
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
# Update .env with APP_ENV, database, JWT secret, and CORS origin.
# Add ORG_NAME, ORG_SLUG, ADMIN_EMAIL, ADMIN_NAME, and ADMIN_PASSWORD for bootstrap only.
alembic upgrade head
python -m app.bootstrap
# Remove ADMIN_PASSWORD from .env after bootstrap.
uvicorn app.main:app --reload
```

Start the frontend in a second terminal:

```sh
cd frontend
npm install
npm start
```

Open `http://localhost:4200`. Development mode uses `http://localhost:8000/api`; production uses the same-origin `/api` path and expects a reverse proxy to forward it to the backend.

## Tests

See the [database schema guide](docs/database-schema.md) for the current tables,
field descriptions, constraints, and ER diagram.

Run frontend checks from `frontend/`:

```sh
npm run build
npm test -- --watch=false
```

Run backend tests from `backend/` after configuring the environment:

```sh
pytest
```

## Production

See [the production deployment guide](docs/production-deployment.md) for Docker Compose deployment, tenant onboarding, TLS, migrations, and backup/restore requirements. The application requires an initial database migration before first startup.