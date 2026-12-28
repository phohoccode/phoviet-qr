# Documentation Index

Documentation for **Phở Việt QR Ordering** is organized into **active guides/references** (reflecting the current codebase) and **historical records** (preserved for traceability and audit evidence).

## Active Guides & References

| Document | Audience | Description |
| --- | --- | --- |
| [README.md](../README.md) | All | Project overview, features, quick start, and navigation (English) |
| [README.vi.md](../README.vi.md) | All | Vietnamese equivalent of `README.md` |
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | Engineers | Current multi-store architecture, Mermaid diagrams, FIFO flow, security boundaries, and runtime adapters |
| [docs/API_REFERENCE.md](API_REFERENCE.md) | Engineers | Source-verified catalog of all 72 App Router API route handlers |
| [docs/CONFIGURATION.md](CONFIGURATION.md) | Operators & Engineers | Complete environment variable and cryptographic keyring reference |
| [DEVELOPMENT.md](../DEVELOPMENT.md) | Engineers | Local setup and developer workflow (Vietnamese) |
| [docs/CLOUDFLARE_DEPLOY.md](CLOUDFLARE_DEPLOY.md) | Operators | Cloudflare Workers (`vinext` + `cf`) deployment guide |
| [docs/deployment/DOCKER_PRODUCTION.md](deployment/DOCKER_PRODUCTION.md) | Operators | Docker standalone Node.js production deployment guide |
| [docs/DEPLOY_NGINX_EXISTING_VPS.md](DEPLOY_NGINX_EXISTING_VPS.md) | Operators | Runbook for deploying behind an existing VPS Nginx proxy |
| [docs/ROADMAP.md](ROADMAP.md) | All | Released milestones, unreleased changes, known limitations, and open items |
| [CHANGELOG.md](../CHANGELOG.md) | All | Change history following Keep a Changelog |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Contributors | Branching, commits, testing, and PR guidelines |
| [SECURITY.md](../SECURITY.md) | All | Responsible disclosure, security boundaries, and privacy notes |
| [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | All | Community conduct standards (Contributor Covenant v2.1) |
| [SUPPORT.md](../SUPPORT.md) | All | Where to find help and file issues |
| [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) | All | Third-party dependencies, vendored libraries, fonts, and asset notes |

## Historical & Specification Archives

These directories are preserved untouched as historical design intent, contract evolution, QA records, and audit evidence. Some documents predate multi-store `/admin`, `/kitchen/display`, and Cloudflare Workers changes; **prefer active guides above and actual source code (`src/`, `supabase/migrations/`) when discrepancies arise**.

| Location | Contents |
| --- | --- |
| Root legacy docs | [ARCHITECTURE.md](../ARCHITECTURE.md), [PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md), [PRD.md](../PRD.md), [PLAN.md](../PLAN.md), [TASKS.md](../TASKS.md), [UI.md](../UI.md) |
| `docs/contracts/` | API contracts, domain model, state machines, and addenda (note: runtime TypeScript contracts live in `src/types/contracts/`) |
| `docs/design/` | Design foundation, component map, wireframes, and screen specs |
| `docs/handoffs/` | Feature handoff contracts across backend/frontend phases |
| `docs/audits/` | Security, query, and technical audit findings |
| `docs/reports/` | QA matrices, release gates, and raw JSON evidence under `docs/reports/evidence/` |
