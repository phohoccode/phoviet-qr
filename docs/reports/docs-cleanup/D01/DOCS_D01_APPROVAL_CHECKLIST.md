# D01 approval checklist

**Dry-run only. Nothing below is approved or executed.** Approval must name exact paths; wildcards are not valid.

## Archive approval

- [ ] None proposed in this first pass.

## Delete approval

- [ ] None proposed in this first pass.

## Review-required paths

The complete per-file list, hashes, status, references, classification, risk and confidence is in [`DOCS_D01_INVENTORY.csv`](DOCS_D01_INVENTORY.csv). The following findings need human review before any cleanup decision:

- `docs/integration/OWNER_STARTUP_BOOTSTRAP.md` — sensitive-pattern review; values omitted.
- `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json`
- `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json`
- Three broken local file links and nine raw missing artifact references listed in [`DOCS_D01_REFERENCE_GRAPH.md`](DOCS_D01_REFERENCE_GRAPH.md).

No path from the inventory may be moved or deleted without a later explicit approval message naming it exactly.

## Required approval format for a later pass

`Archive exactly: docs/...; Delete exactly: docs/...; keep all other paths unchanged.`

Before any approved operation, rerun status/reference checks, verify the path is unchanged since this snapshot, use `git mv` only for approved tracked paths, preserve redirects/stubs where needed, and produce an execution report.
