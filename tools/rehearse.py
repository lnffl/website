"""Rehearses the rest of the season on a throwaway copy: invents the results still to come, feeds them through the real
merge and build, and leaves a finished page to look at. data/ is never touched.
Usage: python -I -X utf8 tools/rehearse.py <stage> <folder>
  semis      the conference finals are played (the better seeds win)
  final      ... and the Larkybowl
  upsets     as final, but every lower seed wins
  newseason  the Larkybowl is over and MFL has next year's league, with nothing in it yet
  draft      ... and its rookie draft has been held
  fixtures   ... and its fixtures are out
  week1      ... and week 1 has been played
Prints "skip" (and builds nothing) while the regular season is still going, when there is nothing to rehearse from."""
import json, os, random, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = ['build.py', 'yahoo.py', 'assemble.py', 'template.html', 'tools/merge2026.py']
arr = lambda x: [] if x is None else x if isinstance(x, list) else [x]
rnd = random.Random(17)


def load(d, p):
    with open(os.path.join(d, 'data', p), encoding='utf-8') as f:
        return json.load(f)


def side(fid, pts, won, squad):
    """a franchise's line in a week, as tools/pull.mjs writes it; pts None = not played yet"""
    ps = [[p, 1 if i < 9 else 0, None if pts is None else str(pts // 9 + (pts % 9 if i == 0 else 0)) if i < 9 else '1'] for i, p in enumerate(squad)]
    return [fid, None if pts is None else str(pts), 'T' if pts is None else 'W' if won else 'L', '0', None if pts is None else str(pts + 10), ps]


def current(d, y):
    """this season as a fresh pull"""
    D = load(d, 'lnffl_mfl.json')['D'][y]
    w = load(d, 'raw_watch.json')
    return {'year': int(y), 'league': D['league'], 'weeks': D['weeks'], 'draft': D['draft'], 'brackets': load(d, 'raw_brackets.json')[y],
            'standings': load(d, 'raw_standings.json')[y], 'tx': load(d, 'raw_transactions.json')[y], 'players': {}, 'proj': w.get('proj'), 'rosters': w.get('rosters')}


def play_playoffs(src, rounds, upsets):
    """plays the bracket games still open, `rounds` weeks of them, filling in the next round as MFL does"""
    br = src['brackets']
    seed = {s['franchise_id']: int(s['seed']) for b in br.values() for r in arr(b['res'].get('playoffRound')) for g in arr(r['playoffGame']) for s in (g['home'], g['away']) if s.get('seed')}
    done = 0
    for week in sorted({int(r['week']) for b in br.values() for r in arr(b['res'].get('playoffRound'))}):
        games = [(bid, g) for bid, b in br.items() for r in arr(b['res'].get('playoffRound')) if int(r['week']) == week for g in arr(r['playoffGame'])]
        if all(g['home'].get('points') for _, g in games):
            continue
        if done == rounds:
            break
        done += 1
        out = []
        for bid, g in games:
            h, a = g['home'], g['away']
            fav, dog = sorted((h, a), key=lambda s: (seed[s['franchise_id']], s['franchise_id']))
            win = dog if upsets else fav
            for s in (h, a):
                s['points'] = str(rnd.randint(115, 140) if s is win else rnd.randint(80, 110))
            out.append(['0', [side(s['franchise_id'], int(s['points']), s is win, src['rosters'][s['franchise_id']]) for s in (a, h)]])
            for b2 in br.values():   # the winner goes into the game that waits for this one
                for r in arr(b2['res'].get('playoffRound')):
                    for n in arr(r['playoffGame']):
                        for s in (n['home'], n['away']):
                            if s.get('winner_of_game') == g['game_id'] and s.get('bracket', bid if b2 is br[bid] else None) == bid and 'franchise_id' not in s:
                                s['franchise_id'] = win['franchise_id']
        src['weeks'][week - 1] = {'w': week, 'm': out}
        nxt = [g for b in br.values() for r in arr(b['res'].get('playoffRound')) if int(r['week']) == week + 1 for g in arr(r['playoffGame'])]
        src['weeks'][week]['m'] = [['0', [side(s['franchise_id'], None, False, []) for s in (g['away'], g['home'])]] for g in nxt]
        src['proj'] = {'w': week + 1, 'p': (src.get('proj') or {}).get('p', {})}


def new_season(old, stage):
    """next year's league on MFL: the same franchises and rosters, nothing played"""
    y = old['year'] + 1
    ids = [f['id'] for f in old['league']['franchises']]
    # MFL hides owner names from signed-out pulls
    lg = {**old['league'], 'franchises': [{**f, 'owner': ''} for f in old['league']['franchises']]}
    src = {**old, 'year': y, 'league': lg, 'draft': [], 'brackets': {}, 'tx': [], 'standings': [[i, '0-0-0', '0-0-0', '', '0-0-0'] for i in ids], 'proj': {'w': 1, 'p': {}},
           'weeks': [{'w': w, 'm': []} for w in range(1, int(lg['endWeek']) + 1)]}
    if stage == 'newseason':
        return src
    src['draft'] = old['draft']
    if stage == 'draft':
        return src
    for wk in range(1, int(lg['lastReg']) + 1):   # last year's fixtures again
        src['weeks'][wk - 1]['m'] = [['1', [side(f[0], None, False, []) for f in m[1]]] for m in old['weeks'][wk - 1]['m']]
    if stage == 'week1':
        rec = {}
        for m in src['weeks'][0]['m']:
            a, b = (f[0] for f in m[1])
            pa, pb = rnd.randint(101, 150), rnd.randint(70, 100)
            m[1] = [side(a, pa, True, old['rosters'][a]), side(b, pb, False, old['rosters'][b])]
            rec[a], rec[b] = '1-0-0', '0-1-0'
        src['standings'] = [[i, '0-0-0', '0-0-0', 'W1' if rec.get(i) == '1-0-0' else 'L1', rec.get(i, '0-0-0')] for i in sorted(ids, key=lambda i: rec.get(i) != '1-0-0')]
        src['proj'] = {'w': 2, 'p': {}}
    return src


def merge(d, src, inj=None):
    p = [os.path.join(d, 'pull.json')]
    if inj is not None:
        p.append(os.path.join(d, 'inj.json'))
    for f, o in zip(p, (src, inj)):
        with open(f, 'w', encoding='utf-8') as h:
            json.dump(o, h)
    run(d, 'tools/merge2026.py', *p)


def run(d, *cmd):
    r = subprocess.run([sys.executable, '-I', '-X', 'utf8', *cmd], cwd=d, capture_output=True, text=True, encoding='utf-8', env={**os.environ, 'LNFFL_SKIP_ODDS': '1'})
    if r.returncode:
        sys.exit(f'{cmd[0]} failed:\n{r.stdout}{r.stderr}')


def main(stage, d):
    os.makedirs(os.path.join(d, 'tools'))
    for f in CODE:
        shutil.copy(os.path.join(ROOT, f), os.path.join(d, f))
    shutil.copytree(os.path.join(ROOT, 'data'), os.path.join(d, 'data'), ignore=shutil.ignore_patterns('pull'))
    y = max(load(d, 'lnffl_mfl.json')['D'])
    src = current(d, y)
    last = int(src['league']['lastReg'])
    if not src['brackets'] or any(f[1] is None for w in src['weeks'][:last] for m in w['m'] for f in m[1]):
        return print('skip')
    play_playoffs(src, 1 if stage == 'semis' else 9, stage == 'upsets')
    merge(d, src)
    if stage in ('newseason', 'draft', 'fixtures', 'week1'):
        merge(d, new_season(src, stage), {'year': int(y) + 1, 'pulled': '', 'reports': {}, 'live': {'week': 1, 'ts': 0, 'p': {}}, 'byes': {}})
    for s in ('build.py', 'yahoo.py', 'assemble.py'):
        run(d, s)
    print(os.path.join(d, 'public', 'index.html'))


if __name__ == '__main__':
    main(*sys.argv[1:3])
