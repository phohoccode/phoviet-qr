-- Grant explicit service_role column privileges for store bank transfer settings
-- and reload PostgREST schema cache (required on hosted Supabase projects).
begin;

grant select (bank_bin, bank_account_number, bank_account_name)
  on public.stores to service_role;

grant update (bank_bin, bank_account_number, bank_account_name, updated_at)
  on public.stores to service_role;

notify pgrst, 'reload schema';

commit;
