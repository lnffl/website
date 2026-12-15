"""Every stat on the site must stay the same through the move: build the site from a frozen copy of the input data
(tests/golden/input, as it was in the original site kit) and compare it with the golden site data taken from the kit.
Building from the frozen copy, not data/, keeps this test about the code: the scheduled update changes data/ every run."""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GOLDEN = os.path.join(ROOT, 'tests', 'golden', 'site.golden.json')
INPUT = os.path.join(ROOT, 'tests', 'golden', 'input')
CODE = ['build.py', 'yahoo.py', 'assemble.py', 'template.html']
# keys allowed to differ: next-week lineups (now private), the rosters that replace them (Task 3) and next week's
# pairings for the Matchup Preview (added after the kit was taken)
IGNORE = {('watch', 'lineups'), ('watch', 'rosters'), ('watch', 'pairs'), ('oddsHist',)}
_cache = {}


def build():
    """runs the build in a temporary copy; returns (site data, built page text, folder)"""
    if 'site' in _cache:
        return _cache['site']
    d = tempfile.mkdtemp(prefix='lnffl-golden-')
    for f in CODE:
        shutil.copy(os.path.join(ROOT, f), d)
    shutil.copytree(INPUT, os.path.join(d, 'data'))
    env = {**os.environ, 'LNFFL_SKIP_ODDS': '1'}
    for s in ('build.py', 'yahoo.py', 'assemble.py'):
        subprocess.run([sys.executable, '-I', '-X', 'utf8', s], cwd=d, check=True, capture_output=True, env=env)
    with open(os.path.join(d, 'data', 'site.json'), encoding='utf-8') as f:
        site = json.load(f)
    with open(os.path.join(d, 'lnffl.html'), encoding='utf-8') as f:
        page = f.read()
    _cache['site'] = (site, page, d)
    return _cache['site']


def strip(d):
    d = json.loads(json.dumps(d))
    for path in IGNORE:
        o = d
        for k in path[:-1]:
            o = o.get(k, {}) if isinstance(o, dict) else {}
        if isinstance(o, dict):
            o.pop(path[-1], None)
    return d


def test_site_data_matches_golden():
    with open(GOLDEN, encoding='utf-8') as f:
        golden = strip(json.load(f))
    site = strip(build()[0])
    assert sorted(site) == sorted(golden)
    for k in golden:
        assert site[k] == golden[k], f'site data changed: {k}'


def test_no_private_lineups():
    """next week's submitted lineups are private (MFL hides them without a login): never in the public page"""
    site, page, _ = build()
    assert site['watch'].get('lineups') == {}
    assert site['watch'].get('rosters'), 'public rosters replace them for the Playoff Simulator'
    assert '"lineups":{"' not in page


def test_assemble_writes_the_deploy_folder():
    """Vercel serves public/index.html: the same page as lnffl.html"""
    _, page, d = build()
    with open(os.path.join(d, 'public', 'index.html'), encoding='utf-8') as f:
        assert f.read() == page


def test_watch_pairs_are_next_weeks_matchups():
    """the Matchup Preview reads next week's pairings: [franchise, franchise, regular-season flag], every team once"""
    w = build()[0]['watch']
    pairs = w.get('pairs')
    assert pairs, 'next week has matchups in the input'
    assert all(len(p) == 3 and p[2] in ('0', '1') for p in pairs)
    teams = [f for p in pairs for f in p[:2]]
    assert len(teams) == len(set(teams))
    assert set(teams) <= set(w['rosters'])
