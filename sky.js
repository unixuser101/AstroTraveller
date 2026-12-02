// MySkyView: sky maths. Pure functions, no DOM. Uses Astronomy Engine (global `Astronomy`).
// Frames: ENU = East, North, Up unit vectors. EQJ = J2000 equatorial.
(function (root) {
  'use strict';
  const A = root.Astronomy || (typeof require !== 'undefined' ? require('./vendor/astronomy.min.js') : null);
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const wrap360 = (a) => ((a % 360) + 360) % 360;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  function raDecToVec(raDeg, decDeg) {
    const r = raDeg * D2R, d = decDeg * D2R, c = Math.cos(d);
    return [c * Math.cos(r), c * Math.sin(r), Math.sin(d)];
  }
  function azAltToEnu(az, alt) {
    const a = az * D2R, h = alt * D2R, c = Math.cos(h);
    return [c * Math.sin(a), c * Math.cos(a), Math.sin(h)];
  }
  function enuToAzAlt(v) {
    return { az: wrap360(Math.atan2(v[0], v[1]) * R2D), alt: Math.asin(clamp(v[2], -1, 1)) * R2D };
  }

  // 3x3 matrix (row-major, flat Float64Array(9)) taking EQJ vectors to ENU for this place and time.
  // Includes precession and nutation (via Astronomy Engine); no refraction.
  function eqjToEnu(date, lat, lon, height) {
    const obs = new A.Observer(lat, lon, height || 0);
    const rot = A.Rotation_EQJ_HOR(date, obs).rot; // HOR: x=north, y=west, z=zenith; out_i = sum_j rot[j][i] in_j
    const m = new Float64Array(9);
    for (let j = 0; j < 3; j++) {
      m[0 * 3 + j] = -rot[j][1]; // East = -West
      m[1 * 3 + j] = rot[j][0];  // North
      m[2 * 3 + j] = rot[j][2];  // Up
    }
    return m;
  }
  const mulMV = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const mulMtV = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];

  // ---------- cameras ----------
  // A camera is {f, r, u}: forward, screen-right and screen-up unit vectors in ENU.
  function cameraLookAt(az, alt) {
    const f = azAltToEnu(az, alt);
    const r = [Math.cos(az * D2R), -Math.sin(az * D2R), 0];
    return { f, r, u: cross(r, f) };
  }

  // W3C DeviceOrientation (alpha, beta, gamma, deg) -> camera looking out of the phone's back,
  // screen-up = top edge of the phone. headingCorr (deg, clockwise) turns the compass frame
  // (magnetic north) into true north: pass declination + any user calibration.
  function cameraFromOrientation(alpha, beta, gamma, headingCorr) {
    const cA = Math.cos(alpha * D2R), sA = Math.sin(alpha * D2R);
    const cB = Math.cos(beta * D2R), sB = Math.sin(beta * D2R);
    const cG = Math.cos(gamma * D2R), sG = Math.sin(gamma * D2R);
    const X = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG]; // device x (right)
    const Y = [-cB * sA, cA * cB, sB];                                     // device y (top)
    const Z = [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG];   // device z (out of screen)
    const turn = (v) => {
      const d = (headingCorr || 0) * D2R, c = Math.cos(d), s = Math.sin(d);
      return [v[0] * c + v[1] * s, v[1] * c - v[0] * s, v[2]];
    };
    return { f: turn([-Z[0], -Z[1], -Z[2]]), r: turn(X), u: turn(Y) };
  }

  // Blend camera b into a (exponential smoothing), keeping it orthonormal.
  function smoothCamera(a, b, k) {
    if (!a) return b;
    // Avoid averaging across a flip (e.g. after a big jump): snap instead.
    if (dot(a.f, b.f) < 0.5) return b;
    const f = norm(a.f.map((x, i) => x + (b.f[i] - x) * k));
    let u = a.u.map((x, i) => x + (b.u[i] - x) * k);
    u = norm(u.map((x, i) => x - dot(u, f) * f[i]));
    return { f, r: cross(f, u), u };
  }

  // Stereographic projection centred on the camera. Returns screen units (1 unit = 2*tan(theta/2)).
  function project(v, cam) {
    const z = dot(v, cam.f);
    if (z < -0.9) return null;
    const k = 2 / (1 + z);
    return { x: dot(v, cam.r) * k, y: dot(v, cam.u) * k, z };
  }
  function unproject(x, y, cam) {
    const p2 = x * x + y * y, c = (4 - p2) / (4 + p2), s = (1 + c) / 2;
    const a = x * s, b = y * s;
    return [a * cam.r[0] + b * cam.u[0] + c * cam.f[0], a * cam.r[1] + b * cam.u[1] + c * cam.f[1], a * cam.r[2] + b * cam.u[2] + c * cam.f[2]];
  }
  // Screen units needed to span a field of view of fovDeg across.
  const fovUnits = (fovDeg) => 4 * Math.tan(fovDeg * D2R / 4);

  // ---------- Solar system ----------
  const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus'];
  function bodyPosition(name, date, obs) {
    const eq = A.Equator(name, date, obs, true, true);
    const hor = A.Horizon(date, obs, eq.ra, eq.dec, 'normal');
    return { az: hor.azimuth, alt: hor.altitude };
  }
  function solarSystem(date, lat, lon, height) {
    const obs = new A.Observer(lat, lon, height || 0);
    const out = [];
    for (const name of PLANETS) {
      const p = bodyPosition(name, date, obs);
      const ill = A.Illumination(name, date);
      out.push({ name, kind: 'planet', az: p.az, alt: p.alt, mag: ill.mag });
    }
    const m = bodyPosition('Moon', date, obs), mi = A.Illumination('Moon', date);
    const s = bodyPosition('Sun', date, obs);
    // Position angle of the Moon's bright limb: direction towards the Sun, in the horizontal frame.
    out.push({ name: 'Moon', kind: 'moon', az: m.az, alt: m.alt, mag: mi.mag, frac: mi.phase_fraction,
      phaseAngle: A.MoonPhase(date), sunAz: s.az, sunAlt: s.alt });
    out.push({ name: 'Sun', kind: 'sun', az: s.az, alt: s.alt, mag: -26.7 });
    return out;
  }

  // Phase name from Moon ecliptic phase angle (0 new, 90 first quarter, 180 full, 270 last quarter).
  function moonPhaseName(angle) {
    const n = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
    return n[Math.round(wrap360(angle) / 45) % 8];
  }

  // Tonight's dark window and Moon/planet rise-set, searched from `date` (local evening if daytime).
  function tonight(date, lat, lon, height) {
    const obs = new A.Observer(lat, lon, height || 0);
    const t = (x) => (x ? x.date : null);
    const sunNow = bodyPosition('Sun', date, obs).alt;
    // Start from now if it's already dark-ish, else from now (next dusk will be found).
    const start = sunNow < -18 ? new Date(date.getTime() - 14 * 3600e3) : date;
    let darkStart = t(A.SearchAltitude('Sun', obs, -1, start, 1.5, -18));
    let darkEnd = darkStart ? t(A.SearchAltitude('Sun', obs, +1, darkStart, 1.5, -18)) : null;
    if (sunNow < -18 && darkEnd && darkStart && darkStart > date) { darkStart = null; }
    const sunset = t(A.SearchRiseSet('Sun', obs, -1, sunNow < -0.8 ? new Date(date.getTime() - 16 * 3600e3) : date, 1.5));
    const sunrise = t(A.SearchRiseSet('Sun', obs, +1, date, 1.5));
    const moonrise = t(A.SearchRiseSet('Moon', obs, +1, date, 1.2));
    const moonset = t(A.SearchRiseSet('Moon', obs, -1, date, 1.2));
    // Polar night/day: no -18 crossing
    const noDark = !darkStart && !darkEnd && sunNow > -18;
    return { darkStart, darkEnd, sunset, sunrise, moonrise, moonset, noDark, sunAlt: sunNow };
  }

  // ---------- Sky brightness / Bortle ----------
  // Bortle class boundaries in zenith SQM (mag/arcsec^2), after the commonly used table.
  const BORTLE_SQM = [21.99, 21.89, 21.69, 20.49, 19.50, 18.94, 18.38, 17.80]; // lower edge of class 1..8
  function sqmToBortle(sqm) {
    for (let i = 0; i < BORTLE_SQM.length; i++) if (sqm >= BORTLE_SQM[i]) return i + 1;
    return 9;
  }
  const BORTLE_MID_SQM = [22.0, 21.94, 21.79, 21.1, 20.0, 19.2, 18.66, 18.1, 17.5];
  const bortleToSqm = (b) => BORTLE_MID_SQM[clamp(Math.round(b), 1, 9) - 1];

  // Naked-eye limiting magnitude for a zenith SQM, interpolated on the Bortle scale's NELM column.
  const NELM_TABLE = [[17.0, 3.8], [17.8, 4.2], [18.4, 4.6], [18.9, 5.1], [19.5, 5.6], [20.5, 6.1], [21.3, 6.5], [21.7, 6.9], [21.9, 7.3], [22.0, 7.7]];
  function nelmFromSqm(sqm) {
    const T = NELM_TABLE;
    if (sqm <= T[0][0]) return T[0][1] - (T[0][0] - sqm) * 0.6;
    for (let i = 1; i < T.length; i++) {
      if (sqm <= T[i][0]) {
        const k = (sqm - T[i - 1][0]) / (T[i][0] - T[i - 1][0]);
        return T[i - 1][1] + k * (T[i][1] - T[i - 1][1]);
      }
    }
    return T[T.length - 1][1];
  }

  const NATURAL_SQM = 22.0;
  // Offline estimate of light pollution from nearby towns using Walker's law: a town of population P
  // brightens the sky at distance d km by about 0.01 * P * d^-2.5 of the natural level (measured 45 deg up
  // towards the town); we take a third of that for the zenith. cities = flat [lat, lon, pop, ...].
  function estimateBortle(lat, lon, cities) {
    let ratio = 0;
    const contrib = [];
    const p1 = lat * D2R;
    for (let i = 0; i < cities.length; i += 3) {
      const la = cities[i], lo = cities[i + 1], pop = cities[i + 2];
      if (Math.abs(la - lat) > 4) continue;
      const p2 = la * D2R, dl = (lo - lon) * D2R;
      const c = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl);
      const d = Math.acos(clamp(c, -1, 1)) * 6371;
      if (d > 350) continue;
      const r = 0.01 * pop * Math.pow(Math.max(d, 3), -2.5) / 3;
      ratio += r;
      if (r > 0.005) contrib.push({ i: i / 3, lat: la, lon: lo, pop, dist: d, ratio: r });
    }
    contrib.sort((a, b) => b.ratio - a.ratio);
    const sqm = NATURAL_SQM - 2.5 * Math.log10(1 + ratio);
    return { sqm, bortle: sqmToBortle(sqm), ratio, contrib: contrib.slice(0, 3) };
  }

  // Combine the site's light pollution with twilight and moonlight into an effective zenith SQM.
  function effectiveSky(siteSqm, sunAlt, moon) {
    const flux = (m) => Math.pow(10, -0.4 * m);
    let f = flux(siteSqm), why = [];
    if (sunAlt > -18) {
      const h = sunAlt;
      const tw = h <= -12 ? 22.5 - (h + 18) * 0.5 : h <= -6 ? 19.5 - (h + 12) * 0.75 : Math.max(8, 15 - (h + 6) * 0.5);
      f += flux(tw);
      why.push(h > -6 ? 'daylight/civil twilight' : h > -12 ? 'nautical twilight' : 'astronomical twilight');
    }
    if (moon && moon.alt > -1 && moon.frac > 0.02) {
      // Full Moon well up gives roughly SQM 18.3 at a dark site.
      const s = Math.pow(Math.max(Math.sin(Math.max(moon.alt, 0) * D2R), 0.05), 0.6);
      f += flux(18.3) * Math.pow(moon.frac, 2) * s;
      why.push(`Moon ${Math.round(moon.frac * 100)}% lit and up`);
    }
    const sqm = -2.5 * Math.log10(f);
    return { sqm, bortle: sqmToBortle(sqm), nelm: nelmFromSqm(sqm), why };
  }

  // Milky Way: how strongly each brightness level (1 = faint outer glow .. 5 = brightest clouds) shows.
  const MW_SQM = [21.5, 21.1, 20.6, 20.1, 19.6];
  function milkyWayLevels(sqm) {
    return MW_SQM.map((t) => clamp((sqm - t) / 0.6 + 0.25, 0, 1));
  }
  function milkyWayVerdict(sqm) {
    if (sqm >= 21.6) return 'Spectacular: structure, dark lanes and the faint outer band';
    if (sqm >= 21.1) return 'Obvious: the bright band with clear structure';
    if (sqm >= 20.5) return 'Visible: the brighter parts as a faint band';
    if (sqm >= 19.9) return 'Barely: only the brightest parts, high up, with averted vision';
    return 'Not visible at this sky brightness';
  }

  const BORTLE_TEXT = [
    'Excellent dark site. Zodiacal light, gegenschein and airglow visible; Milky Way casts shadows. M33 easy naked eye.',
    'Typical truly dark site. Milky Way highly structured, summer Milky Way looks like veined marble. M33 visible.',
    'Rural sky. Some glow on the horizon; Milky Way still complex. M31 and M13 easy naked eye.',
    'Rural/suburban transition. Light domes over towns; Milky Way visible but lacks detail.',
    'Suburban sky. Milky Way washed out near the horizon and weak overhead.',
    'Bright suburban sky. Milky Way only near the zenith, if at all. M31 barely.',
    'Suburban/urban transition. Milky Way invisible; sky grey-orange.',
    'City sky. Only bright stars and constellations; planets fine.',
    'Inner city. Only the Moon, planets and the brightest stars.',
  ];

  // Showpiece deep-sky objects for the naked eye: [name, RA h, Dec deg, best Bortle needed].
  // Showpiece deep-sky objects for the naked eye:
  // [name, RA h, Dec deg, best Bortle needed, apparent size major x minor (deg), position angle of major axis (deg, N through E)].
  const DSO = [
    ['Andromeda Galaxy M31', 0.712, 41.27, 5, 3.2, 1.0, 35], ['Triangulum Galaxy M33', 1.564, 30.66, 2, 1.0, 0.6, 23],
    ['Pleiades M45', 3.79, 24.12, 8, 1.8, 1.8], ['Orion Nebula M42', 5.588, -5.39, 6, 1.1, 1.0],
    ['Double Cluster', 2.33, 57.14, 5, 1.0, 0.5, 70], ['Beehive M44', 8.673, 19.67, 5, 1.5, 1.5],
    ['Hercules Cluster M13', 16.695, 36.46, 3, 0.33, 0.33], ['Lagoon Nebula M8', 18.06, -24.38, 4, 1.5, 0.6, 90],
    ['Ptolemy Cluster M7', 17.898, -34.79, 5, 1.3, 1.3], ['M22', 18.607, -23.9, 4, 0.5, 0.5],
    ['Large Magellanic Cloud', 5.393, -69.76, 6, 10.8, 9.2, 170], ['Small Magellanic Cloud', 0.879, -72.83, 5, 5.3, 3.4, 45],
    ['Omega Centauri', 13.446, -47.48, 5, 0.6, 0.6], ['47 Tucanae', 0.401, -72.08, 5, 0.5, 0.5],
    ['Carina Nebula', 10.75, -59.87, 5, 2.0, 2.0], ['M35', 6.148, 24.33, 4, 0.5, 0.5], ['M37', 5.872, 32.55, 3, 0.4, 0.4],
    ['Coathanger', 19.43, 20.18, 4, 1.5, 0.5, 90], ['Hyades', 4.45, 15.87, 7, 5.5, 5.5],
  ];

  // Smart telescopes. Each camera is either computed from focal length and sensor size
  // (FOV = 2*atan(sensor / (2*focal length)), sensor = pixels x pixel pitch) or, where only a diagonal
  // FOV is published, split from that diagonal using the frame's aspect ratio.
  // portrait: the long side of the frame points up/down in alt-az mode (Seestar shoots portrait frames;
  // DWARF shoots landscape).
  const lens = (fl, px, py, pitchMm, note) => ({ fl, w: px * pitchMm, h: py * pitchMm, note });
  const diag = (diagDeg, aw, ah, note) => {
    const t = Math.tan(diagDeg * D2R / 2), d = Math.hypot(aw, ah);
    return { long: 2 * Math.atan(t * aw / d) * R2D, short: 2 * Math.atan(t * ah / d) * R2D, note };
  };
  const SCOPES = [
    { id: 's30', name: 'Seestar S30', portrait: true, tele: lens(150, 1920, 1080, 0.0029, '150 mm, IMX662') },
    { id: 's30plus', name: 'Seestar S30 Plus', portrait: true, tele: diag(3.0, 16, 9, '160 mm, 1/1.8", 3° diagonal'),
      wide: diag(43.5, 16, 9, '6 mm, 43.5° diagonal (cropped)') },
    { id: 's30pro', name: 'Seestar S30 Pro', portrait: true, tele: lens(160, 3840, 2160, 0.0029, '160 mm, IMX585'),
      wide: lens(6, 3840, 2160, 0.0016, '6 mm, IMX586') },
    { id: 's50', name: 'Seestar S50', portrait: true, tele: lens(250, 1920, 1080, 0.0029, '250 mm, IMX462') },
    { id: 's50pro', name: 'Seestar S50 Pro', portrait: true, tele: lens(260, 3840, 2160, 0.0029, '260 mm, OS08B10'),
      wide: lens(6, 3840, 2160, 0.0016, '6 mm, IMX586') },
    { id: 'dwarf2', name: 'DWARF II', portrait: false, tele: lens(100, 3840, 2160, 0.00145, '100 mm, IMX415'),
      wide: lens(6.7, 1920, 1080, 0.0029, '6.7 mm, IMX307') },
    { id: 'dwarf3', name: 'DWARF 3', portrait: false, tele: lens(150, 3840, 2160, 0.002, '150 mm, IMX678'),
      wide: lens(6.7, 1920, 1080, 0.0029, '6.7 mm, IMX307') },
    { id: 'dwarfmini', name: 'DWARF mini', portrait: false, tele: lens(150, 1920, 1080, 0.0029, '150 mm, IMX662'),
      wide: diag(50.59, 16, 9, '6.7 mm, OS02K10, 50.59° diagonal') },
    { id: 'draco', name: 'DWARF Draco', portrait: false, tele: lens(340, 8192, 6144, 0.0012, '340 mm f/3.8, OV50Q40 4:3'),
      wide: diag(85.7, 16, 9, '85.7° diagonal') },
  ];
  // Field of view {long, short} in degrees for camera 'tele' or 'wide' (falls back to tele).
  function scopeFov(sc, which) {
    const c = (which === 'wide' && sc.wide) || sc.tele;
    if (c.long) return { long: c.long, short: c.short };
    const f = (mm) => 2 * Math.atan(mm / (2 * c.fl)) * R2D;
    return { long: f(c.w), short: f(c.h) };
  }
  // Outline of a rectangular field (widthDeg across, heightDeg up/down along the local vertical) centred on
  // ENU unit vector t. Returns closed list of ENU vectors, with n points per side.
  // upHint: the direction that is "up" for the frame before rotation (default the zenith [0,0,1] for an
  // alt-az mount; pass the celestial pole for an equatorial mount). rotDeg turns the frame clockwise.
  function frameBasis(t, upHint, rotDeg) {
    const z = upHint || [0, 0, 1], k = dot(z, t);
    let up = [z[0] - k * t[0], z[1] - k * t[1], z[2] - k * t[2]];
    if (Math.hypot(up[0], up[1], up[2]) < 1e-6) up = Math.abs(t[1]) < 0.9 ? [-t[1] * t[0], 1 - t[1] * t[1], -t[1] * t[2]] : [1 - t[0] * t[0], -t[0] * t[1], -t[0] * t[2]];
    up = norm(up);
    let right = cross(t, up);
    if (rotDeg) {
      const c = Math.cos(rotDeg * D2R), sn = Math.sin(rotDeg * D2R);
      const u2 = up.map((x, i) => x * c + right[i] * sn);
      right = right.map((x, i) => x * c - up[i] * sn); up = u2;
    }
    return { up, right };
  }
  // Centre of a mosaic panel offset by (dxDeg right, dyDeg up) in the frame's own axes.
  function offsetCentre(t, basis, dxDeg, dyDeg) {
    const a = Math.tan(dxDeg * D2R), b = Math.tan(dyDeg * D2R);
    return norm([t[0] + a * basis.right[0] + b * basis.up[0], t[1] + a * basis.right[1] + b * basis.up[1], t[2] + a * basis.right[2] + b * basis.up[2]]);
  }
  function frameOutline(t, widthDeg, heightDeg, n, upHint, rotDeg) {
    const { up, right } = frameBasis(t, upHint, rotDeg);
    const tw = Math.tan(widthDeg * D2R / 2), th = Math.tan(heightDeg * D2R / 2);
    const pt = (a, b) => norm([t[0] + a * tw * right[0] + b * th * up[0], t[1] + a * tw * right[1] + b * th * up[1], t[2] + a * tw * right[2] + b * th * up[2]]);
    const out = [];
    const side = (a0, b0, a1, b1) => { for (let i = 0; i < n; i++) { const k = i / n; out.push(pt(a0 + (a1 - a0) * k, b0 + (b1 - b0) * k)); } };
    side(-1, 1, 1, 1); side(1, 1, 1, -1); side(1, -1, -1, -1); side(-1, -1, -1, 1);
    out.push(out[0]);
    return out;
  }


  // Large imaging targets for smart telescopes: [name, RA deg, Dec deg (J2000), major x minor (deg), PA (deg N->E)]
  const TARGETS = [
    ['Andromeda Galaxy M31', 10.685, 41.269, 3.2, 1.0, 35], ['Triangulum Galaxy M33', 23.462, 30.660, 1.2, 0.7, 23],
    ['Pleiades M45', 56.75, 24.12, 2.0, 2.0, 0], ['Heart Nebula IC 1805', 38.2, 61.45, 2.5, 2.0, 0],
    ['Soul Nebula IC 1848', 42.8, 60.4, 2.5, 1.7, 90], ['Double Cluster', 34.75, 57.14, 1.0, 0.5, 70],
    ['California Nebula', 60.15, 36.37, 2.5, 0.7, 125], ['Orion Nebula M42', 83.82, -5.39, 1.1, 1.0, 0],
    ['Horsehead & Flame', 85.33, -2.15, 1.5, 1.0, 0], ['Rosette Nebula', 97.98, 4.95, 1.3, 1.3, 0],
    ['M81 & M82', 148.95, 69.37, 1.0, 0.5, 0], ['Leo Triplet', 169.9, 13.25, 0.8, 0.6, 0],
    ['Carina Nebula', 161.26, -59.87, 2.0, 2.0, 0], ['Lagoon & Trifid M8/M20', 270.8, -23.7, 1.9, 0.9, 20],
    ['Eagle Nebula M16', 274.7, -13.8, 0.6, 0.5, 0], ['Omega Nebula M17', 275.2, -16.18, 0.5, 0.4, 0],
    ['Veil Nebula', 312.75, 30.67, 3.0, 3.0, 0], ['North America & Pelican', 314.2, 44.3, 3.0, 2.0, 90],
    ["Elephant's Trunk IC 1396", 324.75, 57.5, 3.0, 2.5, 0], ['Large Magellanic Cloud', 80.89, -69.76, 10.8, 9.2, 170],
    ['Small Magellanic Cloud', 13.19, -72.83, 5.3, 3.4, 45],
  ];
  // Big southern-sky targets (not in Messier): [name, RA deg, Dec deg, major, minor (deg), PA]
  const SOUTHERN = [
    ['Omega Centauri', 201.697, -47.479, 0.6, 0.6, 0], ['47 Tucanae', 6.024, -72.081, 0.5, 0.5, 0],
    ['Centaurus A NGC 5128', 201.365, -43.019, 0.42, 0.33, 35], ['Sculptor Galaxy NGC 253', 11.888, -25.288, 0.46, 0.11, 52],
    ['NGC 300', 13.723, -37.684, 0.37, 0.25, 111], ['Tarantula Nebula', 84.676, -69.101, 0.67, 0.67, 0],
    ['Running Chicken IC 2944', 174.6, -63.37, 1.25, 1.0, 0], ['Prawn Nebula IC 4628', 254.3, -40.33, 1.5, 1.0, 0],
    ["Cat's Paw NGC 6334", 260.2, -35.95, 0.6, 0.6, 0], ['War and Peace NGC 6357', 261.3, -34.2, 0.8, 0.6, 0],
    ['Rho Ophiuchi clouds', 246.4, -24.4, 4.5, 3.5, 0], ['Jewel Box NGC 4755', 193.4, -60.36, 0.17, 0.17, 0],
    ['Southern Pleiades IC 2602', 160.7, -64.4, 0.83, 0.83, 0], ['Coalsack', 192.5, -62.5, 7.0, 5.0, 0],
    ['Helix Nebula NGC 7293', 337.41, -20.84, 0.42, 0.33, 0], ["Thor's Helmet NGC 2359", 109.3, -13.2, 0.3, 0.3, 0],
    ['Seagull Nebula IC 2177', 106.0, -10.6, 2.0, 1.3, 0], ['Vela Supernova Remnant', 128.5, -45.8, 8.0, 8.0, 0],
    ['NGC 2516', 119.5, -60.75, 0.5, 0.5, 0], ['Corona Australis nebula', 285.3, -36.9, 1.5, 1.0, 0],
  ];
  // Position angles (deg, N through E) of the elongated Messier objects where known.
  const MESSIER_PA = { M1: 130, M27: 30, M31: 35, M32: 170, M33: 23, M51: 163, M63: 104, M64: 115, M65: 174, M66: 173,
    M76: 40, M77: 70, M81: 157, M82: 65, M84: 135, M86: 128, M88: 142, M90: 23, M98: 153, M102: 128, M104: 90,
    M106: 160, M108: 79, M109: 23, M110: 170, M8: 90 };
  const TYPE_NAME = { gc: 'globular cluster', oc: 'open cluster', pn: 'planetary nebula', snr: 'supernova remnant',
    sfr: 'nebula', rn: 'reflection nebula', s: 'spiral galaxy', e: 'elliptical galaxy', i: 'irregular galaxy', pos: 'star field' };
  // All imaging targets as objects {name, ra, dec, maj, min, pa, type}: the curated big ones, the southern list,
  // and every Messier object that isn't already covered by a curated target of the same number.
  function allTargets(messier, catalog) {
    const out = TARGETS.concat(SOUTHERN).map(([name, ra, dec, maj, min, pa]) => ({ name, ra, dec, maj, min, pa }));
    const curated = out.slice();
    const covered = new Set();
    const nums = (name) => [...name.matchAll(/\bM ?(\d+)/g)].map((m) => 'M' + m[1]);
    for (const t of out) for (const m of nums(t.name)) covered.add(m);
    const near = (ra, dec, maj) => curated.some((c) => {
      const d = Math.acos(clamp(dot(raDecToVec(ra, dec), raDecToVec(c.ra, c.dec)), -1, 1)) * R2D;
      return d < 0.5 * c.maj && maj > 0.3 * c.maj; // same big object under another name
    });
    for (const [label, ra, dec, maj, min, pa, type, mag] of catalog || []) {
      const ms = nums(label);
      if (ms.some((m) => covered.has(m)) || near(ra, dec, maj)) continue;
      ms.forEach((m) => covered.add(m));
      // Elongated object with unknown orientation: draw it round at its full size (safe for mosaic planning).
      const mn = !pa && maj / min > 1.3 && !MESSIER_PA[ms[0]] ? maj : min;
      out.push({ name: label, ra, dec, maj, min: mn, pa: pa || MESSIER_PA[ms[0]] || 0, type, mag });
    }
    for (const [id, nm, ra, dec, maj, min, type] of messier || []) {
      if (covered.has(id)) continue;
      covered.add(id);
      const pa = MESSIER_PA[id];
      const mn = pa === undefined && maj / min > 1.3 ? maj : min;
      out.push({ name: nm ? `${id.replace('M', 'M ')} ${nm}` : id.replace('M', 'M '), ra, dec, maj, min: mn, pa: pa || 0, type: TYPE_NAME[type] || '' });
    }
    return out;
  }

  // ---------- mosaics ----------
  // Angle (deg, clockwise) of an object's major axis from the frame's unrotated "up", given the object's
  // north and east unit vectors in the same frame as up/right.
  function majorAxisAngle(basis0, north, east, pa) {
    const r = (pa || 0) * D2R, m = [0, 1, 2].map((i) => north[i] * Math.cos(r) + east[i] * Math.sin(r));
    return Math.atan2(dot(m, basis0.right), dot(m, basis0.up)) * R2D;
  }
  // Panels needed for an elliptical object (maj x min deg, major axis at phiDeg clockwise from the frame's up)
  // with frames w x h deg, a given overlap and a safety margin around the object.
  function mosaicPlan(w, h, maj, min, phiDeg, overlap = 0.15, margin = 1.1) {
    const A = maj / 2, B = min / 2, sp = Math.sin(phiDeg * D2R), cp = Math.cos(phiDeg * D2R);
    const X = 2 * Math.sqrt(A * A * sp * sp + B * B * cp * cp) * margin, Y = 2 * Math.sqrt(A * A * cp * cp + B * B * sp * sp) * margin;
    const n = (need, f) => (need <= f ? 1 : Math.ceil((need - f) / (f * (1 - overlap))) + 1);
    const nx = n(X, w), ny = n(Y, h);
    return { nx, ny, X, Y, overlap, totalW: w + (nx - 1) * w * (1 - overlap), totalH: h + (ny - 1) * h * (1 - overlap) };
  }
  // Rotation (deg, -90..90) that lines the frame's long side up with the object's major axis.
  function bestRotation(phiDeg, portrait) {
    let r = phiDeg - (portrait ? 0 : 90);
    r = ((r + 90) % 180 + 180) % 180 - 90;
    return Math.round(r);
  }
  // Best rotation for an object: try lining the frame's long side along the major axis and across it, keep
  // whichever needs fewer panels (ties go to 'along'). phiDeg is the major axis angle from the unrotated up.
  function bestFraming(w, h, maj, min, phiDeg, portrait, overlap) {
    const along = bestRotation(phiDeg, portrait), across = bestRotation(phiDeg + 90, portrait);
    const pa = mosaicPlan(w, h, maj, min, phiDeg - along, overlap), pc = mosaicPlan(w, h, maj, min, phiDeg - across, overlap);
    return pc.nx * pc.ny < pa.nx * pa.ny ? { rot: across, plan: pc } : { rot: along, plan: pa };
  }
  // Largest mosaic each scope's app will plan. Seestar: the framing/mosaic area goes up to twice the single
  // frame in each direction. DWARF: panel grids up to 4 x 4.
  function mosaicLimit(sc) {
    return sc.id.startsWith('s') ? { kind: 'size', mult: 2 } : { kind: 'panels', n: 4 };
  }
  function withinLimit(plan, lim, w, h) {
    if (!lim) return true;
    if (lim.kind === 'size') return plan.totalW <= lim.mult * w + 1e-9 && plan.totalH <= lim.mult * h + 1e-9;
    return plan.nx <= lim.n && plan.ny <= lim.n;
  }

  // Survey picture of a target (DSS2 colour, via CDS hips2fits), north up and east left, square.
  function targetImage(t) {
    const fov = Math.max(t.maj * 1.5, 0.6);
    return { fov, url: `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS%2FP%2FDSS2%2Fcolor&width=512&height=512&projection=TAN&fov=${fov.toFixed(2)}&ra=${t.ra}&dec=${t.dec}&format=jpg` };
  }
  function fmtRaDec(raDeg, decDeg) {
    const h = wrap360(raDeg) / 15, hh = Math.floor(h), mm = (h - hh) * 60;
    const sg = decDeg < 0 ? '−' : '+', d = Math.abs(decDeg), dd = Math.floor(d), dm = Math.round((d - dd) * 60);
    const [D, Mn] = dm === 60 ? [dd + 1, 0] : [dd, dm];
    return `RA ${String(hh).padStart(2, '0')}h${mm.toFixed(1).padStart(4, '0')}m  Dec ${sg}${D}°${String(Mn).padStart(2, '0')}′`;
  }

  const api = {
    D2R, R2D, wrap360, clamp, dot, cross, norm, raDecToVec, azAltToEnu, enuToAzAlt,
    eqjToEnu, mulMV, mulMtV, cameraLookAt, cameraFromOrientation, smoothCamera, project, unproject, fovUnits,
    PLANETS, solarSystem, moonPhaseName, tonight,
    sqmToBortle, bortleToSqm, nelmFromSqm, estimateBortle, effectiveSky, milkyWayLevels, milkyWayVerdict,
    BORTLE_TEXT, DSO, NATURAL_SQM, SCOPES, scopeFov, frameOutline, frameBasis, offsetCentre, majorAxisAngle, mosaicPlan, bestRotation, bestFraming, mosaicLimit, withinLimit, TARGETS, SOUTHERN, allTargets, targetImage, fmtRaDec,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Sky = api;
})(typeof window !== 'undefined' ? window : globalThis);
