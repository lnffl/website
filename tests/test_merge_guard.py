"""A pull that has fewer scored weeks than the site already holds (an MFL hiccup) must never replace them."""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_merge_refuses_to_lose_scored_weeks():
    d = tempfile.mkdtemp(prefix='lnffl-merge-')
    os.makedirs(os.path.join(d, 'tools'))
    shutil.copy(os.path.join(ROOT, 'tools', 'merge2026.py'), os.path.join(d, 'tools'))
    shutil.copytree(os.path.join(ROOT, 'tests', 'golden', 'input'), os.path.join(d, 'data'))
    mfl = os.path.join(d, 'data', 'lnffl_mfl.json')
    before = open(mfl, encoding='utf-8').read()
    weeks = json.loads(before)['D']['2026']['weeks']
    assert any(f[1] is not None for w in weeks for m in w['m'] for f in m[1]), 'fixture has scored weeks'
    blank = [{'w': w['w'], 'm': [[m[0], [[f[0], None, '', f[3], None, []] for f in m[1]]] for m in w['m']]} for w in weeks]
    src = {'year': 2026, 'league': {'name': 'x', 'endWeek': '17', 'lastReg': '14', 'startWeek': '1', 'starters': {}, 'divisions': {},
           'conferences': {}, 'franchises': []}, 'weeks': blank, 'draft': {}, 'brackets': {}, 'standings': {}, 'tx': [], 'players': {}}
    p = os.path.join(d, 'pull.json'); json.dump(src, open(p, 'w'))
    r = subprocess.run([sys.executable, '-I', '-X', 'utf8', 'tools/merge2026.py', p], cwd=d, capture_output=True, text=True)
    assert r.returncode != 0
    assert 'fewer scored weeks' in r.stderr
    assert open(mfl, encoding='utf-8').read() == before
