-- OWNER TAKEAWAY QUICK PIN FIX01. Forward-only RPC wiring; no data rewrite.
-- The server validates the ENV PIN after owner auth and sends only a boolean
-- plus the existing per-order HMAC proof. The RPC still owns tenant/order/payment,
-- READY, expiry, version, lock, idempotency, audit and outbox enforcement.
begin;
set local lock_timeout='3s';

do $preflight$
declare actual text;
begin
 select md5(replace(prosrc,chr(13),'')) into actual
 from pg_proc where oid='public.p4_pickup_execute(text,jsonb)'::regprocedure;
 if actual is distinct from '7c86603159699872946cc1625f510289' then
  raise exception 'FIX01 preflight: unexpected p4_pickup_execute definition';
 end if;
end;
$preflight$;

do $patch$
declare def text;
begin
 def:=replace(pg_get_functiondef('public.p4_pickup_execute(text,jsonb)'::regprocedure),chr(13),'');
 def:=replace(def,
  'request uuid:=(input->>''requestId'')::uuid; fingerprint text:=input->>''fingerprint'';',
  'request uuid:=(input->>''requestId'')::uuid; fingerprint text:=input->>''fingerprint''; quick_pin boolean:=coalesce(input->>''ownerQuickPinVerified''=''true'',false);');
 def:=replace(def,
  'elsif not public.p4_pickup_equal(c.code_hash,input->>''codeProof'') then',
  'elsif not quick_pin and not public.p4_pickup_equal(c.code_hash,input->>''codeProof'') then');
 if def=replace(pg_get_functiondef('public.p4_pickup_execute(text,jsonb)'::regprocedure),chr(13),'') then
  raise exception 'FIX01 patch did not change p4_pickup_execute';
 end if;
 execute def;
end;
$patch$;

revoke all on function public.p4_pickup_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.p4_pickup_execute(text,jsonb) to service_role;
commit;
