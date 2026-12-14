# Daily cap penalty sync

Site artifact: https://claude.ai/artifact/JmnXtypyA2VASrotS5nox1 (page #cap). Ledger rows: database collection "cap",
one document per drop (imported spreadsheet rows are s002-s217; MFL rows are m<timestamp>-<mfl id>). Status: capmeta/status.

1. In the Claude desktop app's built-in browser open https://www45.myfantasyleague.com/2026/home/66918 and run
   `await (await fetch('/2026/export?TYPE=salaryAdjustments&L=66918&JSON=1&_='+Date.now(),{cache:'no-store'})).text()`.
   If salaryAdjustments is empty: update capmeta/status.checked and stop (no notification).
   If there are adjustments, also open https://www.spotrac.com/nfl/transactions in the same browser and run tools/spotrac.js
   with the javascript tool (it returns this and last league year's retirements and suspensions as JSON text).
2. Save both JSON results in the cloud workspace and run: python3 -I tools/capsync.py <mfl file> <out_dir> <spotrac file>
   A player who retired on or before the drop date, or was serving a suspension on it (7 days per game banned from the
   suspension date, plus 3 days), is recorded at 0 with a note and still cleared from MFL. Flagged items (unreadable text,
   an amount that isn't salary x years left / 4, or a recent suspension of unstated length) are never recorded or deleted;
   report them. If Spotrac can't be read, don't record or delete anything that day; report it.
3. For each "ok" item: ArtifactData get cap/<doc>. If it doesn't exist, create it (batch set with file_path <out_dir>/<doc>.json,
   no if_version). If it exists with the same player/salary/years/amount, it's already recorded. Then read every doc back.
4. Open https://www45.myfantasyleague.com/2026/csetup?L=66918&C=SALADJ. In the second form, check that all ADJ_/EXP_ inputs are
   empty and DEL_ALL_ADJ is unchecked; tick D_<mflId> only for items confirmed in step 3, and only if that row's text contains
   the exact description; click DSUBMIT (never DEL_ALL_ADJ) and wait for the page to say "DELETED.". Do not navigate away until then.
5. Re-fetch the export and confirm those ids are gone.
6. Update capmeta/status = {checked: <unix now>, added: <n new>, cleared: <n deleted>, note}. Get it first and pass if_version.
