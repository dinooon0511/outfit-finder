-- Apply only after Pages client supporting private photo references is live.
begin;
alter table pclo_private.write_budget add column if not exists read_n integer not null default 0;
create table if not exists pclo_private.runtime_config(id integer primary key check(id=1),qa_renew_enabled boolean not null default false);
alter table pclo_private.runtime_config enable row level security;
revoke all on pclo_private.runtime_config from public,anon,authenticated;
-- The app is currently explicitly in QA mode; no real charge is claimed.
insert into pclo_private.runtime_config(id,qa_renew_enabled) values(1,true) on conflict(id) do nothing;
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
 if a in ('start','state') then
  insert into pclo_private.write_budget(uid,minute_bucket,n,read_n) values(u,date_trunc('minute',t),0,1)
  on conflict(uid) do update set read_n=case when pclo_private.write_budget.minute_bucket=excluded.minute_bucket then pclo_private.write_budget.read_n+1 else 1 end,n=case when pclo_private.write_budget.minute_bucket=excluded.minute_bucket then pclo_private.write_budget.n else 0 end,minute_bucket=excluded.minute_bucket returning read_n into used;
  if used>60 then raise sqlstate 'PT429'; end if;
 end if;
 if a in ('save','renew','clear') then
  if m.uid is null or v is distinct from m.rev then raise sqlstate 'PT409'; end if;
  insert into pclo_private.write_budget(uid,minute_bucket,n) values(u,date_trunc('minute',t),1)
  on conflict(uid) do update set n=case when pclo_private.write_budget.minute_bucket=excluded.minute_bucket then pclo_private.write_budget.n+1 else 1 end,read_n=case when pclo_private.write_budget.minute_bucket=excluded.minute_bucket then pclo_private.write_budget.read_n else 0 end,minute_bucket=excluded.minute_bucket returning n into used;
  if used>20 then raise sqlstate 'PT429'; end if;
  if a='save' then
   if m.expires<=t then raise sqlstate 'PT403'; end if;
   if body is null or octet_length(body::text)>2097152 then raise sqlstate 'PT413'; end if;
   if jsonb_typeof(body->'items') is distinct from 'array' or jsonb_typeof(body->'looks') is distinct from 'array' or jsonb_typeof(body->'history') is distinct from 'array' or jsonb_typeof(body->'settings') is distinct from 'object' or jsonb_array_length(body->'items')>300 then raise sqlstate 'PT400'; end if;
   -- Legacy inline values may be preserved during migration, but no new base64
   -- values are accepted. This also prevents direct RPC bypass of private storage.
   if exists(select 1 from jsonb_path_query(body,'$.** ? (@.type() == "string")') x
     where x#>>'{}' like 'data:image/%' and (m.payload is null or strpos(m.payload::text,x#>>'{}')=0)) then raise sqlstate 'PT400'; end if;
   -- Reject missing, foreign, or pending-deletion refs before changing any data.
   if exists(select 1 from (select distinct x#>>'{}' as ref from jsonb_path_query(body,'$.** ? (@.type() == "string")') x where x#>>'{}' like 'pclo-photo:%') refs
   where ref !~ '^pclo-photo:[a-f0-9]{64}\.(webp|jpeg|png)$'
     or not exists(select 1 from storage.objects o where o.bucket_id='pclo-photos' and o.name=u::text||'/'||substring(ref from 12) and o.owner_id=u::text)
     or exists(select 1 from pclo_private.photo_gc_pending p where p.name=u::text||'/'||substring(ref from 12))) then raise sqlstate 'PT400'; end if;
   m.payload:=body;
  elsif a='clear' then m.payload:=null;
  else
   if not coalesce((select qa_renew_enabled from pclo_private.runtime_config where id=1),false) then raise sqlstate 'PT403'; end if;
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

commit;
