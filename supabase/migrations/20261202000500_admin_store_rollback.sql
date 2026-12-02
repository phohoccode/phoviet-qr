-- Migration: Atomic rollback helper for unprovisioned stores created via createAdminStore

begin;

do $mig$
declare
  v_def text;
begin
  v_def := replace(pg_get_functiondef('public.p2_table_qr_guard()'::regprocedure), chr(13), '');
  if strpos(v_def, 'app.admin_rollback_store_id') = 0 then
    if strpos(v_def, 'if tg_op=''DELETE'' then raise check_violation using message=''Soft disable only''; end if;') = 0 then
      raise exception 'p2_table_qr_guard DELETE check not found';
    end if;
    v_def := replace(
      v_def,
      'if tg_op=''DELETE'' then raise check_violation using message=''Soft disable only''; end if;',
      'if tg_op=''DELETE'' then' || E'\n' ||
      '  if nullif(current_setting(''app.admin_rollback_store_id'', true), '''') = old.store_id::text then return old; end if;' || E'\n' ||
      '  raise check_violation using message=''Soft disable only'';' || E'\n' ||
      ' end if;'
    );
    execute v_def;
  end if;

  v_def := replace(pg_get_functiondef('public.hf01_archive_guard()'::regprocedure), chr(13), '');
  if strpos(v_def, 'app.admin_rollback_store_id') = 0 then
    if strpos(v_def, 'if tg_op=''DELETE'' then raise check_violation using message=''Archive only''; end if;') = 0 then
      raise exception 'hf01_archive_guard DELETE check not found';
    end if;
    v_def := replace(
      v_def,
      'if tg_op=''DELETE'' then raise check_violation using message=''Archive only''; end if;',
      'if tg_op=''DELETE'' then' || E'\n' ||
      '  if nullif(current_setting(''app.admin_rollback_store_id'', true), '''') = old.store_id::text then return old; end if;' || E'\n' ||
      '  raise check_violation using message=''Archive only'';' || E'\n' ||
      ' end if;'
    );
    execute v_def;
  end if;
end
$mig$;

create or replace function public.admin_rollback_unprovisioned_store(p_store_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_store_id is null then
    raise exception 'VALIDATION_ERROR';
  end if;

  if exists (select 1 from public.orders where store_id = p_store_id)
     or exists (select 1 from public.table_sessions where store_id = p_store_id)
     or exists (select 1 from public.admin_audit_logs where target_store_id = p_store_id) then
    raise exception 'INVALID_STATE_TRANSITION';
  end if;

  perform set_config('app.admin_rollback_store_id', p_store_id::text, true);

  delete from public.menu_item_options where store_id = p_store_id;
  delete from public.menu_item_variants where store_id = p_store_id;
  delete from public.menu_items where store_id = p_store_id;
  delete from public.menu_categories where store_id = p_store_id;
  delete from public.qr_codes where store_id = p_store_id;
  delete from public.dining_tables where store_id = p_store_id;
  delete from public.kds_devices where store_id = p_store_id;
  delete from public.owner_members where store_id = p_store_id;
  delete from public.operation_requests where store_id = p_store_id;
  delete from public.menu_audit_log where store_id = p_store_id;
  delete from public.stores where id = p_store_id;

  return true;
end;
$$;

revoke all on function public.admin_rollback_unprovisioned_store(uuid)
  from public, anon, authenticated;
grant execute on function public.admin_rollback_unprovisioned_store(uuid)
  to service_role;

notify pgrst, 'reload schema';
commit;
