# P01 Menu add-on deletion

Verified on a disposable local Supabase project on 2026-11-23. The working tree's pre-existing deletions under `docs/` were preserved. Verification used an isolated source copy with the original contracts and test fixtures recovered from `HEAD` and generated local auth and encryption settings.

## Root cause

The trash button removes the row from the draft, and the form sends the remaining options as an ordered array in `PATCH /api/owner/menu/[id]`. The RPC then sets `active=false` for omitted options. The owner projection intentionally includes unavailable options so that the owner can put them back in stock. It therefore returns both deleted and out-of-stock rows in the committed PATCH response and subsequent GET. The editor rehydrates exactly those returned rows. [Draft removal](../../src/components/owner/menu/use-owner-menu-item-draft.ts#L107) / [Form payload](../../src/components/owner/menu/owner-menu-item-form-model.ts#L221) / [API route](../../src/app/api/owner/menu/%5Bid%5D/route.ts#L16) / [Previous RPC](../../supabase/migrations/20261025000100_menu_variants.sql#L177) / [Previous owner projection](../../supabase/migrations/20261026000500_fix01_menu_projection.sql#L36)

## Write and read contract

- If a menu PATCH omits `options`, the RPC leaves all options as stored. If it includes `options`, the array is the complete ordered list including retained out-of-stock options. An empty array removes every add-on. Existing IDs must belong to the same item and store and be unarchived. New options omit the ID. Retained IDs stay stable and array position controls the order.
- The RPC archives omitted rows by setting `archived_at` and `active=false` in the same transaction as the item update, option writes, operation receipt, audit event and menu revision. A constraint keeps archived rows unavailable. The store and item locks, original `expectedUpdatedAt` CAS and actor-bound `requestId` replay still apply. A current-version command with an archived ID fails validation. A stale version returns HTTP 409. An identical replay returns its original committed snapshot.
- Owner GET hides archived rows and includes unarchived out-of-stock options. Public GET shows only unarchived available options. Checkout already validates availability in its transaction and returns the existing controlled validation error for a stale add-on selection. Historical `order_items.options_snapshot` keeps the original option ID, name and price. The migration keeps all option rows and changes no order records, variant semantics, or access grants.
- The editor prevents duplicate submit, reuses the request ID for retry of the same draft, and retains the draft on failure. After a successful response the owner view reloads from its no-store menu query. The read sequence rejects older responses and the reopening editor uses the fetched record. Existing triggers advance the revision returned on the next guest read. The owner menu view has no separate Realtime menu state to merge.

Sources for the new behavior are the [migration](../../supabase/migrations/20261123000100_menu_addon_archive.sql), [validation](../../src/lib/validations/menu.ts), [submit hook](../../src/components/owner/menu/use-owner-menu-item-form.ts), [owner menu view](../../src/components/owner/menu/OwnerMenuView.tsx), [read sequence](../../src/components/owner/menu/use-owner-menu-data.ts), and [checkout SQL](../../supabase/migrations/20261026000200_exclusive_table_session_i01.sql#L182).

## Reproduction and evidence

The browser fixture began with `Pearl`, `Ice`, `Milk` (out of stock) and `Foam`. An unsaved removal was discarded on cancel. The subsequent save removed `Ice` and `Foam`, leaving `Pearl` and `Milk` in the PATCH request. The following evidence omits all cookies, headers, user identifiers and keys.

| Observation | Before migration | After migration |
| --- | --- | --- |
| PATCH status and submitted options | 200, `[Pearl, Milk]` | 200, `[Pearl, Milk]` |
| PATCH response and reopened editor | `[Pearl, Ice, Milk, Foam]` | `[Pearl, Milk]` |
| Hard reload and new authenticated Chromium context | `[Pearl, Ice, Milk, Foam]` | `[Pearl, Milk]` |
| Stored state of removed rows | Retained with `active=false`, indistinguishable from out of stock | Retained with `active=false` and `archived_at` set |
| Public menu | `[Pearl]` | `[Pearl]` |

In Chromium, two submit events in one turn produced one PATCH. Two editor sessions started at the same version. After the first committed a removal, the second got HTTP 409, kept its unsaved draft visible, and reopened to the first session's committed result.

The database regression test also covers deletion of one option and all options, reordering existing IDs, adding and renaming an option, editing its price and toggling stock. It checks omitted fields, request replay, stale item stamps, invalid option IDs, wrong-store and nonmember rejection, transaction rollback, a deliberate stale checkout selection, and an accepted order's unchanged option snapshot. The HTTP smoke expectation now checks an empty owner response and retained DB row. [Menu integration](../../tests/integration/menu/menu.test.ts) / [HTTP smoke](../../tests/integration/menu/http-smoke.mjs)

## Verification results

| Check | Result |
| --- | --- |
| Menu database regression | Before the fix, 13 passed and one failed because the write response included both omitted options. After the fix, all 14 passed. |
| Menu, dine-in orders, payOS and takeaway cash integration | 89 tests passed across 4 suites. The payment suites use local fixtures. |
| Auth, DB, focused unit and UI suites | 90 auth, 9 DB, 77 unit and 28 UI tests passed. |
| Migration | Applied on the local database after all 42 predecessor migrations. PostgreSQL recorded 43 migrations. |
| HTTP smoke | Passed with generated local keyrings. The smoke assertion now matches the existing public menu revalidation header. |
| Chromium | Confirmed save, re-open, reload, new session, cancel, duplicate submit and stale-edit handling with real local Auth and route handlers. |
| TypeScript, ESLint and build | Typecheck, lint and full production Docker build passed. The Windows Next.js advisory check for the existing pinned version interrupted a first run. The test ran successfully on rerun. |

## Rollout and rollback

Apply the forward migration before rolling out the application. The existing application can consume the new menu projection because the wire shape stays the same. For app rollback, keep the database migration and archive markers in place. Any database rollback should be a reviewed forward corrective migration that preserves archived IDs as unavailable and excluded from menu reads. The migration runs in a transaction and sets a three-second lock timeout. If the predecessor RPC definition has drifted or a busy table prevents the lock, resolve that discrepancy and retry the migration as a whole.

Rows made inactive before P01 could represent either a previous deletion or an intentional stock toggle. The migration preserves both as editable unavailable rows. Remove confirmed legacy deleted rows from the owner editor once after rollout. This avoids silently archiving intentionally unavailable options.
