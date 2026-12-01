-- Mock Board — database schema for Supabase (free plan).
-- Run once in Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'candidate' check (role in ('candidate', 'mentor', 'admin')),
  exam text not null default 'UPSC' check (exam in ('UPSC', 'BPSC')),
  lang text not null default 'en' check (lang in ('en', 'hi', 'mixed')),
  state text default '', district text default '', graduation text default '',
  optional_subject text default '', work text default '', hobby text default '',
  service text default '', notes text default '',
  consent_at timestamptz,               -- consent to record & process voice (DPDP Act)
  created_at timestamptz not null default now()
);

-- Create a profile automatically for every new login.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- consent_at comes from the consent box on the app's sign-up form (Google sign-ins are asked after login).
  insert into public.profiles (id, email, full_name, consent_at)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
          case when coalesce(new.raw_user_meta_data ->> 'consent_at', '') ~ '^\d{4}-\d{2}-\d{2}T'
               then (new.raw_user_meta_data ->> 'consent_at')::timestamptz end)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role helper used by the security rules (security definer avoids RLS recursion).
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Only admins may change anyone's role (including their own).
create or replace function public.guard_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and coalesce(public.my_role(), '') <> 'admin'
     and auth.uid() is not null then
    raise exception 'only admins can change roles';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.guard_role_change();

-- ---------------------------------------------------------------- sessions
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  client_id text not null,              -- id generated on the device (offline sync de-duplication)
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  exam text not null, lang text not null,
  used_ai boolean not null default false,
  profile_snapshot jsonb not null default '{}',
  result jsonb not null default '{}',   -- on-device delivery scores
  ai_feedback jsonb,                    -- AI content feedback
  status text not null default 'submitted' check (status in ('submitted', 'in_review', 'reviewed')),
  mentor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);
create index if not exists sessions_user_idx on public.sessions (user_id, started_at desc);
create index if not exists sessions_queue_idx on public.sessions (status, mentor_id);

-- ---------------------------------------------------------------- turns (one per question)
create table if not exists public.turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  idx int not null,
  member text not null, member_id text not null default '',
  question text not null,
  answer text not null default '',      -- best transcript (server Whisper when available)
  browser_answer text not null default '', -- live browser transcript, kept for comparison
  stt_source text not null default 'browser', -- browser | whisper | typed
  skipped boolean not null default false,
  via text not null default 'none',
  metrics jsonb not null default '{}',
  audio_path text,
  unique (session_id, idx)
);

-- ---------------------------------------------------------------- mentor reviews
create table if not exists public.reviews (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  mentor_id uuid not null references public.profiles (id),
  rubric jsonb not null default '{}',       -- { quality: 1..10 }
  per_question jsonb not null default '[]', -- [{ idx, score, comment }]
  summary text not null default '',
  indicative_marks int,                     -- UPSC: out of 275 (indicative only)
  completed boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- question bank (admin-editable)
create table if not exists public.questions (
  id text primary key,
  cat text not null,
  en text not null,
  hi text not null,
  needs text[] not null default '{}',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
-- extra tags (real BPSC questions carry exam, board and the member who asked)
alter table public.questions add column if not exists exam text;          -- null = any exam
alter table public.questions add column if not exists board text;         -- Ganga | Son | Bagmati | Mahananda
alter table public.questions add column if not exists member text;        -- chair | m1..m4
alter table public.questions add column if not exists lang text default 'en';
alter table public.questions add column if not exists source text default 'starter';
alter table public.questions add column if not exists standalone boolean not null default true;

-- ---------------------------------------------------------------- usage (free-tier protection)
create table if not exists public.usage (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('stt_seconds', 'ai_call')),
  amount numeric not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists usage_user_day_idx on public.usage (user_id, kind, created_at);

-- ================================================================ Row-level security
alter table public.profiles  enable row level security;
alter table public.sessions  enable row level security;
alter table public.turns     enable row level security;
alter table public.reviews   enable row level security;
alter table public.questions enable row level security;
alter table public.usage     enable row level security;

-- profiles
drop policy if exists "profiles: read own or staff" on public.profiles;
create policy "profiles: read own or staff" on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() in ('mentor', 'admin'));
drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.my_role() = 'admin')
  with check (id = auth.uid() or public.my_role() = 'admin');
drop policy if exists "profiles: admin delete" on public.profiles;
create policy "profiles: admin delete" on public.profiles for delete to authenticated
  using (public.my_role() = 'admin');

-- sessions: candidates own theirs; mentors see the open queue + their assigned ones; admins see all
drop policy if exists "sessions: read" on public.sessions;
create policy "sessions: read" on public.sessions for select to authenticated
  using (
    user_id = auth.uid()
    or public.my_role() = 'admin'
    or (public.my_role() = 'mentor' and (mentor_id = auth.uid() or (mentor_id is null and status = 'submitted')))
  );
drop policy if exists "sessions: insert own" on public.sessions;
create policy "sessions: insert own" on public.sessions for insert to authenticated
  with check (user_id = auth.uid() and mentor_id is null and status = 'submitted');
drop policy if exists "sessions: update" on public.sessions;
create policy "sessions: update" on public.sessions for update to authenticated
  using (
    public.my_role() = 'admin'
    or user_id = auth.uid()
    or (public.my_role() = 'mentor' and (mentor_id = auth.uid() or mentor_id is null))
  )
  with check (
    public.my_role() = 'admin'
    or user_id = auth.uid()
    or (public.my_role() = 'mentor' and mentor_id = auth.uid())
  );
drop policy if exists "sessions: delete own or admin" on public.sessions;
create policy "sessions: delete own or admin" on public.sessions for delete to authenticated
  using (user_id = auth.uid() or public.my_role() = 'admin');

-- candidates can't promote their own session's review status
create or replace function public.guard_session_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;   -- server / SQL editor
  if coalesce(public.my_role(), 'candidate') not in ('mentor', 'admin')
     and (new.status is distinct from old.status or new.mentor_id is distinct from old.mentor_id) then
    raise exception 'candidates cannot change review status';
  end if;
  if new.user_id is distinct from old.user_id then raise exception 'owner cannot change'; end if;
  return new;
end $$;
drop trigger if exists sessions_guard on public.sessions;
create trigger sessions_guard before update on public.sessions
  for each row execute function public.guard_session_update();

-- turns follow their session
drop policy if exists "turns: read" on public.turns;
create policy "turns: read" on public.turns for select to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id));   -- sessions RLS applies inside
drop policy if exists "turns: write own" on public.turns;
create policy "turns: write own" on public.turns for all to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = auth.uid()))
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = auth.uid()));

-- reviews: the assigned mentor writes; the candidate reads completed reviews; admins all
drop policy if exists "reviews: read" on public.reviews;
create policy "reviews: read" on public.reviews for select to authenticated
  using (
    public.my_role() = 'admin' or mentor_id = auth.uid()
    or (completed and exists (select 1 from public.sessions s where s.id = session_id and s.user_id = auth.uid()))
  );
drop policy if exists "reviews: mentor write" on public.reviews;
create policy "reviews: mentor write" on public.reviews for insert to authenticated
  with check (mentor_id = auth.uid() and exists (select 1 from public.sessions s where s.id = session_id and s.mentor_id = auth.uid()));
drop policy if exists "reviews: mentor update" on public.reviews;
create policy "reviews: mentor update" on public.reviews for update to authenticated
  using (mentor_id = auth.uid() or public.my_role() = 'admin')
  with check (mentor_id = auth.uid() or public.my_role() = 'admin');

-- question bank: everyone signed in reads active questions; admins edit
drop policy if exists "questions: read" on public.questions;
create policy "questions: read" on public.questions for select to authenticated
  using (active or public.my_role() = 'admin');
drop policy if exists "questions: admin write" on public.questions;
create policy "questions: admin write" on public.questions for all to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- usage: written only by server functions (service key bypasses RLS); users read their own
drop policy if exists "usage: read" on public.usage;
create policy "usage: read" on public.usage for select to authenticated
  using (user_id = auth.uid() or public.my_role() = 'admin');

-- ================================================================ Admin overview (one call)
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  select jsonb_build_object(
    'candidates', (select count(*) from profiles where role = 'candidate'),
    'mentors',    (select count(*) from profiles where role = 'mentor'),
    'sessions_total', (select count(*) from sessions),
    'sessions_7d',    (select count(*) from sessions where started_at > now() - interval '7 days'),
    'awaiting_review',(select count(*) from sessions where status = 'submitted'),
    'in_review',      (select count(*) from sessions where status = 'in_review'),
    'reviewed',       (select count(*) from sessions where status = 'reviewed'),
    'avg_delivery',   (select round(avg((result -> 'scores' ->> 'overall')::numeric), 1) from sessions),
    'stt_minutes_30d',(select round(coalesce(sum(amount), 0) / 60.0, 1) from usage where kind = 'stt_seconds' and created_at > now() - interval '30 days'),
    'ai_calls_30d',   (select count(*) from usage where kind = 'ai_call' and created_at > now() - interval '30 days'),
    'daily', (select coalesce(jsonb_agg(d order by d.day), '[]') from (
        select to_char(g.day, 'YYYY-MM-DD') as day,
               (select count(*) from sessions s where s.started_at::date = g.day) as sessions
        from generate_series(current_date - 13, current_date, interval '1 day') as g(day)) d)
  ) into out;
  return out;
end $$;

-- ================================================================ Storage for recordings
insert into storage.buckets (id, name, public)
values ('recordings', 'recordings', false)
on conflict (id) do nothing;

-- Files live at  <user_id>/<session client_id>/<idx>.webm
drop policy if exists "recordings: owner upload" on storage.objects;
create policy "recordings: owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "recordings: owner or staff read" on storage.objects;
create policy "recordings: owner or staff read" on storage.objects for select to authenticated
  using (bucket_id = 'recordings' and ((storage.foldername(name))[1] = auth.uid()::text or public.my_role() in ('mentor', 'admin')));
drop policy if exists "recordings: owner or admin delete" on storage.objects;
create policy "recordings: owner or admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'recordings' and ((storage.foldername(name))[1] = auth.uid()::text or public.my_role() = 'admin'));
