// Run: node test/sky.test.js
const assert = require('assert');
const path = require('path');
global.Astronomy = require(path.join(__dirname, '..', 'vendor', 'astronomy.min.js'));
const S = require(path.join(__dirname, '..', 'sky.js'));
const DATA = require(path.join(__dirname, '..', 'data.js'));
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const angSep = (a, b) => Math.acos(Math.min(1, S.dot(a, b))) * S.R2D;

const date = new Date('2026-12-15T22:00:00Z'), lat = 51.48, lon = 0.0; // Greenwich

ok('EQJ->ENU matrix: Polaris sits near the pole at altitude ~ latitude, azimuth ~ 0', () => {
  const m = S.eqjToEnu(date, lat, lon, 0);
  const p = S.enuToAzAlt(S.mulMV(m, S.raDecToVec(37.95, 89.264)));
  near(p.alt, lat, 0.8, 'Polaris alt'); assert(p.az < 1.5 || p.az > 358.5, 'Polaris az ' + p.az);
});

ok('EQJ->ENU agrees with Astronomy.Horizon for Sirius', () => {
  const m = S.eqjToEnu(date, lat, lon, 0);
  const v = S.mulMV(m, S.raDecToVec(101.287, -16.716));
  const obs = new Astronomy.Observer(lat, lon, 0);
  const eq = Astronomy.Equator('Sun', date, obs, true, true); // just to touch the API
  const st = Astronomy.DefineStar('Star1', 101.287 / 15, -16.716, 1000);
  const e = Astronomy.Equator('Star1', date, obs, true, true);
  const h = Astronomy.Horizon(date, obs, e.ra, e.dec, null);
  const p = S.enuToAzAlt(v);
  near(p.alt, h.altitude, 0.05, 'alt'); near(p.az, h.azimuth, 0.05, 'az');
});

ok('cameraLookAt: centre projects to 0,0; east is right of north view', () => {
  const cam = S.cameraLookAt(0, 30);
  const c = S.project(S.azAltToEnu(0, 30), cam); near(c.x, 0, 1e-9, 'x'); near(c.y, 0, 1e-9, 'y');
  assert(S.project(S.azAltToEnu(20, 30), cam).x > 0, 'east should be right');
  assert(S.project(S.azAltToEnu(0, 50), cam).y > 0, 'higher should be up');
});

ok('project/unproject round trip', () => {
  const cam = S.cameraLookAt(123, 40);
  for (const [az, alt] of [[100, 10], [150, 70], [123, 40], [60, 5]]) {
    const v = S.azAltToEnu(az, alt), p = S.project(v, cam), w = S.unproject(p.x, p.y, cam);
    near(angSep(v, w), 0, 1e-4, 'round trip');
  }
});

ok('device orientation: phone upright facing north looks north at horizon', () => {
  // beta=90: phone upright, screen facing the user, back camera facing north
  const cam = S.cameraFromOrientation(0, 90, 0, 0);
  const p = S.enuToAzAlt(cam.f); near(p.alt, 0, 1e-6, 'alt'); near(Math.min(p.az, 360 - p.az), 0, 1e-6, 'az');
  near(cam.u[2], 1, 1e-6, 'top edge points up'); near(cam.r[0], 1, 1e-6, 'right edge points east');
});

ok('device orientation: alpha=90 (turned left) faces west; heading correction rotates clockwise', () => {
  near(S.enuToAzAlt(S.cameraFromOrientation(90, 90, 0, 0).f).az, 270, 1e-6, 'west');
  near(S.enuToAzAlt(S.cameraFromOrientation(0, 90, 0, 10).f).az, 10, 1e-6, 'corrected');
  near(S.enuToAzAlt(S.cameraFromOrientation(0, 135, 0, 0).f).alt, 45, 1e-6, 'tilted back looks up');
});

ok('planets: Jupiter/Saturn have sensible magnitudes, Moon fraction in 0..1', () => {
  const ss = S.solarSystem(date, lat, lon, 0);
  const g = (n) => ss.find((b) => b.name === n);
  assert(g('Jupiter').mag < -1.5 && g('Jupiter').mag > -3, 'Jupiter mag ' + g('Jupiter').mag);
  assert(g('Saturn').mag < 1.5 && g('Saturn').mag > -0.6, 'Saturn mag ' + g('Saturn').mag);
  assert(g('Moon').frac >= 0 && g('Moon').frac <= 1);
  assert(g('Sun').alt < -30, 'Sun well down at 22:00 in December');
});

ok('tonight: dark window found for London in December, none at the North Cape in June', () => {
  const t = S.tonight(new Date('2026-12-15T12:00:00Z'), lat, lon, 0);
  assert(t.darkStart && t.darkEnd && t.darkEnd > t.darkStart, 'dark window');
  const hrs = (t.darkEnd - t.darkStart) / 3600e3; assert(hrs > 11 && hrs < 14, 'dark hours ' + hrs);
  const s = S.tonight(new Date('2026-06-21T12:00:00Z'), 71.17, 25.78, 0);
  assert(s.noDark, 'midsummer at 71N has no astronomical darkness');
});

ok('Bortle scale helpers are consistent', () => {
  for (let b = 1; b <= 9; b++) assert.strictEqual(S.sqmToBortle(S.bortleToSqm(b)), b, 'class ' + b);
  assert(S.nelmFromSqm(22) > 7.5 && S.nelmFromSqm(18) < 4.8);
});

ok('Bortle estimate: central London bright, Galloway Forest / Exmoor dark, mid-Pacific pristine', () => {
  const c = DATA.cities;
  const ldn = S.estimateBortle(51.507, -0.128, c);
  const gal = S.estimateBortle(55.1, -4.45, c);
  const exm = S.estimateBortle(51.15, -3.65, c);
  const pac = S.estimateBortle(-20, -140, c);
  console.log('   London', ldn.bortle, ldn.sqm.toFixed(2), '| Galloway', gal.bortle, gal.sqm.toFixed(2),
    '| Exmoor', exm.bortle, exm.sqm.toFixed(2), '| Pacific', pac.bortle);
  assert(ldn.bortle >= 8, 'London'); assert(gal.bortle <= 3, 'Galloway'); assert(exm.bortle <= 4, 'Exmoor');
  assert.strictEqual(pac.bortle, 1);
});

ok('effective sky: full Moon high turns a Bortle 2 site into roughly Bortle 6-7', () => {
  const e = S.effectiveSky(21.94, -40, { alt: 50, frac: 1 });
  assert(e.bortle >= 6 && e.bortle <= 7, 'bortle ' + e.bortle);
  assert.strictEqual(S.effectiveSky(21.94, -40, { alt: -10, frac: 1 }).bortle, 2);
  assert(S.effectiveSky(21.94, -9, null).bortle >= 6, 'nautical twilight is bright');
});

ok('Milky Way raster decodes and the galactic centre is brightest', () => {
  const raw = Buffer.from(DATA.mw.rle, 'base64'); let total = 0; for (let i = 1; i < raw.length; i += 2) total += raw[i];
  assert.strictEqual(total, DATA.mw.w * DATA.mw.h);
  assert.strictEqual(S.milkyWayLevels(22).every((x) => x === 1), true);
  assert.strictEqual(S.milkyWayLevels(18.5).every((x) => x === 0), true);
});


ok('smart telescope fields of view match published figures', () => {
  const f = (id) => S.scopeFov(S.SCOPES.find((s) => s.id === id));
  const chk = (id, L, Sh) => { const v = f(id); near(v.long, L, 0.06, id + ' long'); near(v.short, Sh, 0.06, id + ' short'); };
  chk('s50', 1.29, 0.73); chk('s30pro', 4.0, 2.24); chk('s50pro', 2.45, 1.38); chk('s30', 2.13, 1.20);
  chk('dwarf2', 3.2, 1.8); chk('dwarf3', 2.93, 1.65); chk('draco', 1.66, 1.24);
  const d = (id, w) => { const v = S.scopeFov(S.SCOPES.find((s) => s.id === id), w); return 2 * Math.atan(Math.hypot(Math.tan(v.long * S.D2R / 2), Math.tan(v.short * S.D2R / 2))) * S.R2D; };
  near(d('s30plus'), 3.0, 0.01, 'S30 Plus diagonal'); near(d('draco', 'wide'), 85.7, 0.01, 'Draco wide diagonal');
  near(d('s50pro', 'wide'), 61, 2.5, 'S50 Pro wide ~63 deg'); near(d('dwarfmini', 'wide'), 50.59, 0.01, 'DWARF mini wide'); near(d('dwarfmini'), 2.45, 0.02, 'DWARF mini tele diagonal'); near(d('dwarf3', 'wide'), 51, 1, 'DWARF 3 wide');
  assert.deepStrictEqual(S.scopeFov(S.SCOPES.find((s) => s.id === 's50'), 'wide'), S.scopeFov(S.SCOPES.find((s) => s.id === 's50')), 'no wide camera falls back to tele');
});

ok('telescope frame outline is centred on the target with the right size', () => {
  const t = S.azAltToEnu(200, 35), o = S.frameOutline(t, 4, 2, 8);
  assert.strictEqual(o.length, 33);
  const a0 = S.enuToAzAlt(o[0]), a16 = S.enuToAzAlt(o[16]); // top-left and bottom-right corners
  near(a0.alt - a16.alt, 2, 0.05, 'height'); assert(a0.alt > 35 && a16.alt < 35);
  const mid = S.norm([o[4][0] + o[20][0], o[4][1] + o[20][1], o[4][2] + o[20][2]]); // top-middle + bottom-middle
  near(angSep(mid, t), 0, 0.01, 'centred');
  near(angSep(o[4], o[20]), 2, 0.02, 'top to bottom 2 deg');
  near(angSep(o[12], o[28]), 4, 0.02, 'right to left 4 deg');
});
ok('frame rotation and equatorial alignment', () => {
  const t = S.azAltToEnu(150, 40);
  const a = S.frameOutline(t, 4, 2, 8), b = S.frameOutline(t, 4, 2, 8, null, 90);
  // rotating 90 deg clockwise: the frame's top edge now faces right (higher azimuth), its right edge faces down
  near(angSep(b[4], b[20]), 2, 0.02, 'size kept');
  const top = S.enuToAzAlt(b[4]), rightMid = S.enuToAzAlt(b[12]);
  near(top.alt, 40, 0.1, 'top edge now level with centre'); assert(top.az > 150, 'top edge now to the right');
  assert(rightMid.alt < 39, 'right edge now below'); assert(S.enuToAzAlt(a[4]).alt > 40.9, 'unrotated top is above');
  // equatorial: top-middle of the frame lies towards the celestial pole
  const pole = S.raDecToVec(0, 90), tv = S.raDecToVec(83.8, -5.4), f = S.frameOutline(tv, 2, 1, 8, pole);
  assert(S.dot(f[4], pole) > S.dot(f[20], pole), 'top is nearer the pole');
});

ok('RA/Dec formatting and target pictures', () => {
  assert.strictEqual(S.fmtRaDec(10.685, 41.269), 'RA 00h42.7m  Dec +41°16′');
  assert.strictEqual(S.fmtRaDec(83.82, -5.39), 'RA 05h35.3m  Dec −5°23′');
  const m31 = S.TARGETS.find((x) => x[0].startsWith('Andromeda'));
  const im = S.targetImage({ ra: m31[1], dec: m31[2], maj: m31[3] });
  near(im.fov, 4.8, 1e-9, 'fov'); assert(im.url.includes('ra=10.685') && im.url.includes('fov=4.80'));
});
ok('imaging targets: ~500 objects incl. all 110 Messier and big southern targets, no duplicates', () => {
  const all = S.allTargets(DATA.messier, DATA.catalog);
  const ids = new Set();
  for (const t of all) for (const m of t.name.matchAll(/\bM ?(\d+)/g)) ids.add(+m[1]);
  for (let i = 1; i <= 110; i++) assert(ids.has(i), 'missing M' + i);
  assert.strictEqual(all.filter((t) => /\bM ?31\b/.test(t.name)).length, 1, 'M31 only once');
  assert.strictEqual(all.filter((t) => /\bM ?42\b/.test(t.name)).length, 1, 'M42 only once');
  const names = all.map((t) => t.name);
  assert.strictEqual(new Set(names).size, names.length, 'unique names');
  assert(all.some((t) => t.name === 'Omega Centauri') && all.some((t) => t.name.startsWith('Tarantula')));
  for (const t of all) assert(t.maj > 0 && t.min > 0 && t.min <= t.maj + 1e-9 && Math.abs(t.dec) <= 90, t.name);
  assert(all.length >= 480 && all.length <= 530, 'count ' + all.length);
});
ok('mosaic planning and best framing', () => {
  // M31 3.2 x 1.0 deg in a Seestar S50 portrait frame (0.73 wide x 1.29 tall)
  const w = 0.73, h = 1.29;
  const flat = S.mosaicPlan(w, h, 3.2, 1.0, 90);   // galaxy lying across the frame
  const along = S.mosaicPlan(w, h, 3.2, 1.0, 0);   // galaxy lined up with the frame's long side
  assert.deepStrictEqual([along.nx, along.ny], [2, 4]); assert.deepStrictEqual([flat.nx, flat.ny], [6, 1]);
  // best framing picks the cheaper of the two (here: galaxy across the narrow portrait frame, 6 panels)
  const best = S.bestFraming(w, h, 3.2, 1.0, 20, true);
  assert.strictEqual(best.plan.nx * best.plan.ny, 6); assert.strictEqual(best.rot, -70);
  // an object that fits in one frame keeps the long-side alignment
  assert.strictEqual(S.bestFraming(2.93, 1.65, 1.0, 0.6, 30, false).rot, -60);
  assert.deepStrictEqual([S.mosaicPlan(2.93, 1.65, 1.0, 0.6, 30).nx, S.mosaicPlan(2.93, 1.65, 1.0, 0.6, 30).ny], [1, 1]);
  // best rotation: portrait frame long side is 'up', so an axis 40 deg clockwise from up needs +40; landscape needs -50
  assert.strictEqual(S.bestRotation(40, true), 40); assert.strictEqual(S.bestRotation(40, false), -50);
  assert.strictEqual(S.bestRotation(170, true), -10);
  // limits
  const s50 = S.SCOPES.find((x) => x.id === 's50'), d3 = S.SCOPES.find((x) => x.id === 'dwarf3');
  assert(!S.withinLimit(along, S.mosaicLimit(s50), w, h), 'M31 too big for a Seestar S50 mosaic');
  assert(S.withinLimit(S.mosaicPlan(2.93, 1.65, 3.2, 1.0, 90), S.mosaicLimit(d3), 2.93, 1.65), 'M31 fine for DWARF 3');
  // major axis angle: north = up, east = right in this toy frame, PA 30 -> 30 deg clockwise from up
  near(S.majorAxisAngle({ up: [0, 1, 0], right: [1, 0, 0] }, [0, 1, 0], [1, 0, 0], 30), 30, 1e-9, 'axis angle');
});

ok('search finds objects by name and by any catalogue number', () => {
  const items = S.buildSearch(S.allTargets(DATA.messier, DATA.catalog), DATA.search);
  const first = (q) => S.searchItems(items, q, 3)[0].name;
  assert.strictEqual(first('M31'), 'Andromeda Galaxy (M 31)');
  assert.strictEqual(first('messier 31'), 'Andromeda Galaxy (M 31)');
  assert.strictEqual(first('NGC 224'), 'Andromeda Galaxy (M 31)');
  assert.strictEqual(first('ngc7000'), 'North America & Pelican');
  assert.strictEqual(first('C 14'), 'Double Cluster');
  assert.strictEqual(first('IC 434'), 'Horsehead & Flame');
  assert(/\(M 1\)/.test(first('M 1')), 'M 1 before M 10..M 19');
  assert(/Wild Duck/.test(first('wild duck')));
  assert(/C 23/.test(first('NGC 891')), 'NGC 891 is Caldwell 23');
  assert.strictEqual(S.searchItems(items, 'zzzz').length, 0);
  assert.strictEqual(first('M 81'), "Bode's & Cigar Galaxies (M 81, M 82)");
  assert.strictEqual(first('M 13'), 'Hercules Globular Cluster (M 13)');
});

ok('targets show common names with the catalogue number', () => {
  const T = S.allTargets(DATA.messier, DATA.catalog);
  const byLabel = (l) => T.find((t) => t.label === l).name;
  assert.strictEqual(byLabel('M 27 Dumbbell Nebula'), 'Dumbbell Nebula (M 27)');
  assert.strictEqual(byLabel('M 15'), 'Great Pegasus Cluster (M 15)');
  assert.strictEqual(byLabel('C 12 Fireworks Galaxy') || byLabel('C 12'), 'Fireworks Galaxy (C 12)');
  const bare = T.filter((t) => /^(M|NGC|IC|C) \d+$/.test(t.name));
  assert(bare.length === 0, 'every M/NGC/IC/C target has a common name: ' + bare.map((t) => t.name).join(', '));
});

ok('best targets tonight: from a dark December site, well-placed winter showpieces lead', () => {
  const T = S.allTargets(DATA.messier, DATA.catalog);
  const night = S.nightSamples(new Date('2026-12-15T18:00:00Z'), 28.3, -16.5, 2000);
  assert(night.samples.length > 20 && night.deep, 'a long dark night');
  const list = S.bestTonight(T, night, { bortle: 2 });
  const top = list.slice(0, 15).map((x) => x.t.name);
  assert(top.includes('Andromeda Galaxy (M 31)') && top.includes('Orion Nebula (M 42)'), top.join(', '));
  assert(list.every((x) => x.maxAlt >= 30 && x.hours >= 1), 'only things well up for an hour or more');
  assert(!top.some((n) => /Sagittarius|Lagoon|Omega Centauri/.test(n)), 'summer / far-south objects are not up');
  // a bright moonlit sky pushes galaxies down in favour of emission nebulae
  const moonNight = Object.assign({}, night, { moonFrac: 1, samples: night.samples.map((s) => Object.assign({}, s, { moonAlt: 40, moonV: S.azAltToEnu(180, 40) })) });
  const rank = (l, name) => l.findIndex((x) => x.t.name === name);
  const moonList = S.bestTonight(T, moonNight, { bortle: 6 });
  assert(rank(moonList, 'Triangulum Galaxy (M 33)') > rank(list, 'Triangulum Galaxy (M 33)'), 'M33 drops with Moon and light pollution');
});
ok('planet telescope views: sizes, phases and Jupiter moons', () => {
  const d = new Date('2026-12-15T22:00:00Z');
  const j = S.planetView('Jupiter', d), v = S.planetView('Venus', d), sa = S.planetView('Saturn', d);
  assert(j.diam > 30 && j.diam < 50, 'Jupiter 30-50 arcsec: ' + j.diam);
  assert(sa.diam > 14 && sa.diam < 21 && Math.abs(sa.ringTilt) < 30, 'Saturn size / ring tilt');
  assert(v.frac > 0 && v.frac < 1, 'Venus shows a phase');
  assert.deepStrictEqual(j.moons.map((m) => m.name), ['Io', 'Europa', 'Ganymede', 'Callisto']);
  // the moons lie close to Jupiter's equator line (perpendicular to its pole on the sky) and within ~30 Jupiter radii
  for (const m of j.moons) {
    const r = Math.hypot(m.dx, m.dy), along = Math.abs(m.dx * Math.cos(j.polePA * S.D2R) - m.dy * Math.sin(j.polePA * S.D2R));
    assert(r < 30 * j.diam / 2, m.name + ' distance');
    assert(Math.abs(m.dx * Math.sin(j.polePA * S.D2R) + m.dy * Math.cos(j.polePA * S.D2R)) < 0.15 * r + 2, m.name + ' near the equator line');
  }
});
ok('plan ahead: a night in Panama', () => {
  // Boquete, Panama, around the new Moon of 8 Mar 2027
  const n = S.planNight(S.localNoon('2027-03-07', -82.43), 8.78, -82.43, 0);
  const local = (d) => (d.getUTCHours() - 5 + 24) % 24; // Panama is UTC-5
  assert(n.darkStart && n.darkEnd, 'gets dark');
  assert(local(n.darkStart) >= 19 && local(n.darkStart) <= 20, 'dark from about 7:45 PM');
  assert(local(n.darkEnd) >= 5 && local(n.darkEnd) <= 6, 'dark until about 5:30 AM');
  assert(n.darkH > 9 && n.darkH < 10.5, 'about 9.5 h of darkness in the tropics');
  assert(n.moonFrac < 0.03 && n.moonFreeH > 9, 'new Moon: the whole night is Moon-free');
  assert(n.core.hours > 2 && local(n.core.from) >= 2 && local(n.core.from) <= 4, 'Milky Way core rises before dawn in March');
  // full Moon a fortnight later: little Moon-free time
  const f = S.planNight(S.localNoon('2027-03-22', -82.43), 8.78, -82.43, 0);
  assert(f.moonFrac > 0.95 && f.moonFreeH < 1, 'full Moon night');
});
ok('highest altitude from home: Carina never rises from 37°N', () => {
  assert(S.maxAltFrom(-59.9, 37.2) < 0 && Math.abs(S.maxAltFrom(10, 37.2) - 62.8) < 1e-9);
});
ok('plan ahead: detailed trip plan for San Blas matches the hand-made example list', () => {
  const T = S.allTargets(DATA.messier, DATA.catalog).map((t) => Object.assign(t, { v: S.raDecToVec(t.ra, t.dec) }));
  const EX = require(path.join(__dirname, '..', 'example-trip.js'));
  const days = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const nights = days.map((d) => S.darkSamples(S.localNoon(d, -78.9), 9.5, -78.9, 0, 10));
  const plan = S.planTrip(T, nights, { minAlt: 10, bortle: 2, frame: { w: 2.1, h: 1.2 }, scopeId: 'dwarfmini', homeLat: 37.2, onlyAway: true, homeLimit: 20 });
  const local = (d) => (d.getUTCHours() - 5 + 24) % 24 + d.getUTCMinutes() / 60;
  const ids = (s) => [...String(s).matchAll(/\b(M|NGC|IC|RCW) ?(\d+)/g)].map((m) => m[1] + m[2]);
  const nums = (t) => ids(t.label + ' ' + t.name + ' ' + (t.note || '')).concat(/Carina Nebula/.test(t.name) ? ['NGC3372'] : [], /Tarantula/.test(t.name) ? ['NGC2070'] : [], /Omega Centauri/.test(t.name) ? ['NGC5139'] : []);
  const exIds = new Set(Object.values(EX.list).flatMap((n) => n.slots.map((x) => ids(x[2])[0])));
  let hit = 0, all = 0;
  plan.forEach((p, k) => {
    const sl = p.slots.filter((x) => x.t);
    assert(sl.length >= 5, 'about six slots a night');
    assert(local(sl[0].from) >= 19 && local(sl[0].from) < 19.6, 'starts when it gets dark');
    assert(local(sl[sl.length - 1].to) >= 4.9 && local(sl[sl.length - 1].to) < 5.3, 'ends before dawn');
    for (let i = 1; i < sl.length; i++) assert.strictEqual((sl[i].from - sl[i - 1].to) / 60e3, 10, '10 minutes to re-aim between slots');
    for (const x of sl) {
      assert(x.altFrom >= 9.5 && x.altTo >= 9.5, x.t.name + ' above 10°');
      assert(x.home < 20, x.t.name + ' is hard from home');
      assert(/^(Astro|Duo-Band) · \d+s · G\d+$/.test(x.settings), 'DWARF settings: ' + x.settings);
      assert(x.note && x.dir, 'note and direction');
      if (k && x.stack > 1) assert(/^Stack #\d \(\d h \d\d m total\)/.test(x.note), x.note);
      all++; if (nums(x.t).some((n) => exIds.has(n))) hit++;
    }
    assert(p.backups.length >= 5, 'backups listed');
  });
  const count = {}; plan.forEach((p) => p.slots.forEach((x) => { if (x.t) count[x.t.name] = (count[x.t.name] || 0) + 1; }));
  assert(Object.values(count).every((c) => c <= 2), 'no target on more than two nights');
  assert(Object.values(count).some((c) => c === 2), 'some targets stacked over two nights');
  assert(hit / all >= 0.5, `at least half the slots are targets from the hand-made list (${hit}/${all})`);
});
ok('plan ahead: detailed plans work anywhere (north, south, and no full darkness)', () => {
  const T = S.allTargets(DATA.messier, DATA.catalog).map((t) => Object.assign(t, { v: S.raDecToVec(t.ra, t.dec) }));
  for (const [lat, lon, ymd] of [[54.4, -3.0, '2027-01-12'], [-24.6, -70.4, '2027-05-10'], [28.3, -16.5, '2027-01-08'], [58.0, 10.0, '2027-06-20']]) {
    const nights = [S.darkSamples(S.localNoon(ymd, lon), lat, lon, 0, 10)];
    const [p] = S.planTrip(T, nights, { minAlt: 20, bortle: 3, scopeId: 's50' });
    assert(p.slots.filter((x) => x.t).length >= (lat > 55 ? 1 : 5), `slots at ${lat}`);
    for (const x of p.slots) if (x.t) assert(/^(No filter · 10s|LP filter · 20s)$/.test(x.settings) && x.note, 'Seestar settings and a note');
    if (lat > 55) assert.strictEqual(nights[0].limit, -8, 'midsummer at 58N plans the bright twilight');
  }
});
ok('plan ahead: trips from a calendar file (.ics)', () => {
  const fs = require('fs');
  const ex = S.parseIcs(fs.readFileSync(path.join(__dirname, 'trip-example.ics'), 'utf8'), '2026-12-02');
  assert.deepStrictEqual(ex.map((t) => [t.location, t.from, t.nights]), [
    ['Hampton by Hilton Gatwick, London', '2027-03-13', 1], ['NORN Riverside, Bangkok', '2027-03-15', 4],
    ['Elegant Boutique Hotel, Luang Prabang', '2027-03-19', 2], ['Maya Central Hotel & Spa, Hanoi', '2027-03-21', 2]]);
  assert.strictEqual(ex[1].title, 'Thailand, Laos & Vietnam: Bangkok');
  const ics = ['BEGIN:VCALENDAR',
    'BEGIN:VEVENT', 'SUMMARY:Old trip', 'LOCATION:Madrid', 'DTSTART;VALUE=DATE:20260101', 'DTEND;VALUE=DATE:20260105', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:Hotel in Boq', ' uete', 'LOCATION:Valle Escondido\\, Boquete\\, Panama', 'GEO:8.78;-82.43',
    'DTSTART;TZID=America/Panama:20261214T150000', 'DTEND;TZID=America/Panama:20261218T110000', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:No place', 'DTSTART:20261220T100000Z', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:San Blas', 'LOCATION:San Blas Islands', 'DTSTART;VALUE=DATE:20261201', 'DURATION:P3D', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const r = S.parseIcs(ics, '2026-12-02');
  assert.deepStrictEqual(r.map((t) => t.title), ['San Blas', 'Hotel in Boquete'], 'past and place-less events dropped, ongoing kept');
  assert.strictEqual(r[0].nights, 3);
  assert.deepStrictEqual([r[1].lat, r[1].lon, r[1].from, r[1].nights, r[1].location], [8.78, -82.43, '2026-12-14', 4, 'Valle Escondido, Boquete, Panama']);
  assert.deepStrictEqual(S.placeQueries('NORN Riverside, 1 Soi Ratchawong, Bangkok 10100, Thailand'), ['Bangkok', 'Thailand', 'NORN Riverside', 'NORN Riverside, 1 Soi Ratchawong, Bangkok 10100, Thailand']);
  assert.deepStrictEqual(S.placeQueries('Valle Escondido, Boquete, Panama').slice(0, 3), ['Boquete', 'Panama', 'Valle Escondido']);
  assert.deepStrictEqual(S.placeQueries('NORN Riverside, Bangkok').slice(0, 2), ['NORN Riverside', 'Bangkok']);
});
ok('plan ahead: example trip (San Blas shooting list) matches the sky', () => {
  const E = require(path.join(__dirname, '..', 'example-trip.js'));
  assert.strictEqual(Object.keys(E.list).length, E.nights);
  for (const [ymd, night] of Object.entries(E.list)) for (const x of night.slots) {
    const o = E.objects[x[2]]; assert(o, x[2] + ' has coordinates');
    const [h, m] = x[0].split(':').map(Number), [y, mo, d] = ymd.split('-').map(Number);
    const t = new Date(Date.UTC(y, mo - 1, d + (h < 12 ? 1 : 0), h - E.place.utcOffset, m));
    const alt = S.enuToAzAlt(S.mulMV(S.eqjToEnu(t, E.place.lat, E.place.lon, 0), S.raDecToVec(o[0], o[1]))).alt;
    near(alt, parseFloat(x[6]), 1.5, `${ymd} ${x[0]} ${x[3]} start altitude`);
  }
  for (const b of E.backups) assert(E.objects[b[2]], b[2] + ' has coordinates');
});
ok('coordinate systems and formats', () => {
  const d = new Date(Date.UTC(2026, 11, 2, 22));
  // Sirius J2000 101.2872, -16.7161; galactic l 227.23, b -8.89
  const c = S.coordSystems(S.raDecToVec(101.2872, -16.7161), d);
  near(c.gal.l, 227.23, 0.05, 'Sirius galactic l'); near(c.gal.b, -8.89, 0.05, 'Sirius galactic b');
  assert.strictEqual(S.fmtHours(101.2872, 'sex'), '6h 45m 08.9s');
  assert.strictEqual(S.fmtDeg(-16.7161, 'sex'), '−16° 42′ 58″');
  assert.strictEqual(S.fmtDeg(-16.7161, 'dec'), '−16.7161°');
  // precession: about 26 years since J2000 moves RA by roughly 0.3 deg here
  const dra = ((c.jnow.ra - c.j2000.ra + 540) % 360) - 180;
  assert(dra > 0.2 && dra < 0.45, 'RA of date is ahead of J2000: ' + dra);
  // Regulus sits almost on the ecliptic
  const r = S.coordSystems(S.raDecToVec(152.0930, 11.9672), d);
  assert(Math.abs(r.ecl.lat - 0.46) < 0.1, 'Regulus ecliptic latitude ' + r.ecl.lat);
});
ok('Saturn moons (Meeus 46): sizes, Titan period, orientation', () => {
  const d0 = new Date(Date.UTC(2026, 11, 2, 23));
  const m = S.saturnMoons(d0);
  assert.deepStrictEqual(m.map((x) => x.name), ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Titan', 'Hyperion', 'Iapetus']);
  const a = [3.08, 3.95, 4.88, 6.26, 8.74, 20.25, 24.6, 59.1]; // orbit radii, Saturn radii
  m.forEach((x, i) => assert(Math.hypot(x.X, x.Y, x.Z) < a[i] * 1.15 && Math.hypot(x.X, x.Y, x.Z) > a[i] * 0.85, x.name + ' distance'));
  // Titan crosses Saturn's meridian (X from - to +) every ~15.95 days
  let prev = null; const cross = [];
  for (let h = 0; h < 40 * 24; h++) { const X = S.saturnMoons(new Date(d0.getTime() + h * 3600e3))[5].X; if (prev !== null && prev < 0 && X >= 0) cross.push(h); prev = X; }
  near((cross[1] - cross[0]) / 24, 15.95, 0.2, 'Titan period');
  // In 2017 Saturn's north pole tipped 27 deg towards us: moons beyond Saturn appear north of it
  const t17 = new Date(Date.UTC(2017, 9, 16));
  for (const x of S.saturnMoons(t17)) if (x.Z > 2) assert(x.Y > 0, x.name + ' far side shows north in 2017');
  // planetView turns them onto the sky; Titan sits close to the ring line (perpendicular to the pole)
  const v = S.planetView('Saturn', d0), ti = v.moons.find((x) => x.name === 'Titan');
  const along = Math.abs(ti.dx * Math.cos(v.polePA * S.D2R) - ti.dy * Math.sin(v.polePA * S.D2R)), across = Math.abs(ti.dx * Math.sin(v.polePA * S.D2R) + ti.dy * Math.cos(v.polePA * S.D2R));
  const raw = S.saturnMoons(d0)[5], R = v.diam / 2;
  near(along, Math.abs(raw.X) * R, 0.01, 'along the ring line = X'); near(across, Math.abs(raw.Y) * R, 0.01, 'along the pole = Y');
  assert(S.PLANETS.includes('Neptune'), 'Neptune is drawn');
});

ok('observing weather: parse Open-Meteo, rate hours and nights', () => {
  const t0 = Date.UTC(2026, 11, 18, 18) / 1000;
  const N = 14, time = Array.from({ length: N }, (_, i) => t0 + i * 3600);
  // clear until 23:00 UTC, then low cloud rolls in
  const low = time.map((_, i) => (i < 5 ? 0 : 90));
  const j = { hourly: { time, cloud_cover: low, cloud_cover_low: low, cloud_cover_mid: time.map(() => 0), cloud_cover_high: time.map(() => 20),
    relative_humidity_2m: time.map(() => 70), temperature_2m: time.map(() => 8), dew_point_2m: time.map(() => 2), wind_speed_10m: time.map(() => 10), precipitation_probability: time.map(() => 0) } };
  const hs = S.parseWeather(j);
  assert.strictEqual(hs.length, N); assert.strictEqual(hs[0].t, t0 * 1000);
  assert.strictEqual(S.rateHour(hs[0]).rating, 'clear');
  assert.strictEqual(S.rateHour(hs[6]).rating, 'cloudy');
  assert.strictEqual(S.rateHour({ low: 0, mid: 0, high: 60, total: 60, rh: 50, temp: 10, dew: 0, wind: 5, rain: 0 }).rating, 'partly', 'thin high cloud only dims');
  assert.strictEqual(S.rateHour({ low: 0, mid: 0, high: 0, total: 0, rh: 90, temp: 5, dew: 4, wind: 5, rain: 0 }).dew, 'high');
  const night = S.rateNight(hs, t0 * 1000, (t0 + 10 * 3600) * 1000);
  assert.strictEqual(night.clear, 5); assert.strictEqual(night.best.h, 5); assert.strictEqual(night.verdict, 'meh');
  assert.strictEqual(S.rateNight(hs, (t0 + 20 * 3600) * 1000, (t0 + 30 * 3600) * 1000), null, 'beyond the forecast');
  assert.strictEqual(S.rateNight(hs, t0 * 1000, (t0 + 5 * 3600) * 1000).verdict, 'good');
  assert(S.weatherUrl(9.93, -84.08).includes('cloud_cover_low') && S.weatherUrl(9.93, -84.08).includes('forecast_days=16'));
});

ok('comets: orbits from elements match Mars and Halley 1986', () => {
  // Mars as a test orbit (J2000 mean elements): the comet solver should put it where Astronomy Engine does
  const n = 0.5240207766, M0 = 19.39019754, mars = { q: 1.52371034 * (1 - 0.0933941), e: 0.0933941, i: 1.84969142, N: 49.55953891, w: 336.05637041 - 49.55953891, T: 2451545.0 - M0 / n };
  for (const d of ['2001-06-01', '2003-08-27']) {
    const dt = new Date(d + 'T00:00Z'), h = S.cometHelio(mars, S.jdOf(dt)), m = Astronomy.HelioVector('Mars', dt);
    const cos = (h[0] * m.x + h[1] * m.y + h[2] * m.z) / Math.hypot(...h) / Math.hypot(m.x, m.y, m.z);
    assert(Math.acos(Math.min(1, cos)) * S.R2D < 0.1, 'Mars direction ' + d);
  }
  // Halley (MPC-style line): closest to Earth on 1986 Apr 11 at 0.42 AU, far in the south (Lupus/Centaurus)
  const hal = S.parseMpcComet('0001P         1986 02 09.4481  0.587104  0.967277  111.8657   58.8601  162.2422  19860205   5.5  8.0  1P/Halley                                                NK 1029');
  assert.strictEqual(hal.name, '1P/Halley'); near(hal.T, 2446470.9481, 1e-4, 'perihelion JD');
  let best = null; for (let k = 0; k < 120; k++) { const dt = new Date(Date.UTC(1986, 1, 1) + k * 864e5), v = S.cometView(hal, dt); if (!best || v.delta < best.d) best = { d: v.delta, k }; }
  near(best.d, 0.417, 0.005, 'closest distance'); assert.strictEqual(new Date(Date.UTC(1986, 1, 1) + best.k * 864e5).toISOString().slice(0, 10), '1986-04-11');
  const v = S.cometView(hal, new Date('1986-04-11T00:00Z')); near(Math.asin(v.v[2]) * S.R2D, -47, 2, 'declination');
  // hyperbolic orbits solve too, and links use short designations
  const hyp = { q: 0.39, e: 1.00012, w: 308.5, N: 21.6, i: 139.1, T: 2460581.2 };
  near(Math.hypot(...S.cometHelio(hyp, 2460581.2)), 0.39, 1e-6, 'at perihelion');
  assert.strictEqual(S.cometDesig('12P/Pons-Brooks'), '12P'); assert.strictEqual(S.cometDesig('C/2023 A3 (Tsuchinshan-ATLAS)'), 'C/2023 A3');
  assert.strictEqual(S.parseMpcComet('garbage'), null);
});
ok('minor planets: elements with a mean anomaly, H-G brightness, Pluto and asteroids.json', () => {
  // Mars from a, e, i, node, perihelion and mean anomaly at J2000 lands where Astronomy Engine puts it
  const mars = S.asteroidElements(1.52371034, 0.0933941, 1.84969142, 49.55953891, 336.05637041 - 49.55953891, 19.39019754, 2451545.0);
  for (const d of ['2001-06-01', '2003-08-27']) {
    const dt = new Date(d + 'T00:00Z'), h = S.cometHelio(mars, S.jdOf(dt)), m = Astronomy.HelioVector('Mars', dt);
    assert(angSep(S.norm(h), S.norm([m.x, m.y, m.z])) < 0.1, 'Mars direction ' + d);
  }
  // a mean anomaly past 180° picks the perihelion ahead, not one far back
  const late = S.asteroidElements(2.36, 0.09, 7, 104, 151, 300, 2461000.5);
  assert(late.T > 2461000.5 && late.T - 2461000.5 < 3.63 * 365.25 / 2, 'next perihelion');
  // H-G: at zero phase the magnitude is H + 5 log(r delta); a phase angle makes it fainter
  near(S.hgMag(3.2, 0.32, 2, 1, 0), 3.2 + 5 * Math.log10(2), 1e-9, 'zero phase');
  assert(S.hgMag(3.2, 0.32, 2, 1, 0.4) > S.hgMag(3.2, 0.32, 2, 1, 0), 'fainter at phase');
  // Pluto is taken from Astronomy Engine; its magnitude is about 15
  const dt = new Date('2026-12-15T00:00Z'), pv = S.asteroidView({ num: 134340, q: 29.7, e: 0.25, w: 113, N: 110, i: 17, T: 2447800, H: -0.5, G: 0.15 }, dt);
  const pe = Astronomy.GeoVector('Pluto', dt, true); assert(angSep(pv.v, S.norm([pe.x, pe.y, pe.z])) < 0.01, 'Pluto direction'); near(pv.mag, 15.1, 0.5, 'Pluto mag');
  assert.strictEqual(S.asteroidDesig({ num: 4, desig: 'A807 FA' }), '4'); assert.strictEqual(S.asteroidDesig({ desig: '2024 YR4' }), '2024 YR4');
  const j = require(path.join(__dirname, '..', 'asteroids.json'));
  assert(j.list.length > 50, 'asteroid list');
  for (const name of ['1 Ceres', '134340 Pluto', '136199 Eris', '136108 Haumea', '136472 Makemake']) assert(j.list.some((a) => a.name === name && a.kind === 'dwarf'), name + ' is a dwarf planet');
  for (const n of [2, 3, 4, 10]) assert(j.list.some((a) => a.num === n), `asteroid ${n} is listed`);
  // Vesta is always between magnitude 5 and 8.6
  const vesta = j.list.find((a) => a.num === 4);
  for (let k = 0; k < 12; k++) { const m = S.asteroidView(vesta, new Date(Date.UTC(2027, k, 1))).mag; assert(m > 5 && m < 8.7, 'Vesta magnitude ' + m); }
});
ok('own telescope: field of view, image scale and sub lengths from the rig', () => {
  const s585 = S.SENSORS.find((x) => x.id === 'IMX585'); near(s585.mmW, 11.136, 1e-3, 'IMX585 width mm');
  const rig = { id: 'rig1', name: 'Redcat', aperture: 72, fl: 420, factor: 1, sensor: 'IMX585', w: 3840, h: 2160, px: 2.9, mono: false };
  const i = S.rigInfo(rig);
  near(i.long, 1.519, 0.002, 'long side'); near(i.short, 0.854, 0.002, 'short side'); near(i.scale, 1.424, 0.002, 'arcsec/px'); near(i.fRatio, 5.83, 0.01, 'f-ratio');
  const sc = S.rigScope(rig); const f = S.scopeFov(sc, 'tele'); near(f.long, i.long, 1e-9, 'scopeFov uses the rig');
  assert.strictEqual(S.mosaicLimit(sc), null, 'own rigs have no mosaic limit');
  near(S.scopeFov(S.rigScope(Object.assign({}, rig, { factor: 0.5 })), 'tele').long, 3.04, 0.01, 'reducer widens the field');
  const neb = { name: 'X', type: 'emission nebula', maj: 1, mag: 7 }, gal = { name: 'G', type: 'galaxy', maj: 0.3, mag: 9 };
  assert.strictEqual(S.shotSettings(neb, 'emission', 'rig1', rig).text, 'Duo-Band · 420s');
  assert.strictEqual(S.shotSettings(gal, 'galaxy', 'rig1', rig).text, 'No filter · 180s');
  const fast = Object.assign({}, rig, { fl: 200, aperture: 100, mono: true });
  assert.strictEqual(S.shotSettings(neb, 'emission', 'rig1', fast).text, 'Hα + OIII · 45s');
  assert.strictEqual(S.shotSettings(gal, 'galaxy', 'rig1', fast).text, 'LRGB · 20s');
});
ok('Askar telescope presets: unique ids, sane numbers, 131F and its reducer', () => {
  assert.strictEqual(new Set(S.TELESCOPES.map((x) => x.id)).size, S.TELESCOPES.length, 'unique ids');
  for (const x of S.TELESCOPES) {
    const fr = x.fl / x.aperture; assert(fr > 1.9 && fr < 16, x.name + ' f-ratio ' + fr);
    assert(x.reducers.every(([f]) => f > 0.5 && f <= 1), x.name + ' reducers');
  }
  const m = S.TELESCOPES.find((x) => x.id === 'askar-131f');
  assert.strictEqual(m.aperture, 131); assert.strictEqual(m.fl, 983); assert.strictEqual(m.factor, 1);
  const s = S.SENSORS.find((x) => x.id === 'IMX571');
  const i = S.rigInfo({ aperture: m.aperture, fl: m.fl, factor: 1, w: s.w, h: s.h, px: s.px });
  near(i.fRatio, 7.5, 0.01, '131F f/7.5'); near(i.long, 1.37, 0.01, 'IMX571 long side'); near(i.scale, 0.79, 0.01, 'arcsec/px');
  const r = S.rigInfo({ aperture: m.aperture, fl: m.fl, factor: m.reducers[0][0], w: s.w, h: s.h, px: s.px });
  near(r.efl, 727, 1, 'reduced focal length'); near(r.fRatio, 5.55, 0.01, 'reduced f-ratio');
});
ok('Celestron and Sky-Watcher presets: EdgeHD 8 with its reducer, Esprit 120 with its flattener', () => {
  assert.strictEqual(S.TELESCOPES.filter((x) => x.brand === 'Celestron').length, 23);
  assert.strictEqual(S.TELESCOPES.filter((x) => x.brand === 'Sky-Watcher').length, 31);
  const e = S.TELESCOPES.find((x) => x.id === 'celestron-edgehd-8');
  assert.strictEqual(e.aperture, 203); assert.strictEqual(e.fl, 2032); assert.strictEqual(e.factor, 1);
  near(e.fl * e.reducers[0][0] / e.aperture, 7, 0.01, 'EdgeHD 8 at f/7');
  const r = S.TELESCOPES.find((x) => x.id === 'celestron-rasa-11-v2'); near(r.fl / r.aperture, 2.22, 0.01, 'RASA 11 f/2.2');
  const q = S.TELESCOPES.find((x) => x.id === 'sky-watcher-esprit-120ed');
  assert.strictEqual(q.fl, 840); assert.strictEqual(q.factor, 1); assert.strictEqual(q.reducers[1][0], 0.77);
});
ok('All you can eat pack: about 2,000 new objects, no duplicates, pictures, search and plans', () => {
  const EXTRA = require(path.join(__dirname, '..', 'extra.js'));
  const T = S.allTargets(DATA.messier, DATA.catalog).map((t) => Object.assign(t, { v: S.raDecToVec(t.ra, t.dec) }));
  const X = S.extraTargets(EXTRA, T).map((t) => Object.assign(t, { v: S.raDecToVec(t.ra, t.dec) }));
  assert(X.length > 1900 && X.length < 2200, 'extra count ' + X.length);
  const names = new Set(T.map((t) => t.name));
  assert(X.every((t) => !names.has(t.name)), 'no name already in the catalogue');
  assert.strictEqual(new Set(X.map((t) => t.name)).size, X.length, 'unique names');
  for (const re of [/^Sh2-\d/, /^B \d/, /^Abell \d/, /^NGC \d/]) assert(EXTRA.filter((r) => re.test(r[0])).length > 50, 'has ' + re);
  const medusa = X.find((t) => t.label === 'Abell 21 Medusa Nebula');
  assert.strictEqual(medusa.name, 'Medusa Nebula (Abell 21)');
  assert(/PanSTARRS/.test(S.targetImage(medusa).url) && S.targetImage(medusa).survey === 'Pan-STARRS', 'compact northern object uses Pan-STARRS');
  const bat = X.find((t) => t.label.startsWith('Sh2-129'));
  assert(/DSS2/.test(S.targetImage(bat).url), 'big nebula uses DSS2');
  assert(/DSS2/.test(S.targetImage(T[0]).url), 'built-in targets keep DSS2');
  const all = T.concat(X), list = S.buildSearch(all, DATA.search);
  assert.strictEqual(S.searchItems(list, 'Sh2-129')[0].name, bat.name);
  assert(S.searchItems(list, 'LDN 66')[0].name.includes('Snake'), 'other names are searchable');
  const t0 = Date.now(), days = ['2026-12-17', '2026-12-18'];
  const nights = days.map((d) => S.darkSamples(S.localNoon(d, -78.9), 9.5, -78.9, 0, 10));
  const plan = S.planTrip(all, nights, { minAlt: 20, bortle: 2, frame: { w: 2.1, h: 1.2 }, scopeId: 'dwarfmini' });
  assert(plan.length === 2 && Date.now() - t0 < 20000, 'plans still work with every object (' + (Date.now() - t0) + ' ms)');
});
ok('Layers target filter: catalogue, kind, brightness and size', () => {
  const EXTRA = require(path.join(__dirname, '..', 'extra.js'));
  const T = S.allTargets(DATA.messier, DATA.catalog), X = S.extraTargets(EXTRA, T), all = T.concat(X);
  const g = (re) => S.targetGroups(all.find((t) => re.test(t.label)));
  assert.deepStrictEqual(g(/^Sh2-129/), { cat: 'sh2', kind: 'nebula' });
  assert.deepStrictEqual(g(/^B 72/), { cat: 'b', kind: 'dark' });
  assert.deepStrictEqual(g(/^Abell 21/), { cat: 'abell', kind: 'planetary' });
  assert.strictEqual(S.targetGroups(T[0]).cat, 'core'); assert.strictEqual(S.targetGroups(T[0]).kind, 'galaxy');
  const on = { cat: { core: true, ngc: true, sh2: true, b: true, abell: true }, kind: { galaxy: true, cluster: true, nebula: true, planetary: true, dark: true }, mag: 0, size: 0 };
  assert.strictEqual(all.filter((t) => S.targetShown(t, on)).length, all.length, 'everything on by default');
  const coreOnly = Object.assign({}, on, { cat: { core: true, ngc: false, sh2: false, b: false, abell: false } });
  assert.strictEqual(all.filter((t) => S.targetShown(t, coreOnly)).length, T.length, 'only the built-in targets');
  const noGal = Object.assign({}, on, { kind: Object.assign({}, on.kind, { galaxy: false }) });
  assert(all.filter((t) => S.targetShown(t, noGal)).every((t) => !/galax/.test(t.type)), 'galaxies hidden');
  const big = Object.assign({}, on, { size: 10, mag: 10 });
  assert(all.filter((t) => S.targetShown(t, big)).every((t) => t.maj * 60 >= 10 && !(t.mag > 10)), 'size and brightness limits');
});
ok('quasars: brightest list, their own switch, redshift and light travel time', () => {
  const Q = S.quasarTargets(require(path.join(__dirname, '..', 'quasars.js')));
  assert(Q.length > 200 && Q.length < 300, 'count ' + Q.length);
  const q = Q[0]; assert.strictEqual(q.label, '3C 273'); near(q.ra, 187.278, 0.01, '3C 273 RA'); near(q.dec, 2.052, 0.01, '3C 273 Dec');
  near(S.lookbackGyr(q.z), 2.0, 0.1, '3C 273 light travel time (Gyr)'); near(S.lookbackGyr(2), 10.5, 0.3, 'z = 2');
  assert(Q.every((x) => x.mag <= 16 && x.z >= 0.1), 'all brighter than 16 and beyond z 0.1');
  const f = { cat: { qso: true }, kind: {}, mag: 10, size: 30, qmag: 0 };
  assert(S.targetShown(q, f), 'other limits leave quasars alone');
  assert(!S.targetShown(q, Object.assign({}, f, { cat: { qso: false } })), 'own switch');
  assert.strictEqual(Q.filter((x) => S.targetShown(x, Object.assign({}, f, { qmag: 14 }))).length, Q.filter((x) => x.mag <= 14).length, 'own brightness limit');
  assert(/PanSTARRS/.test(S.targetImage(q).url) && S.targetImage(q).fov === 0.25, 'close-up Pan-STARRS picture');
});
ok('Wikipedia: likely article titles for every catalogue', () => {
  const EXTRA = require(path.join(__dirname, '..', 'extra.js')), QSO = require(path.join(__dirname, '..', 'quasars.js'));
  const T = S.allTargets(DATA.messier, DATA.catalog), all = T.concat(S.extraTargets(EXTRA, T), S.quasarTargets(QSO));
  const c = (re) => { const t = all.find((x) => re.test(x.label)); return S.wikiCandidates(t.name, t); };
  const titles = (re) => c(re).map((x) => x.title);
  assert.deepStrictEqual(titles(/^Sh2-129/).slice(0, 2), ['Flying Bat Nebula', 'Sh2-129']);
  assert(titles(/^Sh2-1$/).includes('Sh2-1') && titles(/^Sh2-1$/).includes('Sharpless 2-1'));
  assert.strictEqual(titles(/^B 33\b/)[0], 'Horsehead Nebula');
  assert.deepStrictEqual(c(/^Abell 39/), [{ title: 'Abell 39', need: 'nebula' }], 'Abell PN must be a nebula, not a galaxy cluster');
  assert.deepStrictEqual(c(/^3C 273/).map((x) => x.title), ['3C 273'], 'quasars: only their own name');
  assert(c(/^3C 273/)[0].need, 'quasar articles must be about a quasar or galaxy');
  assert.strictEqual(titles(/Andromeda/)[0], 'Messier 31');
  assert(titles(/Horsehead & Flame/).includes('Barnard 33'), 'curated other names are used');
  assert(all.every((t) => S.wikiCandidates(t.name, t).length), 'every target has a title to try');
});
console.log(`\n${n} tests passed`);

// ---------- satellites (sat.js) ----------
const Sat = require(path.join(__dirname, '..', 'sat.js'));
ok('SGP4 matches the Vallado (2006) reference vectors', () => {
  const s = Sat.fromTle('', '1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753', '2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667');
  const ref = { 0: [7022.46529266, -1400.08296755, 0.03995155], 360: [-7154.03120202, -3783.17682504, -3536.19412294], 720: [-7134.59340119, 6531.68641334, 3260.27186483] };
  for (const t of Object.keys(ref)) Sat.sgp4(s, +t).forEach((x, i) => near(x, ref[t][i], 1e-3, `00005 t=${t} [${i}]`));
  const b = Sat.fromTle('', '1 06251U 62025E   06176.82412014  .00008885  00000-0  12808-3 0  3985', '2 06251  58.0579  54.0425 0030035 139.1568 221.1854 15.56387291  6774');
  Sat.sgp4(b, 0).forEach((x, i) => near(x, [3988.31022699, 5498.96657235, 0.90055879][i], 1e-3, `06251 [${i}]`));
});
ok('compact rows round-trip; deep-space orbits are skipped', () => {
  const s = Sat.fromTle('ISS (ZARYA)', '1 25544U 98067A   26338.50000000  .00016717  00000-0  30230-3 0  9990', '2 25544  51.6400 120.0000 0003000  90.0000 270.0000 15.50000000400000');
  const r = Sat.fromRow(Sat.toRow(s));
  assert(r.ok && r.id === 25544 && r.name === 'ISS (ZARYA)');
  const t = s.epoch + 3600e3; Sat.posAt(s, t).forEach((x, i) => near(x, Sat.posAt(r, t)[i], 0.5, 'row ' + i));
  const geo = Sat.fromTle('', '1 99999U 00000A   26338.50000000  .00000000  00000-0  00000-0 0  9990', '2 99999   0.0100  80.0000 0001000  90.0000 270.0000  1.00270000    10');
  assert(!geo.ok, 'geostationary should be skipped');
});
ok('sidereal time and Sun direction agree with Astronomy Engine', () => {
  const t = Date.parse('2026-12-15T22:00:00Z');
  near(Sat.gmst(t) * 12 / Math.PI, Astronomy.SiderealTime(new Date(t)), 0.001, 'GMST hours');
  const sd = Sat.sunDir(t), eq = Astronomy.Equator('Sun', new Date(t), new Astronomy.Observer(0, 0, 0), true, false);
  near(angSep(sd, S.raDecToVec(eq.ra * 15, eq.dec)), 0, 0.05, 'Sun direction');
});
ok('a satellite straight overhead is seen at the zenith, and passes and frame crossings line up', () => {
  const s = Sat.fromTle('ISS', '1 25544U 98067A   26338.50000000  .00016717  00000-0  30230-3 0  9990', '2 25544  51.6400 120.0000 0003000  90.0000 270.0000 15.50000000400000');
  const t = s.epoch + 8 * 3600e3, p = Sat.posAt(s, t), g = Sat.gmst(t);
  const x = p[0] * Math.cos(g) + p[1] * Math.sin(g), y = -p[0] * Math.sin(g) + p[1] * Math.cos(g), r = Math.hypot(p[0], p[1], p[2]);
  const lat = Math.atan(Math.tan(Math.asin(p[2] / r)) / (1 - 0.00669438)) * S.R2D, lon = Math.atan2(y, x) * S.R2D;
  const lk = Sat.look(s, Sat.moment(Sat.observer(lat, lon, 0), t));
  assert(lk.alt > 89.5, 'overhead alt ' + lk.alt); near(lk.range, r - 6371, 25, 'range = height');
  // a crossing found for the sky direction where it is in 5 minutes, from a place 1000 km away
  const obs = Sat.observer(lat + 9, lon, 0), t2 = t + 300e3, m2 = Sat.moment(obs, t2), l2 = Sat.look(s, m2);
  assert(l2.alt > 4 && l2.lit, 'test setup: up and sunlit');
  const c = Sat.crossings([s], obs, l2.dir, t, t + 900e3, 1);
  assert(c.length === 1, 'one crossing'); near(c[0].ms, t2, 2000, 'crossing time'); assert(c[0].sep < 0.1, 'sep ' + c[0].sep);
  assert(!Sat.crossings([s], obs, l2.dir, t + 600e3, t + 900e3, 1).length, 'none after it has passed');
  assert(Sat.arcDist([1, 0, 0], [0, 1, 0], S.norm([1, 1, 0.02])).d < 1.2, 'arc distance');
});
console.log(`satellites: all ok`);

// ---------- meteor showers (meteors.js) ----------
const Met = require(path.join(__dirname, '..', 'meteors.js'));
ok('meteor shower peaks fall on the IMO dates', () => {
  const want = { QUA: '2027-01-03', LYR: '2026-04-22', ETA: '2026-05-06', PER: '2026-08-12', ORI: '2026-10-21', LEO: '2026-11-17', GEM: '2026-12-14', URS: '2026-12-22' };
  for (const [code, day] of Object.entries(want)) {
    const p = Met.peakAfter(Met.SHOWERS.find((s) => s.code === code), new Date('2026-01-06T00:00:00Z'));
    assert(Math.abs(p - Date.parse(day + 'T12:00:00Z')) < 1.5 * 864e5, `${code} peak ${p.toISOString()}`);
  }
});
ok('meteor rates: Geminids active at their peak, radiant drifts, rate falls with the radiant and a bright sky', () => {
  const gem = Met.SHOWERS.find((s) => s.code === 'GEM'), d = new Date('2026-12-14T03:00:00Z'), st = Met.state(gem, d);
  assert(st.active && st.zhr > 120, 'GEM zhr ' + st.zhr);
  assert(!Met.activeOn(gem, new Date('2026-07-01T00:00:00Z')) && Met.activeOn(Met.SHOWERS.find((s) => s.code === 'QUA'), new Date('2027-01-02T00:00:00Z')), 'active windows, across new year');
  near(Met.state(gem, new Date('2026-12-10T03:00:00Z')).ra, 112 - 4, 0.5, 'radiant drift');
  near(Met.hourlyRate(100, 90, 6.5, 2.5), 100, 1e-9, 'ideal');
  near(Met.hourlyRate(100, 30, 6.5, 2.5), 50, 1e-9, 'radiant 30° up');
  near(Met.hourlyRate(100, 90, 5.5, 2.5), 40, 1e-9, 'one magnitude brighter sky');
  assert(Met.hourlyRate(100, -5, 6.5) === 0, 'radiant down');
  assert(Met.activeAt(d)[0].sh.code === 'GEM', 'Geminids lead in mid-December');
  assert(Met.SHOWERS.find((s) => s.code === 'ETA').wiki === 'Eta Aquariids' && Met.SHOWERS.find((s) => s.code === 'NTA').wiki === 'Taurids', 'Wikipedia titles');
});
console.log('meteors: all ok');

// ---------- double and variable stars (stars2.json) ----------
ok('double and variable star catalogue: showpieces and well-known variables are there with sane values', () => {
  const j = JSON.parse(require('fs').readFileSync(path.join(__dirname, '..', 'stars2.json'), 'utf8'));
  const d = Object.fromEntries(j.doubles.map((r) => [r[0], r])), v = Object.fromEntries(j.vars.map((r) => [r[0], r]));
  for (const n of ['Albireo', 'Mizar', 'Castor', 'Almach', 'Double Double']) assert(d[n] && d[n][6] === 0, 'showpiece ' + n);
  near(d.Albireo[1], 292.68, 0.05, 'Albireo RA'); near(d.Albireo[4], 34.6, 0.5, 'Albireo separation');
  assert(j.doubles.length > 1000 && j.doubles.every((r) => r[4] >= 1 && r[3] <= 7.5), 'doubles');
  near(v.Algol[6], 2.867, 0.001, 'Algol period'); assert(v.Mira && v.Mira[5] === 'M' && v.Mira[4] - v.Mira[3] > 5, 'Mira range');
  assert(j.vars.length > 300 && j.vars.every((r) => r[3] <= 8.5 && r[4] > r[3]), 'variables');
  assert(new Set(j.doubles.map((r) => r[0])).size > j.doubles.length * 0.9, 'labels mostly unique');
});
console.log('doubles and variables: all ok');

// ---------- eclipses and occultations (events.js) ----------
const Ev = require(path.join(__dirname, '..', 'events.js'));
ok('eclipses: the 2027 August solar eclipse from London and Madrid, and the 2028 New Year\'s Eve total lunar eclipse', () => {
  const lon = Ev.solarEclipses(51.5, -0.1, Date.parse('2026-12-04'), 1)[0], mad = Ev.solarEclipses(40.4, -3.7, Date.parse('2026-12-04'), 1)[0];
  assert(lon.kind === 'partial' && Math.abs(lon.peak - Date.parse('2027-08-02T09:00Z')) < 600e3 && lon.obscuration > 0.35 && lon.obscuration < 0.5, 'London');
  assert(mad.obscuration > lon.obscuration, 'Madrid sees more');
  const tot = Ev.lunarEclipses(51.5, -0.1, Date.parse('2026-12-04'), 3).find((e) => e.kind === 'total');
  assert(tot && tot.peak.toISOString().startsWith('2028-12-31'), 'total lunar eclipse ' + (tot && tot.peak.toISOString()));
});
ok('occultations: the Moon passes over the Pleiades on 21 December 2026 as seen from London, and not on another night', () => {
  const t = [{ name: 'Pleiades', r: 0.5, v: S.raDecToVec(56.75, 24.12), mag: 1.6 }];
  const o = Ev.occultations(51.5, -0.1, Date.parse('2026-12-21T12:00Z'), Date.parse('2026-12-22T12:00Z'), t, { planets: false });
  assert(o.length === 1 && o[0].start < o[0].mid && o[0].mid < o[0].end && o[0].moonAlt > 30, 'Pleiades');
  assert(!Ev.occultations(51.5, -0.1, Date.parse('2026-12-10T12:00Z'), Date.parse('2026-12-11T12:00Z'), t, { planets: false }).length, 'not on another night');
});
console.log('eclipses and occultations: all ok');

// ---------- your own horizon (2.34) ----------
ok('horizon: points join with straight lines through north, flat with none', () => {
  const flat = S.makeHorizon([]);
  assert(flat.altAt(123) === 0 && flat.max === 0, 'flat');
  // two palms in the south (up to 30°), a house in the north (12°)
  const hz = S.makeHorizon([[170, 2], [175, 30], [180, 2], [350, 12], [10, 12]]);
  near(hz.altAt(175), 30, 0.01, 'palm top'); near(hz.altAt(172.5), 16, 0.01, 'palm side');
  near(hz.altAt(0), 12, 0.01, 'house through north'); near(hz.altAt(355), 12, 0.01, 'house');
  near(hz.altAt(90), 7, 0.01, 'east: halfway between the house (12°) and the palms (2°)');
  assert(hz.blocked(S.azAltToEnu(175, 25)) && !hz.blocked(S.azAltToEnu(175, 35)) && !hz.blocked(S.azAltToEnu(90, 10)), 'blocked');
  assert(Math.abs(S.makeHorizon([[45, 7]]).altAt(300) - 7) < 1e-6, 'one point = flat');
});
ok('horizon: Tonight and the shooting plan leave out what the trees hide', () => {
  // from 25°N, M 42 transits low in the south: a 60° wall in the south hides it all night
  const night = S.nightSamples(new Date('2026-12-15T18:00:00-05:00'), 25, -80, 0);
  const m42 = { name: 'M 42', ra: 83.82, dec: -5.39, mag: 4, maj: 1, type: 'emission nebula' };
  const open = S.bestTonight([m42], night, { minAlt: 30 });
  const wall = S.makeHorizon([[100, 0], [110, 60], [250, 60], [260, 0]]);
  assert(open.length === 1, 'M 42 up with an open horizon');
  assert(S.bestTonight([m42], night, { minAlt: 30, horizon: wall }).length === 0, 'hidden behind the wall');
  const nights = [S.darkSamples(new Date('2026-12-15T17:00:00Z'), 25, -80, 0)];
  const p0 = S.planTrip([m42], nights, { minAlt: 20 }), p1 = S.planTrip([m42], nights, { minAlt: 20, horizon: wall });
  assert(p0[0].slots.some((s) => s.t === m42), 'planned with an open horizon');
  assert(!p1[0].slots.some((s) => s.t === m42) && !p1[0].backups.some((b) => b.t === m42), 'not planned behind the wall');
});
ok('horizon: simplify keeps the corners of a traced skyline', () => {
  const pts = []; for (let a = 0; a < 360; a += 0.5) pts.push([a, a >= 170 && a <= 180 ? 30 - 5.6 * Math.abs(a - 175) : 2]);
  const s = S.simplifyHorizon(pts, 0.4);
  assert(s.length < 12, 'few points: ' + s.length);
  const hz = S.makeHorizon(s); near(hz.altAt(175), 30, 0.5, 'palm top kept'); near(hz.altAt(90), 2, 0.5, 'flat kept');
  near(S.distKm(51.5, 0, 51.5, 0.01), 0.69, 0.02, 'distance');
});
console.log('your own horizon: all ok');
ok('horizon panorama: photos placed by the sensors land at the right azimuth and altitude', () => {
  // a 200×150 photo looking south, 10° up, with a bright square in its centre (so at az 180, alt 10)
  const fw = 200, fh = 150, data = new Uint8ClampedArray(fw * fh * 4);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const o = (y * fw + x) * 4, c = Math.abs(x - 100) < 6 && Math.abs(y - 75) < 6 ? 250 : 20; data[o] = data[o + 1] = data[o + 2] = c; data[o + 3] = 255; }
  const p = S.newPano(), f = 100 / Math.tan(25 * S.D2R); // 50° wide
  assert(S.panoAdd(p, { data, w: fw, h: fh, f, cam: S.cameraLookAt(180, 10) }) > 1000, 'covers pixels');
  const px = S.panoPixels(p), at = (az, alt) => px[S.panoAt(S.azAltToEnu(az, alt))];
  assert(at(180, 10) > 200 && at(176, 10) < 40 && at(180, 15) < 40, 'bright square at S 10°');
  assert(px[S.panoAt(S.azAltToEnu(0, 10)) + 3] === 0, 'north not covered');
  assert(px[S.panoAt(S.azAltToEnu(160, 10)) + 3] === 255 && px[S.panoAt(S.azAltToEnu(150, 10)) + 3] === 0, 'about 50° wide');
  // across north: a photo at az 0 fills both edges of the panorama
  const q = S.newPano(); S.panoAdd(q, { data, w: fw, h: fh, f, cam: S.cameraLookAt(0, 0) });
  const qp = S.panoPixels(q); assert(qp[S.panoAt(S.azAltToEnu(359, 0)) + 3] && qp[S.panoAt(S.azAltToEnu(1, 0)) + 3], 'wraps through north');
});
ok('horizon panorama: the skyline traced from a daylight photo finds the palms and the house', () => {
  const P = S.PANO, px = new Uint8ClampedArray(P.w * P.h * 4), rows = P.h, dH = (P.top - P.bot) / P.h;
  // blue sky getting paler down to the horizon; green ground below 0°; two palms in the south (up to 30° and 34°) and a roof at 12° in the north
  const solidTo = (az) => (Math.abs(az - 170) < 4 ? 30 - 1.5 * Math.abs(az - 170) : Math.abs(az - 188) < 3 ? 34 : az > 330 || az < 25 ? 12 : 0.5);
  for (let j = 0; j < rows; j++) for (let i = 0; i < P.w; i++) {
    const alt = P.top - (j + 0.5) * dH, az = (i + 0.5) * 360 / P.w, o = (j * P.w + i) * 4, n = (i * 7 + j * 13) % 9;
    if (alt < solidTo(az)) { px[o] = 40 + n; px[o + 1] = 60 + n; px[o + 2] = 35; } else { const p = Math.max(0, 1 - alt / 60); px[o] = 90 + 110 * p + n; px[o + 1] = 150 + 70 * p + n; px[o + 2] = 235; }
    px[o + 3] = 255;
  }
  const pts = S.traceSkyline(px), hz = S.makeHorizon(pts);
  assert(pts.length > 6 && pts.length < 60, 'a handful of corners: ' + pts.length);
  near(hz.altAt(170), 30, 1, 'palm 1'); near(hz.altAt(188), 34, 1, 'palm 2'); near(hz.altAt(0), 12, 1, 'roof'); near(hz.altAt(90), 0.5, 1, 'open east');
});
ok('horizon panorama: importing a photo sphere (with its compass heading) or a partial panorama', () => {
  const gp = S.parseGPano('<x GPano:FullPanoWidthPixels="8000" GPano:FullPanoHeightPixels="4000" GPano:CroppedAreaLeftPixels="0" GPano:CroppedAreaTopPixels="1000" GPano:PoseHeadingDegrees="90.0"/>');
  assert(gp && gp.fullW === 8000 && gp.top === 1000 && gp.heading === 90, 'GPano tags');
  // an 800×200 crop of a photo sphere, with a red column at the image centre (which faces east, heading 90)
  const w = 800, h = 200, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; data[o] = Math.abs(x - 400) < 3 ? 255 : 0; data[o + 3] = 255; }
  const m = S.panoImportMap(w, h, { fullW: 800, fullH: 400, top: 100, left: 0, heading: 90 });
  near(m.altTop, 45, 1e-9, 'top of the crop'); assert(m.sphere && m.heading, 'sphere');
  const px = S.panoFromImage({ data, w, h }, m), at = (az, alt) => S.panoAt(S.azAltToEnu(az, alt));
  assert(px[at(90, 10)] === 255 && px[at(100, 10)] === 0 && px[at(90, 10) + 3] === 255, 'centre faces east');
  assert(px[at(90, 50) + 3] === 0, 'above the crop is empty');
  // a partial panorama spanning 120°, north in its middle
  const pm = S.panoImportMap(1200, 300, null, 120);
  assert(!pm.sphere && Math.abs(pm.altTop - 15) < 1e-9, 'level, 15° above and below');
  const pp = S.panoFromImage({ data: new Uint8ClampedArray(1200 * 300 * 4).fill(255), w: 1200, h: 300 }, pm);
  assert(pp[at(0, 0) + 3] && pp[at(55, 0) + 3] && !pp[at(65, 0) + 3] && !pp[at(0, 20) + 3], 'covers 120° by 30°');
});

// ---------- find a dark sky (darksky.js, 2.45) ----------
const DK = require(path.join(__dirname, '..', 'darksky.js'));
ok('dark sky places: valid entries worldwide, nearest to Madrid, Teruel, La Palma, the Grand Canyon and Paranal, time zones', () => {
  const names = new Set();
  for (const s of DK.DARKSKY.sites) {
    assert(s.n && !names.has(s.n), 'unique name ' + s.n); names.add(s.n);
    assert(DK.DARKSKY.kinds[s.t] && DK.DARKSKY.countries[s.c], 'kind and country ' + s.n);
    assert(s.c !== 'ES' || (s.lat > 27 && s.lat < 44 && s.lon > -18.5 && s.lon < 4.5), 'inside Spain ' + s.n);
    assert(Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 180, 'coordinates ' + s.n);
    assert(new Intl.DateTimeFormat('en', { timeZone: DK.darkSiteTz(s) }), 'time zone ' + s.n);
    assert(s.sqm === undefined || (s.sqm > 20 && s.sqm < 22.1), 'sqm ' + s.n);
  }
  assert(DK.DARKSKY.sites.filter((s) => s.c === 'ES').length >= 65 && DK.DARKSKY.sites.length >= 240, 'Spain and the world');
  near(DK.darkDistKm(40.4168, -3.7038, 41.3874, 2.1686), 505, 5, 'Madrid to Barcelona');
  const mad = DK.darkSitesNear(40.4168, -3.7038);
  assert(mad[0].d < 100 && mad.every((s, i) => !i || s.d >= mad[i - 1].d), 'sorted by distance from Madrid');
  assert(DK.darkSitesNear(40.35, -1.1)[0].n === 'Javalambre Observatory' || DK.darkSitesNear(40.35, -1.1)[0].d < 40, 'Teruel');
  assert(DK.darkSitesNear(28.68, -17.80).slice(0, 3).some((s) => /La Palma|Roque/.test(s.n)), 'La Palma');
  const un = DK.darkSitesNear(null, null);
  assert(un[0].d === null && un.length === DK.DARKSKY.sites.length, 'no location: all, by name');
  assert(DK.darkSitesNear(36.1, -112.1)[0].n === 'Grand Canyon National Park' && DK.darkSiteTz(DK.darkSitesNear(36.1, -112.1)[0]) === 'America/Phoenix', 'Grand Canyon, Arizona time');
  assert(DK.darkSitesNear(-24.6, -70.4)[0].n === 'Paranal Observatory (VLT)', 'Atacama');
  assert(DK.darkSiteTz({ c: 'ES', lon: -16.5 }) === 'Atlantic/Canary' && DK.darkSiteTz({ c: 'ES', lon: -3 }) === 'Europe/Madrid', 'time zones');
});
console.log('find a dark sky: all ok');

// ---------- Messier planner and marathon (2.49) ----------
ok('Messier planner: hard objects from Madrid, none from 10°N, the night and the year ahead', () => {
  const objs = DATA.messier.map((m) => ({ name: m[0], ra: m[2], dec: m[3] })), lat = 40.42, lon = -3.70;
  const reach = (id, la) => S.messierReach(objs.find((o) => o.name === id).dec, la);
  assert(reach('M7', lat).level === 'hard' && Math.round(reach('M7', lat).maxAlt) === 15 && reach('M7', lat).dir === 'S', 'M 7 is hard, 15° due south');
  assert(reach('M83', lat).level === 'hard' && reach('M6', lat).level === 'hard', 'M 83 and M 6');
  assert(reach('M4', lat).level === 'low' && reach('M31', lat).level === 'ok', 'M 4 low, M 31 fine');
  assert(objs.every((o) => S.messierReach(o.dec, 10).level === 'ok'), 'everything climbs above 30° from 10°N');
  assert(reach('M81', -35).level === 'never' && reach('M81', -35).dir === 'N', 'M 81 never rises from 35°S');
  assert(reach('M7', 28.5).maxAlt > reach('M7', lat).maxAlt + 11, 'further south is higher');
  const night = S.darkSamples(S.localNoon('2026-12-06', lon), lat, lon, 0, 10), r = S.messierNight(objs, night, { minAlt: 20, lat });
  const m42 = r[41], m7 = r[6];
  assert(m42.hours > 5 && m42.bestAlt > 42 && m42.dir === 'S', 'M 42 well up on a December night: ' + JSON.stringify(m42));
  assert(m7.hours === 0, 'M 7 is not up in December');
  const y = S.messierYear(objs, lat, lon, '2026-12-06', { minAlt: 20 });
  assert(y.months.length === 12 && y.months[0].month === 11, 'twelve months from December');
  assert([5, 6].includes(y.objs[6].best), 'M 7 best in June or July (near its highest): ' + y.objs[6].best);
  assert([9, 10].includes(y.objs[30].best), 'M 31 best in October or November: ' + y.objs[30].best);
});

ok('Messier marathon: March from Madrid fits almost all, in setting order; best nights are in March or April', () => {
  const objs = DATA.messier.map((m) => ({ name: m[0], ra: m[2], dec: m[3] })), lat = 40.42, lon = -3.70;
  const m = S.messierMarathon(objs, S.localNoon('2027-03-09', lon), lat, lon, { minAlt: 10, slotMin: 4 });
  assert(m.list.length >= 104 && m.list.length + m.missed.length === 110, 'almost all fit: ' + m.list.length);
  assert(new Set(m.list.map((x) => x.i)).size === m.list.length, 'each object once');
  for (let k = 1; k < m.list.length; k++) assert(m.list[k].t - m.list[k - 1].t >= 4 * 60e3, 'four minutes each');
  for (const x of m.list) assert(x.until >= x.t && x.t >= m.start && x.t <= m.end, 'inside its window and the night');
  const pos = (id) => m.list.findIndex((x) => objs[x.i].name === id);
  assert(pos('M74') >= 0 && pos('M74') < 10 && pos('M77') < 10, 'M 74 and M 77 first, in the evening');
  assert(pos('M42') < pos('M13') && pos('M13') < pos('M75') && pos('M75') > 100, 'west to east: M 42, then M 13, then M 75 near the end');
  const nights = S.marathonNights(objs, lat, lon, '2026-12-06', { minAlt: 10, slotMin: 4 });
  const top = nights.reduce((a, b) => (b.count > a.count ? b : a));
  assert(nights.length >= 12 && /^2027-0[34]/.test(top.ymd) && top.moonFrac < 0.1, 'best marathon night in March or April: ' + top.ymd);
});
console.log('Messier planner: all ok');

ok('Messier best dates: the nights each object crosses the meridian in full dark, from Madrid and Cape Town', () => {
  const objs = DATA.messier.map((m) => ({ name: m[0], ra: m[2], dec: m[3] }));
  const md = S.messierBestDates(objs, 40.42, -3.70, '2026-12-06'), by = (id) => md[objs.findIndex((o) => o.name === id)];
  const m7 = by('M7');
  assert(/^2027-06-(0\d|1\d|2\d)/.test(m7.best) && m7.from < m7.best && m7.to > m7.best && Math.round(m7.maxAlt) === 15, 'M 7 at its best in June: ' + JSON.stringify(m7));
  const h = +new Intl.DateTimeFormat('en', { timeZone: 'Europe/Madrid', hour: 'numeric', hourCycle: 'h23' }).format(m7.at);
  assert(h >= 1 && h <= 3, 'M 7 highest after local midnight (summer time): ' + h);
  assert(/^2026-12-(1\d|2\d)/.test(by('M42').best) && /^2027-10/.test(by('M31').best), 'M 42 in December, M 31 in early October');
  assert(md.every((x) => x && x.days >= 60), 'every Messier object has at least two months of best dates from Madrid');
  const cpt = S.messierBestDates(objs, -33.92, 18.42, '2026-12-06');
  assert(cpt[objs.findIndex((o) => o.name === 'M81')] === null && cpt[6].maxAlt > 85, 'Cape Town: M 81 never rises, M 7 near the zenith');
});
console.log('Messier best dates: all ok');
