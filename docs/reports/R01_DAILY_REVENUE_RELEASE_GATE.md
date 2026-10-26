# R01 daily revenue — test evidence and release gate

| Check | Result | Evidence |
|---|---|---|
| Real local DB integration | PASS | `docs/reports/evidence/R01_daily_revenue_integration_final.json`, 3/3 |
| Business timezone boundary | PASS | takeaway paid at 00:10 Asia/Ho_Chi_Minh appears on 2026-10-27 |
| Dine-in one-session settlement | PASS | settlement counted once; two line units reconcile |
| Unpaid/empty day | PASS | netCollected 0 |
| Owner/cross-store/invalid date | PASS | forbidden and validation cases |
| CSV | PASS | UTF-8 BOM and formula-prefix escaping |
| Typecheck/lint | PASS | npm scripts exit 0 |
| Refund/accounting completeness | BLOCKED | no refund or invoice adjustment ledger in current schema |
| Hosted/staging deployment | NO-GO | not authorized or verified |

Final verdict: **LOCAL PASS / PRODUCTION NO-GO**. Do not present the report as audited refund-inclusive revenue until a refund ledger and historical category snapshot are implemented.
