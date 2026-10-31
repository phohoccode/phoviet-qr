# ORDER_CANCELLATION_C01 — release gate

Verdict: **local backend PASS / staging approval required / production NO-GO until staging review**.

## Staging checklist

1. Apply `20261031000200_order_cancellation_c01.sql` after verifying the expected P02 function source/drift guard. Run the full migration chain with managed Supabase Auth, Storage and Realtime enabled.
2. Test one approved store through accepted, preparing and ready dine-in cancellation. Confirm reason/note policy, warning acknowledgment, unchanged ticket, unchanged other rounds, owner history, guest bill and owner/guest authorization boundaries.
3. Run the race matrix at staging volume: 20–60 same-key cancellations, different keys, cancel vs claim/ready/complete, cancel vs begin/confirm/close settlement, timeout/retry and outbox publisher outage.
4. Confirm P02 queue/history counts, cursor pages and a 150-row loaded window after cancellation, reconnect and focus/poll recovery. Verify `order.cancelled` invalidation is private and no voice/push announcement is produced.
5. Review query plans and lock wait time for sessions with many rounds. The local tests prove correctness and bounded lock behavior; they do not establish a production SLA.
6. Resolve or explicitly accept the five unrelated full-UI baseline failures and complete Gemini's browser/mobile visual acceptance for the cancel dialog.
7. **UI contract blocker:** remove the Gemini adapter's permissive eligibility fallback when `detail.cancellation` is missing. Gate dialog confirmation on current server eligibility as well. This is an explicit v1 contract rule; render tests that enable cancellation from status alone are not proof that the server's financial/session guards are satisfied. Update fixtures to carry real server eligibility and add absent/null metadata and eligibility-change coverage. Codex preserves Gemini-owned UI per the task's ownership restriction; backend local PASS does not imply UI/release acceptance.

## Risks and limits

- C01 intentionally fails closed for any financial evidence, including historical checkout snapshots. Product must define a C02 policy before supporting cancellations after a payment attempt or refund/void.
- Session code expiry blocks cancellation even when the order is otherwise unpaid. Confirm this operational policy with store owners before staging rollout.
- Realtime delivery is asynchronous. The committed database state is authoritative; the existing owner sync/poll fallback repairs a delayed or failed Broadcast.
- Cancellation audit notes are owner-protected order event data and never appear in guest or Broadcast payloads. Confirm retention/access requirements before production.
- No hosted migration, deployment, merge, provider cancellation, refund, or data reset was performed.

