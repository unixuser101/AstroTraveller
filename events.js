// Astro Traveller: eclipses and lunar occultations. Pure functions, no DOM; uses Astronomy Engine (global `Astronomy`).
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, A = () => root.Astronomy;
  const vec = (ra, dec) => { const a = ra * D2R, d = dec * D2R; return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]; };
  const sep = (u, v) => Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) * R2D;
  const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

  // Where the Moon (or a planet) is seen from an observer: J2000 unit vector, altitude, and for the Moon its radius (degrees)
  function seen(body, d, obs) {
    const e = A().Equator(body, d, obs, false, true), q = A().Equator(body, d, obs, true, true), h = A().Horizon(d, obs, q.ra, q.dec, null);
    const out = { v: vec(e.ra * 15, e.dec), alt: h.altitude, az: h.azimuth };
    if (body === 'Moon') out.r = Math.asin(1737.4 / (e.dist * 149597870.7)) * R2D;
    return out;
  }
  const altOf = (body, d, obs) => { const e = A().Equator(body, d, obs, true, true); return A().Horizon(d, obs, e.ra, e.dec, null).altitude; };

  // Lunar occultations seen from (lat, lon) between from and to (ms). targets: [{name, v (J2000 unit vector), mag, r?}] (stars and
  // clusters; r = radius in degrees for an extended target) plus the planets. Returns [{name, kind, start, end, mid, moonAlt,
  // moonAz, sunAlt, graze}] where start/end are when it goes behind the Moon and comes back (null if it only grazes).
  function occultations(lat, lon, from, to, targets, opt) {
    const o = Object.assign({ step: 2 * 3600e3, planets: true }, opt || {});
    const obs = new (A().Observer)(lat, lon, 0), out = [];
    const list = targets.map((t) => Object.assign({ kind: 'star' }, t)).concat(o.planets ? PLANETS.map((name) => ({ name, kind: 'planet' })) : []);
    const where = (t, d) => (t.kind === 'planet' ? seen(t.name, d, obs).v : t.v);
    for (let t0 = from; t0 < to; t0 += o.step) {
      const m0 = seen('Moon', new Date(t0), obs);
      for (const t of list) {
        if (sep(m0.v, where(t, new Date(t0))) > 2.2 + (t.r || 0)) continue;
        // closest approach within this step (golden-section search on the separation)
        const f = (ms) => { const d = new Date(ms), m = seen('Moon', d, obs); return { s: sep(m.v, where(t, d)), m }; };
        let a = t0 - o.step / 2, b = t0 + o.step;
        for (let i = 0; i < 28; i++) { const c1 = a + (b - a) * 0.382, c2 = a + (b - a) * 0.618; if (f(c1).s < f(c2).s) b = c2; else a = c1; }
        const tm = (a + b) / 2, best = f(tm), R = best.m.r + (t.r || 0);
        if (best.s > R || tm < from || tm > to) continue;
        if (out.some((x) => x.name === t.name && Math.abs(x.mid - tm) < 6 * 3600e3)) continue;
        const edge = (lo, hi, inside) => { for (let i = 0; i < 24; i++) { const c = (lo + hi) / 2, q = f(c); if ((q.s <= q.m.r + (t.r || 0)) === inside) hi = c; else lo = c; } return (lo + hi) / 2; };
        const start = edge(tm - 3 * 3600e3, tm, true), end = edge(tm + 3 * 3600e3, tm, true);
        const sunAlt = altOf('Sun', new Date(tm), obs);
        out.push({ name: t.name, kind: t.kind, mag: t.mag, start: new Date(start), end: new Date(end), mid: new Date(tm), moonAlt: best.m.alt, moonAz: best.m.az,
          startAlt: altOf('Moon', new Date(start), obs), endAlt: altOf('Moon', new Date(end), obs), sunAlt, extended: !!t.r, graze: best.s > R - best.m.r * 0.15 });
      }
    }
    return out.sort((x, y) => x.mid - y.mid);
  }

  // Lunar eclipses in the coming `years`, with whether the Moon is up from (lat, lon) during the eclipse.
  function lunarEclipses(lat, lon, from, years) {
    const obs = new (A().Observer)(lat, lon, 0), out = [];
    let e = A().SearchLunarEclipse(new Date(from));
    while (e && e.peak.date - from < years * 365.25 * 864e5) {
      const pk = e.peak.date, sd = e.sd_partial || e.sd_penum, a = new Date(pk - sd * 60e3), b = new Date(+pk + sd * 60e3);
      const alts = [a, pk, b].map((d) => altOf('Moon', d, obs));
      out.push({ kind: e.kind, peak: pk, start: a, end: b, sdTotal: e.sd_total, sdPartial: e.sd_partial, obscuration: e.obscuration,
        moonAlt: alts[1], visible: alts.some((x) => x > 0), sunAltPeak: altOf('Sun', pk, obs) });
      e = A().NextLunarEclipse(e.peak);
    }
    return out;
  }
  // Solar eclipses seen from (lat, lon) in the coming `years` with the Sun up: kind here (partial, annular, total), peak,
  // how much of the Sun is covered and the Sun's height. Also the next eclipses anywhere on Earth for context.
  function solarEclipses(lat, lon, from, years) {
    const obs = new (A().Observer)(lat, lon, 0), out = [];
    let e = A().SearchLocalSolarEclipse(new Date(from), obs);
    while (e && e.peak.time.date - from < years * 365.25 * 864e5) {
      const alt = Math.max(e.peak.altitude, e.partial_begin.altitude, e.partial_end.altitude);
      if (alt > 0) out.push({ kind: e.kind, peak: e.peak.time.date, start: e.partial_begin.time.date, end: e.partial_end.time.date, sunAlt: e.peak.altitude, obscuration: e.obscuration });
      e = A().NextLocalSolarEclipse(e.peak.time, obs);
    }
    return out;
  }
  function globalSolar(from, n) {
    const out = []; let e = A().SearchGlobalSolarEclipse(new Date(from));
    for (let i = 0; i < n && e; i++) { out.push({ kind: e.kind, peak: e.peak.date, lat: e.latitude, lon: e.longitude }); e = A().NextGlobalSolarEclipse(e.peak); }
    return out;
  }
  const api = { occultations, lunarEclipses, solarEclipses, globalSolar, PLANETS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Events = api;
})(typeof window !== 'undefined' ? window : globalThis);
