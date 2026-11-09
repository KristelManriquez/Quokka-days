-- Mis 88 días — esquema de base de datos para Supabase
-- Ejecuta este archivo completo en Supabase → SQL Editor → New query → Run.
-- Es idempotente: puedes volver a correrlo sin perder datos.

-- 1. Tabla de semanas trabajadas -------------------------------------------
create table if not exists public.weeks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  week_start    date not null,                       -- lunes de la semana
  hours         numeric(5,2) not null check (hours >= 0 and hours <= 100),
  days_worked   smallint     not null check (days_worked between 0 and 7),
  note          text check (note is null or char_length(note) <= 80),
  -- Regla de conteo: 35 h o más = semana completa (7 días); si no, solo los días trabajados.
  credited_days smallint generated always as (
                  case when hours >= 35 then 7 else days_worked end
                ) stored,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint week_starts_on_monday check (extract(isodow from week_start) = 1),
  constraint one_entry_per_week unique (user_id, week_start)
);

create index if not exists weeks_user_week_idx on public.weeks (user_id, week_start desc);

-- 2. updated_at automático ---------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists weeks_touch_updated_at on public.weeks;
create trigger weeks_touch_updated_at
  before update on public.weeks
  for each row execute function public.touch_updated_at();

-- 3. Seguridad: cada persona solo ve y edita sus propias semanas -------------
alter table public.weeks enable row level security;

drop policy if exists "weeks_select_own" on public.weeks;
create policy "weeks_select_own" on public.weeks
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "weeks_insert_own" on public.weeks;
create policy "weeks_insert_own" on public.weeks
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "weeks_update_own" on public.weeks;
create policy "weeks_update_own" on public.weeks
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "weeks_delete_own" on public.weeks;
create policy "weeks_delete_own" on public.weeks
  for delete to authenticated using (user_id = auth.uid());

-- 4. Resumen por persona (respeta las mismas reglas de seguridad) ------------
create or replace view public.my_progress
with (security_invoker = true) as
select
  user_id,
  count(*)                              as weeks_logged,
  coalesce(sum(credited_days), 0)       as credited_days,
  greatest(88 - coalesce(sum(credited_days), 0), 0) as days_left,
  coalesce(sum(hours), 0)               as total_hours
from public.weeks
group by user_id;
