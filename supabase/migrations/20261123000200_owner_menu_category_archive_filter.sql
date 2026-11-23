begin;

-- The variants migration replaced the earlier category archive filter.
do $patch$
declare
 definition text := pg_get_functiondef('public.p2_menu_execute(text,jsonb)'::regprocedure);
 category_list constant text := 'from public.menu_categories x where x.store_id=sid;';
begin
 if strpos(definition,category_list)=0 then
  raise exception 'Unexpected owner menu category list definition';
 end if;
 execute replace(definition,category_list,
  'from public.menu_categories x where x.store_id=sid and x.archived_at is null;');
end;
$patch$;

notify pgrst,'reload schema';
commit;
