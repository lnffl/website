"""Every stat on the site must stay the same through the move: rebuild data/site.json from the committed data and
compare it with the golden copy taken from the original site kit."""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GOLDEN = os.path.join(ROOT, 'tests', 'golden', 'site.golden.json')
# keys allowed to differ: next-week lineups (now private) and the rosters that replace them (Task 3)
IGNORE = {('watch', 'lineups'), ('watch', 'rosters'), ('oddsHist',)}


def build():
    for s in ('build.py', 'yahoo.py'):
        subprocess.run([sys.executable, '-I', '-X', 'utf8', s], cwd=ROOT, check=True, capture_output=True)
    with open(os.path.join(ROOT, 'data', 'site.json'), encoding='utf-8') as f:
        return json.load(f)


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
        golden = json.load(f)
    site = strip(build())
    golden = strip(golden)
    assert sorted(site) == sorted(golden)
    for k in golden:
        assert site[k] == golden[k], f'site data changed: {k}'


def test_no_private_lineups():
    """next week's submitted lineups are private (MFL hides them without a login): never in the public page"""
    site = build()
    assert site['watch'].get('lineups') == {}
    assert site['watch'].get('rosters'), 'public rosters replace them for the Playoff Simulator'
    subprocess.run([sys.executable, '-I', '-X', 'utf8', 'assemble.py'], cwd=ROOT, check=True, capture_output=True)
    with open(os.path.join(ROOT, 'lnffl.html'), encoding='utf-8') as f:
        assert '"lineups":{"' not in f.read()
