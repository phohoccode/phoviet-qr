# CLEAN ARCH B01 - Before/after metrics

## Measurement and provenance

Recorded pre-B01 worktree line counts; reproducible git-HEAD AST comparator and current AST. HEAD excludes uncommitted FIX01/FIX02; never present HEAD as the exact pre-B01 worktree. Branches are a syntax heuristic, not cyclomatic complexity. Static JSX hashes include normalized nonempty JSX text and ordered string-literal attributes only, not expressions or rendered screenshots. Initial regex hook counts were withdrawn because they omitted generic calls.

Reproduce with `node scripts/clean-arch-audit.mjs` followed by `node scripts/clean-arch-metrics.mjs`. Full values and hashes: [metrics JSON](evidence/CLEAN_ARCH_B01_METRICS.json). Structural inventory: [source JSON](evidence/CLEAN_ARCH_B01_SOURCE_INVENTORY.json).

The recorded initial dirty-worktree line counts are the actual pre-B01 line baseline. Initial regex state/effect counts missed generic hook calls and are withdrawn; no exact pre-B01 AST delta is claimed. HEAD `27ce98b` excludes existing uncommitted FIX01/FIX02 changes and is only the separately reproducible AST comparator below.

## Source inventory

| Measure | Initial worktree | Current |
|---|---:|---:|
| TS/TSX files | 240 | 277 |
| TSX | 83 | 83 |
| TS | 157 | 194 |

B01 ownership: 20 modified source components, 37 new source modules, no deletions. New modules include hooks and pure selectors/formatters. File count increases because responsibilities were extracted; total source-line reduction is not a goal.

## Actual dirty-worktree line comparison

| Component | Pre-B01 lines | Current lines | Reduction |
|---|---:|---:|---:|
| `TableManagementView.tsx` | 1669 | 1125 | 544 (32.6%) |
| `TableBillSettlementSheet.tsx` | 1507 | 1164 | 343 (22.8%) |
| `OwnerMenuItemForm.tsx` | 1324 | 870 | 454 (34.3%) |
| `CustomerQRContainer.tsx` | 886 | 703 | 183 (20.7%) |
| `PreCheckoutReview.tsx` | 962 | 935 | 27 (2.8%) |
| `OwnerMenuView.tsx` | 1022 | 751 | 271 (26.5%) |
| `OwnerOrdersView.tsx` | 813 | 336 | 477 (58.7%) |
| `DailyRevenueReportView.tsx` | 449 | 353 | 96 (21.4%) |
| `TableSessionDialog.tsx` | 841 | 615 | 226 (26.9%) |
| `TableQrModal.tsx` | 539 | 365 | 174 (32.3%) |
| `StoreAdmissionControlCard.tsx` | 647 | 344 | 303 (46.8%) |
| `TableOrderingModeCard.tsx` | 625 | 439 | 186 (29.8%) |
| `TakeawayQrCard.tsx` | 590 | 350 | 240 (40.7%) |
| `TakeawayPaymentView.tsx` | 440 | 283 | 157 (35.7%) |
| `PaymentQrPanel.tsx` | 335 | 256 | 79 (23.6%) |
| `OwnerShell.tsx` | 420 | 232 | 188 (44.8%) |
| `OwnerCategoryDialog.tsx` | 296 | 194 | 102 (34.5%) |
| `AddEditTableDialog.tsx` | 355 | 223 | 132 (37.2%) |
| `TakeawayPickupVerificationDialog.tsx` | 406 | 304 | 102 (25.1%) |

Measured component total: 14126 -> 9842 lines (4284 fewer, 30.3%). This excludes extracted modules and is not a whole-repository size or performance improvement claim.

## Separate HEAD AST comparator

Each cell is **HEAD -> current**. States = useState calls including generics; effects = useEffect/useLayoutEffect calls; async = async function nodes; branches = if/ternary/case/logical/nullish nodes. Counts include JSX presentation decisions. They are not runtime cost or cyclomatic complexity.

| Component | States | Effects | Async | Branches |
|---|---:|---:|---:|---:|
| `TableManagementView.tsx` | 25 -> 7 | 0 -> 1 | 9 -> 0 | 127 -> 79 |
| `TableBillSettlementSheet.tsx` | 21 -> 4 | 2 -> 2 | 7 -> 0 | 177 -> 122 |
| `OwnerMenuItemForm.tsx` | 23 -> 0 | 4 -> 0 | 2 -> 0 | 148 -> 86 |
| `CustomerQRContainer.tsx` | 13 -> 9 | 4 -> 2 | 4 -> 0 | 188 -> 140 |
| `PreCheckoutReview.tsx` | 6 -> 1 | 1 -> 1 | 2 -> 0 | 112 -> 108 |
| `OwnerMenuView.tsx` | 18 -> 7 | 2 -> 1 | 5 -> 0 | 103 -> 53 |
| `OwnerOrdersView.tsx` | 21 -> 3 | 2 -> 1 | 8 -> 0 | 101 -> 24 |
| `DailyRevenueReportView.tsx` | 8 -> 0 | 1 -> 0 | 0 -> 0 | 59 -> 45 |
| `TableSessionDialog.tsx` | 15 -> 2 | 1 -> 1 | 6 -> 2 | 65 -> 32 |
| `TableQrModal.tsx` | 10 -> 1 | 1 -> 0 | 3 -> 0 | 40 -> 15 |
| `StoreAdmissionControlCard.tsx` | 7 -> 0 | 1 -> 0 | 2 -> 0 | 97 -> 39 |
| `TableOrderingModeCard.tsx` | 10 -> 0 | 1 -> 0 | 2 -> 0 | 51 -> 23 |
| `TakeawayQrCard.tsx` | 10 -> 1 | 1 -> 0 | 6 -> 0 | 52 -> 16 |
| `TakeawayPaymentView.tsx` | 9 -> 1 | 2 -> 0 | 4 -> 0 | 89 -> 22 |
| `PaymentQrPanel.tsx` | 3 -> 0 | 1 -> 0 | 2 -> 0 | 38 -> 29 |
| `OwnerShell.tsx` | 9 -> 0 | 2 -> 0 | 2 -> 0 | 49 -> 19 |
| `OwnerCategoryDialog.tsx` | 9 -> 0 | 2 -> 0 | 1 -> 0 | 34 -> 15 |
| `AddEditTableDialog.tsx` | 9 -> 0 | 1 -> 0 | 1 -> 0 | 46 -> 16 |
| `TakeawayPickupVerificationDialog.tsx` | 6 -> 0 | 2 -> 0 | 1 -> 0 | 42 -> 17 |

## Boundaries, duplication and lifecycle

- Static JSX text plus ordered literal-attribute hashes match HEAD for 17/19 components. TableManagementView and TableBillSettlementSheet also contain preserved FIX01/FIX02 UI changes. Hashes exclude dynamic expressions, layout computation and screenshots; they are not visual-equivalence proof.
- No detected runtime import cycles or client-to-server-only paths. Static graph excludes explicit type-only edges and external packages and stops at use-server boundaries; computed dynamic imports are outside the check.
- No detected as-any/as-unknown-as assertion patterns; no imported feature API adapter calls remain in component TSX files. Small direct clipboard presentation handlers remain.
- Removed three demonstrated competing/duplicate read paths: dashboard initial table/QR reads, menu mount/manual read implementation, owner bill independent manual GET. Existing authorized controllers now own refresh. Shared public QR output replaces duplicated table/takeaway output workflows.
- Separate mutation concerns retain their request identities and payloads. Late-upload, table-rotation, PIN-session, expiry and bill-refresh regressions have focused hook tests. This is evidence for those scenarios, not a claim of zero possible races.
- Largest added module: `src/components/owner/settings/use-store-admission.ts`, 321 lines; it owns one admission/CAS settings concern. No extracted module simply replaces an entire original component at equivalent size.

## Not measured

Comparative bundle size, runtime latency, memory, render counts, accessibility certification and pixel-diff baseline: **NOT MEASURED**. Build output and local browser observations establish buildability and tested behavior, not quantitative speed improvement. Broad client DTO schema validation and durable replay after browser restart remain optional hardening.
