-- Production additive migration; retains all existing wardrobe payloads.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('pclo-photos','pclo-photos',false,1048576,array['image/webp','image/jpeg','image/png'])
on conflict(id) do nothing;

create table if not exists pclo_private.photo_gc_pending(
 name text primary key, claimed_at timestamptz not null default now()
);
alter table pclo_private.photo_gc_pending enable row level security;
revoke all on pclo_private.photo_gc_pending from public,anon,authenticated;

create or replace function pclo_private.photo_access_ok(object_name text, writing boolean)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare u uuid:=auth.uid(); exp timestamptz; n bigint; total bigint;
begin
 if u is null or object_name !~ ('^'||u::text||'/[a-f0-9]{64}\.(webp|jpeg|png)$') then return false; end if;
 select expires into exp from pclo_private.wardrobe where uid=u;
 if exp is null or exp+interval '14 days'<=now() then return false; end if;
 if not writing then return true; end if;
 if exp<=now() then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pclo-photo:'||u::text,0));
 if exists(select 1 from pclo_private.photo_gc_pending where name=object_name) then return false; end if;
 select count(*),coalesce(sum(case when metadata->>'size' ~ '^[0-9]{1,12}$' then (metadata->>'size')::bigint else 1048576 end),0)
 into n,total from storage.objects where bucket_id='pclo-photos' and owner_id=u::text;
 -- Conservative quota: reserve the maximum allowed file size for this insert.
 return n<420 and total+1048576<=25165824;
end $$;
revoke all on function pclo_private.photo_access_ok(text,boolean) from public,anon,authenticated;
grant execute on function pclo_private.photo_access_ok(text,boolean) to authenticated;
grant usage on schema pclo_private to authenticated;

create policy pclo_photo_read on storage.objects for select to authenticated
using (bucket_id='pclo-photos' and owner_id=(select auth.uid())::text and pclo_private.photo_access_ok(name,false));
create policy pclo_photo_upload on storage.objects for insert to authenticated
with check (bucket_id='pclo-photos' and owner_id=(select auth.uid())::text and pclo_private.photo_access_ok(name,true));
-- No client UPDATE/DELETE. Immutable content paths; cleanup through Storage API only.

create table if not exists pclo_private.write_budget (
 uid uuid primary key references auth.users(id) on delete cascade,
 minute_bucket timestamptz not null, n integer not null
);
alter table pclo_private.write_budget enable row level security;
revoke all on pclo_private.write_budget from public,anon,authenticated;

create or replace function pclo_private.handle(a text,v integer,owner_id uuid,body jsonb,nonce uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); m pclo_private.wardrobe; t timestamptz:=now(); used integer;
begin
 if u is null or u is distinct from owner_id then raise sqlstate 'PT403'; end if;
 if a not in ('start','state','save','renew','clear') or a is null then raise sqlstate 'PT400'; end if;
 if a='start' then insert into pclo_private.wardrobe(uid) values(u) on conflict do nothing; end if;
 select * into m from pclo_private.wardrobe where uid=u for update;
 if m.payload is not null and m.expires+interval '14 days'<=t then
  update pclo_private.wardrobe set payload=null,rev=rev+1 where uid=u returning * into m;
 end if;
 if a in ('save','renew','clear') then
  if m.uid is null or v is distinct from m.rev then raise sqlstate 'PT409'; end if;
  insert into pclo_private.write_budget(uid,minute_bucket,n) values(u,date_trunc('minute',t),1)
  on conflict(uid) do update set n=case when pclo_private.write_budget.minute_bucket=excluded.minute_bucket then pclo_private.write_budget.n+1 else 1 end,minute_bucket=excluded.minute_bucket returning n into used;
  if used>20 then raise sqlstate 'PT429'; end if;
  if a='save' then
   if m.expires<=t then raise sqlstate 'PT403'; end if;
   if body is null or octet_length(body::text)>12000000 then raise sqlstate 'PT413'; end if;
   if jsonb_typeof(body->'items') is distinct from 'array' or jsonb_typeof(body->'looks') is distinct from 'array' or jsonb_typeof(body->'history') is distinct from 'array' or jsonb_typeof(body->'settings') is distinct from 'object' or jsonb_array_length(body->'items')>300 then raise sqlstate 'PT400'; end if;
   -- Reject missing, foreign, or pending-deletion refs before changing any data.
   if exists(select 1 from (select distinct x#>>'{}' as ref from jsonb_path_query(body,'$.** ? (@.type() == "string")') x where x#>>'{}' like 'pclo-photo:%') refs
   where ref !~ '^pclo-photo:[a-f0-9]{64}\.(webp|jpeg|png)$'
     or not exists(select 1 from storage.objects o where o.bucket_id='pclo-photos' and o.name=u::text||'/'||substring(ref from 12) and o.owner_id=u::text)
     or exists(select 1 from pclo_private.photo_gc_pending p where p.name=u::text||'/'||substring(ref from 12))) then raise sqlstate 'PT400'; end if;
   m.payload:=body;
  elsif a='clear' then m.payload:=null;
  else
   -- QA-only renewal; never interpret this as a verified payment. Do not accumulate unlimited months.
   if nonce is null or nonce=m.last_key then raise sqlstate 'PT409'; end if;
   if body->>'period' not in ('month','year') or body->>'period' is null then raise sqlstate 'PT400'; end if;
   if m.expires>t+interval '1 year' then raise sqlstate 'PT403'; end if;
   m.expires:=least(t+interval '1 year',greatest(t,m.expires)+(case when body->>'period'='year' then interval '1 year' else interval '1 month' end));m.trial:=false;m.last_key:=nonce;
  end if;
  update pclo_private.wardrobe set rev=rev+1,expires=m.expires,payload=m.payload,trial=m.trial,last_key=m.last_key where uid=u returning * into m;
 end if;
 return jsonb_build_object('owner',u,'signed',true,'registered',m.uid is not null,'until',coalesce(floor(extract(epoch from m.expires)*1000),0),'trial',m.trial,'serverTime',floor(extract(epoch from t)*1000),'rev',coalesce(m.rev,0),'data',case when a='state' and m.rev=v then null else m.payload end);
end $$;

-- Empty pre-P:CLO tables retained for rollback, but no browser access.
revoke all on public.user_state,public.user_state_sections from public,anon,authenticated;
revoke all on function public.styleos_save_section(text,jsonb,bigint) from public,anon,authenticated;
create index if not exists confirmation_transfer_uid_idx on pclo_private.confirmation_transfer(uid);
commit;
