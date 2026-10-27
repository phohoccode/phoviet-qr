# CLEAN CODE A02 — Gemini → Codex handoff

## Interface compatibility

No public endpoint, request DTO, response DTO, shared contract, auth boundary, settlement operation or migration changed. Codex's API handoff remains valid. The new modules are UI-only and import the existing contract types.

## Files and ownership

```text
src/components/owner/tables/TableManagementView.tsx             modified
src/components/owner/tables/table-management-view-model.ts      added
src/components/owner/menu/OwnerMenuItemForm.tsx                 modified
src/components/owner/menu/owner-menu-item-form-model.ts          added
tests/ui/owner/clean-code-a02-view-models.test.ts                added
tests/integration/exclusive-session/clean-code-a02-owner-ui-browser.mjs added
```

The worktree still contains the pre-existing Codex server/API changes and `README.md` modification; those were preserved and are not part of this frontend handoff.

## Contract assumptions

- `OwnerQrCode` may be temporarily stale during rotation; table projection remains a valid UI fallback.
- `OwnerMenuItem` uses the existing optional `priceMode`/variants surface.
- Empty image/description values remain serialized as `null`; variant mode sends the normalized variant list and its default price.
- `requestId` is retained for command retry; edit payloads retain `expectedUpdatedAt`.

## QA

`npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, and all UI Vitest suites pass (44 files / 444 tests). The real local I02 Playwright suite passes 16/16. The dedicated local owner fixture passes table search/QR, menu create/variant submit, edit and image upload (HTTP 201, `Đã tải lên`, zero captured console errors). Hosted/production evidence remains unproven.

