"""Merge the scraped Yahoo 2009 lineups into site.json as player weeks (run after build.py)."""
import json, re, unicodedata, collections

site = json.load(open('data/site.json'))
y = json.load(open('data/yahoo2009.json'))

# Yahoo team id -> MFL 2009 franchise id (then mapped to the franchise slot by build.py's links)
YT = {'1': '0001', '3': '0004', '4': '0003', '5': '0008', '6': '0009', '7': '0006', '8': '0010',
      '9': '0005', '10': '0002', '12': '0007'}
SLOT2009 = {'0001': '0004', '0002': '0008', '0003': '0003', '0004': '0005', '0005': '0007',
            '0006': '0002', '0007': '0014', '0008': '0010', '0009': 'H001', '0010': 'H002'}


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?', '', s)
    return re.sub(r'[^a-z]', '', s)


P = site['players']
by_name = collections.defaultdict(list)
by_def = {}
for pid, (name, pos, team) in P.items():
    if ', ' in name:
        last, first = name.split(', ', 1)
        full = f'{first} {last}'
    else:
        full = name
    if pos == 'Def':
        by_def[norm(name.split(', ')[0])] = pid  # nickname, e.g. "Giants"
    by_name[norm(full)].append((pid, pos))

POSMAP = {'K': 'PK', 'DEF': 'Def'}
new_players = {}
unmatched = set()
rows = []
for tid, w, slot, ypid, name, info, pts in y['rows']:
    if not name or name.lower() in ('(empty)', 'empty'):
        continue
    fid = SLOT2009[YT[tid]]
    started = 0 if slot in ('BN', 'IR') else 1
    pts = 0 if pts in ('–', '-', '') else float(pts)
    pts = int(pts) if pts == int(pts) else pts
    if name.endswith(' - DEF') or slot == 'DEF':
        pid = by_def.get(norm(name.replace(' - DEF', '')))
    else:
        cands = by_name.get(norm(name), [])
        want = POSMAP.get(slot, slot)
        pick = [c for c in cands if c[1] == want] or cands
        pid = pick[0][0] if pick else None
    if not pid:
        pid = f'Y{ypid}'
        unmatched.add(name)
        new_players[pid] = [name, POSMAP.get(slot, slot) if slot not in ('BN', 'IR', 'W/R/T') else '', '']
    rows.append([pid, 2009, int(w), fid, pts, started])

# Yahoo-only players: take the position from the lineup slots they started in
slotpos = collections.defaultdict(collections.Counter)
for tid, w, slot, ypid, name, info, pts in y['rows']:
    if ypid and slot in ('QB', 'RB', 'WR', 'TE', 'K'):
        slotpos[f'Y{ypid}'][POSMAP.get(slot, slot)] += 1
for pid in new_players:
    if slotpos[pid]:
        new_players[pid][1] = slotpos[pid].most_common(1)[0][0]

KNOWN = {"Le'Ron McClain": 'RB', 'Sammy Morris': 'RB', 'Austin Collie': 'WR', 'Muhsin Muhammad': 'WR',
         'Jerome Harrison': 'RB', 'Jermichael Finley': 'TE', 'Derrick Ward': 'RB', 'Josh Morgan': 'WR',
         'Larry Johnson': 'RB', 'Felix Jones': 'RB', 'Rashard Mendenhall': 'RB', 'Deion Branch': 'WR',
         'David Garrard': 'QB', 'Dustin Keller': 'TE', 'Antonio Bryant': 'WR', 'Chad Pennington': 'QB',
         'Davone Bess': 'WR', 'Kevin Smith': 'RB', 'Willie Parker': 'RB', 'Brett Favre': 'QB', 'Chris Henry': 'WR',
         'Beanie Wells': 'RB', 'Jamal Lewis': 'RB', 'Jeremy Shockey': 'TE', 'Michael Jenkins': 'WR',
         'Mark Clayton': 'WR', 'Justin Fargas': 'RB', 'Leon Washington': 'RB', 'T.J. Duckett': 'RB',
         'Mohamed Massaquoi': 'WR', 'Kevin Boss': 'TE', 'Robert Meachem': 'WR'}
for pid, v in new_players.items():
    if not v[1]:
        v[1] = KNOWN.get(v[0], '')

# drop any earlier 2009 rows, then add
site['pweeks'] = [r for r in site['pweeks'] if r[1] != 2009] + rows
site['players'].update(new_players)

# 2009 draft from Yahoo
YTEAM = {"God's Cuntry Packers": '1', 'Ashgill Hurricanes': '3', 'The Wild Turkeys': '4', 'Larkyderry Minghawks': '5',
         'The Purple Helmets': '6', 'Lager Louts': '7', 'Slick Quick Vick': '8', 'Stonehouse Seagulls': '9',
         'Geedsters': '10', "Jay Cuntler's": '12'}
yid2pid = {}
for (tid, w, slot, ypid, name, info, pts), r in zip([r for r in y['rows'] if r[4] and r[4].lower() not in ('(empty)', 'empty')], rows):
    yid2pid[ypid or name] = r[0]
draft = []
for line in open('data/yahoo2009_draft.txt').read().strip().splitlines():
    rd, pk, name, team, ypid = line.split('|')
    if not ypid:  # team defense
        pid = yid2pid.get(name + ' - DEF') or by_def.get(norm(name))
    else:
        pid = yid2pid.get(ypid)
        if not pid:
            cands = by_name.get(norm(name), [])
            pid = cands[0][0] if cands else f'Y{ypid}'
            if pid.startswith('Y'):
                site['players'][pid] = [name, {'Chester Taylor': 'RB', 'Garrett Hartley': 'PK'}.get(name, ''), '']
    if not pid:
        pid = f'YD{name}'
        site['players'][pid] = [name + ' D/ST', 'Def', '']
    draft.append([int(rd), int(pk.rstrip('.')), SLOT2009[YT[YTEAM[team]]], pid])
site['drafts']['2009'] = draft

# 2009 transactions from Yahoo (adds, drops, waiver claims; no trades were made)
import datetime, zoneinfo
LON = zoneinfo.ZoneInfo('Europe/London')
def ypid_to_pid(ypid, name, pos):
    if not ypid:
        return yid2pid.get(name + ' - DEF') or by_def.get(norm(name)) or f'YD{name}'
    pid = yid2pid.get(ypid)
    if pid:
        return pid
    cands = by_name.get(norm(name), [])
    want = POSMAP.get(pos, pos)
    pick = [c for c in cands if c[1] == want] or cands
    if pick:
        return pick[0][0]
    pid = f'Y{ypid}'
    site['players'].setdefault(pid, [name, want, ''])
    return pid
tx = []
for line in open('data/yahoo2009_tx.txt').read().strip().splitlines():
    icons, tid, when, body = line.split('|')
    ts = int(datetime.datetime.strptime(when + ' 2009', '%b %d, %I:%M %p %Y').replace(tzinfo=LON).timestamp())
    fid = SLOT2009[YT[tid]]
    add, drop, waiver = [], [], False
    for p in body.split('^'):
        ypid, name, info, how = p.split('~')
        pos = info.split(' - ')[-1]
        pid = ypid_to_pid(ypid, name, pos)
        if pid.startswith('YD') and pid not in site['players']:
            site['players'][pid] = [name + ' D/ST', 'Def', '']
        (drop if 'Waivers' in how else add).append(pid)
        waiver |= how.strip() == 'Waiver'
    tx.append(['W' if waiver else 'F', str(ts), fid, ','.join(add) + (',' if add else '') + '|' + ','.join(drop) + (',' if drop else '')])
site['transactions']['2009'] = tx

# team names as Yahoo spells them (the MFL import had two typos)
for fid, nm in {'0003': 'The Wild Turkeys', '0014': "Jay Cuntler's"}.items():
    site['franchises'][fid]['2009']['name'] = nm
print('2009 transactions', len(tx))

# 2009 Yahoo lineup: QB, 2 RB, 3 WR, TE, W/R/T flex, K, DEF (10 starters, 7 bench)
site['seasons']['2009']['settings'].update({'starters': 10, 'pos': [['QB', '1'], ['RB', '2-3'], ['WR', '3-4'], ['TE', '1-2'], ['PK', '1'], ['Def', '1']]})
print('draft picks', len(draft), 'unnamed', [d for d in draft if d[3] not in site['players']])

# check lineup totals against the MFL-imported scores
tot = collections.defaultdict(float)
for pid, yr, w, fid, pts, st in rows:
    if st:
        tot[(w, fid)] += pts
bad = []
for g in site['games']:
    if g[0] != 2009:
        continue
    for fid, sc in ((g[2], g[3]), (g[4], g[5])):
        if abs(tot[(g[1], fid)] - sc) > 0.5:
            bad.append((g[1], fid, tot[(g[1], fid)], sc))
json.dump(site, open('data/site.json', 'w'), separators=(',', ':'))
print('rows', len(rows), 'unmatched', len(unmatched), sorted(unmatched)[:40])
print('score mismatches', len(bad), bad[:20])
