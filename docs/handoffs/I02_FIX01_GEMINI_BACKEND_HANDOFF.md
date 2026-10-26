# I02 FIX 01 — GEMINI TO CODEX BACKEND HANDOFF
**To:** Codex (Backend Engineering & Migrations)  
**From:** Gemini (Frontend, Customer/Owner UX, Browser QA)  
**Date:** 2026-10-26  
**Status:** **ALIGNED & VERIFIED** (0 Contract Blockers)  

---

## 1. Overview & Verification Status

Frontend integration with the I02 exclusive table session backend has been verified using real browser contexts against the running Next.js server and local Supabase instance (`supabase_db_qr-ordering-p1c02-local` on port 15421). All 16 required browser acceptance cases passed with 0 synthetic mocks.

This document records the exact contract agreements, status code mappings, and payload structures validated during real runtime testing.

---

## 2. Status Code & Contract Alignment

### 2.1 Table PIN Verification (`POST /api/public/table-sessions/verify`)
- **Observed Behavior:** Invalid or expired 6-digit session PINs return **HTTP 422** with:
  ```json
  { "data": null, "error": { "code": "INVALID_SESSION_CODE", "message": "Mã PIN bàn không chính xác hoặc đã hết hạn." } }
  ```
- **Frontend Alignment:** `CustomerQRContainer.tsx` and `PinVerificationCard.tsx` explicitly handle HTTP 422 as invalid PIN (rather than HTTP 400), showing the retry count and remaining attempts.

### 2.2 Order Submission Idempotency (`POST /api/public/orders`)
- **Observed Behavior:** When a customer re-submits with an identical `clientRequestId`:
  - Server returns **HTTP 201** with the original order object.
  - No duplicate database rows are created in `public.orders` or `public.order_items`.
- **Frontend Alignment:** Cart review handles re-submission gracefully without duplicate order warnings or false error toasts.

### 2.3 Exclusive Table Claim & Conflict (`TABLE_IN_USE`)
- **Observed Behavior:** If Customer A has already claimed the table session via a committed dine-in order, Customer B's order submission returns **HTTP 409** with:
  ```json
  { "data": null, "error": { "code": "TABLE_IN_USE", "message": "Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn đang ngồi tại bàn." } }
  ```
- **Frontend Alignment:** Customer B's UI immediately displays the unified Vietnamese notification. Customer B is prohibited from viewing Customer A's orders, bill, or receipt.

### 2.4 Geolocation Verification (`POST /api/public/table-sessions/authorize`)
- **Observed Behavior:**
  - Outside radius: **HTTP 422** `LOCATION_OUTSIDE_ALLOWED_AREA`.
  - Inaccurate GPS: **HTTP 422** `LOCATION_ACCURACY_INSUFFICIENT`.
  - Valid coordinates: **HTTP 200** with session grant.
- **Frontend Alignment:** `TableLocationAuthCard.tsx` renders tailored Vietnamese explanations for each code, with an immediate fallback to 6-digit PIN verification to prevent customer dead-ends.

### 2.5 Table Settlement vs Release Lifecyle
- **Observed Behavior:**
  - `POST /api/owner/table-sessions/[ID]/settle` with `action: 'confirm_received'` marks payment status `paid`, but leaves session status as `checkout_pending`. The table is **not** free; Guest B remains blocked with HTTP 409.
  - `POST /api/owner/table-sessions/[ID]/settle` with `action: 'close'` closes the session and creates a `session_receipt_access` record. Only after this step does the table become vacant for new guests.
- **Frontend Alignment:** `TableBillSettlementSheet.tsx` enforces this two-stage lifecycle with a clear confirmation dialog for **"Hoàn tất & Giải phóng bàn"**.

### 2.6 Public Session Bill Polling (`GET /api/public/table-sessions/bill`)
- **Observed Behavior:**
  - For unauthenticated or unauthorized browsers: **HTTP 403** `SESSION_REQUIRED`.
  - For holder with valid cookie: **HTTP 200** returning `TableBillView` with structure `{ table: { id, label }, session: { id, status }, orders: [...], totalVnd, billVersion, canAcceptMoreOrders, canSettle }`.
- **Frontend Alignment:** Client polling adapters correctly parse `table.id`, `session.id`, and order lines without assuming flat `storeId` on the root bill payload.

---

## 3. Discovered Backend Quirks / Non-Blockers

1. **Owner PIN Reveal Endpoint:**
   - The route is `POST /api/owner/table-sessions/[ID]/pin/reveal` with body `{}` (not `GET /pin`). Frontend typed client `fetchOwnerSessionPin` correctly calls this route.
2. **Session Policy Snapshot Column:**
   - Table sessions store the snapshot policy in `effective_table_entry_mode` (with fallback to store `table_entry_mode`). Updating the store default mode does not mutate active table sessions, matching the requirement.

---

## 4. Next Steps for Codex

- Backend integration suite remediation (the 44 previously failing tests) is being addressed by Codex.
- Once Codex completes the broad integration suite, a joint staging smoke test can be scheduled before the final production release gate.
