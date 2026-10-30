# D01 cleanup plan (dry-run)

This is an analysis-only plan. **No archive or delete action was performed.** Existing H01 implementation/evidence, `.env.example` and other dirty worktree changes were preserved.

## Counts

- KEEP_ACTIVE: **70**
- KEEP_HISTORY: **201**
- ARCHIVE_CANDIDATE: **0**
- DELETE_CANDIDATE: **0**
- REVIEW_REQUIRED: **56**

### Current recommendation

There are **no approved archive/delete operations**. Orphan status, exact duplicate hashes, filename similarity, age or generated-looking names are not sufficient for deletion. H01 evidence and reports remain part of the active audit trail.

## Candidate handling

| Group | Count | Action |
|---|---:|---|
| ARCHIVE_CANDIDATE | 0 | None until explicit path-by-path approval |
| DELETE_CANDIDATE | 0 | None until explicit path-by-path approval |
| REVIEW_REQUIRED | 56 | Manual review; preserve current paths |

## Findings requiring review

- `docs/integration/OWNER_STARTUP_BOOTSTRAP.md` — sensitive-pattern indicator `secret_assignment`; values intentionally omitted. Review the document and rotate/remove any credential according to the project security process before considering publication or relocation.
- Exact duplicate evidence pair: `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json` and `docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json`. Keep both pending manual evidence-chain confirmation.
- Three broken local `file:///` Markdown links and nine raw missing artifact references are listed in `DOCS_D01_REFERENCE_GRAPH.md`; resolve or document them before any move.

## Proposed organization (no moves now)

Keep existing high-value paths stable. Use `docs/README.md` as a future short index only through a separate approved change. Keep `docs/contracts/`, `docs/integration/`, `docs/deployment/`, `docs/design/`, `docs/audits/`, `docs/handoffs/` and `docs/reports/` as current domains. Reserve `docs/archive/` for individually approved historical moves.

## Lifecycle rules

- Canonical operational, contract, security and deployment documents remain at stable paths.
- Historical handoffs, acceptance reports and evidence remain immutable until retention and recovery needs are reviewed.
- Generated output is removable only when reproducible, unreferenced, outside an active evidence chain and explicitly approved by exact path.
- Age, filename similarity, size and orphan status are never sufficient by themselves.
