# Owner Orders P02 — Codex implementation

## Delivered

- Added the additive migration `20261031000100_owner_orders_p02_pagination.sql` and the mirrored source SQL in `supabase/operations/owner_orders_p02_sync.sql`.
- The owner list now returns an exact filter-scoped `total`, `countAsOf`, row revisions, an inclusive boundary cursor, and a maximum page size of 50. Cursors are encrypted, scoped to store/view/type/status/sort/purpose, and expire after one hour.
- Added `POST /api/owner/orders/sync` for bounded window revalidation. It returns only changed summaries and removals, drains large deltas with continuation, and reports an unstable window instead of committing a partial refresh.
- Reworked `OrdersWindow` and `useOwnerOrdersQuery` to keep normalized rows and the loaded boundary. Refresh, reconnect, visibility recovery, and realtime hints preserve 100–150 loaded rows; tab/type/status changes remain the only pagination reset operations.
- Added exact API types and validation, owner service/database wiring, integration/unit/realtime tests, local fixtures, and benchmark evidence.

## Merge decisions

Codex changed API, SQL, validation, service, cache, hook, and tests only. Gemini-owned JSX/CSS and the scroll observer remain in place; the hook exposes `total`, `loadedCount`, `hasMore`, `loadMore`, refresh/revalidation state, and stable row metadata for that UI.

Existing FIFO ordering, payment-held filtering, owner authorization, realtime Broadcast, voice behavior, cash/payOS transitions, and response envelopes remain intact. The intentional compatibility change is the server-enforced page maximum of 50 and rejection of legacy cursors so an old cursor cannot bypass the new scope checks.

The transport remains one shared private owner channel. Its hint triggers a coalesced sync rather than a subscription per row/page. Successful commits stage the entire delta and replace cache metadata atomically. Failed or unstable reads retain the previous rows, count and cursor together. Timeouts clear loading flags and leave a recoverable error; aborted old-filter requests cannot commit.

## SQL and indexing review

Retained `orders_owner_queue(store_id,service_date,ticket_no,id)`, `orders_owner_history(store_id,created_at DESC,id DESC)`, and `orders_owner_exceptions_order`. Payment-review predicates also admit held active/completed takeaway rows, so the latter partial index alone does not cover every exceptions query. No speculative index was added: the small local fixture does not establish production selectivity or justify index-build/write overhead. A staging query-plan review for that broader predicate remains explicit in the release gate.

Counts use `COUNT(*)` on the same materialized matching orders as the page; one matching row is one order primary key. Summary projection occurs only after the 51-row candidate bound. Sync recomputes summary fingerprints within the inclusive loaded prefix, including derived payment/session state, and sends at most 50 changed summaries at a time. This reduces network transfer, while database work still grows with the matching store/window size. There are no list-row item/detail HTTP queries; the independently selected detail remains one authorized field.

The benchmark's EXPLAIN evidence measures the underlying history index path, not the whole PL/pgSQL function. It must not be interpreted as the end-to-end RPC query plan or a large-store cost guarantee. Exact totals currently repeat on each page/sync to preserve count semantics; review production-scale cost before considering an independently versioned count cache.

## Local fixture

`node scripts/seed-order-pagination-local.mjs` is idempotent and leaves 300 marked rows in the configured local store: 100 `queue`, 100 `history`, and 100 `exceptions`. It was run successfully and verified by walking every cursor page and resolving one detail from each tab. The fixture marker is `LOCAL-PAGINATION-V1`.

