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
`20261026000100_payment_reference_sequence_floor.sql`, using the project's
normal migration pipeline. Do not run the owner bootstrap in production:

```powershell
$env:OWNER_BOOTSTRAP_ENABLED = "false"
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

The container listens on port `3000`, runs as an unprivileged user, has a
read-only filesystem with a temporary `/tmp`, drops Linux capabilities, and
does not execute the development owner bootstrap hook. Put it behind an HTTPS
reverse proxy and set `APP_ORIGIN`, `APP_BASE_URL`, and
`PAYMENT_RETURN_ORIGIN` to that canonical origin. Configure payOS to send its
webhook to:

```text
https://<canonical-host>/api/webhooks/payments/payos
```

Keep `.env.production` outside version control and never pass service-role,
payOS, encryption, or reconciliation secrets as `NEXT_PUBLIC_*` variables.
