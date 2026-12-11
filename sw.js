// Offline support: everything the app needs is precached on install, so it works at dark sites
// with no signal. Network-first (10 s timeout, so a slow phone connection still gets the new version) so updates arrive when online; falls back to the cache offline.
// Cache names keep the app's old name (MySkyView) so updates find and replace earlier caches.
const CACHE = 'myskyview-v2.53';
const IMG_CACHE = 'myskyview-img'; // survey pictures of imaging targets, kept across updates
const TILE_CACHE = 'myskyview-tiles'; // map tiles seen in Find a dark sky, so those areas still show offline at a dark site
const TILE_HOSTS = ['tile.openstreetmap.org', 'gibs.earthdata.nasa.gov'];
const ASSETS = ['./', 'index.html', 'app.js', 'sky.js', 'sat.js', 'meteors.js', 'events.js', 'example-trip.js', 'darksky.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'data.js', 'extra.js',
  // sky data loaded after startup: precached too, so comets, minor planets, satellites and double stars are there offline
  // even if the app was only opened once online (the first visit's own requests happen before this worker is running)
  'comets.json', 'asteroids.json', 'satellites.json', 'starlink.json', 'stars2.json', 'favicon.ico',
  'quasars.js', 'wmm.js', 'vendor/astronomy.min.js',
  'manifest.webmanifest', 'icons/icon-192.png?v=2', 'icons/icon-512.png?v=2', 'icons/maskable-512.png?v=2', 'icons/maskable-192.png?v=2', 'icons/favicon-32.png?v=2', 'icons/apple-touch-icon.png?v=2',
  'planets/jupiter.jpg', 'planets/saturn.jpg', 'planets/saturn_ring.png', 'planets/mars.jpg', 'planets/mercury.jpg', 'planets/uranus.jpg', 'planets/neptune.jpg', 'planets/moon.jpg'];
self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's own HTTP cache, so the offline copy never mixes an old page with new scripts
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('myskyview-') && k !== CACHE && k !== IMG_CACHE && k !== TILE_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'GET' && new URL(req.url).hostname === 'alasky.cds.unistra.fr') {
    // Target pictures: cache first, so they work offline once seen or downloaded.
    e.respondWith((async () => {
      const c = await caches.open(IMG_CACHE), hit = await c.match(req.url);
      if (hit) return hit;
      const res = await fetch(req);
      c.put(req.url, res.clone());
      return res;
    })());
    return;
  }
  if (req.method === 'GET' && TILE_HOSTS.includes(new URL(req.url).hostname)) {
    // Map tiles: network first (the map stays current), the cached copy when offline.
    e.respondWith((async () => {
      const c = await caches.open(TILE_CACHE);
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') c.put(req.url, res.clone());
        return res;
      } catch (err) { return (await c.match(req.url)) || Response.error(); }
    })());
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      const res = await fetch(req, { signal: ctrl.signal, cache: 'no-cache' });
      clearTimeout(t);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) ||
             (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
    }
  })());
});
