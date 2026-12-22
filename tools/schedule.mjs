/* Decides whether a scheduled run of "Update from MFL" should go ahead. GitHub is asked to wake the workflow twice an
   hour, but often does so hours late or not at all, so each wake-up looks back: it runs if any of the times below has
   passed since the last update (the newest "data: MFL update" commit). All times are UK local, so BST and GMT are
   handled by the time zone, not by the cron lines.
     every day 15:00                       full update (waivers, drops, trades, injuries)
     NFL weeks 1-18: Tuesday 08:00         the week's results
                     Thursday 17:00        stat corrections
                     game days, hourly     lineup checks until that day's last kickoff: Sundays on the half hour
                                           from 12:30; other days on the hour from 18:00, or from two hours
                                           before the first kickoff if that is earlier
   A kickoff after midnight belongs to the evening before (a 01:20 kickoff is that night's game).
   Usage: node tools/schedule.mjs   -> prints the reasons and writes run=true|false to $GITHUB_OUTPUT */
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* the season a date belongs to: MFL's new league opens in the spring, so last year's runs until the end of February */
export function seasonYear(sec) { const d = new Date(sec * 1000); return d.getUTCFullYear() - (d.getUTCMonth() < 2 ? 1 : 0); }

const YEAR = seasonYear(Date.now() / 1000);
const DAY = 1440;
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];

/* minutes on the UK wall clock, counted from 1 Jan 1970: days * 1440 + minute of the day */
function ukMinute(sec) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(sec * 1000)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day) / 60000 + +p.hour * 60 + +p.minute;
}
const weekday = m => new Date(Math.floor(m / DAY) * DAY * 60000).getUTCDay();   // 0 = Sunday

/* the kickoffs of NFL weeks 1-18 from MFL's TYPE=nflSchedule&W=ALL */
export function seasonKickoffs(json) {
  return arr(json?.fullNflSchedule?.nflSchedule).filter(w => +w.week >= 1 && +w.week <= 18)
    .flatMap(w => arr(w.matchup).map(m => +m.kickoff)).filter(Boolean);
}

/* why the run at this slot is due ([] = skip). minute is the cron line's minute (0 or 30): a run that GitHub
   starts late still counts for the slot it was meant for. */
export function dueReasons({ now, minute = 0, kickoffs = [] }) {
  const local = ukMinute(now);
  const slot = minute === 30 ? Math.floor((local - 30) / 60) * 60 + 30 : Math.floor(local / 60) * 60;
  const tod = slot - Math.floor(slot / DAY) * DAY, dow = weekday(slot);
  const reasons = [];
  if (minute === 0 && tod === 15 * 60) reasons.push('daily');
  const ks = kickoffs.map(ukMinute);
  const inSeason = ks.length && slot >= Math.min(...ks) - DAY && slot <= Math.max(...ks) + 3 * DAY;
  if (!inSeason) return reasons;
  if (minute === 0 && dow === 2 && tod === 8 * 60) reasons.push('results');
  if (minute === 0 && dow === 4 && tod === 17 * 60) reasons.push('corrections');
  const days = new Map();   // game day -> [first, last] kickoff
  for (const k of ks) {
    const d = Math.floor((k - 6 * 60) / DAY), [a, b] = days.get(d) || [k, k];
    days.set(d, [Math.min(a, k), Math.max(b, k)]);
  }
  for (const [d, [first, last]] of days) {
    const sunday = weekday(d * DAY) === 0;
    const start = sunday ? d * DAY + 12 * 60 + 30 : Math.min(d * DAY + 18 * 60, Math.floor((first - 120) / 60) * 60);
    if (slot >= start && slot <= last && minute === (sunday ? 30 : 0)) { reasons.push('lineups'); break; }
  }
  return reasons;
}

/* when the site last updated from MFL, from GitHub's list of commits (newest first); null if there is none */
export function lastUpdate(commits) {
  const c = arr(commits).find(x => x.commit.message.startsWith('data: MFL update'));
  return c ? Date.parse(c.commit.committer.date) / 1000 : null;
}

/* every reason planned since the last update, up to now ([] = skip). Looks back two days at most; if the last update
   is unknown, only the past hour. */
export function dueSince({ last, now, kickoffs = [] }) {
  const from = last == null ? now - 3600 : Math.max(last, now - 2 * 86400);
  const reasons = new Set();
  for (let t = Math.floor(from / 1800) * 1800 + 1800; t <= now; t += 1800)
    for (const r of dueReasons({ now: t, minute: t % 3600 ? 30 : 0, kickoffs })) reasons.add(r);
  return [...reasons];
}

async function main() {
  let kickoffs = [];
  try {
    const r = await fetch(`https://api.myfantasyleague.com/${YEAR}/export?TYPE=nflSchedule&W=ALL&JSON=1`,
      { headers: { 'User-Agent': 'lnffl-site-updater' } });
    if (!r.ok) throw new Error('MFL ' + r.status);
    kickoffs = seasonKickoffs(await r.json());
  } catch (e) {
    console.warn('NFL schedule unavailable, so only the daily 15:00 run applies: ' + e.message);
  }
  let last = null;
  try {
    const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY || 'lnffl/website'}/commits?path=data&per_page=20`,
      { headers: { 'User-Agent': 'lnffl-site-updater', ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) } });
    if (!r.ok) throw new Error('GitHub ' + r.status);
    last = lastUpdate(await r.json());
  } catch (e) {
    console.warn('last update unknown, so only the past hour is checked: ' + e.message);
  }
  console.log('last update: ' + (last ? new Date(last * 1000).toISOString() : 'unknown'));
  const reasons = dueSince({ last, now: Date.now() / 1000, kickoffs });
  console.log(reasons.length ? 'due: ' + reasons.join(', ') : 'nothing due');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run=${reasons.length > 0}\n`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(e => { console.error(e.stack || e); process.exit(1); });
}
