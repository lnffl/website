# LNFFL website on Vercel + Supabase — design

Date: 2026-12-14. Status: draft for approval.

## Intent

The LNFFL history and stats site exists today as a private Claude artifact
(https://claude.ai/artifact/JmnXtypyA2VASrotS5nox1), rebuilt by hand each Thursday and Sunday: Claude opens MFL
in a browser, runs a pull script, runs the Python build and republishes one large HTML page. The commissioner
wants the same site public at **www.lnffl.com**, updating itself from MFL, so every league member can open it,
with a login for the parts that need one.

Success: league members open www.lnffl.com and see current results without anyone running anything; members sign
in to vote; the commissioner no longer does the weekly update by hand.

## Goals

- The site looks and behaves as it does today. Every public section unchanged.
- Data refreshes from MFL automatically on a schedule.
- Logins (Supabase Auth) for league members, with one admin account (the commissioner).
- Members-only and admin-only parts are protected by the database, not just hidden in the page.

## Non-goals

- No redesign, no rewrite into a multi-page framework.
- The league keeps running on MFL (lineups, scoring, drafts). This site only reads from it.
- The daily cap penalty sync that **deletes** salary adjustments in MFL commissioner setup is not automated by the
  website. It stays a separate job the commissioner runs (see Cap Penalties).

## Anti-goals

- Members-only data must never be readable in the public page source or by a signed-out request.
- No stat may change value because of the move. Numbers before and after must match.
- Nothing LNFFL goes into The Legs Open's Vercel, Supabase or GitHub accounts. LNFFL has its own GitHub, Vercel
  and Supabase accounts; the Vercel connector in the Claude app is signed in to the Legs Open team, so don't use
  it for LNFFL.
- No MFL or AWS credentials stored anywhere in this system.

## Constraints and facts

- Existing code: `Documents\LNFFL\site-kit\lnffl-kit.zip` — `tools/update2026.js` (MFL pull, runs in a browser
  on the MFL host), `tools/injuries2026.js`, `tools/merge2026.py` (folds the pull into `data/lnffl_mfl.json`;
  `--lineups-only` mode for when games are in progress), `build.py` → `data/site.json`, `yahoo.py`, `assemble.py`
  (injects data into `template.html` → `lnffl.html`, runs `tools/odds_snapshot.js` with Playwright),
  `check2.js` (page error check), `features.js`, `picture.js`, `watch.js`, `tools/hubs.js` + patch scripts,
  `tools/RUNBOOK.md`, `tools/CAP_RUNBOOK.md`.
- MFL export API works server-side with no login (checked 2026-12-14: `www45.myfantasyleague.com/2026/export?TYPE=league&L=66918&JSON=1`
  returns data; `api.myfantasyleague.com` 302-redirects there). MFL rate-limits (429) — the existing pull already
  backs off. Injuries come from `TYPE=injuries`.
- The current page uses the artifact database for: `votes/<user>` (award ballots), `cap` collection (~220
  ledger rows: s002–s217 imported, m<timestamp>-<mflid> from MFL) and `capmeta/status`. That data must be
  exported from the artifact and imported into Supabase.
- **Upcoming-week lineups need an MFL login.** Checked 2026-12-14: without a login, `weeklyResults` for a finished
  week (14) returns full lineups, but for the coming week (15) returns only franchise ids. Lineups are visible to
  the commissioner before kickoff; the public sees them once they lock. Everything else the site uses is public.
- www.lnffl.com and lnffl.com resolve to 173.254.28.90, which serves only an error page ("Page cannot be
  displayed" / Mod_Security 406) — nothing to keep. DNS is at Microsoft 365. Switching needs the commissioner to
  change the A/CNAME records for `lnffl.com` and `www` only; leave MX and any other records alone (the domain may
  carry email through Microsoft 365).

## Approaches considered

- **A. Keep the current build, automate it (chosen).** GitHub Actions runs the existing pull + build on a
  schedule and deploys the static page to Vercel. Supabase holds only login-gated and live-written data.
  Least rewriting; everything the league uses keeps working.
- B. Rebuild as a Next.js multi-page app with all MFL data in Supabase tables. Faster pages long-term, but a
  rewrite of ~350KB of working page code with risk of stats drifting. Rejected for now.
- C. Like A but scheduled by Vercel Cron. Vercel's free plan only runs crons daily, and the Odds snapshot needs a
  headless browser. Rejected.

## Design

### Repo and hosting

- New GitHub repo on the LNFFL GitHub account holding the site kit (unzipped), plus a workflow. Private repo
  (the kit includes owner names and raw data; nothing needs to be public).
- Vercel project on the LNFFL Vercel account serving the built static output. Custom domain www.lnffl.com
  (apex lnffl.com redirects to www).

### Scheduled update (GitHub Actions)

- A Node version of the pull (`update2026.js` adapted to run in Node with `fetch` against the MFL host, same
  output shape) plus the injuries pull, then `merge2026.py`, `build.py`, `yahoo.py`, `assemble.py`, `check2.js`.
- If `check2.js` reports errors, the run fails and does not deploy; the last good site stays up.
- The updated `data/` files are committed back to the repo so history (e.g. `odds_history.json`, one snapshot per
  week) accumulates as it does today.
- Deploy the built page to Vercel (Vercel CLI with a token stored as a GitHub secret, or a deploy hook).
- Schedule, as a starting proposal: every 2 hours Thursday–Tuesday during the NFL season (Sept–mid Jan), daily
  otherwise; plus a manual "run now" button (workflow_dispatch).
- Games in progress: run merge in `--lineups-only` mode whenever the current week isn't final, so partial scores
  are never saved as results — the same rule the Sunday check uses today. How "final" is detected is left to the
  builder (e.g. MFL's week status or NFL schedule).

### Logins (Supabase Auth)

- Email sign-in link (magic link), no passwords. Sessions persist on the device.
- Only emails on a `members` list can sign in (no open sign-up). Each member row: email, owner name, franchise
  id, role (`member` | `admin`). The commissioner is the single admin.
- Admin can add/remove members from an admin panel on the site.
- A "Sign in" control in the site header; signed-in users see their name and "Sign out".

### Lineup Watch (Live > Lineup Watch)

- Admin-only until week 1 of the 2027 season starts, then public.
- **Where the lineups come from (decided: most secure option).** No MFL password is stored anywhere. The
  upcoming week's submitted lineups are pushed from the commissioner's own logged-in MFL browser session: a small
  script (run by the commissioner or by Claude in the commissioner's browser, like today's pull) reads the lineups
  and MFL projections from the MFL page and writes them to Supabase **using the commissioner's Supabase admin
  login**, through an admin-only write policy or function. No service key in the browser. The scheduled build
  never needs an MFL login. Without a recent push, Lineup Watch shows the last pushed data with its "as of" time.
  This applies after 2027 week 1 too; revisit only if the commissioner asks for full automation.
- Lineup Watch's inputs (the pushed lineups/projections) and its output are kept out of the public page and read
  from Supabase by the page; the page computes `LW` from them as it does today from `DB.watch`. Row-level
  security allows reading when the reader is admin **or** the public-from setting is reached. Injuries and bye
  weeks stay public data as now.
- A `settings` row `lineup_watch_public_from` defaults to the 2027 week 1 kickoff; the admin panel has a switch
  to open or close it early. When public, the next build may embed it in the page again, or the page keeps
  fetching it — builder's call.
- The tab is not shown to people who can't read it.

### Awards (Vote, Results, Hall of Fame)

- Sign-in required to see the Vote and Results tabs (signed-out visitors see a "Sign in to vote and see
  results" prompt). Hall of Fame inductees list stays public (it's an honour roll); HoF ballots and tallies are
  members-only. *(Builder: treat this split as a proposal for the commissioner to confirm.)*
- Ballots: one per member per award per season (MVP, Rookie of the Year, Coach of the Year, Flop of the Year),
  and one Hall of Fame ballot (up to 5 picks) per member per class. Enforced by a unique key in the database.
- **Changeable until voting closes**: a member can change their pick; only their latest choice counts.
- Voting for a season opens when that season's Larkybowl is played and closes on a date the admin sets per season
  (`award_seasons` table: season, closes_at). After close, ballots are read-only; results stay visible to members.
- **Past seasons (2009–2025) stay open at launch** with no close date, until the commissioner decides; the admin
  panel can set or clear a close date per season at any time.
- One ballot per **member (person)**, as today, not per franchise. *(Builder's call recorded.)*
- Candidate lists and the HoF thresholds (≥4 ballots, ≥75%, max 5 picks) stay as the page computes them today.
- Existing ballots in the artifact database are migrated, mapped from Claude user ids to members (commissioner
  confirms who is who), or discarded if unmappable — commissioner's call at migration time.

### Cap Penalties

- Stays public. Ledger rows and status move from the artifact database to Supabase tables (`cap`, `cap_status`),
  readable by everyone, writable only by the admin / a service key.
- The daily cap sync job (CAP_RUNBOOK) keeps running as today, run by the commissioner with Claude, but writes to
  Supabase instead of the artifact. It is the only thing that needs MFL commissioner access, which stays with
  the commissioner's own browser session. Writes go through the commissioner's Supabase admin login (same
  pattern as the Lineup Watch push), not a service key handed to Claude. *(Builder's call recorded.)*

### Security

- Row-level security on every Supabase table. Public page uses the anon key only. The service role key isn't
  used anywhere: the build writes nothing to Supabase, and admin writes (lineups, cap, members) go through the
  commissioner's own login.
- Votes: a member can insert/update only rows with their own user id, and only while the season is open.
  Members can read tallies (or all ballots — builder may expose counts only via a view/function).

## Left to the builder

- Exact Supabase schema and policies, within the rules above.
- How the static page loads Supabase (supabase-js from a CDN or bundled).
- Detecting "week final", and the exact cron times. Keep total GitHub Actions use inside the free private-repo
  allowance (2,000 min/month): skip Playwright/odds snapshot except once a week, cache dependencies, and run less
  often if needed. Vercel Hobby is fine (non-commercial league site).
- Admin panel layout (simple, matches site styling).
- Keeping the artifact running until www.lnffl.com is live, then retiring it.

## Open for the commissioner

- Confirm the Hall of Fame split above.
- What to do with past seasons' voting (open until decided; set in admin panel).
- The DNS change at Microsoft 365 when ready to go live.
