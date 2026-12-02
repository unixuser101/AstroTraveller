// Renders background.svg and foreground.svg to 1024 px PNGs with headless Chrome (Playwright). Then run make.sh.
const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  for (const n of ['background', 'foreground']) {
    const svg = fs.readFileSync(`${__dirname}/${n}.svg`, 'utf8');
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await p.screenshot({ path: `${process.argv[2] || '/tmp'}/icon-${n}.png`, omitBackground: true, clip: { x: 0, y: 0, width: 1024, height: 1024 } });
  }
  await b.close();
})();
