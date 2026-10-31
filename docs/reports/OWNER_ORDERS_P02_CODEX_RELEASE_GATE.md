# Owner Orders P02 — release gate

## Ready for staging review

Backend implementation and targeted local P02 gates pass. This is a **conditional staging handoff**, not approval to deploy. No staging or production environment has been changed.

- Apply `20261031000100_owner_orders_p02_pagination.sql` before enabling the new hook/API in an environment.
- Verify the staging owner list for all three tabs, type/status filters, exact total labels, and automatic scroll loading with the manual fallback button.
- Run the migration and API tests against a staging snapshot with at least 500 matching rows and verify FIFO ticket order and deterministic history/payment tie ordering.
- Exercise a 150-row loaded window while inserting an order, changing payment state, reconnecting realtime, switching visibility, and recovering from an expired cursor.
- Confirm rate-limit, authorization, no-store, same-origin, and cross-store checks with the staging identity configuration.
- Replay the complete migration chain with Supabase Storage enabled; the disposable fresh replay attempted locally stopped at an existing HF01 Storage prerequisite. Confirm the P02 drift digest against the expected pre-migration owner function. Do not bypass this guard on a modified hosted function.
- Review actual RPC/query plans and count/sync time at the store's expected history volume, especially held takeaway exceptions and derived summaries. The local history index-path EXPLAIN alone is insufficient for a production scaling decision.
- Resolve or explicitly accept the five existing non-P02 UI test failures. Verify real browser scroll anchoring, automatic loading and observer stability on desktop/mobile with Gemini's UI; API and render tests do not establish that physical behavior.

## Known limits and risks

- Counts are exact at `countAsOf` and can change after the statement; the UI must present refresh/revalidation state honestly.
- Sync is a bounded window operation capped at 10,000 known rows. A larger window intentionally requires explicit revalidation rather than silently claiming completeness.
- The benchmark uses local Supabase and simulated client delay; it is not a production or physical mobile-device measurement.
- No hosted migration, deployment, merge, or provider call was performed.
- Local seeded exceptions are intentionally inert (no pending gateway worker action); use isolated fixtures when testing actual payment transitions.

