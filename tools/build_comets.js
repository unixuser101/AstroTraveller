#!/usr/bin/env node
// Builds comets.json from the Minor Planet Center's comet orbits (CometEls.txt): keeps the comets expected to be
// brighter than magnitude 13 at some point from two weeks ago to a year ahead, so the app has a short, offline list.
// Run: node tools/build_comets.js CometEls.txt > comets.json   (the "Update comets" GitHub workflow does this weekly)
const fs = require('fs'), path = require('path');
global.Astronomy = require(path.join(__dirname, '..', 'vendor', 'astronomy.min.js'));
const Sky = require(path.join(__dirname, '..', 'sky.js'));
const LIMIT = 13, MAX = 80;
const src = fs.readFileSync(process.argv[2] || 'CometEls.txt', 'utf8').split(/\r?\n/);
const now = Date.now(), out = [];
let parsed = 0;
for (const line of src) {
  const c = Sky.parseMpcComet(line);
  if (!c) continue;
  parsed++;
  if (c.H === null || !isFinite(c.H)) continue;
  let best = 99, at = null;
  for (let d = -15; d <= 365; d += 3) {
    const t = new Date(now + d * 864e5);
    try { const v = Sky.cometView(c, t); if (v.mag !== null && v.mag < best) { best = v.mag; at = t; } } catch (e) { /* skip */ }
  }
  if (best <= LIMIT) out.push({ c, best, at });
}
out.sort((a, b) => a.best - b.best);
const r = (x, n) => (x === null ? null : +x.toFixed(n));
const list = out.slice(0, MAX).map(({ c, best, at }) => ({ name: c.name, T: r(c.T, 5), q: r(c.q, 6), e: r(c.e, 6), w: r(c.w, 4), N: r(c.N, 4), i: r(c.i, 4), H: r(c.H, 1), K: r(c.K, 1), peak: r(best, 1), peakAt: at.toISOString().slice(0, 10) }));
process.stdout.write(JSON.stringify({ updated: new Date(now).toISOString().slice(0, 10), source: 'Minor Planet Center, CometEls.txt', list }, null, 0) + '\n');
console.error(`${parsed} comets read, ${list.length} kept (brightest first):`);
for (const x of list.slice(0, 15)) console.error(`  ${x.name}: peak about mag ${x.peak} around ${x.peakAt}`);
if (parsed < 100) { console.error('Too few comets parsed: format changed?'); process.exit(1); }
