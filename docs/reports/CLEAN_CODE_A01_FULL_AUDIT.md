# CLEAN CODE A01 — Full repository audit

## Verdict

The repository is structurally healthy for continued local work. No P0 finding was observed. Two P1 findings at a trust boundary were fixed in Batch 1: the daily-revenue RPC response is now runtime-validated, and unsafe client-side contract casts were removed. The local release gate is **GO for the audited refactor**, while hosted/staging/production remain **NO-GO** because the linked migration history is behind local and no hosted runtime evidence or authorized deployment exists.

The audit was performed on branch `main`, HEAD `2ca8408` (`Refactor code structure for improved readability and maintainability`). The worktree was clean at the start of this audit; the five modified source files and one new test below are this audit's changes.

## Scope and baseline inventory

| Area | Observed |
|---|---:|
| TypeScript/TSX source files | 232 |
| Test files (`.ts`, `.tsx`, `.mjs`) | 130 |
| SQL migrations | 34 |
| Next route handlers | 40 |
| Framework | Next 16.4.2 / React 19.3.1 / TypeScript 5.9.3 |
| Database | Supabase PostgreSQL; local Docker and linked ref `ttolcfdaqgezbjadgtnk` |

Domains inspected: QR and table sessions, QR Quick/PIN policy, exclusive claims, FIFO/order and cart, menu variants, payments/payOS/takeaway, dine-in settlement and receipts, daily revenue, Storage, Realtime/outbox/voice, owner settings/auth, migrations, Docker/Nginx/VPS runbooks, tests and package scripts.

The supplied clean-code brief was read before implementation. Existing I01/I02, FIX01, R01, Realtime, payment, Storage and Nginx reports were treated as context only; runtime commands and source were used as evidence.

## Findings

| ID | Severity | Path:line | Finding / impact | Evidence and reproducibility | Smallest safe action | Status |
|---|---|---|---|---|---|---|
| CC-A01-001 | P1 | `src/server/reports/daily-revenue.ts:18-24` | Service-role RPC data crossed into the API with a TypeScript cast only. A malformed DB/RPC payload could reach the owner API and UI. | Source review showed `data.data as DailyRevenueReport`; the endpoint trusts the RPC result. | Parse the complete response with a strict Zod schema and return `INTERNAL_ERROR` on mismatch. | **FIXED** |
| CC-A01-002 | P1 | `src/features/owner/daily-revenue-client.ts:40-75` | UI converted arbitrary channel strings with a cast and used a broad `as unknown as` result cast. Contract drift could silently label a channel incorrectly. | Source review; no runtime channel guard existed. | Normalize only `DINE_IN`/`TAKEAWAY`; use `satisfies` after the typed mapping. | **FIXED** |
| CC-A01-003 | P2 | `src/components/customer/ItemDetailSheet.tsx:41,189-204` | Callback was declared `void` while the implementation consumed a cart result through `as unknown as`; this hid the actual failure path. | `CustomerQRContainer` returns `CartResult` from `addLine`; the sheet cast it to an ad-hoc shape. | Type the callback as `CartResult | void` and inspect the discriminated result directly. | **FIXED** |
| CC-A01-004 | P2 | `src/components/customer/MenuPreviewSection.tsx:37-41,172-175` | Public `MenuItem` exposes `available`, but filtering read an undeclared `active` field via a cast. Contract drift could expose unavailable items or hide intended items. | `MenuItem` contract has `available`; previous code used `(item as unknown as { active?: boolean })`. | Centralize a compatibility predicate: honor a legacy boolean `active` only when present, otherwise use `available`. | **FIXED** |
| CC-A01-005 | P1 | `supabase/migrations/*` / linked migration history | Local has 34/34 migrations; linked project has only 24/34. QR Quick/I02 FIX01 and R01 migrations are not linked-applied. | `supabase migration list --local` and `--linked`; linked stops at `20261026000200`. | Reconcile target and run the reviewed migration pipeline only after explicit operator authorization and staging preflight. | **OPEN / BLOCKED** |
| CC-A01-006 | P1 | `supabase/migrations/20261027000700_daily_revenue_r01_reconciliation.sql:27-30` | Revenue accounting has no refund ledger or historical category snapshot; current-category joins can change historical grouping. | SQL warning is explicit; R01 integration evidence passes only the supported authority cases. | Owner/accounting decision plus a forward-only ledger/snapshot migration; do not infer missing history. | **OPEN / BLOCKED** |
| CC-A01-007 | P1 | `docs/reports/*release*`, hosted target | Hosted/staging behavior for payment, claim isolation, Realtime scheduler, Storage and Nginx is not verified. | Existing release gates say local PASS and hosted/production NO-GO; no authorized hosted run was performed. | Execute a disposable staging preflight and real browser/API checks before any production decision. | **OPEN / BLOCKED** |
| CC-A01-008 | P2 | `src/components/owner/tables/TableManagementView.tsx` (1,501 lines), `src/components/owner/menu/OwnerMenuItemForm.tsx` (1,462 lines) | Large presentation components mix state, mapping, validation and rendering, increasing change and test cost. | Line-count inventory; UI behavior is currently under active ownership and has broad tests. | Split one cohesive hook/view-model at a time after characterization; avoid mass rewrite. | **OPEN** |
| CC-A01-009 | P2 | `docs/contracts/types.ts` and `src/types/contracts/daily-revenue.ts` | The canonical contract re-exports a UI-specific revenue view with overlapping but different optionality/labels. Future drift can force casts. | Source review of both files and the client mapper. | Define one wire DTO and a separate presentation mapper with explicit names; schedule with UI owner. | **OPEN** |
| CC-A01-010 | P2 | `package.json`, `tests/integration/**` | No single CI script expresses the required full matrix; DB/browser/load suites have different configs and prerequisites. | Scripts expose separate auth/db/http/realtime commands; broad suite is not safely runnable as one command in this audit. | Add a guarded CI matrix and document local prerequisites; do not hide existing failures. | **OPEN** |

## What was deliberately not refactored

Payment verification, QR/session claim SQL, FIFO locking, RLS/ACL, applied migration history, production configuration, Nginx/VPS state, and active UI ownership areas were left untouched. A clean-code rationale alone is insufficient to change those invariants. No runtime mock, test skip, assertion weakening, remote DB write, deploy, push, merge, reset or destructive command was used.

## Regression matrix

| Invariant | Audit result |
|---|---|
| QR Quick/PIN default and session policy snapshot | Source and existing I02 evidence reviewed; no change made; hosted verification not run. |
| Exclusive first-order claim and loser privacy | Existing I01/I02 source/tests reviewed; no change made; hosted verification not run. |
| FIFO and idempotency | Existing order RPC/tests reviewed; no change made. |
| Payment/payOS/webhook and settlement | Existing payment/receipt tests and reports reviewed; no change made. |
| R01 timezone and one-session settlement | Local integration 3/3 PASS; response schema now guarded. |
| Realtime/outbox/voice | Existing source/tests reviewed; no change made; VPS scheduler not verified. |
| Storage ACL/projection | Existing FIX01 evidence reviewed; no change made. |
