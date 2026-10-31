-- ORDER_CANCELLATION_C01. Additive owner-only dine-in unpaid cancellation.
-- Does not rewrite prior migrations, issue refunds, close sessions, or touch takeaway.
begin;
set local lock_timeout='3s';

create or replace function public.p3_owner_order_cancelability(o public.orders, s public.table_sessions)
returns jsonb language plpgsql stable set search_path=pg_catalog as $$
declare blocked text:=null; warning text:=null;
begin
 if o.type<>'dine_in' then blocked:='TAKEAWAY_NOT_SUPPORTED';
 elsif o.status='cancelled' then blocked:='ORDER_ALREADY_CANCELLED';
 elsif o.status not in('accepted','preparing','ready') then blocked:='ORDER_NOT_CANCELLABLE';
 elsif s.id is null or s.status='closed' or s.code_expires_at<=clock_timestamp() then blocked:='SESSION_NOT_ACTIVE';
 elsif s.status='checkout_pending' then blocked:='SESSION_CHECKOUT_PENDING';
 elsif s.status<>'open' or not exists(select 1 from public.dining_tables t where t.id=s.table_id and t.store_id=o.store_id and t.active) then blocked:='SESSION_NOT_ACTIVE';
 elsif exists(select 1 from public.session_settlements x where x.store_id=o.store_id and x.table_session_id=s.id)
    or exists(select 1 from public.session_receipts x where x.store_id=o.store_id and x.table_session_id=s.id)
    or exists(select 1 from public.session_checkout_snapshots x where x.store_id=o.store_id and x.table_session_id=s.id)
    or exists(select 1 from public.payment_intents i join public.orders x on x.store_id=i.store_id and x.id=i.order_id where x.store_id=o.store_id and x.table_session_id=s.id)
    or exists(select 1 from public.cash_receipts x join public.orders y on y.store_id=x.store_id and y.id=x.order_id where y.store_id=o.store_id and y.table_session_id=s.id)
    or exists(select 1 from public.payment_reconciliation_events x join public.orders y on y.store_id=x.store_id and y.id=x.order_id where y.store_id=o.store_id and y.table_session_id=s.id)
  then blocked:='PAYMENT_REVIEW_REQUIRED';
 end if;
 if blocked is null and s.status='checkout_pending' then blocked:='SESSION_CHECKOUT_PENDING'; end if;
 if blocked is null and o.status='preparing' then warning:='PREPARATION_STARTED';
 elsif blocked is null and o.status='ready' then warning:='READY_TO_SERVE'; end if;
 return jsonb_build_object('canCancel',blocked is null,'blockedReason',blocked,'warning',warning,
   'record',(select jsonb_build_object('eventId',e.id,'requestId',e.after_state->>'requestId','reasonCode',e.after_state->>'reasonCode',
     'note',e.after_state->>'note','cancelledBy',e.actor_id,'cancelledAt',e.created_at,'previousStatus',e.before_state->>'status')
     from public.order_events e where e.store_id=o.store_id and e.order_id=o.id and e.event_type='order.cancelled'
     order by e.created_at desc,e.id desc limit 1));
end; $$;

create or replace function public.c01_owner_order_view(o public.orders)
returns jsonb language plpgsql stable set search_path=pg_catalog as $$
declare s public.table_sessions;
begin
 select * into s from public.table_sessions where id=o.table_session_id and store_id=o.store_id;
 return public.p3_order_view(o)||jsonb_build_object('cancellation',public.p3_owner_order_cancelability(o,s));
end; $$;

-- Same MVCC statement as existing P02 detail/count/window, no extra read per row.
do $projection$
declare signature text; source text; changed text;
begin
 foreach signature in array array['public.p3_owner_orders_execute(text,jsonb)','public.p02_owner_orders_sync(jsonb)'] loop
  source:=pg_get_functiondef(signature::regprocedure);
  if strpos(source,'public.c01_owner_order_view(x)')>0 then continue; end if;
  changed:=replace(source,'''detail'',(select public.p3_order_view(x)', '''detail'',(select public.c01_owner_order_view(x)');
  if changed=source then raise exception 'C01 owner detail source drift: %',signature; end if;
  execute changed;
 end loop;
end; $projection$;

create or replace function public.c01_cancellation_audit_guard() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if old.event_type='order.cancelled' or (tg_op='UPDATE' and new.event_type='order.cancelled') then
  raise check_violation using message='Cancellation audit is immutable';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
drop trigger if exists c01_cancellation_audit_immutable on public.order_events;
create trigger c01_cancellation_audit_immutable before update or delete on public.order_events for each row execute function public.c01_cancellation_audit_guard();

create or replace function public.p3_owner_order_cancel(input jsonb)
returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid; target uuid:=(input->>'orderId')::uuid;
 command uuid:=(input->>'requestId')::uuid; expected bigint:=(input->>'expectedVersion')::bigint;
 reason text:=input->>'reasonCode'; note text:=nullif(input->>'note',''); o public.orders; locator public.orders; previous public.orders; s public.table_sessions;
 op public.operation_requests; result jsonb; eligibility jsonb; event_id uuid; fingerprint text; bill_version text;
begin
 if sid is null or actor is null or target is null or command is null or expected is null
  or expected not between 1 and 9007199254740991 or reason is null or reason not in('CUSTOMER_REQUEST','ORDER_MISTAKE','OUT_OF_STOCK','UNABLE_TO_SERVE','OTHER')
  or char_length(note)>500 or (note is not null and (note<>btrim(note) or note ~ '[[:cntrl:]]'))
  or (reason='OTHER' and note is null) or jsonb_typeof(input->'acknowledgePreparation') is distinct from 'boolean' then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 fingerprint:=encode(extensions.digest(jsonb_build_object('operation','cancel','body',input-'storeId'-'ownerId'-'requestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
 select * into op from public.operation_requests r where r.store_id=sid and r.request_id=command;
 if found then
  if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
  if op.operation<>'owner_order.cancel' or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',op.result_json);
 end if;
 if public.p2_rate('owner:'||actor||':write',30)>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',60); end if;
 perform 1 from public.stores where id=sid for no key update;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 select * into locator from public.orders where id=target and store_id=sid;
 if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
 if locator.type<>'dine_in' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 -- Session UPDATE is the canonical gate for submit/checkout/settlement/close.
 select * into s from public.table_sessions where id=locator.table_session_id and store_id=sid for update;
 if not found then return public.p2_fail('SESSION_EXPIRED'); end if;
 select * into o from public.orders where id=target and store_id=sid for update;
 if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
 if o.status='cancelled' then return public.p2_fail('ORDER_ALREADY_CANCELLED'); end if;
 if o.version<>expected then return public.p2_fail('ORDER_VERSION_CONFLICT'); end if;
 eligibility:=public.p3_owner_order_cancelability(o,s);
 if eligibility->>'blockedReason' is not null then
  if eligibility->>'blockedReason'='TAKEAWAY_NOT_SUPPORTED' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  if eligibility->>'blockedReason'='ORDER_ALREADY_CANCELLED' then return public.p2_fail('ORDER_ALREADY_CANCELLED'); end if;
  if eligibility->>'blockedReason'='SESSION_NOT_ACTIVE' then return public.p2_fail('SESSION_EXPIRED'); end if;
  if eligibility->>'blockedReason'='SESSION_CHECKOUT_PENDING' then return public.p2_fail('SESSION_CHECKOUT_PENDING'); end if;
  if eligibility->>'blockedReason'='PAYMENT_REVIEW_REQUIRED' then return public.p2_fail('PAYMENT_REVIEW_REQUIRED'); end if;
  return public.p2_fail('INVALID_STATE_TRANSITION');
 end if;
 if o.status in('preparing','ready') and input->>'acknowledgePreparation'<>'true' then return public.p2_fail('VALIDATION_ERROR'); end if;
 previous:=o;
 bill_version:=public.p5_bill_version(s.id);
 update public.orders set status='cancelled' where id=o.id returning * into o;
 event_id:=gen_random_uuid();
 insert into public.order_events(id,store_id,order_id,event_type,version,actor_id,before_state,after_state)
  values(event_id,sid,o.id,'order.cancelled',o.version,actor,
    jsonb_build_object('status',previous.status,'version',previous.version,'ticketNo',previous.ticket_no,'serviceDate',previous.service_date,
      'tableSessionId',s.id,'sessionVersion',s.version,'sessionStatus',s.status,'billVersion',bill_version,'financialCheck','NO_RECORDED_FUNDS'),
    jsonb_build_object('status','cancelled','version',o.version,'reasonCode',reason,'note',note,'requestId',command,
      'warning',eligibility->'warning','acknowledgePreparation',input->'acknowledgePreparation'));
 insert into public.outbox_events(id,topic,aggregate_id,version,payload)
  values(event_id,'order.cancelled',o.id,o.version,jsonb_build_object('eventId',event_id,'aggregateId',o.id,'version',o.version,'type','order.cancelled'));
 bill_version:=public.p5_bill_version(s.id);
 result:=jsonb_build_object('order',public.c01_owner_order_view(o),
   'cancellation',public.p3_owner_order_cancelability(o,s)->'record',
   'revalidate',jsonb_build_object('tableSessionId',s.id,'billVersion',bill_version));
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
  values(sid,command,actor,'owner_order.cancel',fingerprint,result);
 return jsonb_build_object('data',result);
end; $$;

revoke all on function public.p3_owner_order_cancel(jsonb),public.p3_owner_order_cancelability(public.orders,public.table_sessions),public.c01_owner_order_view(public.orders),public.c01_cancellation_audit_guard() from public,anon,authenticated;
grant execute on function public.p3_owner_order_cancel(jsonb),public.p3_owner_order_cancelability(public.orders,public.table_sessions),public.c01_owner_order_view(public.orders),public.c01_cancellation_audit_guard() to service_role;

-- Existing publisher uses a strict allowlist so cancellation must be added explicitly.
do $publisher$
declare source text; changed text;
begin
 source:=pg_get_functiondef('public.realtime_publish_batch(integer)'::regprocedure);
 if strpos(source,'''order.cancelled''')=0 then
  changed:=replace(source,'''order.completed'',','''order.completed'',''order.cancelled'',');
  if changed=source then raise exception 'C01 publisher source drift'; end if;
  execute changed;
 end if;
end; $publisher$;
revoke all on function public.realtime_publish_batch(integer) from public,anon,authenticated;
grant execute on function public.realtime_publish_batch(integer) to service_role;
commit;
