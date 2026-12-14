f=open('features.js').read()
t=open('template.html').read()
assert t.count('/* ---------- router ---------- */')==1
t=t.replace('/* ---------- router ---------- */', f+'\n/* ---------- router ---------- */')
t=t.replace("  else if (h==='drafts') {","""  else if ((m=h.match(/^live(?:-([a-z]+))?$/))) { const tb=m[1]||'sim'; html=viewLive(tb); after=()=>liveAfter(tb); }
  else if ((m=h.match(/^history(?:-([a-z]+))?$/))) html=viewHistory(m[1]||'timeline');
  else if ((m=h.match(/^awards(?:-([a-z]+))?$/))) { const tb=m[1]||'vote'; html=viewAwards(tb); after=()=>awardsAfter(tb); }
  else if (h==='trophies') html=viewTrophies();
  else if (h==='compare') { html=viewCompare(); after=compareAfter; }
  else if (h==='draft-redo') html=viewDraftRedo();
  else if (h==='drafts') {""")
old_nav='<a href="#seasons">Seasons</a><a href="#teams">Franchises</a><a href="#coaches">Coaches</a><a href="#players">Players</a><a href="#records">Record Book</a><a href="#factbook">Fact Book</a><a href="#odds">Playoff Odds</a><a href="#insights">Insights</a><a href="#h2h">Head-to-Head</a><a href="#afc-nfc">AFC v NFC</a><a href="#drafts">Drafts</a>'
assert old_nav in t
t=t.replace(old_nav,'<a href="#live">Live</a><a href="#seasons">Seasons</a><a href="#teams">Franchises</a><a href="#coaches">Coaches</a><a href="#players">Players</a><a href="#records">Record Book</a><a href="#factbook">Fact Book</a><a href="#trophies">Trophies</a><a href="#awards">Awards &amp; HoF</a><a href="#insights">Insights</a><a href="#odds">Playoff Odds</a><a href="#compare">Compare</a><a href="#h2h">Head-to-Head</a><a href="#afc-nfc">AFC v NFC</a><a href="#drafts">Drafts</a><a href="#history">History</a>')
a='  <div class="grid2">\n  <section><h2>Franchise Leaders</h2>'
assert t.count(a)==1, 'team'
t=t.replace(a,'  <section><h2>Trophy Cabinet</h2>${cabinetHTML(fid)}</section>\n'+a)
b="  ], picks.map((p,i)=>Object.assign([...p],{ov:i+1})), {sort:2, dir:1})}</section>`:''}"
assert t.count(b)==1, 'draft'
t=t.replace(b,b+"\n  ${redoHTML(y)}")
c="alongside the rookie draft.</p>"
assert t.count(c)==1, 'drafts'
t=t.replace(c,'alongside the rookie draft. <a href="#draft-redo">Draft Redo</a> re-runs every rookie draft with hindsight.</p>')
css=open('tools/features.css').read()
assert t.count('</style>')==1
t=t.replace('</style>',css+'</style>')
open('template.html','w').write(t)
print('patched')
