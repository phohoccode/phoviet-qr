# TABLE SESSION LIFECYCLE FIX02 - Codex root cause

## Finding

The reported Daily Revenue mismatch is a test-fixture isolation defect, not a revenue RPC defect and not a table-session settlement defect.

The failing assertion expected `netCollected = 777` but received `25467`. The difference is exact:

```text
24690  dine-in fixture from the first test (12345 x 2)
  777  takeaway payment inserted by the third test
------
25467  unfiltered report for 2026-10-27
```

The first and third tests share one random store and clean it only in `afterAll`. The first test settles its dine-in session on the current Ho Chi Minh business date. The third test then asks for an unfiltered report for `2026-10-27`, so the authoritative RPC correctly includes both a `session_settlements` row and a `payments.paid_at` row.

Running the takeaway test alone passed. Running the file in normal order reproduced the failure. The installed function definition confirms that the report intentionally sums both authorities and applies the optional channel predicate to each source.

Evidence is preserved in `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_DAILY_REVENUE_BASELINE.log` (a disposable baseline copy reproduces the failure with exit 1), `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROAD_INTEGRATION.log` (post-fix broad run), and `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_DAILY_REVENUE_SHUFFLE.log` (the reordered post-fix run). The read-only SQL check in `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_REVENUE_SQL_DIAGNOSTICS.log` confirms the `payments.paid_at` and `session_settlements.settled_at` columns and the two timestamp predicates in the installed RPC. The fixture itself fixes the first order at `12345 * 2 = 24690` and inserts the takeaway authority at `777`, so the observed sum is independently reproducible from the source data.

## Correctness decision

No SQL or production report logic should be changed. `payments.paid_at` is the authority for takeaway and `session_settlements.settled_at` is the authority for dine-in. A report without a channel filter is expected to include both channels on the selected business date.

The regression test now requests `channel: "takeaway"`; it still proves paid-at date selection, excludes the pre-payment order, and asserts the takeaway channel projection without depending on Vitest test order.

## Owner workflow implication

Refreshing a table session means closing the old session through the lifecycle command and then opening a new session. It does not mean rotating the PIN. An empty or expired session uses `close-empty`; a session with orders or payment evidence must use the normal bill, settlement, and paid-close flow first. The next open command creates a new session ID and six-digit PIN.
