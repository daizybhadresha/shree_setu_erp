# Production deployment

The supported deployment shape is a shared multi-tenant application: one API and database serve multiple organizations, and every user signs in with an organization slug. The repository includes Docker images and a Compose file for a single-host deployment. For a public service, put the frontend behind an HTTPS load balancer or reverse proxy; Compose binds its HTTP port to loopback only.

## Provision infrastructure

1. Create a managed PostgreSQL database and a dedicated application database/user. Require TLS for database connections and enable automated backups with a documented restore procedure.
2. Provision a host or container platform with Docker Compose v2. Attach a TLS-terminating reverse proxy/load balancer to `127.0.0.1:8080`.
3. Configure the external hostname to forward HTTPS traffic to the frontend. The frontend proxy sends `/api` and health requests to the API service over the private Compose network.
4. Store deployment values in the platform's secret manager. Do not commit `.env` files or put the bootstrap administrator password in the long-running API environment.

Required deployment values:

| Variable | Requirement |
| --- | --- |
| `DATABASE_URL` | PostgreSQL URL with a non-placeholder password and `sslmode=verify-full` (or `require` when the provider cannot supply a trusted certificate). |
| `JWT_SECRET` | Random secret of at least 32 characters. Keep it stable across API replicas and protect it as a secret. |
| `JWT_EXPIRE_MINUTES` | Optional; defaults to 480, with a maximum of 1440. |
| `CORS_ORIGINS` | Comma-separated HTTPS browser origins. Do not use `*` or localhost in production. |

`APP_ENV=production` is set by the Compose services. The API refuses to start if its required settings are missing or production values are unsafe. Interactive API documentation is disabled in production.

## Deploy or upgrade

For a single-host deployment, create a root `.env` from `.env.example`, replace every placeholder, then run:

```sh
docker compose build
docker compose run --rm migrate
docker compose up -d
docker compose ps
```

The migration command is a separate one-shot job and must finish successfully before starting the API. Do not run `alembic upgrade head` from every API replica. Check `https://<your-host>/health/live` and `https://<your-host>/health/ready`; readiness checks the database connection.

## Onboard another enterprise

The shared application uses one organization row per enterprise. Run the bootstrap command once for each new tenant, supplying these values from a one-time secret/job environment: `ORG_NAME`, `ORG_SLUG`, `ADMIN_EMAIL`, `ADMIN_NAME`, and `ADMIN_PASSWORD`.

```sh
docker compose run --rm --no-deps \
  -e ORG_NAME -e ORG_SLUG -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PASSWORD \
  api python -m app.bootstrap
```

The script loads base settings from the API service and bootstrap values from process environment or a local `.env`. It creates the organization, initial administrator, and a default factory; it refuses an existing organization slug. Do not leave `ADMIN_PASSWORD` in the API service's persistent environment. Provide the organization slug and initial password to the administrator through a secure channel, then have them change the password through the organization's approved credential-management process.

Tenant data is scoped by the authenticated user's organization in API queries and database foreign keys. Before onboarding customers, verify tenant isolation against the deployed PostgreSQL service and use separate database instances if contractual isolation requires it.

## Backups and recovery

- Enable encrypted, automated PostgreSQL backups and point-in-time recovery with the database provider.
- Restrict backup access to the operations team and define a retention period that meets business and legal requirements.
- Perform a restore drill into a separate database before go-live and on a recurring schedule.
- After restoring, run migrations, verify `/health/ready`, verify tenant-scoped login and records, and record the recovery result.
- Keep database backups and application logs out of the web container. Define log retention and alert on failed readiness checks, repeated API errors, and backup failures.

The repository does not configure a cloud provider, TLS certificate, DNS, managed database, monitoring service, or backup policy. Those must be provisioned and tested in the chosen hosting environment.
