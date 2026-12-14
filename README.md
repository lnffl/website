# LNFFL site (www.lnffl.com)

The LNFFL history and stats site. Data comes from MyFantasyLeague (league 66918); the build turns it into one
static page (`lnffl.html`, deployed as `public/index.html` on Vercel). Logins, award votes, the cap ledger and
Lineup Watch's lineups live in Supabase.

- Build: `npm run build` (Python 3.12 + Node). Check: `npm run check`. Tests: `npm test`.
- `tests/golden/site.golden.json` is the site data as it was before the move; `tests/test_no_drift.py` fails if
  any stat changes.
- Operating notes: `tools/RUNBOOK.md` (updates, lineups push) and `tools/CAP_RUNBOOK.md` (cap sync).
- Design and plan: `docs/superpowers/`.
