# EXCLUSIVE TABLE SESSION I01 — race and security QA

Target: disposable PostgreSQL database created by `tests/integration/exclusive-session/runtime.mjs` inside the verified local Docker Supabase database. No production/remote data, payment provider or runtime mock was used. Evidence: `docs/reports/evidence/EXCLUSIVE_TABLE_SESSION_I01_RUNTIME.json`, exit code 0.

| Case | Result | Evidence |
|---|---|---|
| QR/PIN/menu before first order does not claim | PASS | Two real guest grants; `claimed_by_guest_access_id` stays null |
| Invalid/empty/stale menu and admission rejection do not claim | PASS | No order, ticket or outbox; another guest can win |
| Same holder replay/additional rounds | PASS | 20 same-key retries return one stored order; holder adds rounds |
| 20/50/100 distinct-principal first-order race | PASS | Exactly one data result, one claim, one ticket; all losers `TABLE_IN_USE`; no loser outbox |
| DB failure after claim write | PASS | Triggered rollback leaves claim/order/counter/outbox unchanged |
| Order vs begin_checkout race | PASS | 10 alternating concurrent races; committed-before-freeze is billed, later order receives checkout conflict |
| Checkout pending/cancel | PASS | Holder blocked while pending; same holder resumes after cancel; other principal remains blocked |
| Order/private bill privacy | PASS | Other browser gets `ORDER_NOT_FOUND`/bill denial; winner reads its own order/bill |
| Expired/revoked grant and browser context | PASS | Holder is not reassigned; stale credential cannot order |
| Owner recovery | PASS | Wrong owner rejected; single-use challenge, old grant revoked, audit and idempotent replay verified |
| Takeaway two buyers | PASS | Two real independent buyer grants/order intents; no dine-in claim |
| Failed claim rate limit | PASS | Repeated denials become `RATE_LIMITED`; no private payload |
| Settlement/receipt | PASS | Real `p5_session_execute` returns `paid_receipt`; alias path has no 42703; non-holder receipt denied |
| New session isolation | PASS | New session ID has no old claim/receipt/order access |
| RLS/ACL/tenant/active-session uniqueness | PASS | Cross-scope FK and unique live-session constraints; anonymous RPC/table privileges denied |
| Ops QR_QUICK / GPS / mode changes on deployed schema | NOT_RUN | Ops migrations exist only in the drifted catalog; not in the isolated source chain |
| Recovery customer/owner browser workflow | BLOCKED | Customer challenge request/display and owner callback/input/reason not integrated; exact requirements in backend/UI contract |
| Browser/HTTP acceptance on an I01-applied target | BLOCKED | Existing artifact is `PARTIAL_BLOCKED_BY_BACKEND`; migration reconciliation and rerun required |
| Real payOS/provider/scheduler acceptance | NOT_RUN | No production money or provider operation performed |
| Realtime/Voice I01 browser regression | NOT_RUN | Existing architecture inspected; isolated RPC outbox evidence is not browser delivery/dedupe evidence |

Takeaway two-buyer RPC behavior passed in the I01 runtime suite. Payment behavior remains covered by the existing source regression suites and was not changed by the I01 DINE-IN function path; this does not establish provider acceptance. Realtime/Voice retains the private publisher/polling architecture; I01 outbox payloads contain invalidation metadata only. The pre-migration browser artifact is preserved without reclassifying its results.

The receipt runtime gate specifically satisfies the A02 requirement on the isolated source chain. The local catalog still contains unclassified Ops Mode drift and the linked hosted target remains unclassified, so production-like migration and browser acceptance are **BLOCKED**, not inferred from this disposable run.
