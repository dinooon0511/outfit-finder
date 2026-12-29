begin;
create extension if not exists pg_net with schema extensions;
select cron.schedule('pclo-photo-maintenance','*/15 * * * *',$job$
select net.http_post(
 url:='https://maqhxkhltckttfwhyoqn.supabase.co/functions/v1/pclo-photo-maintenance',
 headers:=jsonb_build_object('Content-Type','application/json','x-pclo-maintenance',(select decrypted_secret from vault.decrypted_secrets where name='pclo_photo_gc_token')),
 body:='{}'::jsonb,
 timeout_milliseconds:=15000
);
$job$);
commit;
