-- A CHECK expression initializes its function permissions even when a nullable
-- branch would short-circuit. Preserve existing authenticated owner name edits.
-- This immutable helper only validates supplied JSON; it reads no database rows
-- and grants no ability to update entry mode/location policy or execute RPCs.
begin;
do $preflight$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('public.i02_valid_location_policy(jsonb)')
  and not prosecdef and provolatile='i' and proconfig @> array['search_path=pg_catalog']) then
  raise exception 'I02 location validator missing or unsafe function configuration';
 end if;
end; $preflight$;
grant execute on function public.i02_valid_location_policy(jsonb) to authenticated;
commit;
