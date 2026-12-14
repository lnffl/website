-- LNFFL site: members, award voting, Hall of Fame, cap ledger, Lineup Watch lineups, settings.
-- Run once in the LNFFL Supabase project's SQL editor. Then run supabase/tests/rls_test.sql there: it must end with
-- "ALL RLS TESTS PASSED". Then Authentication > Hooks > Before User Created > public.before_user_created.
-- No service key is used anywhere: the page uses the anon key, and the commissioner's own login does admin writes.

-- ---------- tables ----------
create table public.members (
  email text primary key check (email = lower(email)),
  name text not null,
  franchise_id text,
  role text not null default 'member' check (role in ('member', 'admin')),
  added_at timestamptz not null default now()
);

create table public.settings (key text primary key, value jsonb not null);
insert into public.settings (key, value) values ('lineup_watch_public_from', '"2027-09-09T00:00:00Z"');

-- seasons whose awards can be voted on; voting is open while closes_at is null or in the future
create table public.award_seasons (season int primary key, closes_at timestamptz);
insert into public.award_seasons (season)
  select s from generate_series(2009, 2025) s where s <> 2010;   -- no 2010 season in the league's records

-- a pick is a player id, franchise id, coach slug or p:/c: Hall of Fame id: never free text, so it can't carry HTML
create function public.pick_ok(p text) returns boolean language sql immutable as $$ select p ~ '^[A-Za-z0-9:_.-]{1,60}$' $$;
-- Hall of Fame picks: each one safe, none repeated (one vote per nominee per ballot)
create function public.picks_ok(ps text[]) returns boolean language sql immutable as $$
  select coalesce(bool_and(public.pick_ok(x)), false) and count(*) = count(distinct x) from unnest(ps) x $$;

create table public.award_ballots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  season int not null references public.award_seasons (season),
  award text not null check (award in ('mvp', 'roy', 'coy', 'flop')),
  pick text not null check (public.pick_ok(pick)),
  updated_at timestamptz not null default now(),
  primary key (user_id, season, award)
);

-- Hall of Fame classes (one ballot of up to 5 picks per member per class)
create table public.hof_classes (class int primary key, closes_at timestamptz);
insert into public.hof_classes (class) values (2026);

create table public.hof_ballots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  class int not null references public.hof_classes (class),
  picks text[] not null check (cardinality(picks) between 1 and 5 and public.picks_ok(picks)),
  updated_at timestamptz not null default now(),
  primary key (user_id, class)
);

-- Cap Penalties ledger: one row per drop, the document as the page used it in the artifact database
create table public.cap (id text primary key, doc jsonb not null);
create table public.cap_status (id int primary key default 1 check (id = 1), doc jsonb not null);
insert into public.cap_status (id, doc) values (1, '{}');

-- next week's submitted lineups, pushed by the commissioner from a logged-in MFL session
create table public.lineup_push (
  season int not null,
  week int not null,
  franchise_id text not null,
  starters text[] not null,
  bench text[] not null,
  pushed_at timestamptz not null default now(),
  primary key (season, week, franchise_id)
);

-- ---------- helper functions ----------
create function public.is_member() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where email = lower(auth.jwt()->>'email')) $$;

create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where email = lower(auth.jwt()->>'email') and role = 'admin') $$;

create function public.season_open(s int) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from award_seasons where season = s and (closes_at is null or now() < closes_at)) $$;

create function public.hof_open(c int) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from hof_classes where class = c and (closes_at is null or now() < closes_at)) $$;

create function public.lineup_watch_visible() returns boolean language sql stable security definer set search_path = public as $$
  select is_admin() or coalesce(now() >= (select (value #>> '{}')::timestamptz from settings where key = 'lineup_watch_public_from'), false) $$;

-- vote totals: members only (everyone else gets no rows)
create function public.award_tally() returns table (season int, award text, pick text, votes int)
language sql stable security definer set search_path = public as $$
  select b.season, b.award, b.pick, count(*)::int from award_ballots b where is_member() group by 1, 2, 3 $$;

create function public.hof_tally() returns table (class int, ballots int, pick text, votes int)
language sql stable security definer set search_path = public as $$
  with b as (select * from hof_ballots where is_member()),
       n as (select class, count(*)::int ballots from b group by 1)
  select b.class, n.ballots, p.pick, count(*)::int
  from b join n using (class) cross join lateral unnest(b.picks[1:5]) as p(pick)
  group by 1, 2, 3 $$;

-- Hall of Fame inductees are public: a pick on 75%+ of a class's ballots, once the class has 4+ ballots
create function public.hof_inductees() returns table (class int, pick text, pct numeric)
language sql stable security definer set search_path = public as $$
  with n as (select class, count(*) ballots from hof_ballots group by 1),
       v as (select class, p.pick, count(*) votes from hof_ballots cross join lateral unnest(picks[1:5]) as p(pick) group by 1, 2)
  select v.class, v.pick, round(v.votes::numeric / n.ballots, 4)
  from v join n using (class) where n.ballots >= 4 and v.votes::numeric / n.ballots >= 0.75 $$;

-- the signed-in member's own ballots: {awards: {season: {award: pick}}, hof: {class: [picks]}}
create function public.my_ballots() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'awards', coalesce((select json_object_agg(season, a) from (
        select season, json_object_agg(award, pick) a from award_ballots where user_id = auth.uid() group by season) s), '{}'::json),
    'hof', coalesce((select json_object_agg(class, picks) from hof_ballots where user_id = auth.uid()), '{}'::json)) $$;

-- Supabase Auth "Before User Created" hook: only emails on the members list can get an account
create function public.before_user_created(event jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from members where email = lower(event->'user'->>'email')) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'This email isn''t on the LNFFL members list. Ask the commissioner.'));
end $$;

-- ---------- row-level security ----------
alter table public.members enable row level security;
alter table public.settings enable row level security;
alter table public.award_seasons enable row level security;
alter table public.award_ballots enable row level security;
alter table public.hof_classes enable row level security;
alter table public.hof_ballots enable row level security;
alter table public.cap enable row level security;
alter table public.cap_status enable row level security;
alter table public.lineup_push enable row level security;

create policy members_read on public.members for select to authenticated using (is_admin() or email = lower(auth.jwt()->>'email'));
create policy members_admin on public.members for all to authenticated using (is_admin()) with check (is_admin());

create policy settings_read on public.settings for select to anon, authenticated using (true);
create policy settings_admin on public.settings for all to authenticated using (is_admin()) with check (is_admin());

create policy award_seasons_read on public.award_seasons for select to anon, authenticated using (true);
create policy award_seasons_admin on public.award_seasons for all to authenticated using (is_admin()) with check (is_admin());
create policy hof_classes_read on public.hof_classes for select to anon, authenticated using (true);
create policy hof_classes_admin on public.hof_classes for all to authenticated using (is_admin()) with check (is_admin());

-- ballots: a member reads and writes only their own, and only while voting is open; no deleting
create policy award_ballots_own_read on public.award_ballots for select to authenticated using (user_id = auth.uid());
create policy award_ballots_vote on public.award_ballots for insert to authenticated
  with check (user_id = auth.uid() and is_member() and season_open(season));
create policy award_ballots_change on public.award_ballots for update to authenticated
  using (user_id = auth.uid() and season_open(season)) with check (user_id = auth.uid() and is_member() and season_open(season));
create policy hof_ballots_own_read on public.hof_ballots for select to authenticated using (user_id = auth.uid());
create policy hof_ballots_vote on public.hof_ballots for insert to authenticated
  with check (user_id = auth.uid() and is_member() and hof_open(class));
create policy hof_ballots_change on public.hof_ballots for update to authenticated
  using (user_id = auth.uid() and hof_open(class)) with check (user_id = auth.uid() and is_member() and hof_open(class));

create policy cap_read on public.cap for select to anon, authenticated using (true);
create policy cap_admin on public.cap for all to authenticated using (is_admin()) with check (is_admin());
create policy cap_status_read on public.cap_status for select to anon, authenticated using (true);
create policy cap_status_admin on public.cap_status for all to authenticated using (is_admin()) with check (is_admin());

create policy lineup_push_read on public.lineup_push for select to anon, authenticated using (lineup_watch_visible());
create policy lineup_push_admin on public.lineup_push for all to authenticated using (is_admin()) with check (is_admin());

-- ---------- grants ----------
grant select on public.settings, public.award_seasons, public.hof_classes, public.cap, public.cap_status, public.lineup_push to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke delete on public.award_ballots, public.hof_ballots from authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_member(), public.is_admin(), public.season_open(int), public.hof_open(int),
  public.lineup_watch_visible(), public.award_tally(), public.hof_tally(), public.hof_inductees() to anon, authenticated;
grant execute on function public.my_ballots(), public.pick_ok(text), public.picks_ok(text[]) to authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.before_user_created(jsonb) to supabase_auth_admin;
grant select on public.members to supabase_auth_admin;
