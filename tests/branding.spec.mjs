import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session, SB_URL } from './helpers/site.mjs';

const ADMIN = { email: 'mark@example.com', name: 'Mark Alston', franchise_id: '0008', role: 'admin' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
function api(branding) {
  return c => {
    if (c.path === '/rest/v1/settings' && c.method === 'GET') {
      if (c.query.key === 'eq.branding') return { json: branding ? [{ key: 'branding', value: branding }] : [] };
      if (c.query.key) return { json: [] };
      return { json: branding ? [{ key: 'branding', value: branding }] : [] };
    }
    if (c.path === '/rest/v1/members' && c.method === 'GET') return { json: c.query.email === 'eq.' + ADMIN.email ? [ADMIN] : [ADMIN] };
    if (c.path.startsWith('/storage/v1/object/branding')) return { json: { Key: 'branding/logo', Id: 'x' } };
    if (c.method !== 'GET') return { status: c.method === 'POST' ? 201 : 204, json: [] };
    return undefined;
  };
}
const asAdmin = { signedIn: session(ADMIN.email, '00000000-0000-0000-0000-0000000000a1') };

test('visitors see the uploaded logo in the header and the favicon in the tab', async () => {
  const p = await openSite({ api: api({ logo: 123, favicon: 456 }) });
  try {
    assert.equal(await p.getAttribute('#logo img', 'src'), `${SB_URL}/storage/v1/object/public/branding/logo?v=123`);
    assert.equal(await p.isVisible('#logo'), true);
    assert.match(await p.getAttribute('body', 'class'), /has-logo/);
    assert.equal(await p.getAttribute('link[rel="icon"]', 'href'), `${SB_URL}/storage/v1/object/public/branding/favicon?v=456`);
    assert.equal(await p.getAttribute('link[rel="apple-touch-icon"]', 'href'), `${SB_URL}/storage/v1/object/public/branding/favicon?v=456`);
  } finally { await p.close2(); }
});

test('with nothing uploaded the header is unchanged and there is no favicon link', async () => {
  const p = await openSite({ api: api(null) });
  try {
    assert.equal(await p.isVisible('#logo'), false);
    assert.doesNotMatch(await p.getAttribute('body', 'class') || '', /has-logo/);
    assert.equal(await p.$('link[rel="icon"]'), null);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('admin uploads a logo: stored as branding/logo, version saved, favicon kept', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: api({ logo: null, favicon: 456 }) });
  try {
    await p.setInputFiles('[data-adm-file="logo"]', { name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await p.click('[data-adm="brandup"][data-img="logo"]'); await p.waitForTimeout(400);
    const up = p.sbCalls.find(c => c.method === 'POST' && c.path === '/storage/v1/object/branding/logo');
    assert.ok(up, 'uploaded to the branding bucket as "logo"');
    assert.equal(up.headers['x-upsert'], 'true');
    const set = p.sbCalls.find(c => c.method === 'POST' && c.path === '/rest/v1/settings');
    const row = [].concat(set.body)[0];
    assert.equal(row.key, 'branding');
    assert.equal(typeof row.value.logo, 'number');
    assert.equal(row.value.favicon, 456);
    assert.match(await p.textContent('#adm-brand-msg'), /Logo updated/);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('admin upload refuses a non-image or an image over 1 MB, without uploading', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: api(null) });
  try {
    await p.setInputFiles('[data-adm-file="favicon"]', { name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
    await p.click('[data-adm="brandup"][data-img="favicon"]'); await p.waitForTimeout(200);
    assert.match(await p.textContent('#adm-brand-msg'), /PNG, JPG or WebP/);
    await p.setInputFiles('[data-adm-file="favicon"]', { name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(1048577) });
    await p.click('[data-adm="brandup"][data-img="favicon"]'); await p.waitForTimeout(200);
    assert.match(await p.textContent('#adm-brand-msg'), /over 1 MB/);
    assert.equal(p.sbCalls.filter(c => c.path.startsWith('/storage/')).length, 0);
  } finally { await p.close2(); }
});

test('admin removes the favicon: file deleted and its version cleared', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: api({ logo: 123, favicon: 456 }) });
  try {
    p.once('dialog', d => d.accept());
    await p.click('[data-adm="brandrm"][data-img="favicon"]'); await p.waitForTimeout(400);
    const del = p.sbCalls.find(c => c.method === 'DELETE' && c.path === '/storage/v1/object/branding');
    assert.deepEqual(del.body, { prefixes: ['favicon'] });
    const row = [].concat(p.sbCalls.find(c => c.method === 'POST' && c.path === '/rest/v1/settings').body)[0];
    assert.deepEqual(row.value, { logo: 123, favicon: null });
  } finally { await p.close2(); }
});
