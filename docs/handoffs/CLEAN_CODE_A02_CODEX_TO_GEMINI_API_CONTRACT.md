# CLEAN CODE A02 — Codex → Gemini API handoff

## Compatibility

No public or owner endpoint changed. No shared DTO file changed. Gemini can continue against the current API without adapting UI code.

### Realtime authorization

- `POST /api/owner/realtime/authorization`
- Request: no query string or body; same-origin owner cookie required.
- Success remains `200` with either:

```json
{"data":{"enabled":false,"reason":"DISABLED"},"error":null}
```

or, when enabled, the existing owner-scoped DTO:

```json
{"data":{"enabled":true,"principalId":"<owner-id>","storeId":"<store-id>","topic":"owner:<store-id>","accessToken":"<in-memory-token>","expiresAt":<unix-seconds>,"voiceEnabled":false},"error":null}
```

- Errors remain: `400` for query/origin validation, `401` for unauthenticated or stale/mismatched native session, `403` for a verified user without owner membership, and `429` for the existing rate limit.
- Refresh tokens and service credentials remain absent.

### Internal jobs

- `GET /api/internal/payments/reconcile` uses `CRON_SECRET` and retains `200`/`401` behavior.
- `POST /api/internal/payments/reconcile` and `POST /api/internal/menu-images/cleanup` use `PAYMENT_RECONCILE_SECRET` and retain `200`/`401` behavior.
- `GET /api/internal/menu-images/cleanup` uses `CRON_SECRET` and retains its bounded cleanup response.
- Credentials remain server-only Bearer headers; no UI adaptation is needed.

## Ownership and regression

Codex changed only server/API files and backend tests listed in the Batch 2 implementation report. Gemini-owned components and shared DTO files were not edited. Evidence is in `docs/reports/CLEAN_CODE_A02_CODEX_QA_MATRIX.md`.
