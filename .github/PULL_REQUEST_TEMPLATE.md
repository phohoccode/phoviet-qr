## Summary

<!-- Briefly describe what changed and why. -->

## Related Issue(s)

<!-- e.g., Closes #123 -->

## Change Type

- [ ] `feat`: New feature
- [ ] `fix`: Bug fix
- [ ] `refactor`: Code refactoring without behavior change
- [ ] `perf`: Performance improvement
- [ ] `docs`: Documentation only
- [ ] `test`: Tests only
- [ ] `chore`: Tooling, build, or maintenance

## Checklist

- [ ] Changes stay strictly within scope (no unrelated refactors or deletions).
- [ ] No secrets, credentials, real customer data, or `.env*` files are included.
- [ ] Server-side / PostgreSQL remains authoritative for pricing, FIFO queue numbers, payments, and authorization.
- [ ] If SQL migrations changed, a new timestamped migration was added (existing migrations untouched).
- [ ] If `cloudflare.config.ts` bindings changed, `npx cf workers types` was rerun.
- [ ] Relevant documentation (`README*`, `docs/`, `CHANGELOG.md`) is updated if behavior, API, or config changed.

## Verification

<!-- List the exact commands you ran and their real outcomes (do not mark checks you did not run). -->

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run test:auth`
- [ ] `npx vitest run --config tests/unit/vitest.config.mts`
- [ ] `npx vitest run --config tests/ui/vitest.config.mts`
- [ ] `npm run test:db` / integration tests (if DB or API changed)
- [ ] `npm run build` / `npm run build:vinext` (if build or runtime changed)

## Screenshots (if UI changed)

<!-- Attach before/after screenshots with synthetic/local data only. -->
