#!/usr/bin/env node
// Builds asteroids.json from JPL Small-Body Database queries (sbdb_query.api, JSON): the dwarf planets, the asteroids
// expected to be brighter than magnitude 12 at some point from two weeks ago to a year ahead, and near-Earth asteroids
// that pass close enough to reach magnitude 15, so the app has a short offline list of minor planets.
// Run: node tools/build_asteroids.js bright.json neo.json > asteroids.json   (the "Update asteroids" workflow does this weekly)
const fs = require('fs'), path = require('path');
global.Astronomy = require(path.join(__dirname, '..', 'vendor', 'astronomy.min.js'));
const Sky = require(path.join(__dirname, '..', 'sky.js'));
const LIMIT = 12, NEO_LIMIT = 15, MAX = 150, MAX_NEO = 25;
// The IAU's dwarf planets, kept whatever their brightness (SBDB primary designations)
const DWARF = { 1: 'Ceres', 134340: 'Pluto', 136108: 'Haumea', 136199: 'Eris', 136472: 'Makemake' };
// Sizes (km) where the database has none: Pluto and Eris from New Horizons and occultations, Haumea's mean, Makemake
const SIZE = { 134340: 2377, 136199: 2326, 136108: 1560, 136472: 1430 };
const CLASS = { MBA: 'main belt', IMB: 'inner main belt', OMB: 'outer main belt', MCA: 'Mars-crosser', APO: 'near-Earth (Apollo)', ATE: 'near-Earth (Aten)',
  AMO: 'near-Earth (Amor)', IEO: 'near-Earth (Atira)', TJN: 'Jupiter trojan', CEN: 'centaur', TNO: 'trans-Neptunian', AST: 'asteroid', HYA: 'hyperbolic' };

const rows = new Map();
for (const file of process.argv.slice(2)) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!j.fields || !j.data) throw new Error(`${file}: no fields/data (${JSON.stringify(j).slice(0, 200)})`);
  for (const d of j.data) { const o = {}; j.fields.forEach((f, k) => { o[f] = d[k]; }); rows.set(o.pdes, o); }
}
const now = Date.now(), days = [];
for (let d = -15; d <= 365; d++) { const t = new Date(now + d * 864e5), e = Astronomy.HelioVector('Earth', t); days.push({ t, E: [e.x, e.y, e.z] }); }

const num = (x) => (x === null || x === undefined || x === '' ? null : +x);
const out = [];
for (const o of rows.values()) {
  const a = num(o.a), e = num(o.e), H = num(o.H);
  if (!(a > 0 && e >= 0 && e < 1 && isFinite(H))) continue;
  const m = Object.assign(Sky.asteroidElements(a, e, num(o.i), num(o.om), num(o.w), num(o.ma), num(o.epoch)), { H, G: num(o.G) });
  if (/^\d+$/.test(o.pdes)) m.num = +o.pdes;
  const neo = o.neo === 'Y', dwarf = DWARF[o.pdes] !== undefined;
  let best = 99, at = null;
  const step = neo ? 1 : 3;
  for (let k = 0; k < days.length; k += step) {
    const v = Sky.asteroidView(m, days[k].t, days[k].E);
    if (v.mag !== null && v.mag < best) { best = v.mag; at = days[k].t; }
  }
  if (!(dwarf || best <= (neo ? NEO_LIMIT : LIMIT))) continue;
  const full = String(o.full_name || '').trim(), fm = full.match(/^(\d+)\s+(.*?)\s*(?:\(([^)]+)\))?$/);
  const n = fm ? +fm[1] : null, nm = o.name || (fm && fm[2] && !/^\d{4}\s/.test(fm[2]) ? fm[2] : null);
  const desig = n ? (fm[3] || null) : full.replace(/[()]/g, '').trim();
  out.push({ o, m, best, at, neo, dwarf, n, nm, desig });
}
out.sort((x, y) => x.best - y.best);
const keep = [...out.filter((x) => x.dwarf), ...out.filter((x) => !x.dwarf && !x.neo).slice(0, MAX), ...out.filter((x) => !x.dwarf && x.neo).slice(0, MAX_NEO)];
keep.sort((x, y) => x.best - y.best);
const r = (x, k) => (x === null || !isFinite(x) ? null : +x.toFixed(k));
const list = keep.map(({ o, m, best, at, neo, dwarf, n, nm, desig }) => {
  const x = { name: n ? (nm ? `${n} ${nm}` : `(${n}) ${desig}`) : desig, short: nm || desig, num: n, desig, kind: dwarf ? 'dwarf' : neo ? 'neo' : 'asteroid',
    cls: CLASS[o.class] || o.class || null, q: r(m.q, 7), e: r(m.e, 7), w: r(m.w, 5), N: r(m.N, 5), i: r(m.i, 5), T: r(m.T, 5), H: r(m.H, 2), G: r(m.G, 2),
    diam: r(num(o.diameter) || SIZE[o.pdes] || null, 1), peak: r(best, 1), peakAt: at.toISOString().slice(0, 10) };
  if (o.pha === 'Y') x.pha = true;
  for (const k of Object.keys(x)) if (x[k] === null) delete x[k];
  return x;
});
process.stdout.write(JSON.stringify({ updated: new Date(now).toISOString().slice(0, 10), source: 'JPL Small-Body Database (NASA/JPL-Caltech), sbdb_query.api', list }) + '\n');
console.error(`${rows.size} objects read, ${list.length} kept (brightest first):`);
for (const x of list.slice(0, 20)) console.error(`  ${x.name} [${x.kind}]: peak about mag ${x.peak} around ${x.peakAt}`);
for (const x of list.filter((y) => y.kind !== 'asteroid')) console.error(`  ${x.kind}: ${x.name} peak ${x.peak} ${x.peakAt}`);
if (rows.size < 500 || !list.some((x) => x.num === 4)) { console.error('Too few asteroids read, or no Vesta: format changed?'); process.exit(1); }
