create table pclo_private.confirmation_transfer (
 ticket_hash text primary key check(ticket_hash ~ '^[0-9a-f]{64}$'),
 uid uuid not null references auth.users(id) on delete cascade,
 envelope jsonb not null,
 expires timestamptz not null default now()+interval '30 minutes'
);
alter table pclo_private.confirmation_transfer enable row level security;
revoke all on pclo_private.confirmation_transfer from public,anon,authenticated;
grant usage on schema pclo_private to anon;
create function pclo_private.confirm_publish(h text, payload jsonb) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or h !~ '^[0-9a-f]{64}$' or octet_length(payload::text)>24000 or not exists(
 select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
 and u.email_confirmed_at>now()-interval '1 hour' and u.raw_user_meta_data->'pclo_pair'->>'hash'=h
 ) then raise sqlstate 'PT403'; end if;
 insert into pclo_private.confirmation_transfer(ticket_hash,uid,envelope) values(h,auth.uid(),payload) on conflict do nothing;
 return true;
end $$;
create function pclo_private.confirm_claim(secret text, consume boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare h text; result jsonb;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then return null; end if;
 h:=encode(sha256(convert_to(secret,'UTF8')),'hex');
 if consume then delete from pclo_private.confirmation_transfer where ticket_hash=h; return null; end if;
 select envelope into result from pclo_private.confirmation_transfer where ticket_hash=h and expires>now();
 return result;
end $$;
create function public.pclo_confirm_publish(h text,payload jsonb) returns boolean language sql security invoker set search_path='' as $$select pclo_private.confirm_publish(h,payload)$$;
create function public.pclo_confirm_claim(secret text,consume boolean default false) returns jsonb language sql security invoker set search_path='' as $$select pclo_private.confirm_claim(secret,consume)$$;
revoke execute on function public.pclo_confirm_publish,pclo_private.confirm_publish from public,anon;
revoke execute on function public.pclo_confirm_claim,pclo_private.confirm_claim from public;
grant execute on function public.pclo_confirm_publish,pclo_private.confirm_publish to authenticated;
grant execute on function public.pclo_confirm_claim,pclo_private.confirm_claim to anon,authenticated;
select cron.schedule('pclo-confirmation-expiry','*/15 * * * *',$job$delete from pclo_private.confirmation_transfer where expires<=now()$job$);
