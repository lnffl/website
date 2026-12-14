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

async function onInit() {
  if (ON.started) return; ON.started = true;
  const cfg = onCfg();
  if (!cfg || !window.supabase?.createClient) { ON.ready = true; ON.readyDone(); onHeader(); return; }
  ON.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } });
  const { data } = await ON.sb.auth.getSession();
  ON.user = data?.session?.user || null;
  await onLoadMember();
  ON.ready = true; ON.readyDone();
  onHeader();
  ON.sb.auth.onAuthStateChange(async (ev, s) => {
    const had = ON.user?.id;
    ON.user = s?.user || null;
    if ((ON.user?.id || null) === (had || null) && ev !== 'SIGNED_OUT') return;
    await onLoadMember();
    if (typeof awReset === 'function') awReset();
    if (ev === 'SIGNED_IN') { const back = localStorage.getItem('lnffl_return') || (/^#(access_token|error|refresh_token)=/.test(location.hash) ? '#home' : null); localStorage.removeItem('lnffl_return'); if (back && back !== location.hash) { location.hash = back; return; } }
    onRerender();
  });
  if (typeof onAfterInit === 'function') onAfterInit();
  onRerender();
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
  if (ON.sentTo) return `<section class="onbox"><h2>Check your email</h2><p>We've sent a sign-in link and a 6-digit code to <b>${esc(ON.sentTo)}</b>. Open the link on this device, or type the code here.</p>
    <form data-on="code"><label>Code <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label> <button type="submit">Sign in</button> <a href="#" data-on="restart">Use a different email</a></form>${msg}</section>`;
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
    const { error } = await ON.sb.auth.verifyOtp({ email: ON.sentTo, token: f.code.value.trim(), type: 'email' });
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
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onInit); else setTimeout(onInit, 0);
