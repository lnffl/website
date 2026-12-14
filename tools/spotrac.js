/* Run in the built-in browser on https://www.spotrac.com/nfl/transactions (any spotrac.com page). Returns JSON text:
   [{date:"YYYY-MM-DD", type:"Retirement"|"Suspension", name, pos, games:null|n|"indef", detail}] for this and last league year.
   Save the result and pass it to tools/capsync.py as its third argument.
   Layout (Dec 2026): each row has cells [ "Oct14", "Retirement", "Kareem Jackson BUF · SS · Oct 14 · Retirement", "Retired"|"Suspended 3 games", notes ].
   Dates carry no year. A page for league year Y lists rows newest first, running from March of Y into early Y+1, so the
   year is assigned walking up from the oldest row (year Y) and adding one whenever the month goes back (e.g. Dec -> Jan). */
(async () => {
  const Y = new Date().getFullYear(), out = [];
  const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const pages = [[`/nfl/transactions/_/type/retired`, Y], [`/nfl/transactions/_/type/suspension`, Y],
                 [`/nfl/transactions/_/type/retired/year/${Y - 1}`, Y - 1], [`/nfl/transactions/_/type/suspension/year/${Y - 1}`, Y - 1]];
  for (const [u, fallbackYear] of pages) {
    const r = await fetch(u); if (!r.ok) throw new Error('Spotrac ' + r.status + ' ' + u);
    const d = new DOMParser().parseFromString(await r.text(), 'text/html');
    const ty = (d.title.match(/\b(20\d\d)\b/) || [])[1];
    const leagueYear = ty ? +ty : fallbackYear;
    const rows = [...d.querySelectorAll('table tbody tr')].map(tr => [...tr.children].map(td => td.textContent.replace(/\s+/g, ' ').trim()));
    let year = leagueYear, prev = -1, parsed = 0; const unread = [];
    for (const c of rows.reverse()) {
      if (c.length < 4) continue;
      // "Name TEAM · POS · Mon D · Type", or for a free agent "Name POS · Mon D · Type"
      const m = c[2].match(/^(?:(.+) [A-Z]{2,4} · ([A-Z]{1,4})|(.+) ([A-Z]{1,4})) · (\w{3}) (\d{1,2}) · (Retirement|Suspension)$/);
      if (!m || !(m[5] in MON)) { unread.push(c[2]); continue; }
      const name = m[1] || m[3], pos = m[2] || m[4], type = m[7];
      const mo = MON[m[5]];
      if (prev >= 0 && mo < prev) year++;
      prev = mo;
      const date = `${year}-${String(mo + 1).padStart(2, '0')}-${String(+m[6]).padStart(2, '0')}`;
      const txt = c[3], g = txt.match(/suspended (\d+) games?/i);
      out.push({ date, type, name, pos,
                 games: type === 'Suspension' ? (g ? +g[1] : (/indefinite|season/i.test(txt) ? 'indef' : null)) : null,
                 detail: (txt + (c[4] && c[4] !== '–' ? ' · ' + c[4] : '')).slice(0, 160) });
      parsed++;
    }
    if (unread.length || (rows.length && !parsed)) throw new Error('Spotrac rows could not be read on ' + u + ' (layout may have changed): ' + unread.slice(0, 3).join(' | '));
  }
  if (!out.length) throw new Error('Spotrac returned no rows; the page layout may have changed');
  return JSON.stringify(out);
})()
