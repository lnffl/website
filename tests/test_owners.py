"""MFL only shows owner names to a signed-in user, and the scheduled update pulls signed out, so the current season
arrives with every owner blank. The build must then carry each franchise's owner on from the season before, never
put a coach back from the fill-in list meant for seasons MFL never recorded, and never leave an active coach
looking retired."""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INPUT = os.path.join(ROOT, 'tests', 'golden', 'input')
GOLDEN = os.path.join(ROOT, 'tests', 'golden', 'site.golden.json')


def build_signed_out():
    d = tempfile.mkdtemp(prefix='lnffl-owners-')
    shutil.copy(os.path.join(ROOT, 'build.py'), d)
    shutil.copytree(INPUT, os.path.join(d, 'data'))
    p = os.path.join(d, 'data', 'lnffl_mfl.json')
    with open(p, encoding='utf-8') as f:
        src = json.load(f)
    cur = max(src['D'])
    for fr in src['D'][cur]['league']['franchises']:
        fr['owner'] = ''
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(src, f)
    subprocess.run([sys.executable, '-I', '-X', 'utf8', 'build.py'], cwd=d, check=True, capture_output=True,
                   env={**os.environ, 'LNFFL_SKIP_ODDS': '1'})
    with open(os.path.join(d, 'data', 'site.json'), encoding='utf-8') as f:
        site = json.load(f)
    shutil.rmtree(d, ignore_errors=True)
    return cur, site


def test_signed_out_pull_keeps_every_owner():
    cur, site = build_signed_out()
    with open(GOLDEN, encoding='utf-8') as f:
        golden = json.load(f)
    got = {fid: ys[cur].get('owner') for fid, ys in site['franchises'].items() if cur in ys}
    want = {fid: ys[cur].get('owner') for fid, ys in golden['franchises'].items() if cur in ys}
    assert len(want) == 32
    assert got == want
