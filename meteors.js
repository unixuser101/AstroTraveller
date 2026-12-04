// Astro Traveller: meteor showers. Pure functions, no DOM; uses Astronomy Engine (global `Astronomy`) for the Sun's longitude.
// Showers, radiants, peaks (solar longitude, J2000), speeds and ZHRs from the International Meteor Organization's
// working list of visual meteor showers (IMO Meteor Shower Calendar, https://www.imo.net). Radiant drift in degrees
// per day; B+ and B- are how fast activity rises before and falls after the peak (ZHR × 10^(−B·|Δλ|), Jenniskens 1994).
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  // code, name, active from [month, day], to [month, day], peak λ☉, RA, Dec, dRA, dDec, speed km/s, ZHR, r, B+, B-, parent, major?
  const LIST = [
    ['QUA', 'Quadrantids', [12, 28], [1, 12], 283.15, 230, 49, 0.8, -0.2, 41, 80, 2.1, 2.5, 2.5, 'asteroid 2003 EH1', 1],
    ['ACE', 'α-Centaurids', [1, 31], [2, 20], 319.2, 210, -59, 1.0, -0.3, 58, 6, 2.0, 0.2, 0.2, 'unknown', 0],
    ['GNO', 'γ-Normids', [2, 25], [3, 28], 354, 239, -50, 0.8, 0.1, 56, 6, 2.4, 0.2, 0.2, 'unknown', 0],
    ['LYR', 'Lyrids', [4, 14], [4, 30], 32.32, 271, 34, 1.1, 0, 49, 18, 2.1, 0.22, 0.22, 'comet C/1861 G1 (Thatcher)', 1],
    ['PPU', 'π-Puppids', [4, 15], [4, 28], 33.5, 110, -45, 0.6, -0.2, 18, 5, 2.0, 0.2, 0.2, 'comet 26P/Grigg–Skjellerup', 0],
    ['ETA', 'η-Aquariids', [4, 19], [5, 28], 45.5, 338, -1, 0.9, 0.4, 66, 50, 2.4, 0.08, 0.08, 'comet 1P/Halley', 1],
    ['JBO', 'June Bootids', [6, 22], [7, 2], 95.7, 224, 48, 0.4, -0.1, 18, 3, 2.2, 0.3, 0.3, 'comet 7P/Pons–Winnecke', 0],
    ['CAP', 'α-Capricornids', [7, 3], [8, 15], 127, 307, -10, 0.54, 0.25, 23, 5, 2.5, 0.1, 0.1, 'comet 169P/NEAT', 0],
    ['PAU', 'Piscis Austrinids', [7, 15], [8, 10], 125, 341, -30, 1.0, 0.2, 35, 5, 3.2, 0.1, 0.1, 'unknown', 0],
    ['SDA', 'Southern δ-Aquariids', [7, 12], [8, 23], 127, 340, -16, 0.8, 0.18, 41, 25, 2.5, 0.1, 0.1, 'comet 96P/Machholz', 1],
    ['PER', 'Perseids', [7, 17], [8, 24], 140.0, 48, 58, 1.35, 0.12, 59, 100, 2.2, 0.2, 0.4, 'comet 109P/Swift–Tuttle', 1],
    ['KCG', 'κ-Cygnids', [8, 3], [8, 25], 145, 286, 59, 0.3, 0.1, 23, 3, 3.0, 0.1, 0.1, 'asteroid 2008 ED69', 0],
    ['AUR', 'Aurigids', [8, 28], [9, 5], 158.6, 91, 39, 1.1, 0, 66, 6, 2.5, 0.4, 0.4, 'comet C/1911 N1 (Kiess)', 0],
    ['SPE', 'September ε-Perseids', [9, 5], [9, 21], 166.7, 48, 40, 1.1, 0.1, 64, 5, 3.0, 0.3, 0.3, 'unknown', 0],
    ['DRA', 'Draconids', [10, 6], [10, 10], 195.4, 262, 54, 0, 0, 20, 10, 2.6, 1.5, 1.5, 'comet 21P/Giacobini–Zinner', 0],
    ['STA', 'Southern Taurids', [9, 10], [11, 20], 197, 32, 9, 0.8, 0.2, 27, 5, 2.3, 0.03, 0.03, 'comet 2P/Encke', 0],
    ['ORI', 'Orionids', [10, 2], [11, 7], 208, 95, 16, 0.7, 0.1, 66, 20, 2.5, 0.12, 0.12, 'comet 1P/Halley', 1],
    ['NTA', 'Northern Taurids', [10, 20], [12, 10], 230, 58, 22, 0.8, 0.15, 29, 5, 2.3, 0.03, 0.03, 'comet 2P/Encke', 0],
    ['LEO', 'Leonids', [11, 6], [11, 30], 235.27, 152, 22, 0.7, -0.4, 71, 15, 2.5, 0.4, 0.4, 'comet 55P/Tempel–Tuttle', 1],
    ['AMO', 'α-Monocerotids', [11, 15], [11, 25], 239.32, 117, 1, 0.9, 0, 65, 5, 2.4, 3, 3, 'unknown', 0],
    ['PHO', 'Phoenicids', [11, 28], [12, 9], 250, 18, -53, 0.7, 0.2, 18, 5, 2.8, 0.3, 0.3, 'comet 289P/Blanpain', 0],
    ['PUP', 'Puppid-Velids', [12, 1], [12, 15], 255, 123, -45, 0.7, -0.2, 40, 10, 2.9, 0.1, 0.1, 'unknown', 0],
    ['MON', 'Monocerotids', [11, 27], [12, 20], 257, 100, 8, 0.8, 0, 41, 3, 3.0, 0.2, 0.2, 'comet C/1917 F1 (Mellish)', 0],
    ['HYD', 'σ-Hydrids', [12, 3], [12, 20], 257, 125, 2, 0.7, -0.2, 58, 7, 3.0, 0.15, 0.15, 'unknown', 0],
    ['GEM', 'Geminids', [12, 4], [12, 20], 262.2, 112, 33, 1.0, -0.15, 35, 150, 2.6, 0.39, 0.81, 'asteroid 3200 Phaethon', 1],
    ['COM', 'Comae Berenicids', [12, 12], [12, 23], 264, 175, 18, 0.8, -0.3, 65, 3, 3.0, 0.2, 0.2, 'unknown', 0],
    ['DLM', 'December Leonis Minorids', [12, 5], [2, 4], 268, 161, 30, 0.7, -0.3, 64, 5, 3.0, 0.05, 0.05, 'unknown', 0],
    ['URS', 'Ursids', [12, 17], [12, 26], 270.7, 217, 76, 0, 0, 33, 10, 3.0, 0.6, 0.6, 'comet 8P/Tuttle', 1],
  ];
  const GREEK = { 'α': 'Alpha', 'γ': 'Gamma', 'δ': 'Delta', 'ε': 'Epsilon', 'η': 'Eta', 'κ': 'Kappa', 'π': 'Pi', 'σ': 'Sigma' };
  // Wikipedia's title for a shower: Greek letters spelt out ("η-Aquariids" → "Eta Aquariids"); both Taurid branches → "Taurids"
  const wiki = (n) => (/Taurids/.test(n) ? 'Taurids' : n.replace(/([αγδεηκπσ])-/g, (m, g) => GREEK[g] + ' '));
  const SHOWERS = LIST.map(([code, name, from, to, lam, ra, dec, dra, ddec, v, zhr, r, bUp, bDown, parent, major]) =>
    ({ code, name, wiki: wiki(name), from, to, lam, ra, dec, dra, ddec, v, zhr, r, bUp, bDown, parent, major: !!major }));
  const DAY = 864e5;
  // Sun's apparent ecliptic longitude (degrees) at a time.
  const sunLon = (d) => Astronomy.SunPosition(d).elon;
  // When the Sun reaches a longitude, searching from `from` (Date) up to a year ahead.
  function peakAfter(sh, from) {
    const t = Astronomy.SearchSunLongitude(sh.lam, from, 370);
    return t ? t.date : null;
  }
  // The peak of this shower's season that a date falls in (or the nearest one), whether the shower is active then,
  // and how far (days) the date is from that peak.
  const mdNum = (m, d) => m * 100 + d;
  function activeOn(sh, d) {
    const md = mdNum(d.getUTCMonth() + 1, d.getUTCDate()), a = mdNum(...sh.from), b = mdNum(...sh.to);
    return a <= b ? md >= a && md <= b : md >= a || md <= b;
  }
  const lonDiff = (a, b) => ((a - b + 540) % 360) - 180;
  // Expected state of a shower at a time: active?, days from peak, ZHR now, radiant (RA/Dec, degrees, J2000-ish).
  function state(sh, d) {
    const dl = lonDiff(sunLon(d), sh.lam), days = dl / 0.9856;
    const zhr = sh.zhr * Math.pow(10, -(dl < 0 ? sh.bUp : sh.bDown) * Math.abs(dl));
    return { active: activeOn(sh, d), days, zhr, ra: (sh.ra + sh.dra * days + 360) % 360, dec: Math.max(-89, Math.min(89, sh.dec + sh.ddec * days)) };
  }
  // Meteors an observer can expect per hour: ZHR scaled for the radiant's height and the faintest stars visible
  // (limiting magnitude lm), the usual visual formula HR = ZHR · sin(h) / r^(6.5 − lm).
  function hourlyRate(zhr, radiantAlt, lm, r) {
    if (radiantAlt <= 0) return 0;
    return zhr * Math.sin(radiantAlt * D2R) / Math.pow(r || 2.5, 6.5 - Math.min(6.5, lm));
  }
  // Showers active at a date, with their state; the major ones first, then by ZHR.
  function activeAt(d) {
    return SHOWERS.map((sh) => Object.assign({ sh }, state(sh, d))).filter((x) => x.active)
      .sort((a, b) => (b.sh.major - a.sh.major) || (b.zhr - a.zhr));
  }
  // Major showers peaking in the next `days` days from d: [{sh, peak}]
  function upcoming(d, days) {
    const out = [];
    for (const sh of SHOWERS) {
      if (!sh.major) continue;
      const p = peakAfter(sh, new Date(d.getTime() - 2 * DAY));
      if (p && p - d < days * DAY) out.push({ sh, peak: p });
    }
    return out.sort((a, b) => a.peak - b.peak);
  }
  const api = { SHOWERS, sunLon, peakAfter, activeOn, state, hourlyRate, activeAt, upcoming };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Meteors = api;
})(typeof window !== 'undefined' ? window : globalThis);
