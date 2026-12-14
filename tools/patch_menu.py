"""Replace the flat 16-link nav with seven grouped dropdown menus. Run once from the kit root:
python3 -I tools/patch_menu.py   (safe to re-run: it does nothing if the menu is already grouped)"""
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
t = open('template.html').read()
if 'id="mainnav"' in t:
    print('menu already grouped'); raise SystemExit

old_nav = '<a href="#live">Live</a><a href="#seasons">Seasons</a><a href="#teams">Franchises</a><a href="#coaches">Coaches</a><a href="#players">Players</a><a href="#records">Record Book</a><a href="#factbook">Fact Book</a><a href="#trophies">Trophies</a><a href="#awards">Awards &amp; HoF</a><a href="#insights">Insights</a><a href="#odds">Playoff Odds</a><a href="#compare">Compare</a><a href="#h2h">Head-to-Head</a><a href="#afc-nfc">AFC v NFC</a><a href="#drafts">Drafts</a><a href="#history">History</a>'
assert old_nav in t
GROUPS = [
    ('live', 'Live', [('live-picture', 'Playoff Picture', 'Standings and seeds as they stand'), ('live-watch', 'Lineup Watch', 'Injured, bye-week and benched starters'),
                      ('live-sim', 'Playoff Simulator', 'Odds for every team; pick the winners'), ('live-recap', 'Weekly Recap', 'Ready to paste into the group chat'),
                      ('live-onthisday', 'On This Day', 'This week in past seasons')]),
    ('seasons', 'Seasons', [('seasons', 'All Seasons', 'Honours, standings and brackets by year'), ('larkybowls', 'Larkybowl Winners', 'Every player with a ring'),
                            ('odds', 'Playoff Odds', 'How often each record makes it'), ('drafts', 'Drafts & Auctions', 'Every pick and auction win'),
                            ('draft-redo', 'Draft Redo', 'Rookie drafts re-run with hindsight')]),
    ('teams', 'Franchises', [('teams', 'All Franchises', 'All-time records, through name changes'), ('coaches', 'Coaches', 'Every manager and their record'),
                             ('compare', 'Compare', 'Two franchises or coaches side by side'), ('h2h', 'Head-to-Head', 'Every meeting between two franchises'),
                             ('afc-nfc', 'AFC v NFC', 'The conference rivalry')]),
    ('players', 'Players', None),
    ('records', 'Records', [('records', 'Record Book', 'Bests and worsts: games, seasons, careers'), ('factbook', 'Fact Book', 'Larkybowls, playoff rounds, splits and oddities'),
                            ('insights', 'Insights', 'Luck, lineup calls, rivalries and trends')]),
    ('honours', 'Honours', [('trophies', 'Trophy Room', "Every franchise's cabinet"), ('awards-vote', 'Awards Vote', 'Cast your ballot'),
                            ('awards-results', 'Award Results', 'Winners and vote counts'), ('awards-hof', 'Hall of Fame', "The LNFFL's greats")]),
    ('history', 'History', [('history-timeline', 'Timeline', 'Platforms, expansions and format changes'), ('history-rules', 'Scoring & Lineups', 'How the rules changed')]),
]
esc = lambda s: s.replace('&', '&amp;')
parts = []
for gid, label, items in GROUPS:
    if items is None:
        parts.append(f'<a class="nmlink" data-grp="{gid}" href="#{gid}">{label}</a>')
        continue
    links = ''.join(f'<a href="#{h}"><b>{esc(n)}</b><small>{esc(d)}</small></a>' for h, n, d in items)
    parts.append(f'<details class="nm" data-grp="{gid}"><summary>{label}</summary><div class="dd">{links}</div></details>')
t = t.replace(f'<nav class="main" aria-label="Sections">\n    {old_nav}\n  </nav>', '<nav class="main" id="mainnav" aria-label="Sections">\n    ' + ''.join(parts) + '\n  </nav>')
assert 'id="mainnav"' in t

css = '''
/* grouped menu */
nav.main{gap:2px 4px;font-size:17px;align-items:center}
nav.main details{position:relative;display:block}
nav.main details:not([open])>.dd{display:none}
nav.main summary,nav.main a.nmlink{display:block;margin:0;list-style:none;cursor:pointer;color:#fff;opacity:.85;padding:4px 10px;border-radius:3px 3px 0 0;user-select:none}
nav.main summary::-webkit-details-marker{display:none}
nav.main summary::after{content:"";display:inline-block;margin-left:6px;vertical-align:3px;border:4px solid transparent;border-top-color:currentColor;border-bottom:0}
nav.main summary:hover,nav.main a.nmlink:hover{opacity:1;text-decoration:none}
nav.main details[open]>summary{opacity:1;background:rgba(255,255,255,.12)}
nav.main .on>summary,nav.main a.nmlink.on{opacity:1;box-shadow:inset 0 -3px 0 #ff3b3b}
nav.main .dd{position:absolute;left:0;top:100%;z-index:40;min-width:270px;display:flex;flex-direction:column;padding:6px 0;background:var(--panel);border:1px solid var(--line);border-top:3px solid #d50a0a;border-radius:0 0 4px 4px;box-shadow:0 10px 24px rgba(0,0,0,.25)}
nav.main .dd a{display:flex;flex-direction:column;padding:6px 14px;color:var(--fg);opacity:1;text-transform:none;letter-spacing:0}
nav.main .dd a b{font:600 17px var(--display);letter-spacing:.03em;text-transform:uppercase}
nav.main .dd a small{font:13px var(--body);color:var(--muted)}
nav.main .dd a:hover{background:var(--head);text-decoration:none}
nav.main .dd a.cur{background:var(--head);box-shadow:inset 3px 0 0 var(--red)}
nav.main details[data-grp="history"] .dd,nav.main details[data-grp="honours"] .dd{left:auto;right:0}
@media (max-width:640px){nav.main{width:100%}nav.main details{position:static}nav.main .dd{left:0;right:0;min-width:0;width:auto;margin-top:0}nav.main details[data-grp] .dd{left:max(16px,env(safe-area-inset-left,0px));right:max(16px,env(safe-area-inset-right,0px))}header.mast .wrap{position:relative}}
</style>'''
i = t.index('</style>')
t = t[:i] + css[:-len('</style>')] + t[i:]

js = '''
/* ---------- grouped menu ---------- */
const NAV = document.getElementById('mainnav');
const NAVGRP = h => /^live/.test(h) ? 'live' : /^(seasons?|larkybowls|odds|drafts?|draft-|game-)/.test(h) ? 'seasons'
  : /^(teams?|team-|coach|compare|h2h|afc-nfc)/.test(h) ? 'teams' : /^player/.test(h) ? 'players'
  : /^(records|factbook|insights)/.test(h) ? 'records' : /^(trophies|awards)/.test(h) ? 'honours' : /^history/.test(h) ? 'history' : '';
function navMark() {
  const h = (location.hash || '#home').slice(1), g = NAVGRP(h);
  NAV.querySelectorAll('[data-grp]').forEach(el => { el.classList.toggle('on', el.dataset.grp === g); if (el.tagName === 'DETAILS') el.open = false; });
  NAV.querySelectorAll('.dd a').forEach(a => { const k = a.getAttribute('href').slice(1); a.classList.toggle('cur', k === h || (k === 'live-picture' && h === 'live') || (k === 'awards-vote' && h === 'awards') || (k === 'history-timeline' && h === 'history') || (h.startsWith(k + '-') && !NAV.querySelector(`.dd a[href="#${h}"]`))); });
}
NAV.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { if (d.open) NAV.querySelectorAll('details[open]').forEach(o => { if (o !== d) o.open = false; }); }));
NAV.addEventListener('click', e => { if (e.target.closest('.dd a')) NAV.querySelectorAll('details[open]').forEach(o => o.open = false); });
document.addEventListener('click', e => { if (!e.target.closest('#mainnav')) NAV.querySelectorAll('details[open]').forEach(o => o.open = false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') NAV.querySelectorAll('details[open]').forEach(o => { o.open = false; o.querySelector('summary').focus(); }); });
window.addEventListener('hashchange', navMark);
navMark();
'''
anchor = "/* ---------- search ---------- */"
assert anchor in t
t = t.replace(anchor, js + anchor)
open('template.html', 'w').write(t)
print('menu grouped')
