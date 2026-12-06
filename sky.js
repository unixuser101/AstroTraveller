// Astro Traveller: sky maths. Pure functions, no DOM. Uses Astronomy Engine (global `Astronomy`).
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
  const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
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
  // Common Sony IMX astro camera sensors: [id, width px, height px, pixel µm, 'colour' | 'mono' | 'both', example cameras].
  const SENSORS = [
    ['IMX585', 3840, 2160, 2.9, 'both', 'ZWO ASI585MC / MM, Player One Uranus-C, QHY5III585'],
    ['IMX533', 3008, 3008, 3.76, 'both', 'ZWO ASI533MC / MM, Player One Ares-C, QHY533'],
    ['IMX571', 6248, 4176, 3.76, 'both', 'ZWO ASI2600MC / MM, Player One Poseidon, QHY268'],
    ['IMX294', 4144, 2822, 4.63, 'colour', 'ZWO ASI294MC, QHY294C'],
    ['IMX492', 8288, 5644, 2.315, 'mono', 'ZWO ASI294MM (unbinned), QHY294M'],
    ['IMX462', 1936, 1096, 2.9, 'colour', 'ZWO ASI462MC, QHY5III462'],
    ['IMX678', 3840, 2160, 2.0, 'colour', 'ZWO ASI678MC, QHY5III678'],
    ['IMX485', 3840, 2160, 2.9, 'colour', 'ZWO ASI485MC'],
    ['IMX455', 9576, 6388, 3.76, 'both', 'ZWO ASI6200MC / MM, QHY600'],
    ['IMX410', 6072, 4042, 5.94, 'colour', 'ZWO ASI2400MC, QHY410C'],
    ['IMX183', 5496, 3672, 2.4, 'both', 'ZWO ASI183MC / MM, QHY183'],
    ['IMX290', 1936, 1096, 2.9, 'both', 'ZWO ASI290MC / MM, QHY5III290'],
    ['IMX662', 1920, 1080, 2.9, 'colour', 'ZWO ASI662MC, Player One Mars-C II'],
    ['IMX664', 2712, 1538, 2.9, 'colour', 'ZWO ASI664MC'],
    ['IMX464', 2712, 1538, 2.9, 'colour', 'ZWO ASI464MC, Player One Neptune-C II'],
    ['IMX676', 3552, 3552, 2.0, 'colour', 'ZWO ASI676MC'],
    ['IMX715', 3840, 2160, 1.45, 'colour', 'ZWO ASI715MC'],
    ['IMX482', 1920, 1080, 5.8, 'colour', 'ZWO ASI482MC'],
    ['IMX224', 1304, 976, 3.75, 'colour', 'ZWO ASI224MC'],
    ['IMX178', 3096, 2080, 2.4, 'both', 'ZWO ASI178MC / MM'],
    ['IMX174', 1936, 1216, 5.86, 'both', 'ZWO ASI174MC / MM'],
    ['IMX432', 1608, 1104, 9.0, 'mono', 'ZWO ASI432MM'],
    ['IMX429', 1936, 1464, 4.5, 'mono', 'Player One Apollo-M Mini'],
    ['IMX461', 11664, 8750, 3.76, 'both', 'ZWO ASI461MM, QHY461'],
    ['IMX411', 14208, 10656, 3.76, 'both', 'QHY411'],
  ].map(([id, w, h, px, kind, cams]) => ({ id, w, h, px, kind, cams, mmW: w * px / 1000, mmH: h * px / 1000 }));
  // Telescope presets for "Add my own telescope": [brand, model, aperture mm, native focal length mm,
  // the maker's own reducers / flatteners / correctors as [factor, label], index of the default one or -1 (none)].
  // Askar (Sharpstar) figures checked against Askar/dealer spec sheets, Dec 2026.
  const TELESCOPES = [
    ['Askar', 'FMA180 Pro', 40, 180, [], -1],
    ['Askar', 'SQA55', 55, 264, [], -1],
    ['Askar', 'SQA60 Pro', 60, 276, [], -1],
    ['Askar', 'SQA70', 70, 336, [], -1],
    ['Askar', 'SQA85', 85, 408, [], -1],
    ['Askar', 'SQA106', 106, 509, [], -1],
    ['Askar', 'SQA130', 130, 624, [], -1],
    ['Askar', 'FRA400', 72, 400, [[0.7, 'Askar 0.7× reducer (f/3.9)']], -1],
    ['Askar', 'FRA500', 90, 500, [[0.7, 'Askar 0.7× reducer (f/3.9)']], -1],
    ['Askar', 'FRA600', 108, 600, [[0.7, 'Askar 0.7× reducer (f/3.9)']], -1],
    ['Askar', '60F', 60, 408, [], -1],
    ['Askar', '71F', 71, 490, [], -1],
    ['Askar', '91F', 91, 609, [], -1],
    ['Askar', '111F', 111, 766, [[0.74, 'Askar 111F 0.74× reducer']], -1],
    ['Askar', '131F', 131, 983, [[0.74, 'Askar 131F 0.74× reducer']], -1],
    ['Askar', '65PHQ', 65, 416, [], -1],
    ['Askar', '80PHQ', 80, 600, [], -1],
    ['Askar', '107PHQ', 107, 749, [[0.7, 'Askar 0.7× PHQ reducer']], -1],
    ['Askar', '130PHQ', 130, 1000, [[0.7, 'Askar 0.7× PHQ reducer']], -1],
    ['Askar', '151PHQ', 151, 1057, [[0.7, 'Askar 0.7× PHQ reducer']], -1],
    ['Askar', '80ED', 80, 560, [], -1],
    ['Askar', '103APO', 103, 700, [[1, 'Askar 1.0× flattener'], [0.8, 'Askar 0.8× reducer']], 0],
    ['Askar', '120APO', 120, 840, [[1, 'Askar 1.0× flattener'], [0.8, 'Askar 0.8× reducer']], 0],
    ['Askar', '140APO', 140, 980, [[1, 'Askar 1.0× flattener'], [0.8, 'Askar 0.8× reducer']], 0],
    ['Askar', '160APO', 160, 1120, [], -1],
    ['Askar', '185APO', 185, 1295, [], -1],
    ['Askar', '203APO', 203, 1421, [], -1],
    ['Askar', 'N160 Newtonian', 160, 576, [[0.95, 'Askar 0.95× coma corrector (included)']], 0],
    ['Askar', 'N210 Newtonian', 210, 756, [[0.95, 'Askar 0.95× coma corrector (included)']], 0],
    // Celestron figures checked against celestron.com spec pages, Dec 2026.
    ['Celestron', 'C6 SCT', 150, 1500, [[0.63, 'Celestron 0.63× reducer/corrector']], -1],
    ['Celestron', 'C8 SCT', 203, 2032, [[0.63, 'Celestron 0.63× reducer/corrector']], -1],
    ['Celestron', 'C9.25 SCT', 235, 2350, [[0.63, 'Celestron 0.63× reducer/corrector']], -1],
    ['Celestron', 'C11 SCT', 280, 2800, [[0.63, 'Celestron 0.63× reducer/corrector']], -1],
    ['Celestron', 'C14 SCT', 356, 3910, [], -1],
    ['Celestron', 'EdgeHD 8', 203, 2032, [[0.7, 'Celestron 0.7× EdgeHD 8 reducer']], -1],
    ['Celestron', 'EdgeHD 9.25', 235, 2350, [[0.7, 'Celestron 0.7× EdgeHD 9.25 reducer']], -1],
    ['Celestron', 'EdgeHD 11', 280, 2800, [[0.7, 'Celestron 0.7× EdgeHD 11 reducer']], -1],
    ['Celestron', 'EdgeHD 14', 356, 3910, [[0.7, 'Celestron 0.7× EdgeHD 14 reducer']], -1],
    ['Celestron', 'RASA 8', 203, 400, [], -1],
    ['Celestron', 'RASA 11 V2', 279, 620, [], -1],
    ['Celestron', 'RASA 36', 356, 790, [], -1],
    ['Celestron', 'NexStar 5SE', 125, 1250, [[0.63, 'Celestron 0.63× reducer/corrector']], -1],
    ['Celestron', 'NexStar 4SE Maksutov', 102, 1325, [], -1],
    ['Celestron', 'C90 Maksutov', 90, 1250, [], -1],
    ['Celestron', 'NexStar 127SLT Maksutov', 127, 1500, [], -1],
    ['Celestron', '80ED', 80, 600, [], -1],
    ['Celestron', 'Inspire 100', 100, 660, [], -1],
    ['Celestron', 'Omni XLT 102', 102, 1000, [], -1],
    ['Celestron', 'Omni XLT 120', 120, 1000, [], -1],
    ['Celestron', 'Advanced VX 6" refractor', 150, 1200, [], -1],
    ['Celestron', 'Omni XLT 150 Newtonian', 150, 750, [], -1],
    ['Celestron', 'StarSense Explorer DX 130', 130, 650, [], -1],
    // Sky-Watcher figures checked against skywatcher.com and dealer spec sheets, Dec 2026.
    ['Sky-Watcher', 'Esprit 80ED', 80, 400, [[1, 'Esprit field flattener']], 0],
    ['Sky-Watcher', 'Esprit 100ED', 100, 550, [[1, 'Esprit field flattener']], 0],
    ['Sky-Watcher', 'Esprit 120ED', 120, 840, [[1, 'Esprit field flattener'], [0.77, 'Esprit 0.77× reducer/flattener']], 0],
    ['Sky-Watcher', 'Esprit 150ED', 150, 1050, [[1, 'Esprit field flattener'], [0.77, 'Esprit 0.77× reducer/flattener']], 0],
    ['Sky-Watcher', 'Evolux 62ED', 62, 400, [[0.9, 'Evolux 0.9× reducer/flattener']], -1],
    ['Sky-Watcher', 'Evolux 82ED', 82, 530, [[0.9, 'Evolux 0.9× reducer/flattener']], -1],
    ['Sky-Watcher', 'Evostar 72ED', 72, 420, [[0.85, 'Sky-Watcher 0.85× reducer/flattener']], -1],
    ['Sky-Watcher', 'Evostar 80ED', 80, 600, [[0.85, 'Sky-Watcher 0.85× reducer/flattener']], -1],
    ['Sky-Watcher', 'Evostar 100ED', 100, 900, [[0.85, 'Sky-Watcher 0.85× reducer/flattener']], -1],
    ['Sky-Watcher', 'Evostar 120ED', 120, 900, [[0.85, 'Sky-Watcher 0.85× reducer/flattener']], -1],
    ['Sky-Watcher', 'Evostar 150ED', 150, 1200, [[0.85, 'Sky-Watcher 0.85× reducer/flattener']], -1],
    ['Sky-Watcher', 'Startravel 80', 80, 400, [], -1],
    ['Sky-Watcher', 'Startravel 102', 102, 500, [], -1],
    ['Sky-Watcher', 'Startravel 120', 120, 600, [], -1],
    ['Sky-Watcher', 'Quattro 150P', 150, 600, [], -1],
    ['Sky-Watcher', 'Quattro 200P', 200, 800, [], -1],
    ['Sky-Watcher', 'Quattro 250P', 254, 1000, [], -1],
    ['Sky-Watcher', 'Quattro 300P', 305, 1200, [], -1],
    ['Sky-Watcher', 'Explorer 130PDS', 130, 650, [[0.9, 'Sky-Watcher 0.9× coma corrector']], -1],
    ['Sky-Watcher', 'Explorer 150PDS', 150, 750, [[0.9, 'Sky-Watcher 0.9× coma corrector']], -1],
    ['Sky-Watcher', 'Explorer 200PDS', 200, 1000, [[0.9, 'Sky-Watcher 0.9× coma corrector']], -1],
    ['Sky-Watcher', 'Heritage 130P', 130, 650, [], -1],
    ['Sky-Watcher', 'Heritage 150P', 150, 750, [], -1],
    ['Sky-Watcher', 'Skyliner 200P Dobsonian', 200, 1200, [], -1],
    ['Sky-Watcher', 'Skyliner 250P Dobsonian', 254, 1200, [], -1],
    ['Sky-Watcher', 'Skyliner 300P Dobsonian', 305, 1500, [], -1],
    ['Sky-Watcher', 'Skymax 90 Maksutov', 90, 1250, [], -1],
    ['Sky-Watcher', 'Skymax 102 Maksutov', 102, 1300, [], -1],
    ['Sky-Watcher', 'Skymax 127 Maksutov', 127, 1500, [], -1],
    ['Sky-Watcher', 'Skymax 150 Maksutov', 150, 1800, [], -1],
    ['Sky-Watcher', 'Skymax 180 Maksutov', 180, 2700, [], -1],
  ].map(([brand, model, aperture, fl, reducers, def]) => ({ id: (brand + '-' + model).toLowerCase().replace(/[^a-z0-9]+/g, '-'), brand, model, name: brand + ' ' + model, aperture, fl, reducers, factor: def >= 0 ? reducers[def][0] : 1 }));
  // Your own telescope + camera. rig: {id, name, aperture mm, fl mm, factor (reducer < 1, Barlow > 1),
  // sensor id or '', w, h px, px µm, mono, portrait}. Returns a scope like the ones in SCOPES.
  function rigInfo(rig) {
    const efl = (+rig.fl || 0) * (+rig.factor || 1), ap = +rig.aperture || 0;
    const w = +rig.w || 0, h = +rig.h || 0, px = +rig.px || 0;
    const f = (mm) => 2 * Math.atan(mm / (2 * efl)) * R2D;
    const scale = efl ? 206.265 * px / efl : 0; // arcsec per pixel
    return { efl, ap, fRatio: ap ? efl / ap : 0, long: f(Math.max(w, h) * px / 1000), short: f(Math.min(w, h) * px / 1000), scale,
      ok: efl > 0 && w > 0 && h > 0 && px > 0,
      sampling: !scale ? '' : scale < 0.7 ? 'oversampled for most skies (try binning 2×2)' : scale > 3.5 ? 'undersampled (fine for wide fields)' : 'well matched to average seeing' };
  }
  function rigScope(rig) {
    const i = rigInfo(rig);
    return { id: rig.id, name: rig.name || 'My telescope', portrait: !!rig.portrait, custom: true, rig, info: i,
      tele: { long: i.ok ? i.long : 1, short: i.ok ? i.short : 1, note: `${Math.round(i.efl)} mm f/${i.fRatio.toFixed(1)}, ${rig.sensor || 'custom sensor'}` } };
  }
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
    const out = TARGETS.concat(SOUTHERN).map(([name, ra, dec, maj, min, pa]) => {
      const info = CURATED_INFO[name] || [];
      return { name, ra, dec, maj, min, pa, type: info[0], mag: info[1] };
    });
    const curated = out.slice();
    const covered = new Set();
    const nums = (name) => [...name.matchAll(/\b(M|NGC|IC) ?(\d+)/g)].map((m) => m[1] + m[2]);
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
    // Showpieces: attach the note to the target already listed, or add the target
    const idsOf = (t) => new Set(nums(t.name + ' ' + ((CURATED_INFO[t.name] || [])[2] || '')));
    const ids = out.map(idsOf);
    for (const [desig, nick, ra, dec, maj, min, pa, type, mag, note] of SHOWPIECES) {
      const want = nums(desig.replace(/\|/g, ' '));
      let i = ids.findIndex((s) => want.some((w) => s.has(w)));
      if (i < 0) i = out.findIndex((c) => Math.acos(clamp(dot(raDecToVec(ra, dec), raDecToVec(c.ra, c.dec)), -1, 1)) * R2D < 0.05 && c.maj > 0.5 * maj && c.maj < 2 * maj);
      if (i >= 0) {
        const t = out[i];
        if (!t.note) t.note = note;
        // a catalogue entry found by position under another number (e.g. C 72 for NGC 55): give it the showpiece's nickname
        const num = i >= curated.length && !nums(t.name).some((w) => want.includes(w)) && t.name.match(new RegExp(`^${CAT}\\b`));
        if (num) t.name = `${num[0]} ${nick}`;
        t.showpiece = true;
        if (t.mag === undefined || t.mag === null) t.mag = mag;
        if (!t.type || t.type === 'nebula') t.type = type;
        continue;
      }
      const first = desig.split('|')[0];
      out.push({ name: `${first} ${nick}`, ra, dec, maj, min, pa, type, mag, note, showpiece: true });
      ids.push(new Set(want));
    }
    // Keep the original label for lookups, show "Common name (number)"
    for (const t of out) { t.label = t.name; t.name = displayName(t.name); }
    return out;
  }

  // Well-known imaging targets with a one-line note for the shooting plan (built by tools/build_showpieces.py from
  // OpenNGC, CC BY-SA 4.0): [designations, nickname, RA deg, Dec deg, major deg, minor deg, PA, type, mag, note].
  // They are added to the target list when missing and are preferred when the plan picks what to shoot.
  const SHOWPIECES = [
    ["NGC 55", "String of Pearls Galaxy", 3.723, -39.197, 0.497, 0.051, 101, "galaxy", 8.39, "Bright edge-on starburst galaxy"],
    ["NGC 104", "47 Tucanae", 6.022, -72.081, 0.53, 0.53, 0, "globular cluster", 4.09, "Second-brightest globular; blazing core"],
    ["NGC 253", "Sculptor Galaxy", 11.888, -25.288, 0.447, 0.076, 53, "galaxy", 7.94, "Big dusty spiral; dust lanes resolve cleanly"],
    ["NGC 300", "Sculptor Pinwheel", 13.723, -37.684, 0.324, 0.218, 114, "galaxy", 8.66, "Face-on spiral, low surface brightness; give it 2 h+"],
    ["NGC 362", "Tucana Globular", 15.809, -70.848, 0.145, 0.145, 0, "globular cluster", 6.58, "Bright globular beside the Small Magellanic Cloud"],
    ["NGC 1097", "Fornax Spiral", 41.579, -30.275, 0.176, 0.107, 138, "galaxy", 9.76, "Compact, but the bright core and bar show in 2 h+"],
    ["NGC 1232", "Eridanus Spiral", 47.44, -20.579, 0.113, 0.096, 101, "galaxy", 10.11, "Wide face-on spiral with many arms"],
    ["NGC 1261", "Horologium Globular", 48.064, -55.217, 0.085, 0.085, 0, "globular cluster", 8.63, "Dense globular; cuts through moonlight"],
    ["NGC 1300", "Eridanus Barred Spiral", 49.921, -19.411, 0.099, 0.051, 101, "galaxy", 10.52, "Textbook barred spiral; small, needs dark sky"],
    ["NGC 1316", "Fornax A", 50.674, -37.208, 0.224, 0.129, 50, "galaxy", 8.48, "Bright dusty radio galaxy"],
    ["NGC 1365", "Great Barred Spiral", 53.402, -36.14, 0.2, 0.102, 20, "galaxy", 10.1, "Iconic southern barred spiral in Fornax"],
    ["NGC 1360", "Robin's Egg Nebula", 53.311, -25.872, 0.107, 0.107, 0, "planetary nebula", 9.4, "Bright OIII shell, but small"],
    ["NGC 1535", "Cleopatra's Eye", 63.566, -12.739, 0.014, 0.014, 0, "planetary nebula", 9.6, "Small bright blue planetary nebula"],
    ["NGC 1851", "Columba Globular", 78.528, -40.047, 0.15, 0.15, 0, "globular cluster", 7.1, "Bright compact globular; handles moonlight"],
    ["NGC 2070", "Tarantula Nebula", 84.676, -69.101, 0.267, 0.267, 0, "emission nebula", 5.0, "Brightest nebula in the Large Magellanic Cloud"],
    ["NGC 2467", "Skull & Crossbones Nebula", 118.098, -26.443, 0.417, 0.417, 0, "emission nebula", 7.1, "Strong Hα/OIII; cuts through moonlight"],
    ["NGC 2516", "Southern Beehive", 119.529, -60.753, 0.405, 0.405, 0, "open cluster", 3.8, "Rich open cluster; cuts through moonlight"],
    ["NGC 2736", "Pencil Nebula", 135.071, -45.948, 0.5, 0.117, 0, "emission nebula", 10.0, "Supernova shockwave in Vela"],
    ["NGC 2808", "Carina Globular", 138.011, -64.863, 0.15, 0.15, 0, "globular cluster", 6.2, "Very dense, bright globular"],
    ["NGC 2997", "Antlia Spiral", 146.412, -31.191, 0.171, 0.103, 97, "galaxy", 9.41, "Large face-on spiral with knotty arms"],
    ["NGC 3132", "Southern Ring Nebula", 151.757, -40.437, 0.023, 0.017, 0, "planetary nebula", 8.2, "Bright planetary made famous by Webb"],
    ["NGC 3199", "Banana Nebula", 154.352, -57.922, 0.333, 0.25, 0, "emission nebula", 9.0, "Bright Wolf-Rayet crescent bubble"],
    ["NGC 3372", "Carina Nebula", 161.286, -59.867, 2.0, 2.0, 0, "emission nebula", 3.0, "Flagship southern emission nebula"],
    ["NGC 3532", "Wishing Well Cluster", 166.449, -58.77, 0.2, 0.2, 0, "open cluster", 3.0, "Huge, bright open cluster"],
    ["NGC 3576", "Statue of Liberty Nebula", 167.882, -61.363, 0.417, 0.25, 0, "emission nebula", 8.0, "Frame it to include neighbour NGC 3603"],
    ["IC 2944", "Running Chicken Nebula", 173.946, -63.02, 1.0, 0.667, 0, "cluster with nebula", 4.5, "Resolves dark Bok globules in dark sky"],
    ["IC 2602", "Southern Pleiades", 160.739, -64.394, 0.8, 0.8, 0, "open cluster", 1.9, "Bright blue cluster; fine in moonlight"],
    ["NGC 4038", "Antennae Galaxies", 180.471, -18.868, 0.09, 0.063, 80, "galaxy", 10.2, "Colliding pair; tiny, so the most challenging"],
    ["NGC 4372", "Musca Globular", 186.439, -72.659, 0.2, 0.2, 0, "globular cluster", 9.85, "Loose globular beside the Dark Doodad"],
    ["NGC 4755", "Jewel Box", 193.405, -60.356, 0.167, 0.167, 0, "open cluster", 4.2, "Low gain keeps blue and orange stars crisp"],
    ["NGC 4945", "Centaurus Edge-on Galaxy", 196.364, -49.468, 0.389, 0.067, 44, "galaxy", 9.28, "Big dusty edge-on spiral"],
    ["NGC 5128", "Centaurus A", 201.365, -43.019, 0.431, 0.33, 33, "galaxy", 7.22, "Famous dusty active galaxy"],
    ["NGC 5139", "Omega Centauri", 201.691, -47.477, 0.45, 0.45, 0, "globular cluster", 5.33, "Largest Milky Way globular; keep the core unclipped"],
    ["NGC 5189", "Spiral Planetary Nebula", 203.387, -65.974, 0.039, 0.039, 0, "planetary nebula", 10.3, "Twisted S-shaped planetary"],
    ["NGC 6188", "Fighting Dragons of Ara", 250.024, -48.662, 0.667, 0.5, 0, "nebula", 8.0, "Rich Hα clouds with dark dragons"],
    ["NGC 6302", "Bug Nebula", 258.436, -37.103, 0.012, 0.012, 0, "planetary nebula", 9.6, "Bright bipolar planetary; small"],
    ["NGC 6334", "Cat's Paw Nebula", 260.207, -36.103, 0.583, 0.333, 0, "emission nebula", 8.0, "Bright Hα paw prints near the Milky Way core"],
    ["NGC 6357", "War and Peace Nebula", 261.182, -34.201, 0.833, 0.667, 0, "emission nebula", 8.0, "Bright Hα next to the Cat's Paw"],
    ["NGC 6397", "Ara Globular", 265.172, -53.674, 0.255, 0.255, 0, "globular cluster", 5.17, "One of the nearest globulars; big and loose"],
    ["NGC 6744", "Peacock Galaxy", 287.442, -63.858, 0.261, 0.163, 15, "galaxy", 9.14, "Large Milky Way look-alike spiral"],
    ["NGC 6752", "Great Peacock Globular", 287.716, -59.982, 0.22, 0.22, 0, "globular cluster", 6.28, "Big bright globular"],
    ["NGC 7293", "Helix Nebula", 337.411, -20.837, 0.272, 0.272, 0, "planetary nebula", 7.3, "Large planetary; long OIII and Hα exposure pays"],
    ["NGC 7793", "Sculptor Spiral", 359.458, -32.591, 0.174, 0.101, 89, "galaxy", 9.29, "Flocculent spiral in the Sculptor group"],
    ["NGC 224|M 31", "Andromeda Galaxy", 10.685, 41.269, 2.964, 1.161, 35, "galaxy", 3.44, "The great spiral; a mosaic on small scopes"],
    ["NGC 598|M 33", "Triangulum Galaxy", 23.462, 30.66, 1.035, 0.612, 23, "galaxy", 5.79, "Face-on spiral with pink star-forming knots"],
    ["NGC 891", "Silver Sliver Galaxy", 35.639, 42.349, 0.217, 0.05, 22, "galaxy", 10.01, "Edge-on spiral with a dark dust lane"],
    ["NGC 1952|M 1", "Crab Nebula", 83.633, 22.014, 0.133, 0.067, 0, "supernova remnant", 8.4, "Supernova remnant; filaments show in narrowband"],
    ["NGC 1976|M 42", "Orion Nebula", 83.819, -5.39, 1.5, 1.0, 0, "emission nebula", 4.0, "Brightest nebula in the sky; short subs keep the core"],
    ["NGC 2024", "Flame Nebula", 85.427, -1.856, 0.5, 0.5, 0, "emission nebula", 7.0, "Frame with the Horsehead just south"],
    ["IC 434", "Horsehead Nebula", 85.254, -2.454, 1.5, 0.5, 0, "emission nebula", 7.0, "Dark horse on a glowing Hα curtain"],
    ["NGC 2068|M 78", "M78 reflection nebula", 86.691, 0.079, 0.075, 0.075, 0, "reflection nebula", 8.0, "Bright blue reflection nebula; dark sky"],
    ["IC 2118", "Witch Head Nebula", 76.231, -7.266, 3.0, 1.0, 0, "reflection nebula", 9.0, "Faint reflection nebula; needs dark sky and hours"],
    ["NGC 1499", "California Nebula", 60.81, 36.367, 2.667, 0.667, 0, "emission nebula", 5.0, "Long Hα cloud; a mosaic on small scopes"],
    ["IC 405", "Flaming Star Nebula", 79.123, 34.356, 0.833, 0.5, 0, "nebula", 6.0, "Hα and blue reflection around a hot star"],
    ["IC 410", "Tadpoles Nebula", 80.675, 33.367, 0.667, 0.5, 0, "emission nebula", 7.5, "Hα cloud with two tadpole tails"],
    ["IC 443", "Jellyfish Nebula", 94.156, 22.532, 0.833, 0.667, 0, "supernova remnant", 10.0, "Supernova arc beside Eta Geminorum"],
    ["NGC 2174", "Monkey Head Nebula", 92.348, 20.66, 0.667, 0.5, 0, "emission nebula", 7.0, "Bright Hα nebula in Orion"],
    ["NGC 2237", "Rosette Nebula", 97.728, 5.049, 1.333, 1.0, 0, "emission nebula", 6.0, "Big round Hα flower; cuts through moonlight"],
    ["NGC 2264", "Cone & Christmas Tree", 100.243, 9.895, 0.19, 0.19, 0, "cluster with nebula", 3.9, "Cluster with Hα and the dark Cone"],
    ["NGC 2359", "Thor's Helmet", 109.629, -13.227, 0.167, 0.083, 0, "emission nebula", 9.0, "Wolf-Rayet bubble; strong OIII"],
    ["IC 2177", "Seagull Nebula", 106.154, -10.471, 0.333, 0.333, 0, "emission nebula", 7.0, "Large Hα wings across Monoceros"],
    ["NGC 2392", "Eskimo Nebula", 112.295, 20.912, 0.014, 0.014, 0, "planetary nebula", 9.61, "Small bright planetary"],
    ["NGC 2403", "Camelopardalis Spiral", 114.214, 65.603, 0.332, 0.168, 126, "galaxy", 8.43, "Bright, close spiral with pink knots"],
    ["NGC 2903", "Leo Barred Spiral", 143.042, 21.501, 0.199, 0.088, 22, "galaxy", 8.91, "Bright barred spiral"],
    ["NGC 3031|M 81", "Bode's Galaxy", 148.888, 69.065, 0.36, 0.188, 157, "galaxy", 6.92, "Bright grand spiral; frame with the Cigar Galaxy"],
    ["NGC 3034|M 82", "Cigar Galaxy", 148.97, 69.679, 0.183, 0.085, 66, "galaxy", 8.3, "Starburst galaxy with red Hα plumes"],
    ["NGC 3242", "Ghost of Jupiter", 156.192, -18.642, 0.022, 0.018, 0, "planetary nebula", 7.7, "Bright blue-green planetary"],
    ["NGC 3587|M 97", "Owl Nebula", 168.699, 55.019, 0.06, 0.06, 0, "planetary nebula", 9.9, "Round planetary with two dark eyes"],
    ["NGC 3627|M 66", "Leo Triplet", 170.062, 12.992, 0.171, 0.077, 168, "galaxy", 8.92, "Three bright galaxies in one frame"],
    ["NGC 4565", "Needle Galaxy", 189.087, 25.988, 0.279, 0.048, 135, "galaxy", 10.05, "Long thin edge-on spiral"],
    ["NGC 4594|M 104", "Sombrero Galaxy", 189.998, -11.623, 0.141, 0.082, 90, "galaxy", 8.59, "Bright edge-on with a sharp dust lane"],
    ["NGC 4631", "Whale Galaxy", 190.533, 32.541, 0.241, 0.037, 86, "galaxy", 9.24, "Edge-on spiral with the Hockey Stick nearby"],
    ["NGC 4826|M 64", "Black Eye Galaxy", 194.182, 21.683, 0.175, 0.089, 114, "galaxy", 8.52, "Bright galaxy with a dark dust eye"],
    ["NGC 4736|M 94", "Croc's Eye Galaxy", 192.721, 41.12, 0.129, 0.111, 105, "galaxy", 8.24, "Bright ring galaxy"],
    ["NGC 4258|M 106", "M106", 184.74, 47.304, 0.283, 0.121, 150, "galaxy", 9.12, "Bright spiral with extra Hα arms"],
    ["NGC 4374|M 84", "Markarian's Chain", 186.266, 12.887, 0.123, 0.107, 133, "galaxy", 9.79, "String of Virgo galaxies; frame M84 to M88"],
    ["NGC 5055|M 63", "Sunflower Galaxy", 198.956, 42.029, 0.197, 0.119, 103, "galaxy", 8.61, "Flocculent spiral"],
    ["NGC 5194|M 51", "Whirlpool Galaxy", 202.47, 47.195, 0.229, 0.195, 163, "galaxy", 8.36, "Interacting spiral; arms show in 2 h+"],
    ["NGC 5236|M 83", "Southern Pinwheel Galaxy", 204.254, -29.865, 0.227, 0.22, 45, "galaxy", 7.21, "Big bright barred spiral"],
    ["NGC 5457|M 101", "Pinwheel Galaxy", 210.802, 54.349, 0.4, 0.385, 28, "galaxy", 7.9, "Large face-on spiral; needs dark sky"],
    ["NGC 5272|M 3", "M3", 205.547, 28.375, 0.27, 0.27, 0, "globular cluster", 6.39, "Bright globular; fine in moonlight"],
    ["NGC 5904|M 5", "M5", 229.641, 2.083, 0.25, 0.25, 0, "globular cluster", 5.95, "Bright globular; fine in moonlight"],
    ["NGC 6121|M 4", "M4", 245.897, -26.526, 0.47, 0.47, 0, "globular cluster", 5.4, "Close globular beside Antares"],
    ["NGC 6205|M 13", "Hercules Globular", 250.423, 36.461, 0.275, 0.275, 0, "globular cluster", 5.8, "Great northern globular; fine in moonlight"],
    ["NGC 6341|M 92", "M92", 259.28, 43.137, 0.24, 0.24, 0, "globular cluster", 6.52, "Bright compact globular"],
    ["NGC 6405|M 6", "Butterfly Cluster", 265.086, -32.254, 0.26, 0.26, 0, "open cluster", 4.2, "Bright open cluster near the Milky Way core"],
    ["NGC 6475|M 7", "Ptolemy's Cluster", 268.463, -34.793, 0.37, 0.37, 0, "open cluster", 3.3, "Big bright open cluster"],
    ["NGC 6523|M 8", "Lagoon Nebula", 270.922, -24.38, 0.75, 0.5, 0, "emission nebula", 5.0, "Big bright Hα nebula; frame it with the Trifid"],
    ["NGC 6514|M 20", "Trifid Nebula", 270.675, -22.972, 0.467, 0.467, 0, "emission nebula", 6.3, "Red and blue nebula split by dark lanes"],
    ["NGC 6611|M 16", "Eagle Nebula", 274.701, -13.807, 0.583, 0.467, 0, "emission nebula", 6.0, "Pillars of Creation; strong Hα"],
    ["NGC 6618|M 17", "Omega Nebula", 275.196, -16.172, 0.333, 0.25, 0, "emission nebula", 6.0, "Bright swan-shaped Hα nebula"],
    ["NGC 6656|M 22", "M22", 279.101, -23.903, 0.21, 0.21, 0, "globular cluster", 5.1, "Big bright globular"],
    ["NGC 6705|M 11", "Wild Duck Cluster", 282.775, -6.27, 0.15, 0.15, 0, "open cluster", 5.8, "Rich, dense open cluster"],
    ["NGC 6720|M 57", "Ring Nebula", 283.396, 33.029, 0.021, 0.021, 0, "planetary nebula", 8.8, "Small bright planetary"],
    ["NGC 6853|M 27", "Dumbbell Nebula", 299.902, 22.721, 0.112, 0.112, 0, "planetary nebula", 7.4, "Bright planetary; Hα and OIII lobes"],
    ["NGC 6888", "Crescent Nebula", 303.027, 38.355, 0.333, 0.167, 0, "emission nebula", 7.44, "Wolf-Rayet shell; strong Hα and OIII"],
    ["NGC 6946", "Fireworks Galaxy", 308.718, 60.154, 0.19, 0.181, 52, "galaxy", 9.05, "Face-on spiral behind Milky Way dust"],
    ["NGC 6960", "Western Veil", 311.492, 30.595, 3.5, 2.667, 0, "supernova remnant", 7.0, "Supernova filaments of the Cygnus Loop"],
    ["NGC 6992", "Eastern Veil", 314.079, 31.743, 1.0, 0.133, 0, "supernova remnant", 7.0, "Bright supernova filaments"],
    ["NGC 7000", "North America Nebula", 314.821, 44.529, 2.0, 0.5, 0, "emission nebula", 4.0, "Huge Hα cloud; a mosaic on small scopes"],
    ["IC 5070", "Pelican Nebula", 312.753, 44.401, 1.0, 0.833, 0, "emission nebula", 8.0, "Hα pillars and fronts"],
    ["NGC 7023", "Iris Nebula", 315.398, 68.17, 0.167, 0.133, 0, "reflection nebula", 7.2, "Blue reflection nebula in dark dust; dark sky"],
    ["IC 5146", "Cocoon Nebula", 328.37, 47.267, 0.167, 0.167, 0, "emission nebula", 7.2, "Small Hα and blue nebula at the end of a dark lane"],
    ["IC 1396", "Elephant's Trunk Nebula", 324.74, 57.489, 2.833, 2.333, 0, "emission nebula", 3.5, "Huge Hα region with a dark trunk"],
    ["NGC 7089|M 2", "M2", 323.363, -0.823, 0.14, 0.14, 0, "globular cluster", 6.25, "Bright globular; fine in moonlight"],
    ["NGC 7078|M 15", "Great Pegasus Cluster", 322.493, 12.167, 0.185, 0.185, 0, "globular cluster", 6.2, "Dense bright globular"],
    ["NGC 7331", "Deer Lick Galaxy", 339.267, 34.416, 0.154, 0.063, 170, "galaxy", 9.41, "Bright spiral with small companions"],
    ["NGC 7635", "Bubble Nebula", 350.19, 61.212, 0.25, 0.133, 0, "emission nebula", 10.0, "Hα bubble; frame with M52"],
    ["NGC 7662", "Blue Snowball", 351.475, 42.535, 0.005, 0.005, 0, "planetary nebula", 8.3, "Small bright planetary"],
    ["NGC 281", "Pacman Nebula", 13.247, 56.622, 0.583, 0.5, 0, "emission nebula", 7.4, "Bright Hα nebula with dark globules"],
    ["IC 1805", "Heart Nebula", 38.173, 61.457, 2.5, 2.5, 0, "emission nebula", 6.5, "Large Hα heart; a mosaic on small scopes"],
    ["IC 1848", "Soul Nebula", 42.794, 60.402, 2.5, 1.25, 0, "emission nebula", 6.5, "Large Hα region next to the Heart"],
    ["IC 63", "Ghost of Cassiopeia", 14.87, 60.912, 0.167, 0.05, 0, "emission nebula", 11.0, "Faint Hα ghost lit by Gamma Cas"],
    ["NGC 869", "Double Cluster", 34.744, 57.117, 1.0, 0.5, 0, "open cluster", 3.7, "Two rich clusters side by side; fine in moonlight"],
    ["NGC 2632|M 44", "Beehive Cluster", 130.093, 19.672, 1.81, 1.81, 0, "open cluster", 3.1, "Big bright open cluster"],
    ["NGC 2682|M 67", "M67", 132.834, 11.812, 0.55, 0.55, 0, "open cluster", 6.9, "Old golden open cluster"],
    ["NGC 2168|M 35", "M35", 92.271, 24.339, 0.4, 0.4, 0, "open cluster", 5.3, "Rich cluster with NGC 2158 beside it"],
    ["NGC 1912|M 38", "M38", 82.177, 35.855, 0.16, 0.16, 0, "open cluster", 6.4, "Rich open cluster in Auriga"],
    ["NGC 2287|M 41", "Little Beehive", 101.5, -20.754, 0.2, 0.2, 0, "open cluster", 4.5, "Bright open cluster below Sirius"],
    ["NGC 2447|M 93", "M93", 116.122, -23.853, 0.25, 0.25, 0, "open cluster", 6.2, "Bright open cluster in Puppis"],
    ["NGC 1068|M 77", "Cetus A", 40.67, -0.013, 0.102, 0.093, 12, "galaxy", 9.29, "Bright active spiral"],
    ["NGC 628|M 74", "Phantom Galaxy", 24.174, 15.784, 0.165, 0.155, 87, "galaxy", 9.31, "Face-on spiral; needs dark sky"],
    ["NGC 246", "Skull Nebula", 11.764, -11.872, 0.068, 0.068, 0, "planetary nebula", 8.0, "Faint planetary with a skull face"],
    ["NGC 1904|M 79", "Lepus Globular", 81.044, -24.524, 0.12, 0.12, 0, "globular cluster", 8.16, "Easy and bright, even in moonlight"],
    ["NGC 4590|M 68", "Hydra Globular", 189.867, -26.743, 0.11, 0.11, 0, "globular cluster", 7.96, "Bright globular"],
    ["NGC 6822", "Barnard's Galaxy", 296.241, -14.803, 0.29, 0.279, 27, "galaxy", 9.36, "Nearby dwarf with pink Hα knots"],
    ["M 45", "Pleiades", 56.75, 24.12, 1.833, 1.833, 0, "reflection nebula", 1.6, "Blue reflection haze; needs dark sky"],
    ["RCW 32", "Gum 15", 128.7, -40.6, 0.5, 0.5, 0, "emission nebula", 7.0, "Large emission cloud with a bold dark lane"],
  ];
  // Type, rough magnitude and other names of the curated targets (their labels don't carry them).
  const CURATED_INFO = {
    'Andromeda Galaxy M31': ['galaxy', 3.4, 'NGC 224'], 'Triangulum Galaxy M33': ['galaxy', 5.7, 'NGC 598|Pinwheel'],
    'Pleiades M45': ['open cluster', 1.6, 'Seven Sisters|Subaru'], 'Heart Nebula IC 1805': ['emission nebula', 6.5, 'Sh2-190|Melotte 15'],
    'Soul Nebula IC 1848': ['emission nebula', 6.5, 'Sh2-199|Westerhout 5'], 'Double Cluster': ['open cluster', 4.3, 'NGC 869|NGC 884|C 14|h and chi Persei'],
    'California Nebula': ['emission nebula', 6.0, 'NGC 1499|Sh2-220'], 'Orion Nebula M42': ['emission nebula', 4.0, 'NGC 1976|M 43|Running Man'],
    'Horsehead & Flame': ['emission nebula', 7.0, 'B 33|IC 434|NGC 2024|Horsehead Nebula|Flame Nebula'],
    'Rosette Nebula': ['emission nebula', 6.0, 'NGC 2237|NGC 2244|C 49|C 50'],
    'M81 & M82': ['galaxy', 6.9, "M 81|M 82|NGC 3031|NGC 3034|Bode's Galaxy|Cigar Galaxy"],
    'Leo Triplet': ['galaxy', 8.9, 'M 65|M 66|NGC 3623|NGC 3627|NGC 3628|Hamburger Galaxy'],
    'Carina Nebula': ['emission nebula', 1.0, 'NGC 3372|C 92|Eta Carinae Nebula'],
    'Lagoon & Trifid M8/M20': ['emission nebula', 5.0, 'M 8|M 20|NGC 6523|NGC 6514|Lagoon Nebula|Trifid Nebula'],
    'Eagle Nebula M16': ['emission nebula', 6.0, 'NGC 6611|Pillars of Creation'], 'Omega Nebula M17': ['emission nebula', 6.0, 'NGC 6618|Swan Nebula'],
    'Veil Nebula': ['supernova remnant', 7.0, "NGC 6960|NGC 6992|NGC 6995|C 33|C 34|Cygnus Loop|Witch's Broom|Eastern Veil|Western Veil"],
    'North America & Pelican': ['emission nebula', 4.0, 'NGC 7000|IC 5070|C 20|North America Nebula|Pelican Nebula'],
    "Elephant's Trunk IC 1396": ['emission nebula', 3.5, 'Sh2-131|vdB 142'], 'Large Magellanic Cloud': ['galaxy', 0.9, 'LMC'],
    'Small Magellanic Cloud': ['galaxy', 2.7, 'SMC|NGC 292'], 'Omega Centauri': ['globular cluster', 3.7, 'NGC 5139|C 80'],
    '47 Tucanae': ['globular cluster', 4.1, 'NGC 104|C 106'], 'Centaurus A NGC 5128': ['galaxy', 6.8, 'C 77'],
    'Sculptor Galaxy NGC 253': ['galaxy', 7.2, 'C 65|Silver Coin'], 'NGC 300': ['galaxy', 8.1, 'C 70'],
    'Tarantula Nebula': ['emission nebula', 5.0, 'NGC 2070|C 103'], 'Running Chicken IC 2944': ['emission nebula', 4.5, 'Lambda Centauri Nebula|C 100'],
    'Prawn Nebula IC 4628': ['emission nebula', 6.0, 'Gum 56'], "Cat's Paw NGC 6334": ['emission nebula', 6.0, ''],
    'War and Peace NGC 6357': ['emission nebula', 6.0, 'Lobster Nebula'], 'Rho Ophiuchi clouds': ['reflection nebula', 4.6, 'IC 4604'],
    'Jewel Box NGC 4755': ['open cluster', 4.2, 'C 94|Kappa Crucis'], 'Southern Pleiades IC 2602': ['open cluster', 1.9, 'C 102|Theta Carinae Cluster'],
    'Coalsack': ['dark nebula', 3.0, 'C 99'], 'Helix Nebula NGC 7293': ['planetary nebula', 7.6, 'C 63'],
    "Thor's Helmet NGC 2359": ['emission nebula', 11.5, ''], 'Seagull Nebula IC 2177': ['emission nebula', 7.0, 'Sh2-296'],
    'Vela Supernova Remnant': ['supernova remnant', 5.0, 'Gum 16|Pencil Nebula'], 'NGC 2516': ['open cluster', 3.8, 'C 96'],
    'Corona Australis nebula': ['reflection nebula', 6.5, 'NGC 6726|NGC 6727|NGC 6729|C 68'],
  };
  // Well-known nicknames for catalogue objects that OpenNGC lists without one.
  const NICKNAMES = {
    'M 2': 'Aquarius Globular', 'M 3': 'Canes Venatici Globular', 'M 4': 'Scorpius Globular', 'M 5': 'Rose Cluster', 'M 9': 'Ophiuchus Globular',
    'M 10': 'Ophiuchus Globular', 'M 12': 'Gumball Globular', 'M 14': 'Ophiuchus Globular', 'M 15': 'Great Pegasus Cluster', 'M 19': 'Ophiuchus Globular',
    'M 22': 'Great Sagittarius Cluster', 'M 23': 'Sagittarius Cluster', 'M 25': 'Sagittarius Cluster', 'M 28': 'Sagittarius Globular', 'M 29': 'Cooling Tower',
    'M 30': 'Jellyfish Cluster', 'M 34': 'Spiral Cluster', 'M 35': 'Shoe-Buckle Cluster', 'M 36': 'Pinwheel Cluster', 'M 37': 'Salt and Pepper Cluster',
    'M 38': 'Starfish Cluster', 'M 39': 'Pyramid Cluster', 'M 40': 'Winnecke 4', 'M 41': 'Little Beehive', 'M 43': "De Mairan's Nebula",
    'M 46': 'Puppis Cluster', 'M 47': 'Puppis Cluster', 'M 48': 'Hydra Cluster', 'M 49': 'Virgo elliptical', 'M 50': 'Heart-shaped Cluster',
    'M 52': 'Cassiopeia Cluster', 'M 53': 'Coma Globular', 'M 54': 'Sagittarius Dwarf Globular', 'M 55': 'Sagittarius Globular', 'M 56': 'Lyra Globular',
    'M 58': 'Virgo spiral', 'M 59': 'Virgo elliptical', 'M 60': 'Virgo elliptical', 'M 61': 'Swelling Spiral', 'M 62': 'Flickering Globular',
    'M 65': 'Leo Triplet galaxy', 'M 66': 'Leo Triplet galaxy', 'M 67': 'King Cobra Cluster', 'M 68': 'Hydra Globular', 'M 69': 'Sagittarius Globular',
    'M 70': 'Sagittarius Globular', 'M 71': 'Angelfish Cluster', 'M 72': 'Aquarius Globular', 'M 74': 'Phantom Galaxy', 'M 75': 'Sagittarius Globular',
    'M 77': 'Cetus A', 'M 78': 'Casper the Friendly Ghost', 'M 79': 'Lepus Globular', 'M 80': 'Scorpius Globular', 'M 84': "Markarian's Chain galaxy",
    'M 85': 'Coma lenticular', 'M 86': "Markarian's Chain galaxy", 'M 88': 'Virgo spiral', 'M 89': 'Virgo elliptical', 'M 90': 'Virgo spiral',
    'M 91': 'Coma barred spiral', 'M 92': 'Hercules Globular', 'M 93': 'Critter Cluster', 'M 94': "Croc's Eye Galaxy", 'M 95': 'Leo barred spiral',
    'M 96': 'Leo spiral', 'M 98': 'Coma spiral', 'M 100': 'Mirror Galaxy', 'M 101': 'Pinwheel Galaxy', 'M 103': 'Cassiopeia Cluster',
    'M 105': 'Leo elliptical', 'M 106': 'Canes Venatici spiral', 'M 107': 'Crucifix Cluster', 'M 108': 'Surfboard Galaxy', 'M 109': 'Vacuum Cleaner Galaxy',
    'M 110': 'Andromeda satellite', 'M 18': 'Black Swan Cluster', 'M 21': "Webb's Cross", 'M 26': 'Scutum Cluster', 'C 68': 'R CrA Nebula', 'M 32': 'Andromeda satellite',
    'C 1': 'Cepheus Cluster', 'C 2': 'Bow-Tie Nebula', 'C 3': 'Draco spiral', 'C 5': 'Hidden Galaxy', 'C 6': "Cat's Eye Nebula", 'C 7': 'Camelopardalis spiral',
    'C 8': 'Cassiopeia Cluster', 'C 10': 'Horseshoe Cluster', 'C 11': 'Bubble Nebula', 'C 12': 'Fireworks Galaxy', 'C 15': 'Blinking Planetary',
    'C 16': 'Lacerta Cluster', 'C 17': 'Andromeda satellite', 'C 18': 'Andromeda satellite', 'C 21': 'Box Galaxy', 'C 22': 'Blue Snowball',
    'C 23': 'Silver Sliver Galaxy', 'C 24': 'Perseus A', 'C 25': 'Intergalactic Wanderer', 'C 26': 'Silver Needle Galaxy', 'C 28': 'Andromeda Cluster',
    'C 29': 'Canes Venatici spiral', 'C 30': 'Deer Lick Galaxy', 'C 35': 'Coma Cluster galaxy', 'C 36': 'Coma spiral', 'C 37': 'Vulpecula Cluster',
    'C 38': 'Needle Galaxy', 'C 39': 'Eskimo Nebula', 'C 40': 'Leo spiral', 'C 42': 'Delphinus Globular', 'C 43': 'Pegasus spiral',
    'C 44': 'Pegasus barred spiral', 'C 45': 'Bootes spiral', 'C 46': "Hubble's Variable Nebula", 'C 47': 'Delphinus Globular', 'C 48': 'Cancer spiral',
    'C 50': 'Rosette Cluster', 'C 51': 'Cetus dwarf galaxy', 'C 52': 'Virgo elliptical', 'C 53': 'Spindle Galaxy', 'C 54': 'Monoceros Cluster',
    'C 55': 'Saturn Nebula', 'C 56': 'Skull Nebula', 'C 57': "Barnard's Galaxy", 'C 58': 'Canis Major Cluster', 'C 59': 'Ghost of Jupiter',
    'C 60': 'Antennae Galaxies', 'C 61': 'Antennae Galaxies', 'C 62': 'Cetus spiral', 'C 64': 'Tau Canis Majoris Cluster', 'C 66': 'Hydra Globular',
    'C 67': 'Fornax spiral', 'C 69': 'Bug Nebula', 'C 71': 'Puppis Cluster', 'C 72': 'Sculptor spiral', 'C 73': 'Columba Globular',
    'C 74': 'Eight-Burst Nebula', 'C 75': 'Scorpius Cluster', 'C 76': 'Table of Scorpius', 'C 78': 'Corona Australis Globular', 'C 79': 'Vela Globular',
    'C 81': 'Ara Globular', 'C 82': 'Ara Cluster', 'C 83': 'Centaurus spiral', 'C 84': 'Centaurus Globular', 'C 86': 'Ara Globular',
    'C 87': 'Horologium Globular', 'C 88': 'Circinus Cluster', 'C 90': 'Carina planetary nebula', 'C 93': 'Great Peacock Globular',
    'C 95': 'Triangulum Australe Cluster', 'C 98': 'Crux Cluster', 'C 101': 'Peacock Galaxy', 'C 104': 'Tucana Globular', 'C 105': 'Musca Globular',
    'C 107': 'Apus Globular', 'C 108': 'Musca Globular', 'C 109': 'Chamaeleon planetary nebula',
    'NGC 300': 'Sculptor Pinwheel', 'NGC 2516': 'Southern Beehive', 'NGC 3628': 'Hamburger Galaxy', 'NGC 7789': "Caroline's Rose",
    'NGC 1502': 'Golden Harp Cluster', 'NGC 2903': 'Leo barred spiral', 'NGC 1333': 'Embryo Nebula', 'NGC 7380': 'Wizard Nebula',
    'IC 4665': 'Summer Beehive', 'IC 4756': "Graff's Cluster", 'NGC 6633': 'Tweedledum Cluster', 'NGC 2232': 'Monoceros Cluster',
    'NGC 1973': 'Running Man (part)', 'NGC 1975': 'Running Man (part)', 'NGC 3324': 'Gabriela Mistral Nebula', 'NGC 2175': 'Monkey Head Nebula',
    'IC 1848': 'Soul Nebula', 'NGC 6530': 'Lagoon Nebula cluster', 'IC 447': 'Monoceros reflection nebula', 'IC 444': 'Gemini reflection nebula',
    'NGC 6871': 'Cygnus Cluster', 'NGC 3293': 'Gem Cluster', 'NGC 2281': 'Broken Heart Cluster', 'NGC 6281': 'Scorpius Cluster',
    'NGC 1647': 'Pirate Moon Cluster', 'NGC 6067': 'Norma Cluster', 'NGC 2547': 'Vela Cluster', 'IC 2395': 'Vela Cluster',
    'NGC 1360': 'Robin\'s Egg Nebula', 'NGC 7793': 'Sculptor Group spiral', 'NGC 3521': 'Bubble Galaxy', 'NGC 2997': 'Antlia spiral',
    'NGC 4725': 'Coma barred spiral', 'NGC 3621': 'Frame Galaxy', 'NGC 1023': 'Perseus lenticular', 'NGC 2683': 'UFO Galaxy',
    'NGC 1566': 'Spanish Dancer Galaxy', 'NGC 5195': 'Whirlpool companion', 'NGC 3184': 'Little Pinwheel', 'NGC 5866': 'Spindle Galaxy',
    'NGC 3344': 'Leo Minor spiral', 'NGC 3077': "Bode's companion", 'NGC 1232': 'Eridanus spiral', 'NGC 2841': 'Ursa Major spiral',
    'NGC 4517': 'Virgo edge-on spiral', 'NGC 1672': 'Dorado barred spiral', 'NGC 1808': 'Columba spiral', 'NGC 3198': 'Ursa Major spiral',
    'NGC 1365': 'Great Barred Spiral', 'NGC 5746': 'Virgo edge-on spiral', 'NGC 4565': 'Needle Galaxy', 'NGC 2403': 'Camelopardalis spiral',
    'NGC 891': 'Silver Sliver Galaxy', 'NGC 7331': 'Deer Lick Group', 'NGC 4631': 'Whale Galaxy', 'NGC 4656': 'Hockey Stick Galaxy',
    'NGC 5907': 'Splinter Galaxy', 'NGC 6946': 'Fireworks Galaxy', 'NGC 2392': 'Eskimo Nebula', 'NGC 7662': 'Blue Snowball',
    'NGC 6543': "Cat's Eye Nebula", 'NGC 3242': 'Ghost of Jupiter', 'NGC 7009': 'Saturn Nebula', 'NGC 457': 'Owl Cluster',
    'NGC 281': 'Pacman Nebula', 'NGC 7635': 'Bubble Nebula', 'NGC 6888': 'Crescent Nebula', 'NGC 7023': 'Iris Nebula', 'IC 5146': 'Cocoon Nebula',
    'NGC 6231': 'Northern Jewel Box', 'NGC 6752': 'Great Peacock Globular', 'NGC 6397': 'Ara Globular', 'NGC 2808': 'Carina Globular',
    'NGC 362': 'Tucana Globular', 'NGC 288': 'Sculptor Globular', 'NGC 1316': 'Fornax A', 'NGC 4945': 'Centaurus edge-on spiral',
    'NGC 55': 'Sculptor edge-on spiral', 'NGC 4449': 'Box Galaxy', 'NGC 4244': 'Silver Needle Galaxy', 'NGC 4490': 'Cocoon Galaxy',
    'NGC 2261': "Hubble's Variable Nebula", 'NGC 1579': 'Northern Trifid', 'NGC 1788': 'Cosmic Bat Nebula', 'IC 2118': 'Witch Head Nebula',
    'IC 443': 'Jellyfish Nebula', 'IC 405': 'Flaming Star Nebula', 'IC 410': 'Tadpoles Nebula', 'IC 63': 'Ghost of Cassiopeia',
    'IC 1318': 'Butterfly Nebula (Sadr region)', 'NGC 6914': 'Cygnus reflection nebula', 'NGC 7129': 'Small Cluster Nebula', 'NGC 7822': 'Cepheus Nebula',
    'NGC 1491': 'Fossil Footprint Nebula', 'NGC 2070': 'Tarantula Nebula', 'NGC 3132': 'Southern Ring Nebula', 'NGC 6302': 'Bug Nebula',
    'NGC 5128': 'Centaurus A', 'NGC 253': 'Sculptor Galaxy', 'NGC 6822': "Barnard's Galaxy", 'NGC 6188': 'Fighting Dragons of Ara',
    'NGC 3532': 'Wishing Well Cluster', 'IC 2391': 'Omicron Velorum Cluster', 'IC 2602': 'Southern Pleiades', 'NGC 4755': 'Jewel Box',
    'NGC 6744': 'Peacock Galaxy', 'NGC 2477': 'Puppis Cluster', 'NGC 2451': 'Stinging Scorpion Cluster', 'NGC 3114': 'Carina Cluster',
    'NGC 5460': 'Centaurus Cluster', 'NGC 6025': 'Triangulum Australe Cluster', 'IC 4651': 'Ara Cluster', 'NGC 6940': 'Vulpecula Cluster',
    'NGC 6939': 'Cepheus Cluster', 'NGC 6910': 'Rocking Horse Cluster', 'NGC 7160': 'Cepheus Cluster', 'NGC 7686': 'Andromeda Cluster',
    'NGC 1528': 'Perseus Cluster', 'NGC 1545': 'Perseus Cluster', 'NGC 1342': 'Stingray Cluster', 'NGC 1245': 'Perseus Cluster', 'NGC 744': 'Perseus Cluster',
    'NGC 654': 'Cassiopeia Cluster', 'NGC 225': 'Sailboat Cluster', 'NGC 129': 'Cassiopeia Cluster', 'NGC 1027': 'Cassiopeia Cluster',
    'NGC 2169': '37 Cluster', 'NGC 2264': 'Christmas Tree Cluster', 'NGC 2244': 'Rosette Cluster', 'NGC 2301': 'Great Bird Cluster',
    'NGC 2353': 'Avery\'s Island', 'NGC 2343': 'Monoceros Cluster', 'NGC 2335': 'Monoceros Cluster', 'NGC 2539': 'Dish Cluster',
    'NGC 2423': 'Puppis Cluster', 'NGC 2439': 'Puppis Cluster', 'NGC 2546': 'Puppis Cluster', 'NGC 2567': 'Puppis Cluster', 'NGC 2571': 'Puppis Cluster',
    'NGC 2645': 'Vela Cluster', 'NGC 2669': 'Vela Cluster', 'NGC 6709': 'Flying Unicorn Cluster', 'NGC 6633 ': '', 'Mel 71': 'Puppis Cluster', 'Mel 101': 'Carina Cluster',
    'NGC 6823': 'Vulpecula Cluster', 'NGC 6811': 'Hole in a Cluster', 'NGC 6866': 'Kite Cluster', 'NGC 6834': 'Cygnus Cluster', 'NGC 7039': 'Cygnus Cluster',
    'NGC 7063': 'Cygnus Cluster', 'NGC 7209': 'Lacerta Cluster', 'NGC 6997': 'Pelican Cluster', 'IC 4996': 'Cygnus Cluster', 'NGC 6871 ': '',
    'NGC 1662': 'Klingon Cluster', 'NGC 1746': 'Taurus Cluster', 'NGC 1807': 'Taurus Cluster', 'NGC 1817': 'Taurus Cluster', 'NGC 1664': 'Kite Cluster',
    'NGC 1857': 'Auriga Cluster', 'NGC 1893': 'Auriga Cluster (IC 410)', 'NGC 1931': 'Fly Nebula', 'NGC 2129': 'Gemini Cluster', 'NGC 2251': 'Monoceros Cluster',
    'NGC 2252': 'Monoceros Cluster', 'NGC 2282': 'Monoceros reflection nebula', 'NGC 2286': 'Monoceros Cluster', 'NGC 2324': 'Monoceros Cluster',
    'NGC 2354': 'Canis Major Cluster', 'NGC 2345': 'Canis Major Cluster', 'NGC 2367': 'Canis Major Cluster', 'NGC 2374': 'Canis Major Cluster', 'NGC 2384': 'Canis Major Cluster',
    'NGC 2396': 'Puppis Cluster', 'NGC 2414': 'Puppis Cluster', 'NGC 2482': 'Puppis Cluster', 'NGC 2520': 'Puppis Cluster', 'NGC 2533': 'Puppis Cluster',
    'NGC 2014': 'Red Nebula (LMC)', 'NGC 2074': 'Seahorse region (LMC)', 'NGC 2004': 'LMC cluster', 'NGC 1850': 'LMC double cluster', 'NGC 1763': 'LMC nebula',
    'NGC 1955': 'LMC cluster', 'NGC 1910': 'LMC cluster', 'NGC 1968': 'LMC cluster', 'NGC 1948': 'LMC cluster', 'NGC 1858': 'LMC nebula', 'NGC 2122': 'LMC nebula',
    'NGC 2069': 'LMC nebula', 'NGC 1778': 'LMC cluster', 'NGC 6589': 'Sagittarius reflection nebula', 'NGC 6590': 'Sagittarius reflection nebula',
    'IC 4592': 'Blue Horsehead Nebula', 'IC 4605': 'Rho Ophiuchi reflection nebula', 'IC 1287': 'Scutum reflection nebula', 'NGC 6250': 'Ara Cluster',
    'IC 1284': 'Sagittarius nebula', 'NGC 2071': 'Orion reflection nebula', 'IC 2581': 'Carina Cluster', 'NGC 3247': 'Carina nebula and cluster',
    'NGC 5662': 'Centaurus Cluster', 'NGC 6374': 'Scorpius Cluster', 'NGC 5986': 'Lupus Globular', 'NGC 5822': 'Lupus Cluster', 'NGC 5316': 'Centaurus Cluster',
    'NGC 5138': 'Centaurus Cluster', 'NGC 5281': 'Centaurus Cluster', 'NGC 2182': 'Monoceros reflection nebula', 'NGC 6284': 'Ophiuchus Globular',
    'NGC 1269': 'Eridanus barred spiral', 'NGC 3228': 'Vela Cluster', 'NGC 6322': 'Scorpius Cluster', 'NGC 6605': 'Serpens Cluster', 'NGC 6235': 'Ophiuchus Globular',
    'NGC 6356': 'Ophiuchus Globular', 'NGC 6242': 'Scorpius Cluster', 'NGC 5617': 'Centaurus Cluster', 'NGC 6167': 'Norma Cluster', 'NGC 5897': 'Libra Globular',
    'NGC 1313': 'Topsy Turvy Galaxy', 'NGC 1582': 'Perseus Cluster', 'NGC 6584': 'Telescopium Globular', 'NGC 7082': 'Cygnus Cluster', 'NGC 6553': 'Sagittarius Globular',
    'NGC 4526': 'Lost Galaxy', 'NGC 6208': 'Ara Cluster', 'NGC 6169': 'Norma Cluster', 'NGC 3572': 'Carina Cluster', 'NGC 1553': 'Dorado lenticular',
    'NGC 2353 ': '', 'NGC 1444': 'Perseus Cluster', 'NGC 6134': 'Norma Cluster', 'NGC 6178': 'Scorpius Cluster', 'NGC 1398': 'Fornax spiral', 'NGC 957': 'Perseus Cluster',
    'NGC 6200': 'Ara Cluster', 'NGC 4103': 'Crux Cluster', 'IC 4499': 'Apus Globular', 'IC 2488': 'Vela Cluster', 'NGC 4365': 'Virgo elliptical',
    'NGC 6743': 'Lyra Cluster', 'NGC 4753': 'Virgo lenticular', 'NGC 6716': 'Sagittarius Cluster', 'NGC 4349': 'Crux Cluster', 'NGC 4214': 'Canes Venatici irregular',
    'NGC 1407': 'Eridanus elliptical', 'NGC 2910': 'Vela Cluster', 'NGC 4463': 'Musca Cluster', 'NGC 6425': 'Scorpius Cluster', 'NGC 4216': 'Silver Streak Galaxy',
    'NGC 4125': 'Draco elliptical', 'NGC 6755': 'Aquila Cluster', 'NGC 3330': 'Vela Cluster', 'NGC 1395': 'Eridanus elliptical', 'NGC 2298': 'Puppis Globular',
    'NGC 4699': 'Virgo spiral', 'NGC 1549': 'Dorado elliptical', 'NGC 1433': "Milky Way's Twin", 'NGC 2768': 'Ursa Major lenticular', 'NGC 4636': 'Virgo elliptical',
    'NGC 3680': 'Centaurus Cluster', 'NGC 6520': 'Sagittarius Cluster', 'NGC 134': 'Sculptor spiral', 'NGC 6316': 'Ophiuchus Globular', 'NGC 3384': 'Leo lenticular',
    'NGC 4494': 'Coma elliptical', 'NGC 3953': 'Ursa Major barred spiral', 'NGC 1404': 'Fornax elliptical', 'NGC 6664': 'Scutum Cluster', 'NGC 3675': 'Ursa Major spiral',
    'NGC 6503': 'Lost-in-Space Galaxy', 'NGC 1380': 'Fornax lenticular', 'NGC 6469': 'Sagittarius Cluster', 'NGC 2613': 'Pyxis spiral', 'NGC 6546': 'Sagittarius Cluster',
    'NGC 6496': 'Scorpius Globular', 'NGC 4429': 'Virgo lenticular', 'NGC 6738': 'Aquila asterism', 'NGC 3519': 'Carina Cluster', 'NGC 2976': 'Ursa Major dwarf spiral',
    'NGC 3607': 'Leo lenticular', 'NGC 1792': 'Stellar Kindergarten Galaxy', 'NGC 4605': 'Ursa Major dwarf spiral', 'NGC 908': 'Cetus spiral', 'NGC 2784': 'Hydra lenticular',
    'NGC 6249': 'Scorpius Cluster', 'NGC 6259': 'Scorpius Cluster', 'NGC 2112': 'Orion Cluster', 'NGC 6152': 'Norma Cluster', 'NGC 4536': 'Virgo spiral',
    'NGC 7424': 'Grus spiral', 'IC 2714': 'Carina Cluster', 'NGC 6451': 'Scorpius Cluster', 'NGC 6300': 'Ara barred spiral', 'NGC 4473': 'Coma elliptical',
    'NGC 6281 ': '', 'NGC 2335 ': '', 'NGC 6234': '',
  };
  for (const k of Object.keys(NICKNAMES)) if (!NICKNAMES[k] || k !== k.trim()) delete NICKNAMES[k];
  // Show names as "Common name (catalogue number)" where the catalogue number leads or trails the label.
  const CAT = String.raw`(?:M ?\d+|RCW \d+|Cl \d+|HCG \d+|MWSC \d+|H \d+|NGC \d+|IC \d+|C \d+|Mel \d+|Cr \d+|Sh2-\d+|B \d+|Tr \d+|Stock \d+|ESO\S+|vdB \d+|Abell \d+)`;
  const CURATED_DISPLAY = { 'M81 & M82': "Bode's & Cigar Galaxies (M 81, M 82)", 'Lagoon & Trifid M8/M20': 'Lagoon & Trifid (M 8, M 20)' };
  const tidy = (n) => { n = n.replace(/^the\s+/i, ''); return n[0].toUpperCase() + n.slice(1); };
  function displayName(label) {
    if (CURATED_DISPLAY[label]) return CURATED_DISPLAY[label];
    let m = String(label).match(new RegExp(`^(${CAT})\\s+(.+)$`));
    if (m) return `${tidy(m[2])} (${m[1]})`;
    m = String(label).match(new RegExp(`^(.+?)\\s+(${CAT}(?:\\s*[/&]\\s*${CAT})*)$`));
    if (m) return `${m[1]} (${m[2].replace(/\bM(\d)/g, 'M $1')})`;
    m = String(label).match(new RegExp(`^(${CAT})$`));
    if (m && NICKNAMES[m[1]]) return `${NICKNAMES[m[1]]} (${m[1]})`;
    if (/^M\d+$/.test(label)) return NICKNAMES['M ' + label.slice(1)] ? `${NICKNAMES['M ' + label.slice(1)]} (M ${label.slice(1)})` : 'M ' + label.slice(1);
    return label;
  }
  // Simplified name for matching: lower case, no spaces or punctuation, "Messier 31" -> "m31", "Caldwell 14" -> "c14".
  const normName = (s) => String(s).toLowerCase().replace(/\bmessier\s*/g, 'm').replace(/\bcaldwell\s*/g, 'c').replace(/\bsh\s*2\s*-?\s*/g, 'sh2-').replace(/[^a-z0-9]/g, '');
  const catIds = (s) => [...String(s).matchAll(/\b(M|NGC|IC|C|B|Mel|Cr|Sh2-|LDN|LBN|vdB|Abell|Tr|Stock|Col) ?(\d+)\b/g)].map((m) => normName(m[1] + m[2]));
  // Give every target its other names (from the curated table and the OpenNGC search index) and return the search list:
  // the targets themselves first, then the rest of the index. Items: {name, alias: [normalised names], ra, dec, maj, min, pa, type, mag, target}.
  function buildSearch(targets, index) {
    const items = targets.map((t) => {
      const info = CURATED_INFO[t.label || t.name];
      const names = [t.name, t.label || t.name, ...(info && info[2] ? info[2].split('|') : []), ...(t.aka || [])];
      return { name: t.name, names, t, ids: new Set(names.flatMap(catIds)) };
    });
    const byId = new Map();
    for (const it of items) for (const id of it.ids) if (!byId.has(id)) byId.set(id, it);
    const rest = [];
    for (const [names, ra, dec, maj, type] of index || []) {
      const list = names.split('|');
      const own = byId.get(normName(list[0])) || list.map((n) => byId.get(normName(n))).find(Boolean);
      if (own) own.names.push(...list);
      else {
        const isCat = new RegExp(`^${CAT}$`), common = list.find((n) => !isCat.test(n)) || NICKNAMES[list[0]];
        const ids = list.filter((n) => isCat.test(n)).slice(0, 2).join(', ');
        rest.push({ name: common ? `${tidy(common)} (${ids || list[0]})` : list.length > 1 ? `${list[0]} (${list.slice(1, 3).join(', ')})` : list[0], names: list, t: { name: list[0], ra, dec, maj, min: maj, pa: 0, type } });
      }
    }
    const mk = (it, target) => {
      const seen = new Map();
      for (const n of it.names) { const k = normName(n); if (k && !seen.has(k)) seen.set(k, n); }
      return { name: it.name, alias: [...seen.keys()], orig: [...seen.values()], t: it.t, target };
    };
    return items.map((it) => mk(it, true)).concat(rest.map((it) => mk(it, false)));
  }
  // Best matches for what the user typed: exact names first, then names starting with it, then names containing it.
  function searchItems(items, query, limit = 30) {
    const q = normName(query); if (!q) return [];
    const digitEnd = /\d$/.test(q);
    const scored = [];
    for (const it of items) {
      let best = 9, hit = null;
      for (let i = 0; i < it.alias.length; i++) {
        const a = it.alias[i];
        let r = 9;
        if (a === q) r = 0;
        else if (a.startsWith(q)) r = digitEnd && /\d/.test(a[q.length]) ? 3 : 1;
        else if (q.length >= 3 && a.includes(q)) r = 2;
        if (r < best) { best = r; hit = it.orig[i]; }
      }
      if (best < 9) scored.push({ it, hit, r: best + (it.target ? 0 : 0.5) });
    }
    scored.sort((a, b) => a.r - b.r || a.it.name.length - b.it.name.length);
    // hit: the name that matched, when it isn't already part of the display name
    return scored.slice(0, limit).map((x) => Object.assign({}, x.it, { hit: normName(x.it.name).includes(normName(x.hit)) ? null : x.hit }));
  }

  // ---------- planets as seen in a telescope ----------
  const PLANET_RADIUS_KM = { Mercury: 2440, Venus: 6052, Mars: 3396, Jupiter: 71492, Saturn: 60268, Uranus: 25559, Neptune: 24764, Moon: 1737.4 };
  const KM_PER_AU = 149597870.7, ARCSEC = 180 / Math.PI * 3600;
  // Everything needed to draw a planet "north up, east left" as in the sky: apparent diameter (arcsec), lit fraction,
  // position angle (deg, N through E) of the bright limb and of the planet's north pole, Saturn's ring tilt, and
  // moons as offsets in arcsec (dx east, dy north) with whether they are behind the planet.
  function planetView(name, date) {
    const g = A.GeoVector(name, date, true), r = [g.x, g.y, g.z], dist = Math.hypot(...r), los = r.map((x) => x / dist);
    const east = norm(cross([0, 0, 1], los)), north = cross(los, east);
    const pa = (v) => wrap360(Math.atan2(dot(v, east), dot(v, north)) * R2D);
    const ill = A.Illumination(name, date);
    const sun = A.GeoVector('Sun', date, true), toSun = [sun.x - g.x, sun.y - g.y, sun.z - g.z];
    let pole = null;
    try { const ax = A.RotationAxis(name, date).north; pole = [ax.x, ax.y, ax.z]; } catch (e) { /* Moon etc. */ }
    const out = {
      name, distAU: dist, diam: 2 * PLANET_RADIUS_KM[name] / (dist * KM_PER_AU) * ARCSEC, mag: ill.mag,
      frac: ill.phase_fraction, phaseAngle: ill.phase_angle, limbPA: pa(toSun),
      polePA: pole ? pa(pole) : 0, poleTilt: pole ? Math.asin(clamp(-dot(pole, los), -1, 1)) * R2D : 0,
      ringTilt: name === 'Saturn' ? ill.ring_tilt : null, moons: [], cm: 0,
    };
    if (pole) {
      // longitude (east-positive) of the point facing us: from the IAU prime meridian angle W
      try {
        const W = A.RotationAxis(name, date).spin * D2R, N = norm(cross([0, 0, 1], pole)), M2 = cross(pole, N);
        const m = [0, 1, 2].map((i) => Math.cos(W) * N[i] + Math.sin(W) * M2[i]), q = cross(pole, m), d = los.map((x) => -x);
        out.cm = wrap360(Math.atan2(dot(d, q), dot(d, m)) * R2D);
      } catch (e) { /* ignore */ }
    }
    const addMoon = (mname, v) => {
      // v: moon position relative to the planet (AU, EQJ)
      out.moons.push({ name: mname, dx: dot(v, east) / dist * ARCSEC, dy: dot(v, north) / dist * ARCSEC, behind: dot(v, los) > 0 });
    };
    if (name === 'Jupiter') {
      const jm = A.JupiterMoons(date);
      for (const [k, nm] of [['io', 'Io'], ['europa', 'Europa'], ['ganymede', 'Ganymede'], ['callisto', 'Callisto']]) addMoon(nm, [jm[k].x, jm[k].y, jm[k].z]);
    }
    if (name === 'Saturn') {
      // Meeus X is + west along Saturn's equator, Y + towards its north pole: turn by the pole's position angle
      const P = out.polePA * D2R, Rarc = out.diam / 2;
      for (const m of saturnMoons(date)) {
        out.moons.push({ name: m.name, dx: (-m.X * Math.cos(P) + m.Y * Math.sin(P)) * Rarc, dy: (m.X * Math.sin(P) + m.Y * Math.cos(P)) * Rarc, behind: m.Z > 0 });
      }
    }
    return out;
  }

  // ---------- Saturn's moons ----------
  // Meeus, Astronomical Algorithms (2nd ed.), chapter 46: positions of Mimas, Enceladus, Tethys, Dione, Rhea, Titan,
  // Hyperion and Iapetus. Transcribed with reference to the MIT-licensed astronomia port (Sonia Keys, commenthol).
  // Saturn's geocentric direction comes from Astronomy Engine instead of VSOP87. Returns X (Saturn radii, + towards
  // the west along Saturn's equator), Y (+ towards Saturn's north pole) and Z (+ = farther than Saturn).
  const SAT_NAMES = ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Titan', 'Hyperion', 'Iapetus'];
  function precessToB1950(v) {
    const t = (2433282.4235 - 2451545.0) / 36525, as = D2R / 3600;
    const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * as, z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * as;
    const th = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * as;
    const [cz, sz, cZ, sZ, ct, st] = [Math.cos(zeta), Math.sin(zeta), Math.cos(z), Math.sin(z), Math.cos(th), Math.sin(th)];
    const P = [[cz * ct * cZ - sz * sZ, -sz * ct * cZ - cz * sZ, -st * cZ], [cz * ct * sZ + sz * cZ, -sz * ct * sZ + cz * cZ, -st * sZ], [cz * st, -sz * st, ct]];
    return P.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  }
  function saturnMoons(date) {
    const d = D2R, sc = (x) => [Math.sin(x), Math.cos(x)];
    const g = A.GeoVector('Saturn', date, false), delta = Math.hypot(g.x, g.y, g.z);
    const b = precessToB1950([g.x, g.y, g.z]), eps = 23.4457889 * d;
    const ex = b[0], ey = b[1] * Math.cos(eps) + b[2] * Math.sin(eps), ez = -b[1] * Math.sin(eps) + b[2] * Math.cos(eps);
    const lam0 = Math.atan2(ey, ex), bet0 = Math.atan2(ez, Math.hypot(ex, ey));
    const jde = A.MakeTime(date).tt + 2451545.0 - 0.0057755183 * delta;
    const t1 = jde - 2411093, t2 = t1 / 365.25, t3 = (jde - 2433282.423) / 365.25 + 1950, t4 = jde - 2411368, t5 = t4 / 365.25;
    const t6 = jde - 2415020, t7 = t6 / 36525, t8 = t6 / 365.25, t9 = (jde - 2442000.5) / 365.25, t10 = jde - 2409786, t11 = t10 / 36525;
    const W0 = 5.095 * d * (t3 - 1866.39), W1 = 74.4 * d + 32.39 * d * t2, W2 = 134.3 * d + 92.62 * d * t2;
    const W3 = 42 * d - 0.5118 * d * t5, W4 = 276.59 * d + 0.5118 * d * t5, W5 = 267.2635 * d + 1222.1136 * d * t7;
    const W6 = 175.4762 * d + 1221.5515 * d * t7, W7 = 2.4891 * d + 0.002435 * d * t7, W8 = 113.35 * d - 0.2597 * d * t7;
    const s1 = Math.sin(28.0817 * d), c1 = Math.cos(28.0817 * d), s2 = Math.sin(168.8112 * d), c2 = Math.cos(168.8112 * d);
    const e1 = 0.05589 - 0.000346 * t7;
    const subr = (lp, p, e, a, Om, i) => {
      const M = lp - p, e2 = e * e, e3 = e2 * e, e4 = e2 * e2, e5 = e3 * e2;
      const C = (2 * e - 0.25 * e3 + 0.0520833333 * e5) * Math.sin(M) + (1.25 * e2 - 0.458333333 * e4) * Math.sin(2 * M) +
        (1.083333333 * e3 - 0.671875 * e5) * Math.sin(3 * M) + 1.072917 * e4 * Math.sin(4 * M) + 1.142708 * e5 * Math.sin(5 * M);
      const r = a * (1 - e2) / (1 + e * Math.cos(M + C)), gg = Om - 168.8112 * d;
      const [si, ci] = sc(i), [sg, cg] = sc(gg), a1 = si * sg, a2 = c1 * si * cg - s1 * ci;
      const gam = Math.asin(Math.hypot(a1, a2)), u = Math.atan2(a1, a2), h = c1 * si - s1 * ci * cg, psi = Math.atan2(s1 * sg, h);
      return { lam: lp + C + u - gg - psi, r, gam, Om: 168.8112 * d + u };
    };
    const el = [];
    { // Mimas
      const L = 127.64 * d + 381.994497 * d * t1 - 43.57 * d * Math.sin(W0) - 0.72 * d * Math.sin(3 * W0) - 0.02144 * d * Math.sin(5 * W0);
      const p = 106.1 * d + 365.549 * d * t2, M = L - p, C = 2.18287 * d * Math.sin(M) + 0.025988 * d * Math.sin(2 * M) + 0.00043 * d * Math.sin(3 * M);
      el.push({ lam: L + C, r: 3.06879 / (1 + 0.01905 * Math.cos(M + C)), gam: 1.563 * d, Om: 54.5 * d - 365.072 * d * t2 });
    }
    { // Enceladus
      const L = 200.317 * d + 262.7319002 * d * t1 + 0.25667 * d * Math.sin(W1) + 0.20883 * d * Math.sin(W2);
      const p = 309.107 * d + 123.44121 * d * t2, M = L - p, C = 0.55577 * d * Math.sin(M) + 0.00168 * d * Math.sin(2 * M);
      el.push({ lam: L + C, r: 3.94118 / (1 + 0.00485 * Math.cos(M + C)), gam: 0.0262 * d, Om: 348 * d - 151.95 * d * t2 });
    }
    // Tethys
    el.push({ lam: 285.306 * d + 190.69791226 * d * t1 + 2.063 * d * Math.sin(W0) + 0.03409 * d * Math.sin(3 * W0) + 0.001015 * d * Math.sin(5 * W0),
      r: 4.880998, gam: 1.0976 * d, Om: 111.33 * d - 72.2441 * d * t2 });
    { // Dione
      const L = 254.712 * d + 131.53493193 * d * t1 - 0.0215 * d * Math.sin(W1) - 0.01733 * d * Math.sin(W2);
      const p = 174.8 * d + 30.82 * d * t2, M = L - p, C = 0.24717 * d * Math.sin(M) + 0.00033 * d * Math.sin(2 * M);
      el.push({ lam: L + C, r: 6.24871 / (1 + 0.002157 * Math.cos(M + C)), gam: 0.0139 * d, Om: 232 * d - 30.27 * d * t2 });
    }
    { // Rhea
      const pp = 342.7 * d + 10.057 * d * t2, a1 = 0.000265 * Math.sin(pp) + 0.001 * Math.sin(W4), a2 = 0.000265 * Math.cos(pp) + 0.001 * Math.cos(W4);
      const e = Math.hypot(a1, a2), p = Math.atan2(a1, a2), N = 345 * d - 10.057 * d * t2;
      const lp = 359.244 * d + 79.6900472 * d * t1 + 0.086754 * d * Math.sin(N);
      const i = 28.0362 * d + 0.346898 * d * Math.cos(N) + 0.0193 * d * Math.cos(W3), Om = 168.8034 * d + 0.736936 * d * Math.sin(N) + 0.041 * d * Math.sin(W3);
      el.push(subr(lp, p, e, 8.725924, Om, i));
    }
    { // Titan
      const L = 261.1582 * d + 22.57697855 * d * t4 + 0.074025 * d * Math.sin(W3);
      const ip = 27.45141 * d + 0.295999 * d * Math.cos(W3), Op = 168.66925 * d + 0.628808 * d * Math.sin(W3);
      const [sip, cip] = sc(ip), [sOW, cOW] = sc(Op - W8);
      const a1 = Math.sin(W7) * sOW, a2 = Math.cos(W7) * sip - Math.sin(W7) * cip * cOW, g0 = 102.8623 * d;
      const psi = Math.atan2(a1, a2), s = Math.hypot(a1, a2);
      let gg = W4 - Op - psi, w = 0;
      for (let k = 0; k < 3; k++) { w = W4 + 0.37515 * d * (Math.sin(2 * gg) - Math.sin(2 * g0)); gg = w - Op - psi; }
      const ep = 0.029092 + 0.00019048 * (Math.cos(2 * gg) - Math.cos(2 * g0)), qq = 2 * (W5 - w);
      const b1 = sip * sOW, b2 = Math.cos(W7) * sip * cOW - Math.sin(W7) * cip, th = Math.atan2(b1, b2) + W8;
      const e = ep + 0.002778797 * ep * Math.cos(qq), p = w + 0.159215 * d * Math.sin(qq), u = 2 * W5 - 2 * th + psi;
      const h = 0.9375 * ep * ep * Math.sin(qq) + 0.1875 * s * s * Math.sin(2 * (W5 - th));
      const lp = L - 0.254744 * d * (e1 * Math.sin(W6) + 0.75 * e1 * e1 * Math.sin(2 * W6) + h);
      el.push(subr(lp, p, e, 20.216193, Op + 0.031843 * d * s * Math.sin(u) / sip, ip + 0.031843 * d * s * Math.cos(u)));
    }
    { // Hyperion
      const eta = 92.39 * d + 0.5621071 * d * t6, ze = 148.19 * d - 19.18 * d * t8, th = 184.8 * d - 35.41 * d * t9, thp = th - 7.5 * d;
      const as_ = 176 * d + 12.22 * d * t8, bs = 8 * d + 24.44 * d * t8, cs = bs + 5 * d, w = 69.898 * d - 18.67088 * d * t8;
      const phi = 2 * (w - W5), chi = 94.9 * d - 2.292 * d * t8;
      const a = 24.50601 - 0.08686 * Math.cos(eta) - 0.00166 * Math.cos(ze + eta) + 0.00175 * Math.cos(ze - eta);
      const e = 0.103458 - 0.004099 * Math.cos(eta) - 0.000167 * Math.cos(ze + eta) + 0.000235 * Math.cos(ze - eta) + 0.02303 * Math.cos(ze) -
        0.00212 * Math.cos(2 * ze) + 0.000151 * Math.cos(3 * ze) + 0.00013 * Math.cos(phi);
      const p = w + 0.15648 * d * Math.sin(chi) - 0.4457 * d * Math.sin(eta) - 0.2657 * d * Math.sin(ze + eta) - 0.3573 * d * Math.sin(ze - eta) -
        12.872 * d * Math.sin(ze) + 1.668 * d * Math.sin(2 * ze) - 0.2419 * d * Math.sin(3 * ze) - 0.07 * d * Math.sin(phi);
      const lp = 177.047 * d + 16.91993829 * d * t6 + 0.15648 * d * Math.sin(chi) + 9.142 * d * Math.sin(eta) + 0.007 * d * Math.sin(2 * eta) -
        0.014 * d * Math.sin(3 * eta) + 0.2275 * d * Math.sin(ze + eta) + 0.2112 * d * Math.sin(ze - eta) - 0.26 * d * Math.sin(ze) -
        0.0098 * d * Math.sin(2 * ze) - 0.013 * d * Math.sin(as_) + 0.017 * d * Math.sin(bs) - 0.0303 * d * Math.sin(phi);
      const i = 27.3347 * d + 0.6434886 * d * Math.cos(chi) + 0.315 * d * Math.cos(W3) + 0.018 * d * Math.cos(th) - 0.018 * d * Math.cos(cs);
      const Om = 168.6812 * d + 1.40136 * d * Math.cos(chi) + 0.68599 * d * Math.sin(W3) - 0.0392 * d * Math.sin(cs) + 0.0366 * d * Math.sin(thp);
      el.push(subr(lp, p, e, a, Om, i));
    }
    { // Iapetus
      const L = 261.1582 * d + 22.57697855 * d * t4, wp = 91.796 * d + 0.562 * d * t7, psi = 4.367 * d - 0.195 * d * t7;
      const th = 146.819 * d - 3.198 * d * t7, phi = 60.47 * d + 1.521 * d * t7, PHI = 205.055 * d - 2.091 * d * t7;
      const ep = 0.028298 + 0.001156 * t11, w0 = 352.91 * d + 11.71 * d * t11, mu = 76.3852 * d + 4.53795125 * d * t10;
      const ip = (18.4602 + t11 * (-0.9518 + t11 * (-0.072 + t11 * 0.0054))) * d, Op = (143.198 + t11 * (-3.919 + t11 * (0.116 + t11 * 0.008))) * d;
      const l = mu - w0, gg = w0 - Op - psi, g1 = w0 - Op - phi, ls = W5 - wp, gs = wp - th, lT = L - W4, gT = W4 - PHI;
      const u1 = 2 * (l + gg - ls - gs), u2 = l + g1 - lT - gT, u3 = l + 2 * (gg - ls - gs), u4 = lT + gT - g1, u5 = 2 * (ls + gs);
      const a = 58.935028 + 0.004638 * Math.cos(u1) + 0.058222 * Math.cos(u2);
      const e = ep - 0.0014097 * Math.cos(g1 - gT) + 0.0003733 * Math.cos(u5 - 2 * gg) + 0.000118 * Math.cos(u3) + 0.0002408 * Math.cos(l) +
        0.0002849 * Math.cos(l + u2) + 0.000619 * Math.cos(u4);
      const w = 0.08077 * d * Math.sin(g1 - gT) + 0.02139 * d * Math.sin(u5 - 2 * gg) - 0.00676 * d * Math.sin(u3) + 0.0138 * d * Math.sin(l) +
        0.01632 * d * Math.sin(l + u2) + 0.03547 * d * Math.sin(u4);
      const lp = mu - 0.04299 * d * Math.sin(u2) - 0.00789 * d * Math.sin(u1) - 0.06312 * d * Math.sin(ls) - 0.00295 * d * Math.sin(2 * ls) -
        0.02231 * d * Math.sin(u5) + 0.0065 * d * Math.sin(u5 + psi);
      const i = ip + 0.04204 * d * Math.cos(u5 + psi) + 0.00235 * d * Math.cos(l + g1 + lT + gT + phi) + 0.0036 * d * Math.cos(u2 + phi);
      const wp2 = 0.04204 * d * Math.sin(u5 + psi) + 0.00235 * d * Math.sin(l + g1 + lT + gT + phi) + 0.00358 * d * Math.sin(u2 + phi);
      el.push(subr(lp, w0 + w / ep, e, a, Op + wp2 / Math.sin(ip), i));
    }
    // rectangular coordinates, then turn to the view from Earth (Meeus 46)
    const X = [0], Y = [0], Z = [1];
    for (const s of el) {
      const u = s.lam - s.Om, w = s.Om - 168.8112 * d;
      X.push(s.r * (Math.cos(u) * Math.cos(w) - Math.sin(u) * Math.cos(s.gam) * Math.sin(w)));
      Y.push(s.r * (Math.sin(u) * Math.cos(w) * Math.cos(s.gam) + Math.cos(u) * Math.sin(w)));
      Z.push(s.r * Math.sin(u) * Math.sin(s.gam));
    }
    X[0] = 0; Y[0] = 0;
    const [sl0, cl0] = sc(lam0), [sb0, cb0] = sc(bet0), A_ = [], B_ = [], C_ = [];
    for (let j = 0; j <= 8; j++) {
      let a = X[j], bb = c1 * Y[j] - s1 * Z[j]; const c = s1 * Y[j] + c1 * Z[j];
      const a0 = c2 * a - s2 * bb; bb = s2 * a + c2 * bb; a = a0;
      A_.push(a * sl0 - bb * cl0); bb = a * cl0 + bb * sl0;
      B_.push(bb * cb0 + c * sb0); C_.push(c * cb0 - bb * sb0);
    }
    const D = Math.atan2(A_[0], C_[0]), [sD, cD] = sc(D), K = [0, 20947, 23715, 26382, 29876, 35313, 53800, 59222, 91820];
    const out = [];
    for (let j = 1; j <= 8; j++) {
      let x = A_[j] * cD - C_[j] * sD; const y = A_[j] * sD + C_[j] * cD, z = B_[j];
      const q = x / el[j - 1].r; x += Math.abs(z) / K[j] * Math.sqrt(Math.max(0, 1 - q * q));
      const Wf = delta / (delta + z / 2475);
      out.push({ name: SAT_NAMES[j - 1], X: x * Wf, Y: y * Wf, Z: z });
    }
    return out;
  }

  // ---------- your own horizon (2.34) ----------
  // The altitude of trees, roofs and hills all the way round, from points [az, alt] (deg) marked on the sky or traced
  // from a panorama. Straight lines between neighbouring points, wrapping through north; flat at 0° with no points.
  const HZ_STEP = 0.5, HZ_N = 720;
  function makeHorizon(pts) {
    const alt = new Float32Array(HZ_N), sin = new Float32Array(HZ_N);
    const p = (pts || []).filter((q) => q && isFinite(q[0]) && isFinite(q[1])).map((q) => [wrap360(q[0]), clamp(q[1], -5, 89)])
      .sort((x, y) => x[0] - y[0]);
    if (p.length) for (let i = 0; i < HZ_N; i++) {
      const az = i * HZ_STEP;
      let j = 0; while (j < p.length && p[j][0] <= az) j++;
      const a = p[(j - 1 + p.length) % p.length], b = p[j % p.length];
      const span = wrap360(b[0] - a[0]) || 360, f = wrap360(az - a[0]) / span;
      alt[i] = a[1] + (b[1] - a[1]) * f;
    }
    let max = -90, min = 90;
    for (let i = 0; i < HZ_N; i++) { sin[i] = Math.sin(alt[i] * D2R); max = Math.max(max, alt[i]); min = Math.min(min, alt[i]); }
    const cell = (az) => Math.round(wrap360(az) / HZ_STEP) % HZ_N;
    const sinAt = (e) => sin[cell(Math.atan2(e[0], e[1]) * R2D)];
    return {
      pts: p, alt, sin, max, min,
      altAt: (az) => { const x = wrap360(az) / HZ_STEP, i = Math.floor(x) % HZ_N, f = x - Math.floor(x); return alt[i] * (1 - f) + alt[(i + 1) % HZ_N] * f; },
      sinAt, // sine of the horizon's altitude in the direction of an ENU vector
      blocked: (e) => e[2] < sinAt(e), // below the horizon line (trees, roofs, hills or the ground)
    };
  }
  // An ENU vector, or a copy pushed far below the ground when the horizon hides it, so altitude tests treat it as down.
  const behind = (e, hz) => (hz && e[2] > -1 && e[2] < hz.sinAt(e) ? [e[0], e[1], -2] : e);
    // The skyline from a list of [az, alt] points, thinned to the points that matter (within tolDeg of a straight line).
  function simplifyHorizon(pts, tolDeg = 0.4) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [i0, i1] = stack.pop(), a = pts[i0], b = pts[i1];
      let bi = -1, bd = tolDeg;
      for (let i = i0 + 1; i < i1; i++) {
        const f = (pts[i][0] - a[0]) / ((b[0] - a[0]) || 1e-9), d = Math.abs(pts[i][1] - (a[1] + (b[1] - a[1]) * f));
        if (d > bd) { bd = d; bi = i; }
      }
      if (bi > 0) { keep[bi] = 1; stack.push([i0, bi], [bi, i1]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  // ---------- horizon panorama (2.35) ----------
  // An equirectangular picture of the skyline round the observing spot, made from phone photos placed by the compass and
  // tilt sensors: azimuth 0..360° left to right, altitude PANO.top down to PANO.bot, 0.2° a pixel.
  const PANO = { w: 1800, h: 450, top: 60, bot: -30 };
  const newPano = () => ({ w: PANO.w, h: PANO.h, top: PANO.top, bot: PANO.bot, sum: new Float32Array(PANO.w * PANO.h * 4) });
  // Blend one photo into the panorama. fr: {data (RGBA), w, h, f (focal length in the photo's pixels), cam {f, r, u} (ENU)}.
  // Pixels near a photo's centre count most, so overlaps fade into each other.
  function panoAdd(p, fr) {
    const { w, h, sum } = p, dH = (p.top - p.bot) / h, hw = fr.w / 2, hh = fr.h / 2, d = fr.data, cam = fr.cam;
    const rho = Math.atan(Math.hypot(hw, hh) / fr.f), c = enuToAzAlt(cam.f), sc = Math.sin(c.alt * D2R), cc = Math.cos(c.alt * D2R);
    let n = 0;
    for (let j = 0; j < h; j++) {
      const alt = (p.top - (j + 0.5) * dH) * D2R, sa = Math.sin(alt), ca = Math.cos(alt);
      if (Math.abs(alt - c.alt * D2R) > rho) continue;
      const cosD = (Math.cos(rho) - sa * sc) / Math.max(1e-9, ca * cc), span = cosD <= -1 ? 180 : Math.acos(Math.min(1, cosD)) * R2D + 0.5;
      const k0 = Math.floor((c.az - span) / 360 * w), k1 = Math.ceil((c.az + span) / 360 * w);
      for (let k = k0; k <= Math.min(k1, k0 + w - 1); k++) {
        const i = ((k % w) + w) % w, az = (i + 0.5) / w * 2 * Math.PI;
        const v0 = ca * Math.sin(az), v1 = ca * Math.cos(az);
        const z = v0 * cam.f[0] + v1 * cam.f[1] + sa * cam.f[2]; if (z <= 0) continue;
        const px = hw + fr.f * (v0 * cam.r[0] + v1 * cam.r[1] + sa * cam.r[2]) / z - 0.5;
        const py = hh - fr.f * (v0 * cam.u[0] + v1 * cam.u[1] + sa * cam.u[2]) / z - 0.5;
        if (px < 0 || py < 0 || px >= fr.w - 1 || py >= fr.h - 1) continue;
        const ex = 1 - Math.abs(px + 0.5 - hw) / hw, ey = 1 - Math.abs(py + 0.5 - hh) / hh, wt = (ex * ey) ** 2 + 1e-4;
        const x0 = px | 0, y0 = py | 0, tx = px - x0, ty = py - y0, o = (j * w + i) * 4;
        const a = (y0 * fr.w + x0) * 4, b = a + 4, cI = a + fr.w * 4, dI = cI + 4;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        for (let ch = 0; ch < 3; ch++) sum[o + ch] += wt * (d[a + ch] * w00 + d[b + ch] * w10 + d[cI + ch] * w01 + d[dI + ch] * w11);
        sum[o + 3] += wt; n++;
      }
    }
    return n;
  }
  // The panorama as RGBA pixels (transparent where no photo covers it).
  function panoPixels(p, out) {
    out = out || new Uint8ClampedArray(p.w * p.h * 4);
    for (let o = 0; o < out.length; o += 4) {
      const wt = p.sum[o + 3];
      if (wt > 0) { out[o] = p.sum[o] / wt; out[o + 1] = p.sum[o + 1] / wt; out[o + 2] = p.sum[o + 2] / wt; out[o + 3] = 255; } else out[o + 3] = 0;
    }
    return out;
  }
  // Start a panorama from saved pixels (each counts as one photo's worth), so new photos blend into it.
  function panoFromPixels(px) {
    const p = newPano();
    for (let o = 0; o < px.length; o += 4) if (px[o + 3] > 127) { p.sum[o] = px[o]; p.sum[o + 1] = px[o + 1]; p.sum[o + 2] = px[o + 2]; p.sum[o + 3] = 1; }
    return p;
  }
  // A panorama you already have, laid onto the horizon panorama. src: {data (RGBA), w, h}. m: {az0 (azimuth of the
  // picture's left edge), degX, degY (degrees per pixel across and down), altTop (altitude of its top row)}.
  function panoFromImage(src, m) {
    const out = new Uint8ClampedArray(PANO.w * PANO.h * 4), dH = (PANO.top - PANO.bot) / PANO.h, spanX = src.w * m.degX;
    for (let j = 0; j < PANO.h; j++) {
      const y = Math.floor((m.altTop - (PANO.top - (j + 0.5) * dH)) / m.degY);
      if (y < 0 || y >= src.h) continue;
      for (let i = 0; i < PANO.w; i++) {
        const dx = wrap360((i + 0.5) * 360 / PANO.w - m.az0); if (dx >= spanX) continue;
        const x = Math.min(src.w - 1, Math.floor(dx / m.degX)), si = (y * src.w + x) * 4, o = (j * PANO.w + i) * 4;
        if (src.data[si + 3] < 128) continue;
        out[o] = src.data[si]; out[o + 1] = src.data[si + 1]; out[o + 2] = src.data[si + 2]; out[o + 3] = 255;
      }
    }
    return out;
  }
  // How a panorama picture maps onto the sky. A 360° photo sphere (twice as wide as tall, or with Google's GPano
  // tags) covers everything; another picture is taken as a level panorama whose width spans spanDeg. Photo sphere tags
  // give its compass heading and any cropping; otherwise north is put at the centre, to be turned by hand.
  function panoImportMap(w, h, gp, spanDeg) {
    gp = gp || {};
    const sphere = gp.fullW > 0 || Math.abs(w / h - 2) < 0.03;
    if (sphere) {
      const fullW = gp.fullW || w, fullH = gp.fullH || h, deg = 360 / fullW;
      return { sphere: true, az0: wrap360((gp.heading || 0) - fullW / 2 * deg + (gp.left || 0) * deg), degX: deg, degY: 180 / fullH,
        altTop: 90 - (gp.top || 0) * 180 / fullH, heading: isFinite(gp.heading) };
    }
    const deg = (spanDeg || 180) / w;
    return { sphere: false, az0: wrap360(-w / 2 * deg), degX: deg, degY: deg, altTop: h / 2 * deg, heading: false };
  }
  // Google photo sphere (GPano) tags from a JPEG's XMP text, if any.
  function parseGPano(text) {
    const g = (k) => { const m = new RegExp('GPano:' + k + '(?:="|>)\\s*(-?[\\d.]+)').exec(text); return m ? +m[1] : undefined; };
    const fullW = g('FullPanoWidthPixels'); if (!fullW) return null;
    return { fullW, fullH: g('FullPanoHeightPixels'), left: g('CroppedAreaLeftPixels') || 0, top: g('CroppedAreaTopPixels') || 0, heading: g('PoseHeadingDegrees') };
  }
  // Panorama pixel offset (RGBA) for an ENU direction, or -1 outside it.
  function panoAt(v) {
    const alt = Math.asin(clamp(v[2], -1, 1)) * R2D;
    if (alt >= PANO.top || alt <= PANO.bot) return -1;
    const j = ((PANO.top - alt) / (PANO.top - PANO.bot) * PANO.h) | 0, i = ((wrap360(Math.atan2(v[0], v[1]) * R2D) / 360 * PANO.w) | 0) % PANO.w;
    return (j * PANO.w + i) * 4;
  }

  // The skyline traced from a daylight panorama: in each column, from the top down, the first place where the sky (bright,
  // and the colour of the sky at the top of the photos) gives way to something solid for at least a degree. Returns [az, alt] points,
  // thinned to the corners, for makeHorizon. Columns with no photo are skipped (straight lines bridge them).
  function traceSkyline(px, tolDeg = 0.35) {
    const { w, h, top, bot } = PANO, dH = (top - bot) / h, lum = (o) => 0.3 * px[o] + 0.55 * px[o + 1] + 0.15 * px[o + 2];
    // the sky's colour: the brighter half of the top few degrees of each column the photos cover
    const hi = [], band = Math.round(4 / dH);
    for (let i = 0; i < w; i += 2) {
      let j = 0; while (j < h && !px[(j * w + i) * 4 + 3]) j++;
      for (let k = j; k < Math.min(h, j + band); k++) hi.push((k * w + i) * 4);
    }
    if (hi.length < 200) return [];
    hi.sort((a, b) => lum(b) - lum(a));
    const ref = [0, 0, 0], half = hi.slice(0, Math.ceil(hi.length / 2));
    for (const o of half) for (let c = 0; c < 3; c++) ref[c] += px[o + c] / half.length;
    const refL = 0.3 * ref[0] + 0.55 * ref[1] + 0.15 * ref[2];
    const sky = (o) => {
      const L = lum(o); if (L < 0.55 * refL) return false;
      const d = Math.hypot(px[o] - ref[0], px[o + 1] - ref[1], px[o + 2] - ref[2]);
      // close to the sky's colour, or brighter and no yellower (the sky gets paler towards the horizon)
      return d < 0.22 * refL + 18 || (L >= 0.9 * refL && px[o + 2] >= 0.8 * px[o]);
    };
    const run = Math.max(3, Math.round(1 / dH)), alt = new Float32Array(w).fill(NaN);
    for (let i = 0; i < w; i++) {
      let solid = 0, first = -1, seen = false;
      for (let j = 0; j < h; j++) {
        const o = (j * w + i) * 4; if (!px[o + 3]) { if (seen) break; continue; }
        if (!seen) { seen = true; if (!sky(o)) { first = j; break; } } // something solid right at the top of the photo
        if (sky(o)) solid = 0; else if (++solid >= run) { first = j - run + 1; break; }
      }
      if (first >= 0) alt[i] = top - first * dH;
    }
    // smooth single-column noise with a median of 5
    const out = [];
    for (let i = 0; i < w; i++) {
      if (isNaN(alt[i])) continue;
      const win = []; for (let k = -2; k <= 2; k++) { const a = alt[(i + k + w) % w]; if (!isNaN(a)) win.push(a); }
      win.sort((a, b) => a - b);
      out.push([(i + 0.5) * 360 / w, Math.max(-5, win[win.length >> 1])]);
    }
    return simplifyHorizon(out, tolDeg);
  }
  // Distance in km between two places (haversine).
  function distKm(lat1, lon1, lat2, lon2) {
    const a = Math.sin((lat2 - lat1) * D2R / 2) ** 2 + Math.cos(lat1 * D2R) * Math.cos(lat2 * D2R) * Math.sin((lon2 - lon1) * D2R / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // ---------- best targets tonight ----------
  // Sky snapshots across the coming night (every 20 min while the Sun is below -15 deg; -8 deg if it never gets that dark).
  function nightSamples(date, lat, lon, height, stepMin = 20) {
    const obs = new A.Observer(lat, lon, height || 0), all = [];
    for (let m = 0; m <= 18 * 60; m += stepMin) {
      const d = new Date(date.getTime() + m * 60e3);
      const sun = bodyPosition('Sun', d, obs).alt;
      if (sun > -8) { if (all.length && all[all.length - 1].sun <= -8) break; else continue; }
      const moon = bodyPosition('Moon', d, obs);
      all.push({ t: d, sun, M: eqjToEnu(d, lat, lon, height), moonV: azAltToEnu(moon.az, moon.alt), moonAlt: moon.alt });
    }
    const dark = all.filter((s) => s.sun <= -15);
    return { samples: dark.length ? dark : all, moonFrac: A.Illumination('Moon', date).phase_fraction, deep: dark.length > 0 };
  }
  const typeGroup = (type) => (/galax/.test(type || '') ? 'galaxy' : /emission|supernova|planetary|cluster with/.test(type || '') ? 'emission'
    : /nebula/.test(type || '') ? 'nebula' : 'cluster');
  // Rank targets for the night. opts: {bortle, frame: {w, h} deg or null, minAlt, horizon (makeHorizon)}. Lower score is better.
  function bestTonight(targets, night, opts = {}) {
    const { samples, moonFrac } = night, minAlt = opts.minAlt || 30, bortle = opts.bortle || 4, sinMin = Math.sin(minAlt * D2R);
    if (!samples.length) return [];
    const stepH = samples.length > 1 ? (samples[1].t - samples[0].t) / 3600e3 : 0.33;
    const out = [];
    for (const t of targets) {
      const v = t.v || raDecToVec(t.ra, t.dec);
      let maxZ = -2, best = null, hours = 0, moonHit = 0;
      for (const s of samples) {
        const e = behind(mulMV(s.M, v), opts.horizon), z = e[2];
        if (z > maxZ) { maxZ = z; best = s; }
        if (z >= sinMin) {
          hours += stepH;
          if (s.moonAlt > 0) { const sep = Math.acos(clamp(dot(e, s.moonV), -1, 1)) * R2D; moonHit += stepH * (sep < 30 ? 1.5 : sep < 60 ? 1 : 0.6); }
        }
      }
      if (hours < 1) continue;
      const g = typeGroup(t.type), mag = t.mag ?? 8, maj = Math.max(t.maj * 60, 1);
      let score = mag - 2 * Math.log10(maj);
      score -= 0.5 * Math.min(hours, 6) + 2 * (maxZ - sinMin);
      // Moonlight and light pollution hurt galaxies and dusty nebulae most; emission nebulae can be shot with a filter.
      const sens = g === 'galaxy' || g === 'nebula' ? 1 : g === 'emission' ? 0.35 : 0.15;
      score += sens * (2.5 * moonFrac * moonHit / hours + 0.5 * Math.max(0, bortle - 3));
      if (/open cluster|star cloud/.test(t.type || '')) score += 1; // fine to see, less rewarding to image
      if (opts.frame) {
        const fShort = Math.min(opts.frame.w, opts.frame.h);
        if (t.maj < 0.1 * fShort) score += 2; else if (t.maj < 0.25 * fShort) score += 0.8;
      }
      out.push({ t, score, maxAlt: Math.asin(clamp(maxZ, -1, 1)) * R2D, bestTime: best.t, hours, group: g });
    }
    out.sort((a, b) => a.score - b.score);
    // Drop parts of something already listed higher (e.g. NGC 869 under the Double Cluster)
    const kept = [];
    for (const x of out) {
      const v = x.t.v || raDecToVec(x.t.ra, x.t.dec);
      if (kept.some((k) => Math.acos(clamp(dot(v, k.v), -1, 1)) * R2D < Math.max(0.2, 0.5 * k.x.t.maj))) continue;
      kept.push({ x, v });
    }
    return kept.map((k) => k.x);
  }

  // ---------- plan ahead ----------
  // Milky Way core (Sgr A*) direction, J2000.
  const MW_CORE = { ra: 266.42, dec: -29.01 };
  // Local noon (approximate, from longitude) of a calendar day given as 'YYYY-MM-DD'.
  function localNoon(ymd, lon) {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12) - (lon / 15) * 3600e3);
  }
  // One night's observing summary, for the night that starts on the evening of `noon`.
  // Samples every `stepMin` minutes from noon to the next noon.
  function planNight(noon, lat, lon, height, stepMin = 10) {
    const obs = new A.Observer(lat, lon, height || 0), stepH = stepMin / 60;
    const tn = tonight(noon, lat, lon, height);
    const core = raDecToVec(MW_CORE.ra, MW_CORE.dec);
    const planets = {};
    for (const n of PLANETS) planets[n] = { name: n, maxAlt: -90, at: null, from: null, to: null };
    let darkH = 0, moonFreeH = 0, coreH = 0, coreFreeH = 0, coreBest = null, coreBestAlt = -90, coreFrom = null, coreTo = null;
    let moonUpDark = false;
    for (let m = 0; m <= 24 * 60; m += stepMin) {
      const d = new Date(noon.getTime() + m * 60e3);
      const sun = bodyPosition('Sun', d, obs).alt;
      if (sun > -6) continue;
      // planets: count when the sky is at least in nautical twilight and the planet is 10 deg up
      const planetStep = m % 20 === 0;
      if (planetStep) for (const n of PLANETS) {
        const a = bodyPosition(n, d, obs).alt, P = planets[n];
        if (a > P.maxAlt) { P.maxAlt = a; P.at = d; }
        if (a >= 10) { if (!P.from) P.from = d; P.to = d; }
      }
      if (sun > -18) continue;
      const moonAlt = bodyPosition('Moon', d, obs).alt;
      darkH += stepH;
      if (moonAlt < 0) moonFreeH += stepH; else moonUpDark = true;
      const e = mulMV(eqjToEnu(d, lat, lon, height), core), ca = Math.asin(clamp(e[2], -1, 1)) * R2D;
      if (ca >= 15) {
        coreH += stepH; if (moonAlt < 0) coreFreeH += stepH;
        if (!coreFrom) coreFrom = d; coreTo = d;
        if (ca > coreBestAlt) { coreBestAlt = ca; coreBest = d; }
      }
    }
    const mid = tn.darkStart && tn.darkEnd ? new Date((tn.darkStart.getTime() + tn.darkEnd.getTime()) / 2) : new Date(noon.getTime() + 12 * 3600e3);
    const ph = A.MoonPhase(mid), frac = A.Illumination('Moon', mid).phase_fraction;
    const vis = Object.values(planets).filter((p) => p.from).map((p) => ({ name: p.name, from: p.from, to: p.to, maxAlt: p.maxAlt, at: p.at }));
    return {
      noon, darkStart: tn.darkStart, darkEnd: tn.darkEnd, sunset: tn.sunset, sunrise: tn.sunrise,
      moonrise: tn.moonrise, moonset: tn.moonset, moonPhase: moonPhaseName(ph), moonAngle: ph, moonFrac: frac, moonUpDark,
      darkH, moonFreeH, core: { hours: coreH, moonFree: coreFreeH, from: coreFrom, to: coreTo, best: coreBest, bestAlt: coreBestAlt },
      planets: vis,
    };
  }

  // Highest altitude an object of declination `dec` reaches from latitude `lat` (deg; negative = never rises).
  const maxAltFrom = (dec, lat) => 90 - Math.abs(lat - dec);
  const decOf = (t) => (t.dec !== undefined ? t.dec : Math.asin(clamp((t.v || [0, 0, 0])[2], -1, 1)) * R2D);

  // ---------- trip shooting plan ----------
  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const compassOf = (az) => COMPASS[Math.round(wrap360(az) / 45) % 8];
  // Clock-aligned sky snapshots every `stepMin` minutes through the dark part of the night that starts on the evening
  // of `noon`: astronomical darkness (Sun 18° down), else Sun 12° down, else 8° down (summer far from the equator).
  function darkSamples(noon, lat, lon, height, stepMin = 10) {
    const obs = new A.Observer(lat, lon, height || 0);
    let limit, a, b;
    for (limit of [-18, -12, -8]) {
      a = A.SearchAltitude('Sun', obs, -1, noon, 1, limit); b = a && A.SearchAltitude('Sun', obs, +1, a.date, 1, limit);
      if (a && b) break;
    }
    const mid = a && b ? new Date((a.date.getTime() + b.date.getTime()) / 2) : new Date(noon.getTime() + 12 * 3600e3);
    const moonFrac = A.Illumination('Moon', mid).phase_fraction;
    if (!a || !b) return { samples: [], moonFrac, limit: null };
    const five = 5 * 60e3, t0 = Math.ceil(a.date.getTime() / five) * five, t1 = Math.floor(b.date.getTime() / five) * five, samples = [];
    for (let t = t0; t <= t1; t += stepMin * 60e3) {
      const d = new Date(t), moon = bodyPosition('Moon', d, obs);
      samples.push({ t: d, M: eqjToEnu(d, lat, lon, height), moonV: azAltToEnu(moon.az, moon.alt), moonAlt: moon.alt });
    }
    return { samples, moonFrac, limit, start: a.date, end: b.date };
  }
  // ---------- Messier planner (2.49) ----------
  // How a Messier object (or any target) sits from a latitude: its highest altitude, reached when it crosses the
  // meridian, the way to look then (S when it culminates south of the zenith, N when north), and a level:
  // 'never' (never rises), 'hard' (under 20°: low in the haze, needs a flat, dark horizon that way), 'low' (20–30°) or 'ok'.
  function messierReach(dec, lat) {
    const maxAlt = maxAltFrom(dec, lat);
    const level = maxAlt <= 0 ? 'never' : maxAlt < 20 ? 'hard' : maxAlt < 30 ? 'low' : 'ok';
    return { maxAlt, dir: dec < lat ? 'S' : 'N', level, circumpolar: Math.abs(lat + dec) >= 90 };
  }
  // The altitude an object has to clear to count as up: minAlt, or for one that never gets that high from latitude
  // `lat` (M 7 from Spain), within 5° of its highest (at least 3° up), so its best few hours still show.
  const messierMinAlt = (o, minAlt, lat) => (lat === undefined || lat === null ? minAlt : Math.min(minAlt, Math.max(3, maxAltFrom(decOf(o), lat) - 5)));
  // One night for a list of objects, from darkSamples' snapshots: hours above minAlt in darkness (clear of your
  // horizon when one is given), the first and last moment, the highest point in darkness with its direction, and how
  // far the Moon is then (null when it is down).
  function messierNight(objs, night, opts = {}) {
    const minAlt = opts.minAlt ?? 20, S = (night && night.samples) || [];
    const step = S.length > 1 ? (S[1].t - S[0].t) / 3600e3 : 0;
    return objs.map((o) => {
      const v = o.v || raDecToVec(o.ra, o.dec), sinMin = Math.sin(messierMinAlt(o, minAlt, opts.lat) * D2R);
      let hours = 0, from = null, to = null, best = -2, bi = -1, be = null;
      for (let i = 0; i < S.length; i++) {
        const e = mulMV(S[i].M, v);
        if (behind(e, opts.horizon)[2] >= sinMin) { hours += step; if (!from) from = S[i].t; to = S[i].t; }
        if (e[2] > best) { best = e[2]; bi = i; be = e; }
      }
      if (bi < 0) return { hours: 0, from: null, to: null, bestAlt: null, at: null, dir: '', moonSep: null };
      const s = S[bi], az = wrap360(Math.atan2(be[0], be[1]) * R2D);
      const moonSep = s.moonAlt > 0 ? Math.acos(clamp(dot(be, s.moonV), -1, 1)) * R2D : null;
      return { hours, from, to, bestAlt: Math.asin(clamp(best, -1, 1)) * R2D, at: s.t, dir: compassOf(az), moonSep };
    });
  }
  // A year ahead, one night a month (the 15th, from the month of `firstYmd`): hours above minAlt in darkness for each
  // object, and the moment it is highest, so a target that is down tonight can be shown in its best month.
  function messierYear(objs, lat, lon, firstYmd, opts = {}) {
    const [y, m] = firstYmd.split('-').map(Number), months = [];
    for (let k = 0; k < 12; k++) {
      const d = new Date(Date.UTC(y, m - 1 + k, 15)), ymd = d.toISOString().slice(0, 10);
      let night = { samples: [] };
      try { night = darkSamples(localNoon(ymd, lon), lat, lon, 0, opts.stepMin || 30); } catch (e) { /* no darkness */ }
      months.push({ ymd, month: d.getUTCMonth(), res: messierNight(objs, night, Object.assign({ lat }, opts)) });
    }
    return { months, objs: objs.map((o, i) => {
      const hours = months.map((x) => x.res[i].hours), top = Math.max(...hours);
      const best = months.reduce((a, x) => (x.res[i].hours > (a ? a.res[i].hours : 0) ? x : a), null);
      return { hours, best: best ? best.month : null, at: best ? best.res[i].at : null, good: hours.map((h) => h >= 1.5 && h >= 0.6 * top) };
    }) };
  }
  // Messier marathon: a shooting list in observing order for the night that starts on the evening of `noon`, from
  // evening to morning twilight (Sun `sunLimit`° down, default 10° so M 74 and M 77 are still there after sunset and
  // M 30 before sunrise). Each object needs `slotMin` minutes at least `minAlt` up (or, for one that never gets that
  // high from here, near its highest). Earliest deadline first: at each moment the object that is up and will set
  // (or drop into the dawn) soonest goes next, which is the right order for jobs of equal length.
  function messierMarathon(objs, noon, lat, lon, opts = {}) {
    const minAlt = opts.minAlt ?? 10, slotMin = opts.slotMin || 4, stepMin = opts.stepMin || 1, sunLimit = opts.sunLimit ?? -10;
    const obs = new A.Observer(lat, lon, 0);
    const a = A.SearchAltitude('Sun', obs, -1, noon, 1, sunLimit), b = a && A.SearchAltitude('Sun', obs, +1, a.date, 1, sunLimit);
    const mid = a && b ? new Date((a.date.getTime() + b.date.getTime()) / 2) : new Date(noon.getTime() + 12 * 3600e3);
    const moonFrac = A.Illumination('Moon', mid).phase_fraction;
    const out = { start: a ? a.date : null, end: b ? b.date : null, moonFrac, list: [], missed: [], possible: 0 };
    if (!a || !b) { out.missed = objs.map((o, i) => ({ i, why: 'dark' })); return out; }
    const t0 = a.date.getTime(), N = Math.floor((b.date.getTime() - t0) / (stepMin * 60e3)) + 1, Ms = [];
    for (let k = 0; k < N; k++) Ms.push(eqjToEnu(new Date(t0 + k * stepMin * 60e3), lat, lon, 0));
    const up = objs.map((o) => {
      const v = o.v || raDecToVec(o.ra, o.dec), s = Math.sin(Math.min(minAlt, Math.max(3, maxAltFrom(decOf(o), lat) - 3)) * D2R);
      const u = new Uint8Array(N); for (let k = 0; k < N; k++) u[k] = behind(mulMV(Ms[k], v), opts.horizon)[2] >= s ? 1 : 0;
      return u;
    });
    // for each moment it is up, the last moment of that spell
    const ends = up.map((u) => { const e = new Int32Array(N); for (let k = N - 1; k >= 0; k--) e[k] = u[k] ? (k + 1 < N && u[k + 1] ? e[k + 1] : k) : -1; return e; });
    const slot = Math.max(1, Math.ceil(slotMin / stepMin - 1e-9)), done = new Uint8Array(objs.length);
    out.possible = up.filter((u) => u.some((x) => x)).length;
    for (let k = 0; k < N;) {
      let best = -1, bestEnd = Infinity;
      for (let i = 0; i < objs.length; i++) if (!done[i] && up[i][k]) { const e = ends[i][k]; if (e < bestEnd) { bestEnd = e; best = i; } }
      if (best < 0) { k++; continue; }
      done[best] = 1;
      const t = new Date(t0 + k * stepMin * 60e3), e = mulMV(Ms[k], objs[best].v || raDecToVec(objs[best].ra, objs[best].dec));
      const az = wrap360(Math.atan2(e[0], e[1]) * R2D);
      out.list.push({ i: best, t, alt: Math.asin(clamp(e[2], -1, 1)) * R2D, dir: compassOf(az), until: new Date(t0 + bestEnd * stepMin * 60e3), last: bestEnd >= N - 1 });
      k += slot;
    }
    for (let i = 0; i < objs.length; i++) if (!done[i]) out.missed.push({ i, why: maxAltFrom(decOf(objs[i]), lat) <= 0 ? 'never' : up[i].some((x) => x) ? 'time' : 'day' });
    return out;
  }
  // The best nights for a marathon in the year from `firstYmd`: each new Moon and the two nights either side, ranked by
  // how many objects fit, then by the Moon. Returns the best night of each new Moon.
  function marathonNights(objs, lat, lon, firstYmd, opts = {}) {
    const res = [];
    let d = new Date(firstYmd + 'T00:00:00Z');
    for (let n = 0; n < 13; n++) {
      const nm = A.SearchMoonPhase(0, d, 40); if (!nm) break;
      let best = null;
      for (let off = -2; off <= 2; off++) {
        const day = new Date(nm.date.getTime() + off * 864e5 + lon / 15 * 3600e3 - 12 * 3600e3).toISOString().slice(0, 10);
        if (day < firstYmd) continue;
        const m = messierMarathon(objs, localNoon(day, lon), lat, lon, Object.assign({}, opts, { stepMin: opts.slotMin || 4 }));
        const k = m.list.length - m.moonFrac;
        if (!best || k > best.k) best = { ymd: day, count: m.list.length, possible: m.possible, moonFrac: m.moonFrac, k };
      }
      if (best) res.push(best);
      d = new Date(nm.date.getTime() + 5 * 864e5);
    }
    return res;
  }
  // Best dates for each object over the year from `firstYmd`: the nights it crosses the meridian (its highest point,
  // due south or north) in full darkness, and the night it does so in the middle of the dark hours. Every `stepDays`
  // nights; where it never gets fully dark the darkness falls back to the Sun 12° then 8° down, as in darkSamples.
  // Returns per object {from, to, best (YYYY-MM-DD, the evening of the night), at (Date of the meridian crossing that
  // night), maxAlt, days}, or null when it never crosses the meridian in the dark (or never rises).
  function messierBestDates(objs, lat, lon, firstYmd, opts = {}) {
    const step = opts.stepDays || 3, obs = new A.Observer(lat, lon, 0), nights = [];
    const [y, m, d] = firstYmd.split('-').map(Number);
    for (let k = 0; k < 366; k += step) {
      const ymd = new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10), noon = localNoon(ymd, lon);
      let a = null, b = null;
      for (const limit of [-18, -12, -8]) {
        a = A.SearchAltitude('Sun', obs, -1, noon, 1, limit); b = a && A.SearchAltitude('Sun', obs, +1, a.date, 1, limit);
        if (a && b) break;
      }
      if (!a || !b) { nights.push(null); continue; }
      const t0 = a.date.getTime(), lst0 = (A.SiderealTime(a.date) + lon / 15 + 24) % 24;
      nights.push({ ymd, t0, t1: b.date.getTime(), lst0 });
    }
    const N = nights.length;
    return objs.map((o) => {
      const maxAlt = maxAltFrom(decOf(o), lat); if (maxAlt <= 0) return null;
      const ra = (o.ra !== undefined ? o.ra : wrap360(Math.atan2((o.v || [1, 0, 0])[1], (o.v || [1, 0, 0])[0]) * R2D)) / 15;
      // for each night: the meridian crossing after dusk, whether it is before dawn, and how far from mid-darkness
      const hit = nights.map((n) => {
        if (!n) return null;
        const t = n.t0 + ((ra - n.lst0 + 48) % 24) / 1.00273791 * 3600e3;
        return t <= n.t1 ? { t, off: Math.abs(t - (n.t0 + n.t1) / 2) } : null;
      });
      let bi = -1; hit.forEach((h, i) => { if (h && (bi < 0 || h.off < hit[bi].off)) bi = i; });
      if (bi < 0) return null;
      // the run of nights around the best one (it may wrap past the end of the year scanned)
      let i0 = bi, i1 = bi, n = 1;
      while (n < N && hit[(i0 - 1 + N) % N]) { i0 = (i0 - 1 + N) % N; n++; }
      while (n < N && hit[(i1 + 1) % N]) { i1 = (i1 + 1) % N; n++; }
      return { from: nights[i0].ymd, to: nights[i1].ymd, best: nights[bi].ymd, at: new Date(hit[bi].t), maxAlt, days: n * step, allYear: n >= N };
    });
  }
  // Suggested filter, exposure and gain for a target on a given smart telescope (scope id from SCOPES, or none).
  function shotSettings(t, group, scopeId, rig) {
    const type = t.type || '', duo = group === 'emission', small = (t.maj || 1) < 0.15, bright = (t.mag ?? 8) <= 4;
    if (rig) {
      // Your own rig: sub length from the focal ratio (exposure goes as f-ratio squared), f/5 as the reference.
      const N = rigInfo(rig).fRatio || 5, NICE = [15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600];
      let base = (duo ? 300 : 120) * (N / 5) ** 2;
      if (bright && (t.maj || 1) <= 1.5) base /= 2; // compact bright cores (M 42) saturate; big faint glows like IC 1396 don't
      const exp = NICE.reduce((a, b) => (Math.abs(b - base) < Math.abs(a - base) ? b : a));
      const filt = duo ? (rig.mono ? 'Hα + OIII' : 'Duo-Band') : (rig.mono ? 'LRGB' : 'No filter');
      return { filter: duo ? 'Duo-Band' : 'Astro', text: `${filt} · ${exp}s` };
    }
    if (/^s\d/.test(scopeId || '')) return duo ? { filter: 'Duo-Band', text: 'LP filter · 20s' } : { filter: 'Astro', text: 'No filter · 10s' };
    const dwarf = /^dwarf|^draco/.test(scopeId || '');
    let exp, gain;
    if (duo) { exp = small ? 10 : 15; gain = bright ? 180 : 200; } else {
      exp = 10; gain = /open cluster|star cloud/.test(type) ? 80 : /globular/.test(type) ? 100 : 90;
    }
    return { filter: duo ? 'Duo-Band' : 'Astro', text: `${duo ? 'Duo-Band' : 'Astro'} · ${exp}s${dwarf ? ` · G${gain}` : ''}` };
  }
  // Compass path of a target across a stretch of samples, e.g. 'SE → S → SW'.
  function dirPath(z, i0, i1) {
    let top = i0;
    for (let i = i0; i <= i1; i++) if (z[i][2] > z[top][2]) top = i;
    const out = [];
    for (const i of [i0, top, i1]) { const c = compassOf(enuToAzAlt(z[i]).az); if (out[out.length - 1] !== c) out.push(c); }
    return out.join(' → ');
  }
  const altOf = (e) => Math.asin(clamp(e[2], -1, 1)) * R2D;
  const hm = (min) => { const m = Math.round(min / 10) * 10; return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`; };
  // What a target is like to shoot, when the catalogue has no note for it.
  function genericNote(t, g) {
    const type = t.type || '';
    if (/globular/.test(type)) return 'Globular cluster; fine in moonlight';
    if (/open cluster|star cloud/.test(type)) return 'Star cluster; fine in moonlight';
    if (/planetary/.test(type)) return 'Planetary nebula; small, bright and colourful';
    if (/supernova/.test(type)) return 'Supernova remnant; narrowband shows the filaments';
    if (g === 'emission') return 'Emission nebula; narrowband cuts through moonlight';
    if (/reflection|dark/.test(type)) return 'Dusty nebula; needs dark sky';
    if (g === 'galaxy') return (t.mag ?? 10) < 9.5 ? 'Bright galaxy; best in dark sky' : 'Faint galaxy; needs dark sky and 2 h+';
    return 'Deep-sky target';
  }
  const SHOW_TIER = (type, g) => (/open cluster|star cloud/.test(type) ? 2 : /planetary/.test(type) ? 1 : /globular/.test(type) ? 0.8
    : /reflection|dark/.test(type) ? 0.6 : g === 'galaxy' ? 0.3 : 0);
  // A detailed shooting plan for a run of nights at one place: back-to-back slots (up to about 2 h with 10 minutes
  // between them to re-aim), the best target for each slot, and backups. Targets are repeated on later nights to
  // build up longer stacks. nights: darkSamples(...) for each night, in order.
  // opts: {minAlt, bortle, frame {w, h}, scopeId, homeLat, homeLimit, onlyAway, slotMax, slotMin, gapMin, maxRepeat, horizon (makeHorizon)}
  function planTrip(targets, nights, opts = {}) {
    const minAlt = opts.minAlt ?? 20, sinMin = Math.sin(minAlt * D2R), bortle = opts.bortle || 4;
    const slotLen = opts.slotLen || 95, slotMin = opts.slotMin || 50, gapMin = opts.gapMin ?? 10, maxRepeat = opts.maxRepeat || 2;
    // night-independent quality of each target (lower is better)
    const pool = [];
    for (const t of targets) {
      const dec = decOf(t), home = opts.homeLat !== undefined && opts.homeLat !== null ? maxAltFrom(dec, opts.homeLat) : null;
      if (opts.onlyAway && home !== null && home >= (opts.homeLimit ?? 20)) continue;
      const g = typeGroup(t.type), type = t.type || '', maj = Math.max((t.maj || 0.1) * 60, 1);
      // well-known showpieces rank by kind (nebulae and galaxies first, star clusters last), the rest by brightness and size
      let q = t.showpiece ? SHOW_TIER(type, g) + 0.25 * (clamp(t.mag ?? 8, 3, 12) - 7) - 2
        : clamp(t.mag ?? 9, 3, 12) - 1.6 * Math.log10(Math.min(maj, 60)) + (/open cluster|star cloud|star field/.test(type) ? 3.5 : 0);
      const sens = g === 'galaxy' || /reflection|dark/.test(type) ? 1 : g === 'emission' ? 0.35 : 0.15;
      q += sens * 0.5 * Math.max(0, bortle - 3);
      if (/dark nebula/.test(type)) q += 3;
      if (/dwarf/i.test(t.name)) q += 3; // dwarf spheroidal galaxies are ghostly
      if (opts.frame) {
        const f = Math.min(opts.frame.w, opts.frame.h);
        if (t.maj < 0.08 * f) q += 2.5; else if (t.maj < 0.2 * f) q += 1;
        if (t.maj > 3 * Math.max(opts.frame.w, opts.frame.h)) q += 2; // a big mosaic
      }
      pool.push({ t, v: t.v || raDecToVec(t.ra, t.dec), g, q, sens, home, set: shotSettings(t, g, opts.scopeId, opts.rig) });
    }
    const shot = new Map(); // target -> {n: nights shot, min: total minutes}
    return nights.map((night) => {
      const S = night.samples || [], last = S.length - 1;
      if (last < 2) return { slots: [], backups: [] };
      // share the night evenly between slots of about slotLen minutes
      const step = (S[1].t - S[0].t) / 60e3, minPer = Math.round(slotMin / step), gap = Math.round(gapMin / step);
      const k = Math.max(1, Math.round((last + gap) / (slotLen / step + gap))), per = Math.max(minPer, Math.floor((last - gap * (k - 1)) / k));
      const moonFrac = night.moonFrac || 0;
      const cands = [];
      for (const c of pool) {
        const z = S.map((s) => behind(mulMV(s.M, c.v), opts.horizon));
        let up = 0; for (const e of z) if (e[2] >= sinMin) up++;
        if (up) cands.push(Object.assign({ z, up }, c));
      }
      // moonlight cost for a target over samples i0..i1; galaxies and dusty nebulae get a bonus for Moon-free sky
      const moonCost = (c, i0, i1) => {
        let m = 0, free = 0;
        for (let i = i0; i <= i1; i++) {
          const s = S[i]; if (s.moonAlt <= 0) { free++; continue; }
          const sep = Math.acos(clamp(dot(c.z[i], s.moonV), -1, 1)) * R2D; m += sep < 30 ? 1.5 : sep < 60 ? 1 : 0.6;
        }
        const n = i1 - i0 + 1;
        return c.sens * (2.5 * moonFrac * m / n - (c.sens === 1 ? 1 : 0) * free / n);
      };
      const used = new Set(), slots = [];
      // part of (or the same patch of sky as) something already chosen, e.g. IC 4605 next to the Rho Ophiuchi clouds
      const overlaps = (c) => { for (const u of used) if (Math.acos(clamp(dot(c.v, u.v || raDecToVec(u.ra, u.dec)), -1, 1)) * R2D < Math.max(0.2, 0.5 * Math.max(u.maj || 0, c.t.maj || 0))) return true; return false; };
      let i0 = 0;
      while (i0 < last) {
        let best = null, bs = Infinity, bi1 = i0;
        for (const relax of [false, true]) {
          for (const c of cands) {
            if (used.has(c.t) || c.z[i0][2] < sinMin || overlaps(c)) continue;
            const sh = shot.get(c.t);
            if (!relax && sh && sh.n >= maxRepeat) continue; // enough nights on this one
            let run = i0; while (run < last && c.z[run + 1][2] >= sinMin) run++;
            // fold a short end of the night into this slot rather than leave a stub
            let i1 = last - i0 <= per + minPer && run === last ? last : Math.min(run, i0 + per);
            if (i1 < last && last - i1 - gap < minPer && run === last) i1 = last;
            const n = i1 - i0;
            if (n < (relax ? 2 : Math.min(minPer, last - i0))) continue;
            let sumZ = 0; for (let i = i0; i <= i1; i++) sumZ += c.z[i][2];
            const score = c.q - 2.5 * (sumZ / (n + 1) - sinMin) + moonCost(c, i0, i1) - 1.2 * ((n + 1) / c.up) - 0.8 * (n / per)
              + (sh ? (sh.n < maxRepeat ? -0.6 : 3) : 0);
            if (score < bs) { bs = score; best = c; bi1 = i1; }
          }
          if (best) break;
        }
        if (!best) { const i1 = Math.min(last, i0 + per); slots.push({ from: S[i0].t, to: S[i1].t, t: null }); i0 = i1 + gap; continue; }
        used.add(best.t);
        const i1 = bi1, z = best.z, run = S.slice(i0, i1 + 1);
        // the Moon setting just before or early in the slot means dark sky begins; later in the slot, part-way through
        let set = -1; for (let i = Math.max(1, i0 - gap); i <= i1; i++) if (S[i - 1].moonAlt > 0 && S[i].moonAlt <= 0) set = i;
        const moonUp = run.some((s) => s.moonAlt > 0), moonSets = set >= 0 && set <= i0 + (i1 - i0) / 3, moonSetsLate = set > i0 + (i1 - i0) / 3;
        let maxZ = -2; for (let i = i0; i <= i1; i++) maxZ = Math.max(maxZ, z[i][2]);
        slots.push({ from: S[i0].t, to: S[i1].t, t: best.t, group: best.g, filter: best.set.filter, settings: best.set.text, home: best.home,
          altFrom: altOf(z[i0]), altTo: altOf(z[i1]), maxAlt: altOf([0, 0, maxZ]), az: enuToAzAlt(z[Math.round((i0 + i1) / 2)]).az,
          dir: dirPath(z, i0, i1), moonUp, moonSets, moonSetsLate, low: altOf([0, 0, maxZ]) < minAlt + 5,
          tight: best.up * step < 150, minutes: (i1 - i0) * step });
        i0 = i1 + gap;
      }
      // stacks across nights, and the note for each slot
      for (const s of slots) {
        if (!s.t) continue;
        const sh = shot.get(s.t) || { n: 0, min: 0 };
        sh.n++; sh.min += s.minutes; shot.set(s.t, sh);
        s.stack = sh.n; s.totalMin = sh.min;
        const desc = s.stack > 1 ? `Stack #${s.stack} (${hm(sh.min)} total)` : s.t.note || genericNote(s.t, s.group);
        const extra = [];
        if (s.moonSets) extra.push('dark sky begins');
        else if (s.moonSetsLate && (s.group === 'galaxy' || /reflection|dark/.test(s.t.type || ''))) extra.push('the Moon sets part-way through');
        else if (s.moonUp && s.group !== 'galaxy' && !/reflection|dark/.test(s.t.type || '') && !/moonlight/.test(desc)) extra.push(s.filter === 'Duo-Band' ? 'cuts through moonlight' : 'handles moonlight');
        else if (!s.moonUp && moonFrac > 0.25 && (s.group === 'galaxy' || /reflection|dark/.test(s.t.type || ''))) extra.push('in dark sky');
        if (s.low && !opts.horizon) extra.push(`${s.tight ? 'tight window; ' : ''}check the ${s.dir.split(' → ').length > 1 ? s.dir.split(' → ')[1] : s.dir} horizon is clear`);
        else if (s.tight) extra.push('tight window');
        s.note = [desc].concat(extra).join('; ').replace(/^./, (x) => x.toUpperCase());
      }
      // backups: the best targets not in tonight's slots, with when they are up and which way to look
      const backups = cands.filter((c) => !used.has(c.t) && !overlaps(c)).map((c) => {
        let maxZ = -2, at = 0, from = -1, to = -1;
        c.z.forEach((e, i) => { if (e[2] > maxZ) { maxZ = e[2]; at = i; } if (e[2] >= sinMin) { if (from < 0) from = i; to = i; } });
        const minutes = c.up * step;
        return { t: c.t, group: c.g, filter: c.set.filter, settings: c.set.text, home: c.home, from: S[from].t, to: S[to].t,
          maxAlt: altOf([0, 0, maxZ]), at: S[at].t, az: enuToAzAlt(c.z[at]).az, dir: dirPath(c.z, from, to), minutes,
          note: c.t.note || genericNote(c.t, c.g),
          score: c.q - 2 * (maxZ - sinMin) - 0.4 * Math.min(minutes / 60, 5) + moonCost(c, from, to) };
      }).filter((b) => b.minutes >= 60).sort((x, y) => x.score - y.score).filter((b, i, all) =>
        !all.slice(0, i).some((o) => Math.acos(clamp(dot(b.t.v || raDecToVec(b.t.ra, b.t.dec), o.t.v || raDecToVec(o.t.ra, o.t.dec)), -1, 1)) * R2D < Math.max(0.2, 0.5 * Math.max(o.t.maj || 0, b.t.maj || 0))))
        .slice(0, 10);
      backups.sort((x, y) => x.from - y.from);
      return { slots, backups };
    });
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
    if (sc.custom) return null; // your own mount and software: no built-in limit
    return sc.id.startsWith('s') ? { kind: 'size', mult: 2 } : { kind: 'panels', n: 4 };
  }
  function withinLimit(plan, lim, w, h) {
    if (!lim) return true;
    if (lim.kind === 'size') return plan.totalW <= lim.mult * w + 1e-9 && plan.totalH <= lim.mult * h + 1e-9;
    return plan.nx <= lim.n && plan.ny <= lim.n;
  }

  // Survey picture of a target (via CDS hips2fits), north up and east left, square. DSS2 colour normally; Pan-STARRS DR1
  // colour for the compact northern objects of the All you can eat pack (t.survey 'p'), which it shows much sharper.
  // px: picture size in pixels, 512 normally, 1024 for the sharper Large download pack.
  const SURVEYS = { d: 'CDS%2FP%2FDSS2%2Fcolor', p: 'CDS%2FP%2FPanSTARRS%2FDR1%2Fcolor-z-zg-g' };
  function targetImage(t, px = 512) {
    const fov = t.fov || Math.max(t.maj * 1.5, 0.6), survey = t.survey === 'p' ? 'p' : 'd';
    return { fov, survey: survey === 'p' ? 'Pan-STARRS' : 'Digitized Sky Survey',
      url: `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${SURVEYS[survey]}&width=${px}&height=${px}&projection=TAN&fov=${fov.toFixed(2)}&ra=${t.ra}&dec=${t.dec}&format=jpg` };
  }
  // Which on/off groups in Layers a target belongs to: its catalogue and its kind of object.
  // cat: 'core' (built-in targets: Messier, Caldwell, the best NGC/IC and the big favourites), or for the All you can eat
  // pack 'ngc' (more NGC/IC objects), 'sh2' (Sharpless), 'b' (Barnard), 'abell' (Abell planetary nebulae).
  // kind: 'galaxy', 'cluster', 'nebula', 'planetary' or 'dark'.
  function targetGroups(t) {
    if (t.quasar) return { cat: 'qso', kind: 'quasar' };
    const label = t.label || t.name || '', type = t.type || '';
    const cat = !t.extra ? 'core' : /^Sh2-/.test(label) ? 'sh2' : /^B \d/.test(label) ? 'b' : /^Abell /.test(label) ? 'abell' : 'ngc';
    const kind = /galax/.test(type) ? 'galaxy' : /planetary/.test(type) ? 'planetary' : /dark/.test(type) ? 'dark'
      : /cluster with/.test(type) ? 'nebula' : /cluster|star cloud|star field/.test(type) ? 'cluster' : 'nebula';
    return { cat, kind };
  }
  // Whether a target passes the Layers filters f = {cat: {core, ngc, ...}, kind: {galaxy, ...}, mag (faintest, or 0 = any),
  // size (smallest, arcmin, or 0 = any)}. Objects with no known magnitude (most nebulae and dark clouds) pass the magnitude limit.
  function targetShown(t, f) {
    if (!f) return true;
    const g = t._grp || (t._grp = targetGroups(t));
    // Quasars have their own switch and brightness limit
    if (g.cat === 'qso') return f.cat.qso !== false && !(f.qmag && t.mag > f.qmag);
    if (f.cat && f.cat[g.cat] === false) return false;
    if (f.kind && f.kind[g.kind] === false) return false;
    if (f.mag && t.mag !== null && t.mag !== undefined && t.mag > f.mag) return false;
    if (f.size && t.maj * 60 < f.size) return false;
    return true;
  }
  // Wikipedia titles to try for a deep-sky object, best first. name: the shown name ("Flying Bat Nebula (Sh2-129)");
  // t: its target, if any (label, other names, type). Wikipedia files many objects under their common name and keeps
  // redirects for catalogue numbers in its own spelling ("Messier 31", "Caldwell 14", "Sh2-155", "Barnard 33").
  // need: a word the article's short description must contain, so "Abell 39" can't land on a galaxy cluster of that number.
  function wikiCandidates(name, t) {
    const info = t ? CURATED_INFO[t.label || t.name] || [] : [];
    const all = [name, t && t.label, ...((t && t.aka) || []), info[2] || ''].filter(Boolean).join(' | ');
    const out = [], add = (x, need) => { if (x && !out.some((o) => o.title === x)) out.push({ title: x, need }); };
    const common = String(name).replace(/\s*\([^)]*\)\s*$/, '').trim();
    const isCat = new RegExp(`^${CAT}$`).test(common) || /^(Abell|Sh2-|LBN|LDN|PG|PKS|3C|4C|HE|HS|Mrk|PDS|PHL)\b/.test(common) || /\d{3}/.test(common);
    let m;
    if ((m = all.match(/\bM ?(\d+)\b/))) add('Messier ' + m[1]);
    if (!isCat) add(common);
    for (const x of all.matchAll(/\b(NGC|IC) ?(\d+)\b/g)) add(x[1] + ' ' + x[2]);
    if ((m = all.match(/(?:^|[\s(|,])C ?(\d+)\b/))) add('Caldwell ' + m[1]);
    if ((m = all.match(/\bSh2-(\d+)\b/))) { add('Sh2-' + m[1]); add('Sh 2-' + m[1]); add('Sharpless 2-' + m[1]); add('Sharpless ' + m[1]); }
    if ((m = all.match(/(?:^|[\s(|,])B ?(\d+)\b/))) add('Barnard ' + m[1], 'nebula');
    if ((m = all.match(/\bAbell (\d+)\b/))) add('Abell ' + m[1], t && t.type === 'planetary nebula' ? 'nebula' : null);
    for (const x of all.matchAll(/\b(LBN|LDN|vdB) ?(\d+)\b/g)) add(x[1] + ' ' + x[2]);
    if (t && t.quasar) { out.length = 0; add(t.label, 'quasar|blazar|galax|active|nucle|radio'); }
    if (isCat) add(common);
    return out;
  }
  // The brightest quasars (rows of quasars.js) as targets: points, with a small picture around them.
  function quasarTargets(rows) {
    return (rows || []).map(([name, ra, dec, mag, z]) => ({ label: name, name: `${name} (quasar)`, ra, dec, maj: 0.004, min: 0.004, pa: 0,
      type: 'quasar', mag, z, quasar: true, survey: dec > -29 ? 'p' : 'd', fov: 0.25 }));
  }
  // How long ago the light we see left an object at redshift z, in billions of years (flat universe, H0 70, matter 0.3).
  function lookbackGyr(z) {
    const H0 = 70 / 977.8, om = 0.3, ol = 0.7, n = 400; // H0 in 1/Gyr
    let s = 0;
    for (let i = 0; i < n; i++) { const zz = (i + 0.5) * z / n; s += 1 / ((1 + zz) * Math.sqrt(om * (1 + zz) ** 3 + ol)); }
    return s * z / n / H0;
  }
  // The All you can eat pack's objects (rows of extra.js) as targets, leaving out any the list already has by name.
  function extraTargets(rows, have) {
    const ids = new Set((have || []).flatMap((t) => catIds(t.label || t.name)));
    const out = [];
    for (const [label, ra, dec, maj, min, pa, type, mag, survey, aka] of rows || []) {
      if (catIds(label).some((id) => ids.has(id))) continue;
      out.push({ label, name: displayName(label), ra, dec, maj, min, pa, type, mag, survey, aka: aka ? aka.split('|') : [], extra: true });
    }
    return out;
  }
  // ---------- coordinate systems ----------
  // Rotate a J2000 equatorial unit vector with an Astronomy Engine rotation (out_i = sum_j rot[j][i] in_j).
  const rotate = (rot, v) => [0, 1, 2].map((i) => rot[0][i] * v[0] + rot[1][i] * v[1] + rot[2][i] * v[2]);
  const lonLat = (v) => ({ lon: wrap360(Math.atan2(v[1], v[0]) * R2D), lat: Math.asin(clamp(v[2], -1, 1)) * R2D });
  // All the systems the info box can show, from a J2000 equatorial unit vector at `date`.
  function coordSystems(q, date) {
    const j = lonLat(q);
    const out = { j2000: { ra: j.lon, dec: j.lat } };
    try { const d = lonLat(rotate(A.Rotation_EQJ_EQD(date).rot, q)); out.jnow = { ra: d.lon, dec: d.lat }; } catch (e) { /* ignore */ }
    try { const g = lonLat(rotate(A.Rotation_EQJ_GAL().rot, q)); out.gal = { l: g.lon, b: g.lat }; } catch (e) { /* ignore */ }
    try { const c = lonLat(rotate(A.Rotation_EQJ_ECT(date).rot, q)); out.ecl = { lon: c.lon, lat: c.lat }; } catch (e) { /* ignore */ }
    return out;
  }
  // Angle formats. mode 'sex': h m s / ° ′ ″; 'dec': decimal degrees (RA as degrees too).
  function fmtHours(deg, mode) {
    if (mode === 'dec') return wrap360(deg).toFixed(4) + '°';
    let t = Math.round(wrap360(deg) / 15 * 36000) / 10; // seconds of time, to 0.1 s
    const h = Math.floor(t / 3600) % 24; t -= Math.floor(t / 3600) * 3600; const m = Math.floor(t / 60), sec = t - m * 60;
    return `${h}h ${String(m).padStart(2, '0')}m ${sec.toFixed(1).padStart(4, '0')}s`;
  }
  function fmtDeg(deg, mode, signed = true) {
    const sg = deg < 0 ? '−' : signed ? '+' : '';
    if (mode === 'dec') return sg + Math.abs(deg).toFixed(4) + '°';
    let t = Math.round(Math.abs(deg) * 3600); // whole arcseconds
    const d = Math.floor(t / 3600); t -= d * 3600; const m = Math.floor(t / 60), s2 = t - m * 60;
    return `${sg}${d}° ${String(m).padStart(2, '0')}′ ${String(s2).padStart(2, '0')}″`;
  }

  function fmtRaDec(raDeg, decDeg) {
    const h = wrap360(raDeg) / 15, hh = Math.floor(h), mm = (h - hh) * 60;
    const sg = decDeg < 0 ? '−' : '+', d = Math.abs(decDeg), dd = Math.floor(d), dm = Math.round((d - dd) * 60);
    const [D, Mn] = dm === 60 ? [dd + 1, 0] : [dd, dm];
    return `RA ${String(hh).padStart(2, '0')}h${mm.toFixed(1).padStart(4, '0')}m  Dec ${sg}${D}°${String(Mn).padStart(2, '0')}′`;
  }


  // ---------- trips from a calendar file (.ics) ----------
  // Reads VEVENTs and returns upcoming trips: { title, location, lat, lon, from: 'YYYY-MM-DD', nights }.
  // Dates are taken as written (the trip's own local date); all-day DTEND is exclusive, so 10–17 Jan = 7 nights.
  const ymdOf = (v) => { const m = /^(\d{4})(\d{2})(\d{2})/.exec(v || ''); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
  const dayNum = (ymd) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / 864e5;
  function parseIcs(text, today) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const unesc = (v) => v.replace(/\\([\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? ' ' : c)).replace(/\s+/g, ' ').trim();
    const out = [], seen = new Set();
    let ev = null;
    for (const line of lines) {
      if (/^BEGIN:VEVENT/i.test(line)) { ev = {}; continue; }
      if (/^END:VEVENT/i.test(line)) {
        if (ev) {
          const from = ymdOf(ev.DTSTART);
          const to = ymdOf(ev.DTEND);
          const dur = /P(?:(\d+)W)?(?:(\d+)D)?/.exec(ev.DURATION || '');
          let nights = to && from ? dayNum(to) - dayNum(from) : dur ? 7 * (+dur[1] || 0) + (+dur[2] || 0) : 1;
          nights = Math.max(1, Math.min(60, nights || 1));
          const geo = /^\s*(-?[\d.]+)\s*[;,]\s*(-?[\d.]+)/.exec(ev.GEO || '');
          const lat = geo ? +geo[1] : NaN, lon = geo ? +geo[2] : NaN;
          const location = unesc(ev.LOCATION || ''), title = unesc(ev.SUMMARY || '') || location;
          const hasGeo = isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
          const lastNight = from ? new Date((dayNum(from) + nights - 1) * 864e5).toISOString().slice(0, 10) : null;
          const key = [location, lat, lon, from, nights].join('|');
          if (from && (location || hasGeo) && !seen.has(key) && (!today || lastNight >= today)) {
            seen.add(key);
            out.push({ title, location, lat: hasGeo ? lat : null, lon: hasGeo ? lon : null, from, nights });
          }
        }
        ev = null; continue;
      }
      if (!ev) continue;
      const m = /^([A-Za-z-]+)(?:;[^:]*)?:(.*)$/.exec(line);
      if (m && !(m[1].toUpperCase() in ev)) ev[m[1].toUpperCase()] = m[2];
    }
    return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  }
  // Names to try with a place search, most likely first. "Hotel, Town, Country" and "Town, Country" put the town
  // second to last, so that goes first, then the last part, then the rest. Street numbers and postcodes are dropped.
  function placeQueries(location) {
    const whole = String(location || '').replace(/\s+/g, ' ').trim();
    const parts = whole.split(/\s*,\s*/).filter((x) => x && !/^\d/.test(x)).map((x) => x.replace(/\s*\b[A-Z]{0,2}\d[\dA-Z -]*$/, '').trim()).filter(Boolean);
    const n = parts.length, q = n > 1 ? [parts[n - 2], parts[n - 1], ...parts.slice(0, n - 2).reverse()] : parts.slice();
    if (whole && !q.includes(whole)) q.push(whole);
    return [...new Set(q)].slice(0, 5);
  }



  // ---------- comets ----------
  // Positions from orbital elements (Minor Planet Center list, J2000 ecliptic): q perihelion distance (AU), e
  // eccentricity, w argument of perihelion, N ascending node, i inclination (deg), T perihelion time (JD).
  // Solved with the universal-variable form of Kepler's equation, so ellipses, parabolas and hyperbolas all work.
  const GAUSS_K = 0.01720209895, OBLIQ = 23.4392911 * D2R, C_AU_DAY = 173.1446327;
  const jdOf = (date) => date.getTime() / 864e5 + 2440587.5;
  function stumpff(z) {
    if (z > 1e-6) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * s * s)]; }
    if (z < -1e-6) { const s = Math.sqrt(-z); return [(Math.cosh(s) - 1) / -z, (Math.sinh(s) - s) / (s * s * s)]; }
    return [0.5 - z / 24 + z * z / 720, 1 / 6 - z / 120 + z * z / 5040];
  }
  // Heliocentric position (AU, J2000 equatorial) at Julian date jd.
  function cometHelio(c, jd) {
    const q = c.q, e = c.e, al = (1 - e) / q;
    let dt = jd - c.T;
    if (al > 0) { const P = 2 * Math.PI / (GAUSS_K * Math.pow(al, 1.5)); dt -= P * Math.round(dt / P); }
    const target = GAUSS_K * dt;
    // F(x) rises steadily (its slope is the distance r > 0), and the root lies between 0 and target / q
    let lo = Math.min(0, target / q), hi = Math.max(0, target / q), x = target / q / 2;
    for (let it = 0; it < 100; it++) {
      const z = al * x * x, [C, S] = stumpff(z), f = q * x + e * x * x * x * S - target, r = q + e * x * x * C;
      if (f > 0) hi = x; else lo = x;
      let nx = x - f / r;
      if (!(nx > lo && nx < hi)) nx = (lo + hi) / 2;
      if (Math.abs(nx - x) < 1e-12 * (1 + Math.abs(x))) { x = nx; break; }
      x = nx;
    }
    const z = al * x * x, [C, S] = stumpff(z);
    const f = 1 - x * x * C / q, g = dt - x * x * x * S / GAUSS_K, v0 = GAUSS_K * Math.sqrt((1 + e) / q);
    const a = f * q, b = g * v0; // along the perihelion direction P and the perihelion velocity direction Q
    const w = c.w * D2R, N = c.N * D2R, inc = c.i * D2R;
    const cw = Math.cos(w), sw = Math.sin(w), cN = Math.cos(N), sN = Math.sin(N), ci = Math.cos(inc), si = Math.sin(inc);
    const P = [cw * cN - sw * sN * ci, cw * sN + sw * cN * ci, sw * si], Q = [-sw * cN - cw * sN * ci, -sw * sN + cw * cN * ci, cw * si];
    const ex = a * P[0] + b * Q[0], ey = a * P[1] + b * Q[1], ez = a * P[2] + b * Q[2];
    return [ex, ey * Math.cos(OBLIQ) - ez * Math.sin(OBLIQ), ey * Math.sin(OBLIQ) + ez * Math.cos(OBLIQ)];
  }
  // Where a comet is seen from Earth: v (unit vector, J2000), distance from Sun r and Earth delta (AU), a brightness
  // estimate (m = H + 5 log delta + 2.5 K log r; comets often stray a magnitude or two from it), and tail, a
  // direction just beside it, away from the Sun, to show which way the tail points.
  function cometView(c, date) {
    const ev = A.HelioVector('Earth', date), E = [ev.x, ev.y, ev.z], jd = jdOf(date);
    let h = cometHelio(c, jd), g = [h[0] - E[0], h[1] - E[1], h[2] - E[2]], delta = Math.hypot(...g);
    h = cometHelio(c, jd - delta / C_AU_DAY); g = [h[0] - E[0], h[1] - E[1], h[2] - E[2]]; delta = Math.hypot(...g);
    const r = Math.hypot(...h), u = h.map((x) => x / r);
    const mag = isFinite(c.H) && c.H !== null ? c.H + 5 * Math.log10(delta) + 2.5 * (isFinite(c.K) && c.K !== null ? c.K : 4) * Math.log10(r) : null;
    const s = 0.02 * delta, tail = norm([g[0] + s * u[0], g[1] + s * u[1], g[2] + s * u[2]]);
    return { v: g.map((x) => x / delta), r, delta, mag, tail };
  }
  // One line of the Minor Planet Center's CometEls.txt (fixed columns) as comet elements, or null.
  function parseMpcComet(line) {
    if (!line || line.length < 103) return null;
    const num = (a, b) => { const t = line.slice(a, b).trim(); return t === '' ? null : +t; };
    const y = num(14, 18), mo = num(19, 21), d = num(22, 29);
    const c = { q: num(30, 39), e: num(41, 49), w: num(51, 59), N: num(61, 69), i: num(71, 79), H: num(91, 95), K: num(96, 100), name: line.slice(102, 158).trim() };
    if (!(y > 1800 && y < 2300 && mo >= 1 && mo <= 12 && d >= 0 && d < 33 && c.q > 0 && c.e >= 0 && c.e < 50 && c.name)) return null;
    if ([c.w, c.N, c.i].some((x) => x === null || !isFinite(x))) return null;
    c.T = Date.UTC(y, mo - 1, 1) / 864e5 + 2440587.5 + (d - 1);
    return c;
  }
  // Short designation for links: "12P" for numbered periodic comets, else "C/2023 A3".
  function cometDesig(name) { const m = String(name).match(/^(\d+[PDI])\//); return m ? m[1] : String(name).replace(/\s*\(.*\)\s*$/, ''); }

  // ---------- minor planets and asteroids ----------
  // JPL Small-Body Database elements (osculating, J2000 ecliptic: a semi-major axis AU, e, i, om node, w perihelion,
  // ma mean anomaly in degrees at epoch JD) turned into the comet form (q, e, w, N, i, T), so cometHelio places them.
  function asteroidElements(a, e, i, om, w, ma, epoch) {
    const n = GAUSS_K / Math.pow(a, 1.5); // mean motion, rad/day
    let M = wrap360(ma); if (M > 180) M -= 360; // the perihelion nearest the epoch
    return { q: a * (1 - e), e, i, N: om, w, T: epoch - M * D2R / n };
  }
  // IAU H, G magnitude for an asteroid at distance r from the Sun and delta from Earth with phase angle alpha (rad).
  function hgMag(H, G, r, delta, alpha) {
    const t = Math.tan(Math.min(alpha, 3.1) / 2), g = G === null || G === undefined || !isFinite(G) ? 0.15 : G;
    const p1 = Math.exp(-3.33 * Math.pow(t, 0.63)), p2 = Math.exp(-1.87 * Math.pow(t, 1.22));
    return H + 5 * Math.log10(r * delta) - 2.5 * Math.log10((1 - g) * p1 + g * p2);
  }
  // Where an asteroid is seen from Earth: v (unit vector, J2000), r and delta (AU), phase angle (deg) and magnitude.
  // E (optional) is Earth's heliocentric position at date, to save work when called many times.
  function asteroidView(m, date, E) {
    if (!E) { const ev = A.HelioVector('Earth', date); E = [ev.x, ev.y, ev.z]; }
    // Pluto from Astronomy Engine: its heliocentric osculating elements drift a few arcminutes from the true orbit
    const jd = jdOf(date), helio = m.num === 134340 ? (t) => { const p = A.HelioVector('Pluto', new Date((t - 2440587.5) * 864e5)); return [p.x, p.y, p.z]; } : (t) => cometHelio(m, t);
    let h = helio(jd), g = [h[0] - E[0], h[1] - E[1], h[2] - E[2]], delta = Math.hypot(...g);
    h = helio(jd - delta / C_AU_DAY); g = [h[0] - E[0], h[1] - E[1], h[2] - E[2]]; delta = Math.hypot(...g);
    const r = Math.hypot(...h), cosA = clamp((h[0] * g[0] + h[1] * g[1] + h[2] * g[2]) / (r * delta), -1, 1), alpha = Math.acos(cosA);
    const mag = isFinite(m.H) && m.H !== null ? hgMag(m.H, m.G, r, delta, alpha) : null;
    return { v: g.map((x) => x / delta), r, delta, phase: alpha * R2D, mag };
  }
  // SBDB designation for links and labels: "4 Vesta" → "4", "(2024 YR4)" → "2024 YR4".
  function asteroidDesig(m) { return m.num ? String(m.num) : String(m.desig || m.name).replace(/[()]/g, '').trim(); }

  // ---------- observing weather (Open-Meteo forecast) ----------
  // Hourly forecast from Open-Meteo (timeformat=unixtime) as a list of hours: t (ms), cloud cover % (total, low, mid,
  // high), humidity %, temperature and dew point (°C), wind (km/h) and chance of rain %.
  const WX_VARS = 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,relative_humidity_2m,temperature_2m,dew_point_2m,wind_speed_10m,precipitation_probability';
  function weatherUrl(lat, lon) {
    return `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=${WX_VARS}&forecast_days=16&timeformat=unixtime&wind_speed_unit=kmh`;
  }
  function parseWeather(j) {
    const h = j && j.hourly; if (!h || !Array.isArray(h.time)) return [];
    const g = (k, i) => (h[k] && h[k][i] !== null && h[k][i] !== undefined ? h[k][i] : null);
    const out = [];
    for (let i = 0; i < h.time.length; i++) {
      const low = g('cloud_cover_low', i), mid = g('cloud_cover_mid', i), high = g('cloud_cover_high', i), total = g('cloud_cover', i);
      if (low === null && total === null) continue;
      out.push({ t: h.time[i] * 1000, total, low, mid, high, rh: g('relative_humidity_2m', i), temp: g('temperature_2m', i),
        dew: g('dew_point_2m', i), wind: g('wind_speed_10m', i), rain: g('precipitation_probability', i) });
    }
    return out;
  }
  // How clear one hour is for stargazing. Low cloud blocks the most; thin high cloud the least.
  function rateHour(x) {
    let eff;
    if (x.low === null || x.mid === null || x.high === null) eff = x.total || 0;
    else eff = 100 * (1 - (1 - x.low / 100) * (1 - 0.85 * x.mid / 100) * (1 - 0.5 * x.high / 100));
    let rating = eff < 20 ? 'clear' : eff < 50 ? 'partly' : 'cloudy';
    if ((x.rain || 0) >= 50) rating = 'cloudy';
    const spread = x.temp !== null && x.dew !== null ? x.temp - x.dew : 99;
    const dew = spread <= 2 ? 'high' : spread <= 4 ? 'some' : null;
    const fog = (x.rh || 0) >= 97 && (x.wind || 0) < 6 && (x.low || 0) < 50;
    return { eff: Math.round(eff), rating, dew, fog };
  }
  // A night's forecast between from and to (ms): clear / partly / cloudy hours, the longest clear spell and a verdict
  // (good, meh, bad). null when the forecast doesn't reach that far.
  function rateNight(hours, from, to) {
    const hs = hours.filter((x) => x.t >= from - 30 * 60e3 && x.t < to);
    if (!hs.length || hs.length < Math.min(3, (to - from) / 3600e3 - 0.5)) return null;
    let clear = 0, partly = 0, run = 0, best = null, start = null, dew = false;
    for (const x of hs) {
      const r = rateHour(x);
      if (r.dew === 'high' || r.fog) dew = true;
      if (r.rating === 'clear') { clear++; if (run === 0) start = x.t; run++; if (!best || run > best.h) best = { from: start, to: x.t + 3600e3, h: run }; } else run = 0;
      if (r.rating === 'partly') partly++;
    }
    const n = hs.length, verdict = clear >= 0.6 * n ? 'good' : clear + partly >= 0.4 * n || (best && best.h >= 2) ? 'meh' : 'bad';
    const text = verdict === 'good' ? (clear === n ? 'Clear all night' : 'Mostly clear') : verdict === 'meh' ? 'Partly clear' : 'Cloudy';
    return { hours: n, clear, partly, cloudy: n - clear - partly, best, verdict, text, dew };
  }

  const api = {
    D2R, R2D, wrap360, clamp, dot, cross, norm, raDecToVec, azAltToEnu, enuToAzAlt,
    eqjToEnu, mulMV, mulMtV, cameraLookAt, cameraFromOrientation, smoothCamera, project, unproject, fovUnits,
    PLANETS, solarSystem, moonPhaseName, tonight,
    sqmToBortle, bortleToSqm, nelmFromSqm, estimateBortle, effectiveSky, milkyWayLevels, milkyWayVerdict,
    BORTLE_TEXT, DSO, NATURAL_SQM, SCOPES, SENSORS, TELESCOPES, rigInfo, rigScope, scopeFov, frameOutline, frameBasis, offsetCentre, majorAxisAngle, mosaicPlan, bestRotation, bestFraming, mosaicLimit, withinLimit, TARGETS, SOUTHERN, allTargets, extraTargets, quasarTargets, wikiCandidates, lookbackGyr, targetGroups, targetShown, buildSearch, searchItems, displayName, planetView, saturnMoons, normName, nightSamples, bestTonight, planNight, localNoon, MW_CORE, darkSamples, planTrip, shotSettings, maxAltFrom, messierReach, messierMinAlt, messierNight, messierYear, messierMarathon, marathonNights, messierBestDates, typeGroup, targetImage, fmtRaDec, coordSystems, fmtHours, fmtDeg, parseIcs, placeQueries,
    weatherUrl, parseWeather, rateHour, rateNight, makeHorizon, simplifyHorizon, distKm, HZ_N, HZ_STEP, PANO, newPano, panoAdd, panoPixels, panoFromPixels, panoAt, traceSkyline, panoFromImage, panoImportMap, parseGPano,
    cometHelio, cometView, parseMpcComet, cometDesig, jdOf, asteroidElements, hgMag, asteroidView, asteroidDesig,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Sky = api;
})(typeof window !== 'undefined' ? window : globalThis);
