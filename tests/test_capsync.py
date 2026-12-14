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
