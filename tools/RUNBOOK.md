# LNFFL site: how it runs

Live at https://www.lnffl.com (Vercel, LNFFL account). Code: this repo (LNFFL GitHub account). Logins, votes, the cap
ledger and Lineup Watch's lineups: the LNFFL Supabase project.

## Automatic (nothing to do)

GitHub Actions (`.github/workflows/update.yml`) runs on this schedule, UK time (`tools/schedule.mjs` decides, from the
NFL schedule MFL publishes):

- every day at 15:00 (waivers, drops, trades, injuries), all year;
- NFL weeks 1-18: Tuesday 08:00 (results), Thursday 17:00 (stat corrections), and lineup checks on every game day,
  hourly until that day's last kickoff: Sundays from 12:30 on the half hour, other days from 18:00 (or two hours
  before an earlier kickoff, such as Thanksgiving);
- GitHub often starts these late or skips one, so the next wake-up (asked for twice an hour) catches up on any planned
  time that has passed since the last "data: MFL update" commit;
- whenever a site change is pushed to `main`, and from the Run workflow button on GitHub.

Each run:

1. `node tools/pull.mjs --out data/pull` reads MFL's public export (no login): results, lineups for played weeks,
   fixtures, drafts, brackets, standings, transactions, players, rosters, projections, injuries and byes. It prints
   `lineupsOnly: true` while a week's games are under way.
2. `tools/merge2026.py` folds it into `data/` (with `--lineups-only` while games are under way, so live scores are
   never saved as results), then `npm run build`, the tests, and `node check2.js` (must report `ERRORS []`).
3. Only if all of that passes: deploy to Vercel and commit the changed `data/` files. Any failure leaves the last good
   site up. "Run workflow" on the Actions tab runs it at once.

## By hand

- **Lineup Watch lineups (before kickoff, Thursday and Sunday).** MFL only shows next week's submitted lineups to
  the logged-in commissioner, and no MFL password is stored anywhere. In the browser, open
  https://www45.myfantasyleague.com/2026/home/66918 logged in, run `tools/push_lineups.js` (javascript tool or the
  console), then paste the copied text into www.lnffl.com/#admin > Next week's lineups > Save lineups. Lineup Watch
  shows the time of the last push.
- **Daily cap sync:** `tools/CAP_RUNBOOK.md`.
- **Members:** www.lnffl.com/#admin > Members. Only listed emails can sign in.
- **Award voting:** #admin > Award Voting. Open a season after its Larkybowl; set a close date when you decide.
- **Lineup Watch visibility:** admin only until 9 September 2027 (`settings.lineup_watch_public_from`); #admin >
  Lineup Watch to change it.

## Each off-season

- New season: nothing to do. From 1 March the updater looks for the new year's MFL league and uses the finished one
  until it exists; the site itself moves to the new season once its rookie draft has been held on MFL (final standings
  and the draft order stay up until then, with pick owners as they were when the new league opened). Auction results
  come with the daily update. Rehearsed by `tests/rehearsal.spec.mjs`; to look at a stage yourself:
  `python -I -X utf8 tools/rehearse.py fixtures <new folder>`.
- A franchise with a new owner needs a year entry in `OWNER_FILL` in `build.py` (MFL hides owner names from signed-out
  pulls, so last season's owner carries over otherwise).
- Update the year in the MFL URLs here and in CAP_RUNBOOK.md. Add a Hall of Fame class: `insert into hof_classes (class) values (<year>);`.
- `data/dates.json` (Important Dates) and `data/rulebook.json` (rule changes; bump `edition`/`updated`).
- The InDesign rule book is Documents\LNFFL\rulebook\LNFFL_Rule_Book_2026.indd.

## Site layout and build notes

- One menu item per topic (Live, Odds, Playoffs, Franchises, Players, Drafts, Records, Honours, History). Hubs, menu,
  Odds and Brackets: `tools/hubs.js`, built into `template.html` by `tools/patch_hubs.py` (safe to re-run).
- Sign-in, awards voting, the cap ledger, Lineup Watch gating and the Admin page: `tools/online.js`, built in by
  `tools/patch_online.py` (safe to re-run). Re-run the patch script after editing the .js file.
- `features.js` and `watch.js` are older copies of code that now lives in `template.html`; edit `template.html`.
- Playoff field: once the regular season is over, the Playoff Simulator seeds the bracket from the Playoff Picture
  (league tiebreakers). MFL's own bracket does not follow them, so don't use its seeds.
- Odds (#betting-*): a just-for-fun UK book priced from the site data on every build; `data/odds_history.json` keeps
  one snapshot per week (written by assemble.py).
- Record Book extras: `tools/rb_extra.js`. Future Opponents, Milestones, Important Dates: `tools/hubs.js`.
- `tests/golden/site.golden.json` is the site data before the move; `tests/test_no_drift.py` fails if a stat changes.
  If a stat is meant to change, regenerate the golden file in the same commit and say why.
