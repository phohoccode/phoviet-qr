# CLEAN CODE A01 — Gemini handoff

Batch 1 changed no visual design or endpoint contract. Gemini should only verify the existing customer menu and owner revenue screens against the typed behavior:

- `src/components/customer/MenuPreviewSection.tsx`: public `MenuItem.available=false` must stay filtered; legacy `active` is honored only when a boolean is explicitly present.
- `src/components/customer/ItemDetailSheet.tsx`: a failed cart `addLine` result displays its existing message and does not show the added feedback.
- `src/features/owner/daily-revenue-client.ts`: only `DINE_IN` and `TAKEAWAY` are accepted from the server; malformed data reaches the existing error state.
- No new endpoint, query parameter, response code, or migration is required for this handoff.

Suggested checks: run the two targeted UI test files in `docs/reports/CLEAN_CODE_A01_QA_MATRIX.md`, then perform a browser smoke check against a local disposable environment if available. Do not change the contract to mask malformed data.
