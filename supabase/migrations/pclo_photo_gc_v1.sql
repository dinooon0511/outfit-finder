begin;
-- Only the maintenance Edge Function can claim files. A wardrobe row lock
-- serializes claims with writes; tombstones prevent newly saving a claimed ref.
create or replace function public.pclo_photo_gc_claim()
returns text[] language plpgsql security definer set search_path='' as $$
declare o record; m pclo_private.wardrobe; result text[]; uid_value uuid;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role'
    and coalesce(auth.role(),'')<>'service_role' then raise sqlstate 'PT403'; end if;
 for o in
  select s.name,s.owner_id from storage.objects s
  left join pclo_private.wardrobe w on w.uid::text=s.owner_id
  where s.bucket_id='pclo-photos' and s.owner_id ~ '^[0-9a-f-]{36}$'
   and (w.uid is null or w.expires+interval '14 days'<=now() or s.created_at<now()-interval '24 hours')
   and (w.payload is null or strpos(w.payload::text,'"'||'pclo-photo:'||split_part(s.name,'/',2)||'"')=0)
   and not exists(select 1 from pclo_private.photo_gc_pending p where p.name=s.name)
  order by s.created_at limit 100
 loop
  uid_value:=o.owner_id::uuid;
  select * into m from pclo_private.wardrobe where uid=uid_value for update;
  if m.payload is null or strpos(m.payload::text,'"'||'pclo-photo:'||split_part(o.name,'/',2)||'"')=0 then
    insert into pclo_private.photo_gc_pending(name) values(o.name) on conflict do nothing;
  end if;
 end loop;
 select coalesce(array_agg(name),array[]::text[]) into result from (select name from pclo_private.photo_gc_pending order by claimed_at limit 100) q;
 return result;
end $$;
revoke all on function public.pclo_photo_gc_claim() from public,anon,authenticated;
grant execute on function public.pclo_photo_gc_claim() to service_role;
create or replace function public.pclo_photo_gc_finalize()
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise sqlstate 'PT403'; end if;
 delete from pclo_private.photo_gc_pending p where not exists(select 1 from storage.objects o where o.bucket_id='pclo-photos' and o.name=p.name);
 get diagnostics n=row_count; return n;
end $$;
revoke all on function public.pclo_photo_gc_finalize() from public,anon,authenticated;
grant execute on function public.pclo_photo_gc_finalize() to service_role;
-- Auth secret is generated inside the database and never returned.
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'pclo_photo_gc_token','P:CLO maintenance authentication')
where not exists(select 1 from vault.secrets where name='pclo_photo_gc_token');
create or replace function public.pclo_photo_gc_authorize(candidate text)
returns boolean language sql security definer set search_path='' as $$
 select coalesce(length(candidate)=64 and exists(select 1 from vault.decrypted_secrets where name='pclo_photo_gc_token' and decrypted_secret=candidate),false)
$$;
revoke all on function public.pclo_photo_gc_authorize(text) from public,anon,authenticated;
grant execute on function public.pclo_photo_gc_authorize(text) to service_role;
commit;
