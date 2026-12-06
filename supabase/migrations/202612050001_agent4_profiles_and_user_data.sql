-- CINEMAX Agent 4 — authenticated user data
--
-- Apply this migration to the same Supabase project used by the deployed site.
-- It is intentionally idempotent so it can be re-run safely.
--
-- Security model:
--   * profiles, watchlists, user_ratings, watch_progress and user_preferences
--     are readable/writable only by the authenticated owner.
--   * No anonymous access is granted.
--   * The browser never receives a service-role key.
--   * user_id defaults to auth.uid(), and every INSERT/UPDATE policy re-checks
--     auth.uid() so a forged frontend id cannot create another user's row.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Timestamp helper
-- ---------------------------------------------------------------------------
create or replace function public.cinemax_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop trigger if exists cinemax_profiles_touch on public.profiles;
create trigger cinemax_profiles_touch
  before update on public.profiles
  for each row execute function public.cinemax_touch_updated_at();

-- Create a profile automatically for every new Google user.
create or replace function public.cinemax_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_avatar text;
begin
  v_name := coalesce(
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), '')
  );
  v_avatar := coalesce(
    nullif(new.raw_user_meta_data->>'avatar_url', ''),
    nullif(new.raw_user_meta_data->>'picture', '')
  );

  insert into public.profiles (id, display_name, avatar_url)
  values (new.id, v_name, v_avatar)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists cinemax_on_auth_user_created on auth.users;
create trigger cinemax_on_auth_user_created
  after insert on auth.users
  for each row execute function public.cinemax_handle_new_user();

-- Backfill profiles for users created before this migration was applied.
insert into public.profiles (id, display_name, avatar_url)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data->>'full_name', ''),
    nullif(u.raw_user_meta_data->>'name', ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), '')
  ),
  coalesce(
    nullif(u.raw_user_meta_data->>'avatar_url', ''),
    nullif(u.raw_user_meta_data->>'picture', '')
  )
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- watchlists (watchlist + favourites share one owner-scoped table)
-- ---------------------------------------------------------------------------
create table if not exists public.watchlists (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title_id text not null,
  kind text not null default 'watchlist' check (kind in ('watchlist', 'favorite')),
  item jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, title_id, kind)
);

create index if not exists watchlists_user_created_idx
  on public.watchlists (user_id, kind, created_at desc);

alter table public.watchlists enable row level security;
revoke all on public.watchlists from anon;
grant select, insert, update, delete on public.watchlists to authenticated;

drop policy if exists "watchlists_select_own" on public.watchlists;
create policy "watchlists_select_own" on public.watchlists
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "watchlists_insert_own" on public.watchlists;
create policy "watchlists_insert_own" on public.watchlists
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "watchlists_update_own" on public.watchlists;
create policy "watchlists_update_own" on public.watchlists
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "watchlists_delete_own" on public.watchlists;
create policy "watchlists_delete_own" on public.watchlists
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- user_ratings
-- ---------------------------------------------------------------------------
create table if not exists public.user_ratings (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title_id text not null,
  title text not null,
  score smallint not null check (score between 1 and 10),
  review text check (review is null or char_length(review) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id)
);

create index if not exists user_ratings_user_updated_idx
  on public.user_ratings (user_id, updated_at desc);

alter table public.user_ratings enable row level security;
revoke all on public.user_ratings from anon;
grant select, insert, update, delete on public.user_ratings to authenticated;

drop policy if exists "user_ratings_select_own" on public.user_ratings;
create policy "user_ratings_select_own" on public.user_ratings
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "user_ratings_insert_own" on public.user_ratings;
create policy "user_ratings_insert_own" on public.user_ratings
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "user_ratings_update_own" on public.user_ratings;
create policy "user_ratings_update_own" on public.user_ratings
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_ratings_delete_own" on public.user_ratings;
create policy "user_ratings_delete_own" on public.user_ratings
  for delete to authenticated using (auth.uid() = user_id);

drop trigger if exists cinemax_user_ratings_touch on public.user_ratings;
create trigger cinemax_user_ratings_touch
  before update on public.user_ratings
  for each row execute function public.cinemax_touch_updated_at();

-- ---------------------------------------------------------------------------
-- watch_progress
-- ---------------------------------------------------------------------------
create table if not exists public.watch_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title_id text not null,
  source_id text not null,
  title text not null,
  poster text,
  media_type text not null check (media_type in ('movie', 'series', 'anime')),
  episode_id text,
  episode_label text,
  position double precision not null default 0 check (position >= 0),
  duration double precision not null default 0 check (duration >= 0),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id, source_id)
);

create index if not exists watch_progress_user_updated_idx
  on public.watch_progress (user_id, updated_at desc);

alter table public.watch_progress enable row level security;
revoke all on public.watch_progress from anon;
grant select, insert, update, delete on public.watch_progress to authenticated;

drop policy if exists "watch_progress_select_own" on public.watch_progress;
create policy "watch_progress_select_own" on public.watch_progress
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "watch_progress_insert_own" on public.watch_progress;
create policy "watch_progress_insert_own" on public.watch_progress
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "watch_progress_update_own" on public.watch_progress;
create policy "watch_progress_update_own" on public.watch_progress
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "watch_progress_delete_own" on public.watch_progress;
create policy "watch_progress_delete_own" on public.watch_progress
  for delete to authenticated using (auth.uid() = user_id);

drop trigger if exists cinemax_watch_progress_touch on public.watch_progress;
create trigger cinemax_watch_progress_touch
  before update on public.watch_progress
  for each row execute function public.cinemax_touch_updated_at();

-- ---------------------------------------------------------------------------
-- user_preferences
-- ---------------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  preferred_language text,
  subtitle_language text,
  subtitle_enabled boolean,
  updated_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from anon;
grant select, insert, update, delete on public.user_preferences to authenticated;

drop policy if exists "user_preferences_select_own" on public.user_preferences;
create policy "user_preferences_select_own" on public.user_preferences
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "user_preferences_insert_own" on public.user_preferences;
create policy "user_preferences_insert_own" on public.user_preferences
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "user_preferences_update_own" on public.user_preferences;
create policy "user_preferences_update_own" on public.user_preferences
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_preferences_delete_own" on public.user_preferences;
create policy "user_preferences_delete_own" on public.user_preferences
  for delete to authenticated using (auth.uid() = user_id);

drop trigger if exists cinemax_user_preferences_touch on public.user_preferences;
create trigger cinemax_user_preferences_touch
  before update on public.user_preferences
  for each row execute function public.cinemax_touch_updated_at();
