# Cap penalties: how drops get from MFL into the ledger

Dropping a player under contract costs a quarter of his salary for every year left. MFL records each drop as a salary
adjustment, which counts against that team's remaining cap until it's deleted in MFL. The LNFFL keeps its own ledger
(the Cap Penalties page), so every drop is recorded there and then deleted in MFL.

## Automatic: recording

Every run of "Update from MFL" (at least daily at 15:00 UK) runs `tools/capcheck.mjs` after the MFL pull. It needs no
MFL login and no database key:

- reads MFL's salary adjustments (public) and runs each new one through `tools/capsync.py`
- waives the drop if MFL lists the player as RETIRED or Suspended (from the pull's player list and injury report)
- writes the ledger to `data/cap.json`, which is built into the page and published as `/cap.json` (just the ids)
- holds a drop it can't settle (text it can't read, an amount that isn't salary x years / 4, or no player status) as
  "Needs your decision" on the Admin page
- adds drops the commissioner charged or waived on Admin (Supabase's `cap` table, read with the public key)

If the step fails it leaves `data/cap.json` as it was and the site still updates.

Spotrac blocks automated browsers, so it isn't checked automatically. To check a player by hand, run
`tools/spotrac.js` in a browser tab on spotrac.com.

## By the commissioner: clearing MFL, one press

1. Admin, Cap Sync lists "Waiting to clear from MFL" (as of the last update).
2. Open MFL's salary adjustments page (link on Admin), signed in to MFL.
3. Press the "Clear LNFFL drops" bookmark. It ticks only adjustments the ledger has recorded (matched on MFL's id,
   time and text), never "delete all", shows the list and asks before deleting.

First time: drag "Clear LNFFL drops" from the Admin page to the bookmarks bar.

"Needs your decision" drops: press Charge or Waive on Admin. That records the drop straight away; clear it with the
bookmark as usual. A drop with unreadable text has no buttons: fix or delete it in MFL.
