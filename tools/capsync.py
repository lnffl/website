"""Turn MFL's salary adjustments export into Cap Penalties ledger rows.
Usage: python3 -I tools/capsync.py <salaryAdjustments.json> <out_dir> [spotrac.json]
With spotrac.json (from tools/spotrac.js, or MFL's player status from tools/capcheck.mjs: entries with their own note) a drop is waived (amount 0, with a note) if the player retired on or before the drop
date, or was serving a suspension on the drop date (from the suspension date for 7 days per game banned, 3 days' grace;
indefinite suspensions count until a later Spotrac entry). Waived drops still go in the ledger and are still cleared from MFL.
Writes <out_dir>/<docId>.json for each drop it can parse (doc id m<timestamp>-<mfl id>) and prints a JSON summary:
{"ok": [{doc, mflId, desc, ...}], "flagged": [{mflId, why, desc}]}
A drop is flagged (never recorded or deleted) if its text can't be parsed, MFL's amount isn't salary x years left / 4,
or Spotrac shows a suspension of unstated length within 120 days before the drop."""
import json, re, sys, os, unicodedata, datetime
src, out = sys.argv[1], sys.argv[2]
SPOT = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else None
os.makedirs(out, exist_ok=True)
adj = (json.load(open(src)).get('salaryAdjustments') or {}).get('salaryAdjustment') or []
adj = adj if isinstance(adj, list) else [adj]
RX = re.compile(r"^Dropped (?P<last>[^,]+), (?P<first>.+?) (?P<nfl>[A-Z]{2,3}) (?P<pos>[A-Za-z]{1,4}) \(Salary: \$(?P<sal>[\d.,]+), Years Left On Contract: (?P<yrs>\d+), Type Contract: (?P<type>[^)]*)\)$")

def norm(n):
    n = unicodedata.normalize('NFKD', n).encode('ascii', 'ignore').decode().lower()
    n = re.sub(r"[.,'`\u2019-]", '', n)
    n = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', n)
    return re.sub(r'\s+', ' ', n).strip()
POSG = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'HB': 'RB', 'WR': 'WR', 'TE': 'TE', 'K': 'PK', 'PK': 'PK'}
def waiver(name, pos, ts):
    """returns a note if the drop should be waived, else None"""
    if not SPOT or pos == 'Def': return None
    day = datetime.datetime.fromtimestamp(ts, datetime.timezone(datetime.timedelta(hours=-5))).date()
    for e in SPOT:
        if norm(e['name']) != norm(name) or POSG.get(e['pos']) != POSG.get(pos, pos): continue
        d = datetime.date.fromisoformat(e['date'])
        lab = f"{d.day} {d.strftime('%b %Y')}"
        if e.get('note') and d <= day and (e['type'] == 'Retirement' or e.get('games') == 'indef'):
            return e['note']
        if e['type'] == 'Retirement' and d <= day:
            return f'Retired {lab} (Spotrac)'
        if e['type'] == 'Suspension' and d <= day:
            g = e.get('games')
            if g is None and day <= d + datetime.timedelta(days=120):
                return 'CHECK: ' + f"Suspended {lab}, length not given (Spotrac)"
            if g == 'indef' or (isinstance(g, int) and day <= d + datetime.timedelta(days=7 * g + 3)):
                return f"Suspended {lab}, {'indefinitely' if g == 'indef' else str(g) + ' games'} (Spotrac)"
    return None
res = {'ok': [], 'flagged': []}
for a in adj:
    d = a.get('description', '')
    m = RX.match(d)
    if not m:
        res['flagged'].append({'mflId': a.get('id'), 'why': 'could not read the description', 'desc': d}); continue
    sal, yrs, amt = float(m['sal'].replace(',', '')), int(m['yrs']), float(a['amount'])
    if abs(sal / 4 * yrs - amt) > 0.005:
        res['flagged'].append({'mflId': a['id'], 'why': f'amount {amt} is not salary {sal} x {yrs} years / 4', 'desc': d}); continue
    doc = {'fid': a['franchise_id'], 'player': f"{m['first']} {m['last']}", 'pos': m['pos'], 'nfl': m['nfl'], 'salary': sal, 'years': yrs,
           'amount': amt, 'ts': int(a['timestamp']), 'src': 'mfl', 'mflId': a['id'], 'contract': m['type']}
    w = waiver(doc['player'], doc['pos'], doc['ts'])
    if w and w.startswith('CHECK: '):
        res['flagged'].append({'mflId': a['id'], 'why': w[7:] + ' - decide whether it was being served', 'desc': d}); continue
    if w:
        doc['mflAmount'] = amt; doc['amount'] = 0; doc['note'] = w
    did = f"m{a['timestamp']}-{a['id']}"
    json.dump(doc, open(os.path.join(out, did + '.json'), 'w'))
    res['ok'].append({'doc': did, 'mflId': a['id'], 'fid': a['franchise_id'], 'player': doc['player'], 'salary': sal, 'years': yrs, 'amount': doc['amount'], 'waived': doc.get('note'), 'desc': d})
# the Admin page's Cap import takes this file: every recordable drop as {id, doc}
json.dump({'rows': [{'id': r['doc'], 'doc': json.load(open(os.path.join(out, r['doc'] + '.json')))} for r in res['ok']]},
          open(os.path.join(out, 'import.json'), 'w'))
print(json.dumps(res, indent=1))
