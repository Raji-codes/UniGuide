-- Run this SQL in your Supabase Dashboard -> SQL Editor

create table if not exists public.deadline_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null,
  deadline_key text not null,
  title text not null,
  due_date date not null,
  category text not null default 'Notices',
  source_title text not null default 'Personal Reminder',
  is_custom boolean not null default false,
  email_enabled boolean not null default true,
  last_emailed_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, deadline_key)
);

create index if not exists idx_deadline_reminders_due
  on public.deadline_reminders (due_date, email_enabled, last_emailed_on);

create or replace function public.set_deadline_reminders_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_deadline_reminders_updated_at on public.deadline_reminders;
create trigger trg_deadline_reminders_updated_at
before update on public.deadline_reminders
for each row
execute function public.set_deadline_reminders_updated_at();

alter table public.deadline_reminders enable row level security;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.deadline_reminders to authenticated;
grant all on table public.deadline_reminders to service_role;

drop policy if exists "Users can view own deadline reminders" on public.deadline_reminders;
create policy "Users can view own deadline reminders"
  on public.deadline_reminders
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own deadline reminders" on public.deadline_reminders;
create policy "Users can insert own deadline reminders"
  on public.deadline_reminders
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own deadline reminders" on public.deadline_reminders;
create policy "Users can update own deadline reminders"
  on public.deadline_reminders
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own deadline reminders" on public.deadline_reminders;
create policy "Users can delete own deadline reminders"
  on public.deadline_reminders
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- Daily Cron Setup (run after deploying the Edge Function & setting secrets)
-- Replace YOUR_CRON_SECRET with the exact CRON_SECRET you set in Edge Function Secrets.
-- Runs every day at 02:30 UTC (08:00 AM IST).
-- ============================================================================
-- create extension if not exists pg_cron;
-- create extension if not exists pg_net;
--
-- select cron.unschedule('uniguide-daily-deadline-emails')
-- where exists (
--   select 1 from cron.job where jobname = 'uniguide-daily-deadline-emails'
-- );
--
-- select cron.schedule(
--   'uniguide-daily-deadline-emails',
--   '30 2 * * *',
--   $$
--   select net.http_post(
--     url := 'https://dkxljyhyxqinjqcsdbhr.supabase.co/functions/v1/send-deadline-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer YOUR_CRON_SECRET'
--     ),
--     body := '{}'::jsonb
--   ) as request_id;
--   $$
-- );
