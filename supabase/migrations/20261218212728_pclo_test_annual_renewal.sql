CREATE OR REPLACE FUNCTION pclo_private.handle(a text, v integer, owner_id uuid, body jsonb, nonce uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 m.expires:=greatest(t,m.expires)+(case when body->>'period'='year' then interval '1 year' else interval '1 month' end);m.trial:=false;m.last_key:=nonce;
 end if;
 update pclo_private.wardrobe set rev=rev+1,expires=m.expires,payload=m.payload,trial=m.trial,last_key=m.last_key where uid=u returning * into m;
 end if;
 return jsonb_build_object('owner',u,'signed',true,'registered',m.uid is not null,'until',coalesce(floor(extract(epoch from m.expires)*1000),0),'trial',m.trial,'serverTime',floor(extract(epoch from t)*1000),'rev',coalesce(m.rev,0),'data',case when a='state' and m.rev=v then null else m.payload end);
end $function$;
