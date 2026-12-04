#!/usr/bin/env node
// Builds satellites.json (the space stations and the brightest satellites) or starlink.json (every Starlink) from
// CelesTrak element sets in TLE format (https://celestrak.org/NORAD/elements/), as compact rows the app reads offline.
// Run: node tools/build_satellites.js bright stations.tle visual.tle > satellites.json
//      node tools/build_satellites.js starlink starlink.tle > starlink.json
// (the "Update satellites" workflow does this every day)
const fs = require('fs'), path = require('path');
const Sat = require(path.join(__dirname, '..', 'sat.js'));
const [kind, ...files] = process.argv.slice(2);
if (!/^(bright|starlink)$/.test(kind || '') || !files.length) { console.error('usage: build_satellites.js bright|starlink file.tle…'); process.exit(1); }
// Standard magnitudes (at 1000 km, half lit) where known; others get 4 (bright list) or 5 (Starlink) in the app.
const STD = { 25544: -1.8, 48274: -0.8, 20580: 2.2, 37820: 1.0 };
// From the stations list, keep the crewed stations only (the rest are small craft and debris).
const STATIONS = new Set([25544, 48274]);
const seen = new Set(), list = [];
for (const f of files) {
  const st = /station/i.test(path.basename(f));
  for (const s of Sat.parseTleText(fs.readFileSync(f, 'utf8'))) {
    if (!s.ok || seen.has(s.id) || (st && !STATIONS.has(s.id))) continue;
    if (Date.now() - s.epoch > 30 * 864e5) continue; // stale orbit
    seen.add(s.id);
    const r = Sat.toRow(s);
    if (STD[s.id] !== undefined) r.push(STD[s.id]);
    list.push(r);
  }
}
if (list.length < (kind === 'starlink' ? 1000 : 20)) { console.error(`only ${list.length} satellites: not writing`); process.exit(1); }
list.sort((a, b) => a[1] - b[1]);
const updated = new Date().toISOString().slice(0, 10);
process.stdout.write('{"updated":"' + updated + '","source":"CelesTrak (celestrak.org)","list":[\n' + list.map((r) => JSON.stringify(r)).join(',\n') + '\n]}\n');
