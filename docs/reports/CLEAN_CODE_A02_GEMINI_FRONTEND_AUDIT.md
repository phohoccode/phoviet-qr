# CLEAN CODE A02 — Gemini Batch 3 frontend audit

Date: 2026-10-26 (Asia/Ho_Chi_Minh)  
Branch: `clean-code-a02-gemini`  
Scope: `TableManagementView` and `OwnerMenuItemForm` only.

The current checkout was inspected before editing. Codex's dirty server/API files were preserved. No API route, server module, SQL migration, shared contract, remote Supabase target, VPS, payment provider, or deployment was changed.

## Baseline and responsibility map

| Component | Baseline | Responsibilities observed | Main risk |
|---|---:|---|---|
| `src/components/owner/tables/TableManagementView.tsx` | 1,501 lines | Search/filter state; QR rotation selection and fallbacks; table create/edit/delete/toggle/open; idempotent request IDs; QR modal; owner bill snapshot/polling; settlement/close callbacks; PIN lifecycle; exclusive-session recovery; toast/error/loading state; cards and dialogs | Presentation, selectors and action orchestration were interleaved. QR fallback and filter/count rules were difficult to test without mounting the whole view. |
| `src/components/owner/menu/OwnerMenuItemForm.tsx` | 1,462 lines | Create/edit reset; fields and price modes; variants/options; upload/preview/object URL cleanup; validation; payload mapping; optimistic request ID; stale-version/error handling; dialog/side-panel rendering and keyboard close | Form mapping, validation and rendering were coupled. Repeated item-to-draft and draft-to-wire mapping increased drift risk. |

Exact hot spots from the baseline: table QR selector lines 145–181, filter lines 317–327, counts lines 512–516; menu initialization/reset lines 77–200, variant/option handlers lines 236–350, upload lines 356–450, validation lines 453–537, submit mapping lines 539–638.

The real owner-browser characterization also exposed a stale delayed-close timer after a successful save: `onSaved` unmounted the form while its 500 ms close callback remained live. This could close a newly opened edit form during fast operator actions. The timer is now retained in a ref and cleared on unmount; the intended delayed close animation remains unchanged.

## Chosen extraction boundary

The first safe slice is a typed UI-only view-model boundary:

- `table-management-view-model.ts` owns active QR selection, table filtering/counts, and delete eligibility. It preserves the original three-step QR fallback, including rotation lag handling.
- `owner-menu-item-form-model.ts` owns edit/create draft initialization, number formatting/parsing, validation, normalization and create/patch payload mapping. It does not perform I/O or change the API contract.

The component files retain all effects, callbacks, uploads, request-id handling, modal behavior, focus/keyboard behavior and settlement semantics. This deliberately avoids moving side effects until a browser characterization proves the boundary safe.

## Proposed component tree after this slice

```text
OwnerShell
├─ TableManagementView
│  ├─ table-management-view-model (pure selectors/mappers)
│  ├─ AddEditTableDialog
│  ├─ TableQrModal
│  ├─ TableSessionOpenedDialog
│  └─ TableBillSettlementSheet
└─ OwnerMenuView
   └─ OwnerMenuItemForm
      └─ owner-menu-item-form-model (pure draft/validation/wire mapping)
```

Further card/dialog extraction is a follow-up only after mounted owner-browser coverage is available; cosmetic one-line component splitting was intentionally avoided.

## Baseline verification

- `npm.cmd run typecheck` — PASS, exit 0.
- `npm.cmd run lint` — PASS, exit 0.
- `npm.cmd run build` — PASS, exit 0.
- Targeted owner UI suites — PASS, 5 files / 37 tests before the slice.

