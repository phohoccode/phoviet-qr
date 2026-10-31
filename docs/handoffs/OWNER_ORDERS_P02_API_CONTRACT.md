# Owner Orders P02 — LOCKED data contract

Ownership: Codex owns `use-owner-orders-query.ts`, its fetching/cache/reconciliation implementation, API/server/SQL/types and tests. Gemini owns `OwnerOrdersView.tsx`, `OrderFilters.tsx`, render components, IntersectionObserver and CSS. Consume the hook; do not fork its fetching logic. This document is the handoff to Gemini; no UI files are changed by P02.

## Existing list route

`GET /api/owner/orders?view=queue&type=dine_in&status=accepted&limit=50&cursor=...&orderId=...`

- `view`: `queue` (default), `history`, `exceptions` (UI Thanh toán).
- `type`: optional `dine_in|takeaway`; omit for all. `status`: existing enum, restricted to the selected view. Literal `all`, unknown/repeated parameters and client store/owner IDs are rejected.
- `limit`: integer 1–50, default 50. `orderId` selects one independent authorized detail, never changes the list/count filter.
- Queue statuses accepted/preparing/ready, excluding payment-held takeaway. History completed/cancelled. Exceptions pending_payment/payment_exception or payment-held accepted/preparing/ready/completed; no dine-in payments are invented.
- One counted unit is one `orders.id`, never lines, rounds grouped by table, sessions, intents or payments. There is no search/group parameter in the current API; P02 preserves existing filters, does not invent search.
- Queue tuple `(service_date,ticket_no,id)` ASC. History/exceptions tuple `(created_at,id)` DESC: **order creation**, not payment creation.

Success uses existing `{data,error:null}` envelope. `OwnerOrdersView` retains storeId, orders, detail, counts, nextCursor, updatedAt and adds required fields:

```ts
total: number;                       // exact, active view + type + status; excludes cursor
countAsOf: string;                   // SQL statement snapshot time; not a historical MVCC handle
endCursor: string | null;            // inclusive loaded boundary, even at end-of-data
rowRevisions: Record<string,string>; // opaque digest of each authorized summary, including derived payment fields
```

`nextCursor` is non-null only if one additional matching row exists. Each page is one current MVCC statement snapshot. Pages are not a frozen transaction: later inserts before the boundary are discovered by sync; inserts after it appear on subsequent pages. Tuple keys are immutable in normal domain operation. Totals may change between requests and are exact **as of countAsOf**, never inferred from loaded length.

Existing `counts` remains whole-store accepted/preparing/ready/paymentException, independent of active filters; paymentException does not include every pending payment. It must not label the selected list's total. `Tất cả` with type=all may display `total`; with a selected type, `total` is only that selection. Separate hypothetical unselected chip counts are not supplied. Prefer the explicit label `Đang hiển thị loadedCount / total đơn`. Zero, initial/unavailable null, refreshing and errors are distinct.

Cursors are opaque authenticated encryption, version P02, scoped to store/view/type/status/sort/purpose, expire after one hour. No email/name/payment evidence in their plaintext. Legacy v1, tampered, malformed, expired, mismatched filter/store/purpose cursors return `VALIDATION_ERROR`; restart/revalidation is required, never reinterpret an invalid token as first page. HTTP 400 for ApiFault validation; existing order fault envelopes/statuses remain unchanged. Auth 401/403, unknown independent order 404, rate 429 with Retry-After, internal/timeout 500. All responses private/no-store; no cursor/body logging.

## Lightweight window reconciliation

`POST /api/owner/orders/sync` is a read-only operation requiring existing owner authentication and same Origin. Body (no query string):

```ts
{ view?: 'queue'|'history'|'exceptions'; type?: 'dine_in'|'takeaway'; status?: OrderStatus;
  endCursor: string; known: [id: string, revision: string][];
  continuation?: string; orderId?: string }
```

Maximum 10,000 known rows, unique IDs, at most 1 MiB JSON. Each response contains at most 50 summary upserts, plus removed IDs, rowRevisions, exact total/countAsOf, existing global counts, optional selected detail, nextCursor, endCursor, snapshotRevision, continuation and needsRevalidation. No nested item details per list row. Beyond this bounded session window, API returns validation error and hook retains the window with revalidation/error indicators; UI should narrow a filter/start a new view rather than claiming completeness.

Strategy: **versioned window revalidation**. The inclusive prefix through endCursor is authoritative. Compare its current summary digests against known IDs/digests; return only inserts/changes and authoritative removals. Hash includes derived session/payment state, not only order.version. More than 50 changes are drained with keyset continuation; each continuation verifies the same window revision (including totals/counters). A changed revision yields needsRevalidation, no partial commit. Client retries a bounded number of times, then exposes refreshAvailable/needsRevalidation and retains the previous visible window. This is not snapshot isolation across separate HTTP calls; successful final commit proves the staged delta agrees with one revalidated version. Persistent writes may prevent convergence; UI must surface revalidation status.

The cursor boundary persists even if its order leaves the filter, preventing drift. Changed rows are sorted by the canonical tuple, removed rows cannot retain stale money/queue status after successful revalidation. No subscription per row/page; existing shared private Broadcast invalidates this read. Unchanged sync transfers zero summaries. Reconnection, polling, visibility resume, explicit refresh and action refresh all use the same mechanism.

Initial load is one list request. Load-more stages the next list page and then syncs the extended boundary before committing, so stale previously loaded rows are not carried into a newly counted list. Normal manual/background refresh is sync only. Explicit `applyRefresh` rewalks pages to the prior last tuple and revalidates atomically; this is also recovery for expired cursors. Delta drains retry at most three window revisions before setting needsRevalidation. No partial delta pages are exposed.

## Hook interface for Gemini

Keep all existing operations and compatibility names (`handleLoadMore`, `loadOrders`, selection/actions). New interface:

- `orders: OrderSummary[]`, stable `order.id` React keys; normalized internally.
- `total: number|null`, `loadedCount: number`, `hasMore: boolean`, `nextCursor: string|null`.
- `loadMore(): Promise<void>` (coalesced); `isLoadingMore`, `isLoading` (initial/filter reset), `isRefreshing` (background/manual).
- `refreshAvailable: boolean`, `needsRevalidation: boolean`, `applyRefresh(): Promise<void>`, `refresh(): Promise<void>`; refresh preserves the loaded boundary, never resets to 50.
- `error: string|null`, `errorMessage` compatibility; `countAsOf: string|null`.
- `anchorId: string|null` identifies a previously visible stable row for scroll restoration; `newCount` counts newly inserted rows within the refreshed window. Browser scroll restoration/notification is Gemini's responsibility; data code never touches scrollTop.

Only actual tab/type/status changes reset pagination. Observer must call loadMore only when hasMore, !isLoadingMore, !isRefreshing and !needsRevalidation. Retain a button fallback; queue label should mean subsequent tickets, history/payment label older orders. No observer is implemented in this backend-only task.

During incomplete/error revalidation the previous visible snapshot and its total/countAsOf are retained together; needsRevalidation marks possible staleness. Never label stale snapshot values as current. Successful atomic commits guarantee loadedCount <= total. Auth denial clears private cache. Generation/AbortSignal isolation prevents cross-filter responses, and fetch serialization prevents load/refresh races or repeated observer storms.

## Delivery and compatibility

Additive migration installs P02 read RPCs; existing FIFO/payOS/cash command functions and ticket allocation remain untouched. The app requires this migration before activation. Source/type additions are backward compatible for consumers reading old fields, except intentional page cap 100→50 and invalidation of old cursor format. No deploy/hosted migration is performed. UI integration and actual mobile scroll behavior remain Gemini/staging gates.
