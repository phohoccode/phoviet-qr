-- SYSTEM FIX 02: measured hot-path indexes for guest voice and owner
-- exception/history reads. Apply only after migration/version drift and target
-- identity are reconciled. This is a transactional forward migration; use a
-- separately reviewed CONCURRENTLY operation when production lock policy needs
-- it, never by embedding CONCURRENTLY in this transaction.
begin;
set local lock_timeout='3s';

-- F002: recentRows filters aggregate_id/topic/time and orders by time/id. The
-- topic predicate is partial because only these guest feed topics are allowed.
create index outbox_guest_voice_scope_time
  on public.outbox_events(aggregate_id,created_at,id)
  where topic in('order.accepted','order.ready','table_session.receipt_ready');

-- F004: measured owner exception lists order by newest event. Status is in the
-- predicate; time/id provide the bounded page order without a global sort.
create index orders_owner_exceptions_order
  on public.orders(store_id,created_at desc,id desc)
  where status in('pending_payment','payment_exception');

commit;
