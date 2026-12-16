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

## Running it as the scheduled cloud task

The daily task ("LNFFL cap penalty sync", 14:40 UK) runs in the cloud and does every browser step in the Claude desktop
app's built-in browser on Mark's computer (MFL is blocked from the cloud). It must not use the old Claude artifact
(JmnXtypyA2VASrotS5nox1) or its database, and must not use lnffl-kit.zip: both are retired.

- Files: in cloud bash, `mkdir -p /home/claude/cap && cd /home/claude/cap` and download tools/capsync.py and tools/spotrac.js
  from https://raw.githubusercontent.com/lnffl/website/main/ (`curl -fsSL`). If that fails, fetch the same URLs with the
  built-in browser's javascript tool and write the text to those files. If neither works, notify Mark and stop.
- Admin tab: open https://www.lnffl.com/#admin in its own browser tab first and keep that tab open, unreloaded, until step 6
  (Save status counts the drops imported on that page load). If the tab shows "Page not found" or a Sign in link instead of
  the Admin page, Mark is signed out: change nothing, notify him to sign in to lnffl.com in the Claude app's browser pane,
  and stop. Do MFL and Spotrac in a second tab.
- MFL sign-in: before importing anything, open the step 4 salary adjustments page in the second tab. If MFL sends it to
  a login page, Mark is signed out of MFL: change nothing, notify him to log in to MFL in the Claude app's browser pane, and stop.
- Spotrac: if a privacy dialog appears, choose the option that declines optional cookies. Run spotrac.js with the
  javascript tool by putting `await ` in front of the file's last expression; it either returns JSON text or throws.
- Admin forms: set the Cap Sync textarea's value to the whole of import.json and click Import drops, then read the message
  under the form. For Save status, set "Cleared from MFL" and the note, click Save status, and confirm the message says
  "Status saved". With no adjustments, click "Checked, nothing new" and confirm the same message.
- Notify Mark (PushNotification, messages start "Big guy") only if anything was recorded, flagged or failed: list each drop
  as franchise, player, salary, years left and penalty (say "waived" and why for any at 0), plus any problems. If the
  computer, the browser, MFL or lnffl.com can't be reached, say so and stop without changing anything. Never post anywhere else.
