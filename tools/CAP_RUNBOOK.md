# Daily cap penalty sync

Site: https://www.lnffl.com/#cap. Ledger rows live in the LNFFL Supabase project, table `cap` (one row per drop:
imported spreadsheet rows are s002-s217; MFL rows are m<timestamp>-<mfl id>), status in `cap_status`. Writes go through
the site's **Admin** page while signed in as the commissioner. No database key is used.

1. In the browser open https://www45.myfantasyleague.com/2026/home/66918 (logged in to MFL) and run
   `await (await fetch('/2026/export?TYPE=salaryAdjustments&L=66918&JSON=1&_='+Date.now(),{cache:'no-store'})).text()`.
   If salaryAdjustments is empty: on www.lnffl.com/#admin, Cap sync, click **Checked, nothing new** and stop.
   If there are adjustments, also open https://www.spotrac.com/nfl/transactions in the same browser and run tools/spotrac.js
   with the javascript tool (it returns this and last league year's retirements and suspensions as JSON text).
2. Save both JSON results and run: python -I -X utf8 tools/capsync.py <mfl file> <out_dir> <spotrac file>
   A player who retired on or before the drop date, or was serving a suspension on it (7 days per game banned from the
   suspension date, plus 3 days), is recorded at 0 with a note and still cleared from MFL. Flagged items (unreadable text,
   an amount that isn't salary x years left / 4, or a recent suspension of unstated length) are never recorded or deleted;
   report them. If Spotrac can't be read, don't record or delete anything that day; report it.
3. On www.lnffl.com/#admin (signed in as the commissioner), Cap sync: paste <out_dir>/import.json and click **Import drops**.
   It adds new rows, skips rows already recorded with the same player/salary/years/amount, and lists any id recorded
   with different values (don't clear those from MFL; report them). Only ids it reports as added or already recorded
   count as confirmed.
4. Open https://www45.myfantasyleague.com/2026/csetup?L=66918&C=SALADJ. In the second form, check that all ADJ_/EXP_ inputs are
   empty and DEL_ALL_ADJ is unchecked; tick D_<mflId> only for items confirmed in step 3, and only if that row's text contains
   the exact description; click DSUBMIT (never DEL_ALL_ADJ) and wait for the page to say "DELETED.". Do not navigate away until then.
5. Re-fetch the export and confirm those ids are gone.
6. Back on #admin, Cap sync: enter how many were cleared and any note, and click **Save status** (sets checked to now and
   added to the number imported in step 3).
