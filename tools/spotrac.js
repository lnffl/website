/* Run in the built-in browser on https://www.spotrac.com/nfl/transactions (any spotrac.com page). Returns JSON text:
   [{date:"YYYY-MM-DD", type:"Retirement"|"Suspension", name, pos, games:null|n|"indef", detail}] for this and last league year.
   Save the result and pass it to tools/capsync.py as its third argument.
   Layout (16 Dec 2026): each page has a feed of <li class="txv-item">, with
     a.txv-name (player), .txv-meta ("BUF · SS", or just "WR" for a free agent), .txv-head ("Retired", "Suspended 3 games",
     "Suspended for the 2026 season ...") and .txv-facts (reason, fine).
   The date is a full ISO date: on the item's own <time datetime> (suspensions) or on the <time datetime> in the heading of
   the day section it sits in (retirements).
   Anything it can't read stops the run with an error rather than being skipped, so a layout change never passes silently. */
(async () => {
  const Y = new Date().getFullYear(), out = [];
  const pages = [[`/nfl/transactions/_/type/retired`, 'Retirement'], [`/nfl/transactions/_/type/suspension`, 'Suspension'],
                 [`/nfl/transactions/_/type/retired/year/${Y - 1}`, 'Retirement'], [`/nfl/transactions/_/type/suspension/year/${Y - 1}`, 'Suspension']];
  const T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
  for (const [u, type] of pages) {
    const r = await fetch(u); if (!r.ok) throw new Error('Spotrac ' + r.status + ' ' + u);
    const d = new DOMParser().parseFromString(await r.text(), 'text/html');
    if (!d.querySelector('.txv-main')) throw new Error('Spotrac transactions list not found on ' + u + ' (layout may have changed)');
    const unread = [];
    for (const li of d.querySelectorAll('.txv-main li.txv-item')) {
      const date = (li.querySelector('time[datetime]') || li.closest('.txv-day')?.querySelector('.txv-day-head time[datetime]'))?.getAttribute('datetime') || '';
      const name = T(li.querySelector('.txv-name')), meta = T(li.querySelector('.txv-meta')), head = T(li.querySelector('.txv-head'));
      const pos = (meta.split('·').pop() || '').trim();
      const want = type === 'Retirement' ? /^Retired/i : /^Suspended/i;
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || !name || !/^[A-Z]{1,4}$/.test(pos) || !want.test(head)) { unread.push(`${date}|${name}|${meta}|${head}`); continue; }
      const g = head.match(/suspended (\d+) games?/i), facts = T(li.querySelector('.txv-facts'));
      out.push({ date, type, name, pos,
                 games: type === 'Suspension' ? (g ? +g[1] : (/indefinite|season/i.test(head) ? 'indef' : null)) : null,
                 detail: (head + (facts ? ' · ' + facts : '')).slice(0, 160) });
    }
    if (unread.length) throw new Error('Spotrac rows could not be read on ' + u + ' (layout may have changed): ' + unread.slice(0, 3).join(' / '));
  }
  if (!out.length) throw new Error('Spotrac returned no rows; the page layout may have changed');
  return JSON.stringify(out);
})()
