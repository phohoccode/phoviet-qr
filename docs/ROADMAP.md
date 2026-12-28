# Roadmap & Project Status

This roadmap reflects only verified repository history and current working-tree state. **No release dates or delivery commitments are implied.**

## Released (Git Tags)

- **`v1.0.0`** — Takeaway payment renewal (`takeaway_payment_renewals`, `p4_renew_payment`), quick PIN migration tests, and browser renewal tests.
- **`v1.0.1`** — QA and runtime performance harness scripts for local Supabase.
- **`v1.0.2`** — P02 owner orders synchronization, order cancellation test coverage, Web Push & takeaway cash tests, and UI dialog/radio tests.

## Completed on `main` (Unreleased Since `v1.0.2`)

- Multi-store platform foundation, 5 store-type presets, dynamic kitchen stations, and suspended-store enforcement.
- Super Admin console (`/admin`) with store provisioning, Owner/KDS account management, preset seeding, encrypted per-store payOS credentials vault, and overview stats RPC.
- Kitchen Display System (`/kitchen/display`) with station routing, batch/ticket modes, Realtime updates, and ring/speak audio cues.
- Owner-assisted dine-in ordering, thermal receipt printing, cash change calculator, self-issued VietQR settlement, and VietQR bank logos.
- Client-side WebP compression, strict server image validation, store logo upload, and orphan cleanup lifecycle.
- Direct FIFO admission for paid takeaway orders (without pickup code verification), cash payment mode locking, and payOS cancel sync.
- Peak-hour DB lock/rate-limit tuning, Realtime outbox flushing on mutations, and `pg_cron` log bloat fix.

## In Progress (Current Working Tree)

- **Cloudflare Workers deployment (`vinext` + `cf`):** Configuration, `IMAGES` binding processor, Workers-compatible Web Push transport, `cf-connecting-ip` proxy handling, Cron Triggers, and unit tests are configured on `main` (deployed to `phoviet.work`).
- **Documentation standardization:** English/Vietnamese README, community governance files, GitHub templates, and consolidated `docs/` guides.

## Planned / Under Consideration (Maintainer Decisions Needed)

- **Repository License:** Add an explicit `LICENSE` file and update `package.json` `license` / `private` fields if the repository is intended for open-source distribution.
- **Version Alignment:** Reconcile `package.json` (`0.1.0`) with Git tags (`v1.0.2` and future releases).
- **Automated CI:** Add `.github/workflows/` to run `typecheck`, `lint`, unit/auth/UI suites, and migration checks on every PR.
- **Security Contact:** Publish a verified security disclosure email and confirm GitHub Private Vulnerability Reporting settings.
- **Visual Documentation:** Add sanitized desktop screenshots/GIFs of Owner Dashboard, KDS, and Super Admin console.
- **Readiness Endpoint:** Add or document a dependency-aware readiness check alongside the liveness-only `/api/health`.
- **Asset Attribution Review:** Verify redistribution rights for third-party bank logos in `public/banks/` and audio clips in `public/sounds/`.
