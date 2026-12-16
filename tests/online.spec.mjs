import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session } from './helpers/site.mjs';

const memberRow = (email, role = 'member') => ({ email, name: role === 'admin' ? 'Mark Alston' : 'Grant Brown', franchise_id: '0002', role });
const membersApi = row => c => c.path === '/rest/v1/members' && c.method === 'GET' ? { json: row ? [row] : [] } : undefined;

test('signed out: header offers "Sign in" and #signin shows the email form', async () => {
  const p = await openSite({ hash: 'signin' });
  try {
    assert.equal(await p.textContent('#acct a[href="#signin"]'), 'Sign in');
    assert.ok(await p.isVisible('form[data-on="signin"] input[type=email]'));
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('sending the form asks Supabase for a sign-in email', async () => {
  const p = await openSite({ hash: 'signin', api: c => c.path === '/auth/v1/otp' ? { json: {} } : undefined });
  try {
    await p.fill('form[data-on="signin"] input[type=email]', 'Grant@Example.com');
    await p.click('form[data-on="signin"] button');
    await p.waitForTimeout(300);
    const otp = p.sbCalls.find(c => c.path === '/auth/v1/otp');
    assert.equal(otp?.body?.email, 'grant@example.com');
    assert.ok(await p.isVisible('form[data-on="code"] input[name=code]'), 'then asks for the 6-digit code');
  } finally { await p.close2(); }
});

test('the emailed code is sent to Supabase whole, whether Supabase sends 6 or 8 digits', async () => {
  for (const code of ['12345678', '123456']) {
    const p = await openSite({ hash: 'signin', api: c => c.path === '/auth/v1/otp' ? { json: {} } : c.path === '/auth/v1/verify' ? { status: 403, json: { code: 403, msg: 'expired' } } : undefined });
    try {
      await p.fill('form[data-on="signin"] input[type=email]', 'grant@example.com');
      await p.click('form[data-on="signin"] button'); await p.waitForTimeout(300);
      assert.doesNotMatch(await p.textContent('.onbox'), /6-digit/);
      await p.locator('form[data-on="code"] input[name=code]').pressSequentially(` ${code} `);
      await p.click('form[data-on="code"] button'); await p.waitForTimeout(300);
      assert.equal(p.sbCalls.find(c => c.path === '/auth/v1/verify')?.body?.token, code);
    } finally { await p.close2(); }
  }
});

test('an email not on the members list gets the hook\'s message', async () => {
  const p = await openSite({ hash: 'signin', api: c => c.path === '/auth/v1/otp' ? { status: 403, json: { code: 403, msg: "This email isn't on the LNFFL members list. Ask the commissioner." } } : undefined });
  try {
    await p.fill('form[data-on="signin"] input[type=email]', 'stranger@example.com');
    await p.click('form[data-on="signin"] button');
    await p.waitForTimeout(300);
    assert.match(await p.textContent('#onmsg'), /members list/);
  } finally { await p.close2(); }
});

test('signed in member: header shows their name and Sign out; no Admin link', async () => {
  const p = await openSite({ signedIn: session('grant@example.com'), api: membersApi(memberRow('grant@example.com')) });
  try {
    assert.match(await p.textContent('#acct'), /Grant Brown/);
    assert.ok(await p.isVisible('#acct [data-on="signout"]'));
    assert.equal(await p.$('#acct a[href="#admin"]'), null);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('signed in admin gets an Admin link', async () => {
  const p = await openSite({ signedIn: session('mark@example.com'), api: membersApi(memberRow('mark@example.com', 'admin')) });
  try { assert.ok(await p.isVisible('#acct a[href="#admin"]')); } finally { await p.close2(); }
});

test('signed in but not on the members list: told so', async () => {
  const p = await openSite({ hash: 'signin', signedIn: session('x@example.com'), api: membersApi(null) });
  try { assert.match(await p.textContent('#app'), /isn't on the LNFFL members list/); } finally { await p.close2(); }
});
