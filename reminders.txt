-- Desk buddy reminders: every minute, ask the "notify" function to send due "time to eat" notifications.
-- Paste into Supabase > SQL Editor and press Run. Safe to run again.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname = 'buddy-reminders';
select cron.schedule('buddy-reminders', '* * * * *', $$
  select net.http_post(
    url := 'https://zxxqsrasgarioncpvgde.supabase.co/functions/v1/notify',
    body := '{"op":"due"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb
  );
$$);
select 'Reminders are on' as result;
