-- FIX01: menu variants replaced the HF01 owner asset metadata projection.
-- Restore the additive owner fields while preserving variant/option pricing.
-- No table, Storage policy, function security mode, or EXECUTE grant changes.
begin;
set local lock_timeout='3s';
do $preflight$
declare target regprocedure := to_regprocedure('public.menu_item_view(public.menu_items,boolean)');
begin
 if target is null or not exists (
  select 1 from pg_proc p join pg_language l on l.oid=p.prolang
  where p.oid=target and l.lanname='sql' and p.prokind='f'
   and p.prorettype='jsonb'::regtype and p.provolatile='s' and not p.prosecdef
   and p.proconfig=array['search_path=pg_catalog']
   and md5(replace(p.prosrc,chr(13),''))='d0098c85561cadab0364c1bdc08dfcf3'
   and not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
    where acl.grantee=0 and acl.privilege_type='EXECUTE')
 ) then raise exception 'FIX01 unsupported menu_item_view source/config/ACL drift'; end if;
 if has_function_privilege('anon',target,'EXECUTE')
  or has_function_privilege('authenticated',target,'EXECUTE')
  or not has_function_privilege('service_role',target,'EXECUTE') then
  raise exception 'FIX01 unsupported menu_item_view role grants';
 end if;
 if not exists(select 1 from pg_attribute where attrelid='public.menu_items'::regclass and attname='image_path' and not attisdropped)
  or not exists(select 1 from pg_attribute where attrelid='public.menu_items'::regclass and attname='archived_at' and not attisdropped)
  or to_regclass('public.menu_item_variants') is null then
  raise exception 'FIX01 owner asset/variant projection dependencies missing';
 end if;
end; $preflight$;

create or replace function public.menu_item_view(i public.menu_items,owner_view boolean) returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('id',i.id,'categoryId',i.category_id,'name',i.name,'description',i.description,
  'priceVnd',coalesce((select v.price_vnd from public.menu_item_variants v where v.store_id=i.store_id and v.menu_item_id=i.id and v.is_active and v.is_default),i.price_vnd),'priceMode',i.price_mode,
  'imageUrl',i.image_url,'available',i.available,'updatedAt',i.updated_at,
  'variants',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'priceVnd',v.price_vnd,'isDefault',v.is_default,'isActive',v.is_active,'sortOrder',v.sort_order) order by v.sort_order,v.name,v.id)
    from public.menu_item_variants v where v.store_id=i.store_id and v.menu_item_id=i.id and (owner_view or v.is_active)),'[]'::jsonb),
  'options',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'priceDeltaVnd',o.price_delta_vnd,'available',o.active) order by o.sort_order,o.name,o.id)
   from public.menu_item_options o where o.item_id=i.id and o.store_id=i.store_id and (owner_view or o.active)),'[]'::jsonb))
  ||case when owner_view then jsonb_build_object('active',i.active,'imagePath',i.image_path,'archivedAt',i.archived_at) else '{}'::jsonb end;
$$;
notify pgrst,'reload schema';
commit;
