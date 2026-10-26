# TET QR QUICK + EXCLUSIVE I02 — race and security QA

Environment: disposable PostgreSQL database created by `tests/integration/exclusive-session/i02-runtime.mjs`, sourced from the repository migrations; no remote or production data. The suite records `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_RUNTIME.json`.

The first order remains the only ownership write. QR resolution, Quick authorization, GPS, menu reads, failed validation, stale revision, expired grant, admission pause and rate-limit paths create no order/ticket/outbox/claim side effect. DB locking and I01 deferred constraints preserve store→table→QR→session→grant ordering. Replays are bound to browser/grant and request fingerprint; a different principal cannot observe the stored result. Public state contains no holder ID, cookie, hash, bill, amount or receipt.

Race results: 2, 5, 10 and 20 distinct browsers against one table each produced exactly one committed order/claim/ticket, with all losers `TABLE_IN_USE`; five tables in parallel produced one winner per table without deadlock. Invalid/timeout-like rollback trigger left all resources unchanged. Owner admission OFF stopped new Quick authorization and order attempts while retaining the holder's existing read path. Expired holder grant produced `GUEST_GRANT_EXPIRED` and did not reassign ownership.

Checkout results: order and begin-checkout use the existing session/store locks. After `confirm_received`, the session stayed `checkout_pending`, no new order was accepted, no final receipt was readable, and a separate owner `close` required settlement, matching bill, zero outstanding orders and current version. Close replay returned the same result. A new session receives a new ID and policy; old grants do not transfer.

Residual risks: a copied valid bearer cookie can impersonate the holder; bounded expiry, HttpOnly/SameSite cookie, rate limiting and owner recovery mitigate but do not prove physical presence. Static QR is remotely usable by design. GPS is spoofable assistance and is never treated as authentication. Hosted RLS/function fingerprints, proxy headers, scheduler, Realtime private delivery and provider behavior remain unverified.

The repeated I02 run covers 22 groups with exit 0. Both `i02-http.mjs` and `i02-browser-acceptance.mjs` passed against real local Next/Supabase/Chromium. Browser evidence is local: 15 API checks, 12 acceptance cases, HttpOnly/SameSite cookie inspection, Quick authorize before claim, A/B conflict, explicit release and receipt denial. It does not prove hosted proxy, GPS UI, Realtime or provider behavior. The forward validator ACL correction was also checked by the real DB/Auth/RLS suite (9/9, exit 0); authenticated callers still lack mode/location UPDATE and business-RPC EXECUTE rights.

Verdict: **PASS for the listed isolated source/local race/privacy/browser claims; NO-GO for production until target, broad regression and staging gates are proven**.
