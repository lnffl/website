"""Builds tools/online.js (sign-in and the members-only features) into template.html. Safe to re-run: the block is
replaced between its markers, and each small edit is skipped once applied."""
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
t = open('template.html', encoding='utf-8').read()
js = open('tools/online.js', encoding='utf-8').read()
S, E = '/*ONLINE-START*/', '/*ONLINE-END*/'
block = S + '\n' + js + '\n' + E + '\n'
if S in t:
    t = t[:t.index(S)] + block + t[t.index(E) + len(E) + 1:]
else:
    assert t.count('function routeParts(h) {') == 1
    t = t.replace('function routeParts(h) {', block + 'function routeParts(h) {')

CDN = '<script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js"></script>\n'
CSS = ('.acct{font-size:14px;white-space:nowrap}.acct a{color:inherit;text-decoration:underline}'
       '.onbox{max-width:560px}.onbox form{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}'
       '.onbox input{font:inherit;padding:6px 10px;border:1px solid var(--line,#ccc);border-radius:4px}'
       '.onbox button{font:inherit;padding:6px 12px;cursor:pointer}\n')
DOC = '<!DOCTYPE html>\n<html lang="en-GB">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
EDITS = [
    ('<title>LNFFL Reference</title>', DOC + '<title>LNFFL Reference</title>', '<!DOCTYPE html>'),
    ('\n<header class="mast">', '\n</head>\n<body class="lw-hidden">\n<header class="mast">', '<body class="lw-hidden">'),
    ('<script id="data" type="application/json">', CDN + '<script id="data" type="application/json">', CDN),
    ('  else html=notFound();\n  return { html, after };',
     '  else if ((m = onRoute(h))) ({ html, after } = m);\n  else html=notFound();\n  return { html, after };',
     'else if ((m = onRoute(h)))'),
    ('<div class="search">', '<div class="acct" id="acct"></div>\n  <div class="search">', 'id="acct"'),
    ('</style>\n\n<header class="mast">', CSS + '</style>\n\n<header class="mast">', '.acct{'),
    ('.acct{font-size', '.lw-hidden a[href="#live-watch"]{display:none!important}.acct{font-size', '.lw-hidden a['),
]
for a, b, done in EDITS:
    if done in t:
        continue
    assert t.count(a) == 1, a
    t = t.replace(a, b)
if not t.rstrip().endswith('</html>'):
    t = t.rstrip() + '\n</body>\n</html>\n'
open('template.html', 'w', encoding='utf-8', newline='\n').write(t)
print('online patched')
