-- LNFFL row-level security tests. Safe to run in the Supabase SQL editor: everything happens inside one transaction
-- that is rolled back at the end. Any failure stops with an error naming the case; success prints
-- "ALL RLS TESTS PASSED".
begin;

-- test users (rolled back)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@lnffl.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'member@lnffl.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'outsider@lnffl.test');
insert into members (email, name, franchise_id, role) values
  ('admin@lnffl.test', 'Test Admin', '0008', 'admin'),
  ('member@lnffl.test', 'Test Member', '0001', 'member');
insert into award_seasons (season, closes_at) values (1999, now() - interval '1 day') on conflict (season) do update set closes_at = excluded.closes_at;
insert into lineup_push (season, week, franchise_id, starters, bench) values (2026, 15, '0001', '{1,2}', '{3}');
insert into cap (id, doc) values ('t-1', '{"player":"Test"}');
insert into award_ballots (user_id, season, award, pick) values ('00000000-0000-0000-0000-0000000000b1', 1999, 'roy', '10700');
update settings set value = '"2099-01-01T00:00:00Z"' where key = 'lineup_watch_public_from';

-- the hook: only listed emails may create an account. The SQL editor cannot switch to the role Supabase Auth
-- calls it with, so check that role's grants directly, then run the hook as the current user.
do $$ begin
  if not has_schema_privilege('supabase_auth_admin', 'public', 'usage') then raise exception 'FAIL hook: auth role cannot use schema public'; end if;
  if not has_function_privilege('supabase_auth_admin', 'public.before_user_created(jsonb)', 'execute') then raise exception 'FAIL hook: auth role cannot run the hook'; end if;
  if public.before_user_created('{"user":{"email":"Member@LNFFL.test"}}'::jsonb) <> '{}'::jsonb then raise exception 'FAIL hook: listed email refused'; end if;
  if (public.before_user_created('{"user":{"email":"outsider@lnffl.test"}}'::jsonb)->'error'->>'http_code') <> '403' then raise exception 'FAIL hook: unlisted email allowed'; end if;
end $$;

-- ===== signed out (anon) =====
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  if (select count(*) from cap where id = 't-1') <> 1 then raise exception 'FAIL anon: cannot read cap ledger'; end if;
  if (select count(*) from lineup_push) <> 0 then raise exception 'FAIL anon: reads lineups before public date'; end if;
  begin if (select count(*) from members) <> 0 then raise exception 'FAIL anon: reads members'; end if; exception when insufficient_privilege then null; end;
  if (select count(*) from award_tally()) <> 0 then raise exception 'FAIL anon: sees award tallies'; end if;
  if (select count(*) from hof_tally()) <> 0 then raise exception 'FAIL anon: sees hof tallies'; end if;
  if (select count(*) from settings) = 0 then raise exception 'FAIL anon: cannot read settings'; end if;
  begin insert into cap (id, doc) values ('t-2', '{}'); raise exception 'FAIL anon: wrote cap'; exception when insufficient_privilege then null; end;
  begin insert into award_ballots (user_id, season, award, pick) values ('00000000-0000-0000-0000-0000000000b1', 2025, 'mvp', 'x'); raise exception 'FAIL anon: voted'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== outsider (signed in, not a member) =====
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000c1","email":"outsider@lnffl.test"}', true);
do $$ begin
  begin insert into award_ballots (season, award, pick) values (2025, 'mvp', 'x'); raise exception 'FAIL outsider: voted'; exception when insufficient_privilege then null; end;
  if (select count(*) from award_tally()) <> 0 then raise exception 'FAIL outsider: sees tallies'; end if;
end $$;
reset role;

-- ===== member =====
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000b1","email":"member@lnffl.test"}', true);
do $$ begin
  insert into award_ballots (season, award, pick) values (2025, 'mvp', '10700');
  insert into award_ballots (season, award, pick) values (2025, 'mvp', '13589') on conflict (user_id, season, award) do update set pick = excluded.pick, updated_at = now();
  if (select count(*) from award_ballots where season = 2025 and award = 'mvp') <> 1 then raise exception 'FAIL member: change of vote made a second ballot'; end if;
  if (select pick from award_ballots where season = 2025 and award = 'mvp') <> '13589' then raise exception 'FAIL member: change of vote not saved'; end if;
  begin insert into award_ballots (season, award, pick) values (1999, 'mvp', 'x'); raise exception 'FAIL member: voted after close'; exception when insufficient_privilege then null; end;
  begin insert into award_ballots (season, award, pick) values (2026, 'mvp', 'x'); raise exception 'FAIL member: voted in a season not yet open'; exception when insufficient_privilege or foreign_key_violation then null; end;
  begin insert into award_ballots (user_id, season, award, pick) values ('00000000-0000-0000-0000-0000000000a1', 2025, 'roy', 'x'); raise exception 'FAIL member: voted as someone else'; exception when insufficient_privilege then null; end;
  begin insert into award_ballots (season, award, pick) values (2025, 'best', 'x'); raise exception 'FAIL member: unknown award'; exception when check_violation then null; end;
  begin insert into award_ballots (season, award, pick) values (2025, 'coy', '"><img src=x onerror=alert(1)>'); raise exception 'FAIL member: unsafe pick text accepted'; exception when check_violation then null; end;
  update award_ballots set season = 2025 where season = 1999;
  insert into hof_ballots (class, picks) values (2026, '{p:1,c:mark}');
  begin update hof_ballots set picks = '{p:9,p:9,p:9}' where class = 2026; raise exception 'FAIL member: duplicate hof picks'; exception when check_violation then null; end;
  begin insert into hof_ballots (class, picks) values (2026, '{a,b,c,d,e,f}') on conflict (user_id, class) do update set picks = excluded.picks; raise exception 'FAIL member: 6 hof picks'; exception when check_violation then null; end;
  if (select count(*) from award_tally() where season = 2025 and award = 'mvp' and pick = '13589' and votes = 1) <> 1 then raise exception 'FAIL member: tally wrong'; end if;
  if (select ballots from hof_tally() where class = 2026 limit 1) <> 1 then raise exception 'FAIL member: hof tally wrong'; end if;
  if (my_ballots()->'awards'->'2025'->>'mvp') <> '13589' then raise exception 'FAIL member: my_ballots wrong'; end if;
  if (select count(*) from lineup_push) <> 0 then raise exception 'FAIL member: reads lineups before public date'; end if;
  if (select count(*) from members) <> 1 then raise exception 'FAIL member: should see only own members row'; end if;
  begin insert into members (email, name) values ('new@lnffl.test', 'New'); raise exception 'FAIL member: added a member'; exception when insufficient_privilege then null; end;
  begin update settings set value = '"2000-01-01T00:00:00Z"' where key = 'lineup_watch_public_from';
    if found then raise exception 'FAIL member: changed settings'; end if; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin
  if (select count(*) from award_ballots where season = 1999) <> 1 then raise exception 'FAIL member: moved a vote out of a closed season'; end if;
end $$;

-- another member can't see this member's ballot
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1","email":"admin@lnffl.test"}', true);
do $$ begin
  if (select count(*) from award_ballots) <> 0 then raise exception 'FAIL admin: reads another member''s ballot'; end if;
  -- admin
  if (select count(*) from lineup_push) <> 1 then raise exception 'FAIL admin: cannot read lineups'; end if;
  if (select count(*) from members) < 2 then raise exception 'FAIL admin: cannot list members'; end if;
  insert into members (email, name) values ('new@lnffl.test', 'New');
  insert into lineup_push (season, week, franchise_id, starters, bench) values (2026, 15, '0002', '{4}', '{}');
  insert into cap (id, doc) values ('t-3', '{}');
  update cap_status set doc = '{"checked":1}' where id = 1;
  update award_seasons set closes_at = now() + interval '7 days' where season = 2025;
  update settings set value = '"2000-01-01T00:00:00Z"' where key = 'lineup_watch_public_from';
end $$;
reset role;

-- once the public date has passed, everyone sees Lineup Watch
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  if (select count(*) from lineup_push) <> 2 then raise exception 'FAIL anon: lineups not public after public date'; end if;
  if (select count(*) from hof_inductees()) < 0 then raise exception 'FAIL anon: hof_inductees'; end if;
end $$;
reset role;

do $$ begin raise notice 'ALL RLS TESTS PASSED'; end $$;
select 'ALL RLS TESTS PASSED' as result;
rollback;
