-- Phase 1 Multi-Store & Store-Type Config Foundation:
-- 1. platform_admins & admin_audit_logs for platform owner (/admin)
-- 2. store_type, status, slug, profile_config on public.stores
-- 3. Flexible station keys on public.menu_categories (preserving 'food' & 'drink')
begin;
set local lock_timeout = '3s';

-- 1. Platform Admins (controlled exclusively via service_role / SQL)
create table if not exists public.platform_admins (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  label text check (label is null or char_length(btrim(label)) between 1 and 120),
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

drop trigger if exists platform_admins_updated_at on public.platform_admins;
create trigger platform_admins_updated_at
  before update on public.platform_admins
  for each row execute function public.set_foundation_updated_at();

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated, service_role;
grant select on public.platform_admins to authenticated;
grant select, insert, update, delete on public.platform_admins to service_role;

drop policy if exists platform_admins_read_self on public.platform_admins;
create policy platform_admins_read_self
  on public.platform_admins
  for select to authenticated
  using (auth_user_id = (select auth.uid()) and active = true);

-- 2. Platform Admin Audit Logs
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (char_length(btrim(action)) between 1 and 80),
  target_store_id uuid references public.stores(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists admin_audit_logs_created_idx
  on public.admin_audit_logs (created_at desc, id desc);
create index if not exists admin_audit_logs_store_idx
  on public.admin_audit_logs (target_store_id, created_at desc);

alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from public, anon, authenticated, service_role;
grant select, insert on public.admin_audit_logs to service_role;

-- 3. Multi-Store Profile & Type Configuration on public.stores
alter table public.stores
  add column if not exists store_type text not null default 'pho_noodle',
  add column if not exists status text not null default 'active',
  add column if not exists slug text,
  add column if not exists profile_config jsonb not null default '{}'::jsonb;

alter table public.stores
  drop constraint if exists stores_store_type_check,
  add constraint stores_store_type_check
    check (store_type ~ '^[a-z][a-z0-9_]{1,39}$');

alter table public.stores
  drop constraint if exists stores_status_check,
  add constraint stores_status_check
    check (status in ('active', 'suspended'));

alter table public.stores
  drop constraint if exists stores_slug_check,
  add constraint stores_slug_check
    check (
      slug is null
      or (char_length(slug) between 2 and 64 and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
    );

alter table public.stores
  drop constraint if exists stores_profile_config_object_check,
  add constraint stores_profile_config_object_check
    check (jsonb_typeof(profile_config) = 'object');

create unique index if not exists stores_slug_unique_idx
  on public.stores (slug)
  where slug is not null;

grant select (store_type, status, slug, profile_config)
  on public.stores to service_role;
grant update (name, timezone, store_type, status, slug, profile_config, updated_at)
  on public.stores to service_role;

-- 4. Allow store-specific station keys on menu_categories while keeping 'food' and 'drink' valid
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.menu_categories'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ~ '\mstation\M'
  loop
    execute format('alter table public.menu_categories drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.menu_categories
  add constraint menu_categories_station_key_check
    check (station is null or station ~ '^[a-z][a-z0-9_]{0,31}$');

-- 5. Atomic preset seeder RPC for creating sample tables, QRs, and menu per store_type
create or replace function public.admin_seed_store_preset(p_store_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
set search_path = pg_catalog
set lock_timeout = '3s'
as $$
#variable_conflict use_variable
declare
  v_store_exists boolean := false;
  v_table_label text;
  v_table_id uuid;
  v_cat jsonb;
  v_cat_idx integer := 0;
  v_cat_id uuid;
  v_cat_archived_at timestamptz;
  v_cat_name text;
  v_cat_station text;
  v_item jsonb;
  v_item_idx integer := 0;
  v_item_id uuid;
  v_item_name text;
  v_price_mode text;
  v_variant jsonb;
  v_variant_idx integer := 0;
  v_opt jsonb;
  v_opt_idx integer := 0;
  v_tables_created integer := 0;
  v_qrs_created integer := 0;
  v_categories_created integer := 0;
  v_items_created integer := 0;
  v_variants_created integer := 0;
  v_options_created integer := 0;
begin
  if p_store_id is null or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    return jsonb_build_object('error', 'VALIDATION_ERROR');
  end if;

  select true into v_store_exists
  from public.stores
  where id = p_store_id
  for update;

  if not v_store_exists then
    return jsonb_build_object('error', 'RESOURCE_NOT_FOUND');
  end if;

  -- Tables & Table QRs
  if jsonb_typeof(p_payload->'tableLabels') = 'array' then
    for v_table_label in
      select btrim(value)
      from jsonb_array_elements_text(p_payload->'tableLabels')
      where btrim(value) <> ''
    loop
      select id into v_table_id
      from public.dining_tables
      where store_id = p_store_id
        and archived_at is null
        and lower(public.p2_normalize_table_label(label)) = lower(public.p2_normalize_table_label(v_table_label))
      limit 1;

      if v_table_id is null then
        insert into public.dining_tables (store_id, label, active)
        values (p_store_id, v_table_label, true)
        returning id into v_table_id;
        v_tables_created := v_tables_created + 1;
      end if;

      if not exists (
        select 1 from public.qr_codes
        where store_id = p_store_id
          and type = 'table'
          and table_id = v_table_id
          and retired_at is null
      ) then
        insert into public.qr_codes (store_id, type, table_id, active)
        values (p_store_id, 'table', v_table_id, true);
        v_qrs_created := v_qrs_created + 1;
      end if;
    end loop;
  end if;

  -- Takeaway QR
  if coalesce((p_payload->>'createTakeawayQr')::boolean, false) then
    if not exists (
      select 1 from public.qr_codes
      where store_id = p_store_id
        and type = 'takeaway'
        and retired_at is null
    ) then
      insert into public.qr_codes (store_id, type, table_id, active)
      values (p_store_id, 'takeaway', null, true);
      v_qrs_created := v_qrs_created + 1;
    end if;
  end if;

  -- Categories, Items, Variants & Options
  if jsonb_typeof(p_payload->'categories') = 'array' then
    for v_cat in select value from jsonb_array_elements(p_payload->'categories') loop
      v_cat_idx := v_cat_idx + 1;
      v_cat_name := btrim(coalesce(v_cat->>'name', ''));
      v_cat_station := nullif(btrim(coalesce(v_cat->>'station', '')), '');
      if v_cat_name = '' then
        continue;
      end if;
      if v_cat_station is not null and v_cat_station !~ '^[a-z][a-z0-9_]{0,31}$' then
        return jsonb_build_object('error', 'VALIDATION_ERROR');
      end if;

      select id, archived_at into v_cat_id, v_cat_archived_at
      from public.menu_categories
      where store_id = p_store_id
        and lower(btrim(name)) = lower(v_cat_name)
      limit 1;

      if v_cat_id is not null and v_cat_archived_at is not null then
        continue;
      end if;

      if v_cat_id is null then
        insert into public.menu_categories (store_id, name, sort_order, active, station)
        values (p_store_id, v_cat_name, v_cat_idx, true, v_cat_station)
        returning id into v_cat_id;
        v_categories_created := v_categories_created + 1;
      end if;

      v_item_idx := 0;
      if jsonb_typeof(v_cat->'items') = 'array' then
        for v_item in select value from jsonb_array_elements(v_cat->'items') loop
          v_item_idx := v_item_idx + 1;
          v_item_name := btrim(coalesce(v_item->>'name', ''));
          if v_item_name = '' then
            continue;
          end if;

          select id into v_item_id
          from public.menu_items
          where store_id = p_store_id
            and category_id = v_cat_id
            and archived_at is null
            and lower(btrim(name)) = lower(v_item_name)
          limit 1;

          if v_item_id is null then
            v_price_mode := coalesce(nullif(v_item->>'priceMode', ''), 'single');
            if v_price_mode not in ('single', 'variants') then
              return jsonb_build_object('error', 'VALIDATION_ERROR');
            end if;

            insert into public.menu_items (
              store_id, category_id, name, description, price_vnd, price_mode, available, active, sort_order
            )
            values (
              p_store_id,
              v_cat_id,
              v_item_name,
              nullif(v_item->>'description', ''),
              coalesce((v_item->>'priceVnd')::bigint, 0),
              v_price_mode,
              coalesce((v_item->>'available')::boolean, true),
              true,
              v_item_idx
            )
            returning id into v_item_id;
            v_items_created := v_items_created + 1;

            if v_price_mode = 'variants' and jsonb_typeof(v_item->'variants') = 'array' then
              v_variant_idx := 0;
              for v_variant in select value from jsonb_array_elements(v_item->'variants') loop
                v_variant_idx := v_variant_idx + 1;
                insert into public.menu_item_variants (
                  store_id, menu_item_id, name, price_vnd, sort_order, is_default, is_active
                )
                values (
                  p_store_id,
                  v_item_id,
                  btrim(v_variant->>'name'),
                  (v_variant->>'priceVnd')::bigint,
                  v_variant_idx,
                  coalesce((v_variant->>'isDefault')::boolean, v_variant_idx = 1),
                  coalesce((v_variant->>'isActive')::boolean, true)
                );
                v_variants_created := v_variants_created + 1;
              end loop;
            end if;

            if jsonb_typeof(v_item->'options') = 'array' then
              v_opt_idx := 0;
              for v_opt in select value from jsonb_array_elements(v_item->'options') loop
                v_opt_idx := v_opt_idx + 1;
                insert into public.menu_item_options (
                  store_id, item_id, name, price_delta_vnd, active, sort_order
                )
                values (
                  p_store_id,
                  v_item_id,
                  btrim(v_opt->>'name'),
                  coalesce((v_opt->>'priceDeltaVnd')::bigint, 0),
                  coalesce((v_opt->>'active')::boolean, true),
                  v_opt_idx
                );
                v_options_created := v_options_created + 1;
              end loop;
            end if;
          end if;
        end loop;
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'data',
    jsonb_build_object(
      'tablesCreated', v_tables_created,
      'qrCodesCreated', v_qrs_created,
      'categoriesCreated', v_categories_created,
      'itemsCreated', v_items_created,
      'variantsCreated', v_variants_created,
      'optionsCreated', v_options_created
    )
  );
end;
$$;

revoke all on function public.admin_seed_store_preset(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_seed_store_preset(uuid, jsonb)
  to service_role;

notify pgrst, 'reload schema';
commit;
