# SYSTEM AUDIT A01 — Codex Full Repository Audit

Ngày audit: 2026-10-25 (Asia/Saigon)  
Chế độ: **AUDIT ONLY / REPORT-ONLY**. Không sửa source runtime, migration, RLS, dữ liệu, env, lockfile, dependency hay deployment.

## Format summary bắt buộc

**AUDIT SCOPE:** Next.js App Router/TypeScript/Tailwind UI; customer QR, menu, cart, dine-in/PIN/session; takeaway/payOS/payment webhook/pickup; owner auth/dashboard/FIFO/settlement/receipt; Realtime Broadcast/outbox/polling; Smart Voice; Supabase migrations/RPC/RLS/grants/Storage/cron; tests, scripts and deployment files. Không kiểm tra được DB runtime hosted, provider live, browser device/audio và load benchmark được cấp quyền.

**COMMIT:** `10a655ef62307980a77afe45f322bae7dd8b06b0` (`main`). Baseline bắt đầu với working tree sạch; trong khi audit có các file UI xuất hiện thay đổi từ tiến trình khác: `src/components/owner/OwnerShell.tsx`, `src/components/owner/OwnerTabSkeletons.tsx`, `src/components/owner/orders/OrderDetailPanel.tsx`, `src/components/owner/orders/OrderQueueCard.tsx`, `src/components/owner/orders/OwnerOrdersView.tsx`, `src/components/owner/settings/StoreAdmissionControlCard.tsx`, `src/components/owner/settings/TakeawayQrCard.tsx`, `src/components/owner/settings/VietQrPaymentSettingsCard.tsx`. Audit không chỉnh sửa hoặc ghi đè các file này.

**ENVIRONMENT:** source audit local trên Windows, Node `v22.13.1`, npm `10.9.2`; package yêu cầu Node `>=22.13.1 <23`. Supabase CLI báo local services đang **stopped** và workspace có linked project/config remote, nhưng target runtime không được xác minh là local/staging/production. `.env.local` có các biến server/payment/key ở trạng thái present; giá trị không được in. `DATABASE_URL` không có. Không gọi remote DB, provider thật, migration, seed, reset, webhook hay load test.

**BASELINE:** lint **PASS** (`npm run lint`); typecheck **PASS** (`npm run typecheck`); unit **FAIL** (`25 files, 193/194 tests`, `tests/unit/cart/domain.test.ts` còn kỳ vọng thiếu `variantId`); auth **PASS** (`9 files, 53/53`); integration/db/browser **BLOCKED / NOT_RUN** vì local Supabase dừng và remote target chưa xác minh; production build **NOT_RUN** để tránh prerender/network ngoài target đã xác minh; `npm audit --omit=dev --json` **PASS** (0 production advisories).

**CONFIRMED FINDINGS:** P0=0, P1=1, P2=6, P3=0. Chi tiết trong `SYSTEM_AUDIT_A01_CODEX_FINDINGS.md`.

**SUSPECTED / UNVERIFIED:** application-level login brute-force limit phụ thuộc Supabase Auth quota chưa được chứng minh; hosted RLS/ACL/function bodies chưa được đọc; payOS webhook registration/signature/live reconciliation chưa chạy; p95/lock/pool/Realtime latency và 20/50/100-client load chưa đo.

**SUPABASE HOTSPOTS:** public menu/QR/session verification; owner order list/count/FIFO claim; dine-in bill/settlement/receipt; takeaway checkout/payment polling/webhook/reconciliation/pickup; outbox publisher; guest voice feed; owner realtime authorization. Query inventory và index proposals ở `SYSTEM_AUDIT_A01_SUPABASE_QUERY_REVIEW.md`.

**TOP 5 ACTIONS (evidence + risk + regression test):**

1. Cấu hình và giám sát reconciliation worker, pg_cron outbox publisher/archive trên target đã xác minh. Bằng chứng `vercel.json:2-4`, `supabase/operations/realtime_scheduler.sql:1-10`, payment handoff ghi rõ scheduler chưa được cài. Rủi ro là pending payment/pickup và realtime outbox bị kẹt. Test: local/staging canary kiểm tra webhook retry, pickup recovery, outbox health và cron run log.
2. Chạy negative cross-store/cross-session authorization trên local/staging mới, rồi kiểm tra RLS/ACL/function grants trong DB thật. Rủi ro BOLA/tenant leak nếu migration deployed khác repo. Test: owner A/B, guest A/B, session cũ/mới, revoked/expired receipt và private channel.
3. Đo EXPLAIN (không ANALYZE trên production) cho voice outbox, owner exceptions/counts và bill version; chỉ sau đó áp dụng index đề xuất. Rủi ro write amplification/lock khi tạo index. Test: plan dùng đúng index, p95 và rows scanned trên dataset staging.
4. Chặn release khi unit contract drift chưa được xử lý: `prepareOrderDraft` phát `variantId` nhưng test còn whitelist cũ. Rủi ro CI đỏ hoặc client/server contract không đồng nhất. Test: single-price và variant-price cart/order contract.
5. Bổ sung policy retention/index cho receipt read audit và response security headers sau review deployment. Rủi ro DB growth và thiếu defense-in-depth. Test: audit write rate/retention job, CSP report-only rồi enforce, HTTPS HSTS canary.

**RELEASE VERDICT:** **NO-GO** cho release/production enablement ở trạng thái audit này: còn một P1 operational gap, unit baseline đỏ và DB/provider/runtime chưa được xác minh.

**FIXES APPLIED:** **NONE (audit-only).**

## Phạm vi và phương pháp

Repository có `src/app` với customer/owner pages và 28 route handlers; `src/server` có auth, security, QR/session, menu, orders, payments, pickup, realtime, voice; `supabase/migrations` có 21 migration từ foundation đến menu variants; `supabase/operations/realtime_scheduler.sql` là vận hành thủ công; `tests` có unit/auth/integration/db/ui/load suites.

Các lệnh an toàn đã chạy: `git status --short`, `git rev-parse HEAD`, đọc `package.json`/scripts, `npm run lint`, `npm run typecheck`, `npx vitest run --config tests/unit/vitest.config.mts`, `npx vitest run --config tests/auth/vitest.config.mts`, `npm audit --omit=dev --json`, các `rg` catalog source/SQL và `supabase status`. `git diff --check` chỉ báo một blank line ở EOF trong file UI đang được tiến trình khác sửa; audit không chạm file đó. Không chạy lệnh có thể seed/reset/migrate, không chạy `npm run dev/start` vì có pre-hook bootstrap, không chạy integration có service-role/DB khi target chưa xác minh.

## Data flow và trust boundaries

```mermaid
flowchart LR
  QR[Customer scans QR] --> R[QR/menu resolution]
  R --> G[HttpOnly guest cookie + browser/grant proof]
  G --> O[Order/cart API]
  O --> RPC[Service-role RPC with DB locks/RLS ACL]
  RPC --> DB[(Supabase PostgreSQL / FIFO / snapshots)]
  DB --> PI[Payment intent]
  PI --> W[Signed payOS webhook]
  W --> IN[Webhook inbox + idempotent process]
  IN --> FIFO[Verified payment enters FIFO]
  DB --> OB[Committed outbox]
  OB --> RT[Private owner Broadcast]
  RT --> OD[Owner dashboard]
  DB --> POLL[Authorized GET/poll fallback]
  POLL --> CD[Customer/owner snapshot]
  DB --> V[Voice event feed, reauthorized per request]
  DB --> SET[Owner settlement / receipt capability]
  SET --> RC[Closed immutable receipt]
```

Trust boundaries are the browser, guest bearer cookie/proof, owner Supabase Auth cookie, Next.js server, service-role RPC boundary, PostgreSQL security-definer/ACL boundary, payOS, Supabase Storage and Realtime. Payment redirect/status polling is not treated as payment authority in source; signed webhook plus DB ledger is the authority.

## Inventory and documented-vs-implemented-vs-tested

| Area | Implemented evidence | Current test evidence | Audit status |
|---|---|---|---|
| Owner identity/tenant | `verifyOwner`, `requireApiOwner`, owner-scoped RPC inputs and membership recheck | auth suite PASS; hosted DB not inspected | Implemented locally; hosted verification blocked |
| Guest QR/PIN/session | `p2_execute`, PIN RPCs, HttpOnly cookie, browser/grant hashes | unit/auth PASS; DB/integration not run this turn | Code present; runtime blocked |
| Dine-in FIFO | `p3_order_execute`, `p3_owner_orders_execute`, ticket counter/indexes | prior local reports document passes; current integration not run | Historical local evidence only |
| Takeaway/payOS | `p4_checkout`, `p4_ingest`, `p4_process`, official `@payos/node` adapter | payOS unit not part of this baseline; live provider explicitly not run | Live activation blocked |
| Pickup | HMAC/AES credential, payment gate, atomic complete RPC | current integration not run | Code present; runtime blocked |
| Settlement/receipt | `p5_session_execute`, receipt access/TTL and immutable snapshots | current integration not run | Code present; runtime blocked |
| Menu variants | migration `20261025000100_menu_variants.sql`, cart/server validators | unit baseline fails on variant field expectation | Contract drift confirmed |
| Realtime/outbox | migration 020, private channel auth, polling fallback | old local report claims local pass; scheduler deployment absent in repo | Operational gap confirmed |
| Smart Voice | encrypted cursor, per-request authorization, guest feed | voice tests not run this turn | Code present; DB/runtime blocked |
| Storage | Sharp magic/size/pixel checks, owner-scoped paths, cleanup route | owner storage integration not run | Code present; cron target blocked |
| Headers/observability | request correlation, no-store API headers | lint/typecheck PASS | CSP/HSTS absent in repo |

## Security and correctness results

The source consistently uses server-only boundaries for service-role clients (`src/lib/supabase/server.ts:15-49`, payment/order/menu database adapters) and owner membership checks (`src/server/auth/verify-owner.ts:15-38`). Public order, payment, receipt and voice routes require guest context; owner mutation routes call `requireApiOwner`, `checkOrigin` and `noQuery` where applicable. SQL migrations revoke RPC execution from `public,anon,authenticated` and grant service-role for sensitive RPCs. These are source-level controls; deployed ACL/RLS remains unverified.

PayOS code validates server-only configuration, HTTPS return origin in production, provider host, amount/account/currency/status, signed webhook data and idempotent inbox/transaction keys (`src/server/payments/payos.ts:13-35,69-125`; `supabase/migrations/20261024001200_payment_review_queue.sql:192-263`). Takeaway ticket assignment is gated by verified payment in DB (`supabase/migrations/20261024001000_takeaway_payments.sql:114-131,246-257`). Receipt access is separated from active ordering grant and is bounded by DB policy plus browser TTL (`supabase/migrations/20261024001600_closed_session_receipts.sql:20-45,81-94,193-232`).

The confirmed gaps are operational scheduling, index/retention coverage, missing global security headers and the red unit contract. No P0 exploit was proven from static source. Live cross-store/cross-session negative tests and RLS inspection are blocked by the target condition and must not be inferred from old reports.

## Performance conclusions and measurement limits

The repository has useful tenant/status/FIFO partial indexes, operation idempotency, cursor pagination and no-store request fetches. However, no current `EXPLAIN (FORMAT JSON)`, `pg_stat_statements`, pool saturation, lock wait, payload size, p95/p99 or client load result was collected. The query review therefore labels current/proposed plans as **NOT MEASURED** and gives conditional DDL only. Do not execute those statements until staging/local target, data shape, plan and lock window are approved.

## Coverage blind spots / blocked work

DB runtime not inspected; local Supabase services are stopped and `.env.local` resolves to a remote configuration whose environment classification was not verified. No production/staging mutation, migration, seed, webhook, payment, browser E2E, audio-device test, Supabase Storage live test, Realtime hosted test or 20/50/100-client load was run. Existing reports under `docs/reports` and `docs/handoffs` are point-in-time local evidence and do not prove current deployment.

## References

See `SYSTEM_AUDIT_A01_CODEX_FINDINGS.md` for finding cards, `SYSTEM_AUDIT_A01_SUPABASE_QUERY_REVIEW.md` for hot paths/index proposals, and `SYSTEM_AUDIT_A01_REMEDIATION_PLAN.md` for waves/checkpoints. Relevant source references include `package.json`, `vercel.json`, `src/server/security/*`, `src/server/payments/*`, `src/server/voice/event-feed.ts`, `supabase/migrations/*.sql`, and `supabase/operations/realtime_scheduler.sql`.
