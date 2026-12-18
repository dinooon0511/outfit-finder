create schema pclo_private;
revoke all on schema pclo_private from public,anon,authenticated;
grant usage on schema pclo_private to authenticated;
create table pclo_private.wardrobe(
 uid uuid primary key references auth.users(id) on delete cascade,
 expires timestamptz not null default now()+interval '7 days',
 trial boolean not null default true,
 rev int not null default 1,
 payload jsonb, last_key uuid);
alter table pclo_private.wardrobe enable row level security;
revoke all on pclo_private.wardrobe from anon,authenticated,public;
create index pclo_expiry on pclo_private.wardrobe(expires) where payload is not null;
create function pclo_private.handle(a text,v int,owner_id uuid,body jsonb,nonce uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); m pclo_private.wardrobe; t timestamptz:=now();
begin
 if u is null or u is distinct from owner_id then raise sqlstate 'PT403'; end if;
 if a='start' then insert into pclo_private.wardrobe(uid) values(u) on conflict do nothing; end if;
 select * into m from pclo_private.wardrobe where uid=u for update;
 if m.payload is not null and m.expires+interval '14 days'<=t then
 update pclo_private.wardrobe set payload=null,rev=rev+1 where uid=u returning * into m;
 end if;
 if a in ('save','renew','clear') then
 if m.uid is null or v is distinct from m.rev then raise sqlstate 'PT409'; end if;
 if a='save' then
 if m.expires<=t then raise sqlstate 'PT403'; end if;
 if octet_length(body::text)>12000000 then raise sqlstate 'PT413'; end if;
 if jsonb_typeof(body->'items') is distinct from 'array' or jsonb_typeof(body->'looks') is distinct from 'array' or jsonb_typeof(body->'history') is distinct from 'array' or jsonb_typeof(body->'settings') is distinct from 'object' or jsonb_array_length(body->'items')>300 then raise sqlstate 'PT400'; end if;
 m.payload:=body;
 elsif a='clear' then m.payload:=null;
 else
 if nonce is null or nonce=m.last_key then raise sqlstate 'PT409';end if;
 m.expires:=greatest(t,m.expires)+interval '1 month';m.trial:=false;m.last_key:=nonce;
 end if;
 update pclo_private.wardrobe set rev=rev+1,expires=m.expires,payload=m.payload,trial=m.trial,last_key=m.last_key where uid=u returning * into m;
 end if;
 return jsonb_build_object('owner',u,'signed',true,'registered',m.uid is not null,'until',coalesce(floor(extract(epoch from m.expires)*1000),0),'trial',m.trial,'serverTime',floor(extract(epoch from t)*1000),'rev',coalesce(m.rev,0),'data',case when a='state' and m.rev=v then null else m.payload end);
end $$;
create function public.pclo_personal(a text,v int,owner_id uuid,body jsonb,nonce uuid) returns jsonb language sql security invoker set search_path='' as $$select pclo_private.handle(a,v,owner_id,body,nonce)$$;
revoke execute on function public.pclo_personal,pclo_private.handle from public,anon;
grant execute on function public.pclo_personal,pclo_private.handle to authenticated;
create extension if not exists pg_cron;
select cron.schedule('pclo-wardrobe-expiry','*/15 * * * *',$job$update pclo_private.wardrobe set payload=null,rev=rev+1 where expires<=now()-interval '14 days' and payload is not null$job$);
