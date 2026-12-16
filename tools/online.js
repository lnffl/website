/* ================= ONLINE: SUPABASE SIGN-IN, MEMBERS-ONLY FEATURES ================= */
/* Built into template.html by tools/patch_online.py (safe to re-run). The page only ever holds the public anon key;
   the database's row-level security decides what each visitor can read or write. Without DB.online (no Supabase
   settings at build time) everything here stays switched off and the rest of the site works as before. */
const ON = { sb: null, user: null, member: null, ready: false, msg: '', sentTo: null };
ON.readyP = new Promise(r => { ON.readyDone = r; });
const onCfg = () => (DB.online && DB.online.supabaseUrl && DB.online.supabaseAnonKey) ? DB.online : null;
const onIsMember = () => !!ON.member;
const onIsAdmin = () => ON.member?.role === 'admin';

function onRerender() { const y = scrollY; route(); scrollTo(0, y); onHeader(); }

async function onLoadMember() {
  ON.member = null;
  if (!ON.user) return;
  const { data, error } = await ON.sb.from('members').select('email,name,franchise_id,role').eq('email', (ON.user.email || '').toLowerCase()).maybeSingle();
  if (!error && data) ON.member = data;
}

/* ---------- Logo and favicon: uploaded on the Admin page to the public "branding" bucket. settings.branding holds
   each image's version (upload time), so a new upload shows at once; the last one seen is kept for the next visit ---------- */
const BRAND = { v: {} };
try { BRAND.v = JSON.parse(localStorage.getItem('lnffl_brand')) || {}; } catch {}
const brandUrl = k => `${onCfg().supabaseUrl}/storage/v1/object/public/branding/${k}?v=${BRAND.v[k]}`;
function brandApply() {
  if (!onCfg()) return;
  const logo = document.getElementById('logo');
  if (logo) { logo.innerHTML = BRAND.v.logo ? `<img src="${esc(brandUrl('logo'))}" alt="LNFFL">` : ''; logo.hidden = !BRAND.v.logo; }
  document.body.classList.toggle('has-logo', !!BRAND.v.logo);
  for (const rel of ['icon', 'apple-touch-icon']) {
    let l = document.head.querySelector(`link[rel="${rel}"]`);
    if (!BRAND.v.favicon) { l?.remove(); continue; }
    if (!l) { l = document.createElement('link'); l.rel = rel; document.head.appendChild(l); }
    l.href = brandUrl('favicon');
  }
}
function brandSet(v) {
  BRAND.v = { logo: v?.logo || null, favicon: v?.favicon || null };
  try { localStorage.setItem('lnffl_brand', JSON.stringify(BRAND.v)); } catch {}
  brandApply();
}
async function brandLoad() {
  const { data, error } = await ON.sb.from('settings').select('value').eq('key', 'branding').maybeSingle();
  if (!error) brandSet(data?.value);
}

async function onInit() {
  if (ON.started) return; ON.started = true;
  const cfg = onCfg();
  brandApply();
  if (!cfg || !window.supabase?.createClient) { ON.ready = true; ON.readyDone(); await lwLoad(); onHeader(); return; }
  ON.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } });
  brandLoad();
  const { data } = await ON.sb.auth.getSession();
  ON.user = data?.session?.user || null;
  await onLoadMember();
  ON.ready = true; ON.readyDone();
  await lwLoad();
  onHeader();
  ON.sb.auth.onAuthStateChange(async (ev, s) => {
    const had = ON.user?.id;
    ON.user = s?.user || null;
    if ((ON.user?.id || null) === (had || null) && ev !== 'SIGNED_OUT') return;
    await onLoadMember();
    if (typeof awReset === 'function') awReset();
    lwReset(); await lwLoad();
    if (ev === 'SIGNED_IN') { const back = localStorage.getItem('lnffl_return') || (/^#(access_token|error|refresh_token)=/.test(location.hash) ? '#home' : null); localStorage.removeItem('lnffl_return'); if (back && back !== location.hash) { location.hash = back; return; } }
    onRerender();
  });
  if (typeof onAfterInit === 'function') onAfterInit();
  onRerender();
}

/* ---------- Lineup Watch: admin only until settings.lineup_watch_public_from, then everyone ---------- */
const LWS = { visible: false, started: false };
const lwVisible = () => LWS.visible;
function lwReset() { LWS.started = false; }
async function lwLoad() {
  if (LWS.started) return; LWS.started = true;
  LWS.visible = false;
  if (ON.sb) {
    const { data } = await ON.sb.from('settings').select('key,value').eq('key', 'lineup_watch_public_from').maybeSingle();
    LWS.visible = onIsAdmin() || !!(data?.value && new Date(data.value) <= Date.now());
  }
  document.body.classList.toggle('lw-hidden', !LWS.visible);
  const W = DB.watch;
  if (!LWS.visible || !W?.cw) return;
  const { data: rows } = await ON.sb.from('lineup_push').select('franchise_id,starters,bench,pushed_at').eq('season', W.y).eq('week', W.cw);
  W.lineups = Object.fromEntries((rows || []).map(r => [r.franchise_id, [r.starters || [], r.bench || []]]));
  W.lineupsAt = (rows || []).map(r => r.pushed_at).sort().pop() || null;
  LW = lwBuild();
}

function onHeader() {
  const el = document.getElementById('acct'); if (!el) return;
  if (!onCfg()) { el.innerHTML = ''; return; }
  if (!ON.user) { el.innerHTML = '<a href="#signin">Sign in</a>'; return; }
  const who = ON.member ? esc(ON.member.name) : esc(ON.user.email);
  el.innerHTML = `<span class="who">${who}</span>${onIsAdmin() ? ' · <a href="#admin">Admin</a>' : ''} · <a href="#" data-on="signout">Sign out</a>`;
}

/* the sign-in box, shown on #signin and wherever a members-only feature is asked for while signed out */
function signInPrompt(what) {
  if (!onCfg()) return `<p class="note banner">Sign-in isn't available on this copy of the site.</p>`;
  if (ON.user && !ON.member) return `<p class="note banner">You're signed in as ${esc(ON.user.email)}, but that email isn't on the LNFFL members list. Ask the commissioner to add it. <a href="#" data-on="signout">Sign out</a></p>`;
  const msg = `<p class="note" id="onmsg" role="status">${esc(ON.msg)}</p>`;
  if (ON.sentTo) return `<section class="onbox"><h2>Check your email</h2><p>We've sent a sign-in link and a code to <b>${esc(ON.sentTo)}</b>. Open the link on this device, or type the code here.</p>
    <form data-on="code"><label>Code <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required></label> <button type="submit">Sign in</button> <a href="#" data-on="restart">Use a different email</a></form>${msg}</section>`;
  return `<section class="onbox"><h2>Sign in</h2><p>Sign in to ${esc(what)}. League members only: use the email the commissioner has for you.</p>
    <form data-on="signin"><label>Email <input type="email" name="email" autocomplete="email" required></label> <button type="submit">Email me a sign-in link</button></form>${msg}</section>`;
}

function viewSignIn() {
  if (ON.member) return `<div><h1>Signed in</h1><p class="sub">You're signed in as ${esc(ON.member.name)}. <a href="#awards">Awards voting</a></p></div>`;
  return `<div><h1>Members</h1><p class="sub">Award voting and results are for league members.</p></div>${signInPrompt('vote and see the award results')}`;
}

/* extra routes; returns {html, after} or null */
function onRoute(h) {
  if (h === 'signin') return { html: viewSignIn() };
  if (/^(access_token|error|refresh_token)=/.test(h)) return { html: `<div><h1>Signing you in…</h1></div>` };
  if (typeof onRouteMore === 'function') return onRouteMore(h);
  return null;
}

document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-on]'); if (!f || !ON.sb) return;
  e.preventDefault();
  const btn = f.querySelector('button'); if (btn) btn.disabled = true;
  if (f.dataset.on === 'signin') {
    const email = f.email.value.trim().toLowerCase();
    if (!/^#(signin|access_token)/.test(location.hash)) localStorage.setItem('lnffl_return', location.hash || '#home');
    const { error } = await ON.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) { ON.msg = /member/i.test(error.message) ? error.message : `Couldn't send the email: ${error.message}`; }
    else { ON.sentTo = email; ON.msg = ''; }
    onRerender();
  } else if (f.dataset.on === 'code') {
    const { error } = await ON.sb.auth.verifyOtp({ email: ON.sentTo, token: f.code.value.replace(/\D/g, ''), type: 'email' });
    if (error) { ON.msg = 'That code didn\'t work. Check it, or ask for a new email.'; onRerender(); }
    else { ON.sentTo = null; ON.msg = ''; }
  }
});
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-on="signout"],[data-on="restart"]'); if (!a) return;
  e.preventDefault();
  if (a.dataset.on === 'restart') { ON.sentTo = null; ON.msg = ''; onRerender(); return; }
  if (ON.sb) await ON.sb.auth.signOut();
  ON.user = null; ON.member = null; onRerender();
});
/* ---------- Admin page (#admin): commissioner only; the database refuses these writes from anyone else ---------- */
const ADM = { loaded: false, members: [], seasons: {}, hof: {}, lwFrom: null, msg: {}, capAdded: 0 };
async function admLoad() {
  const [m, s, h, st] = await Promise.all([ON.sb.from('members').select('email,name,franchise_id,role').order('name'),
    ON.sb.from('award_seasons').select('season,closes_at'), ON.sb.from('hof_classes').select('class,closes_at'), ON.sb.from('settings').select('key,value')]);
  ADM.members = m.data || [];
  ADM.seasons = Object.fromEntries((s.data || []).map(r => [String(r.season), r.closes_at]));
  ADM.hof = Object.fromEntries((h.data || []).map(r => [String(r.class), r.closes_at]));
  ADM.lwFrom = (st.data || []).find(r => r.key === 'lineup_watch_public_from')?.value || null;
  if (!st.error) brandSet((st.data || []).find(r => r.key === 'branding')?.value);
  ADM.loaded = true;
}
const admMsg = k => `<p class="note" id="adm-${k}-msg" role="status">${esc(ADM.msg[k] || '')}</p>`;
const admDay = s => s ? String(s).slice(0, 10) : '';
function viewAdmin() {
  if (!ADM.loaded) { admLoad().then(() => { if (location.hash === '#admin') onRerender(); }); return `<div><h1>Admin</h1><p class="note banner">Loading…</p></div>`; }
  const cur = Object.keys(F).filter(f => F[f][CUR]).sort((a, b) => fname(a, CUR).localeCompare(fname(b, CUR)));
  const done = YEARS.filter(y => seasonDone(y)).map(String);
  const unopened = done.filter(y => !(y in ADM.seasons)).reverse();
  const lwPublic = ADM.lwFrom && new Date(ADM.lwFrom) <= Date.now();
  return `<div><h1>Admin</h1><p class="sub">Commissioner tools. Every change here is checked by the database against your admin login.</p></div>
  <section id="adm-members"><h2>Members</h2><p class="note">Only these emails can sign in. Members vote in the awards and see the results.</p>
  ${table([{ h: 'Name', l: 1, v: r => r.name }, { h: 'Email', l: 1, v: r => r.email }, { h: 'Franchise', l: 1, v: r => r.franchise_id ? fname(r.franchise_id, CUR) : '' }, { h: 'Role', l: 1, v: r => r.role },
    { h: '', l: 1, v: r => r.email, f: r => r.email === ON.member?.email ? '' : `<button type="button" data-adm="remove" data-email="${esc(r.email)}">Remove</button>` }], ADM.members, { sort: 0, dir: 1 })}
  <form data-adm="addmember" class="ctrl"><input name="email" type="email" placeholder="Email" required> <input name="name" placeholder="Name" required>
  <select name="franchise_id"><option value="">Franchise</option>${cur.map(f => `<option value="${f}">${esc(fname(f, CUR))}</option>`).join('')}</select>
  <select name="role"><option value="member">Member</option><option value="admin">Admin</option></select> <button type="submit">Add member</button></form>${admMsg('members')}</section>
  <section><h2>Award Voting</h2><p class="note">Voting stays open until the close date (end of that day, UK). Clear a date to reopen.</p>
  ${Object.keys(ADM.seasons).sort().reverse().map(y => `<div class="ctrl"><b>${y}</b> <input type="date" data-adm-close="${y}" value="${admDay(ADM.seasons[y])}"> <button type="button" data-adm="saveclose" data-season="${y}">Save</button> <button type="button" data-adm="clearclose" data-season="${y}">Clear</button> <span class="note">${ADM.seasons[y] ? (new Date(ADM.seasons[y]) > Date.now() ? 'open' : 'closed') : 'open, no close date'}</span></div>`).join('')}
  ${unopened.length ? `<p>${unopened.map(y => `<button type="button" data-adm="openseason" data-season="${y}">Open voting for ${y}</button>`).join(' ')}</p>` : ''}${admMsg('voting')}</section>
  <section><h2>Lineup Watch</h2><p>${lwPublic ? 'Public: everyone sees Lineup Watch.' : `Admin only until ${ADM.lwFrom ? esc(new Date(ADM.lwFrom).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })) : 'further notice'}.`}</p>
  <div class="ctrl"><button type="button" data-adm="lwnow">Make public now</button> <label>Admin only until <input type="date" id="adm-lwdate" value="${admDay(lwPublic ? '' : ADM.lwFrom)}"></label> <button type="button" data-adm="lwuntil">Save</button></div>${admMsg('lw')}
  <h3>Next week's lineups</h3><p class="note">Paste the output of tools/push_lineups.js (run in your logged-in MFL tab).</p>
  <form data-adm="lineups"><textarea rows="4" style="width:100%" required></textarea><button type="submit">Save lineups</button></form>${admMsg('lineups')}</section>
  <section><h2>Cap Sync</h2><p class="note">See tools/CAP_RUNBOOK.md. Paste import.json from capsync.py.</p>
  <form data-adm="capimport"><textarea rows="4" style="width:100%" required></textarea><button type="submit">Import drops</button></form>${admMsg('cap')}
  <form data-adm="capstatus" class="ctrl"><label>Cleared from MFL <input name="cleared" type="number" min="0" value="0" style="width:5em"></label> <input name="note" placeholder="Note (optional)"> <button type="submit">Save status</button> <button type="button" data-adm="capnothing">Checked, nothing new</button></form>${admMsg('capstatus')}</section>
  <section id="adm-brand"><h2>Logo and Favicon</h2><p class="note">PNG, JPG or WebP, up to 1 MB. Logo: transparent background, about 512 pixels tall; it shows in the header, left of the title. Favicon: square, 512 × 512; it shows in browser tabs and bookmarks.</p>
  ${['logo', 'favicon'].map(img => `<div class="ctrl"><b>${img === 'logo' ? 'Logo' : 'Favicon'}</b> ${BRAND.v[img] ? `<img class="admthumb" src="${esc(brandUrl(img))}" alt="">` : '<span class="note">None yet</span>'}
    <input type="file" accept="image/png,image/jpeg,image/webp" data-adm-file="${img}"> <button type="button" data-adm="brandup" data-img="${img}">Upload</button>${BRAND.v[img] ? ` <button type="button" data-adm="brandrm" data-img="${img}">Remove</button>` : ''}</div>`).join('')}${admMsg('brand')}</section>`;
}
function admSay(k, text) { ADM.msg[k] = text; const el = document.getElementById(`adm-${k}-msg`); if (el) el.textContent = text; }
async function admRefresh() { await admLoad(); onRerender(); }
async function admCapStatus(cleared, note) {
  const doc = { checked: Math.floor(Date.now() / 1000), added: ADM.capAdded, cleared, note: note || '' };
  const { error } = await ON.sb.from('cap_status').upsert({ id: 1, doc }, { onConflict: 'id' });
  admSay('capstatus', error ? `Not saved: ${error.message}` : `Status saved: ${doc.added} added, ${cleared} cleared.`);
  if (!error) ADM.capAdded = 0;
}
const capSame = (a, b) => ['player', 'salary', 'years', 'amount'].every(k => String(a?.[k]) === String(b?.[k]) || Number(a?.[k]) === Number(b?.[k]) && a?.[k] != null);
async function admSubmit(f) {
  const k = f.dataset.adm;
  if (k === 'addmember') {
    const row = { email: f.email.value.trim().toLowerCase(), name: f.name.value.trim(), franchise_id: f.franchise_id.value || null, role: f.role.value };
    const { error } = await ON.sb.from('members').insert(row);
    ADM.msg.members = error ? `Not added: ${error.message}` : `${row.name} added. They can now sign in with ${row.email}.`;
    return admRefresh();
  }
  if (k === 'lineups') {
    let d; try { d = JSON.parse(f.querySelector('textarea').value); } catch { return admSay('lineups', 'That isn\'t valid JSON.'); }
    const at = new Date().toISOString();
    const rows = Object.entries(d.lineups || {}).map(([fid, [st, bn]]) => ({ season: +d.season, week: +d.week, franchise_id: fid, starters: st || [], bench: bn || [], pushed_at: at }));
    if (!rows.length || !d.season || !d.week) return admSay('lineups', 'No lineups found in that text.');
    const { error } = await ON.sb.from('lineup_push').upsert(rows, { onConflict: 'season,week,franchise_id' });
    return admSay('lineups', error ? `Not saved: ${error.message}` : `${rows.length} lineups saved for week ${d.week}.`);
  }
  if (k === 'capimport') {
    let d; try { d = JSON.parse(f.querySelector('textarea').value); } catch { return admSay('cap', 'That isn\'t valid JSON.'); }
    const rows = (d.rows || []).filter(r => r && r.id && r.doc);
    if (!rows.length) return admSay('cap', 'No drops found in that text.');
    const { data: have, error: e1 } = await ON.sb.from('cap').select('id,doc').in('id', rows.map(r => r.id));
    if (e1) return admSay('cap', `Couldn't check the ledger: ${e1.message}`);
    const by = Object.fromEntries((have || []).map(r => [r.id, r.doc]));
    const add = rows.filter(r => !(r.id in by)), same = rows.filter(r => r.id in by && capSame(by[r.id], r.doc)), clash = rows.filter(r => r.id in by && !capSame(by[r.id], r.doc));
    if (add.length) { const { error } = await ON.sb.from('cap').insert(add.map(r => ({ id: r.id, doc: r.doc }))); if (error) return admSay('cap', `Not saved: ${error.message}`); }
    ADM.capAdded += add.length;
    return admSay('cap', `${add.length} added, ${same.length} already recorded.${clash.length ? ` Recorded with different values (don't clear these in MFL): ${clash.map(r => r.id).join(', ')}.` : ''} Confirmed: ${[...add, ...same].map(r => r.id).join(', ') || 'none'}.`);
  }
  if (k === 'capstatus') return admCapStatus(+f.cleared.value || 0, f.note.value.trim());
}
async function admBrand(k, img) {
  const name = img === 'logo' ? 'Logo' : 'Favicon';
  if (k === 'brandup') {
    const file = document.querySelector(`[data-adm-file="${img}"]`)?.files?.[0];
    if (!file) return admSay('brand', 'Choose an image first.');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return admSay('brand', 'Use a PNG, JPG or WebP image.');
    if (file.size > 1048576) return admSay('brand', `That image is over 1 MB (${(file.size / 1048576).toFixed(1)} MB). Save it smaller and try again.`);
    const { error } = await ON.sb.storage.from('branding').upload(img, file, { upsert: true, contentType: file.type, cacheControl: '3600' });
    if (error) return admSay('brand', `Not uploaded: ${error.message}`);
  } else {
    if (!confirm(`Remove the ${name.toLowerCase()}?`)) return;
    const { error } = await ON.sb.storage.from('branding').remove([img]);
    if (error) return admSay('brand', `Not removed: ${error.message}`);
  }
  const value = { ...BRAND.v, [img]: k === 'brandup' ? Date.now() : null };
  const { error } = await ON.sb.from('settings').upsert({ key: 'branding', value }, { onConflict: 'key' });
  ADM.msg.brand = error ? `The image was saved but the site wasn't told: ${error.message}` : k === 'brandup' ? `${name} updated. Everyone sees it on their next page load.` : `${name} removed.`;
  if (!error) brandSet(value);
  return admRefresh();
}
async function admClick(b) {
  const k = b.dataset.adm, y = b.dataset.season;
  if (k === 'remove') {
    if (!confirm(`Remove ${b.dataset.email}? They won't be able to sign in or vote.`)) return;
    const { error } = await ON.sb.from('members').delete().eq('email', b.dataset.email);
    ADM.msg.members = error ? `Not removed: ${error.message}` : `${b.dataset.email} removed.`;
    return admRefresh();
  }
  if (k === 'saveclose' || k === 'clearclose') {
    const day = k === 'saveclose' ? document.querySelector(`[data-adm-close="${y}"]`).value : '';
    if (k === 'saveclose' && !day) return admSay('voting', 'Pick a date first.');
    const { error } = await ON.sb.from('award_seasons').update({ closes_at: day ? `${day}T23:59:59+00:00` : null }).eq('season', +y);
    ADM.msg.voting = error ? `Not saved: ${error.message}` : day ? `${y} voting closes at the end of ${day}.` : `${y} voting has no close date.`;
    if (typeof awReset === 'function') awReset();
    return admRefresh();
  }
  if (k === 'openseason') {
    const { error } = await ON.sb.from('award_seasons').insert({ season: +y });
    ADM.msg.voting = error ? `Not opened: ${error.message}` : `Voting for ${y} is open.`;
    if (typeof awReset === 'function') awReset();
    return admRefresh();
  }
  if (k === 'lwnow' || k === 'lwuntil') {
    const day = k === 'lwuntil' ? document.getElementById('adm-lwdate').value : '';
    if (k === 'lwuntil' && !day) return admSay('lw', 'Pick a date first.');
    const value = k === 'lwnow' ? new Date().toISOString() : `${day}T00:00:00+00:00`;
    const { error } = await ON.sb.from('settings').upsert({ key: 'lineup_watch_public_from', value }, { onConflict: 'key' });
    ADM.msg.lw = error ? `Not saved: ${error.message}` : k === 'lwnow' ? 'Lineup Watch is public.' : `Lineup Watch is admin only until ${day}.`;
    lwReset(); await lwLoad();
    return admRefresh();
  }
  if (k === 'brandup' || k === 'brandrm') return admBrand(k, b.dataset.img);
  if (k === 'capnothing') { ADM.capAdded = 0; return admCapStatus(0, 'nothing new'); }
}
document.addEventListener('submit', e => { const f = e.target.closest('form[data-adm]'); if (!f || !onIsAdmin()) return; e.preventDefault(); admSubmit(f); });
document.addEventListener('click', e => { const b = e.target.closest('button[data-adm]'); if (!b || !onIsAdmin()) return; e.preventDefault(); admClick(b); });
function onRouteMore(h) {
  if (h === 'admin') return { html: !ON.ready ? `<div><h1>Admin</h1><p class="note banner">Loading…</p></div>` : onIsAdmin() ? viewAdmin() : notFound() };
  return null;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onInit); else setTimeout(onInit, 0);
