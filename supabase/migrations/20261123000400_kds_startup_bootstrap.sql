begin;

create function public.kds_bootstrap_device(p_store_id uuid, p_auth_user_id uuid, p_ttl_days integer)
returns text language plpgsql security definer set search_path = pg_catalog as $$
declare
  grant_row public.kds_devices;
begin
  if p_ttl_days is null or p_ttl_days not between 1 and 365 then
    return 'invalid_ttl';
  end if;
  if not exists (select 1 from public.stores where id = p_store_id) then
    return 'store_not_found';
  end if;
  if p_auth_user_id is null then return 'ready'; end if;
  if not exists (select 1 from auth.users where id = p_auth_user_id and email_confirmed_at is not null) then
    return 'auth_user_invalid';
  end if;
  if exists (select 1 from public.owner_members where auth_user_id = p_auth_user_id) then
    return 'owner_conflict';
  end if;

  -- A concurrent bootstrap may insert the same grant. Never overwrite it.
  insert into public.kds_devices (auth_user_id, store_id, expires_at)
  values (p_auth_user_id, p_store_id, clock_timestamp() + make_interval(days => p_ttl_days))
  on conflict (auth_user_id) do nothing
  returning * into grant_row;

  if found then return 'granted'; end if;
  select * into grant_row from public.kds_devices where auth_user_id = p_auth_user_id;
  if not found then return 'grant_unavailable'; end if;
  if grant_row.store_id <> p_store_id then return 'store_conflict'; end if;
  if grant_row.revoked_at is not null then return 'grant_revoked'; end if;
  if grant_row.expires_at <= clock_timestamp() then return 'grant_expired'; end if;
  return 'existing';
end;
$$;

revoke all on function public.kds_bootstrap_device(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.kds_bootstrap_device(uuid, uuid, integer) to service_role;
notify pgrst, 'reload schema';
commit;
