-- Phase 2 Super Admin service_role privileges for managing stores, owners, and KDS devices.
-- Public, anon, and authenticated remain strictly blocked by RLS and revoked privileges.
begin;
set local lock_timeout = '3s';

grant select, insert, update, delete on public.kds_devices to service_role;
grant select, insert, update, delete on public.owner_members to service_role;
grant delete on public.stores to service_role;
grant select on public.dining_tables, public.menu_items, public.orders, public.qr_codes to service_role;

notify pgrst, 'reload schema';
commit;
