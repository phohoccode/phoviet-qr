# D01 docs audit summary (dry-run)

Snapshot: 2026-10-30T02:50:34.427900+00:00. This is the navigation/index file for the D01 audit. No file was deleted or moved.

## Result

The repository contains **327 docs files** totaling **4,419,345 bytes** across **11 directories**. The frozen input snapshot excludes the D01 output directory itself.

| Decision | Count |
|---|---:|
| KEEP_ACTIVE | 70 |
| KEEP_HISTORY | 201 |
| ARCHIVE_CANDIDATE | 0 |
| DELETE_CANDIDATE | 0 |
| REVIEW_REQUIRED | 56 |

**Safe deletion now: 0 files. Archive now: 0 files.** Any future archive/delete requires exact path-by-path approval.

## Output files

- [`DOCS_D01_INVENTORY.md`](DOCS_D01_INVENTORY.md) · [`DOCS_D01_INVENTORY.csv`](DOCS_D01_INVENTORY.csv)
- [`DOCS_D01_REFERENCE_GRAPH.md`](DOCS_D01_REFERENCE_GRAPH.md)
- [`DOCS_D01_CLEANUP_PLAN.md`](DOCS_D01_CLEANUP_PLAN.md)
- [`DOCS_D01_APPROVAL_CHECKLIST.md`](DOCS_D01_APPROVAL_CHECKLIST.md)

## Reference/safety metrics

- Verified inbound-reference documents (resolved/full/relative matches): **256**
- Orphan candidates (not safe-delete proof): **71**
- Broken local Markdown links: **3**
- Raw missing artifact references: **9**
- External URLs not fetched: **8**
- Exact duplicate groups: **1**
- Near-duplicate pairs above threshold: **0**
- Sensitive indicator paths (values omitted): **1**
- Hidden entries / symlinks under docs: **0 / 0**

## Ten priorities

1. Review untracked H01 reports/evidence as one audit chain before any cleanup.
2. Manually repair or document the three broken local file links.
3. Verify the nine raw missing artifact references against retention needs.
4. Keep contracts, payment/security, migration, FIFO and release-gate material protected.
5. Review external GitHub/wiki/PR/bookmark references outside this repository.
6. Review `docs/integration/OWNER_STARTUP_BOOTSTRAP.md` without copying any sensitive value.
7. Keep generated evidence immutable until retention is signed off.
8. Confirm whether the exact FIX01/FIX02 duplicate pair has distinct evidentiary meaning.
9. Re-run inventory after H01 changes settle to avoid stale status.
10. Validate links and evidence after any future approved move.

## Open questions

1. Which external GitHub/wiki/PR/bookmark references must be retained?
2. What retention period is required for evidence and handoff artifacts?
3. Should generated evidence be archived by release/phase after a signed retention decision?
4. Which missing artifact references should be restored, documented as unavailable, or retained as historical snapshots?
5. Which exact paths, if any, should be approved for archive or deletion?

**Stopping point:** this pass intentionally waits for explicit path-by-path approval before any move or deletion.
