// World Magnetic Model WMM2025 (NOAA NCEI / BGS), valid 2025.0-2030.0.
// Coefficients: n, m, g, h, g_dot, h_dot (nT, nT/yr). Public domain data.
// Computes magnetic declination fully offline.
const WMM_EPOCH = 2025.0;
const WMM_COEFFS = [[1,0,-29351.8,0.0,12.0,0.0],
  [1,1,-1410.8,4545.4,9.7,-21.5],
  [2,0,-2556.6,0.0,-11.6,0.0],
  [2,1,2951.1,-3133.6,-5.2,-27.7],
  [2,2,1649.3,-815.1,-8.0,-12.1],
  [3,0,1361.0,0.0,-1.3,0.0],
  [3,1,-2404.1,-56.6,-4.2,4.0],
  [3,2,1243.8,237.5,0.4,-0.3],
  [3,3,453.6,-549.5,-15.6,-4.1],
  [4,0,895.0,0.0,-1.6,0.0],
  [4,1,799.5,278.6,-2.4,-1.1],
  [4,2,55.7,-133.9,-6.0,4.1],
  [4,3,-281.1,212.0,5.6,1.6],
  [4,4,12.1,-375.6,-7.0,-4.4],
  [5,0,-233.2,0.0,0.6,0.0],
  [5,1,368.9,45.4,1.4,-0.5],
  [5,2,187.2,220.2,0.0,2.2],
  [5,3,-138.7,-122.9,0.6,0.4],
  [5,4,-142.0,43.0,2.2,1.7],
  [5,5,20.9,106.1,0.9,1.9],
  [6,0,64.4,0.0,-0.2,0.0],
  [6,1,63.8,-18.4,-0.4,0.3],
  [6,2,76.9,16.8,0.9,-1.6],
  [6,3,-115.7,48.8,1.2,-0.4],
  [6,4,-40.9,-59.8,-0.9,0.9],
  [6,5,14.9,10.9,0.3,0.7],
  [6,6,-60.7,72.7,0.9,0.9],
  [7,0,79.5,0.0,-0.0,0.0],
  [7,1,-77.0,-48.9,-0.1,0.6],
  [7,2,-8.8,-14.4,-0.1,0.5],
  [7,3,59.3,-1.0,0.5,-0.8],
  [7,4,15.8,23.4,-0.1,0.0],
  [7,5,2.5,-7.4,-0.8,-1.0],
  [7,6,-11.1,-25.1,-0.8,0.6],
  [7,7,14.2,-2.3,0.8,-0.2],
  [8,0,23.2,0.0,-0.1,0.0],
  [8,1,10.8,7.1,0.2,-0.2],
  [8,2,-17.5,-12.6,0.0,0.5],
  [8,3,2.0,11.4,0.5,-0.4],
  [8,4,-21.7,-9.7,-0.1,0.4],
  [8,5,16.9,12.7,0.3,-0.5],
  [8,6,15.0,0.7,0.2,-0.6],
  [8,7,-16.8,-5.2,-0.0,0.3],
  [8,8,0.9,3.9,0.2,0.2],
  [9,0,4.6,0.0,-0.0,0.0],
  [9,1,7.8,-24.8,-0.1,-0.3],
  [9,2,3.0,12.2,0.1,0.3],
  [9,3,-0.2,8.3,0.3,-0.3],
  [9,4,-2.5,-3.3,-0.3,0.3],
  [9,5,-13.1,-5.2,0.0,0.2],
  [9,6,2.4,7.2,0.3,-0.1],
  [9,7,8.6,-0.6,-0.1,-0.2],
  [9,8,-8.7,0.8,0.1,0.4],
  [9,9,-12.9,10.0,-0.1,0.1],
  [10,0,-1.3,0.0,0.1,0.0],
  [10,1,-6.4,3.3,0.0,0.0],
  [10,2,0.2,0.0,0.1,-0.0],
  [10,3,2.0,2.4,0.1,-0.2],
  [10,4,-1.0,5.3,-0.0,0.1],
  [10,5,-0.6,-9.1,-0.3,-0.1],
  [10,6,-0.9,0.4,0.0,0.1],
  [10,7,1.5,-4.2,-0.1,0.0],
  [10,8,0.9,-3.8,-0.1,-0.1],
  [10,9,-2.7,0.9,-0.0,0.2],
  [10,10,-3.9,-9.1,-0.0,-0.0],
  [11,0,2.9,0.0,0.0,0.0],
  [11,1,-1.5,0.0,-0.0,-0.0],
  [11,2,-2.5,2.9,0.0,0.1],
  [11,3,2.4,-0.6,0.0,-0.0],
  [11,4,-0.6,0.2,0.0,0.1],
  [11,5,-0.1,0.5,-0.1,-0.0],
  [11,6,-0.6,-0.3,0.0,-0.0],
  [11,7,-0.1,-1.2,-0.0,0.1],
  [11,8,1.1,-1.7,-0.1,-0.0],
  [11,9,-1.0,-2.9,-0.1,0.0],
  [11,10,-0.2,-1.8,-0.1,0.0],
  [11,11,2.6,-2.3,-0.1,0.0],
  [12,0,-2.0,0.0,0.0,0.0],
  [12,1,-0.2,-1.3,0.0,-0.0],
  [12,2,0.3,0.7,-0.0,0.0],
  [12,3,1.2,1.0,-0.0,-0.1],
  [12,4,-1.3,-1.4,-0.0,0.1],
  [12,5,0.6,-0.0,-0.0,-0.0],
  [12,6,0.6,0.6,0.1,-0.0],
  [12,7,0.5,-0.1,-0.0,-0.0],
  [12,8,-0.1,0.8,0.0,0.0],
  [12,9,-0.4,0.1,0.0,-0.0],
  [12,10,-0.2,-1.0,-0.1,-0.0],
  [12,11,-1.3,0.1,-0.0,0.0],
  [12,12,-0.7,0.2,-0.1,-0.1]];

function wmmDeclination(latDeg, lonDeg, altKm, decYear) {
  const N = 12, DEG = Math.PI / 180;
  const a = 6371.2;                       // geomagnetic reference radius (km)
  const A = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f); // WGS84
  const dt = decYear - WMM_EPOCH;
  // Geodetic -> geocentric spherical
  const lat = latDeg * DEG, lon = lonDeg * DEG;
  const sinLat = Math.sin(lat), cosLat = Math.cos(lat);
  const Rc = A / Math.sqrt(1 - e2 * sinLat * sinLat);
  const p = (Rc + altKm) * cosLat;
  const z = (Rc * (1 - e2) + altKm) * sinLat;
  const r = Math.sqrt(p * p + z * z);
  const latC = Math.asin(z / r);
  // Time-adjusted coefficients
  const g = [], h = [];
  for (let n = 0; n <= N; n++) { g.push(new Array(N + 1).fill(0)); h.push(new Array(N + 1).fill(0)); }
  for (const [n, m, gg, hh, gd, hd] of WMM_COEFFS) { g[n][m] = gg + dt * gd; h[n][m] = hh + dt * hd; }
  // Schmidt semi-normalised associated Legendre functions and derivatives
  const x = Math.sin(latC);               // cos(colatitude)
  const s = Math.cos(latC);               // sin(colatitude)
  const P = [], dP = [];
  for (let n = 0; n <= N; n++) { P.push(new Array(N + 1).fill(0)); dP.push(new Array(N + 1).fill(0)); }
  P[0][0] = 1; dP[0][0] = 0;
  for (let n = 1; n <= N; n++) {
    for (let m = 0; m <= n; m++) {
      if (n === m) {
        const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n));
        P[n][m] = k * s * P[n - 1][m - 1];
        dP[n][m] = k * (s * dP[n - 1][m - 1] + x * P[n - 1][m - 1]);
      } else {
        const k1 = (2 * n - 1) / Math.sqrt(n * n - m * m);
        const k2 = Math.sqrt(((n - 1) * (n - 1) - m * m) / (n * n - m * m));
        P[n][m] = k1 * x * P[n - 1][m] - (n > 1 ? k2 * P[n - 2][m] : 0);
        dP[n][m] = k1 * (x * dP[n - 1][m] - s * P[n - 1][m]) - (n > 1 ? k2 * dP[n - 2][m] : 0);
      }
    }
  }
  // dP here is d/dθ (θ = colatitude)
  let Br = 0, Bt = 0, Bp = 0;
  for (let n = 1; n <= N; n++) {
    const ar = Math.pow(a / r, n + 2);
    for (let m = 0; m <= n; m++) {
      const cm = Math.cos(m * lon), sm = Math.sin(m * lon);
      const gh = g[n][m] * cm + h[n][m] * sm;
      Br += ar * (n + 1) * gh * P[n][m];
      Bt -= ar * gh * dP[n][m];
      Bp += ar * m * (g[n][m] * sm - h[n][m] * cm) * P[n][m];
    }
  }
  Bp = s === 0 ? 0 : Bp / s;
  // Spherical (r, θ, φ) -> local geocentric X(north), Y(east), Z(down)
  const Xc = -Bt, Yc = Bp, Zc = -Br;
  // Rotate to geodetic frame
  const psi = latC - lat;
  const X = Xc * Math.cos(psi) - Zc * Math.sin(psi);
  const Y = Yc;
  const Z = Xc * Math.sin(psi) + Zc * Math.cos(psi);
  const H = Math.hypot(X, Y);
  return { declination: Math.atan2(Y, X) / DEG, inclination: Math.atan2(Z, H) / DEG, H, F: Math.hypot(H, Z) };
}

function decimalYear(date) {
  const y = date.getUTCFullYear();
  const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return y + (date.getTime() - start) / (end - start);
}

if (typeof module !== 'undefined') module.exports = { wmmDeclination, decimalYear, WMM_EPOCH };
