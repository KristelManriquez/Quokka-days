-- Quokka Days — database schema for Supabase (PostgreSQL)
-- Run the whole file in Supabase → SQL Editor → New query → Run.
-- Safe to run more than once.

-- 1. Shifts: one row per person per worked day ------------------------------
create table if not exists public.shifts (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid()
                          references auth.users (id) on delete cascade,
  work_date             date not null,
  start_time            time not null,
  end_time              time not null,                -- at or before start_time = ends the next day
  unpaid_break_minutes  smallint not null default 0
                          check (unpaid_break_minutes between 0 and 120),
  -- Paid minutes = shift length (wrapping past midnight) minus the unpaid break.
  paid_minutes          integer generated always as (
                          greatest(
                            (extract(epoch from (end_time - start_time))::integer / 60
                              + case when end_time <= start_time then 1440 else 0 end)
                            - unpaid_break_minutes,
                            0)
                        ) stored,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint one_shift_per_day unique (user_id, work_date)
);

create index if not exists shifts_user_date_idx on public.shifts (user_id, work_date desc);

-- 2. Keep updated_at current -------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists shifts_touch_updated_at on public.shifts;
create trigger shifts_touch_updated_at
  before update on public.shifts
  for each row execute function public.touch_updated_at();

-- 3. Row Level Security: people can only see and change their own shifts -----
alter table public.shifts enable row level security;

drop policy if exists "shifts_select_own" on public.shifts;
create policy "shifts_select_own" on public.shifts
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "shifts_insert_own" on public.shifts;
create policy "shifts_insert_own" on public.shifts
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "shifts_update_own" on public.shifts;
create policy "shifts_update_own" on public.shifts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "shifts_delete_own" on public.shifts;
create policy "shifts_delete_own" on public.shifts
  for delete to authenticated using (user_id = auth.uid());

-- 4. Weekly progress ----------------------------------------------------------
-- A week (Monday to Sunday) with 35 paid hours or more counts as 7 days;
-- otherwise only the days actually worked count.
-- security_invoker makes the views follow the RLS policies above.
create or replace view public.weekly_progress
with (security_invoker = true) as
select
  user_id,
  date_trunc('week', work_date)::date                     as week_start,
  round(sum(paid_minutes) / 60.0, 2)                      as paid_hours,
  count(*) filter (where paid_minutes > 0)                as days_worked,
  case when sum(paid_minutes) >= 35 * 60 then 7
       else count(*) filter (where paid_minutes > 0)
  end                                                     as credited_days
from public.shifts
group by user_id, date_trunc('week', work_date);

create or replace view public.user_progress
with (security_invoker = true) as
select
  user_id,
  sum(credited_days)                          as credited_days,
  greatest(88 - sum(credited_days), 0)        as days_left,
  sum(paid_hours)                             as paid_hours,
  count(*)                                    as weeks_logged
from public.weekly_progress
group by user_id;
