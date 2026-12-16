"""capsync writes import.json: the ledger rows the Admin page's Cap import saves to Supabase."""
import json, os, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_capsync_writes_import_bundle():
    adj = {'salaryAdjustments': {'salaryAdjustment': [
        {'id': '77', 'franchise_id': '0003', 'amount': '20.00', 'timestamp': '1765000000',
         'description': 'Dropped Smith, John BUF WR (Salary: $40.00, Years Left On Contract: 2, Type Contract: Veteran)'},
        {'id': '78', 'franchise_id': '0004', 'amount': '5.00', 'timestamp': '1765000001', 'description': 'something odd'}]}}
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, 'adj.json'); json.dump(adj, open(src, 'w'))
        out = os.path.join(d, 'out')
        subprocess.run([sys.executable, '-I', '-X', 'utf8', 'tools/capsync.py', src, out], cwd=ROOT, check=True, capture_output=True)
        bundle = json.load(open(os.path.join(out, 'import.json')))
    assert [r['id'] for r in bundle['rows']] == ['m1765000000-77']
    assert bundle['rows'][0]['doc']['player'] == 'John Smith'
    assert bundle['rows'][0]['doc']['amount'] == 20.0


def test_suspended_player_with_comma_in_spotrac_name_is_waived():
    """Spotrac writes some names as 'Odell Beckham, Jr.'; MFL's drop text gives 'Beckham, Odell'."""
    adj = {'salaryAdjustments': {'salaryAdjustment': [
        {'id': '5', 'franchise_id': '0008', 'amount': '2.00', 'timestamp': '1760097600',
         'description': 'Dropped Beckham, Odell FA WR (Salary: $8.00, Years Left On Contract: 1, Type Contract: Standard)'}]}}
    spot = [{'date': '2025-10-07', 'type': 'Suspension', 'name': 'Odell Beckham, Jr.', 'pos': 'WR', 'games': 6, 'detail': 'Suspended 6 games'}]
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, 'adj.json'); json.dump(adj, open(src, 'w'))
        sp = os.path.join(d, 'spot.json'); json.dump(spot, open(sp, 'w'))
        out = os.path.join(d, 'out')
        subprocess.run([sys.executable, '-I', '-X', 'utf8', 'tools/capsync.py', src, out, sp], cwd=ROOT, check=True, capture_output=True)
        doc = json.load(open(os.path.join(out, 'import.json')))['rows'][0]['doc']
    assert doc['amount'] == 0
    assert doc['mflAmount'] == 2.0
    assert doc['note'] == 'Suspended 7 Oct 2025, 6 games (Spotrac)'
