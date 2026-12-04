// Astro Traveller: artificial satellites. Pure functions, no DOM, no other scripts needed.
// SGP4 (near-Earth part) after Hoots & Roehrich, Spacetrack Report #3, as revised by Vallado, Crawford, Hujsak & Kelso
// (2006), "Revisiting Spacetrack Report #3", WGS-72 constants. Satellites with periods of 225 minutes or more
// (the deep-space SDP4 branch: GPS, geostationary) are skipped: they are not the ones that streak across a frame.
// Orbits (TLEs) come from CelesTrak (https://celestrak.org), by Dr T.S. Kelso.
(function (root) {
  'use strict';
  const PI = Math.PI, TWO_PI = 2 * PI, D2R = PI / 180, R2D = 180 / PI;
  // WGS-72
  const MU = 398600.8, RE = 6378.135, XKE = 60 / Math.sqrt(RE * RE * RE / MU), J2 = 0.001082616, J3 = -0.00000253881, J4 = -0.00000165597;
  const J3OJ2 = J3 / J2, X2O3 = 2 / 3;
  const fmod = (a, b) => a - b * Math.trunc(a / b);

  // ---------- reading orbits ----------
  // Implied-decimal TLE fields such as " 12345-4" (= 0.12345e-4).
  function expField(s) {
    s = s.trim(); if (!s) return 0;
    const m = s.match(/^([+-]?)(\d+)([+-]\d)$/);
    if (!m) return parseFloat(s) || 0;
    return (m[1] === '-' ? -1 : 1) * parseFloat('0.' + m[2]) * Math.pow(10, +m[3]);
  }
  // Epoch "YYDDD.DDDDDDDD" → ms since 1970
  function epochMs(s) {
    const yy = parseInt(s.slice(0, 2), 10), days = parseFloat(s.slice(2));
    return Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (days - 1) * 864e5;
  }
  // One satellite from its two-line elements. Returns null if the lines don't read as a TLE.
  function fromTle(name, l1, l2) {
    if (!l1 || !l2 || l1[0] !== '1' || l2[0] !== '2' || l1.length < 64 || l2.length < 63) return null;
    return init({
      name: String(name || '').trim() || l2.slice(2, 7).trim(), id: parseInt(l2.slice(2, 7), 10) || 0,
      epoch: epochMs(l1.slice(18, 32).trim()), bstar: expField(l1.slice(53, 61)),
      incl: parseFloat(l2.slice(8, 16)), raan: parseFloat(l2.slice(17, 25)), ecc: parseFloat('0.' + l2.slice(26, 33).trim()),
      argp: parseFloat(l2.slice(34, 42)), ma: parseFloat(l2.slice(43, 51)), n: parseFloat(l2.slice(52, 63)),
    });
  }
  // A text file of TLEs (with or without name lines) → satellites.
  function parseTleText(text) {
    const lines = String(text).split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l), out = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i][0] === '1' && lines[i + 1] && lines[i + 1][0] === '2' && /^1 \d|^1 [A-Z0-9]/.test(lines[i])) {
        const name = i > 0 && lines[i - 1][0] !== '1' && lines[i - 1][0] !== '2' ? lines[i - 1].replace(/^0 /, '') : '';
        const s = fromTle(name, lines[i], lines[i + 1]); if (s) out.push(s); i++;
      }
    }
    return out;
  }
  // The compact rows of satellites.json / starlink.json: [name, id, epoch ms, incl, raan, ecc, argp, M, n (rev/day), bstar]
  function fromRow(r) {
    return init({ name: r[0], id: r[1], epoch: r[2], incl: r[3], raan: r[4], ecc: r[5], argp: r[6], ma: r[7], n: r[8], bstar: r[9] });
  }
  function toRow(s) {
    const f = (x, d) => +x.toFixed(d);
    return [s.name, s.id, Math.round(s.epoch), f(s.incl, 4), f(s.raan, 4), f(s.ecc, 7), f(s.argp, 4), f(s.ma, 4), f(s.n, 8), +s.bstar.toPrecision(5)];
  }

  // ---------- SGP4 ----------
  function init(s) {
    s.ok = false;
    if (![s.epoch, s.incl, s.raan, s.ecc, s.argp, s.ma, s.n, s.bstar].every(isFinite) || s.n <= 0 || s.ecc < 0 || s.ecc >= 1) return s;
    const no = s.n * TWO_PI / 1440, ecco = s.ecc, inclo = s.incl * D2R;
    s.argpo = s.argp * D2R; s.nodeo = s.raan * D2R; s.mo = s.ma * D2R;
    // initl: un-Kozai the mean motion
    const eccsq = ecco * ecco, omeosq = 1 - eccsq, rteosq = Math.sqrt(omeosq), cosio = Math.cos(inclo), cosio2 = cosio * cosio;
    const ak = Math.pow(XKE / no, X2O3), d1 = 0.75 * J2 * (3 * cosio2 - 1) / (rteosq * omeosq);
    let del = d1 / (ak * ak);
    const adel = ak * (1 - del * del - del * (1 / 3 + 134 * del * del / 81));
    del = d1 / (adel * adel);
    const nou = no / (1 + del), ao = Math.pow(XKE / nou, X2O3), sinio = Math.sin(inclo), po = ao * omeosq;
    const con42 = 1 - 5 * cosio2, con41 = -con42 - cosio2 - cosio2, posq = po * po, rp = ao * (1 - ecco);
    if (TWO_PI / nou >= 225) return s; // deep space: not handled
    s.no = nou; s.ecco = ecco; s.inclo = inclo; s.con41 = con41; s.isimp = rp < 220 / RE + 1;
    let sfour = 78 / RE + 1, qzms24 = Math.pow((120 - 78) / RE, 4);
    const perige = (rp - 1) * RE;
    if (perige < 156) { sfour = perige < 98 ? 20 : perige - 78; qzms24 = Math.pow((120 - sfour) / RE, 4); sfour = sfour / RE + 1; }
    const pinvsq = 1 / posq, tsi = 1 / (ao - sfour), eta = ao * ecco * tsi, etasq = eta * eta, eeta = ecco * eta, psisq = Math.abs(1 - etasq);
    const coef = qzms24 * Math.pow(tsi, 4), coef1 = coef / Math.pow(psisq, 3.5);
    const cc2 = coef1 * nou * (ao * (1 + 1.5 * etasq + eeta * (4 + etasq)) + 0.375 * J2 * tsi / psisq * con41 * (8 + 3 * etasq * (8 + etasq)));
    const cc1 = s.bstar * cc2, cc3 = ecco > 1e-4 ? -2 * coef * tsi * J3OJ2 * nou * sinio / ecco : 0, x1mth2 = 1 - cosio2;
    s.cc1 = cc1; s.eta = eta; s.x1mth2 = x1mth2; s.x7thm1 = 7 * cosio2 - 1;
    s.cc4 = 2 * nou * coef1 * ao * omeosq * (eta * (2 + 0.5 * etasq) + ecco * (0.5 + 2 * etasq) - J2 * tsi / (ao * psisq) *
      (-3 * con41 * (1 - 2 * eeta + etasq * (1.5 - 0.5 * eeta)) + 0.75 * x1mth2 * (2 * etasq - eeta * (1 + etasq)) * Math.cos(2 * s.argpo)));
    s.cc5 = 2 * coef1 * ao * omeosq * (1 + 2.75 * (etasq + eeta) + eeta * etasq);
    const cosio4 = cosio2 * cosio2, temp1 = 1.5 * J2 * pinvsq * nou, temp2 = 0.5 * temp1 * J2 * pinvsq, temp3 = -0.46875 * J4 * pinvsq * pinvsq * nou;
    s.mdot = nou + 0.5 * temp1 * rteosq * con41 + 0.0625 * temp2 * rteosq * (13 - 78 * cosio2 + 137 * cosio4);
    s.argpdot = -0.5 * temp1 * con42 + 0.0625 * temp2 * (7 - 114 * cosio2 + 395 * cosio4) + temp3 * (3 - 36 * cosio2 + 49 * cosio4);
    const xhdot1 = -temp1 * cosio;
    s.nodedot = xhdot1 + (0.5 * temp2 * (4 - 19 * cosio2) + 2 * temp3 * (3 - 7 * cosio2)) * cosio;
    s.omgcof = s.bstar * cc3 * Math.cos(s.argpo);
    s.xmcof = ecco > 1e-4 ? -X2O3 * coef * s.bstar / eeta : 0;
    s.nodecf = 3.5 * omeosq * xhdot1 * cc1; s.t2cof = 1.5 * cc1;
    s.xlcof = -0.25 * J3OJ2 * sinio * (3 + 5 * cosio) / (Math.abs(cosio + 1) > 1.5e-12 ? 1 + cosio : 1.5e-12);
    s.aycof = -0.5 * J3OJ2 * sinio;
    s.delmo = Math.pow(1 + eta * Math.cos(s.mo), 3); s.sinmao = Math.sin(s.mo);
    if (!s.isimp) {
      const cc1sq = cc1 * cc1, d2 = 4 * ao * tsi * cc1sq, temp = d2 * tsi * cc1 / 3, d3 = (17 * ao + sfour) * temp;
      const d4 = 0.5 * temp * ao * tsi * (221 * ao + 31 * sfour) * cc1;
      s.d2 = d2; s.d3 = d3; s.d4 = d4; s.t3cof = d2 + 2 * cc1sq; s.t4cof = 0.25 * (3 * d3 + cc1 * (12 * d2 + 10 * cc1sq));
      s.t5cof = 0.2 * (3 * d4 + 12 * cc1 * d3 + 6 * d2 * d2 + 15 * cc1sq * (2 * d2 + cc1sq));
    }
    s.ok = true;
    return s;
  }
  // Position (km, TEME frame) tsince minutes after the epoch, or null if the orbit has decayed or fails.
  function sgp4(s, t) {
    if (!s.ok) return null;
    const xmdf = s.mo + s.mdot * t, argpdf = s.argpo + s.argpdot * t, nodedf = s.nodeo + s.nodedot * t, t2 = t * t;
    let argpm = argpdf, mm = xmdf, nodem = nodedf + s.nodecf * t2, tempa = 1 - s.cc1 * t, tempe = s.bstar * s.cc4 * t, templ = s.t2cof * t2;
    if (!s.isimp) {
      const delomg = s.omgcof * t, delm = s.xmcof * (Math.pow(1 + s.eta * Math.cos(xmdf), 3) - s.delmo), temp = delomg + delm;
      mm = xmdf + temp; argpm = argpdf - temp;
      const t3 = t2 * t, t4 = t3 * t;
      tempa = tempa - s.d2 * t2 - s.d3 * t3 - s.d4 * t4;
      tempe += s.bstar * s.cc5 * (Math.sin(mm) - s.sinmao);
      templ += s.t3cof * t3 + t4 * (s.t4cof + t * s.t5cof);
    }
    const am = Math.pow(XKE / s.no, X2O3) * tempa * tempa, nm = XKE / Math.pow(am, 1.5);
    let em = s.ecco - tempe;
    if (em >= 1 || em < -0.001 || am < 0.95) return null;
    if (em < 1e-6) em = 1e-6;
    mm += s.no * templ;
    let xlm = mm + argpm + nodem;
    nodem = fmod(nodem, TWO_PI); argpm = fmod(argpm, TWO_PI); xlm = fmod(xlm, TWO_PI);
    mm = fmod(xlm - argpm - nodem, TWO_PI);
    const sinip = Math.sin(s.inclo), cosip = Math.cos(s.inclo);
    // long-period periodics
    const axnl = em * Math.cos(argpm);
    let temp = 1 / (am * (1 - em * em));
    const aynl = em * Math.sin(argpm) + temp * s.aycof, xl = mm + argpm + nodem + temp * s.xlcof * axnl;
    // Kepler's equation
    const u = fmod(xl - nodem, TWO_PI);
    let eo1 = u, tem5 = 9999.9, ktr = 1, sineo1 = 0, coseo1 = 0;
    while (Math.abs(tem5) >= 1e-12 && ktr <= 10) {
      sineo1 = Math.sin(eo1); coseo1 = Math.cos(eo1);
      tem5 = 1 - coseo1 * axnl - sineo1 * aynl;
      tem5 = (u - aynl * coseo1 + axnl * sineo1 - eo1) / tem5;
      if (Math.abs(tem5) >= 0.95) tem5 = tem5 > 0 ? 0.95 : -0.95;
      eo1 += tem5; ktr++;
    }
    // short-period periodics
    const ecose = axnl * coseo1 + aynl * sineo1, esine = axnl * sineo1 - aynl * coseo1, el2 = axnl * axnl + aynl * aynl, pl = am * (1 - el2);
    if (pl < 0) return null;
    const rl = am * (1 - ecose), betal = Math.sqrt(1 - el2);
    temp = esine / (1 + betal);
    const sinu = am / rl * (sineo1 - aynl - axnl * temp), cosu = am / rl * (coseo1 - axnl + aynl * temp);
    let su = Math.atan2(sinu, cosu);
    const sin2u = (cosu + cosu) * sinu, cos2u = 1 - 2 * sinu * sinu;
    temp = 1 / pl;
    const temp1 = 0.5 * J2 * temp, temp2 = temp1 * temp;
    const mrt = rl * (1 - 1.5 * temp2 * betal * s.con41) + 0.5 * temp1 * s.x1mth2 * cos2u;
    if (mrt < 1 || mrt > 12) return null; // decayed, or far beyond where these elements mean anything
    su -= 0.25 * temp2 * s.x7thm1 * sin2u;
    const xnode = nodem + 1.5 * temp2 * cosip * sin2u, xinc = s.inclo + 1.5 * temp2 * cosip * sinip * cos2u;
    const sinsu = Math.sin(su), cossu = Math.cos(su), snod = Math.sin(xnode), cnod = Math.cos(xnode), sini = Math.sin(xinc), cosi = Math.cos(xinc);
    const xmx = -snod * cosi, xmy = cnod * cosi, k = mrt * RE;
    return [(xmx * sinsu + cnod * cossu) * k, (xmy * sinsu + snod * cossu) * k, sini * sinsu * k];
  }
  const posAt = (s, ms) => sgp4(s, (ms - s.epoch) / 60e3);

  // ---------- where it is seen from ----------
  // Greenwich mean sidereal time (radians), IAU 1982.
  function gmst(ms) {
    const tut1 = (ms / 864e5 + 2440587.5 - 2451545) / 36525;
    const sec = -6.2e-6 * tut1 * tut1 * tut1 + 0.093104 * tut1 * tut1 + (876600 * 3600 + 8640184.812866) * tut1 + 67310.54841;
    let g = fmod(sec * D2R / 240, TWO_PI); if (g < 0) g += TWO_PI;
    return g;
  }
  // The observer (WGS-84), with their east/north/up directions in Earth-fixed axes.
  function observer(lat, lon, hKm) {
    const f = lat * D2R, l = lon * D2R, sf = Math.sin(f), cf = Math.cos(f), sl = Math.sin(l), cl = Math.cos(l);
    const a = 6378.137, e2 = 0.00669437999, N = a / Math.sqrt(1 - e2 * sf * sf), h = hKm || 0;
    return { lat, lon, ecef: [(N + h) * cf * cl, (N + h) * cf * sl, (N * (1 - e2) + h) * sf], E: [-sl, cl, 0], N: [-sf * cl, -sf * sl, cf], U: [cf * cl, cf * sl, sf] };
  }
  // Rough Sun direction (unit vector, equator and equinox of date), good to about 0.01°.
  function sunDir(ms) {
    const n = ms / 864e5 + 2440587.5 - 2451545, L = (280.460 + 0.9856474 * n) * D2R, g = (357.528 + 0.9856003 * n) * D2R;
    const lam = L + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R, eps = (23.439 - 4e-7 * n) * D2R;
    return [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)];
  }
  // Is a point (km, Earth-centred) in sunlight? Earth's shadow as a cylinder, a little widened for the atmosphere.
  function sunlit(p, sun) {
    const d = p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2];
    if (d > 0) return true;
    const x = p[0] - d * sun[0], y = p[1] - d * sun[1], z = p[2] - d * sun[2];
    return x * x + y * y + z * z > 6420 * 6420;
  }
  // A time "frame": sidereal angle, Sun direction and the observer in inertial axes, shared by every satellite at that moment.
  function moment(obs, ms) {
    const g = gmst(ms), c = Math.cos(g), s = Math.sin(g), rot = (v) => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
    const sun = sunDir(ms), E = rot(obs.E), N = rot(obs.N), U = rot(obs.U);
    return { ms, pos: rot(obs.ecef), E, N, U, sun, sunAlt: Math.asin(sun[0] * U[0] + sun[1] * U[1] + sun[2] * U[2]) * R2D };
  }
  // Where a satellite is seen at a moment: ENU unit vector, alt/az, range (km), sunlit, and the inertial direction
  // (equator of date) for checking against a telescope frame. null if it can't be worked out.
  function look(s, m) {
    const p = posAt(s, m.ms); if (!p) return null;
    const dx = p[0] - m.pos[0], dy = p[1] - m.pos[1], dz = p[2] - m.pos[2], r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const ux = dx / r, uy = dy / r, uz = dz / r;
    const e = ux * m.E[0] + uy * m.E[1] + uz * m.E[2], n = ux * m.N[0] + uy * m.N[1] + uz * m.N[2], u = ux * m.U[0] + uy * m.U[1] + uz * m.U[2];
    let az = Math.atan2(e, n) * R2D; if (az < 0) az += 360;
    return { enu: [e, n, u], dir: [ux, uy, uz], alt: Math.asin(Math.max(-1, Math.min(1, u))) * R2D, az, range: r, p, lit: sunlit(p, m.sun) };
  }
  // Brightness: standard magnitude (at 1000 km, half lit) scaled for distance and phase (a diffuse sphere).
  function magnitude(std, lk, m) {
    if (!lk.lit) return null;
    // phase angle Sun–satellite–observer: satellite → Sun is `sun`, satellite → observer is -dir
    const ph = Math.acos(Math.max(-1, Math.min(1, -(lk.dir[0] * m.sun[0] + lk.dir[1] * m.sun[1] + lk.dir[2] * m.sun[2]))));
    const F = ((PI - ph) * Math.cos(ph) + Math.sin(ph)) / PI;
    return std + 5 * Math.log10(lk.range / 1000) - 2.5 * Math.log10(Math.max(F, 1e-3) * PI);
  }

  // ---------- passes ----------
  // Visible passes between from and to (ms): satellite at least minAlt up, in sunlight, with the Sun at least 6° down.
  // Each: start/top/end {ms, alt, az}, brightest magnitude. step in seconds.
  function passes(s, obs, from, to, opt) {
    const o = Object.assign({ minAlt: 10, sunMax: -6, step: 30, std: 4 }, opt || {}), out = [];
    const vis = (ms) => { const m = moment(obs, ms), lk = look(s, m); return lk && lk.alt >= o.minAlt && lk.lit && m.sunAlt <= o.sunMax ? { lk, m } : null; };
    const edge = (a, b, want) => { for (let i = 0; i < 6; i++) { const c = (a + b) / 2; if (!!vis(c) === want) b = c; else a = c; } return b; };
    let cur = null, prevT = from, prevVis = !!vis(from);
    if (prevVis) cur = { start: from, cut: true, top: null, mag: 99 };
    for (let t = from; t <= to; t += o.step * 1000) {
      const v = vis(t);
      if (v && !cur) cur = { start: edge(prevT, t, true), top: null, mag: 99 };
      if (v) {
        if (!cur.top || v.lk.alt > cur.top.alt) cur.top = { ms: t, alt: v.lk.alt, az: v.lk.az };
        const mg = magnitude(o.std, v.lk, v.m); if (mg !== null && mg < cur.mag) cur.mag = mg;
      }
      if (!v && cur) { cur.end = edge(t, prevT, true); out.push(cur); cur = null; }
      prevT = t; prevVis = !!v;
    }
    if (cur) { cur.end = prevT; out.push(cur); }
    for (const p of out) {
      const a = look(s, moment(obs, p.start)), b = look(s, moment(obs, p.end));
      p.startAz = a ? a.az : null; p.startAlt = a ? a.alt : null; p.endAz = b ? b.az : null; p.endAlt = b ? b.alt : null;
    }
    return out.filter((p) => p.top);
  }

  // ---------- satellites crossing a telescope frame ----------
  // Angle (degrees) between direction c and the great-circle arc from a to b (unit vectors), and where along it (0..1).
  function arcDist(a, b, c) {
    let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0];
    const nl = Math.hypot(nx, ny, nz), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], ang = (u, v) => Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * R2D;
    if (nl < 1e-12) return { d: ang(a, c), f: 0 };
    nx /= nl; ny /= nl; nz /= nl;
    const s = c[0] * nx + c[1] * ny + c[2] * nz; // sine of distance from the full great circle
    const q = [c[0] - s * nx, c[1] - s * ny, c[2] - s * nz], ql = Math.hypot(q[0], q[1], q[2]);
    if (ql > 1e-12) {
      const qq = [q[0] / ql, q[1] / ql, q[2] / ql], ab = ang(a, b), aq = ang(a, qq), qb = ang(qq, b);
      if (Math.abs(aq + qb - ab) < 1e-6) return { d: Math.asin(Math.min(1, Math.abs(s))) * R2D, f: ab > 0 ? aq / ab : 0 };
    }
    const da = ang(a, c), db = ang(b, c);
    return da < db ? { d: da, f: 0 } : { d: db, f: 1 };
  }
  // Satellites that cross within radius° of a direction (unit vector, equator of date) between from and to (ms), in
  // sunlight, while the target is at least minAlt up. Works in two passes so thousands of satellites stay quick: a
  // coarse one finds who is above the horizon, then a fine one follows just those. Returns [{sat, ms, sep, alt, mag}].
  // budget: optional {until: ms} to stop early (the result then has .partial).
  function crossings(sats, obs, target, from, to, radius, opt) {
    const o = Object.assign({ minAlt: 0, coarse: 120, fine: 8, std: 5 }, opt || {}), out = [];
    const coarseT = []; for (let t = from; t <= to + o.coarse * 1000; t += o.coarse * 1000) coarseT.push(moment(obs, t));
    const fineCache = new Map(), fineM = (t) => { let m = fineCache.get(t); if (!m) { m = moment(obs, t); fineCache.set(t, m); } return m; };
    for (const s of sats) {
      if (!s.ok) continue;
      // coarse: which coarse steps have it above the horizon (padded by one either side)
      const up = [];
      for (let i = 0; i < coarseT.length; i++) { const lk = look(s, coarseT[i]); if (lk && lk.alt > -8) up.push(i); }
      if (!up.length) continue;
      const spans = [];
      for (const i of up) { const a = Math.max(from, coarseT[i].ms - o.coarse * 1000), b = Math.min(to, coarseT[i].ms + o.coarse * 1000); const last = spans[spans.length - 1]; if (last && a <= last[1]) last[1] = Math.max(last[1], b); else if (a < b) spans.push([a, b]); }
      for (const [a, b] of spans) {
        let prev = null, best = null;
        for (let t = a - (a - from) % (o.fine * 1000); t <= b; t += o.fine * 1000) {
          const m = fineM(t), lk = look(s, m);
          if (prev && lk && lk.lit && prev.lk.lit && (lk.alt > 0 || prev.lk.alt > 0)) {
            const r = arcDist(prev.lk.dir, lk.dir, target);
            if (r.d <= radius && (!best || r.d < best.sep)) best = { sat: s, ms: prev.m.ms + r.f * (m.ms - prev.m.ms), sep: r.d, alt: lk.alt, mag: magnitude(s.std !== undefined ? s.std : o.std, lk, m) };
          }
          prev = lk ? { lk, m } : null;
        }
        if (best) { out.push(best); best = null; }
      }
      if (o.until && Date.now() > o.until) { out.partial = true; break; }
    }
    return out.sort((x, y) => x.ms - y.ms);
  }
  // The same orbit without atmospheric drag: for counting satellites statistically on dates months from when the
  // orbits were measured, where drag would have wrecked the propagation (each one's own position is long lost then,
  // but its shell, tilt, height and the turning of its orbit plane still hold).
  function noDrag(s) {
    return init({ name: s.name, id: s.id, std: s.std, which: s.which, epoch: s.epoch, incl: s.incl, raan: s.raan, ecc: s.ecc, argp: s.argp, ma: s.ma, n: s.n, bstar: 0 });
  }
  // How many satellites are in sunlight and at least minAlt up at a moment (e.g. Starlink after dusk).
  function litCount(sats, obs, ms, minAlt) {
    const m = moment(obs, ms); let n = 0;
    if (m.sunAlt > -6) return null; // still twilight: not meaningful
    for (const s of sats) { const lk = look(s, m); if (lk && lk.lit && lk.alt >= (minAlt || 30)) n++; }
    return n;
  }

  // Standard magnitudes where known (ISS, Tiangong, Hubble, Fermi); the crewed stations kept from CelesTrak's "stations" list.
  const STD = { 25544: -1.8, 48274: -0.8, 20580: 2.2, 33053: 4.0 };
  const STATIONS = new Set([25544, 48274]);
  const api = { STD, STATIONS, fromTle, parseTleText, fromRow, toRow, sgp4, posAt, gmst, observer, sunDir, sunlit, moment, look, magnitude, passes, arcDist, crossings, noDrag, litCount, RE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Sat = api;
})(typeof window !== 'undefined' ? window : globalThis);
