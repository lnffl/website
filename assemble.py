import json, os, subprocess, shutil
EXTRA = {'oddsHist': 'data/odds_history.json', 'dates': 'data/dates.json', 'rulebook': 'data/rulebook.json', 'cap': 'data/cap.json', 'picks': 'data/picks.json'}


def online():
    """Supabase settings for logins and votes (public values: the project URL and the anon key). Without them the
    site still works, with the members-only features hidden."""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_ANON_KEY')
    return {'supabaseUrl': url, 'supabaseAnonKey': key} if url and key else None


def write():
    d = json.load(open('data/site.json'))
    for k, p in EXTRA.items():
        if os.path.exists(p):
            d[k] = json.load(open(p))
    d['online'] = online()
    s = json.dumps(d, separators=(',', ':')).replace('</', '<\\/')
    t = open('template.html').read()
    page = t.replace('/*DATA*/', s)
    open('lnffl.html', 'w', encoding='utf-8').write(page)
    os.makedirs('public', exist_ok=True)  # what Vercel serves
    open('public/index.html', 'w', encoding='utf-8').write(page)
    # the ids in the Cap Penalties ledger, for the Admin page's "Clear LNFFL drops" bookmark (which runs on MFL's site)
    json.dump({'ids': [r['id'] for r in d.get('cap', {}).get('rows', [])]}, open('public/cap.json', 'w'), separators=(',', ':'))


write()
# save this week's Odds prices (needs node + Playwright; skipped quietly where they aren't available)
if shutil.which('node') and os.path.exists('tools/odds_snapshot.js') and not os.environ.get('LNFFL_SKIP_ODDS'):
    try:
        subprocess.run(['node', 'tools/odds_snapshot.js', 'lnffl.html', EXTRA['oddsHist']], timeout=180, check=False)
        write()
    except Exception as e:
        print('odds snapshot skipped:', e)
