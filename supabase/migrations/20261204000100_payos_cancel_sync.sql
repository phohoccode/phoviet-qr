-- Handle explicit PayOS payment-link cancellation safely under lock.
-- Transitions pending takeaway orders (without cash request or reconciliation hold)
-- to cancelled/expired so the guest sees an actionable state instead of a dead QR/link.
begin;

create or replace function public.p4_cancel_provider_payment(input jsonb) returns jsonb
language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare
 i public.payment_intents;
 o public.orders;
begin
 select * into i from public.payment_intents where id=(input->>'intentId')::uuid;
 if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
 if i.channel_hash is distinct from input->>'channelHash' then return public.p2_fail('FORBIDDEN'); end if;

 -- Maintain canonical lock order: store -> intent -> order.
 perform 1 from public.stores where id=i.store_id for no key update;
 select * into i from public.payment_intents where id=i.id for update;
 select * into o from public.orders where id=i.order_id for update;
 if i.channel_hash is distinct from input->>'channelHash' then return public.p2_fail('FORBIDDEN'); end if;

 if i.status='pending'
    and o.status='pending_payment'
    and not i.needs_reconciliation
    and coalesce(i.last_observed_status,'') not in('PAID','UNDERPAID','PROCESSING')
    and not exists(select 1 from public.takeaway_cash_requests c where c.order_id=i.order_id)
    and not exists(
     select 1 from public.payment_webhook_inbox e
     where e.provider=i.provider
       and e.event->>'reference'=i.provider_reference
       and e.state in('received','failed','exception')
    ) then
  update public.payment_intents
   set status='expired',
       last_observed_status='CANCELLED',
       updated_at=clock_timestamp()
   where id=i.id;
  update public.orders
   set status='cancelled'
   where id=i.order_id and status='pending_payment'
   returning * into o;
  if found then perform public.p4_emit(o,'payment.expired'); end if;
  return jsonb_build_object('data',jsonb_build_object('ok',true,'cancelled',true));
 end if;

 if i.status='pending' then
  update public.payment_intents
   set last_observed_status='CANCELLED'
   where id=i.id and status='pending';
 end if;

 return jsonb_build_object('data',jsonb_build_object('ok',true,'cancelled',false));
end; $$;

revoke all on function public.p4_cancel_provider_payment(jsonb) from public,anon,authenticated;
grant execute on function public.p4_cancel_provider_payment(jsonb) to service_role;

commit;
