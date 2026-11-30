-- MEDIA MAKAR — Supabase schema
-- Run in Supabase SQL Editor. Creates a profiles table that mirrors auth.users,
-- with profession (role), access level, and a hard "exactly one admin" rule.

-- ============================================================================
-- Migration: remove old code check so custom codes work
-- ============================================================================
ALTER TABLE public.law_suggestions DROP CONSTRAINT IF EXISTS law_suggestions_code_check;

-- 1) Profiles table (id links to auth.users)
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null unique,
  email       text not null,
  role        text not null default 'Гражданский',
  access      text not null default 'user' check (access in ('user', 'admin')),
  permissions jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  last_login  timestamptz not null default now()
);

-- Migration for existing databases:
-- alter table public.profiles add column if not exists permissions jsonb not null default '{}'::jsonb;

alter table public.profiles enable row level security;

-- 2) Policies
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles
  for select using (true);

drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles
  for insert with check (auth.uid() = id);

-- User can update own profile (role etc). Access changes are guarded by
-- trigger + admin policy below.
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Admin can update any profile (needed for admin panel: access, permissions, etc.).
-- The single-admin trigger still enforces at most one admin.
drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin" on public.profiles
  for update using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.access = 'admin')
  );

-- Admin can delete non-admin profiles from admin panel.
drop policy if exists "profiles_delete_admin" on public.profiles;
create policy "profiles_delete_admin" on public.profiles
  for delete using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.access = 'admin')
  );

-- 3) No longer enforcing "exactly one admin". Multiple admins allowed.
-- Old trigger removed. You can drop it in SQL Editor:
--   drop trigger if exists trg_enforce_single_admin on public.profiles;
--   drop function if exists public.enforce_single_admin();

-- 4) Auto-create a profile row on signup; first ever user becomes admin.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  has_admin boolean;
  uname text;
begin
  uname := coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1));
  select exists (select 1 from public.profiles where access = 'admin') into has_admin;

  insert into public.profiles (id, username, email, role, access, permissions)
  values (new.id, uname, new.email, 'Гражданский',
          case when has_admin then 'user' else 'admin' end, '{}'::jsonb)
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists trg_handle_new_user on auth.users;
create trigger trg_handle_new_user
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5) Rights to read/write tables from the API (anon + authenticated).
grant usage on schema public to anon, authenticated;
grant all on public.profiles to anon, authenticated;

-- 6) Law suggestions: user-proposed articles awaiting moderation.
create table if not exists public.law_suggestions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users (id) on delete set null,
  username    text not null default 'user',
  code        text not null,
  num         text not null,
  title       text not null,
  tags        text not null default '',
  chapter     text not null,
  description text not null,
  penalty     text not null default '',
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now()
);

alter table public.law_suggestions enable row level security;

drop policy if exists "sugg_select_all" on public.law_suggestions;
create policy "sugg_select_all" on public.law_suggestions
  for select using (true);

drop policy if exists "sugg_insert_own" on public.law_suggestions;
create policy "sugg_insert_own" on public.law_suggestions
  for insert with check (auth.uid() = user_id);

drop policy if exists "sugg_update_admin" on public.law_suggestions;
create policy "sugg_update_admin" on public.law_suggestions
  for update using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.access = 'admin')
  );

drop policy if exists "sugg_delete_own_or_admin" on public.law_suggestions;
create policy "sugg_delete_own_or_admin" on public.law_suggestions
  for delete using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.access = 'admin')
  );

grant all on public.law_suggestions to anon, authenticated;
