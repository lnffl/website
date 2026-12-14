# LNFFL site update (Thursday weekly update and Sunday lineup check)

Kit lives in the user's Documents\LNFFL\site-kit (lnffl-kit.zip). Site artifact: https://claude.ai/artifact/JmnXtypyA2VASrotS5nox1

1. Stage C:\Users\marka\Documents\LNFFL\site-kit\lnffl-kit.zip and unzip into /home/claude/lnffl (python3 -m zipfile -e).
2. League data: in the Claude desktop app's built-in browser open https://www45.myfantasyleague.com/2026/home/66918 and run
   tools/update2026.js with the javascript tool. It takes about 40 seconds; if the tool times out, start it as
   `window.__upd = (...)` and poll `await window.__upd` in a second call. It downloads lnffl_2026.json (often saved as a .tmp name).
3. Injury reports: open https://api.myfantasyleague.com/2026/export?TYPE=injuries&JSON=1 in the same browser (injury data is only
   served from the api host; allow the site if asked) and run tools/injuries2026.js the same way. It downloads lnffl_injuries_2026.json.
4. On the computer (device shell): the two newest files in ~/mnt/Downloads are the downloads. The league file starts with
   {"year":2026,"pulled":...,"league" and the injuries file contains "reports". Copy them to ~/mnt/Documents/LNFFL/updates/lnffl_2026.json
   and ~/mnt/Documents/LNFFL/updates/lnffl_injuries_2026.json, then stage both.
5. cd /home/claude/lnffl && python3 -I tools/merge2026.py <staged lnffl_2026.json> <staged lnffl_injuries_2026.json>
   && python3 -I build.py && python3 -I yahoo.py && python3 -I assemble.py
6. node check2.js (ERRORS must be [] apart from font loading).
7. Read the artifact, then publish /home/claude/lnffl/lnffl.html to that URL. Keep the stored capabilities (the voting database rules).
8. Re-zip the kit (build.py yahoo.py assemble.py template.html check2.js features.js picture.js watch.js tools data, excluding
   data/site.json) and write it back over Documents\LNFFL\site-kit\lnffl-kit.zip.

Lineup Watch (Live > Lineup Watch on the site) is rebuilt from these files every run: the "Week N: lineups as they stand" section
uses the next week's submitted lineups, the live injury report, bye weeks and MFL projections.
To read its findings for a message: load lnffl.html in Playwright with location.hash='live-watch' and read LW.now (this week)
and LW.flags (season), or the page text.

Sunday lineup check: same pulls (steps 2-4), but run merge with --lineups-only so games in progress can't be saved as results:
   python3 -I tools/merge2026.py <league file> <injuries file> --lineups-only
then build, check, publish and save the kit as usual.

Site menu and Cap Penalties page: template.html already includes tools/patch_menu.py and tools/patch_cap.py (both are no-ops if re-run).
Playoff field: once the regular season is over, the Playoff Simulator seeds the bracket from the Playoff Picture (league tiebreakers). MFL's own bracket does not follow them, so don't use its seeds.
Daily cap penalty sync (separate scheduled task): MFL salary adjustments -> artifact database collection "cap" -> delete those
adjustments in MFL. See tools/CAP_RUNBOOK.md.

Site layout: one menu item per topic (Live, Odds, Playoffs, Franchises, Players, Drafts, Records, Honours, History). The hubs, menu,
Odds section and Brackets page are in tools/hubs.js, built into template.html by tools/patch_hubs.py (re-run it after editing hubs.js;
safe to re-run). Old links (#factbook-*, #insights-*, #records ...) still work and open inside their new hub.
Odds (#betting-*): a just-for-fun UK book the page prices itself from the site data on every build, so the weekly update keeps it current.

December 2026 additions (all built into template.html by tools/patch_hubs.py, safe to re-run):
- tools/rb_extra.js: extra Record Book records (splits, one-season and start/end streaks, ties, points per season/game, playoff %, average seed, bench scores). High-point weeks split shared weeks (MFL History style).
- tools/hubs.js: merged tabs (COMPOSE), Future Opponents (4-year division rotation from 2025), Milestones, Kickoff Weekend and Record by Month, Important Dates, Odds price movement.
- data/dates.json: Important Dates. Edit it each season (date as YYYY-MM-DD, or null for TBC).
- data/odds_history.json: one Odds snapshot per week. assemble.py writes it automatically (runs tools/odds_snapshot.js with node), so no extra step.
- If the built-in browser's downloads don't save, the playoff bracket can be read straight from the page with fetch and written into data/raw_brackets.json.
- Downloads only save from the browser tab that is in front. Open a fresh tab (preview_start) for each pull, or bring the tab to the front (tabs_select) before running the script.

## Rule book (Rules > Rule Book)
- The text lives in `data/rulebook.json` (articles > sections > blocks: p, h, ol, ul, table). assemble.py injects it as DB.rulebook.
- Update it each off-season when rule changes are voted in; bump `edition`/`updated`, and clear `open` once the open questions are settled.
- The InDesign version is Documents\LNFFL\rulebook\LNFFL_Rule_Book_2026.indd (scripts step1–step8 alongside it).
