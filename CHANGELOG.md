# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Version tags below reflect existing Git tags in this repository; note that
`package.json` currently still reports `"version": "0.1.0"`.

## [Unreleased]

### Added

- **Multi-store & Platform Admin (`/admin`):** Store type presets (`pho_noodle`, `cafe_tea`, `rice_bistro`, `hotpot_grill`, `custom`), dynamic kitchen stations, Super Admin console, store provisioning APIs, account/KDS assignment, preset seeding, encrypted per-store payOS credentials vault, aggregate stats RPC, suspended-store access gate, and dynamic per-store PWA manifests (`70a0e5c`, `ef8f955`, `9a76c52`, `ee82c11`, `bf850c0`, `7655d9a`, `141a7d0`, `aa8fbd1`).
- **Kitchen Display System (`/kitchen/display`):** KDS view, station routing, startup bootstrap identity, and ring + random speak audio cues (`ab2c62e`, `310297d`, `59758a9`, `69ab743`, `7f3926d`).
- **Owner-assisted dine-in & settlement tools:** Owner ordering on active table sessions, thermal receipt printing, cash change calculator, self-issued VietQR settlement, and official VietQR bank logos (`e4422c3`, `5b1a420`, `a33ff0a`, `f8feb49`).
- **Image optimization pipeline:** Client-side WebP compression, strict server-side image validation, store logo upload, and scheduled orphan cleanup (`73068bd`, `5445128`).
- **Takeaway & payment updates:** Takeaway paid orders admitted directly to FIFO preparing without pickup code verification, cash payment mode locking, and payOS cancellation sync (`fbc3487`, `d3969a0`).
- **Cloudflare Workers deployment:** `vinext` + `@cloudflare/vite-plugin` + `cf` configuration (`cloudflare.config.ts`, `vite.config.ts`, `worker/index.ts`), Cloudflare Images binding processor, Workers-compatible Web Push `fetch` transport and CIDR checks, `cf-connecting-ip` proxy handling, Cron Triggers, and `docs/CLOUDFLARE_DEPLOY.md`.
- **Documentation standardization:** Internationalized `README.md`, `README.vi.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `SUPPORT.md`, `THIRD_PARTY_NOTICES.md`, `.github/` templates, and updated guides under `docs/`.

### Changed

- Moved contract types and test fixtures out of `docs/` (`af084f4`).
- Updated Supabase auth configuration keys (`c77cde4`).
- Standardized Flat UI styling across customer, owner, KDS, and admin views, unified badges, disabled global zoom, and hid horizontal scrollbars globally (`801bda4`, `6f291be`, `6462596`, `f50ee40`, `29e8ad2`, `8e9ab40`, `f4e0eaf`, `fb8baf0`).

### Removed

- Removed device transfer recovery UI, APIs, and RPC (`308a656`).

### Fixed

- Prevented `pg_cron` log bloat and flushed Realtime outbox on mutation routes (`7f7137c`).
- Handled empty table bills, unopened `QR_QUICK` sessions, and hidden PIN verification card when session is unopened (`897fc9c`, `b90fdee`).
- Fixed archived table label reuse, archived category filtering, mobile/tablet responsive overflows, audio unlock probe, and manual refresh skeleton loading (`00bd00b`, `e889cc3`, `d8304af`, `4446404`, `a64193e`).

### Performance

- Batched worker and snapshot queries, optimized peak-hour DB locks/rate limits, isolated per-store PayOS faults, indexed webhook lookups, and replaced overview counts with SQL RPC (`3a4ed57`, `677ca7d`, `96d7da5`, `bf850c0`, `c567542`).

## [v1.0.2] - 2026-10-31

### Added

- P02 owner orders synchronization function and cursor-based pagination support (`f720ab0`).
- Comprehensive unit, UI, and integration tests for dine-in order cancellation, Web Push, takeaway cash flows, presentation cart editing, dialog animations, and radio components (`b5c3634`, `36f7571`, `fbc3250`).

### Fixed

- Adjusted `OrderQueueCard` ticket layout to support wrapping (`c18d9c9`).

## [v1.0.1] - 2026-10-29

### Added

- QA and runtime performance scripts (`api-performance-p01-qa.mjs`, `api-performance-p01-runtime.mjs`) for isolated local Supabase testing (`2279ce4`).

## [v1.0.0] - 2026-10-28

### Added

- Takeaway payment renewal (`takeaway_payment_renewals` table, `p4_renew_payment` function), quick PIN migration tests, and Playwright payment renewal browser acceptance test (`e16dfcc`).

[Unreleased]: https://github.com/phohoccode/PhoViet-QR/compare/v1.0.2...HEAD
[v1.0.2]: https://github.com/phohoccode/PhoViet-QR/compare/v1.0.1...v1.0.2
[v1.0.1]: https://github.com/phohoccode/PhoViet-QR/compare/v1.0.0...v1.0.1
[v1.0.0]: https://github.com/phohoccode/PhoViet-QR/releases/tag/v1.0.0
