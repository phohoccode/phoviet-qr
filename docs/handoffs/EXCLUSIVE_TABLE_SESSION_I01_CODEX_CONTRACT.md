# EXCLUSIVE TABLE SESSION I01 — backend/UI contract

Status: IMPLEMENTED in source; isolated DB runtime PASS (exit 0). Deployment and browser acceptance BLOCKED. Baseline `9c8f017`, 2026-10-26 Asia/Saigon. Codex owns migrations/server/API/tests; Gemini owns JSX/CSS and client presentation. Concurrent edits were preserved. See the implementation report and runtime evidence for the conditional release verdict.

The first successful dine-in order transaction claims the session. GET QR/menu, PIN verification, GPS and cart never claim it. The same HttpOnly browser credential can place additional rounds until checkout. PIN/QR mode never overrides the holder. Takeaway remains shared and independent.

Existing API envelope is `{data, error}`. Conflicts use `{data:null,error:{code:"TABLE_IN_USE",message:"Bàn đang được sử dụng. Vui lòng liên hệ quán để được hỗ trợ."}}` with HTTP 409, private/no-store. No holder identity, order, amount, PIN, token or browser hash is included.

QR resolution and PIN verification add optional `orderingAccess` (string) and `canPlaceOrder` (boolean): `eligible_unclaimed`, `claimed_by_me`, `table_in_use`, `checkout_pending`, `session_closed`, `grant_expired`, `verification_required`, `admission_disabled`. Only authenticated eligible/holder gets true; UI must still handle authoritative POST errors. Refresh resolution on online/visibility and bounded polling. Ownership changes only after server success; retain cart on conflict. Never automatically retry a losing intent under a new cookie.

| Code | HTTP | Meaning/action |
|---|---|---|
| TABLE_IN_USE | 409 | Other holder or ambiguous legacy session; contact owner |
| SESSION_CHECKOUT_PENDING | 409 | Freeze applies to holder too; refresh |
| SESSION_EXPIRED | 410 | Closed/stale session; verify a newly opened session |
| GUEST_GRANT_EXPIRED | 410 | Expired/revoked grant; PIN cannot steal another holder |
| SESSION_REQUIRED | 403 | No matching verified grant |
| STORE_NOT_ACCEPTING_ORDERS | 409 | Store/service admission disabled |
| INVALID_SESSION_CODE | 422 | Invalid PIN |
| RATE_LIMITED | 429 | Honor Retry-After; no automatic claim |
| ORDER_NOT_FOUND | 404 | Guessed/private order; no resource details |
| RECEIPT_ACCESS_DENIED / RECEIPT_EXPIRED | 403 / 410 | Clear private cached receipt |

Valid winner replay checks browser/grant before returning stored result, including while checkout is pending. Other principal cannot replay winner key. Ownership/receipt grants do not carry into a new session ID. Public menu availability retains existing entry policy; full bill is holder-only. Receipt has an independent scoped TTL/revocation grant minted only for the holder at close.

Owner recovery API is implemented: receiver first verifies entry, then POSTs `{qrCode}` to `/api/public/table-sessions/recovery` (HTTP 201); response data `{challenge,expiresAt}` is a single-use pairing selector valid for at most five minutes, not a session credential. The challenge is a case-sensitive 43-character base64url string; preserve it exactly. Receiver presents it privately to staff. Authenticated store owner POSTs `/api/owner/table-sessions/:id/recover` with `{challenge,requestId,expectedVersion,reason,confirm:true}` after verification at the table (HTTP 200). `requestId` is a UUID; `expectedVersion` is the session version, not `claimVersion`; `reason` is required, trimmed, 5–500 characters. Response data is `{sessionId,sessionVersion,revokedOldDevice:true,transferredAt}`. Server atomically consumes challenge, revokes old holder, binds receiver and audits reason. No public QR or owner response contains a holder cookie. Same-key retries replay only to the same owner/payload; stale version/wrong store fails. No release, payment bypass or bill deletion occurs.

Recovery errors use the same private envelope: malformed body/confirmation/reason is `VALIDATION_ERROR` 400; wrong owner/origin/store is `FORBIDDEN` 403; missing scoped session is `RESOURCE_NOT_FOUND` 404; stale version, no accepted order, non-OPEN session, consumed/expired challenge is `INVALID_STATE_TRANSITION` 409; altered idempotency payload is `DUPLICATE_REQUEST_CONFLICT` 409. Guest/session expiry and rate-limit codes follow the matrix above. Keep the same `requestId` and payload for an uncertain network retry; require fresh owner confirmation for a changed intent.

Frontend integration remains open in Gemini-owned presentation: `OwnerShell` does not supply `onTransferDevice`, and the customer assistance dialog does not request/display a challenge. The current owner input uppercases and truncates the challenge to 16 characters; it must accept the exact 43-character selector and require a reason/confirmation before this workflow can ship. Do not expose a success toast without an awaited successful API mutation. This is a browser release gate, separate from the tested RPC recovery behavior.

Migration adds scoped holder grant ID, claimed time, claim generation and legacy quarantine marker to table_sessions, plus private recovery challenge/audit tables. Unknown deployed function drift aborts migration. Existing sessions with orders are conservatively quarantined for owner recovery unless a single secure existing order/grant linkage can be proven. No new PIN visitor gets old history. Raw cookies are never stored. Copying a valid cookie can impersonate that browser; fingerprint/IP/GPS cannot prevent deliberate sharing. Revoke/recover and bounded expiry mitigate this.

Deployment is blocked on reconciliation of missing Ops migrations 20261025000200–00700, verified target classification, frontend recovery integration and browser/A02 receipt verification on an I01-applied target. The isolated receipt RPC test passes without 42703; the older browser artifact remains `PARTIAL_BLOCKED_BY_BACKEND`. No production migration was performed or authorized by this contract.
