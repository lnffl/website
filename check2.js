const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1280,height:900}});
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error' && !/TUNNEL|fonts/.test(m.text())) errs.push(m.text()); });
  await p.goto('file://' + process.cwd() + '/lnffl.html');
  for (const h of ['live','live-sim','live-watch','live-recap','live-onthisday','trophies','team-0010','compare','awards','awards-results','awards-hof','history','history-rules','draft-redo','draft-2019','home','season-2025']) {
    await p.evaluate(h => location.hash = h, h); await p.waitForTimeout(h==='live'?1500:300);
    const t = await p.evaluate(() => document.querySelector('h1')?.textContent + ' | rows=' + document.querySelectorAll('tbody tr').length);
    console.log(h, '->', t);
    await p.screenshot({path: `nf-${h}.png`, fullPage: false});
  }
  await p.evaluate(()=>location.hash='live-recap'); await p.waitForTimeout(300);
  console.log(await p.evaluate(()=>document.getElementById('recaptext')?.value ?? 'recap text: admin only'));
  await p.evaluate(()=>location.hash='compare'); await p.waitForTimeout(300);
  await p.selectOption('#cmy','2025'); await p.waitForTimeout(200);
  await p.evaluate(()=>document.querySelector('[data-cm="c"]').click()); await p.waitForTimeout(300);
  console.log('compare coach rows', await p.evaluate(()=>document.querySelectorAll('#cmpout tbody tr').length));
  await p.setViewportSize({width:390,height:844});
  for (const h of ['live','live-sim','live-watch','trophies','history','compare','awards']) { await p.evaluate(h=>location.hash=h,h); await p.waitForTimeout(h==='live'?1200:300); console.log('mobile', h, await p.evaluate(()=>document.documentElement.scrollWidth)); }
  await p.screenshot({path:'nf-mobile.png'});
  console.log('ERRORS', errs);
  await b.close();
})();
