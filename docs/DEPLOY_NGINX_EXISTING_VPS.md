# Deploy Phở Việt behind the existing CodeMarket Nginx

This runbook is staged for an operator with verified access and authorization for the production VPS. None of its live commands were executed during source preparation. It reuses the existing CodeMarket Nginx and does not add a second proxy or publish new ports 80/443. Network attachment, installation, DNS/TLS, and reload commands below are future operator actions.

## Known source-side facts

- `compose.production.yaml` keeps `127.0.0.1:${APP_PORT:-3000}:3000` and attaches `app` to the external network `${SHARED_PROXY_NETWORK:-shared-proxy}` with the alias `phoviet-app`.
- `nginx/phoviet.conf.example` is an HTTP-only vhost fragment. It proxies to `http://phoviet-app:3000`, forwards the original host/proxy headers, clears `Connection`, disables buffering, and allows 6 MiB uploads.
- `/api/health` is the container health endpoint. PayOS webhooks arrive at `/api/webhooks/payments/payos`.
- Guest voice events are JSON polling. Owner Realtime connects directly to Supabase; the app vhost must not force WebSocket upgrade on every request.

## 1. Read-only discovery on the VPS

Run these commands first and save their output. Substitute the real container names only after discovery; the names below are examples.

```sh
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
docker compose ls
docker network ls
docker inspect codemarket-production-nginx-1 --format '{{json .Mounts}}'
docker inspect codemarket-production-nginx-1 --format '{{json .NetworkSettings.Networks}}'
docker inspect codemarket-production-nginx-1 --format '{{json .Config.Labels}}'
docker inspect phoviet-qr-app-1 --format '{{json .NetworkSettings.Ports}}'
docker exec codemarket-production-nginx-1 nginx -T
ss -lntp
```

Confirm the existing CodeMarket Nginx owns host ports 80/443. Identify its bind-mounted config directory, included vhost directory, current TLS/certificate manager, and the Docker network it uses. Do not assume a container can reach a host binding at `127.0.0.1:3100`; use a shared Docker network instead.

Record the existing Compose project name from container labels (the supplied app name suggests `phoviet-qr`, but discovery must confirm it). Reuse that project with `-p`; starting a different project can create a duplicate app. Record baseline CodeMarket HTTP/HTTPS results so the same requests can be compared after reload. Keep `nginx -T` output private because existing configuration may contain credentials.

Unknown values that must be filled before deployment:

```text
PHOVIET_DOMAIN=<real Phở Việt HTTPS domain>
SUPABASE_DOMAIN=<real Supabase gateway domain, if separately deployed>
CODEMARKET_NGINX_CONFIG_MOUNT=<verified host bind mount or image-build location>
TLS_OWNER=<verified existing certificate/proxy mechanism>
SHARED_PROXY_NETWORK=<verified external network name; default source value is shared-proxy>
```

## 2. Create and verify the shared network

Run the following in Bash on the VPS from the Phở Việt repository only after discovery. Replace the quoted placeholders first; the guards deliberately stop if they remain. `APP_PORT=3100` matches the supplied deployment context; use the verified existing binding if it differs. The build args must be in the operator environment or `--env-file`; service `env_file` alone does not provide Compose interpolation values.

```sh
export PHOVIET_PROJECT='<existing Phở Việt Compose project name>'
export NGINX_CONTAINER='codemarket-production-nginx-1'
export SHARED_PROXY_NETWORK='shared-proxy'
export APP_PORT='3100'
case "$PHOVIET_PROJECT" in ''|*'<'*) echo 'Fill the project placeholder'; exit 1;; esac

# First inspect; if it is absent, explicitly create it and inspect again.
docker network inspect "$SHARED_PROXY_NETWORK"
# Run ONLY if discovery confirmed this network is absent:
# docker network create --driver bridge "$SHARED_PROXY_NETWORK"
```

Confirm this is the intended user-defined bridge network and the `phoviet-app` alias is not used by another deployment. Then build/start only Phở Việt (no CodeMarket commands):

```sh
docker compose -p "$PHOVIET_PROJECT" --env-file .env.production -f compose.production.yaml config -q && \
  docker compose -p "$PHOVIET_PROJECT" --env-file .env.production -f compose.production.yaml up -d --build --no-deps app
PHOVIET_APP_CONTAINER=$(docker compose -p "$PHOVIET_PROJECT" --env-file .env.production -f compose.production.yaml ps -q app)
test -n "$PHOVIET_APP_CONTAINER" || exit 1
docker inspect "$PHOVIET_APP_CONTAINER" --format '{{json .NetworkSettings.Networks}}'
docker inspect "$PHOVIET_APP_CONTAINER" --format '{{json .State.Health}}'
```

The exact app container name may differ. The Compose declaration makes the `phoviet-app` alias persistent across recreation. A manual `docker network connect shared-proxy <container>` is only a temporary diagnostic and is lost when that container is recreated.

The CodeMarket Nginx service must also join this network. The following is the minimal **operator-owned CodeMarket Compose patch**, not a file applied by this repository. Replace the service key with the actual one and merge with existing networks; preserve every existing service network and alias. Add `default: {}` only if the proxy previously used the implicit default network.

```yaml
services:
  nginx: # actual existing proxy service key
    networks:
      default: {} # retain only if this is an existing proxy network
      # Keep any other existing proxy networks here.
      shared-proxy: {}

networks:
  # Keep all existing top-level networks here.
  shared-proxy:
    external: true
    name: shared-proxy # must equal the Phở Việt SHARED_PROXY_NETWORK
```

Validate that patch with the real CodeMarket Compose files, project name, and env files. Applying it may recreate the proxy and briefly affect both sites; schedule that change safely and target only its existing Nginx service with `up -d --no-deps <actual-proxy-service>`. Never restart its frontend, backend, or database for this integration. A one-time diagnostic attachment, only when absent, is:

```sh
docker network connect "$SHARED_PROXY_NETWORK" "$NGINX_CONTAINER"
docker exec "$NGINX_CONTAINER" getent hosts phoviet-app
docker exec "$NGINX_CONTAINER" curl -fsS http://phoviet-app:3000/api/health
```

Expect a resolvable private address and HTTP 200 with `{"status":"ok"}`. Check tool availability before these probes; do not install tools into the production proxy. If `curl`/`getent` is unavailable, an operator-approved disposable diagnostic container in the proxy's network namespace can make the HTTP probe (this may pull the image):

```sh
docker run --rm --network "container:$NGINX_CONTAINER" curlimages/curl:8.10.1 \
  -fsS http://phoviet-app:3000/api/health
```

If the proxy is recreated without the CodeMarket Compose network entry, repeat discovery and apply the persistent CodeMarket-side change before continuing.

## 3. Install the vhost in the existing proxy

Copy `nginx/phoviet.conf.example` into the verified CodeMarket include directory, replace `phoviet.example.com` with the approved domain, and preserve the existing file ownership and line-ending conventions. If Nginx configuration is baked into the image rather than bind-mounted, add this fragment through the CodeMarket image/Compose build instead of editing an ephemeral container.

Back up the exact target file and the current rendered config before the change. Do not modify unrelated CodeMarket vhosts or add `default_server`.

## 4. DNS, TLS, and Supabase checks

After the DNS owner changes records, verify both address families as applicable:

```sh
dig +short A "$PHOVIET_DOMAIN"
dig +short AAAA "$PHOVIET_DOMAIN"
```

Use the same TLS termination and renewal mechanism already used by CodeMarket. Do not copy a guessed certificate path and do not imply that Nginx provisions certificates automatically. The staged fragment is intentionally HTTP-only; the operator must add the domain to the existing HTTPS server/include pattern after identifying that pattern.

Supabase is not verified by this repository audit. If it is later self-hosted, expose only its gateway behind a separately approved `SUPABASE_DOMAIN`, with the actual gateway routes for `/auth/v1`, `/rest/v1`, `/storage/v1`, and `/realtime/v1`. Validate the real gateway container/network first. Never publish PostgreSQL, Studio, internal admin services, or service-role credentials.

Set production `APP_ORIGIN`, `APP_BASE_URL`, and `PAYMENT_RETURN_ORIGIN` to the exact public HTTPS origin, without a path or trailing slash, before the production build. Confirm Supabase Auth redirect URLs and PayOS return/webhook settings use the same approved origins.

## 5. Validate and reload safely

From the proxy container or an equivalent network location, test routing before DNS/TLS cutover:

```sh
curl -i -H 'Host: PHOVIET_DOMAIN' http://127.0.0.1/api/health
curl -i -H 'Host: PHOVIET_DOMAIN' http://127.0.0.1/api/public/menu
curl -i -H 'Host: PHOVIET_DOMAIN' http://127.0.0.1/api/webhooks/payments/payos
```

Use the real host header and expected status for each endpoint; a webhook probe may return a validation error while still proving that the vhost reached the app. Then run:

```sh
docker exec codemarket-production-nginx-1 nginx -t
docker exec codemarket-production-nginx-1 nginx -s reload
curl -fsS --resolve PHOVIET_DOMAIN:443:VPS_PUBLIC_IP https://PHOVIET_DOMAIN/api/health
docker logs --tail=100 codemarket-production-nginx-1
```

The final two commands are pending until the real domain, public IP, TLS setup, and proxy container are known. A graceful reload is preferred; do not run `docker compose down`, `down -v`, prune, volume removal, or a Supabase reset.

## 6. Backup and rollback

Keep the original Nginx config and rendered `nginx -T` output. To roll back, remove only the new Phở Việt vhost/include, run `nginx -t`, then gracefully reload. If the network attachment itself is the issue, disconnect only the Phở Việt app from `shared-proxy` after stopping its own Compose service as appropriate. Do not disconnect or restart CodeMarket services and do not remove the shared network if other services use it.

Record the final domain, network, TLS owner, validation results, and operator/time in the deployment report. Until those live checks pass, source readiness is conditional and production rollout is pending.
