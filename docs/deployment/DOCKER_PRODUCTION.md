# Production Docker deployment

The application image runs the Next.js standalone server. Supabase remains an
external managed service; database migrations are applied separately before the
container is started.

## Build and run

Create a production-only environment file and fill every required value from
`.env.example`:

```powershell
Copy-Item .env.example .env.production
```

Apply the Supabase migrations first, including
`20261124000100_kds_bootstrap_identity.sql`, using the project's normal
migration pipeline. Startup runs the opt-in owner and KDS bootstrap tasks:

```powershell
supabase db push
docker compose --env-file .env.production -f compose.production.yaml build
docker compose --env-file .env.production -f compose.production.yaml up -d
```

The public Supabase URL is a build argument because Next.js evaluates the
`next/image` remote host allowlist during the build. All other secrets are
runtime-only environment variables. Check the image and liveness endpoint:

```powershell
docker compose --env-file .env.production -f compose.production.yaml ps
Invoke-WebRequest http://127.0.0.1:3000/api/health
```

To rerun provisioning on an existing VPS without resetting the database, use
the same image and runtime environment:

```powershell
docker compose --env-file .env.production -f compose.production.yaml run --rm --no-deps app node scripts/bootstrap-startup.mjs
docker compose --env-file .env.production -f compose.production.yaml up -d app
```

Verify the logs contain `kds.account_created` or `kds.account_already_exists`,
followed by `kds.provisioning_verified`. A `kds.bootstrap_failed` event means
provisioning did not complete.

The container listens on port `3000`, runs as an unprivileged user, has a
read-only filesystem with a temporary `/tmp`, drops Linux capabilities, and
runs both bootstrap tasks before starting Next.js. Put it behind an HTTPS
reverse proxy and set `APP_ORIGIN`, `APP_BASE_URL`, and
`PAYMENT_RETURN_ORIGIN` to that canonical origin. Configure payOS to send its
webhook to:

```text
https://<canonical-host>/api/webhooks/payments/payos
```

Keep `.env.production` outside version control and never pass service-role,
payOS, encryption, or reconciliation secrets as `NEXT_PUBLIC_*` variables.
