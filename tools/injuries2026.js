/* Run in the built-in browser on https://api.myfantasyleague.com/2026/export?TYPE=injuries&JSON=1 (injury reports are only
   served from the api host). Pulls every weekly NFL injury report for the season, the live report and the bye weeks, and
   downloads lnffl_injuries_2026.json for tools/merge2026.py. The report for week W is published the Tuesday after week W,
   so it gives each player's status going into week W+1. */
(async () => {
  const Y = 2026, sleep = t => new Promise(r => setTimeout(r, t));
  const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];
  const get = async (q) => { for (let i = 0; i < 8; i++) { const r = await fetch(`/${Y}/export?${q}&JSON=1`); if (r.status === 429) { await sleep(2500 * (i + 1)); continue; } const j = await r.json(); await sleep(400); return j; } throw new Error('rate limited: ' + q); };
  const pack = inj => Object.fromEntries(arr(inj?.injury).map(x => [x.id, [x.status, x.details || '']]));
  const reports = {};
  for (let w = 1; w <= 18; w++) { const r = (await get(`TYPE=injuries&W=${w}`)).injuries; if (!r?.timestamp) break; reports[w] = { ts: +r.timestamp, p: pack(r) }; }
  const live = (await get('TYPE=injuries')).injuries;
  const byes = {}; for (const t of arr((await get('TYPE=nflByeWeeks')).nflByeWeeks?.team)) byes[t.id] = +t.bye_week;
  const out = { year: Y, pulled: new Date().toISOString(), reports, live: { week: +live.week, ts: +live.timestamp, p: pack(live) }, byes };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })); a.download = 'lnffl_injuries_2026.json'; document.body.appendChild(a); a.click(); a.remove();
  window.__lnfflInj = out;
  return { reports: Object.keys(reports).length, liveWeek: out.live.week, live: Object.keys(out.live.p).length, byes: Object.keys(byes).length };
})()
