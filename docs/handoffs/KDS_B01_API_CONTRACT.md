# KDS B01 API contract

## Device access

Use one dedicated Supabase Auth user per display. The startup bootstrap provisions the configured account and store grant after owner bootstrap. See [startup configuration](../integration/OWNER_STARTUP_BOOTSTRAP.md#bootstrap-tài-khoản-thiết-bị-bếp). A trusted operator can also provision a confirmed Auth user and grant one store and a finite expiry manually. Device users have no `owner_members` entry.

```sql
-- Run as a trusted database operator with reviewed device and store IDs.
insert into public.kds_devices (auth_user_id, store_id, expires_at)
values (:auth_user_id, :store_id, :expires_at);

update public.kds_devices set revoked_at = clock_timestamp()
where auth_user_id = :auth_user_id;
```

Revoke the grant and disable the Auth user when decommissioning a device. Provision a fresh Auth user to move a device to another store. Set the grant expiry according to the store's device policy. Renew it before expiry if continued access is authorized.

The Next.js routes use the separate host-only, HttpOnly, SameSite=Lax `pv-kitchen-auth` session cookie, Secure in production. Responses use the existing API envelope and `private, no-store`. The HTTP APIs accept no query parameters, store IDs, or topic selectors.

| Method and path | Request | Response `data` |
| --- | --- | --- |
| POST `/api/kitchen/auth` | Same-origin JSON `{email,password}` | `{storeId}` and the session cookie |
| GET `/api/kitchen/snapshot` | Device session cookie | `{storeId,orders}` |
| POST `/api/kitchen/realtime/authorization` | Same-origin, empty body, device session cookie | `{enabled:true,principalId,storeId,topic,accessToken,expiresAt}` or `{enabled:false,reason:"DISABLED"}` |

`expiresAt` is Unix seconds and caps client use at the earlier of JWT and device grant expiry. Keep the realtime token in memory. Snapshot and authorization recheck Supabase Auth and device scope. The DB also checks the JWT principal and current grant independently. Device grants authorize the snapshot and their own private channel. All order actions require the existing owner membership and server checks.

| HTTP | Error |
| --- | --- |
| 400 | `VALIDATION_ERROR` for malformed login or unsupported query parameters |
| 401 | `UNAUTHORIZED` for invalid credentials or missing/expired Auth session |
| 403 | `FORBIDDEN` for wrong origin, missing/revoked/expired device grant or an owner principal |
| 429 | `RATE_LIMITED` with `Retry-After` |
| 500 | `INTERNAL_ERROR` for transient provider or database failure |

## Snapshot and commands

```ts
type KitchenSnapshot = {
  storeId: string;
  orders: {
    id: string;
    ticketNo: number;
    serviceDate: string;
    type: "dine_in" | "takeaway";
    tableLabel: string | null;
    claimedAt: string | null;
    status: "preparing";
    note: string | null;
    lines: {
      id: string;
      name: string;
      quantity: number;
      variantName: string | null;
      toppings: string[];
      note: string | null;
    }[];
  }[];
};
```

The snapshot reflects every current `preparing` order in one database snapshot. Claim time comes from the persisted `order.preparing` audit event. Sort by that time, with service date, ticket and order ID as tie-breakers. Orders missing a claim event use acceptance time as the sort fallback and expose `claimedAt:null`. Table and menu names are historical snapshots. Treat notes as plain text, and keep displayed data out of logs and persistent browser storage. Notes are customer-entered preparation text and can contain incidental personal details if the customer types them there.

The existing snapshot is unpaginated and uses the current per-order limits of 100 lines and 50 toppings per line. The client may virtualize the full array. If measured payload or DB latency exceeds the deployment budget, introduce a revision-bound, keyset-paged snapshot with restart on revision change. The client must apply the complete result atomically.

Admin keeps P02 list/sync and the existing commands:

| Command | Request | Result |
| --- | --- | --- |
| POST `/api/owner/queue/claim-next` | `{requestId}` | Next eligible order by `(serviceDate,ticketNo,id)`, or `null` |
| POST `/api/owner/orders/:id/ready` | `{requestId,expectedVersion}` | This order becomes `ready`; stale state/version returns 409 `INVALID_STATE_TRANSITION` |
| POST `/api/owner/orders/:id/cancel` | C01 request incl. `requestId`, `expectedVersion`, reason and preparation acknowledgment | C01 cancellation under existing dine-in rules; if ready wins first, stale cancellation returns 409 `ORDER_VERSION_CONFLICT` |
| POST `/api/owner/orders/:id/complete` | Existing fulfillment proof and version | Completes a ready order via existing dine-in/pickup/cash paths |

Reuse the same request ID for retry of an uncertain command. Use a new ID for each deliberate claim. Claim never uses the selected order or list filters. Ready and cancel affect one order and never start the next order. Payment eligibility and post-acceptance payment review remain Admin workflows.

## Realtime and Gemini integration

Subscribe to private topic `kitchen:{storeId}`, Broadcast event `invalidation`. The existing outbox sends only `eventId,type,aggregateId,aggregateType,version,occurredAt` for `order.preparing`, `order.ready` and cancellations from preparing. Any open display drops the cancelled order when the fresh snapshot arrives. There is no detail-edit command for immutable order/item snapshots. Realtime uses the existing DB delivery switch, `OWNER_REALTIME_ENABLED=true` and the existing publisher scheduler.

Use `useKitchenSnapshot` from `src/features/kitchen/use-kitchen-snapshot.ts`. Mount it for the authenticated display. It fetches immediately and again after subscription/rejoin, replaces the entire snapshot, coalesces hints and filters duplicates. It reconciles on visibility/online resume, polls every 6 seconds in fallback and every 30 seconds when live, and backs off on errors and 429. A missed, duplicate or out-of-order hint cannot reintroduce an order from an old payload. The hook clears rows on access denial. For re-login, remount the display or call its retry function after authentication succeeds.
