# SYSTEM FIX 02 — Regression and Release Gate

## Current result

Source changes are narrow and measured on a dedicated local target. No remote migration, index, retention cleanup, cron or load test ran. Production is **NO-GO**.

## Checks

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | **FAIL — 2 unrelated warnings** | `src/components/owner/orders/QueueHeader.tsx:4,45` unused `Clock`/`formattedTime`; concurrent `QueueHeader.tsx`/`useVoiceControl.ts` edits preserved |
| `npm run typecheck` | **PASS after FIX02 patch** | Next route typegen and `tsc --noEmit` |
| Full unit/auth suites | **PASS after FIX02 patch** | 195 unit, 53 auth; Voice targeted 6/6 PASS |
| Voice event feed semantics | PASS — 6/6 targeted unit tests | Overflow/cursor/scope/receipt fallback preserved |
| Local F002 benchmark | PASS measured | 20 iterations; p50/p95/p99 in evidence JSON |
| Local F004 benchmark | PASS measured | 20 iterations; order-leading partial index selected by plan |
| Local F005 benchmark | NOT MEASURED | Fixture insert hit lock/constraint conditions; cleaned safely |
| Local F003 retention | DEFERRED | No approved policy/cleanup design |
| `npm run test:db` | Historical local run PASS 9/9 | Dedicated local target, before FIX02 patch |
| Realtime publisher test | Historical local run PASS 6/6 | Disposable local DB, before FIX02 patch |
| Payment HTTP smoke | Historical local run PASS | Synthetic local fixture, before FIX02 patch |
| Full integration | Historical local run FAIL 22/181 | Local DB migration/function drift; not a FIX02 optimization failure proof |
| Remote/staging | BLOCKED | Target unclassified; no remote access |

## Business/security regression gate

| Invariant | Status |
|---|---|
| Guest A cannot read guest B Voice/order/payment/receipt | Unit scope tests PASS; full DB matrix BLOCKED by schema drift |
| Voice cursor and overflow semantics unchanged | PASS targeted unit |
| Realtime/polling fallback unchanged | Source unchanged; browser/runtime NOT RUN |
| Owner A/B exception store scope and FIFO claim | Source unchanged; DB integration BLOCKED/DRIFT |
| Bill version/settlement/receipt immutability | No source change; F005 NOT MEASURED |
| Payment verified webhook and FIFO exactly once | No source change; focused historical HTTP PASS, full integration DRIFT |
| Variant server-authoritative pricing | No source change; previous FIX01 tests/unit PASS; full DB drift remains |
| Receipt audit evidence not deleted | No cleanup implementation; PASS by non-change |

## Final decision

**CONDITIONAL GO for source review only:** F002/F004 code/index artifacts are measured on synthetic local data, Voice unit semantics pass, and no security/business bypass was introduced.

**NO-GO for migration deployment/staging acceptance/production:**

- remote target is unclassified;
- migration history/function catalog differs from current workspace;
- F005 has no representative before/after measurement;
- F003 lacks approved retention policy;
- final lint remains blocked by the unrelated QueueHeader warnings; typecheck/unit/auth are green;
- full integration is not green on the current local DB.

## Required next actions

1. Reconcile the seven DB-only migration artifacts or create a fresh local/staging DB from the reviewed migration tree.
2. Rerun lint, typecheck, full unit/auth, DB/integration and HTTP smoke on that reconciled commit.
3. Measure F005 bill-version path with representative dine-in orders and choose predicate versus index only from its plan.
4. Obtain operator approval for F003 retention policy and dry-run cleanup design.
5. Apply migration 00800 only on verified staging/production with lock/rollback plan, then compare the same query plans and metrics.
