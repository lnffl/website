import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session } from './helpers/site.mjs';

/* the paste-into-the-group-chat text (Weekly Recap, Matchup Preview) is the commissioner's: admin only */
const ADMIN = { email: 'mark@example.com', name: 'Mark Alston', franchise_id: '0008', role: 'admin' };
const MEMBER = { email: 'grant@example.com', name: 'Grant Brown', franchise_id: '0002', role: 'member' };
const api = me => c => {
  if (c.path === '/rest/v1/members' && c.method === 'GET') return { json: c.query.email === 'eq.' + me.email ? [me] : [] };
  if (c.path === '/rest/v1/settings' && c.method === 'GET') return { json: [] };
  return c.method === 'GET' ? { json: [] } : undefined;
};
const who = { visitor: {}, member: { signedIn: session(MEMBER.email), api: api(MEMBER) }, admin: { signedIn: session(ADMIN.email, '00000000-0000-0000-0000-0000000000a1'), api: api(ADMIN) } };

for (const [name, opt] of Object.entries(who)) {
  test(`copy tools on Weekly Recap and Matchup Preview: ${name === 'admin' ? 'shown to the admin' : 'hidden from a ' + name}`, async () => {
    for (const [hash, copy, text, keep] of [['live-recap', '#rccopy', '#recaptext', /Top Players/i], ['live-preview', '#pvcopy', '#pvtext', /Preview/i]]) {
      const p = await openSite({ hash, ...opt });
      try {
        await p.waitForTimeout(600);
        const has = !!(await p.$(copy)) && !!(await p.$(text));
        assert.equal(has, name === 'admin', `${hash} copy tools`);
        if (name !== 'admin') assert.doesNotMatch(await p.$eval('#app', e => e.innerText), /For the Group Chat|ready to paste/i);
        assert.match(await p.$eval('#app', e => e.innerText), keep, `${hash} still shows the rest of the page`);
        assert.deepEqual(p.errors, []);
      } finally { await p.close2(); }
    }
  });
}
