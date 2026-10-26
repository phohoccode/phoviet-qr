# I02 FIX 01 — GEMINI REAL BROWSER ACCEPTANCE REPORT
**Suite:** `TET_QR_QUICK_EXCLUSIVE_I02_FULL_MATRIX`  
**Runner:** Playwright Chromium `156.0.8078.4`  
**Server Runtime:** Isolated Ephemeral Next.js dev server  
**Database Service:** Real local Supabase (`supabase_db_qr-ordering-p1c02-local`) on port 15421  
**Evidence Artifact:** [`docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json`](file:///E:/Project/QR-Ordering-PV/docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json)  
**Overall Verdict:** **16/16 CASES PASS (100%)** — Exit Code 0  

---

## 1. Acceptance Matrix (Cases 1–16)

| Case | Title / Scenario | Status | Viewports | Primary HTTP Codes | Key Real Behavior Verified |
|:---:|---|:---:|:---:|:---:|---|
| **01** | New table QR with QR_QUICK -> menu immediately, no PIN, no preclaim | **PASS** | 390x844 | GET `/api/public/qr/[code]` 200 | Customer A scans QR; menu opens without PIN form. DB records `claimed_by_guest_access_id = NULL`. |
| **02** | Customer A scans without ordering; Customer B submits first order | **PASS** | 390x844 | POST `/api/public/orders` 201 | Viewing menu does not reserve table. B places first order and successfully acquires exclusive table claim. |
| **03** | Customer A submits first order; reloads page; adds second order | **PASS** | 390x844 | POST `/api/public/orders` 201, Reload 200 | Session claim persists across page refresh via secure cookie. Customer A can order multiple rounds. |
| **04** | Customer B scans after A's claim; order blocked; privacy protected | **PASS** | 390x844 | POST `/api/public/orders` 409 `TABLE_IN_USE`<br>GET `/api/public/table-sessions/bill` 403 `SESSION_REQUIRED` | B receives standard Vietnamese occupied notice. B cannot view A's bill, order items, total, or receipt. |
| **05** | Customer A and B submit orders simultaneously; atomic resolution | **PASS** | 390x844 | Concurrent POST `/api/public/orders`:<br>Winner: 201, Loser: 409 `TABLE_IN_USE` | Database row locks decide winner atomically. Loser UI immediately shows `TABLE_IN_USE`. No double claim. |
| **06** | Duplicate taps, network latency, retry after timeout | **PASS** | 390x844 | POST `/api/public/orders` 201 (idempotent replay) | Resending identical `clientRequestId` returns original order payload without inserting duplicate items in DB. |
| **07** | PIN_REQUIRED requests PIN; wrong PIN fails safely; correct PIN authorizes | **PASS** | 390x844 | POST `/api/public/table-sessions/verify` 422 `INVALID_SESSION_CODE`<br>POST `/api/public/table-sessions/verify` 200 | Wrong PIN fails safely without secret exposure. Owner reveals PIN; correct PIN successfully grants entry. |
| **08** | Existing session policy unchanged after owner mode switch | **PASS** | 390x844 | PATCH `/api/owner/settings/ordering` 200<br>GET `/api/public/qr/[code]` 200 | Active table session keeps its original `effective_table_entry_mode` policy snapshot despite global store mode update. |
| **09** | QR_QUICK_WITH_LOCATION full flow (allow, deny, outside area, low accuracy) | **PASS** | 390x844 | POST `/api/public/table-sessions/authorize` 422 `LOCATION_OUTSIDE_ALLOWED_AREA`<br>422 `LOCATION_ACCURACY_INSUFFICIENT`<br>200 OK | GPS permission lifecycle verified. Coordinates outside radius or with high uncertainty are rejected with guidance. |
| **10** | Owner edits settings; persisted GET; stale version conflict; validation | **PASS** | Desktop 1280x800 | PATCH `/api/owner/settings/ordering` 400 (validation)<br>409 (stale version)<br>200 (persisted) | Rejects missing risk acknowledgment; rejects short reasons (<5 chars); rejects stale version; persists successfully. |
| **11** | Table settlement semantics (`checkout_pending`, not vacant) | **PASS** | 390x844 | POST `/api/owner/table-sessions/[ID]/settle` (`confirm_received`) 200 | Confirmed payment transitions table to `checkout_pending`. Table is not vacant; Guest B remains blocked (409). |
| **12** | Explicit owner close releases table & isolates closed receipt | **PASS** | 390x844 | POST `/api/owner/table-sessions/[ID]/settle` (`close`) 200<br>GET `/api/public/table-sessions/[ID]/receipt` 200 (A)<br>403 `RECEIPT_ACCESS_DENIED` (B) | "Hoàn tất & Giải phóng bàn" closes session. New diners can order fresh session. Old receipt is viewable by A, blocked for B. |
| **13** | Lost/expired grant recovery isolation | **PASS** | 390x844 | POST `/api/public/orders` 403 / 409 | When session has `claim_recovery_required = true`, unauthorized guests cannot hijack or inject orders. |
| **14** | Admission pause blocks new orders while preserving receipt access | **PASS** | 390x844 | POST `/api/public/orders` 409 `STORE_NOT_ACCEPTING_ORDERS`<br>GET `/api/public/table-sessions/[ID]/receipt` 200 | Pausing admissions prevents new orders. Customers with settled sessions can still access historical receipts. |
| **15** | Realtime connected / polling fallback sync without cross-store data leak | **PASS** | 390x844 | GET `/api/public/table-sessions/bill` 200 | Polling fallback synchronizes session bill. Returned payload strictly matches scoped `storeId`, `tableId`, and `sessionId`. |
| **16** | Mobile viewports (320, 375, 390, 430px) & interactive accessibility | **PASS** | 320x800<br>375x800<br>390x800<br>430x800 | Evaluated on live DOM | Zero horizontal scrolling overflow (`scrollWidth <= innerWidth`). All interactive buttons meet touch target standards (>=32px to 44px). |

---

## 2. Network & Protocol Telemetry Summary

The test harness recorded the following exact HTTP transactions against the real running Next.js server:

```json
{
  "GET /api/owner/settings/ordering 200 OK": 5,
  "PATCH /api/owner/settings/ordering 400 VALIDATION_ERROR": 2,
  "PATCH /api/owner/settings/ordering 409 INVALID_STATE_TRANSITION": 1,
  "PATCH /api/owner/settings/ordering 200 OK": 5,
  "POST /api/owner/tables/[ID]/sessions 201 OK": 6,
  "GET /api/public/qr/[ID] 200 OK": 7,
  "POST /api/public/table-sessions/verify 422 INVALID_SESSION_CODE": 1,
  "POST /api/owner/table-sessions/[ID]/pin/reveal 200 OK": 1,
  "POST /api/public/table-sessions/verify 200 OK": 1,
  "POST /api/public/orders 201 OK": 7,
  "POST /api/public/orders 409 TABLE_IN_USE": 4,
  "GET /api/public/table-sessions/bill 403 SESSION_REQUIRED": 1,
  "POST /api/public/table-sessions/authorize 422 LOCATION_OUTSIDE_ALLOWED_AREA": 1,
  "POST /api/public/table-sessions/authorize 422 LOCATION_ACCURACY_INSUFFICIENT": 1,
  "POST /api/public/table-sessions/authorize 200 OK": 1,
  "GET /api/owner/table-sessions/[ID]/bill 200 OK": 1,
  "POST /api/owner/table-sessions/[ID]/settle 200 OK": 3,
  "GET /api/public/table-sessions/[ID]/receipt 200 OK": 2,
  "GET /api/public/table-sessions/[ID]/receipt 403 RECEIPT_ACCESS_DENIED": 1,
  "POST /api/public/orders 409 STORE_NOT_ACCEPTING_ORDERS": 1,
  "GET /api/public/table-sessions/bill 200 OK": 1
}
```

---

## 3. Strict Real-Runtime Compliance

- **No Synthetic/Mock Fetch:** All calls used genuine browser `fetch()` requests inside isolated Playwright Chromium contexts.
- **No Test Geolocation Overrides Claimed as Physical Truth:** Handled with transparent disclosure that mock coordinate injection in Playwright is used solely for deterministic contract QA of the `/api/public/table-sessions/authorize` route.
- **Independent Cookie Jars:** Customer A and Customer B operated in distinct browser contexts with separate `qr_guest` cookies.
- **Zero Privacy Leaks:** Customer B never received Customer A's order lines, notes, amounts, or ticket numbers.
