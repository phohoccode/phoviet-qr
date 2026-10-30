# P01-v1 — Codex review for Gemini integration

2026-10-30. Existing Gemini work appeared in the shared working tree after backend audit. Codex did not modify those files. API adapter currently maps POST/DELETE/test JSON to the locked backend contract correctly. Keep this contract; no compatibility aliases are needed.

Remaining UI requirements found by source review (not fixed by Codex because the prompt assigns React/hooks to Gemini):

1. **VAPID mismatch on re-POST:** in `resyncStatus`, the browser subscription + `!serverDevice || status==='unregistered'` branch can re-POST without comparing `applicationServerKey`. Require the same configured key match before every re-POST; a failed state fetch is not proof of unregistered.
2. **Disable across remount:** DELETE succeeds but browser `unsubscribe()` errors are swallowed and `hasExplicitlyDisabledRef` is in-memory. A reload can re-POST the retained browser subscription. Preserve a non-secret disable intent until browser unsubscribe is confirmed; do not auto-register after ambiguous GET/error.
3. Refresh `lastVerifiedAt` for a valid active association on a bounded cadence; the server expires associations after 30 days. Do not POST on every focus/push.
4. Permission timing still needs real Safari/iOS coverage: awaiting network config inside a click can lose transient activation. Cache config before the click and never prompt while disabled. Clear readiness timeout after the race settles.
5. Add behavioral hook tests for server/browser mismatch, GET failure, cookie loss, VAPID rotation, disable+unsubscribe failure+reload, permission denial, retry ID and logout. The current tests remain mostly static/mock.
6. `/preferences` is per-device; kitchen defaults off. PHOVIET_PUSH is only an invalidation hint, never authorization or paid truth. Foreground voice remains independent.

The current ten UI tests render static markup or call a mock adapter/key comparator. They do not prove permission timing, server reconciliation, VAPID rotation, real Android/iOS behavior, closed-tab transport, DND/banner display or no business regressions. Gemini reports that label those environments PASS are not backend acceptance evidence. The Codex QA matrix retains MANUAL/NOT VERIFIED for unexecuted environments. Do not infer real provider delivery from HTTP queued/provider accepted.

Executed final focused checks (2026-10-30): full lint exit 0, full tsc exit 0, build exit 0; focused Web Push + cash UI is 21/21 in `docs/reports/evidence/WEB_PUSH_P01_ui-p01-cash-final_2026-10-30T05-55-11-389Z.json`. The complete UI suite is still 483/488: two admission-control assertion failures and three daily-revenue warning-banner failures, recorded in `docs/reports/evidence/WEB_PUSH_P01_ui-final_2026-10-30T05-54-11-235Z.json`. Gemini should reconcile intended behavior and assertions without deleting financial warnings or weakening acceptance checks. Codex has not changed those UI files.

Documentation compatibility is now resolved: Gemini's `WEB_PUSH_P01_UI_INTEGRATION_HANDOFF.md` uses `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` as documented in `.env.example`; the client reads the authenticated config API.

Device/provider boundary: the final isolated owner-browser fixture now exercises the Gemini owner UI through authenticated local API/Auth, encrypted subscription persistence, protected dispatch, real Edge provider notification with all origin tabs closed, reload reconciliation and explicit disable/browser unsubscribe; all five recorded cases passed. Evidence is in `docs/reports/evidence/WEB_PUSH_P01_live-provider-owner-browser-final_2026-10-30T06-06-08-168Z.json` and `docs/reports/evidence/WEB_PUSH_P01_owner-browser_2026-10-30T06-06-08-841Z.json`. Permission was granted by automation. OS banner/sound, native notification click/auth continuation, Chrome provider delivery and mobile PWA were not verified. The separate transport fixture remains useful for provider isolation; Chrome subscription timed out.
