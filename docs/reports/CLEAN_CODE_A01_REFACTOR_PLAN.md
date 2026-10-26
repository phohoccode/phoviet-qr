# CLEAN CODE A01 — Refactor plan

The plan is intentionally incremental. Each batch has a narrow ownership boundary, a measurable invariant, and a rollback that reverts only that batch.

| Batch | Files / owner | Expected invariant | Risk and validation | Rollback |
|---|---|---|---|---|
| 0 — characterization | Existing auth, unit, R01 and UI suites; Codex | Baseline counts and release gates are recorded before edits. | Low; run typecheck, lint, build, auth, unit, targeted UI and R01 DB tests. | Revert only audit artifacts if baseline capture is rejected. |
| 1 — trust-boundary/type cleanup | `src/lib/validations/daily-revenue.ts`, `src/server/reports/daily-revenue.ts`, `src/features/owner/daily-revenue-client.ts`, `src/components/customer/MenuPreviewSection.tsx`, `src/components/customer/ItemDetailSheet.tsx`; Codex | Malformed R01 RPC data fails closed; no `as unknown as` remains in the touched paths; unavailable menu items remain unavailable; cart errors still render. | Low; unit 30/207, targeted UI 32/32, R01 integration 3/3, typecheck/lint/build. | Revert the five source files and the new validation test together. |
| 2 — server service boundaries | Owner/API service modules; Codex | Route handlers remain transport-only and domain functions expose typed DTOs. | Medium; requires characterization of every affected route and auth/RLS tests. | Per-service revert; no migration in this batch. |
| 3 — frontend hooks/view models | `TableManagementView`, `OwnerMenuItemForm`, revenue view; Gemini/Codex coordinated ownership | Rendering and state transitions stay behavior-equivalent; no new fetch/subscription or focus regressions. | Medium/high; browser and accessibility tests required. | Revert one component split at a time. |
| 4 — SQL/index/infra | Only a reviewed forward migration and runbook; DB owner | No lock, RLS, accounting or historical-data semantic change without evidence. | High; disposable/staging preflight, EXPLAIN and concurrency checks. Never edit applied SQL. | Forward fix or safe admission pause; never reset/drop production. |
| 5 — observability/CI | `package.json`, CI and redacted evidence; platform owner | Required suites are explicit, secrets are redacted, and failures remain visible. | Medium; validate on clean local environment and disposable staging. | Revert CI/docs only; preserve application behavior. |

Batch 1 is complete. Batches 2–5 remain planned work and require their own characterization before edits. P1 accounting and hosted migration blockers are decisions/operations, not clean-code refactors.
