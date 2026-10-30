# H01 — QA matrix

Status labels mean PASS (measured green), FAIL (measured red), BLOCKED (not safe to claim), and NOT RUN. All evidence is local-only and scrubbed. The failed attempts remain in `docs/reports/evidence/` rather than being deleted.

| Area / acceptance | Status | Evidence |
|---|---:|---|
| TypeScript typecheck | PASS | `HYBRID_TAKEAWAY_CASH_H01_typecheck-final_2026-10-30T02-27-49-748Z.json`, exit 0 |
| Strict ESLint (`--max-warnings=0`) after final H01 edits | PASS | `HYBRID_TAKEAWAY_CASH_H01_lint-final_2026-10-30T02-27-49-769Z.json`, exit 0 |
| Production build | PASS | `..._build-final_2026-10-30T02-27-49-735Z.json`, exit 0 |
| H01 local real DB happy path, variants, receipt/ticket/outbox, handoff | PASS | `..._h01-final_2026-10-30T02-36-43-514Z.json`: 1 file, 11 tests |
| H01 concurrency same key 2/5/10/20 | PASS | Same evidence: all 11 tests green; assertions enforce one order/receipt/ticket/outbox and exact replay/conflict |
| H01 20 distinct keys FIFO | PASS | Same evidence: 20 unique orders/tickets, authoritative claim order |
| H01 rollback, immutability, outbox replay, cross-store, spoofed authority, ACL | PASS | Same evidence: rollback and security tests green |
| H01 cash revenue per receipt, multiple lines, store-local date | PASS | Same evidence: one CASH transaction per receipt, actor/date reconciliation, empty next-date query and explicit 23:59:59.999+07:00/00:00:00+07:00 boundary |
| QR/payOS cannot use owner_cash handoff | PASS | `..._payos-pickup-isolation-final_2026-10-30T02-38-18-637Z.json`: 2 selected tests passed (36 intentionally skipped); new assertions reject owner_cash for paid accepted and READY QR/payOS orders |
| Clean/upgrade/CRLF/drift migration and ACL | PASS | `..._migration-h01_2026-10-30T02-05-31-793Z.json`, 1 file/1 test |
| First migration run | FAIL (fixed) | `..._migration-h01_2026-10-30T02-05-13-755Z.json`: pre-existing report body whitespace marker; subsequent clean run green |
| Unit regression | PASS | `..._unit_2026-10-30T01-59-12-589Z.json`: 33 files, 244 tests |
| Auth regression | PASS | `..._auth_2026-10-30T01-59-12-608Z.json`: 10 files, 55 tests |
| DB regression | PASS | `..._db_2026-10-30T02-00-15-193Z.json`: 2 files, 9 tests |
| Integration HTTP/realtime snapshot | PASS (isolated rerun) | `..._integration-http-snapshot_2026-10-30T02-10-40-338Z.json`: 1 test green |
| Full integration suite | PASS | `..._integration-final_2026-10-30T02-28-40-595Z.json`: 30 files, 215 tests, exit 0. Earlier concurrent-build failure is retained as historical evidence only |
| Existing full UI suite | BLOCKED baseline | Final `..._ui-final_2026-10-30T02-27-49-751Z.json`: 43 files/461 passed/6 failed, including the new passing CASH/PAYOS label assertion. Isolated HEAD baseline reproduced 460/466 and the same 6 failures in `..._baseline-ui_2026-10-30T02-12-36-967Z.json` |
| H01 CASH/PAYOS method card | PASS | `..._focused-ui_2026-10-30T02-30-00-701Z.json`: 1/1, both server methods/amounts/counts rendered separately |
| H01 Chromium owner journey | PASS | `..._browser-final_2026-10-30T02-31-21-012Z.json` records command/exit 0; child `..._browser_2026-10-30T02-31-22-974Z.json`: real login, menu/cart, server quote, commit/drop/reload lookup, no guest cookie, owner phone-less handoff |
| Live/staging provider/payOS verification | BLOCKED / NOT MEASURED | No hosted credentials, staging run or live payOS call was performed |
| Browser visual/accessibility audit beyond scripted journey | NOT RUN | No claim of pixel/accessibility sign-off |
| Cash-specific private WS/voice audible notification/dedupe browser scenario | NOT RUN | H01 Chromium uses realtime disabled; outbox creation is asserted. Shared transport/polling regression is separate evidence |
| Real H01 publisher failure/recovery | NOT RUN | H01 DB test increments retry bookkeeping and verifies financial replay; it does not force a publisher outage |
| Final source/evidence audit | PASS | `..._final-audit_2026-10-30T02-39-04-409Z.json`: git diff --check exit 0, 48 JSON artifacts parsed, credential scan matched zero files, SHA-256 working-tree inventory |

## Security and negative cases

The H01 DB suite covers unauthenticated/`anon`/`authenticated` RPC denial, RLS receipt denial, cross-store owner denial, spoofed `storeId`/`ownerId`/`paid`/`role`/`amount`, false attestation, price/variant/quantity/availability/channel conflicts, no writes on rejection, duplicate fingerprint conflicts, and guest pickup isolation. The Chromium run additionally exercised HTTP 401 without Auth, exact Origin rejection, server quote before any order, and absence of guest capability/cookie. Guest payOS and existing FIFO/realtime suites are regression evidence above; no live provider claim is made.

## Known non-H01 UI baseline

The six UI failures are the existing admission-control wording, revenue reconciliation banner returning an empty render, and payOS expired-renewal loading assertion. A clean `git archive HEAD` fixture produced the same six failures, so they remain a release risk outside this H01 workstream and must be fixed/accepted separately before a global UI gate is green.

## Final interpretation

The 30-file full integration run had 215 tests; the subsequent focused H01 run includes the newly added midnight test (11/11), and the selected payOS pickup run verifies the newly added owner_cash-bypass assertions. These counts overlap and must not be added together as unique tests. Build/typecheck/lint evidence applies to the final runtime source; later edits added tests, audit scripts and reports only. Existing regression writers' legacy JSON artifacts were preserved under timestamped H01 snapshot names, then restored to their original baseline bytes.
