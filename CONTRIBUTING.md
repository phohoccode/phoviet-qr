# Contributing

Thank you for your interest in contributing to **Phở Việt QR Ordering**.

> **Licensing notice:** This repository does not currently include a `LICENSE` file and `package.json` sets `"private": true`. Before submitting substantial external contributions, please confirm licensing terms with the repository maintainer.

## Prerequisites

- **Node.js:** `>= 22.13.1 < 23` (use `>= 22.19.0` when working with `cf` / Cloudflare Workers tooling)
- **npm:** `>= 10.9.2 < 11`
- **Supabase CLI + Docker:** Required only for database and integration tests

## Setting Up Locally

1. Fork or clone `https://github.com/phohoccode/PhoViet-QR.git`.
2. Install dependencies strictly from the lockfile:

   ```bash
   npm ci
   ```

3. Copy `.env.example` to `.env.local` and configure local/sandbox values. Never commit `.env*` or `.dev.vars*` files.
4. Start the local stack if testing database or Realtime flows:

   ```bash
   npm run supabase:start
   npm run db:migrate
   npm run db:seed
   ```

5. Start the dev server:
   - Next.js: `npm run dev`
   - Cloudflare Workers (`vinext`): `npm run dev:vinext`

## Branching & Commit Conventions

- Create a descriptive branch from `main` (for example: `feat/short-name`, `fix/short-name`, `docs/short-name`).
- Follow Conventional Commits style matching the repository history (`feat:`, `fix:`, `refactor:`, `perf:`, `style:`, `docs:`, `chore:`, `test:`), optionally with a scope such as `fix(payment): ...` or `feat(owner): ...`.
- Keep changes focused and scoped; avoid bundling unrelated refactors or formatting churn.

## Code Standards & Verification

Run the checks relevant to your change before opening a pull request:

```bash
npm run typecheck
npm run lint
npm run test:auth
npx vitest run --config tests/unit/vitest.config.mts
npx vitest run --config tests/ui/vitest.config.mts
```

For database, migration, Realtime, or payment changes, also run against isolated local Supabase:

```bash
npm run test:db
npx vitest run --config tests/integration/vitest.config.mts
```

For deployment or build changes:

```bash
npm run build
# Cloudflare Workers (Node >= 22.19.0):
npm run build:vinext
```

### Important Invariants

- Keep pricing, FIFO ticket allocation, payment verification, and access control **server- and database-authoritative**.
- Never expose `SUPABASE_SERVICE_ROLE_KEY`, encryption keys, payOS secrets, or VAPID private keys in client code or `NEXT_PUBLIC_*` variables.
- Do not modify or delete existing SQL migrations; add a new timestamped migration in `supabase/migrations/`.
- When modifying Cloudflare bindings in `cloudflare.config.ts`, regenerate types with `npx cf workers types`.
- Update relevant documentation when changing configuration, APIs, or deployment workflows.

## Reporting Bugs & Requesting Features

- Use the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) or [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml) templates.
- Never paste production credentials, real customer data, API tokens, or webhook signatures into issues or pull requests.
- For security vulnerabilities, see [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Pull Request Process

1. Ensure the PR description explains *what* changed, *why*, and how it was tested.
2. Complete the checklist in [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md).
3. Include screenshots for UI changes (avoid showing real personal or payment data).
4. Note any unverified steps explicitly rather than claiming checks passed.
