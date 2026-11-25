-- Updates p4_pickup_completed_guard so takeaway orders can complete directly via p3_owner_orders_execute without requiring a pickup_credentials row, while still enforcing verified payment and keeping historical pickup_credentials rows consistent.

create or replace function public.p4_pickup_completed_guard()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
declare
 o public.orders;
 target uuid;
 c public.pickup_credentials;
 has_pickup boolean;
begin
 if tg_table_name = 'orders' then target := new.id; else target := new.order_id; end if;
 select * into o from public.orders where id = target;
 if not found or o.type <> 'takeaway' then return null; end if;

 select * into c from public.pickup_credentials where order_id = o.id and store_id = o.store_id;
 has_pickup := found;

 if o.status = 'completed' then
  if not public.b02_cash_paid(o)
   and not public.h01_cash_paid(o)
   and not exists(
    select 1
    from public.payment_intents i
    join public.payments p on p.intent_id = i.id and p.store_id = i.store_id
    where i.order_id = o.id
     and i.store_id = o.store_id
     and i.status = 'succeeded'
     and not i.needs_reconciliation
     and p.amount_vnd = o.total_vnd
   ) then
   raise check_violation using message = 'Takeaway completion requires verified payment';
  end if;

  if has_pickup and (c.verified_at is null or c.verified_by is null or c.completed_at is distinct from c.verified_at) then
   raise check_violation using message = 'Pickup consume and completion must commit together';
  end if;
 else
  if has_pickup and (c.verified_at is not null or c.completed_at is not null) then
   raise check_violation using message = 'Pickup consume and completion must commit together';
  end if;
 end if;

 return null;
end;
$$;

revoke all on function public.p4_pickup_completed_guard() from public, anon, authenticated;
grant execute on function public.p4_pickup_completed_guard() to service_role;

notify pgrst, 'reload schema';
