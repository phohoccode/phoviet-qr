# SYSTEM FIX 01 — Environment and Scheduler Runbook

This is an operator runbook. The commands that inspect DB/cron below are read-only diagnostics and must be run only after the target is proven to be a dedicated local or staging fixture. They were **not run** against the current remote configuration.

## Current classification

| Item | Current evidence | Status | Safe action now |
|---|---|---|---|
| Git | HEAD `fb7a346e6ed4146c53091854bb15d14138b488e2`; fix files uncommitted | Known | Preserve working tree; review diff |
| Supabase CLI local profile | API/DB endpoints are loopback; dedicated fixture was started for tests and then stopped | Local target verified, currently stopped | Start only with `npm run supabase:start` for approved local tests |
| Application env | `.env.local` has a non-loopback Supabase URL and server/payment variables; values redacted | Remote target class unknown | Do not use for DB/RPC/migration/cron |
| Linked project | Ref suffix `…gtnk`, project name class `phoviet-qr` | Identity visible, environment unknown | Verify owner-approved staging/production classification |
| Migration state | Repository contains migrations through `20261025000100_menu_variants.sql`; local catalog reported 27 versions and seven DB-only versions `20261025000200`–`00700` | Local/source drift; remote version unknown | Reconcile migration artifacts or use a fresh DB from the reviewed tree; do not reset |
| Payment worker | GET route and Vercel schedule are source-ready | Installed/running unknown | Verify deployment/cron logs |
| Realtime publisher | pg_cron operations script and publisher SQL are source-ready | Installed/running/flag unknown | Run diagnostics, then smoke test |
| Realtime flag | Source default is disabled; local read-only catalog reported `owner_enabled=false` | Local known false; remote unknown | Keep both flags false |

## Target preflight

1. Confirm the deployment URL, Supabase host, project ref and environment owner from the deployment console. Compare the host class with the intended local/staging target. Do not print a service key, DB URL credential, cookie, bearer token or provider key.
2. Confirm `NEXT_PUBLIC_SUPABASE_URL` is the intended project and that `supabase status` loopback endpoints refer to the same local fixture if local work is intended. A linked project can be remote while local services are stopped.
3. Set `OWNER_BOOTSTRAP_ENABLED=false` unless a separately approved local bootstrap is required. Do not invoke `npm run dev`/`npm run start` against a remote target with bootstrap enabled.
4. Run the read-only diagnostics file only on the classified target:

   ```powershell
   # Review the file before execution; it contains SELECT checks only.
   Get-Content supabase/diagnostics/system_fix_01_ops_readonly.sql
   # Execute through the approved read-only DB channel, never by guessing DATABASE_URL.
   ```

5. Record a redacted matrix: project-ref suffix, host class, migration max version, current role, pg_cron version, job names/cadences, job run status, `owner_enabled`, payment inbox age/counts, outbox age/counts and whether catalog access was authorized.

## Scheduler ownership

| Responsibility | Owner | Schedule | Auth/guard | Disable/rollback |
|---|---|---|---|---|
| Payment reconcile/expiry/provision/recovery | Vercel Cron **or** approved external scheduler, exactly one | `* * * * *` UTC for Vercel Pro/Enterprise | GET `/api/internal/payments/reconcile`, `CRON_SECRET` Bearer | Disable Vercel schedule or external job; keep manual POST available |
| Manual payment maintenance | Operator | On demand | POST same path, `PAYMENT_RECONCILE_SECRET` Bearer | Rotate secret; no schedule |
| Realtime publish | Supabase pg_cron | `1 second` | DB function ACL + `owner_enabled` false until approved | `cron.alter_job(jobid, active:=false)` for the named job |
| Realtime archive | Supabase pg_cron | `* * * * *` | Same DB owner | Disable named job; preserve archive/data |
| Cron run-log cleanup | Supabase pg_cron | `15 * * * *` | Same DB owner | Disable named job; do not touch other applications |
| Menu image cleanup | Existing Vercel Cron | `0 3 * * *` UTC | GET uses `CRON_SECRET`; manual POST uses payment secret | Disable named Vercel cron; retry cleanup later |

There must be one effective owner for payment reconciliation. Do not add a second HTTP cron, pg_cron HTTP request, queue worker or in-process loop for the same responsibility. Realtime publication is a separate responsibility and remains DB-owned.

## Vercel deployment path

The repository now contains:

```json
{
  "path": "/api/internal/payments/reconcile",
  "schedule": "* * * * *"
}
```

Vercel sends `CRON_SECRET` as a Bearer Authorization header to cron routes. The route requires at least 32 characters and rejects missing/wrong headers before invoking reconciliation. Cron jobs run against production deployments; preview deployments do not prove scheduler operation. The schedule is UTC.

The current Vercel plan is unknown. The official Vercel usage table says Hobby is limited to once-daily schedules, while Pro and Enterprise support once-per-minute schedules. If the project is Hobby, do not deploy this per-minute entry expecting it to work. Choose one of:

- upgrade the Vercel project to a plan that supports the required cadence; or
- use one approved external scheduler that stores `CRON_SECRET` in its secret manager and makes an authenticated GET once per minute.

The external scheduler must not put the secret in a URL or log body, and it must be the only payment reconcile owner. Vercel docs: [Cron usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing) and [Cron management/authentication](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

## Installation sequence — not executed in this fix

1. Classify the target and verify the migration chain contains the outbox/publisher objects.
2. Run `system_fix_01_ops_readonly.sql`; save only redacted counts/statuses.
3. Confirm no existing job owns payment reconciliation. If another owner exists, disable or retire it through its documented control plane before enabling this one.
4. Configure `CRON_SECRET` and `PAYMENT_RECONCILE_SECRET` in the server/deployment secret store. Rotate each independently; redeploy after rotation. Never commit values.
5. Deploy the code/config to the intended production deployment. Confirm the Vercel Cron entry appears in the dashboard and inspect its invocation logs.
6. On the verified main database, review then run `supabase/operations/realtime_scheduler.sql`. The script creates/updates only its three named jobs and fails closed if ownership, activation or cadence does not match. It does not remove unknown jobs.
7. Keep `OWNER_REALTIME_ENABLED=false` and `realtime_delivery_config.owner_enabled=false`. Run private-channel owner A/B, reconnect, JWT expiry and polling fallback smoke tests.
8. Only an authorized operator may enable both flags together after the smoke tests. Record the approver, timestamp and target.

## Diagnostics and health criteria

Monitor without logging payloads or credentials:

- Payment response: `checked`, `retried`, `failedEvents`, `failedIntents`, `pickup.checked`, `pickup.issued`.
- DB diagnostics: oldest pending inbox age, inbox retry/error counts, oldest pending intent age, succeeded/exception recent counts.
- Realtime function: `public.realtime_delivery_health()` for `pending`, `failed`, `oldestPendingSeconds`, `published`, `skipped`, `archived`.
- pg_cron: exactly one row for each owned job and recent `cron.job_run_details` success; no duplicate payment owner.
- HTTP: 401 for missing/wrong Cron bearer, 200 only for the configured secret, no redirect/cache response, bounded duration.

Alert when payment inbox or outbox age crosses the approved business SLA, when failed counts rise, when a job disappears/inactivates, or when a scheduler response is 401/5xx. Keep a runbook correlation ID, status and duration only.

## Safe disable and rollback

- Vercel: disable the named payment cron in the project control plane or remove the schedule in a reviewed deployment. Do not delete payment/order/receipt data.
- pg_cron: after verifying job IDs from diagnostics, disable only `qr-realtime-publish`, `qr-realtime-archive` or `qr-realtime-runlog-cleanup` with the approved named-job control. Do not unschedule an unknown application job.
- Runtime flags: set `OWNER_REALTIME_ENABLED=false` and DB `owner_enabled=false` through the approved deployment/DB change process. Polling remains the fallback.
- Secrets: rotate `CRON_SECRET` or `PAYMENT_RECONCILE_SECRET`, redeploy/restart the owning scheduler and verify 401/200 behavior with synthetic requests.
- Code: revert the source/config commit as a normal code rollback. Do not roll back financial/receipt schema by deleting history; use a reviewed forward migration if a later schema change is required.
