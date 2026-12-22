"""Fold a fresh MFL pull (lnffl.json from tools/pull.mjs) into the raw data files, then rebuild.
Usage: python3 -I tools/merge2026.py path/to/lnffl.json [path/to/lnffl_injuries.json]
The optional second file feeds the Lineup Watch.
Add --lineups-only (Sunday check) to take only next week's lineups, projections and injuries, leaving results untouched,
so live scores from games in progress can never be saved as final."""
import json, sys, os

LINEUPS_ONLY = '--lineups-only' in sys.argv
args = [a for a in sys.argv[1:] if a != '--lineups-only']
src = json.load(open(args[0]))
inj = json.load(open(args[1])) if len(args) > 1 else None
y = str(src['year'])
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')


def load(p):
    return json.load(open(p))


def save(p, o):
    if os.path.exists(p):
        os.chmod(p, 0o644)
    json.dump(o, open(p, 'w'), separators=(',', ':'))


d = load('data/lnffl_mfl.json')
# keep every known player's NFL team current (Lineup Watch's bye check uses today's team)
moved = 0
for pid, v in src['players'].items():
    if pid in d['P'] and len(v) > 2 and v[2] and d['P'][pid][2] != v[2]:
        d['P'][pid][2] = v[2]
        moved += 1
print('player teams refreshed:', moved)
if LINEUPS_ONLY:
    cw = (src.get('proj') or {}).get('w')
    D = d['D'][y]
    for i, wk in enumerate(D['weeks']):
        if wk['w'] == cw:
            new = next(x for x in src['weeks'] if x['w'] == cw)
            # keep the lineups, drop any live scores
            D['weeks'][i] = {'w': cw, 'm': [[m[0], [[f[0], None, '', f[3], None, [[p[0], p[1], None] for p in f[5]]] for f in m[1]]] for m in new['m']]}
    save('data/lnffl_mfl.json', d)
    w = {'year': int(y), 'proj': src.get('proj'), 'rosters': src.get('rosters')}
    w['inj'] = inj if inj is not None else (load('data/raw_watch.json').get('inj') if os.path.exists('data/raw_watch.json') else None)
    save('data/raw_watch.json', w)
    print('lineups-only: week', cw, 'lineups, projections and injuries updated; results untouched')
    sys.exit(0)

scored = lambda ws: sum(1 for w in ws if any(f[1] is not None for m in w['m'] for f in m[1]))
have = scored(d['D'].get(y, {}).get('weeks', []))
if scored(src['weeks']) < have:
    sys.exit(f'refusing to merge: the pull has fewer scored weeks ({scored(src["weeks"])}) than the site already holds ({have})')

D = d['D'].setdefault(y, {'L': 66918})
lg = src['league']
old = D.get('league', {})
D['league'] = {**old, 'name': lg['name'], 'endWeek': lg['endWeek'], 'lastReg': lg['lastReg'] or old.get('lastReg'), 'startWeek': lg['startWeek'],
               'starters': lg['starters'], 'divisions': lg['divisions'], 'conferences': lg['conferences'],
               'franchises': [{k: v for k, v in f.items() if v != '' or k == 'owner'} for f in lg['franchises']]}
D['weeks'] = src['weeks']
D['draft'] = src['draft']
D['brackets'] = {'playoffBracket': [b['meta'] for b in src['brackets'].values()]}
new = 0
used = json.dumps([src['weeks'], src['draft'], src['tx'], src.get('auction')])
for pid, v in src['players'].items():
    if pid not in d['P'] and ('"' + pid + '"' in used or pid + ',' in used or pid + '|' in used):
        d['P'][pid] = v
        new += 1
save('data/lnffl_mfl.json', d)

b = load('data/raw_brackets.json'); b[y] = src['brackets']; save('data/raw_brackets.json', b)
s = load('data/raw_standings.json'); s[y] = src['standings']; save('data/raw_standings.json', s)
t = load('data/raw_transactions.json'); t[y] = src['tx']; save('data/raw_transactions.json', t)
if src.get('auction'):   # [franchise, player, bid, time]: the season's line in raw_auctions.json
    a = load('data/raw_auctions.json')
    line = y + '#' + ';'.join(','.join(r) for r in src['auction'])
    a['auc'] = '\n'.join([x for x in a['auc'].split('\n') if not x.startswith(y + '#')] + [line])
    save('data/raw_auctions.json', a)
done = sum(1 for w in src['weeks'] if any(f[1] is not None for m in w['m'] for f in m[1]))
print(f'merged {y}: {done} weeks with scores, {len(src["tx"])} transactions, {new} new players')

w = {'year': int(y), 'proj': src.get('proj'), 'rosters': src.get('rosters')}
if os.path.exists('data/raw_watch.json'):
    old = load('data/raw_watch.json')
    if inj is None:
        w['inj'] = old.get('inj')
if inj is not None:
    w['inj'] = inj
save('data/raw_watch.json', w)
print('lineup watch:', 'projections for week ' + str(src['proj']['w']) if src.get('proj') else 'no projections', '| injury reports:', len((w.get('inj') or {}).get('reports', {})))
