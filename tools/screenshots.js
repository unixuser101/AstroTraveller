// node tools/screenshots.js <outdir> : serves the app locally and screenshots each view (needs Playwright + Chrome)
const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = require('path').join(__dirname, '..'), out = process.argv[2] || '.';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
}).listen(8765);
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2,
    geolocation: { latitude: 55.10, longitude: -4.45 }, permissions: ['geolocation'] });
  // Fix the clock: 15 Dec 2026, 22:00 UTC
  await ctx.addInitScript(() => { const T = Date.parse('2026-12-15T22:00:00Z'), t0 = Date.now(); const D = Date;
    class FD extends D { constructor(...a) { super(...(a.length ? a : [T + (D.now() - t0)])); } static now() { return T + (D.now() - t0); } }
    globalThis.Date = FD; });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8765/');
  await page.waitForTimeout(2500);
  for (const v of ['S', 'E', 'N', 'W']) { await page.click(`[data-view=${v}]`); await page.waitForTimeout(600); await page.screenshot({ path: `${out}/view-${v}.png` }); }
  await page.click('#infoBtn'); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/tonight.png` });
  console.log((await page.textContent('#infoBody')).slice(0, 1500));
  await page.click('#infoSheet [data-close]'); await page.click('#bortleChip'); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/bortle.png` });
  await page.click('#bortleSheet [data-close]'); await page.click('#layersBtn'); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/layers.png` });
  await page.click('#layersSheet [data-close]'); await page.click('#nightBtn'); await page.click('[data-view=E]'); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/night-E.png` });
  // simulate follow mode with a fake absolute orientation event: facing east, tilted up 40 deg
  await page.click('#nightBtn'); await page.click('#followBtn');
  await page.evaluate(() => { const e = new Event('deviceorientationabsolute'); Object.assign(e, { alpha: 270, beta: 130, gamma: 0, absolute: true }); for (let i = 0; i < 30; i++) dispatchEvent(e); });
  await page.waitForTimeout(500); await page.screenshot({ path: `${out}/follow.png` });
  const sw = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
  console.log('service worker registered:', sw, '\nerrors:', errs);
  await browser.close(); srv.close();
})();
