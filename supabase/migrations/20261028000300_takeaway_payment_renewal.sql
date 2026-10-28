-- A renewal creates a separate order/intent/reference. Old payment evidence is
-- retained for late-payment reconciliation; it is never reassigned to a new QR.
begin;

create table public.takeaway_payment_renewals (
 store_id uuid not null references public.stores(id),
 source_intent_id uuid primary key,
 replacement_order_id uuid not null unique,
 created_at timestamptz not null default clock_timestamp(),
 foreign key(store_id,source_intent_id) references public.payment_intents(store_id,id),
 foreign key(store_id,replacement_order_id) references public.orders(store_id,id)
);
alter table public.takeaway_payment_renewals enable row level security;
revoke all on public.takeaway_payment_renewals from public,anon,authenticated,service_role;
grant select,insert on public.takeaway_payment_renewals to service_role;

create function public.p4_renew_payment(input jsonb) returns jsonb
language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare
 i public.payment_intents; o public.orders; r public.takeaway_requests;
 st public.stores; replacement public.orders; q public.qr_codes;
 command jsonb; result jsonb; items jsonb; retry integer;
begin
 select * into i from public.payment_intents where id=(input->>'intentId')::uuid;
 if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
 select * into r from public.takeaway_requests where order_id=i.order_id
  and browser_context_hash=input->>'browserHash'
  and proof_hash=encode(extensions.digest((input->>'grantProof')||':'||i.order_id::text,'sha256'),'hex')
  and access_expires_at>clock_timestamp();
 if not found or not exists(select 1 from public.guest_browser_contexts
  where token_hash=input->>'browserHash' and expires_at>clock_timestamp()) then
  return public.p2_fail('RESOURCE_NOT_FOUND');
 end if;
 -- Same lock order as webhook/maintenance; concurrent clicks and tabs share
 -- one replacement even when a response is lost and a new request is sent.
 select * into st from public.stores where id=i.store_id for no key update;
 select * into i from public.payment_intents where id=i.id for update;
 select * into o from public.orders where id=i.order_id for update;
 if i.store_id is distinct from (input->>'configuredStoreId')::uuid
  or i.channel_hash is distinct from input->>'channelHash'
  or i.account_number is distinct from input->>'accountNumber' then
  return public.p2_fail('PAYMENT_PROVIDER_UNAVAILABLE');
 end if;
 retry:=public.p2_rate('payment-renew:'||(input->>'browserHash')||':'||i.store_id,10);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 if i.status='succeeded' then return jsonb_build_object('data',public.p3_order_view(o)); end if;
 if i.needs_reconciliation or i.status='exception' or o.status='payment_exception'
  or exists(select 1 from public.payment_webhook_inbox e
   where e.provider=i.provider and e.event->>'reference'=i.provider_reference
    and e.state in('received','failed','exception')) then
  return public.p2_fail('PAYMENT_REVIEW_REQUIRED');
 end if;
 select n.* into replacement from public.takeaway_payment_renewals x
  join public.orders n on n.id=x.replacement_order_id where x.source_intent_id=i.id;
 if found then
  -- Recheck access to the replacement as well as the source capability.
  if not exists(select 1 from public.takeaway_requests where order_id=replacement.id
   and browser_context_hash=input->>'browserHash'
   and proof_hash=encode(extensions.digest((input->>'grantProof')||':'||replacement.id::text,'sha256'),'hex')
   and access_expires_at>clock_timestamp()) then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  return jsonb_build_object('data',public.p3_order_view(replacement));
 end if;
 if i.status='pending' and i.expires_at>clock_timestamp() then
  return jsonb_build_object('data',public.p3_order_view(o));
 end if;
 if i.status not in('pending','expired') or o.status not in('pending_payment','cancelled') then
  return public.p2_fail('INVALID_STATE_TRANSITION');
 end if;
 select * into q from public.qr_codes where store_id=i.store_id and type='takeaway'
  and active and retired_at is null order by id limit 1;
 if not found then return public.p2_fail('INVALID_QR'); end if;
 select jsonb_agg(jsonb_build_object('menuItemId',l.item_id,'variantId',l.variant_id,
  'quantity',l.qty,'note',l.note,'optionIds',coalesce((select jsonb_agg(x->>'menu_option_id' order by x->>'menu_option_id')
   from jsonb_array_elements(l.options_snapshot) x),'[]'::jsonb)) order by l.ordinal)
 into items from public.order_items l where l.order_id=o.id;
 command:=jsonb_build_object('qrCode',q.public_code,'clientRequestId',gen_random_uuid(),
  'menuRevision',st.menu_revision,'items',items,'note',o.note);
 -- Reuse checkout's availability, admission, capacity and pricing validation.
 -- Roll back its writes if a menu change would silently change the amount.
 begin
  result:=public.p4_checkout(input||jsonb_build_object('command',command));
  if result ? 'error' then return result; end if;
  if (result->'data'->>'totalVnd')::bigint<>o.total_vnd or exists(
   select 1 from public.order_items a join public.order_items b on b.ordinal=a.ordinal
   where a.order_id=o.id and b.order_id=(result->'data'->>'id')::uuid
    and (a.base_unit_price_vnd<>b.base_unit_price_vnd or a.unit_price_vnd<>b.unit_price_vnd
     or a.options_snapshot<>b.options_snapshot)) then
   raise exception using errcode='P4001',message='Renewal price changed';
  end if;
  perform public.p4_payment_execute('expire',jsonb_build_object('intentId',i.id));
  insert into public.takeaway_payment_renewals(store_id,source_intent_id,replacement_order_id)
   values(i.store_id,i.id,(result->'data'->>'id')::uuid);
  return result;
 exception when sqlstate 'P4001' then return public.p2_fail('PRICE_CHANGED');
 end;
end; $$;
revoke all on function public.p4_renew_payment(jsonb) from public,anon,authenticated;
grant execute on function public.p4_renew_payment(jsonb) to service_role;
commit;
