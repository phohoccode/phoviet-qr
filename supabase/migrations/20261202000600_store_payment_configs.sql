-- Migration: Per-store encrypted PayOS credentials vault managed via Super Admin (/admin)

begin;

create table if not exists public.store_payment_configs (
  store_id uuid primary key references public.stores(id) on delete cascade,
  provider text not null default 'payos' check (provider = 'payos'),
  client_id text not null check (btrim(client_id) <> '' and length(client_id) <= 128),
  channel_hash text not null check (channel_hash ~ '^[a-f0-9]{64}$'),
  account_number text not null check (account_number ~ '^[0-9]{4,40}$'),
  return_origin text not null check (length(return_origin) between 8 and 255),
  encrypted_secrets jsonb not null check (
    jsonb_typeof(encrypted_secrets) = 'object'
    and encrypted_secrets ? 'iv'
    and encrypted_secrets ? 'tag'
    and encrypted_secrets ? 'ciphertext'
  ),
  encryption_key_id text not null check (encryption_key_id ~ '^(pay|ts):[A-Za-z0-9_-]{1,40}$'),
  enabled boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_store_payment_configs_account_enabled
  on public.store_payment_configs (account_number)
  where enabled = true;

drop trigger if exists store_payment_configs_updated_at on public.store_payment_configs;
create trigger store_payment_configs_updated_at
  before update on public.store_payment_configs
  for each row execute function public.set_foundation_updated_at();

alter table public.store_payment_configs enable row level security;

-- Strictly service-role only: never expose encrypted payment secrets to anon, owner, or KDS clients
revoke all on table public.store_payment_configs from public, anon, authenticated;
grant select, insert, update, delete on table public.store_payment_configs to service_role;

notify pgrst, 'reload schema';
commit;
