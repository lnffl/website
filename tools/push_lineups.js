/* Lineup Watch lineups push. Run in the browser on the commissioner's logged-in MFL tab
   (https://www45.myfantasyleague.com/2026/home/66918): MFL only shows the coming week's submitted lineups to a
   logged-in commissioner. It finds the next unplayed week, reads every franchise's lineup, copies
   {season, week, lineups: {fid: [[starters], [bench]]}} to the clipboard and returns it as text.
   Then paste it into www.lnffl.com/#admin > Next week's lineups > Save lineups. Run it again before each kickoff
   (Thursday, Sunday) to catch late changes; nothing is stored in MFL or anywhere else by this script. */
var arr = function (x) { return x == null ? [] : Array.isArray(x) ? x : [x]; };
function lineupsFromWeek(wr) {
  var out = {};
  arr(wr.matchup).forEach(function (m) {
    arr(m.franchise).forEach(function (f) {
      var ps = arr(f.player);
      out[f.id] = [ps.filter(function (p) { return p.status === 'starter'; }).map(function (p) { return p.id; }),
                   ps.filter(function (p) { return p.status !== 'starter'; }).map(function (p) { return p.id; })];
    });
  });
  return out;
}
function isUnplayed(wr) {
  var ms = arr(wr.matchup);
  return ms.length > 0 && ms.every(function (m) { return arr(m.franchise).every(function (f) { return f.score == null || f.score === ''; }); });
}
if (typeof module !== 'undefined') module.exports = { lineupsFromWeek: lineupsFromWeek, isUnplayed: isUnplayed };

if (typeof document !== 'undefined') (async function () {
  var Y = location.pathname.split('/')[1], L = 66918, sleep = function (t) { return new Promise(function (r) { setTimeout(r, t); }); };
  var get = async function (q) { for (var i = 0; i < 8; i++) { var r = await fetch('/' + Y + '/export?' + q + '&L=' + L + '&JSON=1&_=' + Date.now(), { cache: 'no-store' }); if (r.status === 429) { await sleep(2500 * (i + 1)); continue; } var j = await r.json(); await sleep(600); return j; } throw new Error('rate limited: ' + q); };
  var lg = (await get('TYPE=league')).league;
  for (var w = 1; w <= +lg.endWeek; w++) {
    var wr = (await get('TYPE=weeklyResults&W=' + w)).weeklyResults || {};
    if (!isUnplayed(wr)) continue;
    var out = { season: +Y, week: w, lineups: lineupsFromWeek(wr) };
    var text = JSON.stringify(out);
    try { await navigator.clipboard.writeText(text); } catch (e) { /* the returned text can be copied instead */ }
    var n = Object.keys(out.lineups).length, set = Object.values(out.lineups).filter(function (v) { return v[0].length; }).length;
    window.__lnfflLineups = text;
    return 'Week ' + w + ': ' + set + ' of ' + n + ' lineups submitted. Copied; paste into www.lnffl.com/#admin.\n' + text;
  }
  return 'No unplayed week with matchups found (season over, or the next week has no fixtures yet).';
})().then(function (s) { console.log(s); window.__lnfflPush = s; });
