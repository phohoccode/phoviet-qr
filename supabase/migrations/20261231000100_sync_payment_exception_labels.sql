-- Sync payment_exception status labels in PostgreSQL RPC projections with
-- canonical Vietnamese UX copy in src/types/contracts/core.ts (commit 1b8ce60):
--   - ORDER_STATUS_LABELS.payment_exception: 'Cần đối soát thanh toán' -> 'Cần kiểm tra thanh toán'
--   - PAYMENT_STATUS_LABELS.exception:       'Cần đối soát' -> 'Cần kiểm tra'
begin;
set local lock_timeout = '3s';

do $sync_labels$
declare
  definition text;
  updated text;
begin
  -- 1. public.p4_payment_view(public.payment_intents)
  definition := replace(pg_get_functiondef('public.p4_payment_view(public.payment_intents)'::regprocedure), chr(13), '');
  if strpos(definition, '''Cần đối soát''') > 0 then
    updated := replace(definition, '''Cần đối soát''', '''Cần kiểm tra''');
    execute updated;
  elsif strpos(definition, '''Cần kiểm tra''') = 0 then
    raise exception 'Unexpected p4_payment_view definition: missing exception statusLabel';
  end if;

  -- 2. public.p3_order_summary(public.orders)
  definition := replace(pg_get_functiondef('public.p3_order_summary(public.orders)'::regprocedure), chr(13), '');
  if strpos(definition, '''Cần đối soát thanh toán''') > 0 then
    updated := replace(definition, '''Cần đối soát thanh toán''', '''Cần kiểm tra thanh toán''');
    execute updated;
  elsif strpos(definition, '''Cần kiểm tra thanh toán''') = 0 then
    raise exception 'Unexpected p3_order_summary definition: missing payment_exception statusLabel';
  end if;

  -- 3. public.p02_owner_orders_sync(jsonb) (updates both history and queue/exceptions branches)
  definition := replace(pg_get_functiondef('public.p02_owner_orders_sync(jsonb)'::regprocedure), chr(13), '');
  if strpos(definition, '''Cần đối soát thanh toán''') > 0 then
    updated := replace(definition, '''Cần đối soát thanh toán''', '''Cần kiểm tra thanh toán''');
    execute updated;
  elsif strpos(definition, '''Cần kiểm tra thanh toán''') = 0 then
    raise exception 'Unexpected p02_owner_orders_sync definition: missing payment_exception statusLabel';
  end if;
end;
$sync_labels$;

notify pgrst, 'reload schema';
commit;
