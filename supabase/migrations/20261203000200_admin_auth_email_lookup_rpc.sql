-- Migration: Indexed service-role RPC for looking up Auth user ID by email without scanning auth.admin.listUsers

begin;

create or replace function public.admin_find_auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, auth
as $$
  select id
  from auth.users
  where lower(email) = lower(btrim(p_email))
  order by created_at asc
  limit 1;
$$;

revoke all on function public.admin_find_auth_user_id_by_email(text)
  from public, anon, authenticated;
grant execute on function public.admin_find_auth_user_id_by_email(text)
  to service_role;

notify pgrst, 'reload schema';
commit;
