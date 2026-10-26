# Existing VPS Nginx integration report

## Result

Source integration is ready for operator review. Live rollout is **pending**: the real Phở Việt domain, Supabase gateway/domain, CodeMarket Nginx network, config mount/image ownership, TLS mechanism, and VPS validation have not been supplied or verified.

## Changed files

- `compose.production.yaml` — attaches `app` to the external `shared-proxy` network with stable alias `phoviet-app`; preserves the default network, localhost port binding, build arguments, environment, hardening, and restart policy.
- `nginx/phoviet.conf.example` — HTTP-only dedicated vhost fragment for the existing CodeMarket Nginx proxy.
- `docs/DEPLOY_NGINX_EXISTING_VPS.md` — discovery, network, DNS/TLS, validation, backup, and rollback runbook with explicit unknown placeholders.

No CodeMarket files, DNS records, certificates, live Nginx process, Supabase database, or VPS state were changed.

## Audit findings

- The production app is a Next standalone server on port 3000; `/api/health` is available for health checks.
- PayOS webhook route: `/api/webhooks/payments/payos`.
- Menu image upload limit is 5 MiB plus multipart overhead; the vhost allows 6 MiB.
- Guest voice events use JSON polling. Owner Realtime uses a direct Supabase channel; this app vhost does not require blanket WebSocket upgrade headers.
- A proxy container cannot use the host's `127.0.0.1` binding as its upstream, so the shared Docker network and `phoviet-app` alias are required.
- Supabase production/self-hosted gateway details were not verifiable from this repository; no upstream or certificate path was invented.

## Commands run and results

- Read the supplied deployment brief and inspected `Dockerfile`, `compose.production.yaml`, `.env.example`, `next.config.ts`, API routes, and package scripts.
- `docker compose version` → Docker Compose v5.0.0-desktop.1.
- `docker context show` → `desktop-linux`.
- `Get-Command nginx` → no local Nginx binary was available, so local Nginx syntax validation is pending for the VPS.
- Offline validation used dummy `NEXT_PUBLIC_SUPABASE_URL=https://supabase.example.com`, `APP_BASE_URL=https://phoviet.example.com`, `SHARED_PROXY_NETWORK=shared-proxy`, and `APP_PORT=3000`; `docker compose ... config -q` passed. JSON inspection confirmed the localhost app binding, `phoviet-app` alias, and no 80/443 publishing without printing rendered secrets.

## Operator checklist

1. Run the read-only discovery commands in `docs/DEPLOY_NGINX_EXISTING_VPS.md`.
2. Confirm or create the external shared network and make the CodeMarket Nginx service join it persistently in the CodeMarket deployment repository.
3. Start/recreate only the Phở Việt app with production values and verify `http://phoviet-app:3000/api/health` from the proxy network.
4. Add the vhost through the verified CodeMarket bind mount or image build, then run `nginx -t`.
5. Complete DNS and the existing TLS/certificate workflow, set exact HTTPS origins, and test HTTP Host routing plus HTTPS health.
6. Gracefully reload the existing Nginx and record logs/results. Roll back only the new vhost or Phở Việt network attachment if required.

