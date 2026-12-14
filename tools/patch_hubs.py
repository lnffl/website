"""Topic hubs, the grouped menu, the Odds section and the Brackets page. Safe to re-run: the tools/hubs.js block
is replaced between its markers, and each small edit is skipped once applied."""
import os, re, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
t = open('template.html').read()
js = open('tools/hubs.js').read()
S, E = '/*HUBS-START*/', '/*HUBS-END*/'
block = S + '\n' + js + '\n' + E + '\n'
if S in t:
    t = t[:t.index(S)] + block + t[t.index(E) + len(E) + 1:]
else:
    assert t.count('function route() {') == 1
    t = t.replace('function route() {', block + 'function route() {')
EDITS = [
 ("  const h = (location.hash||'#home').slice(1);\n  let html, after;",
  "  let h = (location.hash||'#home').slice(1);\n  if (HUB_REDIRECT[h]) { history.replaceState(null, '', '#' + HUB_REDIRECT[h]); h = HUB_REDIRECT[h]; }\n  RB_SCOPE = null;\n  let html, after;"),
 ("  else html=notFound();\n  $app.innerHTML = html + `",
  "  else if ((m=h.match(/^betting(?:-([a-z]+))?$/))) html=viewBetting(m[1]||'outright');\n"
  "  else if ((m=h.match(/^playoffs-brackets(?:-(\\d{4}))?$/))) html=viewBrackets(m[1]);\n"
  "  else if ((m=h.match(/^rb-([a-z0-9-]+)$/))) { const c = RB.cats.find(c => rbSlug(c) === m[1]); if (c) { RB_SCOPE = [c]; html=viewRecordBook(); after=recordBookAfter; } else html=notFound(); }\n"
  "  else html=notFound();\n  $app.innerHTML = hubWrap(h, html) + `"),
 ("  if (after) after();\n  window.scrollTo(0,0);", "  hubTidy();\n  if (after) after();\n  window.scrollTo(0,0);"),
 ("  const cat = RB_CAT || RB.cats[0];",
  "  const scope = RB_SCOPE || RB.cats.filter(c => !RB_AWAY.includes(c)); const cat = scope.includes(RB_CAT) ? RB_CAT : scope[0]; const single = scope.length === 1;"),
 ("<div><h1>Record Book</h1>", "<div><h1>${single ? esc(({ Playoffs: 'Playoff', Players: 'Player', Lineups: 'Lineup' })[cat] || cat) + ' Records' : 'Record Book'}</h1>"),
 ("\n  <div class=\"grid2\"><section><h2>Most Records Held</h2>", "\n  ${single ? '' : `<div class=\"grid2\"><section><h2>Most Records Held</h2>"),
 ("<section><div class=\"tabs\" role=\"group\" aria-label=\"Category\">${RB.cats.map(c =>", "<section><div class=\"tabs\" role=\"group\" aria-label=\"Category\">${scope.map(c =>"),
 ("${(BR[y]||[]).filter(b=>b.rounds.length).map(b=>`<section>${bracketHTML(b,y)}", "${(brFor(y)||[]).filter(b=>b.rounds.length).map(b=>`<section>${bracketHTML(b,y)}"),
]
for a, b in EDITS:
    if b in t: continue
    if 'function routeParts(h)' in t and a.startswith(("  const h = (location.hash", "  else html=notFound();")): continue
    assert t.count(a) == 1, ('edit not found', a[:70])
    t = t.replace(a, b)
# close the Record Book conditional after the category bar
a = re.search(r"(\$\{scope\.map\(c => `<button type=\"button\" data-rbcat=.*?\.join\(''\)\}</div></section>)(`\})?(\n  <div class=\"grid3\">)", t)
assert a, 'rb bar'
if not a.group(2):
    t = t[:a.end(1)] + '`}' + t[a.end(1):]
# menu grouping comes from the hubs
m = re.search(r"const NAVGRP = h => .*?: '';\n", t, re.S)
if m: t = t[:m.start()] + "const NAVGRP = h => hubGroup(h);\n" + t[m.end():]

# ---- Record Book additions (tools/rb_extra.js) ----
RBX_S, RBX_E = '  /*RB-EXTRA', '/*RB-EXTRA-END*/\n'
rbx = open('tools/rb_extra.js').read()
if RBX_S in t:
    t = t[:t.index(RBX_S)] + rbx + t[t.index(RBX_E) + len(RBX_E):]
else:
    anchor = '  /* holders: #1 in each record (default direction) */'
    assert t.count(anchor) == 1, 'rb anchor'
    t = t.replace(anchor, rbx + anchor)
EDITS2 = [
 ("high: above === 0, low: below === 0,", "high: above === 0 ? 1 / scores.filter(v => v === s).length : 0, low: below === 0,"),
 ("high: ws.filter(x => x.high).length,", "high: ws.reduce((t, x) => t + (x.high || 0), 0),"),
 ("sk('Win Streak', regGL, x => x.m > 0, 'games'); sk('Loss Streak', regGL, x => x.m < 0, 'games');", "sk('Win Streak (Multi-Season)', regGL, x => x.m > 0, 'games'); sk('Loss Streak (Multi-Season)', regGL, x => x.m < 0, 'games');"),
 ("return { R, milestones, cats: [L, PO, S, M, RO, DR, ST], SEAS, coachSeas };", "return { R, milestones, cats: [L, PO, S, 'Splits', M, RO, DR, ST], SEAS, coachSeas };"),
 ("  const body = tab === 'recap' ? viewRecap()", "  const body = tab === 'dates' ? viewDates() : tab === 'recap' ? viewRecap()"),
]
for a, b in EDITS2:
    if b in t: continue
    assert t.count(a) == 1, ('edit2 not found', a[:60])
    t = t.replace(a, b)

# ---- router: split the route chain into routeParts(h) so a tab can combine several pages ----
if 'function routeParts(h)' not in t:
    a = "  if (HUB_REDIRECT[h]) { history.replaceState(null, '', '#' + HUB_REDIRECT[h]); h = HUB_REDIRECT[h]; }\n  RB_SCOPE = null;\n  let html, after;\n"
    i0 = t.index(a); c0 = i0 + len(a); c1 = t.index("  else html=notFound();\n", c0) + len("  else html=notFound();\n")
    chain = t[c0:c1]
    extra = ("  else if (h==='milestones') { html=viewMilestones(); after=milestonesAfter; }\n"
             "  else if ((m=h.match(/^future(?:-(\\d{4}))?$/))) html=viewFuture(m[1]);\n"
             "  else if (h==='calendar') { html=viewCalendar(); after=calendarAfter; }\n")
    chain = chain.replace("  else html=notFound();\n", extra + "  else html=notFound();\n")
    newroute = ("  let n = 0; while (HUB_REDIRECT[h] && n++ < 5) h = HUB_REDIRECT[h];\n"
                "  if ('#' + h !== (location.hash || '#home')) history.replaceState(null, '', '#' + h);\n"
                "  RB_SCOPE = null;\n  let html, after;\n"
                "  if (COMPOSE[h]) { const ps = COMPOSE[h].map(routeParts); html = ps.map(p => `<div class=\"part\">${p.html}</div>`).join(''); const fs = [...new Set(ps.map(p => p.after).filter(Boolean))]; after = () => fs.forEach(f => f()); }\n"
                "  else ({ html, after } = routeParts(h));\n")
    t = t[:i0] + newroute + t[c1:]
    rp = "function routeParts(h) {\n  let html, after;\n" + chain + "  return { html, after };\n}\n"
    t = t.replace("function route() {", rp + "function route() {", 1)
open('template.html', 'w').write(t)
print('hubs patched')
