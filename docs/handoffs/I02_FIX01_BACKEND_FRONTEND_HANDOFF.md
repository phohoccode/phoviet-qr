# I02 FIX01 backend/frontend handoff

Gemini UI should consume the existing server contract in `docs/handoffs/TET_QR_QUICK_EXCLUSIVE_I02_CODEX_CONTRACT.md`.

- QR Quick entry may show menu and `entryAuthorized`, but it must not imply PIN verification or table ownership.
- First accepted dine-in order is the claim boundary. A second context receives `TABLE_IN_USE`/safe session state and cannot access holder order, bill or receipt data.
- Holder refresh/retry uses the server cookie/capability and the same idempotency key. Do not store bearer credentials in localStorage or URL.
- Billing state is `open → checkout_pending` on owner begin; `confirm_received` marks payment while the table remains occupied; only owner `close` moves it to `closed` and creates the final receipt.
- Render `GUEST_GRANT_EXPIRED`, `SESSION_REQUIRED`, `SESSION_CHECKOUT_PENDING`, `TABLE_IN_USE`, `BILL_CHANGED`, `RECEIPT_NOT_READY`, `RECEIPT_ACCESS_DENIED` and `RECEIPT_EXPIRED` as domain states, never as client-side success.
- Public responses contain safe session state only. Private order/bill/receipt projections require holder or receipt proof.

Use the I02 contract for exact DTOs, versions, acknowledgement and retry semantics.
