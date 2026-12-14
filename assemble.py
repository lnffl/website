import json, os, subprocess, shutil
EXTRA = {'oddsHist': 'data/odds_history.json', 'dates': 'data/dates.json', 'rulebook': 'data/rulebook.json'}


def write():
    d = json.load(open('data/site.json'))
    for k, p in EXTRA.items():
        if os.path.exists(p):
            d[k] = json.load(open(p))
    s = json.dumps(d, separators=(',', ':')).replace('</', '<\\/')
    t = open('template.html').read()
    open('lnffl.html', 'w').write(t.replace('/*DATA*/', s))


write()
# save this week's Odds prices (needs node + Playwright; skipped quietly where they aren't available)
if shutil.which('node') and os.path.exists('tools/odds_snapshot.js'):
    try:
        subprocess.run(['node', 'tools/odds_snapshot.js', 'lnffl.html', EXTRA['oddsHist']], timeout=180, check=False)
        write()
    except Exception as e:
        print('odds snapshot skipped:', e)
