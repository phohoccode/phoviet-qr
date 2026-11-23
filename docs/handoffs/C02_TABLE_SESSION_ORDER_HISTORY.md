# C02 — Table Session Multi-Order History

## Audit result

- The database relationship is `dining_tables -> table_sessions -> orders -> order_items`. Every dine-in order carries `orders.table_session_id`, and the bill reader joins orders by that session ID and store ID.
- `public.p5_session_bill(uuid)` already builds all orders in one session. It excludes orders from other sessions and keeps cancelled orders in the `orders` array while excluding them from the payable total.
- The guest API is `GET /api/public/table-sessions/current/bill`. It authorizes the browser with the guest cookie, `browserHash`, `grantProof`, the QR locator, and the current session. The QR code alone does not grant access.
- Public table/session tables and privileged RPCs are not exposed for direct anonymous reads. The server calls the service-role RPC only after building the guest proof, while the RPC itself checks the guest grant and session membership before returning a snapshot. This keeps the existing RLS/privileged-read boundary intact.
- `CustomerQRContainer` previously persisted one `ActiveOrderSummary` in `sessionStorage`, so the main customer page could show only the latest tracked order. The bill sheet already rendered all orders, but its payload also contains financial fields for billing.
- Guest snapshot transport is intentionally blocked from Realtime. `useAuthorizedSnapshot` therefore uses the existing guest polling and reconnect behavior. No second subscription is created.
- Closed sessions are readable only through the existing receipt access path. A new session on the same table is selected only when the current guest proof authorizes it. A stale token receives the existing authorization error.

## Implemented API

`GET /api/public/table-sessions/current/orders`

Query parameters:

```text
qrCode      required public table QR code
sessionId   optional UUID, checked against the current guest proof
limit       optional integer 1..100, default 50
cursor      optional order UUID returned as nextCursor
```

Response shape:

```ts
type CustomerSessionOrderHistory = {
  sessionId: string;
  sessionStatus: 'open' | 'checkout_pending' | 'closed';
  orders: Array<{
    id: string;
    ticketNo: number | null;
    serviceDate: string | null;
    acceptedAt: string | null;
    createdAt: string;
    updatedAt: string;
    status: OrderStatus;
    statusLabel: string;
    fulfillmentStatus: FulfillmentStatus;
    itemCount: number;
    note: string | null;
    lines: Array<{
      id: string;
      name: string;
      variantName: string | null;
      optionNames: string[];
      quantity: number;
      note: string | null;
    }>;
  }>;
  nextCursor: string | null;
};
```

The endpoint returns newest first. It contains no order totals, line prices, payment objects, payment status, bill version, receipt data, customer identity, or credentials.

The server reuses `getGuestSessionBill()` and the existing `guest_bill` RPC for authorization and session membership. It maps the already authorized order detail into the customer-safe projection, applies the cursor and limit, then validates the response with `customerSessionOrderHistoryResponse`.

## Customer UI and recovery

- `CustomerActiveOrderCard` seamlessly adapts based on the number of calls in the current session:
  - When `ordersCount <= 1`: Preserves the exact original single-order display (`Đơn #015 [Đang làm]`, `Bàn 01 · 1 phần món · Bếp đang chế biến`, `[Xem đơn >]`).
  - When `ordersCount > 1`: Displays the session summary (`4 lượt gọi món [Đang làm]`, `Bàn 01 · 4 lượt trong phiên hiện tại`, `[Xem các lượt gọi >]`), preserving the exact container, badge styling, emerald brand pulse, and layout height.
  - No duplicate cards are added to the menu page, maintaining optimal vertical space and unobstructed ordering.
- When the guest clicks `[Xem các lượt gọi]`, `CustomerSessionOrderHistory` opens as an interactive Bottom Sheet / Drawer (`role="dialog"`):
  - Displays all orders in newest-first order (#015, #014, #013, #012) with original statuses, item details, variants, options, and notes.
  - Includes an option to view the full table bill and payment options (`onOpenBill`).
- `TableBillOpenOrders` in `TableBillSheet` also presents orders newest-first for consistency.
- `useCustomerSessionOrderHistory` requests the projection only when a dine-in session ID is available.
- It uses `useAuthorizedSnapshot` with the existing 8-second guest polling interval, stale state, retry, visibility handling, online/offline handling, and reconnect snapshot refresh.
- Snapshot replacement is ID and `updatedAt` aware, so a new call is appended by the server result and an existing status change updates only that call. The UI does not merge by table ID or create an aggregate order.

## Authorization and lifecycle behavior

- Requests without a valid guest cookie are rejected by `guestRequestContext(request, false)`.
- The RPC checks the current QR-to-table relationship, current session, guest access grant, browser hash, and grant proof. A table ID or URL `sessionId` cannot bypass this check.
- A closed session is returned only when the existing receipt access is valid. Expired or revoked proof keeps the existing denied response.
- A new session on the same table has a different session ID and is not mixed with the old session. The client key includes `qrCode:sessionId` and discards stale snapshots when the key changes.

## Realtime strategy

Guest Realtime remains disabled by the existing policy. The history snapshot polls through the authorized guest path, keeps the last valid snapshot while stale, and refetches after reconnect. This avoids duplicate subscriptions and preserves the current security boundary. Order and table-session outbox events continue to invalidate the same server snapshot through the existing polling/reconnect cycle.

## Financial and operational invariants

The change is read-only. It does not alter `billVersion`, session settlement, PayOS, cash confirmation, FIFO, kitchen display, order transitions, cancellation rules, RLS, or the source bill calculation.

## Verification

- Added UI tests for one/four calls, newest-first order, mixed statuses, cancelled calls, closed-session visibility, and absence of financial fields.
- `npm run typecheck` passes.
- Targeted ESLint passes for the new API, service, validation, hook, UI, and container files.
- Existing cart tests were not changed. Production and Supabase migrations were not run.
