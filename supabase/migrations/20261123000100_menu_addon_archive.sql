-- A removed add-on is archived. An out-of-stock add-on remains editable.
begin;
set local lock_timeout = '3s';

alter table public.menu_item_options
 add column archived_at timestamptz,
 add constraint menu_item_options_archived_unavailable check (archived_at is null or not active);

create or replace function public.menu_item_view(i public.menu_items,owner_view boolean) returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('id',i.id,'categoryId',i.category_id,'name',i.name,'description',i.description,
  'priceVnd',coalesce((select v.price_vnd from public.menu_item_variants v where v.store_id=i.store_id and v.menu_item_id=i.id and v.is_active and v.is_default),i.price_vnd),'priceMode',i.price_mode,
  'imageUrl',i.image_url,'available',i.available,'updatedAt',i.updated_at,
  'variants',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'priceVnd',v.price_vnd,'isDefault',v.is_default,'isActive',v.is_active,'sortOrder',v.sort_order) order by v.sort_order,v.name,v.id)
    from public.menu_item_variants v where v.store_id=i.store_id and v.menu_item_id=i.id and (owner_view or v.is_active)),'[]'::jsonb),
  'options',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'priceDeltaVnd',o.price_delta_vnd,'available',o.active) order by o.sort_order,o.name,o.id)
   from public.menu_item_options o where o.item_id=i.id and o.store_id=i.store_id and o.archived_at is null and (owner_view or o.active)),'[]'::jsonb))
  ||case when owner_view then jsonb_build_object('active',i.active,'imagePath',i.image_path,'archivedAt',i.archived_at) else '{}'::jsonb end;
$$;

-- Patch only add-on replacement so category, price and variant handling stays
-- on the current RPC, including its store lock, CAS and idempotency checks.
do $patch$
declare
 definition text := replace(pg_get_functiondef('public.p2_menu_execute(text,jsonb)'::regprocedure),chr(13),'');
 validate_option constant text := 'from public.menu_item_options where id=(option_row->>''id'')::uuid and item_id=i.id and store_id=sid)';
 archive_options constant text := 'update public.menu_item_options set active=false where item_id=i.id and store_id=sid and active';
 update_option constant text := 'sort_order=ordinal::integer where id=(option_row->>''id'')::uuid and item_id=i.id and store_id=sid;';
begin
 if strpos(definition,validate_option)=0 or strpos(definition,archive_options)=0 or strpos(definition,update_option)=0 then
  raise exception 'P01 unsupported menu RPC option replacement';
 end if;
 definition:=replace(definition,validate_option,
  'from public.menu_item_options where id=(option_row->>''id'')::uuid and item_id=i.id and store_id=sid and archived_at is null)');
 definition:=replace(definition,archive_options,
  'update public.menu_item_options set active=false,archived_at=clock_timestamp() where item_id=i.id and store_id=sid and archived_at is null');
 definition:=replace(definition,update_option,
  'sort_order=ordinal::integer where id=(option_row->>''id'')::uuid and item_id=i.id and store_id=sid and archived_at is null;');
 execute definition;
end;
$patch$;

notify pgrst,'reload schema';
commit;
