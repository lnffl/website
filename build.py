"""Build compact site data for the LNFFL history site from the MFL export."""
import json, sys, collections, os

SRC = sys.argv[1] if len(sys.argv) > 1 else 'data/lnffl_mfl.json'
BR = 'data/raw_brackets.json'
OUT = 'data/site.json'

d = json.load(open(SRC))
brackets = json.load(open(BR)) if os.path.exists(BR) else {}

# MFL opens next season's league in the spring, empty. The site stays on the finished season until the new one has held
# its rookie draft (or played a game), so the final standings and the draft order stay up until then.
NEW = max(d['D'])
if not any(p[3] and p[3] != '----' for u in d['D'][NEW].get('draft') or [] for p in u) and not any(f[1] is not None for w in d['D'][NEW]['weeks'] for m in w['m'] for f in m[1]):
    del d['D'][NEW]

# --- franchise slot mapping for the pre-2014 leagues (different MFL league ids) ---
MAP = {
    '2009': {'0001': '0004', '0002': '0008', '0003': '0003', '0004': '0005', '0005': '0007',
             '0006': '0002', '0007': '0014', '0008': '0010', '0009': 'H001', '0010': 'H002'},
}
m1113 = {'0001': '0010', '0002': '0016', '0003': '0005', '0004': '0009', '0005': '0004', '0006': '0003',
         '0007': '0008', '0008': '0014', '0009': '0007', '0010': '0002', '0011': '0015', '0012': '0006'}
for y in ('2011', '2012', '2013'):
    MAP[y] = m1113


def fmap(y, fid):
    return MAP.get(y, {}).get(fid, fid)


def num(s):
    if s is None or s == '':
        return None
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v == int(v) else round(v, 2)


arr = lambda x: [] if x is None else (x if isinstance(x, list) else [x])

seasons = {}
probowl = []
optimal = {}  # best possible lineup score per franchise-week (MFL, 2014+)
games = []          # [year, week, fidA, ptsA, fidB, ptsB, type]  type: R regular, P playoff, C consolation
pweeks = []         # [pid, year, week, fid, pts, started]
franchise_meta = collections.defaultdict(dict)  # fid -> year -> {name, owner, div}
drafts = {}
schedule = []      # unplayed regular-season fixtures [year, week, fidA, fidB]

for y, D in sorted(d['D'].items()):
    L = D['league']
    fr = L['franchises']
    allstar = {f['id'] for f in fr if f['name'].strip().upper().replace('THE ', '') in ('AFC', 'NFC')}
    divs = {x['id']: x for x in arr((L.get('divisions') or {}).get('division'))}
    confs = {x['id']: x['name'] for x in arr((L.get('conferences') or {}).get('conference'))}
    for f in fr:
        if f['id'] in allstar:
            continue
        dv = divs.get(f.get('div'))
        franchise_meta[fmap(y, f['id'])][y] = {
            'name': f['name'].strip(), 'owner': (f.get('owner') or '').strip() or None,
            'div': dv['name'] if dv else None,
            'conf': confs.get(dv.get('conference')) if dv and dv.get('conference') else None,
            'icon': f.get('icon') or f.get('logo') or None,
        }

    # playoff brackets
    yb = []
    raw = brackets.get(y, {})
    for bid, B in sorted(raw.items()):
        meta, r = B['meta'], B.get('res') or {}
        name = meta.get('name', '')
        main = 'larkybowl' in name.lower() or len(raw) == 1
        rounds = []
        for rd in arr(r.get('playoffRound')):
            gs = []
            for g in arr(rd.get('playoffGame')):
                def s(x):
                    if not x or not x.get('franchise_id'):
                        return None
                    return {'f': fmap(y, x['franchise_id']), 'p': num(x.get('points')),
                            'seed': int(x['seed']) if x.get('seed') else None}
                h, a = s(g.get('home')), s(g.get('away'))
                if h and a and h['p'] is not None and a['p'] is not None and (h['p'] or a['p']):
                    if h['p'] > a['p']: h['win'] = True
                    elif a['p'] > h['p']: a['win'] = True
                gs.append({'h': h, 'a': a})
            rounds.append({'week': int(rd['week']), 'games': gs})
        champ = ru = final = None
        if rounds and len(rounds[-1]['games']) == 1:
            g = rounds[-1]['games'][0]
            if g['h'] and g['a'] and (g['h'].get('win') or g['a'].get('win')):
                w, l = (g['h'], g['a']) if g['h'].get('win') else (g['a'], g['h'])
                champ, ru, final = w['f'], l['f'], f"{w['p']}–{l['p']}"
        yb.append({'title': name, 'main': main, 'conf': not main, 'rounds': rounds,
                   'champion': champ, 'runnerup': ru, 'final': final,
                   'winnerTitle': meta.get('bracketWinnerTitle')})
    # number the Larkybowls in order (MFL labels have a couple of repeats)
    complete = True
    seen_pw = set()
    for wk in D['weeks']:
        w = wk['w']
        for m in wk['m']:
            reg = m[0] == '1'
            fs = m[1]
            if len(fs) != 2:
                continue
            if fs[0][0] in allstar or fs[1][0] in allstar:
                # pro bowl / all-star game: kept separately, never counted in records
                if num(fs[0][1]) is not None and num(fs[1][1]) is not None and (num(fs[0][1]) or num(fs[1][1])):
                    names = {f['id']: f for f in fr}
                    probowl.append({'y': int(y), 'w': w, 'sides': [{'name': names[f[0]]['name'].strip(), 'coach': ' '.join((names[f[0]].get('owner') or '').split()) or None,
                        'pts': num(f[1]), 'players': [[p[0], p[1], num(p[2]) or 0] for p in f[5] if p[0]]} for f in fs]})
                continue
            a, b = fs
            pa, pb = num(a[1]), num(b[1])
            if pa is None or pb is None:
                complete = False
                if reg:
                    schedule.append([int(y), w, fmap(y, a[0]), fmap(y, b[0])])
                continue
            if pa == 0 and pb == 0:
                continue
            if y in ('2011', '2012', '2013') and w >= 15:
                reg = False  # imported seasons flagged their playoff weeks as regular season
            games.append([int(y), w, fmap(y, a[0]), pa, fmap(y, b[0]), pb, 'R' if reg else 'P', 'a' if a[3] == '1' else 'b' if b[3] == '1' else ''])
            for f in (a, b):
                o = num(f[4])
                if o and int(y) >= 2014:
                    optimal[f'{y}-{w}-{fmap(y, f[0])}'] = o
            for f in (a, b):
                fid = fmap(y, f[0])
                for p in f[5]:
                    pid, st, sc = p
                    key = (pid, w, fid)
                    if key in seen_pw or not pid:
                        continue
                    if sc is None and str(st) not in ('1', 'starter'):
                        continue  # benched and didn't play
                    seen_pw.add(key)
                    # a starter with no score didn't play at all (out, inactive, bye): kept as 0 and flagged
                    pweeks.append([pid, int(y), w, fid, num(sc) or 0, st] + ([1] if sc is None else []))
    picks = [[int(p[0]), int(p[1]), fmap(y, p[2]), p[3]] for u in D['draft'] for p in u if p[3] and p[3] != '----']
    drafts[y] = picks if len(picks) >= 5 else []  # 2014's MFL draft room was abandoned after a pick (auction used instead)
    st = L.get('starters') or {}
    settings = {'teams': len(fr) - len(allstar), 'lastReg': int(L['lastReg']) if L.get('lastReg') else None, 'endWeek': int(L['endWeek']) if L.get('endWeek') else None,
                'starters': int(st.get('count') or 0), 'pos': [[p['name'], p['limit']] for p in arr(st.get('position'))],
                'divs': len(divs), 'confs': len(confs)}
    seasons[y] = {'name': L.get('name'), 'complete': complete, 'brackets': yb, 'settings': settings}

ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV',
         'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII']
for i, y in enumerate(sorted(seasons)):
    for b in seasons[y]['brackets']:
        if b['main']:
            b['title'] = f'Larkybowl {ROMAN[i]}'

# owners missing from MFL's imported seasons (confirmed by the commissioner)
OWNER_FILL = {
    '0001': {'2014': 'Colin Buchan', '2015': 'Andrew Dugay'},
    '0002': 'Grant Brown', '0003': 'Paul Lyons', '0004': 'Alan Campbell', '0005': 'David Pow',
    '0006': 'Adam Hendrie', '0007': 'Jonny Lyons', '0008': 'Gerry Maguire', '0009': 'Kathleen Alston',
    '0010': 'Mark Alston', '0011': 'Neil Muir', '0012': 'Owen McVerry', '0013': 'Rachel Nicol',
    '0014': 'Chris Renwick', '0015': 'Liam Doran', '0016': 'David Nicol',
}
def clean_owner(o):
    o = ' '.join((o or '').split())
    return {'Iain Macleod': 'Iain MacLeod'}.get(o, o) or None
# A blank owner takes, in order: a name confirmed for that year; the franchise's owner the season before (MFL hides
# owner names from signed-out pulls, so the scheduled update's current season arrives blank); the franchise's
# fill-in name. A new owner taking over while pulls are signed out needs a year entry in OWNER_FILL.
for fid, ys in franchise_meta.items():
    prev = None
    for y in sorted(ys):
        m = ys[y]
        if not m.get('owner'):
            fill = OWNER_FILL.get(fid)
            m['owner'] = fill.get(y) if isinstance(fill, dict) else None
            m['owner'] = m['owner'] or prev or (fill if isinstance(fill, str) else None)
        m['owner'] = clean_owner(m.get('owner'))
        prev = m['owner']

players = {pid: v for pid, v in d['P'].items()}

# MFL's own final standings order (includes its tiebreakers), plus division record and streak
mfl_standings = {}
if os.path.exists('data/raw_standings.json'):
    for y, rows in json.load(open('data/raw_standings.json')).items():
        if y not in d['D']:
            continue
        keep = {fmap(y, f['id']) for f in d['D'][y]['league']['franchises'] if f['name'].strip().upper().replace('THE ', '') not in ('AFC', 'NFC')}
        mfl_standings[y] = [[fmap(y, r[0]), r[1], r[2], r[3]] for r in rows if fmap(y, r[0]) in keep]

# auctions (MFL auctionResults): [franchise, player, winning bid, time]
auctions = {}
AU = 'data/raw_auctions.json'
if os.path.exists(AU):
    au = json.load(open(AU))
    for pid, v in au['P'].items():
        players.setdefault(pid, v)
    for line in au['auc'].split('\n'):
        y, body = line.split('#', 1)
        rows = []
        for x in filter(None, body.split(';')):
            f, pid, bid, ts = x.split(',')
            if f in ('0033', '0034') or not pid:
                continue
            rows.append([fmap(y, f), pid, float(bid or 0), int(ts or 0)])
        if rows:
            auctions[y] = rows

# ---- Lineup Watch: this season's injury reports, bye weeks, next week's lineups and projections ----
watch = {}
if os.path.exists('data/raw_watch.json'):
    rw = json.load(open('data/raw_watch.json'))
    wy = str(rw.get('year'))
    inj = rw.get('inj') or {}
    proj = rw.get('proj') or {}
    played = sorted({g[1] for g in games if g[0] == int(wy)})
    cw = proj.get('w')
    lineups = {}
    pairs = []  # next week's matchups for the Matchup Preview: [franchise, franchise, regular-season flag]
    if cw and wy in d['D']:
        for wk in d['D'][wy]['weeks']:
            if wk['w'] != cw:
                continue
            for m in wk['m']:
                ids = [fmap(wy, f[0]) for f in m[1]]
                if len(ids) == 2 and all(i in franchise_meta and wy in franchise_meta[i] for i in ids):
                    pairs.append([ids[0], ids[1], str(m[0])])
                for f in m[1]:
                    fid = fmap(wy, f[0])
                    if fid not in franchise_meta or wy not in franchise_meta[fid]:
                        continue
                    lineups[fid] = [[p[0] for p in f[5] if p[1] == 1], [p[0] for p in f[5] if p[1] != 1]]
    rel = {p for v in lineups.values() for side in v for p in side} | {p for v in (rw.get('rosters') or {}).values() for p in v} | {r[0] for r in pweeks if r[1] == int(wy)}
    BAD = ('Out', 'IR', 'Susp', 'Doubt', 'Holdout')
    reps = inj.get('reports', {})
    status = {}
    for w in played + ([cw] if cw else []):
        if w == cw and inj.get('live', {}).get('week') == cw:
            src = inj['live']['p']
        else:
            src = (reps.get(str(w - 1)) or {}).get('p', {})
        status[w] = {p: v for p, v in src.items() if p in rel and v[0].startswith(BAD)}
        if w == cw:  # questionable players matter for next week's lineups
            status[w].update({p: v for p, v in src.items() if p in rel and v[0].startswith('Quest')})
    # next week's submitted lineups are private (they come from the commissioner's push into Supabase), so they stay
    # out of the page; the Playoff Simulator rates teams from their public rosters instead (older pulls had none, so
    # fall back to the players in the lineups, which is the same squad)
    rosters = {fmap(wy, f): pids for f, pids in (rw.get('rosters') or {}).items() if fmap(wy, f) in franchise_meta and wy in franchise_meta[fmap(wy, f)]}
    if not rosters:
        rosters = {fid: st + bn for fid, (st, bn) in lineups.items()}
    watch = {'y': int(wy), 'cw': cw, 'pairs': pairs, 'lineups': {}, 'rosters': rosters, 'proj': {p: v for p, v in (proj.get('p') or {}).items() if p in rel},
             'inj': status, 'byes': inj.get('byes', {}), 'live_ts': inj.get('live', {}).get('ts'), 'pulled': (rw.get('inj') or {}).get('pulled')}
RULES = json.load(open('data/raw_rules.json')) if os.path.exists('data/raw_rules.json') else {}
json.dump({'watch': watch, 'rules': RULES, 'seasons': seasons, 'games': games, 'pweeks': pweeks, 'franchises': franchise_meta,
           'players': players, 'drafts': drafts, 'auctions': auctions, 'optimal': optimal, 'mflStandings': mfl_standings, 'probowl': probowl, 'schedule': schedule, 'transactions': {y: t for y, t in json.load(open('data/raw_transactions.json')).items() if y in d['D']} if os.path.exists('data/raw_transactions.json') else {}}, open(OUT, 'w'), separators=(',', ':'))
print('games', len(games), 'pweeks', len(pweeks), 'players', len(players), 'size', os.path.getsize(OUT))
