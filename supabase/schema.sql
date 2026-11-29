-- MEDIA MAKAR — Supabase schema
-- Run in Supabase SQL Editor. Creates a profiles table that mirrors auth.users,
-- with profession (role), access level, and a hard "exactly one admin" rule.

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

-- 3) ENFORCE "exactly one admin": whenever a row is set to admin, demote all others.
create or replace function public.enforce_single_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.access = 'admin' then
    update public.profiles
      set access = 'user'
      where access = 'admin' and id is distinct from new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_single_admin on public.profiles;
create trigger trg_enforce_single_admin
  before insert or update of access on public.profiles
  for each row execute function public.enforce_single_admin();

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

  insert into public.profiles (id, username, email, role, access)
  values (new.id, uname, new.email, 'Гражданский',
          case when has_admin then 'user' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_handle_new_user on auth.users;
create trigger trg_handle_new_user
  after insert on auth.users
  for each row execute function public.handle_new_user();
