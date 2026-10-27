# CLEAN CODE A02 — Gemini Batch 3 implementation

Date: 2026-10-26  
Scope: controlled frontend decomposition; no behavior or contract change.

## Changed files

- `src/components/owner/tables/TableManagementView.tsx`
- `src/components/owner/tables/table-management-view-model.ts`
- `src/components/owner/menu/OwnerMenuItemForm.tsx`
- `src/components/owner/menu/owner-menu-item-form-model.ts`
- `tests/ui/owner/clean-code-a02-view-models.test.ts`
- `tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs`

The Codex-owned dirty files were not edited.

## Boundaries and behavior preservation

`table-management-view-model.ts` now provides typed `getActiveTableQr`, `filterOwnerTables`, `getOwnerTableCounts` and `canDeleteOwnerTable`. QR resolution still prefers the last active non-retired QR, falls back to the table projection during rotation synchronization, then preserves the legacy active/last fallback. Search normalization, active/occupied/empty/inactive semantics and delete gating are unchanged.

`owner-menu-item-form-model.ts` now provides typed draft initialization, number parsing/formatting, validation, normalized variants/options and create/patch payload builders. The existing Vietnamese validation messages, field names, `requestId`, `expectedUpdatedAt`, price-mode behavior and null/empty serialization are preserved. Upload state, object URL cleanup, ESC handling, animations, server calls and stale-version handling remain in the component.

## Line counts

| File | Before | After | Change |
|---|---:|---:|---:|
| `TableManagementView.tsx` | 1,501 | 1,453 | -48 |
| `OwnerMenuItemForm.tsx` | 1,462 | 1,323 | -139 |
| Extracted typed model modules | 0 | 306 | +306 |

The reduced component size reflects moved responsibilities, not deleted behavior. The model modules are deterministic and independently tested.

## Validation

- `npm.cmd run typecheck` — PASS.
- `npm.cmd run lint` — PASS.
- `npm.cmd run build` — PASS.
- `npx.cmd vitest run --config tests/ui/vitest.config.mts` — PASS, 44 files / 444 tests.
- New characterization/model tests are included in that total; the focused six-file run passed 41/41.
- `git diff --check` — PASS.

The dedicated owner browser fixture reaches table search/QR, menu create/variant submit, edit and image upload with a real local owner session (HTTP 201, `Đã tải lên`, zero captured console errors). The added close-timer cleanup prevents stale save timers from closing a newly opened editor.

No new fetch, polling loop, Realtime subscription, payment arithmetic, API route or backend behavior was introduced.

