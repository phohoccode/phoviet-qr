# VOICE I02 Codex smart voice implementation and QA report

**Date:** 2026-10-25 (Asia/Saigon)  
**Scope:** voice runtime contract, authorization gate, scheduler integration, and evidence review.  
**Decision at this revision:** **NO-GO for production voice; CONDITIONAL GO for UI-only local review.**

## Source audit

The implementation reuses `src/features/realtime/` (owner private transport, authorized snapshot hooks, controller and polling fallback) and the Gemini surfaces under `src/components/voice/`. Owner delivery uses the existing private transport; guest delivery now uses the scoped cursor feed in `src/features/voice/guest-runtime.ts` (`AUTHORIZED_EVENT_FEED`), with no second Supabase channel. The presentation hook in `src/components/voice/useVoiceControl.ts` enforces a real Vietnamese voice, guest-off-by-default behavior, and owner-device preference rules.

The remaining source changes for this continuation are the guest runtime/facade wiring (`src/features/voice/guest-runtime.ts`, `src/components/voice/useVoiceControl.ts`), guest scope propagation through the tracking/payment/bill surfaces, the secure event-feed narrowing/fallback, and the 44px voice controls. Existing uncommitted Realtime/I02 files were preserved; no reset or hard checkout was performed.

No second publisher, Supabase channel, or speech call was added by the contract. The frontend boundary is documented in `docs/integration/VOICE_I02_FRONTEND_CONTRACT.md`.

## Runtime policy

The implemented owner path is:

```text
DB commit → outbox_events → existing publisher → authorized private hint
  → typed realtime controller → scoped snapshot GET → eligibility validation
  → transport/semantic dedupe → bounded scheduler → vi-VN speechSynthesis
```

The guest path uses the same selector and scheduler after the principal-bound `AUTHORIZED_EVENT_FEED` returns an authorized snapshot and typed hints. It is HTTP cursor delivery, not WebSocket delivery.

The scheduler policy is priority `CRITICAL > HIGH > NORMAL > LOW`, a three-second owner accepted-order batch, a maximum of five pending messages, semantic and transport dedupe, no initial/reconnect/filter replay, and cancellation on logout/scope change. Visual state remains authoritative when speech is dropped or blocked.

## Authorization and privacy gate

Owner delivery must be membership-scoped to the selected store. Guest delivery must be scoped to the exact order capability or closed-session receipt capability; QR values and ticket numbers are not authorization. Event payloads and utterances are allowlisted and must not include PINs, pickup codes, credentials, payment references, account numbers, full bills, personal data, or raw errors.

## Evidence and test matrix

| Area | Result | Evidence / limitation |
|---|---|---|
| Local private owner WS transport | PASS at transport/controller layer | `docs/reports/evidence/REALTIME_QA01_PRIVATE_BROADCAST.json`; does not prove mounted browser speech. |
| Authorized snapshot and polling fallback | PASS for existing realtime QA | `REALTIME_QA01_CODEX_ACCEPTANCE_REPORT.md`; guest mode is polling-only. |
| Guest authorized event feed, cursor binding, closed receipt fallback | PASS at unit/fixture layer | `tests/unit/voice-event-feed.test.ts`; no hosted browser evidence. |
| Guest runtime baseline/scope cleanup | PASS at source/typecheck/UI integration layer | `src/features/voice/guest-runtime.ts`; browser capability and audio still require manual evidence. |
| Browser outbox → private frame → authorized GET → DOM | PASS for the existing realtime UI path | Fresh `docs/reports/evidence/REALTIME_QA01_BROWSER.json` records 9 Chromium cases, including `privateOrderHintAuthorizedGetAndVisibleCard` and `wsOnlyOutageStillPollsAndRenders`; it does not exercise voice speech. |
| Vietnamese audible playback | NOT TESTED | A real supported `vi-VN` device/browser was not available in the evidence set; mocked speech is insufficient. |
| Cross-tab audible leader | NOT RUN | Requires two mounted owner tabs and real browser observation. |
| 1/10/50 event benchmark | NOT RUN | Scheduler unit coverage includes 10/50/100 bursts; no valid end-to-end speech sample, so do not infer audible performance from unit timing. |
| Typecheck/lint/UI tests | See command output from current checkout | These checks validate source shape only; they do not establish event-source or audio gates. |

Verification executed in this checkout:

```text
npm run typecheck                                      PASS
npm run lint                                           PASS (0 warnings)
npm run build                                          PASS
npx vitest run --config tests/unit/vitest.config.mts  PASS (26 files, 194 tests)
npx vitest run --config tests/ui/vitest.config.mts    PASS (32 files, 348 tests)
npx vitest run --config tests/unit/vitest.config.mts tests/unit/voice-core.test.ts tests/unit/voice-browser.test.ts tests/unit/voice-event-feed.test.ts
                                                       PASS (3 files, 33 tests)
npm run test:realtime:browser                       PASS (9 Chromium realtime/polling cases; voice audio not part of harness)
```

These are automated source and fixture checks. They do not replace the real browser/audible checks below.

The 24 A01 technical scenarios remain partly open: backend authorization, scoped HTTP snapshots, guest cursor binding, and local transport cases have evidence in the realtime and voice unit reports; mounted browser lifecycle, two-tab, real audio, and production/hosted checks remain NOT RUN or BLOCKED. Guest delivery is explicitly `AUTHORIZED_EVENT_FEED`, not WebSocket. Historical reports must not be relabeled as browser PASS.

## GO / NO-GO

- **Local:** CONDITIONAL GO for visual UI and contract integration. The private owner transport and authorized browser snapshot path are now evidenced; keep audible voice off unless a real user gesture and supported `vi-VN` voice are demonstrated.
- **Staging:** NO-GO until hosted private-channel/RLS, owner/guest isolation, outbox-to-frame trace, two-tab behavior, and real browser audio are rerun.
- **Production:** NO-GO. The event-source gate and real audible evidence are unproven; do not enable a production flag or use polling/toasts as speech triggers.

## Gemini handoff

Gemini surfaces are wired to the facade in `QueueHeader`, `OwnerShell`, `OrderTrackingView`, `TakeawayPaymentView`, and `TableBillSheet`. Keep those components visual when the runtime reports `blocked`, `unsupported`, `stale`, or `unauthorized`. Do not add a component-level Realtime subscription or direct `speechSynthesis` call. After deployment, rerun the affected UI tests and browser cases above, then replace each NOT RUN/BLOCKED row only with captured evidence.

## Known gaps and rollback

Hosted configuration, browser cookie/session setup, real Vietnamese voice availability, mobile Safari/Android behavior, background-tab policy, and cross-device dedupe remain unverified. Rollback is to disable the voice flag/provider while retaining authorized polling and visual notifications; order, payment, pickup, and receipt paths must remain independent of speech.
