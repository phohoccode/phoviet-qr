# SYSTEM FIX 02 — Codex Implementation Report

Ngày: 2026-10-25 (Asia/Saigon)  
Commit đầu vào: `1dbdee8737b61805469db8c126c40b1f6d880a32`  
Target đo: dedicated local Supabase loopback; remote `.env.local` không được sử dụng.

## Tóm tắt

- **F002 — FIXED (source + migration artifact):** bỏ exact count trong guest Voice feed, dùng sentinel `MAX_ROWS + 1`; thêm partial index theo `aggregate_id, created_at, id` cho allowlisted topics. Benchmark synthetic p95 giảm từ `51.226 ms` xuống `0.390 ms`.
- **F004 — FIXED (migration artifact, measured):** thêm index exception list theo `store_id, created_at DESC, id DESC` với predicate status; benchmark synthetic p95 giảm từ `18.265 ms` xuống `0.099 ms`.
- **F005 — DEFERRED / NOT MEASURED:** chưa thay đổi bill version/index vì fixture dine-in 10k rows gặp lock/constraint transaction trên local DB đang drift; không tuyên bố tối ưu.
- **F003 — DEFERRED:** chưa có chính sách retention được vận hành/phê duyệt; không tự ý xóa audit.

## Thay đổi

| File | Thay đổi | Trạng thái |
|---|---|---|
| `src/server/voice/event-feed.ts:218-230` | Không gọi `{ count: 'exact' }`; lấy `MAX_ROWS+1`, cắt 100 rows và giữ `overflow` semantics | Implemented |
| `supabase/migrations/20261025000800_query_hotpath_indexes.sql` | Index F002/F004, transactional forward-only artifact, `lock_timeout=3s` | Created, **not applied** to remote/local history |
| `docs/reports/evidence/SYSTEM_FIX_02_QUERY_BENCHMARK.json` | Dataset shape, raw p50/p95/p99, plan summary, cleanup evidence | Created |

Không thay đổi auth/RLS/payment/FIFO/receipt semantics, không thay đổi polling interval, không thay đổi Voice allowlist/cursor/dedupe. Migration không chứa F005 hay F003 cleanup.

## F002 correctness

`recentRows` vẫn lọc đúng `aggregate_id`, allowlisted topics và 120-second overlap; vẫn order `created_at,id`; khi có hơn 100 rows thì `overflow=true` khiến feed disable an toàn như trước. Unit `tests/unit/voice-event-feed.test.ts` PASS 6/6, bao gồm cross-order/topic isolation, cursor binding, receipt fallback, disabled mode và >100-row overflow.

Index được chọn theo plan đo được: `(aggregate_id, created_at, id) WHERE topic IN (...)`. Exact count vẫn dùng seq scan trên workload lớn, nên bỏ count là phần quyết định; index giúp bounded page dừng sớm theo order.

## F004 correctness

Không sửa SQL RPC hay count semantics. Index chỉ phục vụ list exception theo `store_id` và newest `created_at,id`; FIFO claim vẫn dùng path/order riêng. Benchmark dùng 50k exception rows + 50k non-exception rows cùng store, synthetic order/items, sau đó xóa đúng marker và xác nhận orders/items/outbox/session về 0.

Status-leading index ban đầu không được chọn vì plan không dùng khi phải sort toàn bộ exception set. Order-leading partial index cho bounded newest page được chọn theo before/after plan.

## Environment gate và hạn chế

Local Supabase được start từ `supabase/config.toml` project `qr-ordering-p1c02-local`, loopback ports, sau đó stop. Local catalog có 27 migration versions nhưng workspace có 22 files sau khi thêm migration 00800; trước đó DB có bảy versions `20261025000200`–`00700` không có source tương ứng và có thêm Ops Mode functions. Không chạy migration up/reset để che drift. Remote host/project không phân loại nên không đo/đụng remote.

F005 benchmark đã bị hủy khi transaction dine-in synthetic bị lock/constraint; transaction được terminate và local counts được xác nhận về zero. Đây là blocker cho F005 measurement, không phải lỗi nghiệp vụ đã tái hiện.

## Verification

- `npx vitest run --config tests/unit/vitest.config.mts`: **27 files, 195 tests PASS** after FIX02 patch.
- `npx vitest run --config tests/auth/vitest.config.mts`: **9 files, 53 tests PASS** after FIX02 patch.
- `npx vitest run --config tests/unit/vitest.config.mts tests/unit/voice-event-feed.test.ts`: **6/6 PASS**.
- `npm run typecheck`: **PASS** after FIX02 patch.
- `npm run lint`: **FAIL** only because unrelated `src/components/owner/orders/QueueHeader.tsx:4,45` has two unused-variable warnings; `QueueHeader.tsx` and concurrently edited `src/components/voice/useVoiceControl.ts` were outside FIX02 scope and not modified.
- Trước FIX02, full unit/auth/FIX01 đã xanh; sau source patch cần rerun full checks ở release gate.
- F002/F004 SQL benchmark: 20 iterations, p50/p95/p99 ghi trong artifact JSON.
- Cleanup verified: `orders=0`, `order_items=0`, `outbox_events=0`, `table_sessions=0` sau benchmark.

## Rollback/risk

- Code rollback: revert `recentRows` to exact count only after measuring a real need; no domain data changes.
- Index rollback: on an approved target, drop only `outbox_guest_voice_scope_time` and `orders_owner_exceptions_order` after verifying plan/latency fallback. Production creation should use a separately reviewed `CREATE INDEX CONCURRENTLY` operation when lock policy requires it; do not place `CONCURRENTLY` in this transactional migration.
- The migration is not applied automatically. Migration/version drift must be reconciled before applying it.

**Decision:** source optimization is **CONDITIONAL GO** for review; deployment/index application and F005/F003 remain **BLOCKED/DEFERRED**.
