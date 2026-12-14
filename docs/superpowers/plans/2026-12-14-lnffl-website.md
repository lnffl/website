# LNFFL website (www.lnffl.com) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the existing LNFFL site kit on Vercel at www.lnffl.com, rebuilt automatically from MFL by GitHub Actions, with Supabase logins for awards voting, the cap ledger, and an admin-only Lineup Watch.

**Architecture:** The existing Python/Node build (`build.py` → `assemble.py` → one static `lnffl.html`) stays. A Node pull replaces the browser-only MFL scripts so GitHub Actions can run it on a schedule and deploy the page to Vercel. Login-gated and live-written data (members, ballots, cap ledger, next-week lineups, settings) live in Supabase behind row-level security; the page talks to Supabase with the public anon key only.

**Tech Stack:** Python 3.12, Node 24, Playwright (existing checks), `@supabase/supabase-js` v2 (UMD from jsDelivr), Supabase Postgres + Auth (magic link, Before-User-Created hook), GitHub Actions, Vercel CLI.

**Spec:** `C:\Users\marka\Claude Shopify\mfl-lnffl\docs\superpowers\specs\2026-12-14-lnffl-website-design.md`

## Global Constraints

- Separate accounts: LNFFL's own GitHub, Vercel and Supabase. Never use the Vercel connector in the Claude app (it is The Legs Open's team), never The Legs Open's repos or projects.
- No MFL or AWS credentials stored anywhere. The Supabase **service role key is not used anywhere** in this system (the build doesn't need it; admin writes go through the admin's own login).
- Public page uses the anon key only. Members-only data never appears in `lnffl.html`.
- No stat may change value because of the move (golden test, Task 1). The only intended numeric change is in the Playoff Simulator/Odds projection input (Task 3) and it must be reported.
- Existing code style: ES5-ish browser JS in one page (`const`/arrow functions are already used in the template — match the file you're in); Python scripts run as `python -I`.
- No Prettier or reformatting of existing files; surgical edits only.
- Repo: `C:\Users\marka\Claude Shopify\lnffl-site` (new), private, on the LNFFL GitHub account. The original `Documents\LNFFL\site-kit\lnffl-kit.zip` is never modified.
- Account actions (creating the GitHub repo, Vercel project, Supabase project settings, secrets, DNS) are **user steps**: Claude gives exact values, the user clicks.
- Voting: one ballot per member per award per season (MVP `mvp`, Rookie of the Year `roy`, Coach of the Year `coy`, Flop of the Year `flop`); Hall of Fame ballot up to 5 picks per member per class; changeable until the season's `closes_at`; 2009–2025 open with no close date at launch. HoF thresholds unchanged (≥4 ballots, ≥75%, max 5).
- Lineup Watch public from `2027-09-09T00:00:00Z` by default (setting `lineup_watch_public_from`; admin can change it — confirm the 2027 opener date when the NFL publishes it).

## Review Focus

1. **Signed-out visitor opens `#awards`, `#awards-results` or `#live-watch` by direct link** → sees a sign-in prompt (awards) or "not found"/hidden tab (Lineup Watch), never data, and no console errors. Test in Task 9.
2. **A member's vote after `closes_at`, or a non-member's vote** → rejected by the database, not just the UI. Test in Task 4 (`rls_test.sql`).
3. **Pull runs while week games are in progress** → partial scores never saved as results (`--lineups-only`). Test in Task 2 (`isWeekFinal`).
4. **MFL rate limits (429) or an MFL outage mid-run** → run fails without deploying; last good site stays up; data files not committed. Test in Task 2 (pull retries then throws) and Task 10 (workflow order).
5. **Email not on the members list tries to sign in** → refused by the auth hook with a clear message. Test in Task 4.

---

### Task 1: Repo bootstrap and golden "no drift" test

**Files:**
- Create: `lnffl-site/` (kit unzipped: `build.py yahoo.py assemble.py template.html check2.js features.js picture.js watch.js tools/ data/`)
- Create: `lnffl-site/.gitignore` (`lnffl.html`, `public/`, `nf-*.png`, `node_modules/`, `__pycache__/`, `data/site.json`, `.env*`)
- Create: `lnffl-site/package.json` (deps: `playwright`; scripts below)
- Create: `lnffl-site/tests/golden/site.golden.json` (generated)
- Create: `lnffl-site/tests/test_no_drift.py`
- Create: `lnffl-site/README.md` (short: what runs where; points at RUNBOOK)

**Interfaces:**
- Produces: `npm run build` = `python -I build.py && python -I yahoo.py && python -I assemble.py`; `npm run check` = `node check2.js`; golden file used by every later task.

- [ ] **Step 1:** Install Python 3.12 if missing (`winget install Python.Python.3.12`); confirm `python --version`.
- [ ] **Step 2:** `git init lnffl-site`, unzip `Documents\LNFFL\site-kit\lnffl-kit.zip` into it (copy, don't move), add `.gitignore`, `package.json`, `npm i`, `npx playwright install chromium`.
- [ ] **Step 3:** Run `npm run build`, then copy `data/site.json` → `tests/golden/site.golden.json`.
- [ ] **Step 4: Write the test** `tests/test_no_drift.py`: rebuilds `data/site.json` from committed data and asserts it equals the golden file, ignoring only keys listed in `IGNORE = {('watch','lineups'), ('watch','rosters'), ('oddsHist',)}`. Run: `python -m pytest tests -q` → PASS.
- [ ] **Step 5:** `npm run check` → `ERRORS []` apart from font loading.
- [ ] **Step 6: Commit** "Import LNFFL site kit with golden no-drift test".
- [ ] **Step 7 (user step):** Create private repo on the LNFFL GitHub account, add it as `origin`, push `main`.

### Task 2: Server-side MFL pull (`tools/pull.mjs`) and week-final check

**Files:**
- Create: `lnffl-site/tools/pull.mjs`
- Create: `lnffl-site/tests/pull.test.mjs` (node:test) + `tests/fixtures/mfl/*.json` (recorded MFL responses)

**Interfaces:**
- Produces:
  - `async function pullLeague({year, league, fetchImpl, host}) -> object` — same shape as `update2026.js` output (`{year, pulled, league, weeks, draft, brackets, standings, tx, players, proj}`) **plus** `rosters: {fid: [pid,...]}` from `TYPE=rosters`.
  - `async function pullInjuries({year, fetchImpl, host}) -> object` — same shape as `injuries2026.js` output.
  - `async function isWeekFinal({year, week, fetchImpl, host, now}) -> boolean` — true when every game in `TYPE=nflSchedule&W=<week>` has kicked off and has `gameSecondsRemaining === "0"`, or `now` is more than 12 h after the last kickoff.
  - CLI: `node tools/pull.mjs --out data/pull` writes `lnffl_<year>.json`, `lnffl_injuries_<year>.json`, prints `{"lineupsOnly": bool}` (true when the latest week with any scores is not final).
- Host: `https://www45.myfantasyleague.com` (the api host 302s there). User-Agent `lnffl-site-updater`. Year 2026, league 66918 from `data/dates.json`-style config constants at the top of the file.

- [ ] **Step 1: Write failing tests:** `pullLeague` on fixtures returns 18 `weeks`, `league.franchises.length` as in fixture, `rosters['0001']` non-empty; a fetch returning 429 eight times makes `pullLeague` reject with `/rate limited/`; `isWeekFinal` false with one game `gameSecondsRemaining:"1800"`, true when all `"0"`.
- [ ] **Step 2:** `node --test tests/` → FAIL.
- [ ] **Step 3:** Implement by porting `tools/update2026.js` and `tools/injuries2026.js` logic (same backoff: 2.5 s × attempt on 429, 600 ms between calls; injuries 400 ms).
- [ ] **Step 4:** `node --test tests/` → PASS. Then live smoke: `node tools/pull.mjs --out data/pull` writes both files; `python -I tools/merge2026.py data/pull/lnffl_2026.json data/pull/lnffl_injuries_2026.json --lineups-only && npm run build && python -m pytest tests -q` → PASS (no drift for finished weeks).
- [ ] **Step 5: Commit** "Add server-side MFL pull".

### Task 3: Keep next-week lineups out of the public page

The public pull can't see next week's lineups (MFL hides them without a login), and they must not be public anyway. The Playoff Simulator/Odds currently read `DB.watch.lineups` for "this week's best projected lineup"; switch it to the public `rosters`.

**Files:**
- Modify: `lnffl-site/tools/merge2026.py` (store `rosters` from the pull into `data/raw_watch.json`)
- Modify: `lnffl-site/build.py` (Lineup Watch block ~line 200: `watch['lineups'] = {}` always; add `watch['rosters']` limited to current franchises)
- Modify: `lnffl-site/tools/hubs.js:128` and `template.html` simulator `ratings()` (~line 2527): `(W.lineups?.[f] || [[], []]).flat()` → `(W.rosters?.[f] || [])`; re-run `python -I tools/patch_hubs.py`.
- Test: `lnffl-site/tests/test_no_drift.py` (add test)

- [ ] **Step 1: Failing test** `test_no_private_lineups`: after build, `site.json['watch']['lineups'] == {}` and `'"lineups":{"' not in open('lnffl.html').read()`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** `python -m pytest tests -q` → PASS; `npm run check` → no errors; open `#live-sim` and `#betting-outright` in the check screenshots and confirm odds render.
- [ ] **Step 5:** Note in the commit message how much the Odds/Sim numbers moved (compare `odds_history.json` latest snapshot before/after). **Commit** "Simulator uses public rosters; next-week lineups no longer in page".

### Task 4: Supabase schema, policies, auth hook

**Files:**
- Create: `lnffl-site/supabase/migrations/0001_init.sql`
- Create: `lnffl-site/supabase/tests/rls_test.sql` (runs in one transaction, `RAISE EXCEPTION` on any failure, ends `ROLLBACK`; prints `ALL RLS TESTS PASSED`)

**Interfaces (Produces):**
- Tables (all RLS on):
  - `members(email text primary key check (email = lower(email)), name text not null, franchise_id text, role text not null default 'member' check (role in ('member','admin')), added_at timestamptz default now())`
  - `settings(key text primary key, value jsonb not null)` — seed `lineup_watch_public_from = '"2027-09-09T00:00:00Z"'`
  - `award_seasons(season int primary key, closes_at timestamptz)` — seed 2009–2025 with `closes_at null` (only seasons present in site data; 2010 has none)
  - `award_ballots(user_id uuid default auth.uid() references auth.users, season int references award_seasons, award text check (award in ('mvp','roy','coy','flop')), pick text not null, updated_at timestamptz default now(), primary key (user_id, season, award))`
  - `hof_ballots(user_id uuid default auth.uid() references auth.users, class int references award_seasons, picks text[] not null check (cardinality(picks) between 1 and 5), updated_at timestamptz default now(), primary key (user_id, class))`
  - `cap(id text primary key, doc jsonb not null)`; `cap_status(id int primary key default 1 check (id = 1), doc jsonb not null)`
  - `lineup_push(season int, week int, franchise_id text, starters text[] not null, bench text[] not null, pushed_at timestamptz default now(), primary key (season, week, franchise_id))`
- Functions (`security definer`, `set search_path = public`):
  - `is_member() -> boolean` (email of `auth.jwt()` in `members`), `is_admin() -> boolean`
  - `season_open(s int) -> boolean` (`award_seasons` row exists and `closes_at is null or now() < closes_at`)
  - `lineup_watch_visible() -> boolean` (`is_admin() or now() >= (settings value)::timestamptz`)
  - `award_tally() -> table(season int, award text, pick text, votes int)` and `hof_tally() -> table(class int, ballots int, pick text, votes int)` — members only (return nothing otherwise)
  - `my_ballots() -> json` (`{awards:{season:{award:pick}}, hof:{class:[picks]}}` for `auth.uid()`)
  - `before_user_created(event jsonb) -> jsonb` — Supabase Before-User-Created hook: rejects with `{"error":{"http_code":403,"message":"This email isn't on the LNFFL members list. Ask the commissioner."}}` unless `lower(event->'user'->>'email')` is in `members`.
- Policies: `members` select/insert/update/delete admin only (members may select own row); `settings` select all, write admin; `award_seasons` select all, write admin; `award_ballots`/`hof_ballots` select own rows only, insert/update own rows when `is_member() and season_open(...)`, no delete; `cap`/`cap_status` select all (anon included), write admin; `lineup_push` select when `lineup_watch_visible()`, write admin.

- [ ] **Step 1: Write** `rls_test.sql` cases (simulate users with `set local role authenticated; set local request.jwt.claims = '{"sub":"<uuid>","email":"..."}'`): non-member insert ballot → denied; member insert/update own ballot in open season → ok, and update replaces (still 1 row); member insert after `closes_at` → denied; member reads another's ballot → 0 rows; `award_tally()` as anon → 0 rows; anon reads `lineup_push` before 2027 → 0 rows, admin → rows; set public_from to past → anon sees rows; anon select `cap` → ok, anon insert `cap` → denied; `before_user_created` with unlisted email → error object, listed email → `{}`; HoF with 6 picks → check violation.
- [ ] **Step 2 (user step):** In the LNFFL Supabase SQL editor run `0001_init.sql`, then `rls_test.sql` → `ALL RLS TESTS PASSED`. Then Auth → Hooks → enable Before User Created → `public.before_user_created`. Insert the commissioner: `insert into members(email,name,franchise_id,role) values ('<commissioner email>','Mark Alston','<fid>','admin');`
- [ ] **Step 3: Commit** "Supabase schema, policies and members-only sign-up hook".

### Task 5: Supabase client and sign-in in the page

**Files:**
- Create: `lnffl-site/tools/online.js` (all new page code for Tasks 5–8, one block)
- Create: `lnffl-site/tools/patch_online.py` (idempotent: replaces between `/*ONLINE-START*/`…`/*ONLINE-END*/`, first time inserts before `function route() {`; adds supabase-js `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>` before the first inline `<script>` once; adds a header sign-in slot once)
- Modify: `lnffl-site/assemble.py` (inject `{"supabaseUrl":..., "supabaseAnonKey":...}` from env `SUPABASE_URL`/`SUPABASE_ANON_KEY` into `DB.online`; missing env → `DB.online = null`, site still works with logins hidden)
- Test: `lnffl-site/tests/online.spec.mjs` (Playwright, run against built `lnffl.html` with Supabase calls stubbed via `page.route`)

**Interfaces (Produces, in `tools/online.js`):**
- `const ON = { sb: null, user: null, member: null, ready: false }`
- `async function onInit()` — creates client, `persistSession: true`, `detectSessionInUrl: true`; loads `members` row for the user; sets `ON.member = {name, franchise_id, role}` or null; re-routes on auth change.
- `function onIsMember() -> boolean`, `function onIsAdmin() -> boolean`
- `async function onSignIn(email)` — `signInWithOtp({email, options:{emailRedirectTo: location.origin + location.pathname + location.hash}})`
- `async function onSignOut()`
- `function signInPrompt(what) -> string` — HTML: email box + "Email me a sign-in link", copy: `Sign in to ${what}.`
- Header: "Sign in" link → `#signin`; signed in → `${name} · Sign out`.

- [ ] **Step 1: Failing Playwright tests:** with `DB.online` null, no sign-in link and no errors; with stubbed config, `#signin` shows the email form; submitting calls `/auth/v1/otp` with the email; stubbed session + members row shows the member's name in the header.
- [ ] **Step 2:** Run `node --test tests/online.spec.mjs` → FAIL. **Step 3:** Implement. **Step 4:** PASS; `npm run check` no errors; `pytest` PASS.
- [ ] **Step 5: Commit** "Supabase sign-in in the site header".

### Task 6: Awards on Supabase (members only, changeable until close)

**Files:**
- Modify: `lnffl-site/tools/online.js` (add awards functions)
- Modify: `lnffl-site/template.html` — the inlined awards code (`awInit`, `awSave`, `awStatus`, `viewAwards`, `awTally`, `hofInductees`, near lines 2080–2140). `features.js` is a stale copy (`patch_features.py` is not re-runnable); edit `template.html` directly and leave `features.js` alone.
- Modify: `lnffl-site/build.py` or `assemble.py`: nothing for votes.
- Test: `tests/online.spec.mjs`

**Interfaces:**
- Consumes: `ON`, `onIsMember()`, `signInPrompt()` (Task 5); `award_tally()`, `hof_tally()`, `my_ballots()`, tables `award_ballots`, `hof_ballots`, `award_seasons` (Task 4).
- Produces: `async function awLoad()` fills `AW.tally` (`{t, h}` in the shape `awTally()` returns today) and `AW.mine` (shape `{awards:{}, hof:{}}`) and `AW.closes` (`{season: closes_at|null}`); `awSave(patch, btn)` upserts one row per changed award (`onConflict: 'user_id,season,award'`) / HoF class; `awTally()` returns `AW.tally`.
- Rules: Vote/Results tabs show `signInPrompt('vote and see the award results')` unless `onIsMember()`. Vote controls disabled with "Voting closed on <date>" when the season's `closes_at` has passed; seasons not in `award_seasons` (e.g. 2026 before its Larkybowl) show "Voting opens after the Larkybowl." Hall of Fame inductee list (`hofInductees()` from `hof_tally()`) is public: expose a public `hof_inductees()` function in a follow-up migration `0002_hof_public.sql` returning only inductees (class, pick, pct) to anyone.
- Status line copy: `${n} ballot(s) cast so far. Only members see the totals, and you can change your vote until voting closes.`

- [ ] **Step 1: Failing tests:** signed out `#awards` shows the prompt and no `.awres`; member stub → voting MVP 2025 sends an upsert with `{season:2025, award:'mvp', pick:...}`; changing it sends a second upsert (same key); closed-season stub → controls disabled with the closed message; `#awards-hof` signed out still lists inductees from stubbed `hof_inductees`.
- [ ] **Step 2–4:** FAIL → implement (+ `0002_hof_public.sql`, user runs it) → PASS; `npm run check` clean.
- [ ] **Step 5: Commit** "Awards voting on Supabase, members only".

### Task 7: Cap Penalties on Supabase

**Files:**
- Modify: `lnffl-site/template.html` `capInit()` (~line 2350) to read `cap` and `cap_status` via `ON.sb` (anon is fine); keep `CAP.rows` as `[{id, ...doc}]` and `CAP.meta` as the status doc so the rest of the page is untouched. No realtime needed: load once per visit.
- Modify: `lnffl-site/tools/CAP_RUNBOOK.md` — step 3 and 6 now write through the site's admin panel "Cap import" (Task 8) instead of ArtifactData.
- Test: `tests/online.spec.mjs`

- [ ] **Step 1: Failing test:** stubbed `cap` rows render the same row count in `#cap` as given; signed-out works.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5: Commit** "Cap ledger from Supabase".

### Task 8: Admin panel (`#admin`)

**Files:**
- Modify: `lnffl-site/tools/online.js` (`viewAdmin()`; route `#admin` added by `patch_online.py`; menu link shown only when `onIsAdmin()`)
- Test: `tests/online.spec.mjs`

**Interfaces:**
- Produces sections:
  1. **Members**: list; add (email lower-cased, name, franchise from current franchises select, role); remove (confirm dialog).
  2. **Award voting**: each season in `award_seasons` with close date input (date + "Clear"); "Open voting for <season>" adds a row once that season is complete (`seasonDone(y)`).
  3. **Lineup Watch**: shows `lineup_watch_public_from`; buttons "Make public now" / "Admin only until…" (date).
  4. **Lineups upload**: textarea for JSON `{season, week, lineups:{fid:[[starters],[bench]]}}` → upsert `lineup_push`; shows count saved.
  5. **Cap import**: textarea for capsync output (`[{doc, ...}]` files combined into `{rows:[{id, doc}], status:{...}}`) → upsert `cap`, then `cap_status`; shows added/unchanged counts.
- Non-admins hitting `#admin` get `notFound()`.

- [ ] **Step 1: Failing tests:** non-admin `#admin` → not found; admin stub → adding a member posts `{email:'x@y.com',...}` lower-cased; lineups upload posts N rows; cap import posts rows then status.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5: Commit** "Admin panel".

### Task 9: Lineup Watch gated and fed from Supabase; lineups push script

**Files:**
- Modify: `lnffl-site/tools/online.js` (`async function lwLoad()` reads `lineup_push` for `DB.watch.y`/`DB.watch.cw`, fills `DB.watch.lineups`, then rebuilds `LW`; `function lwVisible()` = rows readable or `onIsAdmin()`)
- Modify: `lnffl-site/template.html` — `LW` becomes rebuildable: change `const LW = (() => {...})()` (from watch.js, inlined) to `let LW = lwBuild();` with `function lwBuild()` holding the same body; Live tabs list and hub menu (`tools/hubs.js` `live-watch` entry, re-run `patch_hubs.py`) hide Lineup Watch unless `lwVisible()`; `#live-watch` when not visible → `notFound()`.
- Create: `lnffl-site/tools/push_lineups.js` — run in the commissioner's logged-in MFL tab (`www45.myfantasyleague.com/2026/home/66918`): finds the next unplayed week, fetches `TYPE=weeklyResults&W=<w>` (logged-in, so lineups are present), builds `{season, week, lineups:{fid:[[starters],[bench]]}}`, copies it to the clipboard and returns a summary. Then paste into Admin → Lineups upload.
- Modify: `lnffl-site/tools/RUNBOOK.md` — rewrite for the new flow (automatic updates; manual: lineups push before kickoff, cap sync).
- Test: `tests/online.spec.mjs`

- [ ] **Step 1: Failing tests:** signed out: no Lineup Watch in the Live menu/tabs, `#live-watch` → not found, Live hub and Playoff Simulator still render; admin stub with `lineup_push` rows → Lineup Watch shows "lineups as they stand" for that week; public-from in the past (anon gets rows) → tab visible to anon.
- [ ] **Step 2–4:** FAIL → implement → PASS; `npm run check` clean; `pytest` PASS.
- [ ] **Step 5: Commit** "Lineup Watch admin-only, fed from pushed lineups".

### Task 10: GitHub Actions schedule and Vercel deploy

**Files:**
- Create: `lnffl-site/.github/workflows/update.yml`
- Create: `lnffl-site/vercel.json` (`{"cleanUrls": true}`; output is `public/index.html`)
- Modify: `lnffl-site/assemble.py` — also write `public/index.html` (copy of `lnffl.html`)

**Workflow rules:**
- Triggers: `workflow_dispatch`; `schedule: - cron: '15 */2 * 1,9-12 0-2,4-6'` (every 2 h, Thu–Tue, Sept–Jan, UTC) and `- cron: '15 6 * 2-8 *'` (daily off-season).
- `concurrency: {group: update, cancel-in-progress: false}`.
- Steps in order: checkout → setup Python 3.12 + Node 24 (npm cache) → `npm ci` → cache + `npx playwright install --with-deps chromium` → `node tools/pull.mjs --out data/pull` → merge (`--lineups-only` when the pull printed `lineupsOnly: true`) → `npm run build` → `python -m pytest tests -q` → `npm run check` and fail the job if `ERRORS` isn't `[]` (wrap check2 output parse in a tiny step) → `npx vercel deploy public --prod --token $VERCEL_TOKEN` → commit changed `data/*.json` with message `data: MFL update <UTC time> [skip ci]` and push. Any failure before deploy stops the job; nothing is committed.
- Env/secrets (user step): secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`; variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` (public values).
- Minutes budget: target ≤ 5 min per run; check the first in-season week's usage stays under ~350 min.

- [ ] **Step 1 (user step):** Create the Vercel project on the LNFFL account (framework "Other", no build command, output `public`), create a token, add secrets/variables to the GitHub repo.
- [ ] **Step 2:** Push the workflow; run it with "Run workflow"; expected: green run, a `*.vercel.app` URL serving the site, a `data:` commit.
- [ ] **Step 3:** Break it on purpose on a branch (`check2.js` forced error) and confirm the deploy step is skipped. Delete the branch.
- [ ] **Step 4: Commit** "Scheduled MFL update and Vercel deploy".

### Task 11: Migrate artifact data (cap ledger, existing ballots)

**Files:**
- Create: `lnffl-site/tools/migrate_artifact.mjs` — reads exported JSON (`cap.json`, `capmeta.json`, `votes.json`) and a mapping file `voters.json` (`{"<claude user id>": "<member email>"}`) and prints SQL `insert ... on conflict do nothing` for `cap`, `cap_status`; ballots are inserted for mapped voters via a one-off SQL function run as the admin in the SQL editor (`insert into award_ballots(user_id, ...)` selecting `auth.users.id` by email; voters who haven't signed in yet get their ballots when they first sign in — **simpler call: migrate ballots only for members who have signed in at least once; report the rest**).
- Test: `tests/migrate.test.mjs` (fixture in → expected SQL lines out; row counts match).

- [ ] **Step 1:** Export the artifact database collections `cap`, `capmeta`, `votes` (Claude, with the artifact db tools) to `lnffl-site/migration/` (git-ignored).
- [ ] **Step 2:** Failing test → implement → PASS.
- [ ] **Step 3 (user step):** Commissioner confirms `voters.json` (who each voter id is). Run the generated SQL in the SQL editor. Verify: `select count(*) from cap` equals the artifact's row count (~220).
- [ ] **Step 4: Commit** "Artifact data migration script".

### Task 12: Go live on www.lnffl.com

- [ ] **Step 1 (user step):** Vercel → project → Domains: add `www.lnffl.com` and `lnffl.com` (redirect apex → www). In Microsoft 365 DNS change **only** the `www` CNAME (to the value Vercel shows) and the apex `A` record (Vercel's IP); leave MX/TXT/autodiscover alone.
- [ ] **Step 2 (user step):** Supabase → Auth → URL configuration: Site URL `https://www.lnffl.com`; redirect URLs `https://www.lnffl.com/**` and the `*.vercel.app` preview URL. Email OTP template subject "Your LNFFL sign-in link".
- [ ] **Step 3:** Smoke test on the live domain (Claude in Chrome): home loads, `#cap` rows show, signed out `#awards` shows prompt, Lineup Watch hidden; commissioner signs in via email link, sees `#admin`, adds one test member, removes them.
- [ ] **Step 4:** Add members (commissioner, via admin panel). Announce to the league.
- [ ] **Step 5:** Retire the scheduled artifact update and the artifact cap-sync target (commissioner decides when; keep the artifact read-only until then).
