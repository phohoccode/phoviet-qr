# CLEAN CODE A02 — Gemini Batch 3 browser QA

Date: 2026-10-26  
Environment: local Docker Supabase (`127.0.0.1:15421`), isolated Next.js server, Playwright Chromium. No hosted or production target was mutated.

## Real browser evidence

The existing real-browser I02 suite was rerun after the refactor:

```text
node tests/integration/exclusive-session/i02-browser-acceptance.mjs
```

Result: **PASS**, exit 0, 16/16 cases. The suite used independent browser contexts and real local API/DB calls. Evidence: `docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER.json`.

Covered invariants include QR Quick no-PIN entry, first-order exclusive claim, 409 `TABLE_IN_USE` privacy, reload/additional order, idempotent retry, QR Quick with location, checkout-pending occupancy, explicit close/receipt isolation, recovery, admission pause, polling/realtime fallback and 320/375/390/430px overflow checks.

## UI regression matrix

| Case | Evidence | Result |
|---|---|---|
| QR selection after rotation and projection lag | `tests/ui/owner/table-qr-rotation-sync.test.ts` and new model test | PASS |
| Table loading/empty/dialog rendering | `tests/ui/owner/loading-skeletons.test.ts`, `add-edit-table-dialog.test.ts` | PASS |
| Owner table delete/status behavior | `tests/ui/owner/owner-hotfix01.test.ts` | PASS |
| Menu variants/form rendering and upload states | `tests/ui/owner/menu-variants-owner.test.ts`, `owner-hotfix01.test.ts` | PASS |
| Draft, validation and wire mapping | `tests/ui/owner/clean-code-a02-view-models.test.ts` | PASS |
| Real owner table search/QR and menu create/variant browser flow | `tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs` + sanitized evidence | PASS (partial suite) |
| Real owner menu edit/image upload browser flow | Same dedicated fixture; HTTP 201 and `Đã tải lên`, 0 captured console errors | PASS |

The unrun owner-dashboard cases are not claimed as browser PASS. Existing mounted UI assertions remain characterization evidence only; they do not substitute for the missing real-browser owner fixture. No synthetic browser success was added.

The dedicated owner fixture uses an isolated app copy and synthetic local store/user only; it cleans up its fixture and never targets hosted Supabase. Table search/QR, menu create/variant submit, edit and image upload all pass; the upload endpoint returned HTTP 201 and the UI rendered `Đã tải lên` with zero captured console errors. The timer cleanup added in `OwnerMenuItemForm` prevents a previous save timer from closing a newly opened editor. Evidence: `docs/reports/evidence/CLEAN_CODE_A02_OWNER_BROWSER.json`.

