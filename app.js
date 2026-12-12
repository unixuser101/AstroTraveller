// Astro Traveller app: state, sensors, rendering and UI.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // Running inside the Android app (2.52 on): the APK serves its own copy of the app, so it opens with no signal.
  // OLD_APK: an Android app from before 2.52, which loads this web app from the internet and can't start offline.
  const NATIVE = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  // An old APK opening the app from its offline cache gets no Capacitor bridge, so it is also told by the Android
  // WebView's "; wv)" in the user agent (Chrome and installed web apps don't have it).
  const APK = NATIVE && !location.pathname.startsWith('/AstroTraveller/');
  const OLD_APK = !APK && (NATIVE || /Android.*;\s*wv\)/.test(navigator.userAgent));
  const RAW = 'https://raw.githubusercontent.com/unixuser101/AstroTraveller/main/';
  // Sky data (comets.json, asteroids.json): the copy that comes with the app; inside the Android app also the newest one
  // from GitHub when online (kept on the phone), whichever is newer, so comet and asteroid orbits stay fresh between APKs.
  async function dataJson(file) {
    const local = fetch(file, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!APK || !('caches' in window)) return local;
    let best = await local;
    const newer = (j) => j && Array.isArray(j.list) && (!best || (Date.parse(j.updated) || 0) > (Date.parse(best.updated) || 0));
    try {
      const c = await caches.open('astro-data'), hit = await c.match(RAW + file);
      if (hit) { const j = await hit.json(); if (newer(j)) best = j; }
      if (navigator.onLine !== false && (!hit || Date.now() - (+hit.headers.get('x-at') || 0) > 12 * 3600e3)) {
        const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 8000);
        const r = await fetch(RAW + file, { cache: 'no-store', signal: ctrl.signal }); clearTimeout(t);
        if (r.ok) { const txt = await r.text(), j = JSON.parse(txt); await c.put(RAW + file, new Response(txt, { headers: { 'x-at': String(Date.now()) } })); if (newer(j)) best = j; }
      }
    } catch (e) { /* offline or GitHub not reachable: keep the copy we have */ }
    return best;
  }
  // A phone can briefly get this script with an older index.html (a cached page while the update arrives).
  // Add any element newer versions rely on, so the app still starts instead of stopping at "Starting…".
  (function ensureElements() {
    const add = (id, parent, html, before) => { if ($(id) || !parent) return; const t = document.createElement('template'); t.innerHTML = html.trim(); parent.insertBefore(t.content.firstChild, before || null); };
    add('homeBtn', $('top'), '<button id="homeBtn" class="on" hidden title="Back to the sky here and now" style="padding:6px 10px;font-size:13px;white-space:nowrap">⌂ Home</button>', $('nightBtn'));
    const ps = $('planSheet'); add('planSaved', ps, '<div id="planSaved"></div>', ps && ps.querySelector('.row'));
    if ($('tNow')) $('tNow').remove(); // replaced by Home in 2.9
    const cr = $('scopeCamRow'); add('rigBox', cr && cr.parentNode, '<div id="rigBox" hidden></div>', cr && cr.nextSibling);
    add('rigList', cr && cr.parentNode, '<div id="rigList" hidden></div>', cr);
    const tf = $('tfilt'); add('satOpts', tf && tf.parentNode, '<div id="satOpts"></div>', tf && tf.nextSibling);
    if ($('satOpts') && !$('satOptsH')) { const h3 = document.createElement('h3'); h3.id = 'satOptsH'; h3.textContent = 'Satellites'; $('satOpts').before(h3); }
    const so = $('satOpts'); add('evOpts', so && so.parentNode, '<div id="evOpts"></div>', so && so.nextSibling);
    if ($('evOpts') && !$('evOptsH')) { const h3 = document.createElement('h3'); h3.id = 'evOptsH'; h3.textContent = 'Eclipses and occultations'; $('evOpts').before(h3); }
    add('logBtn', $('bottom2'), '<button id="logBtn">Log</button>', $('infoBtn'));
    add('logSheet', document.body, '<section class="sheet" id="logSheet" aria-label="Session log"><h2>Session log <button class="close" data-close>Done</button></h2><div id="logBody"></div></section>', $('startChoice'));
    const mo = $('mountOpts'); add('logOpts', mo && mo.parentNode, '<div id="logOpts"></div>', mo && mo.nextSibling);
    if ($('logOpts') && !$('logOptsH')) { const h3 = document.createElement('h3'); h3.id = 'logOptsH'; h3.textContent = 'Session log'; $('logOpts').before(h3); }
    add('scopeCoordsBtn', $('scopeBar'), '<button id="scopeCoordsBtn" title="Coordinates for your mount or plate solver">Mount</button>', $('scopeZoom'));
    add('mountSheet', document.body, '<section class="sheet" id="mountSheet" aria-label="Mount and plate solving"><h2>Mount and plate solving <button class="close" data-close>Done</button></h2><div id="mountBody"></div></section>', $('startChoice'));
    const eo = $('evOpts'); add('mountOpts', eo && eo.parentNode, '<div id="mountOpts"></div>', eo && eo.nextSibling);
    if ($('mountOpts') && !$('mountOptsH')) { const h3 = document.createElement('h3'); h3.id = 'mountOptsH'; h3.textContent = 'Mount and plate solving'; $('mountOpts').before(h3); }
    add('scopeSat', $('scopeBar'), '<span id="scopeSat" style="flex-basis:100%;font-size:12px;color:#d0ffd8;background:rgba(0,0,0,.6);padding:3px 8px;border-radius:8px"></span>', $('rotL'));
    const lg = $('logOpts'); add('hzOpts', lg && lg.parentNode, '<div id="hzOpts"></div>', lg && lg.nextSibling);
    if ($('hzOpts') && !$('hzOptsH')) { const h3 = document.createElement('h3'); h3.id = 'hzOptsH'; h3.textContent = 'Your horizon (Beta)'; $('hzOpts').before(h3); }
    add('hzBar', document.body, '<div id="hzBar" hidden style="position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom) + 70px);display:flex;flex-wrap:wrap;gap:6px"><span id="hzLbl"></span><button id="hzMark">Mark centre</button><button id="hzCamBtn">Camera</button><button id="hzSnap" hidden>Photo</button><button id="hzRetakeBtn" hidden>Retake last</button><button id="hzHighBtn" hidden>High photo ▲</button><button id="hzHelpBtn">Help</button><button id="hzTrace" hidden>Trace skyline</button><button id="hzImport">Import photo</button><input type="file" id="hzFile" accept="image/*" hidden><div id="hzAlignRow" hidden style="flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:12px;background:rgba(0,0,0,.65);padding:4px 8px;border-radius:8px"><span>Turn</span><button data-hza="-10">◂10°</button><button data-hza="-1">◂1°</button><button data-hza="1">1°▸</button><button data-hza="10">10°▸</button><span>Height</span><button data-hzv="1">▴</button><button data-hzv="-1">▾</button><span data-hzwide>Width</span><button data-hzw="-10" data-hzwide>−</button><button data-hzw="10" data-hzwide>+</button><button id="hzAlignOk">Done</button></div><button id="hzUndo">Undo</button><button id="hzClear">Clear</button><button id="hzCancel">Cancel</button><button id="hzDone">Save</button></div>', $('hint'));
    add('hzCamRow', $('hzBar'), '<div id="hzCamRow" hidden style="flex-basis:100%;display:flex;align-items:center;gap:8px;font-size:12px;background:rgba(0,0,0,.65);padding:4px 8px;border-radius:8px"><span>Camera field</span><input type="range" id="hzFov" min="35" max="85" step="0.5" style="flex:1"><span id="hzFovLbl"></span></div>', $('hzUndo'));
    // 2.43: telescope settings moved from Layers to their own Scope button and sheet
    add('scopeBtn', $('bottom2'), '<button id="scopeBtn">Scope</button>', $('layersBtn') && $('layersBtn').nextSibling);
    if (!$('scopeSheet') && $('scopeSel')) {
      const t = document.createElement('template');
      t.innerHTML = '<section class="sheet" id="scopeSheet" aria-label="Telescope"><h2>Telescope <button class="close" data-close>Done</button></h2></section>';
      const sh = t.content.firstChild; ($('findSheet') || document.body).before(sh);
      let n = $('scopeSel').closest('.row').previousElementSibling; // the "Telescope field of view" heading
      while (n && !(n.tagName === 'H3' && /pictures/i.test(n.textContent))) { const nx = n.nextElementSibling; sh.appendChild(n); n = nx; }
      const help = [...document.querySelectorAll('#layersSheet p.small')].find((p) => /Draws the telescope/.test(p.textContent));
      if (help) sh.appendChild(help);
      if ($('mountOptsH')) sh.appendChild($('mountOptsH'));
      if ($('mountOpts')) sh.appendChild($('mountOpts'));
    }
    // 2.44: Session log, Your horizon and Imaging target pictures moved from Layers to Scope too
    const ls = $('layersSheet'), ss = $('scopeSheet');
    if (ls && ss) {
      ['logOptsH', 'logOpts', 'hzOptsH', 'hzOpts'].forEach((id) => { const n = $(id); if (n && ls.contains(n)) ss.appendChild(n); });
      let n = [...ls.querySelectorAll('h3')].find((h) => /pictures/i.test(h.textContent));
      while (n) { const nx = n.nextElementSibling; ss.appendChild(n); n = nx; }
    }
    add('backPlan', document.body, '<button id="backPlan" hidden style="position:fixed;left:12px;z-index:5;padding:8px 14px;font-size:14px;border-radius:18px">◂ Back to plan</button>');
  })();
  const { D2R, R2D, wrap360, clamp } = Sky;

  // ---------- settings ----------
  const KEY = 'myskyview.settings'; // storage keys keep the old name so settings and saved plans survive
  const LAYERS = [
    ['milkyway', 'Milky Way'], ['moon', 'Moon'], ['planets', 'Planets'], ['stars', 'Stars'],
    ['starNames', 'Star names'], ['constLines', 'Constellation lines'], ['constNames', 'Constellation names'],
    ['comets', 'Comets'], ['sats', 'Satellites'], ['meteors', 'Meteor radiants'], ['dso', 'Showpiece objects'], ['targets', 'Imaging targets'], ['pictures', 'Target pictures'], ['horizon', 'Compass points'], ['grid', 'Altitude grid'],
  ];
  const DEFAULTS = {
    view: 'S', fov: 90, night: false, limitStars: true,
    layers: { milkyway: true, moon: true, planets: true, stars: true, starNames: true, constLines: true,
      constNames: false, comets: true, sats: true, meteors: true, dso: true, targets: true, pictures: true, horizon: true, grid: false },
    bortleManual: false, bortleValue: 3, locManual: false, mLat: null, mLon: null, corr: 0, lastFix: null,
    scope: '', scopeCam: 'tele', scopeOrient: 'auto', frameLock: null, scopeRot: 0, scopeMount: 'altaz', mosaic: false, mosaicMax: 'auto', startAsk: true, plan: null, rigs: [],
    coords: { j2000: true, jnow: false, altaz: true, gal: false, ecl: false, fmt: 'sex' },
    // Satellites (2.28): Starlink drawn on the sky, the trail warning for the telescope frame, passes in Tonight and plans
    sat: { starlink: false, warn: true, passes: true },
    events: true, // eclipses and occultations in Tonight and the plans (2.31)
    mount: true, // the Mount / plate solve button in info boxes and on the telescope bar (2.32)
    logOn: true, // the session log: Log button and Log in info boxes (2.33)
    camFov: 55, // the phone camera's field of view across the picture's width (horizon photos, 2.35)
    hzOn: true, // your own horizon (trees, roofs, hills) on the sky, in Tonight and in plans (2.34)
    // Which imaging targets are drawn on the sky (Layers › Which targets on the sky)
    tfilt: { qmag: 0, amag: 12, dmag: 5, dsep: 0, vmag: 6, cat: { core: true, ngc: true, sh2: true, b: true, abell: true, qso: true, ast: true, dwarf: true, neo: true, dbl: true, vars: true }, kind: { galaxy: true, cluster: true, nebula: true, planetary: true, dark: true }, mag: 0, size: 0 },
  };
  const S = Object.assign({}, DEFAULTS, safeParse(localStorage.getItem(KEY)));
  S.layers = Object.assign({}, DEFAULTS.layers, S.layers);
  S.coords = Object.assign({}, DEFAULTS.coords, S.coords);
  S.sat = Object.assign({}, DEFAULTS.sat, S.sat);
  S.tfilt = Object.assign({}, DEFAULTS.tfilt, S.tfilt);
  S.tfilt.cat = Object.assign({}, DEFAULTS.tfilt.cat, S.tfilt.cat); S.tfilt.kind = Object.assign({}, DEFAULTS.tfilt.kind, S.tfilt.kind);
  function safeParse(t) { try { return JSON.parse(t) || {}; } catch (e) { return {}; } }
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  if (S.layers && S.layers.comets === undefined) S.layers.comets = true; // layer added in 2.12
  if (!Array.isArray(S.rigs)) S.rigs = []; // your own telescopes, added in 2.16

  // ---------- static data ----------
  const NSTAR = SKYDATA.stars.length / 4;
  const starVec = new Float32Array(NSTAR * 3), starMag = new Float32Array(NSTAR), starCol = [];
  for (let i = 0; i < NSTAR; i++) {
    const v = Sky.raDecToVec(SKYDATA.stars[i * 4] / 100, SKYDATA.stars[i * 4 + 1] / 100);
    starVec.set(v, i * 3);
    starMag[i] = SKYDATA.stars[i * 4 + 2] / 100;
    starCol.push(bvColour(SKYDATA.stars[i * 4 + 3] / 100));
  }
  const starName = new Map(SKYDATA.starNames);
  function bvColour(bv) {
    // rough B-V -> RGB, pastel so it reads well at night
    const t = clamp((bv + 0.3) / 2.0, 0, 1);
    const r = Math.round(170 + 85 * clamp(t * 1.6, 0, 1));
    const g = Math.round(195 + 45 * (1 - Math.abs(t - 0.35) * 2));
    const b = Math.round(255 - 140 * clamp((t - 0.3) * 1.6, 0, 1));
    return `${r},${g},${b}`;
  }
  const constLines = Object.values(SKYDATA.lines).map((segs) => segs.map((seg) => seg.map(([ra, dec]) => Sky.raDecToVec(ra, dec))));
  const constAbbr = Object.keys(SKYDATA.lines); // same order as constLines
  let pickedCon = null; // abbreviation of the constellation whose info box is open: its lines are highlighted
  let lastView = null; // camera and scale of the last frame, for tapping on constellation lines
  const constNames = SKYDATA.constNames.map(([name, ra, dec, rank]) => {
    let ab = null; try { ab = Astronomy.Constellation(ra / 15, dec).symbol; } catch (e) { /* ignore */ }
    return { name, rank, ab, v: Sky.raDecToVec(ra, dec) };
  });
  const conByAbbr = Object.fromEntries(constNames.map((c) => [c.ab, c]));
  const targets = Sky.allTargets(SKYDATA.messier, SKYDATA.catalog).map((t) => Object.assign(t, { v: Sky.raDecToVec(t.ra, t.dec) }));
  const targetByName = new Map(targets.map((t) => [t.name, t]));
  const baseTargets = targets.slice(); // the built-in targets, without the All you can eat pack
  // The All you can eat pack's extra objects (extra.js) join the target list once that pack has been downloaded.
  // The brightest quasars: always in the list, with their own switch in Layers (not in packs, Tonight or plans).
  if (typeof SKYQUASARS !== 'undefined') for (const t of Sky.quasarTargets(SKYQUASARS)) { t.v = Sky.raDecToVec(t.ra, t.dec); targets.push(t); targetByName.set(t.name, t); }
  const planTargets = () => targets.filter((t) => !t.quasar);
  function addExtras() {
    if (targets.some((t) => t.extra) || typeof SKYEXTRA === 'undefined') return [];
    const add = Sky.extraTargets(SKYEXTRA, targets).map((t) => Object.assign(t, { v: Sky.raDecToVec(t.ra, t.dec) }))
      .filter((t) => !targetByName.has(t.name));
    for (const t of add) { targets.push(t); targetByName.set(t.name, t); }
    return add;
  }
  if (S.extraPack) addExtras();

  // ---------- target pictures: the survey photo, or your own (kept on the phone in IndexedDB) ----------
  const ownPics = new Map(); // target name -> object URL of your photo
  const PIC_DB = 'astrotraveller-photos';
  function picDb() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in window)) { rej(new Error('no IndexedDB')); return; }
      const r = indexedDB.open(PIC_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pics');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function picStore(mode, fn) {
    const db = await picDb();
    return new Promise((res, rej) => { const tx = db.transaction('pics', mode), st = tx.objectStore('pics'), out = fn(st); tx.oncomplete = () => res(out && out.result); tx.onerror = () => rej(tx.error); });
  }
  // Picture size: the All you can eat objects always come at 1024 px; the built-in targets at 512 px, or 1024 once the Large pack is saved.
  const picPx = (t) => (t.extra ? 1024 : S.picPx || 512);
  const picUrl = (t) => ownPics.get(t.name) || Sky.targetImage(t, picPx(t)).url;
  // Thumbnail <img>; long-press it to use your own photo. size in CSS px.
  const thumbHtml = (t, size) => (t && targetByName.has(t.name) ? `<img class="thumb${ownPics.has(t.name) ? ' own' : ''}" data-pic="${esc(t.name)}" src="${esc(picUrl(t))}" width="${size}" height="${size}" alt="" loading="lazy" draggable="false" onerror="this.classList.add('noimg')">` : '');
  function refreshThumbs(name) {
    document.querySelectorAll('img[data-pic]').forEach((im) => {
      if (name && im.dataset.pic !== name) return;
      const t = targetByName.get(im.dataset.pic); if (!t) return;
      im.classList.remove('noimg'); im.classList.toggle('own', ownPics.has(t.name)); im.src = picUrl(t);
    });
  }
  (async () => { // load your saved photos at startup
    try {
      const db = await picDb(), tx = db.transaction('pics', 'readonly'), st = tx.objectStore('pics');
      const keys = await new Promise((res) => { const r = st.getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => res([]); });
      for (const k of keys) { const b = await new Promise((res) => { const r = db.transaction('pics').objectStore('pics').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); if (b) ownPics.set(k, URL.createObjectURL(b)); }
      if (keys.length) refreshThumbs();
    } catch (e) { /* no storage: survey pictures only */ }
  })();
  // Shrink a chosen photo to at most 1200 px so hundreds fit on the phone.
  async function shrinkPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight));
      const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      return await new Promise((res) => cv.toBlob((b) => res(b || file), 'image/jpeg', 0.88));
    } finally { URL.revokeObjectURL(url); }
  }
  async function setOwnPhoto(name, file) {
    const blob = await shrinkPhoto(file);
    await picStore('readwrite', (st) => st.put(blob, name));
    if (ownPics.has(name)) URL.revokeObjectURL(ownPics.get(name));
    ownPics.set(name, URL.createObjectURL(blob)); refreshThumbs(name);
  }
  async function clearOwnPhoto(name) {
    try { await picStore('readwrite', (st) => st.delete(name)); } catch (e) { /* ignore */ }
    if (ownPics.has(name)) URL.revokeObjectURL(ownPics.get(name));
    ownPics.delete(name); refreshThumbs(name);
  }
  // Long-press (or right-click) a picture: choose your own photo, or go back to the survey picture.
  let picFile = null, picFor = null, lpTimer = null, lpFired = false, lpStart = null;
  function picMenu(name) {
    const t = targetByName.get(name); if (!t) return;
    let m = $('picMenu');
    if (!m) { m = document.createElement('div'); m.id = 'picMenu'; document.body.appendChild(m); }
    if (!picFile) {
      picFile = document.createElement('input'); picFile.id = 'picFile'; picFile.type = 'file'; picFile.accept = 'image/*'; picFile.hidden = true; document.body.appendChild(picFile);
      picFile.onchange = async () => {
        const f = picFile.files && picFile.files[0]; picFile.value = '';
        if (!f || !picFor) return;
        try { await setOwnPhoto(picFor, f); closePicMenu(); } catch (e) { const st = $('picMenuMsg'); if (st) st.textContent = 'Could not save that picture on this phone.'; }
      };
    }
    picFor = name;
    const own = ownPics.has(name);
    m.innerHTML = `<b>${esc(name)}</b><img src="${esc(picUrl(t))}" alt="" onerror="this.style.display='none'">
      <div class="small" id="picMenuMsg">${own ? 'Showing your own photo.' : `Showing the survey picture (${Sky.targetImage(t).survey}).`} Your photo is kept on this phone and shown in Best targets tonight, the shooting plans and the info box.</div>
      <button id="picChoose">${own ? 'Choose a different photo…' : 'Use my own photo…'}</button>
      ${own ? '<button id="picReset">Go back to the survey picture</button>' : ''}
      <button id="picCancel">Cancel</button>`;
    m.style.display = 'flex';
    $('picChoose').onclick = () => picFile.click();
    if ($('picReset')) $('picReset').onclick = async () => { await clearOwnPhoto(name); closePicMenu(); };
    $('picCancel').onclick = closePicMenu;
  }
  function closePicMenu() { const m = $('picMenu'); if (m) m.style.display = 'none'; }
  document.addEventListener('pointerdown', (e) => {
    const im = e.target.closest && e.target.closest('img[data-pic]'); lpFired = false; clearTimeout(lpTimer);
    if (!im) return;
    lpStart = { x: e.clientX, y: e.clientY };
    lpTimer = setTimeout(() => { lpFired = true; if (navigator.vibrate) navigator.vibrate(20); picMenu(im.dataset.pic); }, 550);
  }, true);
  document.addEventListener('pointermove', (e) => { if (lpStart && Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 10) { clearTimeout(lpTimer); lpStart = null; } }, true);
  ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => { clearTimeout(lpTimer); lpStart = null; }, true));
  // a long-press must not also count as a tap on the row underneath
  document.addEventListener('click', (e) => { if (lpFired) { lpFired = false; e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('contextmenu', (e) => {
    const im = e.target.closest && e.target.closest('img[data-pic]'); if (!im) return;
    e.preventDefault(); if (!lpFired) { lpFired = true; clearTimeout(lpTimer); picMenu(im.dataset.pic); }
  });
  // styles for thumbnails and the picture menu, here so an old cached page still gets them
  (function picStyles() {
    if ($('picCss')) return;
    const st = document.createElement('style'); st.id = 'picCss';
    st.textContent = `img.thumb { float: left; margin: 0 10px 2px 0; border-radius: 8px; object-fit: cover; background: #0b0f1a; border: 1px solid var(--line, #333);
        -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; touch-action: pan-y; }
      img.thumb.own { border-color: #c9a24a; }
      img.thumb.noimg { visibility: hidden; }
      img.thumb.big { float: none; display: block; margin: 8px auto 2px; width: min(46vw, 170px); height: auto; max-height: 28vh; object-fit: contain; }
      img.thumb.big.noimg { display: none; }
      ol.best li::after, table.plan td::after { content: ''; display: block; clear: both; }
      #picMenu { position: fixed; inset: auto 0 0 0; z-index: 30; display: none; flex-direction: column; gap: 8px; padding: 16px 16px calc(env(safe-area-inset-bottom) + 18px);
        background: var(--panel, #161a26); border-top: 1px solid var(--line, #333); border-radius: 18px 18px 0 0; text-align: center; }
      #picMenu img { max-width: 100%; max-height: 38vh; object-fit: contain; border-radius: 10px; margin: 0 auto; }
      #picMenu button { padding: 12px; }`;
    document.head.appendChild(st);
  })();
  const dsos = Sky.DSO.map(([name, raH, dec, need, maj, min, pa]) => ({ name: Sky.displayName(name), need, maj, min, pa, v: Sky.raDecToVec(raH * 15, dec) }));

  // Milky Way 0.5 deg grid of levels 0..5
  const MW = (() => {
    const { w, h, rle } = SKYDATA.mw, raw = atob(rle), g = new Uint8Array(w * h);
    let k = 0;
    for (let i = 0; i < raw.length; i += 2) { const v = raw.charCodeAt(i), n = raw.charCodeAt(i + 1); g.fill(v, k, k + n); k += n; }
    return { w, h, g, bright: new Float32Array(w * h), sqm: null };
  })();
  const LEVEL_WEIGHT = [0, 0.3, 0.45, 0.6, 0.78, 0.95];
  function updateMilkyWay(sqm) {
    if (MW.sqm !== null && Math.abs(MW.sqm - sqm) < 0.05) return;
    MW.sqm = sqm;
    const vis = Sky.milkyWayLevels(sqm);
    // Brightness of a cell = weight of its level, faded by how well that level shows at this sky.
    const lut = LEVEL_WEIGHT.map((w, L) => (L === 0 ? 0 : w * vis[L - 1]));
    const B = MW.bright, tmp = new Float32Array(B.length), w = MW.w, h = MW.h, R = 2, n = 2 * R + 1;
    for (let i = 0; i < MW.g.length; i++) B[i] = lut[MW.g[i]];
    // two passes of a separable box blur (wrapping in RA) so the band looks like a glow, not contours
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0; for (let d = -R; d <= R; d++) s += B[y * w + ((x + d + w) % w)];
        tmp[y * w + x] = s / n;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0; for (let d = -R; d <= R; d++) s += tmp[clamp(y + d, 0, h - 1) * w + x];
        B[y * w + x] = s / n;
      }
    }
  }

  // ---------- location & time ----------
  let fix = S.lastFix, geoErr = null, tOffsetH = 0;
  // planView: looking at a planned night somewhere else ({lat, lon, name, tz}); null = the live sky here.
  let planReturn = false, planView = null;
  const now = () => new Date(Date.now() + tOffsetH * 3600e3);
  // The time shift as text: +2h, −1h 30m, +12m
  const offTxt = () => { const m = Math.round(Math.abs(tOffsetH) * 60), h = Math.floor(m / 60), mm = m % 60; return (tOffsetH < 0 ? '−' : '+') + (h ? h + 'h' : '') + (mm ? (h ? ' ' : '') + mm + 'm' : h ? '' : '0h'); };
  function loc() {
    if (planView) return { lat: planView.lat, lon: planView.lon, alt: 0, src: 'plan' };
    return homeLoc();
  }
  // where the phone is (or the location typed in), ignoring any planned place
  function homeLoc() {
    if (S.locManual && isFinite(S.mLat) && isFinite(S.mLon) && S.mLat !== null && S.mLon !== null) return { lat: S.mLat, lon: S.mLon, alt: 0, src: 'manual' };
    if (fix) return { lat: fix.lat, lon: fix.lon, alt: fix.alt || 0, src: Date.now() - fix.t < 10 * 60e3 ? 'gps' : 'last' };
    return null;
  }
  if ('geolocation' in navigator) {
    navigator.geolocation.watchPosition((p) => {
      fix = { lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude || 0, acc: p.coords.accuracy, t: Date.now() };
      geoErr = null;
      if (!S.lastFix || Math.abs(S.lastFix.lat - fix.lat) > 0.01 || Math.abs(S.lastFix.lon - fix.lon) > 0.01 || Date.now() - S.lastFix.t > 600e3) { S.lastFix = fix; save(); }
      recompute(true);
    }, (e) => { geoErr = e.message || 'Location unavailable'; recompute(true); },
    { enableHighAccuracy: true, maximumAge: 60000, timeout: 30000 });
  }

  // ---------- derived sky state (recomputed every few seconds) ----------
  let M = null, bodies = [], site = null, eff = null, tn = null, decl = 0, lastCalc = 0, tnKey = '';
  // ---------- comets: comets.json (refreshed weekly from the Minor Planet Center), kept offline by the service worker ----------
  let cometList = [], cometViews = [], cometKey = '';
  const cometShort = (n) => { const m = String(n).match(/\(([^)]+)\)\s*$/); return m ? m[1] : n; }; // "C/2023 A3 (Tsuchinshan-ATLAS)" → "Tsuchinshan-ATLAS"
  function loadComets() {
    if (typeof fetch !== 'function') return;
    dataJson('comets.json').then((j) => {
      if (!j || !Array.isArray(j.list)) return;
      cometList = j.list.filter((c) => isFinite(c.q) && isFinite(c.e) && isFinite(c.T)); cometList.updated = j.updated; cometKey = ''; recompute(true);
    }).catch(() => { /* offline and never loaded: no comets */ });
  }
  function updateComets(d) {
    const k = Math.floor(d.getTime() / 600e3) + ':' + cometList.length;
    if (k === cometKey) return;
    cometKey = k;
    cometViews = [];
    for (const c of cometList) { try { cometViews.push(Object.assign({ c, name: c.name, short: cometShort(c.name), desig: Sky.cometDesig(c.name) }, Sky.cometView(c, d))); } catch (e) { /* skip */ } }
    cometViews.sort((a, b) => (a.mag === null ? 99 : a.mag) - (b.mag === null ? 99 : b.mag));
  }
  // How a comet's brightness reads: naked eye, binoculars or telescope.
  const cometEye = (m) => (m === null ? 'brightness unknown' : `about magnitude ${m.toFixed(1)}, ${m <= 6 ? 'naked-eye from a dark site' : m <= 9 ? 'binoculars or a small telescope' : 'telescope or long exposure'}`);
  // When a comet is up (10° or more) between from and to: first and last time, highest point. lat/lon of the place.
  function cometUp(cv, lat, lon, from, to) {
    let first = null, last = null, best = null;
    for (let t = from; t <= to; t += 15 * 60e3) {
      const d = new Date(t), a = Sky.enuToAzAlt(Sky.mulMV(Sky.eqjToEnu(d, lat, lon, 0), cv.v));
      if (a.alt >= 10) { if (!first) first = d; last = d; if (!best || a.alt > best.alt) best = { alt: a.alt, az: a.az, at: d }; }
    }
    return first ? { from: first, to: last, best } : null;
  }
  // Comets worth a look during a night, as a short list (Tonight panel, planned nights).
  function cometsNightHtml(lat, lon, from, to, T) {
    if (!cometList.length) return '';
    const lim = currentScope() ? 12 : 10, mid = new Date((from + to) / 2);
    const rows = [];
    for (const c of cometList) {
      let cv; try { cv = Sky.cometView(c, mid); } catch (e) { continue; }
      if (cv.mag === null || cv.mag > lim) continue;
      const up = cometUp(cv, lat, lon, from, to);
      rows.push({ m: cv.mag, html: `<li${up ? ` data-go="comet" data-name="${esc(c.name)}" data-at="${up.best.at.getTime()}" style="cursor:pointer"` : ''}><b>${esc(c.name)}</b>: ${cometEye(cv.mag)}. ${up ? `Up ${T(up.from)}–${T(up.to)}, highest ${Math.round(up.best.alt)}° in the ${compass(up.best.az)} at ${T(up.best.at)}${goMark}` : 'Not 10° up in darkness this night'}.</li>` });
    }
    rows.sort((a, b) => a.m - b.m);
    return '<h3>Comets</h3>' + (rows.length ? '<ul class="vis">' + rows.slice(0, 6).map((r) => r.html).join('') + '</ul><p class="small">Comet brightness forecasts are rough: a comet can easily be a magnitude or two brighter or fainter than predicted.</p>'
      : `<p class="small">No comets brighter than magnitude ${lim} this night.</p>`);
  }
  loadComets();

  // ---------- minor planets: asteroids.json (dwarf planets and bright asteroids, refreshed weekly from JPL's Small-Body Database) ----------
  let astList = [], astViews = [], astKey = '';
  function loadAsteroids() {
    if (typeof fetch !== 'function') return;
    dataJson('asteroids.json').then((j) => {
      if (!j || !Array.isArray(j.list)) return;
      astList = j.list.filter((a) => isFinite(a.q) && isFinite(a.e) && isFinite(a.T) && isFinite(a.H)); astList.updated = j.updated; astKey = ''; recompute(true); renderTargetFilter();
    }).catch(() => { /* offline and never loaded: no asteroids */ });
  }
  function astViewsAt(d) {
    const ev = Astronomy.HelioVector('Earth', d), E = [ev.x, ev.y, ev.z], out = [];
    for (const a of astList) { try { out.push(Object.assign({ a, name: a.name, short: a.short || a.name, desig: Sky.asteroidDesig(a) }, Sky.asteroidView(a, d, E))); } catch (e) { /* skip */ } }
    return out.sort((x, y) => x.mag - y.mag);
  }
  function updateAsteroids(d) {
    const k = Math.floor(d.getTime() / 600e3) + ':' + astList.length;
    if (k === astKey) return;
    astKey = k; astViews = astViewsAt(d);
  }
  // Which minor planets are drawn (Layers › Which targets on the sky): the dwarf planets always if chosen, near-Earth
  // asteroids by their own switch, and all of them down to the brightness limit.
  function astShown(av) {
    const c = S.tfilt.cat;
    if (c.ast === false) return false;
    if (av.a.kind === 'neo' && c.neo === false) return false;
    if (av.a.kind === 'dwarf' && c.dwarf !== false) return true;
    return av.mag <= (+S.tfilt.amag || 99);
  }
  const astKind = (a) => (a.kind === 'dwarf' ? 'Dwarf planet' : a.kind === 'neo' ? `Near-Earth asteroid${a.cls && /\(/.test(a.cls) ? ' ' + a.cls.replace(/^.*\(/, '(') : ''}${a.pha ? ', potentially hazardous' : ''}` : `Asteroid${a.cls ? ', ' + a.cls : ''}`);
  // Minor planets worth a look during a night (Tonight panel, planned nights): those bright enough for binoculars or
  // your telescope, plus the dwarf planets with a telescope.
  function asteroidsNightHtml(lat, lon, from, to, T) {
    if (!astList.length) return '';
    const lim = currentScope() ? 12 : 10, mid = new Date((from + to) / 2), rows = [];
    for (const av of astViewsAt(mid)) {
      if (!(av.mag <= lim || (av.a.kind === 'dwarf' && currentScope() && av.mag <= 15.5))) continue;
      const up = cometUp(av, lat, lon, from, to);
      rows.push({ m: av.mag, html: `<li${up ? ` data-go="asteroid" data-name="${esc(av.name)}" data-at="${up.best.at.getTime()}" style="cursor:pointer"` : ''}><b>${esc(av.name)}</b> (${av.a.kind === 'dwarf' ? 'dwarf planet' : av.a.kind === 'neo' ? 'near-Earth asteroid' : 'asteroid'}): ${cometEye(av.mag)}. ${up ? `Up ${T(up.from)}–${T(up.to)}, highest ${Math.round(up.best.alt)}° in the ${compass(up.best.az)} at ${T(up.best.at)}${goMark}` : 'Not 10° up in darkness this night'}.</li>` });
    }
    const upFirst = rows.filter((r) => /data-go/.test(r.html)).concat(rows.filter((r) => !/data-go/.test(r.html)));
    return '<h3>Minor planets</h3>' + (rows.length ? '<ul class="vis">' + upFirst.slice(0, 8).map((r) => r.html).join('') + '</ul><p class="small">Asteroids look like stars: they show up by moving against the stars from night to night, or within an hour for near-Earth ones.</p>'
      : `<p class="small">No asteroids brighter than magnitude ${lim} this night.</p>`);
  }
  loadAsteroids();

  // ---------- satellites: the space stations, the brightest satellites and Starlink. Orbits (TLEs) from CelesTrak:
  // satellites.json (daily) and starlink.json (weekly), built by the "Update satellites" workflow and kept offline;
  // when online the app also fetches the newest orbits from CelesTrak itself, at most every 12 hours. ----------
  const SAT_SRC = { bright: { file: 'satellites.json', groups: ['stations', 'visual'] }, starlink: { file: 'starlink.json', groups: ['starlink'] } };
  const satData = { bright: { list: [], at: 0 }, starlink: { list: [], at: 0 } };
  const satOK = typeof Sat !== 'undefined'; // sat.js is missing if an older cached index.html is still in use
  const SAT_CACHE = 'astro-sat', CELESTRAK = 'https://celestrak.org/NORAD/elements/gp.php?FORMAT=tle&GROUP=';
  const satName = (s) => (s.id === 25544 ? 'ISS' : s.id === 48274 ? 'Tiangong' : s.id === 20580 ? 'Hubble' : /^STARLINK/.test(s.name) ? s.name.replace('STARLINK', 'Starlink') : s.name);
  function satPrep(list, which) {
    const seen = new Set();
    return list.filter((s) => s.ok && !seen.has(s.id) && seen.add(s.id)).map((s) => {
      s.which = which;
      if (s.std === undefined) s.std = Sat.STD[s.id] !== undefined ? Sat.STD[s.id] : which === 'starlink' ? 5 : 4.5;
      return s;
    });
  }
  // CelesTrak text, one per group; from the stations group only the crewed stations
  const satFromText = (txts, groups, which) => satPrep([].concat(...txts.map((t, i) => Sat.parseTleText(t).filter((s) => groups[i] !== 'stations' || Sat.STATIONS.has(s.id)))), which);
  async function loadSats(which) {
    const d = satData[which], src = SAT_SRC[which];
    if (!satOK || d.loading || d.tried || typeof fetch !== 'function') return;
    d.loading = true;
    const use = (list, at) => {
      if (list.length < (which === 'starlink' ? 500 : 10) || at < d.at) return;
      d.list = list; d.at = at; satUp = null; satWarn.key = ''; satPassCache.clear(); dirty = true;
      updateSats(); renderSatOpts();
      if ($('infoSheet').classList.contains('open')) renderInfo();
    };
    try {
      const j = await (await fetch(src.file, { cache: 'no-cache' })).json();
      use(satPrep(j.list.map((r) => { const s = Sat.fromRow(r); if (r[10] !== undefined) s.std = r[10]; return s; }), which), Date.parse(j.updated) || 0);
    } catch (e) { /* offline and never loaded */ }
    // newer orbits fetched from CelesTrak earlier, kept on the phone
    let cache = null;
    try { cache = 'caches' in window ? await caches.open(SAT_CACHE) : null; } catch (e) { cache = null; }
    const ckey = (g) => 'https://celestrak.org/astro-traveller/' + g;
    if (cache) {
      try {
        const rs = await Promise.all(src.groups.map((g) => cache.match(ckey(g))));
        if (rs.every(Boolean)) use(satFromText(await Promise.all(rs.map((r) => r.text())), src.groups, which), +rs[0].headers.get('x-at') || 0);
      } catch (e) { /* skip */ }
    }
    if (navigator.onLine !== false && Date.now() - d.at > 12 * 3600e3) {
      try {
        const txts = [];
        for (const g of src.groups) { const r = await fetch(CELESTRAK + g); if (!r.ok) throw new Error(r.status); txts.push(await r.text()); }
        const at = Date.now(), list = satFromText(txts, src.groups, which);
        if (list.length >= (which === 'starlink' ? 500 : 10)) {
          use(list, at);
          if (cache) src.groups.forEach((g, i) => cache.put(ckey(g), new Response(txts[i], { headers: { 'x-at': String(at) } })).catch(() => {}));
        }
      } catch (e) { /* CelesTrak not reachable: keep the copy we have */ }
    }
    d.loading = false; d.tried = true;
  }
  const satAge = (d) => (d.at ? Math.max(0, Math.floor((Date.now() - d.at) / 864e5)) : null);
  // Orbits are good for about two weeks either side of when they were fetched (Starlink less, as they manoeuvre).
  const satFresh = (d, t) => d.list.length && Math.abs(t - d.at) < 14 * 864e5;
  let satObs = null, satUp = null, satUpAt = 0, satNow = [];
  function satObserver() {
    const L = loc(); if (!L) return null;
    if (!satObs || satObs.lat !== L.lat || satObs.lon !== L.lon) { satObs = Sat.observer(L.lat, L.lon, (L.alt || 0) / 1000); satUp = null; }
    return satObs;
  }
  // Satellites in sunlight above the horizon now (with Satellites on in Layers), updated every second so they move.
  function updateSats() {
    const was = satNow.length; satNow = [];
    if (!S.layers.sats || !satOK) return was > 0;
    const obs = satObserver(); if (!obs) return was > 0;
    const t = now().getTime(), m = Sat.moment(obs, t);
    if (m.sunAlt > -3) return was > 0; // daylight: none can be seen
    const lists = [satData.bright].concat(S.sat.starlink ? [satData.starlink] : []).filter((d) => satFresh(d, t));
    const key = lists.map((d) => d.list.length).join();
    // once a minute: which satellites are anywhere near the horizon
    if (!satUp || satUp.key !== key || Math.abs(t - satUpAt) > 60e3) {
      satUp = []; satUp.key = key; satUpAt = t;
      for (const d of lists) for (const s of d.list) { const lk = Sat.look(s, m); if (lk && lk.alt > -15) satUp.push(s); }
    }
    const m2 = Sat.moment(obs, t + 20e3);
    for (const s of satUp) {
      const lk = Sat.look(s, m); if (!lk || lk.alt <= 0 || !lk.lit) continue;
      lk.s = s; lk.mag = Sat.magnitude(s.std, lk, m);
      if (s.which !== 'starlink') { const n = Sat.look(s, m2); lk.next = n && n.enu; }
      satNow.push(lk);
    }
    if (selected && selected.sat && M) { const lk = satNow.find((x) => x.s === selected.sat); if (lk) selected.v = Sky.mulMtV(M, lk.enu); }
    return true;
  }
  setInterval(() => { if (updateSats()) dirty = true; }, 1000);
  // Visible passes of the bright satellites and when Starlink trails are fewest, for a night (Tonight, planned nights).
  const satPassCache = new Map();
  const fmtTs = (d) => d.toLocaleTimeString([], Object.assign({ hour: '2-digit', minute: '2-digit', second: '2-digit' }, tzOpt()));
  function satsNightHtml(lat, lon, from, to, T) {
    if (!S.sat.passes || !satOK || !(to > from)) return '';
    const b = satData.bright, sl = satData.starlink;
    if (!b.list.length) loadSats('bright');
    if (!sl.list.length) loadSats('starlink');
    const key = [lat.toFixed(2), lon.toFixed(2), Math.round(from / 300e3), Math.round(to / 300e3), b.at, sl.at, b.list.length, sl.list.length].join();
    if (satPassCache.has(key)) return satPassCache.get(key);
    const obs = Sat.observer(lat, lon, 0);
    let html = '<h3>Satellites</h3>';
    if (!b.list.length) html += '<p class="small">Satellite orbits load the first time the app is online.</p>';
    else if (Math.abs((from + to) / 2 - b.at) > 7 * 864e5) html += '<p class="small">Satellite passes are only worked out up to a week ahead, as their orbits change. Look again closer to the date.</p>';
    else {
      const rows = [];
      for (const s of b.list) {
        const big = Sat.STATIONS.has(s.id);
        if (!big && s.std > 5) continue;
        let ps; try { ps = Sat.passes(s, obs, from, to, { std: s.std, step: big ? 20 : 45 }); } catch (e) { continue; }
        for (const p of ps) if (big || s.id === 20580 || p.mag <= 2.5) rows.push({ s, p });
      }
      rows.sort((x, y) => x.p.start - y.p.start);
      html += rows.length ? '<ul class="vis">' + rows.slice(0, 10).map(({ s, p }) => `<li data-go="sat" data-name="${s.id}" data-at="${Math.round(p.top.ms)}" style="cursor:pointer"><b>${esc(satName(s))}</b>, mag ${p.mag.toFixed(1)}: ${T(new Date(p.start))} in the ${compass(p.startAz)}, highest ${Math.round(p.top.alt)}° in the ${compass(p.top.az)} at ${T(new Date(p.top.ms))}, ${p.endAlt > 11 ? "into Earth's shadow" : 'sets'} in the ${compass(p.endAz)} at ${T(new Date(p.end))}${goMark}</li>`).join('') + '</ul>'
        : '<p class="small">No bright satellite passes in the dark this night.</p>';
    }
    html += starlinkNightHtml(obs, from, to, T);
    satPassCache.set(key, html);
    return html;
  }
  // When Starlink trails are fewest: sunlit Starlink satellites more than 30° up, every 20 minutes (a third of them,
  // scaled up, to stay quick). Their shells change little from week to week, so this works for any date.
  function starlinkNightHtml(obs, from, to, T) {
    const d = satData.starlink; if (!d.list.length) return '<p class="small">Starlink times load the first time the app is online.</p>';
    // far from when the orbits were measured, count with drag left out (see Sat.noDrag)
    const far = Math.abs(from - d.at) > 5 * 864e5;
    const sub = d.list.filter((s, i) => i % 3 === 0).map((s) => (far ? Sat.noDrag(s) : s)), k = d.list.length / sub.length, pts = [];
    for (let t = from; t <= to; t += 20 * 60e3) { const c = Sat.litCount(sub, obs, t, 30); if (c !== null) pts.push({ t, n: Math.round(c * k) }); }
    if (!pts.length) return '';
    const quiet = pts.filter((p) => p.n <= 5), most = Math.max(...pts.map((p) => p.n));
    const lead = `<p><b>Starlink</b>: up to ${most} in sunlight more than 30° up at a time this night${far ? " (estimated from today's satellites)" : ''}.`;
    if (!quiet.length) return lead + ' They stay sunlit all night here, so expect trails in long exposures; stacking with sigma clipping removes most of them.</p>';
    const q0 = quiet[0].t, q1 = quiet[quiet.length - 1].t;
    return lead + ` Fewest trails (5 or fewer sunlit above 30°) from <b>${T(new Date(q0))}</b> to <b>${T(new Date(q1))}</b>; the hours after dusk and before dawn are busiest.</p>`;
  }
  // Trail warning for the telescope frame: every Starlink and bright satellite over the next 30 minutes, worked out
  // in small chunks so the sky keeps moving; shown under the frame's name.
  const satWarn = { key: '', job: 0, html: '' };
  function updateSatWarn(sc, t, w, h) {
    const el = $('scopeSat'); if (!el) return;
    const set = (html) => { if (html !== satWarn.html) { satWarn.html = html; el.innerHTML = html; } };
    if (!sc || !S.sat.warn || !t || !M || !satOK) { satWarn.key = ''; set(''); return; }
    const d = satData.starlink, t0 = now().getTime(), obs = satObserver();
    if (!d.list.length) { loadSats('starlink'); loadSats('bright'); set(d.tried ? '' : 'Satellite check: loading Starlink orbits…'); return; }
    if (!obs || !satFresh(d, t0)) { set('Satellite check: no recent orbits for this date'); return; }
    const m = Sat.moment(obs, t0);
    if (m.sunAlt > -4) { satWarn.key = ''; set(''); return; }
    // the frame centre in the satellites' axes (equator of date)
    const e = Sky.mulMtV(M, t), rot = Astronomy.Rotation_EQJ_EQD(new Date(t0)).rot, v = [0, 1, 2].map((i) => rot[0][i] * e[0] + rot[1][i] * e[1] + rot[2][i] * e[2]);
    const radius = Math.hypot(w, h) / 2 + 0.05;
    const key = v.map((x) => Math.round(x * 300)).join() + radius.toFixed(2) + ':' + Math.floor(t0 / 120e3) + ':' + d.at + satData.bright.at;
    if (key === satWarn.key) return;
    satWarn.key = key;
    const job = ++satWarn.job, sats = d.list.concat(satData.bright.list), out = [], until = t0 + 30 * 60e3;
    let i = 0;
    const step = () => {
      if (job !== satWarn.job) return;
      out.push(...Sat.crossings(sats.slice(i, i + 600), obs, v, t0, until, radius));
      i += 600;
      if (i < sats.length) { setTimeout(step, 0); return; }
      out.sort((a, b) => a.ms - b.ms);
      const n = out.length, list = out.slice(0, 4).map((c) => `${fmtTs(new Date(c.ms))} ${esc(satName(c.sat))}${c.mag !== null ? ` (mag ${c.mag.toFixed(0)})` : ''}`).join(', ');
      set(n ? `<span class="warn">⚠ ${n} satellite trail${n > 1 ? 's' : ''} likely across the frame in the next 30 min: ${list}${n > 4 ? '…' : ''}</span>`
        : `✓ No satellites expected across the frame in the next 30 min (${sats.length.toLocaleString('en')} checked)`);
    };
    setTimeout(step, 0);
  }
  // Info box text for a satellite: what it is, how high and far, how bright, and its next visible passes.
  function satText(s) {
    const obs = satObserver(); if (!obs) return '';
    const t = now().getTime(), m = Sat.moment(obs, t), lk = Sat.look(s, m);
    const kind = Sat.STATIONS.has(s.id) ? 'Space station' : s.which === 'starlink' ? 'Starlink internet satellite' : /R\/B|ROCKET/i.test(s.name) ? 'Spent rocket stage' : 'Satellite';
    let h = `<br>${kind}, catalogue number ${s.id}`;
    if (lk) {
      const height = Math.hypot(lk.p[0], lk.p[1], lk.p[2]) - 6371, mg = Sat.magnitude(s.std, lk, m);
      h += `<br>${Math.round(height).toLocaleString('en')} km up, ${Math.round(lk.range).toLocaleString('en')} km away` +
        `<br>${lk.alt < 0 ? 'Below the horizon now' : lk.lit ? (m.sunAlt > -4 ? 'In sunlight, but the sky is too bright to see it' : `In sunlight, about magnitude ${mg.toFixed(1)}`) : "In Earth's shadow, so not visible now"}`;
    }
    try {
      const ps = Sat.passes(s, obs, t, t + 7 * 864e5, { std: s.std, step: 20 }).slice(0, 3);
      h += ps.length ? '<br><span class="small">Next visible passes: ' + ps.map((p) => `${fmtDay(new Date(p.start))} ${fmtT(new Date(p.start))} to ${fmtT(new Date(p.end))}, highest ${Math.round(p.top.alt)}° ${compass(p.top.az)}, mag ${p.mag.toFixed(1)}`).join('; ') + '.</span>'
        : '<br><span class="small">No visible passes in the next 7 days.</span>';
    } catch (e) { /* skip */ }
    const d = satData[s.which || 'bright'], age = satAge(d);
    if (age !== null) h += `<br><span class="small">Orbit from CelesTrak, ${age ? age + ' day' + (age > 1 ? 's' : '') + ' old' : 'today'}. Times can be off by a minute or so${s.which === 'starlink' ? ' (Starlink satellites manoeuvre often)' : ''}.</span>`;
    return h;
  }
  if (S.layers.sats) loadSats('bright');
  if (S.tfilt.cat.dbl !== false || S.tfilt.cat.vars !== false) setTimeout(loadStars2, 1500);
  if (S.sat.starlink || (S.sat.warn && S.scope)) loadSats('starlink');

  // ---------- meteor showers (meteors.js: the IMO working list): radiants on the sky, rates in Tonight and the plans ----------
  const metOK = typeof Meteors !== 'undefined';
  let metNow = [], metKey = '';
  // Showers active now with their radiant (J2000 unit vector), refreshed every hour of (shifted) time
  function updateMeteors(d) {
    if (!metOK) return;
    const k = Math.floor(d.getTime() / 3600e3);
    if (k === metKey) return;
    metKey = k;
    metNow = Meteors.activeAt(d).filter((x) => x.zhr >= 1 || x.sh.major).map((x) => Object.assign(x, { v: Sky.raDecToVec(x.ra, x.dec), peak: Meteors.peakAfter(x.sh, new Date(d.getTime() - 20 * 864e5)) }));
  }
  const fmtDate = (d) => d.toLocaleDateString([], Object.assign({ day: 'numeric', month: 'short' }, tzOpt()));
  const peakWhen = (x, d) => { const days = (x.peak - d) / 864e5; return Math.abs(days) < 1 ? 'peaks tonight' : days > 0 ? `peak ${fmtDate(x.peak)}` : `peaked ${fmtDate(x.peak)}`; };
  // Meteors an hour through a night: every 20 minutes the radiant's height and the faintest stars (twilight, Moon and
  // the site's light pollution), best time and rate. sqm = the site's darkness.
  function meteorNight(x, lat, lon, from, to, sqm, samples) {
    let best = null;
    for (const s of samples) {
      const a = Sky.enuToAzAlt(Sky.mulMV(s.M, x.v));
      const hr = Meteors.hourlyRate(Meteors.state(x.sh, s.t).zhr, a.alt, s.nelm, x.sh.r);
      if (!best || hr > best.hr) best = { hr, at: s.t, alt: a.alt, az: a.az };
    }
    return best;
  }
  function nightSamples(lat, lon, from, to, sqm) {
    const out = [];
    for (let t = from; t <= to; t += 20 * 60e3) {
      const d = new Date(t), b = Sky.solarSystem(d, lat, lon, 0), sun = b.find((q) => q.kind === 'sun'), moon = b.find((q) => q.kind === 'moon');
      out.push({ t: d, M: Sky.eqjToEnu(d, lat, lon, 0), nelm: Sky.effectiveSky(sqm, sun.alt, moon).nelm });
    }
    return out;
  }
  const metCache = new Map();
  function meteorsNightHtml(lat, lon, from, to, T, sqm) {
    if (!metOK || !(to > from)) return '';
    const key = [lat.toFixed(2), lon.toFixed(2), Math.round(from / 600e3), Math.round(to / 600e3), sqm.toFixed(1)].join();
    if (metCache.has(key)) return metCache.get(key);
    const mid = new Date((from + to) / 2), act = Meteors.activeAt(mid).filter((x) => x.zhr >= 1 || x.sh.major);
    const samples = act.length ? nightSamples(lat, lon, from, to, sqm) : [];
    const rows = [];
    for (const x of act) {
      x.v = Sky.raDecToVec(x.ra, x.dec); x.peak = Meteors.peakAfter(x.sh, new Date(mid.getTime() - 20 * 864e5));
      const b = meteorNight(x, lat, lon, from, to, sqm, samples);
      const n = b ? Math.round(b.hr) : 0, pk = Math.abs(x.peak - mid) < 864e5;
      rows.push({ n, html: `<li${b && b.alt > 0 ? ` data-go="meteor" data-name="${x.sh.code}" data-at="${b.at.getTime()}" style="cursor:pointer"` : ''}><b>${esc(x.sh.name)}</b> (${pk ? '<span class="good">peak night</span>' : peakWhen(x, mid)}, ZHR ${Math.round(x.zhr) || '<1'}): ` +
        (b && b.alt > 0 ? (n >= 1 ? `up to <b>${n}</b> an hour here around ${T(b.at)}, radiant ${Math.round(b.alt)}° up in the ${compass(b.az)}` : `under 1 an hour here; radiant ${Math.round(b.alt)}° up at best`) + goMark : 'radiant below the horizon in the dark hours') + '</li>' });
    }
    rows.sort((a, b) => b.n - a.n);
    let html = '<h3>Meteor showers</h3>' + (rows.length ? '<ul class="vis">' + rows.slice(0, 6).map((r) => r.html).join('') + '</ul>' : '<p class="small">No meteor showers active this night; expect a few random meteors an hour from a dark site.</p>');
    const up = Meteors.upcoming(new Date(to), 45).filter((u) => u.peak > to + 864e5 && !act.some((x) => x.sh === u.sh && Math.abs(x.peak - u.peak) < 864e5));
    if (up.length) html += '<p class="small">Coming up: ' + up.slice(0, 3).map((u) => { const ph = Astronomy.MoonPhase(u.peak), frac = (1 - Math.cos(ph * Sky.D2R)) / 2; return `${u.sh.name} peak ${fmtDate(u.peak)} (ZHR ${u.sh.zhr}, Moon ${Math.round(frac * 100)}% lit)`; }).join(', ') + '.</p>';
    html += '<p class="small">Rates are for one observer under your sky with the radiant\'s height and the Moon taken into account; real showers vary. Lie back and look about 45° up, away from the radiant.</p>';
    metCache.set(key, html);
    return html;
  }

  // ---------- double and variable stars: stars2.json (WDS and GCVS, matched to Hipparcos), loaded once and kept offline ----------
  let dblList = [], varList = [], s2Loading = false;
  function loadStars2() {
    if (s2Loading || dblList.length || typeof fetch !== 'function') return;
    s2Loading = true;
    fetch('stars2.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j) return;
      dblList = j.doubles.map((r) => ({ name: r[0], v: Sky.raDecToVec(r[1], r[2]), ra: r[1], dec: r[2], mag: r[3], sep: r[4], pa: r[5], year: r[6], wds: r[7], mag2: r[8], note: r[9], show: r[6] === 0 }));
      varList = j.vars.map((r) => ({ name: r[0], v: Sky.raDecToVec(r[1], r[2]), ra: r[1], dec: r[2], max: r[3], min: r[4], type: r[5], period: r[6], epoch: r[7], spec: r[8], gcvs: r[9] }));
      dirty = true; renderTargetFilter(); dvCache.clear();
      if ($('infoSheet').classList.contains('open')) renderInfo();
    }).catch(() => { /* offline and never loaded */ }).finally(() => { s2Loading = false; });
  }
  const VTYPE = [[/^M\b/, 'Mira: a pulsating red giant, slow and large changes'], [/^SR/, 'semiregular red giant'], [/^L/, 'slow irregular'],
    [/^(DCEP|CEP|DCEPS)/, 'Cepheid: pulsates like clockwork'], [/^EA/, 'eclipsing binary (Algol type): fades only during eclipses'],
    [/^EB/, 'eclipsing binary (β Lyrae type): changes all the time'], [/^EW/, 'contact eclipsing binary'], [/^E\b/, 'eclipsing binary'],
    [/^RR/, 'RR Lyrae pulsating star'], [/^RV/, 'RV Tauri pulsating supergiant'], [/^(GCAS|BE)/, 'shell star (γ Cas type)'],
    [/^(ZAND|NL|UG|N)/, 'cataclysmic or symbiotic binary'], [/^(DSCT|BCEP|GDOR|ACV|SXARI|ELL|BY|RS)/, 'small-amplitude variable'], [/^(I|IN|INS|IS)/, 'irregular young star']];
  const vType = (t) => { const m = VTYPE.find(([re]) => re.test(t)); return m ? m[1] : 'variable star'; };
  const eclipsing = (x) => /^E[ABW]?\b|^EA|^EB|^EW/.test(x.type);
  const JD = (ms) => ms / 864e5 + 2440587.5, fromJD = (jd) => new Date((jd - 2440587.5) * 864e5);
  // Next times after t (ms) that a periodic star reaches its epoch (minimum for eclipsing, maximum otherwise)
  function nextEvents(x, t, n) {
    if (!(x.period > 0 && x.epoch > 0)) return [];
    const k = Math.ceil((JD(t) - x.epoch) / x.period), out = [];
    for (let i = 0; i < n; i++) out.push(fromJD(x.epoch + (k + i) * x.period));
    return out;
  }
  // Rough brightness of a Mira or Cepheid now (a smooth wave from maximum to minimum); null if it can't be told
  function varMagNow(x, t) {
    if (!(x.period > 0 && x.epoch > 0) || eclipsing(x) || x.period > 2000) return null;
    const ph = (((JD(t) - x.epoch) / x.period) % 1 + 1) % 1;
    return x.max + (x.min - x.max) * (1 - Math.cos(2 * Math.PI * ph)) / 2;
  }
  const dblShown = (x) => S.tfilt.cat.dbl !== false && x.mag <= (+S.tfilt.dmag || 99) && x.sep >= (+S.tfilt.dsep || 0);
  const varShown = (x) => S.tfilt.cat.vars !== false && x.max <= (+S.tfilt.vmag || 99);
  function doubleText(x) {
    const dawes = 116 / x.sep, sc = currentScope();
    let h = `<br>Double star: companion ${x.sep >= 60 ? (x.sep / 60).toFixed(1) + '′' : x.sep + '″'} away${x.pa !== null && x.pa !== undefined ? ` at position angle ${x.pa}°` : ''}${x.year ? ` (measured ${x.year})` : ''}` +
      `<br>Magnitude ${x.mag.toFixed(1)}${x.mag2 ? ` and ${x.mag2.toFixed(1)}` : ''}${x.note ? `: ${esc(x.note)}` : ''}` +
      `<br><span class="small">${x.sep >= 60 ? 'Splits in binoculars' : dawes <= 25 ? 'Splits in any small telescope' : `Needs a telescope of at least ${Math.round(dawes / 5) * 5} mm and steady air to split`}`;
    if (sc && sc.custom && sc.info && sc.info.scale) h += `; your ${esc(sc.name)} at ${sc.info.scale.toFixed(2)}″ a pixel ${x.sep >= 4 * sc.info.scale ? 'separates it' : x.sep >= 2.5 * sc.info.scale ? 'just separates it' : 'will show it as one star'}`;
    return h + '.</span>';
  }
  function variableText(x) {
    const t = now().getTime(), m = varMagNow(x, t);
    let h = `<br>Variable star, ${vType(x.type)} (${esc(x.type)})<br>Magnitude ${x.max} to ${x.min}${x.period ? ` over ${x.period >= 10 ? Math.round(x.period) : x.period.toFixed(3)} days` : ''}${x.spec ? `, spectrum ${esc(x.spec)}` : ''}`;
    if (eclipsing(x)) { const ev = nextEvents(x, t, 2); if (ev.length) h += `<br>Next eclipses (faintest): ${ev.map((d) => `${fmtDay(d)} ${fmtT(d)}`).join(', ')}`; }
    else if (m !== null) { const ev = nextEvents(x, t, 1)[0]; h += `<br>About magnitude ${m.toFixed(1)} now${ev ? `; next brightest around ${fmtDay(ev)}` : ''}<span class="small"> (predicted from its period; real stars wander)</span>`; }
    return h;
  }
  // Tonight / planned night: eclipses of bright eclipsing stars, Miras near their brightest, and showpiece doubles that are up
  const dvCache = new Map();
  function doublesVarsNightHtml(lat, lon, from, to, T) {
    if (!(to > from)) return '';
    if (!dblList.length) { loadStars2(); return ''; }
    const key = [lat.toFixed(2), lon.toFixed(2), Math.round(from / 600e3), Math.round(to / 600e3)].join();
    if (dvCache.has(key)) return dvCache.get(key);
    const Ms = []; for (let t = from; t <= to; t += 30 * 60e3) Ms.push({ t, M: Sky.eqjToEnu(new Date(t), lat, lon, 0) });
    const altAt = (v, t) => Sky.enuToAzAlt(Sky.mulMV(Sky.eqjToEnu(new Date(t), lat, lon, 0), v));
    const best = (v) => { let b = null; for (const s of Ms) { const a = Sky.enuToAzAlt(Sky.mulMV(s.M, v)); if (!b || a.alt > b.alt) b = { alt: a.alt, az: a.az, at: new Date(s.t) }; } return b; };
    const ecl = [];
    for (const x of varList) {
      if (!eclipsing(x) || x.max > 6.5 || !(x.period > 0 && x.period < 40) || x.min - x.max < 0.5) continue;
      for (const d of nextEvents(x, from, 4)) { if (d > to) break; const a = altAt(x.v, d.getTime()); if (a.alt > 15) ecl.push({ x, d, a }); }
    }
    ecl.sort((a, b) => a.d - b.d);
    const mid = (from + to) / 2, miras = [];
    for (const x of varList) {
      if (!/^M\b/.test(x.type) || x.max > 7) continue;
      const m = varMagNow(x, mid); if (m === null || m > x.max + 1.2) continue;
      const b = best(x.v); if (b && b.alt > 20) miras.push({ x, m, b });
    }
    const dbl = dblList.filter((x) => x.show).map((x) => ({ x, b: best(x.v) })).filter((o) => o.b && o.b.alt > 30).sort((a, b) => b.b.alt - a.b.alt);
    let h = '<h3>Double and variable stars</h3>';
    const li = (kind, x, at, body) => `<li data-go="${kind}" data-name="${esc(x.name)}" data-at="${at.getTime()}" style="cursor:pointer"><b>${esc(x.name)}</b> ${body}${goMark}</li>`;
    if (ecl.length) h += '<p>Eclipses tonight (the star at its faintest):</p><ul class="vis">' + ecl.slice(0, 5).map((e) => li('var', e.x, e.d, `fades from ${e.x.max} to ${e.x.min} around <b>${T(e.d)}</b>, ${Math.round(e.a.alt)}° up in the ${compass(e.a.az)}`)).join('') + '</ul>';
    if (miras.length) h += '<p>Long-period variables near their brightest:</p><ul class="vis">' + miras.slice(0, 4).map((o) => li('var', o.x, o.b.at, `about magnitude ${o.m.toFixed(1)} (range ${o.x.max}–${o.x.min}), highest ${Math.round(o.b.alt)}° at ${T(o.b.at)}`)).join('') + '</ul>';
    h += dbl.length ? '<p>Showpiece doubles well up:</p><ul class="vis">' + dbl.slice(0, 6).map((o) => li('double', o.x, o.b.at, `${o.x.sep}″, ${o.x.mag}${o.x.mag2 ? ' and ' + o.x.mag2 : ''}${o.x.note ? ', ' + esc(o.x.note) : ''}; highest ${Math.round(o.b.alt)}° at ${T(o.b.at)}`)).join('') + '</ul>' : '<p class="small">None of the showpiece doubles is well up this night.</p>';
    dvCache.set(key, h);
    return h;
  }

  // ---------- eclipses and lunar occultations (events.js) in Tonight and the plans ----------
  const evOK = typeof Events !== 'undefined';
  let occTargets = null;
  // What the Moon can cover: named stars to magnitude 3.5, the Pleiades and the Beehive (the planets are added by Events)
  function occList() {
    if (occTargets) return occTargets;
    occTargets = [];
    for (const [i, nm] of SKYDATA.starNames) if (starMag[i] <= 3.5) occTargets.push({ name: nm, mag: starMag[i], v: [starVec[i * 3], starVec[i * 3 + 1], starVec[i * 3 + 2]] });
    occTargets.push({ name: 'the Pleiades', mag: 1.6, r: 0.5, v: Sky.raDecToVec(56.75, 24.12) }, { name: 'the Beehive (M 44)', mag: 3.7, r: 0.4, v: Sky.raDecToVec(130.1, 19.67) });
    return occTargets;
  }
  // An occultation worth listing: the Moon up at one end of it, and dark enough to see the star (planets show in twilight)
  const occSeen = (o) => Math.max(o.startAlt, o.endAlt) > 2 && (o.kind === 'planet' ? o.sunAlt < 0 || /Venus|Jupiter/.test(o.name) : o.sunAlt < (o.mag <= 1.5 ? -3 : -8));
  // a date with the year when it isn't within the coming few months
  const dayY = (d) => fmtDay(d) + (Math.abs(d - Date.now()) > 200 * 864e5 ? ' ' + d.toLocaleDateString([], Object.assign({ year: 'numeric' }, tzOpt())) : '');
  function occHtml(o, T, day) {
    const when = (d) => (day ? dayY(d) + ' ' : '') + T(d);
    const what = o.kind === 'planet' ? o.name : `${o.name}${o.extended ? '' : ` (mag ${o.mag.toFixed(1)})`}`;
    return `<li data-go="event" data-name="Moon" data-at="${o.start.getTime()}" style="cursor:pointer"><b>Moon ${o.extended ? 'passes over' : 'covers'} ${esc(what)}</b>: ` +
      (o.extended ? `${when(o.start)} to ${T(o.end)}` : `disappears ${when(o.start)}${o.startAlt < 0 ? ' (below the horizon)' : ''}, reappears ${T(o.end)}${o.endAlt < 0 ? ' (below the horizon)' : ''}`) +
      `, Moon ${Math.round(Math.max(o.moonAlt, 0))}° up in the ${compass(o.moonAz)}${o.graze ? '; close to the Moon\'s edge, so it may only graze it' : ''}${o.sunAlt > 0 ? ' (in daylight: use a telescope)' : ''}${goMark}</li>`;
  }
  function lunarHtml(e, T, day) {
    const when = (d) => (day ? dayY(d) + ' ' : '') + T(d), pk = e.peak.getTime();
    const tot = e.sdTotal ? `, total ${T(new Date(pk - e.sdTotal * 60e3))}–${T(new Date(pk + e.sdTotal * 60e3))}` : '';
    return `<li data-go="event" data-name="Moon" data-at="${pk}" style="cursor:pointer"><b>${e.kind === 'total' ? 'Total' : e.kind === 'partial' ? 'Partial' : 'Penumbral'} lunar eclipse</b>${e.kind === 'penumbral' ? ' (a subtle shading)' : ''}: ` +
      `${e.sdPartial ? `partial from ${when(e.start)}${tot}, ends ${T(e.end)}` : `from ${when(e.start)} to ${T(e.end)}`}, deepest ${T(e.peak)} with the Moon ${Math.round(e.moonAlt)}° up${e.moonAlt < 0 ? ' (below the horizon then; part of it can be seen)' : ''}${goMark}</li>`;
  }
  function solarHtml(e, T) {
    return `<li><b>${e.kind === 'total' ? 'Total' : e.kind === 'annular' ? 'Annular' : 'Partial'} solar eclipse here</b>: ${dayY(e.start)} ${T(e.start)} to ${T(e.end)}, deepest ${T(e.peak)} with ${Math.round(e.obscuration * 100)}% of the Sun covered (Sun ${Math.round(e.sunAlt)}° up). Never look at the Sun without a proper solar filter.</li>`;
  }
  const evCache = new Map();
  // Events during a night (from–to, ms) at a place; with ahead, also the next eclipses and occultations seen from there.
  function eventsNightHtml(lat, lon, from, to, T, ahead, day) {
    if (!evOK || !S.events || !(to > from)) return '';
    const key = [lat.toFixed(1), lon.toFixed(1), Math.round(from / 3600e3), Math.round(to / 3600e3), ahead ? 1 : 0, day ? day[0] : 0].join();
    if (evCache.has(key)) return evCache.get(key);
    let night = [];
    try {
      night = Events.occultations(lat, lon, from, to, occList()).filter(occSeen).map((o) => occHtml(o, T, false));
      for (const e of Events.lunarEclipses(lat, lon, from - 864e5, 0.01)) if (e.peak >= from && e.peak <= to && e.visible) night.push(lunarHtml(e, T, false));
      // a planned day: a solar eclipse during that day too (the trip of a lifetime)
      if (day) for (const e of Events.solarEclipses(lat, lon, day[0], 0.01)) if (e.peak >= day[0] && e.peak <= day[1]) night.unshift(solarHtml(e, T));
    } catch (e) { /* skip */ }
    let h = '';
    if (night.length) h += `<p>${day ? 'This day and night' : 'This night'}:</p><ul class="vis">` + night.join('') + '</ul>';
    if (ahead) {
      try {
        const occ = Events.occultations(lat, lon, to, to + 60 * 864e5, occList()).filter(occSeen).slice(0, 3);
        const lun = Events.lunarEclipses(lat, lon, to, 3).filter((e) => e.visible && e.kind !== 'penumbral').slice(0, 2);
        const sol = Events.solarEclipses(lat, lon, to, 5).slice(0, 1);
        const items = occ.map((o) => ({ t: o.start, h: occHtml(o, T, true) })).concat(lun.map((e) => ({ t: e.start, h: lunarHtml(e, T, true) })), sol.map((e) => ({ t: e.start, h: solarHtml(e, T) })));
        items.sort((a, b) => a.t - b.t);
        if (items.length) h += '<p>Coming up from here:</p><ul class="vis">' + items.map((x) => x.h).join('') + '</ul>';
      } catch (e) { /* skip */ }
    }
    if (h) h = '<h3>Eclipses and occultations</h3>' + h;
    evCache.set(key, h);
    return h;
  }
  // Info box text for a shower's radiant
  function meteorText(x) {
    const sh = x.sh, d = now(), L = loc(), mon = (md) => new Date(Date.UTC(2001, md[0] - 1, md[1])).toLocaleDateString([], { day: 'numeric', month: 'short', timeZone: 'UTC' });
    let h = `<br>Meteor shower radiant: active ${mon(sh.from)} to ${mon(sh.to)}, ${peakWhen(x, d)} (ZHR ${sh.zhr} at its peak, ${Math.round(x.zhr) || 'under 1'} now)` +
      `<br>Meteors hit the air at ${sh.v} km/s${sh.v >= 60 ? ', fast with many trains' : sh.v <= 25 ? ', slow and graceful' : ''}. Parent: ${esc(sh.parent)}`;
    if (L && eff && M) {
      const a = Sky.enuToAzAlt(Sky.mulMV(M, x.v)), hr = Meteors.hourlyRate(x.zhr, a.alt, eff.nelm, sh.r);
      h += `<br>${a.alt > 0 ? `About <b>${hr >= 1 ? Math.round(hr) : 'under 1'}</b> an hour from here now (faintest stars ${eff.nelm.toFixed(1)})` : 'Radiant below the horizon now'}`;
    }
    return h + '<br><span class="small">Meteors appear anywhere in the sky; trace their trails back and they meet here. Data: International Meteor Organization.</span>';
  }

  function recompute(force) {
    const L = loc();
    if (!L) { M = null; draw(); renderStatus(); return; }
    const d = now();
    if (!force && Date.now() - lastCalc < 2000) return;
    lastCalc = Date.now();
    M = Sky.eqjToEnu(d, L.lat, L.lon, L.alt);
    bodies = Sky.solarSystem(d, L.lat, L.lon, L.alt);
    try { updateComets(d); } catch (e) { cometViews = []; }
    try { updateAsteroids(d); } catch (e) { astViews = []; }
    try { updateSats(); } catch (e) { satNow = []; }
    try { updateMeteors(d); } catch (e) { metNow = []; }
    const est = Sky.estimateBortle(L.lat, L.lon, SKYDATA.cities);
    site = S.bortleManual && !planView ? { manual: true, bortle: +S.bortleValue, sqm: Sky.bortleToSqm(+S.bortleValue), est } : Object.assign({ manual: false, est }, est);
    const moon = bodies.find((b) => b.kind === 'moon'), sun = bodies.find((b) => b.kind === 'sun');
    eff = Sky.effectiveSky(site.sqm, sun.alt, moon);
    updateMilkyWay(eff.sqm);
    try { decl = wmmDeclination(L.lat, L.lon, (L.alt || 0) / 1000, decimalYear(d)).declination; } catch (e) { decl = 0; }
    const key = `${L.lat.toFixed(2)},${L.lon.toFixed(2)},${Math.floor(d.getTime() / 900e3)}`;
    if (key !== tnKey) { tnKey = key; try { tn = Sky.tonight(d, L.lat, L.lon, L.alt); } catch (e) { tn = null; } }
    renderStatus();
    if ($('infoSheet').classList.contains('open')) renderInfo();
    if ($('bortleSheet').classList.contains('open')) renderBortle();
    dirty = true;
  }
  setInterval(() => recompute(false), 5000);

  // ---------- view / camera ----------
  const VIEW_AZ = { N: 0, E: 90, S: 180, W: 270 };
  let pan = { az: 0, alt: 0 }, orientCam = null, sensorOk = false, lastSensorAt = 0, dirty = true;
  const canvas = $('sky'), ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(innerWidth * DPR); H = Math.round(innerHeight * DPR);
    canvas.width = W; canvas.height = H; dirty = true;
  }
  addEventListener('resize', resize); resize();

  const MIN_FOV = 2;
  const scale = () => Math.min(W, H) / Sky.fovUnits(S.fov);  // px per stereographic unit
  function camera() {
    if (S.view === 'follow') return orientCam;
    // Fixed views: put the horizon ~78% of the way down the screen, then apply any drag.
    const yH = -(0.28 * H) / scale();
    const baseAlt = -2 * Math.atan(yH / 2) * R2D;
    return Sky.cameraLookAt(wrap360(VIEW_AZ[S.view] + pan.az), clamp(baseAlt + pan.alt, -10, 90));
  }

  // ---------- your own horizon (2.34): trees, roofs and hills, saved per place ----------
  // Each saved horizon: {id, name, lat, lon, pts: [[az, alt], …], at}. The one within half a kilometre of where you are
  // (or of a planned place) hides what is behind it on the sky and counts in Tonight, rise and set times and the plans.
  const HZ_KEY = 'astrotraveller.horizons', HZ_NEAR_KM = 0.5;
  let horizons = (() => { const a = safeParse(localStorage.getItem(HZ_KEY)); return Array.isArray(a) ? a.filter((r) => r && Array.isArray(r.pts)) : []; })();
  let hzEdit = null; // while marking a horizon on the sky: {rec, pts, hist, hz, shots, pano, panoPx, panoNew}
  let hzCam = null, camFovPrev = null; // the camera behind the sky while marking: {video, stream, hist, lastShot}
  const hzCache = new Map();
  const hzOf = (r) => { const k = r.id + '@' + r.at; let h = hzCache.get(k); if (!h) { h = Sky.makeHorizon(r.pts); hzCache.set(k, h); } return h; };
  // the saved horizon nearest a place, if one is within half a kilometre
  function horizonRecAt(L) {
    if (!L || !isFinite(L.lat) || !isFinite(L.lon)) return null;
    let best = null, bd = HZ_NEAR_KM;
    for (const r of horizons) { const d = Sky.distKm(L.lat, L.lon, r.lat, r.lon); if (d <= bd) { bd = d; best = r; } }
    return best;
  }
  // the horizon in use at a place: null for an open (flat) horizon or with the switch off
  function horizonAt(L) { if (!S.hzOn) return null; const r = horizonRecAt(L); return r && r.pts.length ? hzOf(r) : null; }
  const hzKeyAt = (L) => { const r = S.hzOn && horizonRecAt(L); return r ? r.id + '@' + r.at : ''; };
  // the skyline as ENU points every half degree, for drawing
  // 360° photo of each horizon (2.35), kept on the phone in IndexedDB as a 1800×450 picture
  const HZ_DB = 'astrotraveller-horizons';
  function hzDb() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in window)) { rej(new Error('no IndexedDB')); return; }
      const r = indexedDB.open(HZ_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pano');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function hzPanoIo(mode, fn) {
    const db = await hzDb();
    return new Promise((res, rej) => { const tx = db.transaction('pano', mode), out = fn(tx.objectStore('pano')); tx.oncomplete = () => res(out && out.result); tx.onerror = () => rej(tx.error); });
  }
  async function hzPanoLoad(id) {
    const blob = await hzPanoIo('readonly', (st) => st.get(id)); if (!blob) return null;
    const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = Sky.PANO.w; c.height = Sky.PANO.h;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height).data;
  }
  function hzPanoBlob(px) {
    const c = document.createElement('canvas'); c.width = Sky.PANO.w; c.height = Sky.PANO.h;
    c.getContext('2d').putImageData(new ImageData(px, c.width, c.height), 0, 0);
    // WebP keeps the transparent (no photo) parts; browsers without it give PNG
    return new Promise((res) => c.toBlob((b) => res(b), 'image/webp', 0.86));
  }
  let panoShown = { key: '', px: null, loading: '' };
  // the photo of a horizon, once loaded (null until then, and for one without a photo)
  function panoFor(r) {
    if (!r || !r.pano) return null;
    const key = r.id + '@' + r.at;
    if (panoShown.key === key) return panoShown.px;
    if (panoShown.loading !== key) {
      panoShown.loading = key;
      hzPanoLoad(r.id).then((px) => { panoShown = { key, px, loading: '' }; dirty = true; }).catch(() => { panoShown = { key, px: null, loading: '' }; });
    }
    return null;
  }
  const hzLine = (hz) => hz.line || (hz.line = Array.from({ length: Sky.HZ_N + 1 }, (_, i) => Sky.azAltToEnu(i * Sky.HZ_STEP, hz.alt[i % Sky.HZ_N])));

  // ---------- rendering ----------
  const mwCanvas = document.createElement('canvas'), mwCtx = mwCanvas.getContext('2d');
  const groundCanvas = document.createElement('canvas'), gCtx = groundCanvas.getContext('2d');
  let hits = [];
  let STEP = 5; // device px per Milky Way / ground sample (3 while marking a horizon on its photo)

  // How bright the sky is on a horizon photo (the top few degrees of what it covers), cached on the pixels
  function panoSkyL(px) {
    if (px.skyL) return px.skyL;
    const { w, h } = Sky.PANO, L = [];
    for (let i = 0; i < w; i += 6) { let j = 0; while (j < h && !px[(j * w + i) * 4 + 3]) j++; for (let k = j; k < Math.min(h, j + 15); k += 3) { const o = (k * w + i) * 4; L.push(0.3 * px[o] + 0.55 * px[o + 1] + 0.15 * px[o + 2]); } }
    L.sort((a, b) => a - b);
    return (px.skyL = L.length ? L[Math.floor(L.length * 0.75)] : 200);
  }
  // dusk: 0 shows the daylight photo as it is; 1 turns it into a night view: trees, roofs and hills as dark
  // silhouettes, and the sky seen through gaps (between palm fronds) left clear so the stars show through
  function drawRaster(cam, k, hz, pano, dusk) {
    const skyL = pano && dusk > 0 ? panoSkyL(pano) : 0;
    const w = Math.ceil(W / STEP) + 1, h = Math.ceil(H / STEP) + 1;
    if (mwCanvas.width !== w || mwCanvas.height !== h) { mwCanvas.width = groundCanvas.width = w; mwCanvas.height = groundCanvas.height = h; }
    const mwImg = mwCtx.createImageData(w, h), gImg = gCtx.createImageData(w, h);
    const md = mwImg.data, gd = gImg.data, cx = W / 2, cy = H / 2;
    const showMW = S.layers.milkyway && M, mwFloor = 0.07; // ghost outline when washed out
    const night = S.night;
    for (let j = 0; j < h; j++) {
      const y = (cy - j * STEP) / k;
      for (let i = 0; i < w; i++) {
        const x = (i * STEP - cx) / k;
        const v = Sky.unproject(x, y, cam), o = (j * w + i) * 4;
        if (pano && (hzEdit || v[2] < 0 || (hz && v[2] < hz.sinAt(v)))) { // your horizon's 360° photo
          const po = Sky.panoAt(v);
          if (po >= 0 && pano[po + 3]) {
            if (!dusk) { gd[o] = pano[po]; gd[o + 1] = pano[po + 1]; gd[o + 2] = pano[po + 2]; gd[o + 3] = hzEdit ? 225 : 255; continue; }
            const L = 0.3 * pano[po] + 0.55 * pano[po + 1] + 0.15 * pano[po + 2], skyish = v[2] >= 0 && L > 0.62 * skyL;
            if (skyish && dusk >= 1) continue; // a gap in the trees: the night sky shows through
            const sv = 17 + L * 0.07, m = 1 - dusk; // silhouette: dark slate, a little lighter than the night sky, with a trace of the shapes
            gd[o] = pano[po] * m + sv * dusk; gd[o + 1] = pano[po + 1] * m + (sv + 3) * dusk; gd[o + 2] = pano[po + 2] * m + (sv + 10) * dusk;
            gd[o + 3] = skyish ? 255 * m : 255; continue;
          }
        }
        if (v[2] < 0) { // ground
          gd[o] = 8; gd[o + 1] = 10; gd[o + 2] = 14; gd[o + 3] = 255; continue;
        }
        if (hz && v[2] < hz.sinAt(v)) { // behind your trees, roofs and hills: hidden, with a faint hint of what is there
          gd[o] = 16; gd[o + 1] = 19; gd[o + 2] = 26; gd[o + 3] = hzEdit ? 200 : 232; continue;
        }
        if (!showMW) continue;
        const e = Sky.mulMtV(M, v);
        let ra = Math.atan2(e[1], e[0]) * R2D; if (ra < 0) ra += 360;
        const dec = Math.asin(clamp(e[2], -1, 1)) * R2D;
        const fx = ra * 2 - 0.5, fy = (90 - dec) * 2 - 0.5;
        const x0 = Math.floor(fx), y0 = clamp(Math.floor(fy), 0, MW.h - 2), tx = fx - x0, ty = clamp(fy - y0, 0, 1);
        const xa = (x0 + MW.w) % MW.w, xb = (x0 + 1) % MW.w, B = MW.bright;
        let b = (B[y0 * MW.w + xa] * (1 - tx) + B[y0 * MW.w + xb] * tx) * (1 - ty) +
                (B[(y0 + 1) * MW.w + xa] * (1 - tx) + B[(y0 + 1) * MW.w + xb] * tx) * ty;
        if (b < mwFloor && MW.g[clamp(Math.round(fy), 0, MW.h - 1) * MW.w + ((Math.round(fx) + MW.w) % MW.w)] > 0) b = Math.max(b, mwFloor * 0.6);
        if (b <= 0.004) continue;
        b *= clamp(v[2] / 0.25, 0.25, 1); // atmospheric extinction near the horizon
        md[o] = night ? 255 : 190; md[o + 1] = 205; md[o + 2] = 255; md[o + 3] = Math.round(clamp(b, 0, 1) * 185);
      }
    }
    mwCtx.putImageData(mwImg, 0, 0); gCtx.putImageData(gImg, 0, 0);
  }

  function skyColour() {
    const sun = bodies.find((b) => b.kind === 'sun');
    if (!sun) return '#000';
    const h = sun.alt;
    if (h > -4) return '#26344d';
    if (h > -10) return '#111a2c';
    if (h > -16) return '#070b15';
    return '#000';
  }

  function draw() {
    dirty = false;
    const cam = camera();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (hzCam) ctx.clearRect(0, 0, W, H); // the camera's picture shows through
    else { ctx.fillStyle = skyColour(); ctx.fillRect(0, 0, W, H); }
    hits = [];
    if (!cam || !M) { renderHint(); return; }
    const k = scale(), cx = W / 2, cy = H / 2;
    lastView = { cam, k };
    const P = (v) => { const p = Sky.project(v, cam); return p ? { x: cx + p.x * k, y: cy - p.y * k, z: p.z } : null; };
    const onScreen = (p, m) => p && p.x > -m && p.x < W + m && p.y > -m && p.y < H + m;
    const enu = (v) => Sky.mulMV(M, v);
    const fs = (px) => Math.round(px * DPR) + 'px system-ui, sans-serif';

    const hzNow = hzEdit ? hzEdit.hz : horizonAt(loc());
    const panoNow = hzEdit ? hzEdit.panoPx : S.hzOn ? panoFor(horizonRecAt(loc())) : null;
    if (hzCam) hzCamFit();
    const sunB = bodies.find((b) => b.kind === 'sun');
    STEP = hzEdit && panoNow ? 3 : 5;
    if (hzCam) { if (mwCanvas.width) { mwCtx.clearRect(0, 0, mwCanvas.width, mwCanvas.height); gCtx.clearRect(0, 0, groundCanvas.width, groundCanvas.height); } }
    else drawRaster(cam, k, hzNow, panoNow, hzEdit || !sunB ? 0 : clamp((-2 - sunB.alt) / 8, 0, 1));
    ctx.imageSmoothingEnabled = true;
    if (S.layers.milkyway) ctx.drawImage(mwCanvas, 0, 0, mwCanvas.width * STEP, mwCanvas.height * STEP);

    // altitude grid
    if (S.layers.grid) {
      ctx.strokeStyle = 'rgba(120,140,180,0.22)'; ctx.lineWidth = DPR;
      for (const alt of [15, 30, 45, 60, 75]) polyline(Array.from({ length: 121 }, (_, i) => Sky.azAltToEnu(i * 3, alt)), cam, k);
      for (let az = 0; az < 360; az += 30) polyline(Array.from({ length: 31 }, (_, i) => Sky.azAltToEnu(az, i * 3)), cam, k);
    }

    // constellation lines
    if (S.layers.constLines) {
      ctx.strokeStyle = 'rgba(110,140,200,0.38)'; ctx.lineWidth = 1.1 * DPR;
      for (const segs of constLines) for (const seg of segs) polyline(seg.map(enu), cam, k, true);
    }
    // the tapped constellation stands out, even with the lines layer off
    const pci = pickedCon ? constAbbr.indexOf(pickedCon) : -1;
    if (pci >= 0) {
      ctx.strokeStyle = 'rgba(255,224,102,0.85)'; ctx.lineWidth = 2.2 * DPR;
      for (const seg of constLines[pci]) polyline(seg.map(enu), cam, k, false);
    }

    // stars
    const nelm = eff ? eff.nelm : 6;
    // Zoomed in (telescope framing) show every star in the catalogue: the scope sees far more than the eye.
    const limit = S.limitStars && S.fov >= 15 ? Math.min(nelm, 6.0) : 6.0;
    if (S.layers.stars) {
      for (let i = 0; i < NSTAR; i++) {
        const m = starMag[i]; if (m > limit) break; // sorted by magnitude
        const v = enu([starVec[i * 3], starVec[i * 3 + 1], starVec[i * 3 + 2]]);
        if (v[2] < -0.005) continue;
        const p = P(v); if (!onScreen(p, 10)) continue;
        const named = starName.has(i); // named stars stay easy to see and tap even near the sky's limit
        const r = clamp(0.55 + (limit - m) * 0.5, named ? 1.3 : 0.5, 4.2) * DPR * (S.fov < 60 ? 1.2 : 1);
        const a = clamp(0.35 + (limit - m) * 0.35, named ? 0.7 : 0.35, 1);
        ctx.fillStyle = `rgba(${starCol[i]},${a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI); ctx.fill();
        if (m < 2.6 || starName.has(i)) hits.push({ x: p.x, y: p.y, r: 32 * DPR, kind: 'star', name: starName.get(i) || 'Star', mag: m, v });
        if (S.layers.starNames && named && m < (S.fov > 100 ? 1.6 : S.fov > 50 ? 2.4 : 9)) {
          const nm = starName.get(i), lx = p.x + r + 4 * DPR, ly = p.y - r - 2 * DPR;
          softLabel(nm, lx, ly, 'rgba(200,210,230,0.75)', fs(11), 5 - m);
          // tapping the name works too
          const w = nm.length * 6.5 * DPR;
          hits.push({ x: lx + w / 2, y: ly - 5 * DPR, r: Math.max(w / 2 + 4 * DPR, 18 * DPR), kind: 'star', name: nm, mag: m, v });
        }
      }
    }

    // celestial poles: the points the sky turns around. In east-north-up they sit due north/south at the latitude's height.
    const Lp = loc();
    if (S.layers.stars && Lp) {
      const cl = Math.cos(Lp.lat * D2R), sl = Math.sin(Lp.lat * D2R);
      for (const [v, nm, short] of [[[0, cl, sl], 'North celestial pole', 'NCP'], [[0, -cl, -sl], 'South celestial pole', 'SCP']]) {
        if (v[2] < -0.005) continue;
        const p = P(v); if (!onScreen(p, 10)) continue;
        const s = 7 * DPR;
        ctx.strokeStyle = 'rgba(150,190,255,0.7)'; ctx.lineWidth = 1.2 * DPR;
        ctx.beginPath(); ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y); ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x, p.y + s); ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.6, 0, 2 * Math.PI); ctx.stroke();
        softLabel(short, p.x + s + 3 * DPR, p.y + s + 8 * DPR, 'rgba(150,190,255,0.8)', fs(10), 4);
        hits.push({ x: p.x, y: p.y, r: 30 * DPR, kind: 'pole', name: nm, v });
        // its label sits below-right, away from Polaris's name, so tapping "NCP" always gets the pole
        hits.push({ x: p.x + s + 13 * DPR, y: p.y + s + 4 * DPR, r: 16 * DPR, kind: 'pole', name: nm, v, exact: true });
      }
    }

    // constellation names
    if (S.layers.constNames) {
      for (const c of constNames) {
        if (S.fov > 100 && c.rank > 1) continue;
        const v = enu(c.v); if (v[2] < 0.03) continue;
        const p = P(v); if (!onScreen(p, 0)) continue;
        softLabel(c.name.toUpperCase(), p.x, p.y, 'rgba(120,150,210,0.6)', fs(10), 1 - c.rank * 0.1, 'center');
        hits.push({ x: p.x, y: p.y - 4 * DPR, r: Math.max(26, c.name.length * 4.5) * DPR, kind: 'con', name: c.name, ab: c.ab, v });
      }
    }

    // showpiece deep-sky objects
    if (S.layers.dso && eff) {
      for (const o of dsos) {
        const v = enu(o.v); if (v[2] < 0.02) continue;
        const p = P(v); if (!onScreen(p, 20)) continue;
        const visible = eff.bortle <= o.need;
        ctx.strokeStyle = visible ? 'rgba(150,220,180,0.85)' : 'rgba(150,220,180,0.3)';
        ctx.lineWidth = 1.2 * DPR; ctx.setLineDash(visible ? [] : [3 * DPR, 3 * DPR]);
        // True apparent size and position angle once zoomed in far enough, else a small marker
        const rx = o.maj / 2 * D2R * k, ry = o.min / 2 * D2R * k;
        let rot = 0.5, ex = 7 * DPR, ey = 4.5 * DPR;
        const ax = rx > ex ? localAxes(o.v, P) : null;
        if (ax) { rot = paAngle(ax, o.pa); ex = rx; ey = ry; }
        ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(ex, 2), Math.max(ey, 2), rot, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
        softLabel(o.name, p.x + 10 * DPR, p.y + 4 * DPR, visible ? 'rgba(150,220,180,0.9)' : 'rgba(150,220,180,0.4)', fs(11), visible ? 6 : 2);
        hits.push({ x: p.x, y: p.y, r: 24 * DPR, kind: 'dso', name: o.name, visible, need: o.need, maj: o.maj, min: o.min, pa: o.pa, v });
      }
    }

    // imaging targets: survey pictures and true-size outlines
    // Only once a telescope is chosen or you zoom in, to keep the wide view uncluttered
    if (S.layers.targets && (S.scope || S.fov <= 40)) drawTargets(P, onScreen, enu, k, fs);

    // planets and Moon
    for (const b of bodies) {
      if (b.kind === 'sun') continue;
      if (b.kind === 'planet' && !S.layers.planets) continue;
      if (b.kind === 'moon' && !S.layers.moon) continue;
      if (b.alt < -0.5) continue;
      const v = Sky.azAltToEnu(b.az, b.alt), p = P(v); if (!onScreen(p, 30)) continue;
      if (b.kind === 'moon') drawMoon(p, b, cam, k);
      else {
        const seen = b.mag <= nelm;
        const r = clamp(2.2 + (1.5 - b.mag) * 0.9, 2.2, 6) * DPR;
        ctx.fillStyle = seen ? '#ffd88a' : 'rgba(255,216,138,0.45)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = 'rgba(255,207,110,0.55)'; ctx.lineWidth = 1.2 * DPR;
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 5 * DPR, 0, 2 * Math.PI); ctx.stroke();
        softLabel(b.name, p.x + r + 7 * DPR, p.y + 4 * DPR, seen ? '#ffcf6e' : 'rgba(255,207,110,0.55)', 'bold ' + fs(13), 9);
      }
      hits.push({ x: p.x, y: p.y, r: 28 * DPR, kind: b.kind, name: b.name, mag: b.mag, body: b, v });
    }

    // comets: a fuzzy head with its tail pointing away from the Sun
    if (S.layers.comets !== false) {
      const lim = S.scope || S.fov <= 40 ? 12.5 : 10;
      for (const cv of cometViews) {
        if (cv.mag === null || cv.mag > lim) continue;
        const v = enu(cv.v); if (v[2] < -0.005) continue;
        const p = P(v); if (!onScreen(p, 40)) continue;
        const pt = P(enu(cv.tail));
        let dx = 0, dy = -1;
        if (pt) { const L = Math.hypot(pt.x - p.x, pt.y - p.y); if (L > 1e-6) { dx = (pt.x - p.x) / L; dy = (pt.y - p.y) / L; } }
        const len = clamp((13 - cv.mag) * 6, 14, 80) * DPR, hw = clamp((13 - cv.mag) * 0.9, 2.5, 7) * DPR;
        const g = ctx.createLinearGradient(p.x, p.y, p.x + dx * len, p.y + dy * len);
        g.addColorStop(0, 'rgba(160,235,255,0.75)'); g.addColorStop(1, 'rgba(160,235,255,0)');
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(p.x - dy * hw, p.y + dx * hw); ctx.lineTo(p.x + dx * len - dy * hw * 2.2, p.y + dy * len + dx * hw * 2.2);
        ctx.lineTo(p.x + dx * len + dy * hw * 2.2, p.y + dy * len - dx * hw * 2.2); ctx.lineTo(p.x + dy * hw, p.y - dx * hw); ctx.closePath(); ctx.fill();
        const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, hw * 1.6);
        rg.addColorStop(0, 'rgba(230,250,255,1)'); rg.addColorStop(1, 'rgba(160,235,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(p.x, p.y, hw * 1.6, 0, 2 * Math.PI); ctx.fill();
        softLabel(`☄ ${cv.short}`, p.x - dx * 10 * DPR + 8 * DPR, p.y - dy * 10 * DPR + 4 * DPR, '#a8ecff', 'bold ' + fs(12), 8);
        hits.push({ x: p.x, y: p.y, r: 26 * DPR, kind: 'comet', name: cv.name, comet: cv, v, exact: true });
      }
    }

    // minor planets: small orange points; names on the bright ones (all of them once zoomed in or with a telescope)
    if (S.tfilt.cat.ast !== false) {
      const zoomed = S.scope || S.fov <= 40;
      for (const av of astViews) {
        if (!astShown(av) && !(selected && selected.name === av.name)) continue;
        const v = enu(av.v); if (v[2] < -0.005) continue;
        const p = P(v); if (!onScreen(p, 30)) continue;
        const r = clamp(1.6 + (11 - av.mag) * 0.35, 1.6, 3.6) * DPR, dwarf = av.a.kind === 'dwarf';
        ctx.fillStyle = 'rgba(255,176,112,0.95)'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = 'rgba(255,176,112,0.55)'; ctx.lineWidth = 1 * DPR;
        ctx.beginPath(); ctx.moveTo(p.x, p.y - r - 5 * DPR); ctx.lineTo(p.x + r + 5 * DPR, p.y); ctx.lineTo(p.x, p.y + r + 5 * DPR); ctx.lineTo(p.x - r - 5 * DPR, p.y); ctx.closePath(); ctx.stroke();
        if (zoomed || dwarf || av.mag <= 9) softLabel(av.short, p.x + r + 7 * DPR, p.y + 4 * DPR, 'rgba(255,190,130,0.9)', (dwarf ? 'bold ' : '') + fs(11), dwarf ? 7 : 4);
        hits.push({ x: p.x, y: p.y, r: 24 * DPR, kind: 'asteroid', name: av.name, asteroid: av, v, exact: true });
      }
    }

    // double stars (two touching dots, teal) and variable stars (a ring, pink), once zoomed in or with a telescope
    if ((S.scope || S.fov <= 40) && (dblList.length || varList.length)) {
      const named = S.fov <= 15, tiny = S.fov <= 8;
      for (const x of dblList) {
        const sel = selected && selected.name === x.name;
        if (!dblShown(x) && !sel) continue;
        const v = enu(x.v); if (v[2] < -0.005) continue;
        const p = P(v); if (!onScreen(p, 20)) continue;
        ctx.strokeStyle = 'rgba(120,225,225,0.8)'; ctx.lineWidth = 1.1 * DPR;
        ctx.beginPath(); ctx.arc(p.x - 2.5 * DPR, p.y, 3 * DPR, 0, 2 * Math.PI); ctx.moveTo(p.x + 6.5 * DPR, p.y); ctx.arc(p.x + 4.5 * DPR, p.y, 2 * DPR, 0, 2 * Math.PI); ctx.stroke();
        if ((named && (tiny || !/^HIP/.test(x.name))) || x.show) softLabel(x.name, p.x + 9 * DPR, p.y + 4 * DPR, 'rgba(140,230,230,0.85)', fs(10), x.show ? 4 : 1);
        hits.push({ x: p.x, y: p.y, r: 18 * DPR, kind: 'double', name: x.name, dbl: x, v, exact: true });
      }
      const t = now().getTime();
      for (const x of varList) {
        if (!varShown(x) && !(selected && selected.name === x.name)) continue;
        const v = enu(x.v); if (v[2] < -0.005) continue;
        const p = P(v); if (!onScreen(p, 20)) continue;
        ctx.strokeStyle = 'rgba(255,140,200,0.8)'; ctx.lineWidth = 1.1 * DPR; ctx.setLineDash([2 * DPR, 2 * DPR]);
        ctx.beginPath(); ctx.arc(p.x, p.y, 6 * DPR, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
        if ((named && (tiny || !/^HIP/.test(x.name))) || x.max <= 4) { const m = varMagNow(x, t); softLabel(`${x.name}${m !== null ? ' ~' + m.toFixed(1) : ''}`, p.x + 9 * DPR, p.y + 4 * DPR, 'rgba(255,160,210,0.85)', fs(10), x.max <= 4 ? 4 : 1); }
        hits.push({ x: p.x, y: p.y, r: 18 * DPR, kind: 'var', name: x.name, vstar: x, v, exact: true });
      }
    }

    // meteor shower radiants: a small starburst, named with its peak
    if (S.layers.meteors !== false) {
      for (const x of metNow) {
        const v = enu(x.v); if (v[2] < -0.02) continue;
        const p = P(v); if (!onScreen(p, 30)) continue;
        const strong = x.zhr >= 10, R = (strong ? 9 : 6) * DPR;
        ctx.strokeStyle = strong ? 'rgba(220,170,255,0.9)' : 'rgba(220,170,255,0.6)'; ctx.lineWidth = 1.3 * DPR;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.moveTo(p.x + Math.cos(a) * R * 0.45, p.y + Math.sin(a) * R * 0.45); ctx.lineTo(p.x + Math.cos(a) * R * (i % 2 ? 1 : 1.5), p.y + Math.sin(a) * R * (i % 2 ? 1 : 1.5)); }
        ctx.stroke();
        softLabel(`${x.sh.name} · ${peakWhen(x, now())}`, p.x + R + 6 * DPR, p.y + 4 * DPR, 'rgba(225,185,255,0.9)', (strong ? 'bold ' : '') + fs(11), strong ? 7 : 3);
        hits.push({ x: p.x, y: p.y, r: 24 * DPR, kind: 'meteor', name: x.sh.name, meteor: x, v, exact: true });
      }
    }

    // satellites in sunlight: green points (Starlink small and blue) with a short line showing where they're heading
    if (S.layers.sats) {
      for (const lk of satNow) {
        const p = P(lk.enu); if (!onScreen(p, 20)) continue;
        const star = lk.s.which === 'starlink', mg = lk.mag === null ? 6 : lk.mag;
        const r = (star ? 1.5 : clamp(2 + (3 - mg) * 0.6, 2, 4.5)) * DPR, col = star ? 'rgba(150,210,255,0.85)' : 'rgba(150,255,190,0.95)';
        if (lk.next) {
          const q = P(lk.next);
          if (q) { ctx.strokeStyle = 'rgba(150,255,190,0.45)'; ctx.lineWidth = 1.2 * DPR; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        }
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI); ctx.fill();
        if (!star || S.fov <= 25 || (selected && selected.sat === lk.s)) softLabel(satName(lk.s), p.x + r + 6 * DPR, p.y + 4 * DPR, star ? 'rgba(150,210,255,0.8)' : 'rgba(150,255,190,0.9)', (Sat.STATIONS.has(lk.s.id) ? 'bold ' : '') + fs(11), Sat.STATIONS.has(lk.s.id) ? 8 : 3);
        hits.push({ x: p.x, y: p.y, r: 22 * DPR, kind: 'sat', name: satName(lk.s), sat: lk.s, v: lk.enu, exact: true });
      }
    }

    placeLabels();

    // ground and horizon
    ctx.drawImage(groundCanvas, 0, 0, groundCanvas.width * STEP, groundCanvas.height * STEP);
    ctx.strokeStyle = 'rgba(160,170,190,0.5)'; ctx.lineWidth = 1.2 * DPR;
    polyline(Array.from({ length: 181 }, (_, i) => Sky.azAltToEnu(i * 2, 0)), cam, k);
    if (hzNow) {
      ctx.strokeStyle = hzEdit ? 'rgba(255,207,110,0.9)' : 'rgba(150,200,160,0.55)'; ctx.lineWidth = (hzEdit ? 2 : 1.4) * DPR;
      polyline(hzLine(hzNow), cam, k);
    }
    if (hzCam) drawHzGuide(P, cx, cy, fs);
    if (hzEdit) {
      ctx.fillStyle = '#ffcf6e'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = DPR;
      for (const q of hzEdit.pts) { const p = P(Sky.azAltToEnu(q[0], q[1])); if (!onScreen(p, 10) || p.z < 0) continue; ctx.beginPath(); ctx.arc(p.x, p.y, 6 * DPR, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
      if (S.view !== 'follow') { // the aiming cross for Mark centre
        ctx.strokeStyle = 'rgba(255,207,110,0.8)'; ctx.lineWidth = 1.2 * DPR; ctx.beginPath();
        ctx.moveTo(cx - 12 * DPR, cy); ctx.lineTo(cx + 12 * DPR, cy); ctx.moveTo(cx, cy - 12 * DPR); ctx.lineTo(cx, cy + 12 * DPR); ctx.stroke();
      }
    }
    if (S.layers.horizon) {
      ctx.textAlign = 'center';
      const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      pts.forEach((t, i) => {
        const p = P(Sky.azAltToEnu(i * 45, 0)); if (!onScreen(p, 0)) return;
        label(t, p.x, p.y + 20 * DPR, t.length === 1 ? '#ffcf6e' : 'rgba(200,200,210,0.75)', 'bold ' + fs(t.length === 1 ? 18 : 13));
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 5 * DPR); ctx.lineTo(p.x, p.y + 3 * DPR); ctx.stroke();
      });
      ctx.textAlign = 'left';
    }

    drawScopeFrame(cam, k);
    drawSelected(P, onScreen, enu, k, cx, cy, fs);

    // follow mode reticle and readout
    if (S.view === 'follow') {
      ctx.strokeStyle = 'rgba(255,207,110,0.6)'; ctx.lineWidth = 1.2 * DPR;
      ctx.beginPath(); ctx.arc(cx, cy, 14 * DPR, 0, 2 * Math.PI); ctx.stroke();
      const a = Sky.enuToAzAlt(cam.f);
      ctx.textAlign = 'center';
      label(`${compass(a.az)} ${Math.round(a.az)}°  ·  alt ${Math.round(a.alt)}°`, cx, cy + 36 * DPR, '#ffcf6e', fs(13));
      ctx.textAlign = 'left';
    }
    renderHint();
  }

  // Screen position of a J2000 direction and the screen vectors (px) for 1 degree north and 1 degree east.
  function localAxes(eqv, P) {
    const p = P(Sky.mulMV(M, eqv)); if (!p) return null;
    const nDir = Sky.norm([-eqv[0] * eqv[2], -eqv[1] * eqv[2], 1 - eqv[2] * eqv[2]]);
    const eDir = Sky.norm(Sky.cross([0, 0, 1], eqv));
    const off = (d) => { const q = P(Sky.mulMV(M, Sky.norm([eqv[0] + d[0] * 0.01, eqv[1] + d[1] * 0.01, eqv[2] + d[2] * 0.01]))); return q ? [(q.x - p.x) / (0.01 * R2D), (q.y - p.y) / (0.01 * R2D)] : null; };
    const n = off(nDir), e = off(eDir);
    return n && e ? { p, n, e } : null;
  }
  // Canvas angle of a position angle (deg, north through east)
  const paAngle = (ax, pa) => { const r = (pa || 0) * D2R; return Math.atan2(ax.n[1] * Math.cos(r) + ax.e[1] * Math.sin(r), ax.n[0] * Math.cos(r) + ax.e[0] * Math.sin(r)); };

  const pics = new Map(); // url -> Image
  function picture(url) {
    let im = pics.get(url);
    if (!im) { im = new Image(); im.decoding = 'async'; im.onload = () => { dirty = true; }; im.onerror = () => { im.failed = true; }; im.src = url; pics.set(url, im); }
    return im.complete && im.naturalWidth && !im.failed ? im : null;
  }
  function drawTargets(P, onScreen, enu, k, fs) {
    const showPics = S.layers.pictures && S.fov <= 40;
    for (const t of targets) {
      if (!Sky.targetShown(t, S.tfilt) && !(selected && selected.name === t.name)) continue;
      const v = enu(t.v); if (v[2] < 0.02) continue;
      const p = P(v); const rpx = t.maj / 2 * D2R * k; if (!onScreen(p, rpx + 20)) continue;
      const ax = localAxes(t.v, P); if (!ax) continue;
      const col = t.quasar ? '255,140,220' : '170,190,255';
      if (showPics) {
        const ti = Sky.targetImage(t, picPx(t)), im = picture(ti.url);
        if (im) {
          // Image: north up, east left, ti.fov degrees across. Map pixel (u, v) -> screen.
          const s = ti.fov / im.naturalWidth;
          ctx.save(); ctx.globalAlpha = 0.9; ctx.globalCompositeOperation = 'screen';
          ctx.setTransform(-ax.e[0] * s, -ax.e[1] * s, -ax.n[0] * s, -ax.n[1] * s,
            ax.p.x + (ax.e[0] + ax.n[0]) * ti.fov / 2, ax.p.y + (ax.e[1] + ax.n[1]) * ti.fov / 2);
          ctx.drawImage(im, 0, 0);
          ctx.restore();
        }
      }
      if (rpx > 6 * DPR) {
        ctx.strokeStyle = `rgba(${col},0.55)`; ctx.lineWidth = 1.1 * DPR; ctx.setLineDash([5 * DPR, 4 * DPR]);
        ctx.beginPath(); ctx.ellipse(p.x, p.y, rpx, Math.max(t.min / 2 * D2R * k, 2), paAngle(ax, t.pa), 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      }
      const dup = S.layers.dso && dsos.some((o) => Sky.dot(o.v, t.v) > Math.cos(0.3 * D2R));
      if (!dup && (t.maj >= 0.4 || S.fov <= 20)) softLabel(t.name, p.x + Math.max(rpx * 0.7, 8 * DPR), p.y - Math.max(rpx * 0.7, 8 * DPR), `rgba(${col},0.85)`, fs(11), 3 + Math.min(t.maj, 3));
      if (rpx <= 6 * DPR) { ctx.strokeStyle = `rgba(${col},0.55)`; ctx.lineWidth = 1.1 * DPR; ctx.beginPath(); ctx.arc(p.x, p.y, 3 * DPR, 0, 2 * Math.PI); ctx.stroke(); }
      hits.push({ x: p.x, y: p.y, r: Math.max(24 * DPR, Math.min(rpx, 80 * DPR)), kind: 'dso', target: true, name: t.name, type: t.type, maj: t.maj, min: t.min, pa: t.pa, v });
    }
  }

  // ---------- smart telescope frame ----------
  const allScopes = () => Sky.SCOPES.concat(S.rigs.map(Sky.rigScope));
  const currentScope = () => allScopes().find((x) => x.id === S.scope) || null;
  const dimsKey = (sc) => { if (!sc) return ''; const d = scopeDims(sc); return `${sc.id}${camWhich(sc)}${d.w.toFixed(3)}x${d.h.toFixed(3)}`; };
  const camWhich = (sc) => (S.scopeCam === 'wide' && sc.wide ? 'wide' : 'tele');
  const scopeTitle = (sc) => sc.name + (camWhich(sc) === 'wide' ? ' wide' : '');
  function scopeDims(sc) {
    const f = Sky.scopeFov(sc, camWhich(sc));
    const portrait = S.scopeOrient === 'auto' ? sc.portrait : S.scopeOrient === 'portrait';
    return portrait ? { w: f.short, h: f.long } : { w: f.long, h: f.short };
  }
  let lastFrameCentre = null, lastCoordText = '', lastPlan = null, lastPlanText = '';
  // Frame "up" before rotation: the zenith for an alt-az mount, the celestial pole for an equatorial one.
  const frameUp = () => (S.scopeMount === 'eq' && M ? Sky.mulMV(M, [0, 0, (loc() && loc().lat < 0) ? -1 : 1]) : null);
  function frameCoordText() {
    if (!lastFrameCentre || !M) return '';
    const e = Sky.mulMtV(M, lastFrameCentre), a = Sky.enuToAzAlt(lastFrameCentre);
    return `${Sky.fmtRaDec(Math.atan2(e[1], e[0]) * R2D, Math.asin(clamp(e[2], -1, 1)) * R2D)}  ·  Alt ${a.alt.toFixed(1)}° Az ${a.az.toFixed(1)}°`;
  }
  function frameTarget(cam) {
    if (S.frameLock && M) return Sky.mulMV(M, S.frameLock.v);
    return cam.f;
  }
  const OVERLAP = 0.15;
  const lockedObject = () => (S.frameLock && S.frameLock.maj ? S.frameLock : null);
  // Major-axis angle of the pinned object, clockwise from the frame's unrotated up, right now.
  function objectPhi(t) {
    const o = lockedObject(); if (!o || !M) return 0;
    const ev = o.v, nDir = Sky.norm([-ev[0] * ev[2], -ev[1] * ev[2], 1 - ev[2] * ev[2]]), eDir = Sky.norm(Sky.cross([0, 0, 1], ev));
    return Sky.majorAxisAngle(Sky.frameBasis(t, frameUp(), 0), Sky.mulMV(M, nDir), Sky.mulMV(M, eDir), o.pa);
  }
  function scopeLimit(sc) {
    if (S.mosaicMax === 'none') return null;
    if (S.mosaicMax && S.mosaicMax !== 'auto') return { kind: 'panels', n: +S.mosaicMax };
    return Sky.mosaicLimit(sc);
  }
  const limitText = (sc, d) => { const l = scopeLimit(sc); return !l ? 'no limit' : l.kind === 'size' ? `max ${(l.mult * d.w).toFixed(1)}°×${(l.mult * d.h).toFixed(1)}°` : `max ${l.n}×${l.n} panels`; };
  function currentPlan(sc, t) {
    const o = lockedObject(); if (!o) return null;
    const d = scopeDims(sc);
    const plan = Sky.mosaicPlan(d.w, d.h, o.maj, o.min, objectPhi(t) - (S.scopeRot || 0), OVERLAP);
    plan.ok = Sky.withinLimit(plan, scopeLimit(sc), d.w, d.h);
    return plan;
  }
  function drawScopeFrame(cam, k) {
    const sc = currentScope(); if (!sc) return;
    const d = scopeDims(sc), t = frameTarget(cam);
    const cx = W / 2, cy = H / 2;
    ctx.strokeStyle = 'rgba(255,120,120,0.9)'; ctx.lineWidth = 1.6 * DPR;
    const up = frameUp();
    const plan = S.mosaic ? currentPlan(sc, t) : null;
    if (plan && plan.nx * plan.ny > 1) {
      // mosaic: every panel, then the overall outline
      const basis = Sky.frameBasis(t, up, S.scopeRot), sx = d.w * (1 - OVERLAP), sy = d.h * (1 - OVERLAP);
      ctx.strokeStyle = plan.ok ? 'rgba(255,120,120,0.55)' : 'rgba(255,170,60,0.6)'; ctx.lineWidth = 1 * DPR;
      for (let i = 0; i < plan.nx; i++) for (let j = 0; j < plan.ny; j++) {
        const c = Sky.offsetCentre(t, basis, (i - (plan.nx - 1) / 2) * sx, (j - (plan.ny - 1) / 2) * sy);
        polyline(Sky.frameOutline(c, d.w, d.h, 6, up, S.scopeRot), cam, k);
      }
      ctx.strokeStyle = plan.ok ? 'rgba(255,120,120,0.95)' : 'rgba(255,170,60,0.95)'; ctx.lineWidth = 2 * DPR;
      polyline(Sky.frameOutline(t, plan.totalW, plan.totalH, 16, up, S.scopeRot), cam, k);
      ctx.strokeStyle = 'rgba(255,120,120,0.9)'; ctx.lineWidth = 1.6 * DPR;
    } else polyline(Sky.frameOutline(t, d.w, d.h, 12, up, S.scopeRot), cam, k);
    lastPlan = plan;
    updateSatWarn(sc, t, plan && plan.nx * plan.ny > 1 ? plan.totalW : d.w, plan && plan.nx * plan.ny > 1 ? plan.totalH : d.h);
    // small tick on the frame's top edge so the rotation is readable
    const fo = Sky.frameOutline(t, d.w, d.h, 2, up, S.scopeRot), top = Sky.project(fo[1], cam);
    if (top) { ctx.fillStyle = 'rgba(255,120,120,0.9)'; ctx.beginPath(); ctx.arc(cx + top.x * k, cy - top.y * k, 3 * DPR, 0, 2 * Math.PI); ctx.fill(); }
    lastFrameCentre = t;
    const ct = frameCoordText(); if (ct !== lastCoordText) { lastCoordText = ct; $('scopeCoord').textContent = ct; }
    const pt = planText(sc); if (pt !== lastPlanText) { lastPlanText = pt; $('scopeMosaic').innerHTML = pt; }
  }
  function planText(sc) {
    const o = lockedObject(); if (!o || !lastFrameCentre) return '';
    const d = scopeDims(sc), p = currentPlan(sc, lastFrameCentre);
    if (p.nx * p.ny === 1) return `${o.name} fits in one frame`;
    const s = `${S.mosaic ? 'Mosaic' : 'Needs a mosaic:'} ${p.nx}×${p.ny} (${p.totalW.toFixed(1)}°×${p.totalH.toFixed(1)}°, ${Math.round(OVERLAP * 100)}% overlap)`;
    return p.ok ? s + (scopeLimit(sc) ? ` · within ${sc.name}'s limit` : '') : `<span class="warn">${s} · bigger than ${sc.name}'s mosaic limit (${limitText(sc, d)}), you'll get part of it</span>`;
  }
  function renderScopeBar() {
    const sc = currentScope();
    $('scopeBar').hidden = !sc;
    if (!sc) { updateSatWarn(null); return; }
    const d = scopeDims(sc);
    $('scopeLbl').textContent = `${scopeTitle(sc)} ${d.w.toFixed(1)}°×${d.h.toFixed(1)}°` + (S.frameLock ? ` on ${S.frameLock.name}` : '') +
      (S.scopeRot ? ` · rot ${S.scopeRot > 0 ? '+' : ''}${S.scopeRot}°` : '') + (S.scopeMount === 'eq' ? ' · EQ' : '');
    $('scopeFree').hidden = !S.frameLock;
    if ($('scopeCoordsBtn')) $('scopeCoordsBtn').hidden = !S.mount;
    $('scopeBest').hidden = $('scopeMos').hidden = !lockedObject();
    $('scopeMos').classList.toggle('on', !!S.mosaic);
    $('scopeCoord').textContent = frameCoordText();
    lastPlanText = planText(sc); $('scopeMosaic').innerHTML = lastPlanText;
  }
  function zoomToFrame() {
    const sc = currentScope(); if (!sc) return;
    let d = scopeDims(sc);
    const p = S.mosaic && lastFrameCentre ? currentPlan(sc, lastFrameCentre) : null;
    if (p) d = { w: p.totalW, h: p.totalH };
    const big = Math.max(d.w, d.h); // rotation can turn either side upright
    S.fov = clamp(Math.max(big, big * innerWidth / innerHeight) * (p ? 1.6 : 3), MIN_FOV, 150);
    if (S.frameLock && M && S.view !== 'follow') {
      // point the fixed view at the locked target
      const a = Sky.enuToAzAlt(Sky.mulMV(M, S.frameLock.v));
      const yH = -(0.28 * H) / scale(), baseAlt = -2 * Math.atan(yH / 2) * R2D;
      pan.az = ((a.az - VIEW_AZ[S.view] + 540) % 360) - 180; pan.alt = a.alt - baseAlt;
    }
    save(); dirty = true;
  }
  // Turn the frame so the pinned object needs the fewest panels, and switch the mosaic on if it needs one.
  function bestFraming() {
    const sc = currentScope(), o = lockedObject(); if (!sc || !o || !M) return;
    const t = Sky.mulMV(M, o.v), d = scopeDims(sc);
    const portrait = d.h >= d.w;
    const bf = Sky.bestFraming(d.w, d.h, o.maj, o.min, objectPhi(t), portrait, OVERLAP);
    S.scopeRot = bf.rot; $('scopeRot').value = S.scopeRot; $('scopeRotLbl').textContent = S.scopeRot + '°';
    S.mosaic = bf.plan.nx * bf.plan.ny > 1;
    lastFrameCentre = t; save(); renderScopeBar(); zoomToFrame();
  }
  // How a deep-sky object fits the frame
  const fmtSize = (d) => (d >= 1 ? d.toFixed(1) + '°' : Math.round(d * 60) + '′');
  function fitText(o) {
    const sc = currentScope(); if (!sc || !o.maj) return '';
    const f = Sky.scopeFov(sc, camWhich(sc)), nm = scopeTitle(sc);
    if (o.maj <= f.long * 0.9 && o.min <= f.short * 0.9) return `<br>Fits in one ${nm} frame (${fmtSize(o.maj)}×${fmtSize(o.min)} vs ${f.long.toFixed(1)}°×${f.short.toFixed(1)}°)`;
    const nx = Math.ceil(o.maj / (f.long * 0.85)), ny = Math.ceil(o.min / (f.short * 0.85));
    const d = scopeDims(sc), lim = scopeLimit(sc);
    const fits = Sky.withinLimit(Sky.mosaicPlan(f.long, f.short, o.maj, o.min, 0, OVERLAP), lim, f.long, f.short);
    return `<br>Bigger than one ${nm} frame (${fmtSize(o.maj)}×${fmtSize(o.min)} vs ${f.long.toFixed(1)}°×${f.short.toFixed(1)}°): about a ${nx}×${ny} mosaic` +
      (fits ? '' : `<br><span class="warn">Too big for ${sc.name}'s mosaic limit (${limitText(sc, d)})</span>`);
  }

  function polyline(vs, cam, k, skipBelow) {
    const cx = W / 2, cy = H / 2;
    ctx.beginPath();
    let pen = false;
    for (const v of vs) {
      const p = Sky.project(v, cam);
      if (!p || p.z < -0.6 || (skipBelow && v[2] < 0)) { pen = false; continue; }
      const x = cx + p.x * k, y = cy - p.y * k;
      if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.stroke();
  }
  function label(t, x, y, colour, font) {
    ctx.font = font; ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(t, x + 1, y + 1); ctx.fillStyle = colour; ctx.fillText(t, x, y);
  }
  // Labels that may be dropped to avoid clutter: queued, then placed most important first.
  let labelQueue = [];
  const softLabel = (t, x, y, colour, font, prio, align) => labelQueue.push({ t, x, y, colour, font, prio, align: align || 'left' });
  function placeLabels() {
    const placed = [];
    labelQueue.sort((a, b) => b.prio - a.prio);
    for (const L of labelQueue) {
      ctx.font = L.font; ctx.textAlign = L.align;
      const w = ctx.measureText(L.t).width, hgt = parseInt(L.font.match(/(\d+)px/)[1], 10);
      const x0 = L.align === 'center' ? L.x - w / 2 : L.x, r = { x0, y0: L.y - hgt, x1: x0 + w, y1: L.y + 2 };
      if (L.prio < 9 && placed.some((p) => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0)) continue;
      placed.push(r); label(L.t, L.x, L.y, L.colour, L.font);
    }
    ctx.textAlign = 'left'; labelQueue = [];
  }
  function drawMoon(p, b, cam, k) {
    const R = Math.max(9 * DPR, 0.26 * D2R * k); // true size when zoomed in, never tiny
    // direction to the Sun on screen = bright limb
    const sv = Sky.azAltToEnu(b.sunAz, b.sunAlt), mv = Sky.azAltToEnu(b.az, b.alt);
    const d = [sv[0] - mv[0], sv[1] - mv[1], sv[2] - mv[2]];
    const ang = Math.atan2(-Sky.dot(d, cam.u), Sky.dot(d, cam.r));
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
    ctx.fillStyle = '#23262e'; ctx.beginPath(); ctx.arc(0, 0, R, 0, 2 * Math.PI); ctx.fill();
    // lit part: half-disc towards +x plus a terminator ellipse
    const f = b.frac, ex = R * Math.abs(1 - 2 * f);
    ctx.fillStyle = '#f2eedc'; ctx.beginPath();
    ctx.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, ex, R, 0, Math.PI / 2, -Math.PI / 2, f < 0.5);
    ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(242,238,220,0.35)'; ctx.lineWidth = DPR;
    ctx.beginPath(); ctx.arc(p.x, p.y, R + 6 * DPR, 0, 2 * Math.PI); ctx.stroke();
    softLabel(`Moon ${Math.round(f * 100)}%`, p.x + R + 8 * DPR, p.y + 4 * DPR, '#f2eedc', 'bold ' + Math.round(13 * DPR) + 'px system-ui, sans-serif', 10);
  }
  const compass = (az) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(wrap360(az) / 45) % 8];

  function loop() {
    if (hzCam) hzAutoShot();
    if (S.view === 'follow' || dirty) draw();
    requestAnimationFrame(loop);
  }

  // ---------- status / hint ----------
  const tzOpt = () => (planView && planView.tz ? { timeZone: planView.tz } : {});
  const fmtT = (d) => d ? d.toLocaleTimeString([], Object.assign({ hour: '2-digit', minute: '2-digit' }, tzOpt())) : '–';
  const fmtDay = (d, tz) => d.toLocaleDateString([], Object.assign({ weekday: 'short', day: 'numeric', month: 'short' }, tz ? { timeZone: tz } : tzOpt()));
  // A name for where you are, offline: the nearest town in the app's list, else the coordinates.
  let placeCache = { k: '', name: '' };
  function placeName(L) {
    const k = L.lat.toFixed(2) + ',' + L.lon.toFixed(2);
    if (placeCache.k === k) return placeCache.name;
    const C = SKYDATA.cities, cl = Math.cos(L.lat * Math.PI / 180);
    let best = -1, bd = Infinity;
    for (let i = 0; i < C.length; i += 3) { const dy = C[i] - L.lat, dx = (((C[i + 1] - L.lon + 540) % 360) - 180) * cl, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i / 3; } }
    const km = Math.sqrt(bd) * 111;
    const name = best >= 0 && km < 60 ? (km < 8 ? SKYDATA.cityNames[best] : `Near ${SKYDATA.cityNames[best]}`) : `${L.lat.toFixed(2)}°, ${L.lon.toFixed(2)}°`;
    placeCache = { k, name };
    return name;
  }
  function renderStatus() {
    const L = loc();
    const parts = [];
    // Just where and when; the sky details (Bortle, faintest stars, Moon, Milky Way) are behind the Bortle button
    if (!L) parts.push('<span class="warn">Waiting for location…</span>');
    else {
      const d = now(), shift = !planView && tOffsetH ? ` <span class="warn">(${offTxt()})</span>` : '';
      parts.push(`<span class="planwhere">${esc(planView ? planView.name : placeName(L))}</span>${L.src === 'last' && !planView ? ' <span class="warn">(last known)</span>' : ''}`);
      // in plan mode the Home button takes room at the top, so the date and the (local) time get a line each
      parts.push(planView ? `<b>${fmtDay(d)}</b><br><b>${fmtT(d)}</b>` : `<b>${fmtDay(d)} · ${fmtT(d)}</b>${shift}`);
    }
    $('status').innerHTML = parts.join('<br>');
    $('bortleChip').textContent = site ? `Bortle ${site.bortle}${site.manual ? '' : ' est.'}` : 'Bortle –';
    // one Home button brings back the sky here and now, from a planned night or a shifted time
    $('timeLbl').hidden = $('homeBtn').hidden = tOffsetH === 0 && !planView;
    $('backPlan').hidden = !(planView && planReturn) || document.body.classList.contains('clean');
    if (!$('backPlan').hidden) $('backPlan').style.top = ($('top').offsetHeight + 6) + 'px';

    $('timeLbl').textContent = planView ? now().toLocaleDateString([], Object.assign({ day: 'numeric', month: 'short' }, tzOpt())) + ' ' + fmtT(now()) : offTxt() + ' ' + fmtT(now());
    
  }
  let popupOpen = false;
  // Keep the info box a readable width and wholly on screen (a tall box lower down would hide its buttons).
  function fitHint() {
    const el = $('hint'); el.style.width = 'min(86vw, 360px)'; el.style.boxSizing = 'border-box';
    const h = el.offsetHeight, want = el.style.top ? 0.66 * innerHeight : 0.45 * innerHeight;
    el.style.top = Math.round(clamp(want, h / 2 + 8, Math.max(h / 2 + 8, innerHeight - h / 2 - 8))) + 'px';
  }
  // Keep the object card on screen, clear of the phone's status bar and its bottom navigation buttons / gesture bar:
  // a tall card (or one shown low, under the sky object) used to run off the bottom, so its Close button sat under the
  // Android Back/Home controls.
  function safeInsets() {
    let pr = $('insetProbe');
    if (!pr) { pr = document.createElement('div'); pr.id = 'insetProbe'; pr.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.appendChild(pr); }
    const cs = getComputedStyle(pr);
    return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  }
  let hintLow = false;
  function fitHint(low) {
    const h = $('hint'); hintLow = !!low;
    if (h.style.display === 'none') return;
    const ins = safeInsets(), vh = innerHeight, H = h.offsetHeight, gap = 12;
    const minTop = ins.top + gap + H / 2, maxTop = vh - ins.bottom - gap - H / 2;
    const want = vh * (low ? 0.66 : 0.45);
    h.style.top = (maxTop < minTop ? (minTop + maxTop) / 2 : Math.min(Math.max(want, minTop), maxTop)) + 'px';
  }
  addEventListener('resize', () => { if (popupOpen) fitHint(hintLow); });
  function closePopup() { popupOpen = false; $('hint').style.display = 'none'; if (pickedCon) { pickedCon = null; dirty = true; } }
  function renderHint() {
    if (popupOpen) return;
    let msg = '';
    if (!loc()) msg = geoErr ? `Location: ${geoErr}.<br>Tap “Bortle” at the top to enter your location by hand.` : 'Getting your location…<br>Allow location access when asked.';
    else if (S.view === 'follow' && !orientCam && motionState === 'tap') msg = 'Tap <b>Follow</b> to let Astro Traveller use the compass.<br><span class="small">iPhone asks for motion access first.</span>';
    else if (S.view === 'follow' && !orientCam && motionState === 'denied') msg = 'Motion access is off, so Follow mode can’t work.<br><span class="small">On iPhone: close the app, reopen it and tap Follow, then Allow. If it doesn’t ask again, remove the app from the Home Screen and add it again.</span>';
    else if (S.view === 'follow' && !orientCam) msg = sensorOk === null ? 'This phone has no compass sensor, so Follow mode can’t work. Use N / E / S / W.' : 'Waiting for the compass…<br>Hold the phone up and move it in a figure-of-eight if nothing happens.';
    $('hint').style.top = ''; $('hint').innerHTML = msg; $('hint').style.display = msg ? 'block' : 'none';
  }

  // ---------- device orientation (Follow mode) ----------
  let listening = false;
  function onOrient(e) {
    const absolute = e.type === 'deviceorientationabsolute' || e.absolute === true;
    if (e.alpha === null || (!absolute && typeof e.webkitCompassHeading !== 'number')) return;
    let alpha = e.alpha;
    if (!absolute) alpha = 360 - e.webkitCompassHeading; // iOS
    sensorOk = true; lastSensorAt = Date.now();
    const raw = Sky.cameraFromOrientation(alpha, e.beta, e.gamma, decl + (S.corr || 0));
    orientCam = Sky.smoothCamera(orientCam, raw, 0.25);
  }
  // iPhone and iPad ask before sharing the compass, and only after a tap: motionState is '' (fine), 'tap' (needs a tap on Follow) or 'denied'.
  let motionState = '';
  async function startSensors() {
    if (listening) return;
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') { motionState = 'denied'; dirty = true; return; }
      } catch (e) { motionState = 'tap'; dirty = true; return; } // not started from a tap (e.g. the app reopened in Follow mode)
    }
    motionState = '';
    if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', onOrient);
    else addEventListener('deviceorientation', onOrient);
    listening = true;
    setTimeout(() => { if (!sensorOk) { sensorOk = null; dirty = true; } }, 4000);
  }

  // ---------- screen wake lock ----------
  let wakeLock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); recompute(true); } });

  // ---------- controls ----------
  function setView(v) {
    S.view = v; pan = { az: 0, alt: 0 }; save();
    document.querySelectorAll('#bottom button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    if (v === 'follow') { startSensors(); try { screen.orientation.lock('portrait').catch(() => {}); } catch (e) { /* ignore */ } }
    if (hzEdit) hzLabel();
    dirty = true;
  }
  document.querySelectorAll('#bottom button').forEach((b) => { b.onclick = () => setView(b.dataset.view); });

  $('tBack').onclick = () => { tOffsetH -= 1; recompute(true); };
  $('tFwd').onclick = () => { tOffsetH += 1; recompute(true); };
  $('homeBtn').onclick = () => { tOffsetH = 0; planView = null; planReturn = false; closePopup(); selected = null; recompute(true); };
  // Back from the sky to the plan you came from (the planned place and time stay on the sky behind it)
  let planBackEl = 'planNight'; // what Back to plan scrolls to: the night's plan, or the Messier planner
  function backToPlan() { closePopup(); openSheet('planSheet'); const el = $(planBackEl) || $('planNight'); if (el && el.innerHTML) el.scrollIntoView({ block: 'start' }); }
  $('backPlan').onclick = backToPlan;
  // Objects listed in the plan and the Tonight panel: tap one to see it in the sky. data-go = planet, moon, comet or
  // dso; data-name; data-at = the time to show (ms), from the plan's place when inPlan.
  function wireGo(root, inPlan) {
    if (!root) return;
    root.querySelectorAll('[data-go]').forEach((el) => { el.onclick = () => goObject(el.dataset.go, el.dataset.name, el.dataset.at ? +el.dataset.at : null, inPlan); });
  }
  function goObject(kind, name, at, inPlan) {
    if (kind === 'sat') { goSat(+name, at, inPlan); return; }
    if (kind === 'event') { // an eclipse or occultation: the Moon at that moment
      if (inPlan) enterPlanView(new Date(at || Date.now()));
      else { openSheet(null); if (at) tOffsetH = Math.round((at - Date.now()) / 60e3) / 60; }
      recompute(true);
      const b = bodies.find((x) => x.kind === 'moon'); if (!b) return;
      if (S.fov > 10 && !S.scope) S.fov = 6;
      goTo({ name: 'Moon', v: Sky.mulMtV(M, Sky.azAltToEnu(b.az, b.alt)) }, { kind: 'moon', mag: b.mag, body: b });
      return;
    }
    if (kind === 'double' || kind === 'var') {
      const x = (kind === 'double' ? dblList : varList).find((q) => q.name === name); if (!x) return;
      if (inPlan) enterPlanView(new Date(at || Date.now()));
      else { openSheet(null); recompute(true); if (at && Sky.enuToAzAlt(Sky.mulMV(M, x.v)).alt < 10) { tOffsetH = Math.round((at - Date.now()) / 3600e3 * 4) / 4; recompute(true); } }
      const k = kind === 'double' ? 'dbl' : 'vars'; if (S.tfilt.cat[k] === false) { S.tfilt.cat[k] = true; save(); renderTargetFilter(); }
      if (S.fov > 60 && !S.scope) S.fov = 40;
      goTo({ name: x.name, v: x.v }, kind === 'double' ? { kind, dbl: x } : { kind, vstar: x });
      return;
    }
    if (kind === 'meteor') {
      if (inPlan) enterPlanView(new Date(at || Date.now()));
      else { openSheet(null); if (at) tOffsetH = Math.round((at - Date.now()) / 3600e3 * 4) / 4; }
      if (!S.layers.meteors) { S.layers.meteors = true; const el = document.querySelector('[data-layer="meteors"]'); if (el) el.checked = true; }
      metKey = ''; recompute(true);
      const x = metNow.find((m) => m.sh.code === name) || (metOK && (() => { const sh = Meteors.SHOWERS.find((q) => q.code === name), st = Meteors.state(sh, now()); return Object.assign({ sh }, st, { v: Sky.raDecToVec(st.ra, st.dec), peak: Meteors.peakAfter(sh, new Date(now().getTime() - 20 * 864e5)) }); })());
      if (x) goTo({ name: x.sh.name, v: x.v }, { kind: 'meteor', meteor: x });
      return;
    }
    if (inPlan) enterPlanView(new Date(at || Date.now()));
    else {
      openSheet(null);
      // a comet or planet that is down now: show it when it is up tonight
      recompute(true);
      const cv = kind === 'comet' ? cometViews.find((x) => x.name === name) : kind === 'asteroid' && astViews.find((x) => x.name === name);
      if (at && cv && Sky.enuToAzAlt(Sky.mulMV(M, cv.v)).alt < 10) { tOffsetH = Math.round((at - Date.now()) / 3600e3 * 4) / 4; recompute(true); }
    }
    if (kind === 'planet' || kind === 'moon') {
      const b = bodies.find((x) => x.name === name); if (!b) return;
      goTo({ name, v: Sky.mulMtV(M, Sky.azAltToEnu(b.az, b.alt)) }, { kind: b.kind, mag: b.mag, body: b });
    } else if (kind === 'comet') {
      const cv = cometViews.find((x) => x.name === name); if (!cv) return;
      goTo({ name, v: cv.v }, { kind: 'comet', comet: cv });
    } else if (kind === 'asteroid') {
      const av = astViews.find((x) => x.name === name); if (!av) return;
      goTo({ name, v: av.v }, { kind: 'asteroid', asteroid: av });
    } else if (kind === 'dso') {
      const o = dsos.find((x) => x.name === name); if (!o) return;
      goTo({ name: o.name, v: o.v }, { kind: 'dso', target: false, need: o.need, visible: !!eff && eff.bortle <= o.need });
    }
  }
  const goMark = ' <span style="color:var(--accent)">›</span>'; // marks a list item you can tap
  // Show a satellite: at the given time (a pass in a list), else now if it's up, else at the top of its next visible pass.
  function goSat(id, at, inPlan) {
    const s = satData.bright.list.find((x) => x.id === id) || satData.starlink.list.find((x) => x.id === id); if (!s) return;
    if (inPlan) enterPlanView(new Date(at || Date.now()));
    else { openSheet(null); recompute(true); }
    if (!at) {
      const obs = satObserver(), t = now().getTime(), lk = obs && Sat.look(s, Sat.moment(obs, t));
      if (!(lk && lk.alt > 0 && lk.lit && Sat.moment(obs, t).sunAlt < -3)) { const p = obs && Sat.passes(s, obs, t, t + 7 * 864e5, { std: s.std, step: 20 })[0]; if (p) at = p.top.ms; }
    }
    if (at && !inPlan) { tOffsetH = Math.round((at - Date.now()) / 60e3) / 60; recompute(true); }
    if (!S.layers.sats) { S.layers.sats = true; const el = document.querySelector('[data-layer="sats"]'); if (el) el.checked = true; }
    satUp = null; updateSats();
    const obs = satObserver(); if (!obs || !M) return;
    const lk = Sat.look(s, Sat.moment(obs, now().getTime())); if (!lk) return;
    goTo({ name: satName(s), v: Sky.mulMtV(M, lk.enu) }, { kind: 'sat', sat: s });
    selected.sat = s;
  }

  function applyNight() {
    document.documentElement.classList.toggle('night', !!S.night);
    $('nightBtn').classList.toggle('on', !!S.night);
    dirty = true;
  }
  $('nightBtn').onclick = () => { S.night = !S.night; save(); applyNight(); };
  // Hide every button and the status text so the whole screen is sky; the same button brings them back.
  function applyClean() { document.body.classList.toggle('clean', !!S.clean); $('uiBtn').textContent = S.clean ? 'Show' : 'Hide'; }
  $('uiBtn').onclick = () => { S.clean = !S.clean; save(); applyClean(); dirty = true; };
  applyClean();

  // sheets
  const sheets = ['layersSheet', 'scopeSheet', 'infoSheet', 'bortleSheet', 'findSheet', 'planSheet', 'mountSheet', 'logSheet'].filter((id) => $(id));
  function openSheet(id) { sheets.forEach((s) => $(s).classList.toggle('open', s === id)); }
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => openSheet(null); });
  $('layersBtn').onclick = () => openSheet('layersSheet');
  if ($('scopeBtn')) $('scopeBtn').onclick = () => openSheet('scopeSheet');
  $('infoBtn').onclick = () => { renderInfo(); openSheet('infoSheet'); };
  $('bortleChip').onclick = () => { renderBortle(); openSheet('bortleSheet'); };
  // Android back button / gesture (and the browser's Back) closes an open object card or sheet instead of leaving the
  // app: while one is open there is an extra history entry for Back to use up. Watches the card and sheets, so every
  // way of opening or closing them is covered.
  let backArmed = false, backPending = false;
  const anyOpen = () => popupOpen || sheets.some((id) => $(id).classList.contains('open'));
  function syncBack() {
    if (backPending) return;
    const open = anyOpen();
    if (open && !backArmed) { try { history.pushState({ atOverlay: 1 }, ''); backArmed = true; } catch (e) {} }
    else if (!open && backArmed) { backArmed = false; backPending = true; history.back(); }
  }
  addEventListener('popstate', () => {
    if (backPending) { backPending = false; syncBack(); return; }
    if (!backArmed) return;
    backArmed = false;
    if (popupOpen) { closePopup(); selected = null; } else openSheet(null);
    dirty = true; syncBack();
  });
  const backObs = new MutationObserver(syncBack);
  backObs.observe($('hint'), { attributes: true, attributeFilter: ['style'] });
  sheets.forEach((id) => backObs.observe($(id), { attributes: true, attributeFilter: ['class'] }));


  // ---------- plan ahead ----------
  // Time zone for typed coordinates: whole hours from longitude (Etc/GMT signs are reversed).
  const lonTz = (lon) => { const o = Math.round(lon / 15); return o === 0 ? 'Etc/GMT' : 'Etc/GMT' + (o < 0 ? '+' + -o : '-' + o); };
  const ymdLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
  const fmtTz = (d, tz) => d ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz }) : '–';
  const hrs = (h) => (h < 0.05 ? '0 h' : h.toFixed(1) + ' h');
  let planPlace = S.plan && isFinite(S.plan.lat) ? S.plan : null, planNights = [], planSel = -1, planEst = null, planTripCache = null;
  function savePlan() { S.plan = Object.assign({}, planPlace || {}, { date: $('planDate').value, nights: $('planNights').value, minAlt: $('planMinAlt').value, away: $('planAway').checked }); save(); }
  function setPlanPlace(p) {
    planPlace = p;
    $('planPlace').textContent = p ? p.name : '–';
    $('planLat').value = p ? p.lat.toFixed(2) : ''; $('planLon').value = p ? p.lon.toFixed(2) : '';
    savePlan();
    if (p && $('messierBody') && !$('messierBody').hidden && $('messierList')) renderMessier(false);
    if ($('myPlaces')) renderPlaces(false); // the Messier planner follows the place
  }
  function openPlan() {
    if (!$('planDate').value) $('planDate').value = (S.plan && S.plan.date && S.plan.date >= ymdLocal(new Date())) ? S.plan.date : ymdLocal(new Date());
    if (S.plan && +S.plan.nights) setPlanNights(+S.plan.nights);
    if (S.plan && S.plan.minAlt) $('planMinAlt').value = S.plan.minAlt;
    $('planAway').checked = !!(S.plan && S.plan.away);
    $('planPlace').textContent = planPlace ? planPlace.name : '–';
    if (planPlace) { $('planLat').value = planPlace.lat.toFixed(2); $('planLon').value = planPlace.lon.toFixed(2); }
    renderSaved(); renderPlaces();
    openSheet('planSheet');
  }
  $('planBtn').onclick = openPlan;
  // ---- saved plans: a list of places and dates to come back to (e.g. every stop of a holiday) ----
  if (!Array.isArray(S.savedPlans)) S.savedPlans = [];
  const planKey = (x) => `${x.lat.toFixed(2)},${x.lon.toFixed(2)},${x.date}`;
  function currentPlanEntry() {
    if (!planPlace) return null;
    return { name: planPlace.name, lat: planPlace.lat, lon: planPlace.lon, tz: planPlace.tz, example: !!planPlace.example,
      date: $('planDate').value || ymdLocal(new Date()), nights: +$('planNights').value || 1, minAlt: $('planMinAlt').value, away: $('planAway').checked };
  }
  function storePlan(e) {
    const i = S.savedPlans.findIndex((x) => planKey(x) === planKey(e));
    if (i >= 0) S.savedPlans[i] = e; else S.savedPlans.push(e);
    S.savedPlans.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    save();
  }
  // Cloud forecast for a saved plan, when its nights fall within the 16-day forecast.
  function savedWx(x) {
    const days = (Date.parse(x.date + 'T12:00:00Z') - Date.now()) / 864e5;
    if (!(days > -x.nights - 1 && days < 16)) return '';
    const w = getWx(x.lat, x.lon); if (!w) return '';
    let n = 0, good = 0, any = 0;
    for (let i = 0; i < x.nights; i++) {
      const noon = Sky.localNoon(addDays(x.date, i), x.lon).getTime(), r = Sky.rateNight(w.hours, noon + 9 * 3600e3, noon + 16 * 3600e3);
      if (!r) continue; n++; if (r.verdict === 'good') good++; if (r.verdict !== 'bad') any++;
    }
    if (!n) return '';
    const v = good * 2 >= n ? 'good' : any ? 'meh' : 'bad';
    return ` · <span class="${v}">${WX_ICON[v]} ${n === 1 ? (v === 'good' ? 'clear' : v === 'meh' ? 'some cloud' : 'cloudy') : `${good} of ${n} nights clear`}</span>`;
  }
  function renderSaved() {
    const box = $('planSaved'), L = S.savedPlans;
    if (!L.length) { box.innerHTML = '<p class="small">My plans: none saved yet. Make a plan, then tap <b>Save this plan</b>; or import a trip and save every stop at once.</p>'; return; }
    const cur = currentPlanEntry(), curK = cur && planKey(cur);
    box.innerHTML = `<h3>My plans (${L.length})</h3><ul class="results saved">` + L.map((x, i) => {
      const last = addDays(x.date, x.nights - 1);
      const when = x.nights > 1 ? `${fmtYmd(x.date, { weekday: 'short' })} – ${fmtYmd(last, { year: 'numeric' })}` : fmtYmd(x.date, { weekday: 'short', year: 'numeric' });
      return `<li data-sp="${i}" class="${planKey(x) === curK ? 'sel' : ''}"><span><b>${esc(x.name)}</b><br><span class="small">${when} · ${x.nights} night${x.nights > 1 ? 's' : ''}${x.date < ymdLocal(new Date()) ? ' · past' : savedWx(x)}</span></span><button data-del="${i}" title="Delete this plan" aria-label="Delete">✕</button></li>`;
    }).join('') + '</ul>';
    box.querySelectorAll('li[data-sp]').forEach((li) => { li.onclick = (ev) => {
      const del = ev.target.closest('button[data-del]');
      if (del) { ev.stopPropagation(); S.savedPlans.splice(+del.dataset.del, 1); save(); renderSaved(); return; }
      const x = S.savedPlans[+li.dataset.sp];
      setPlanPlace({ name: x.name, lat: x.lat, lon: x.lon, tz: x.tz || lonTz(x.lon), example: x.example });
      $('planDate').value = x.date; setPlanNights(x.nights); if (x.minAlt) $('planMinAlt').value = x.minAlt; $('planAway').checked = !!x.away;
      planSel = -1; $('planRun').onclick();
    }; });
  }
  async function searchPlace() {
    const q = $('planQ').value.trim(); if (!q) return;
    const ul = $('planPlaces'); ul.innerHTML = '<li class="small">Searching…</li>';
    try {
      const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&format=json&name=' + encodeURIComponent(q));
      const j = await r.json(), res = j.results || [];
      if (!res.length) { ul.innerHTML = '<li class="small">No place found. Try another spelling, or type the latitude and longitude below.</li>'; return; }
      ul.innerHTML = res.map((p, i) => `<li data-p="${i}"><b>${esc(p.name)}</b><br><span class="small">${esc([p.admin1, p.country].filter(Boolean).join(', '))} · ${p.latitude.toFixed(2)}°, ${p.longitude.toFixed(2)}°</span></li>`).join('');
      ul.querySelectorAll('li[data-p]').forEach((li) => { li.onclick = () => {
        const p = res[+li.dataset.p];
        setPlanPlace({ name: [p.name, p.country].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude, tz: p.timezone || lonTz(p.longitude) });
        ul.innerHTML = ''; $('planQ').value = '';
      }; });
    } catch (e) { ul.innerHTML = '<li class="small">Place search needs an internet connection. You can type the latitude and longitude below instead.</li>'; }
  }
  $('planGo').onclick = searchPlace;
  // ---------- My places (2.50): Home, Here now and your own saved places, one tap to plan there ----------
  if (!Array.isArray(S.places)) S.places = []; // [{id, name, lat, lon, tz}]
  if (S.homePlaceId === undefined) S.homePlaceId = null;
  const deviceTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return null; } };
  const placeHome = () => S.places.find((x) => x.id === S.homePlaceId) || null;
  const samePlace = (a, b) => a && b && Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lon - b.lon) < 0.005;
  let placesMsg = '';
  function usePlace(x) { setPlanPlace({ name: x.name, lat: x.lat, lon: x.lon, tz: x.tz || lonTz(x.lon) }); planSel = -1; placesMsg = ''; renderPlaces(); }
  // Where the phone is now (GPS, or the location typed in Layers), as a place to plan.
  function herePlace() {
    const h = homeLoc(); if (!h) return null;
    return { name: placeName(h), lat: +h.lat.toFixed(4), lon: +h.lon.toFixed(4), tz: deviceTz() || lonTz(h.lon) };
  }
  function addPlace(p, name, home) {
    // typed coordinates only get a whole-hour zone from the longitude: within 1,000 km of the phone, and when the
    // phone's own zone is within an hour of that guess (Spain is an hour ahead of its longitude), use the phone's zone
    const here = homeLoc(), near = here && Sky.distKm(here.lat, here.lon, p.lat, p.lon) < 1000 && Math.abs(-new Date().getTimezoneOffset() / 60 - Math.round(p.lon / 15)) <= 1;
    const tz = (!p.tz || /^Etc\//.test(p.tz)) && near && deviceTz() ? deviceTz() : p.tz || lonTz(p.lon);
    const x = { id: 'p' + Date.now().toString(36), name: (name || p.name || 'My place').trim().slice(0, 60), lat: p.lat, lon: p.lon, tz };
    S.places.push(x); if (home) S.homePlaceId = x.id; save(); return x;
  }
  function renderPlaces(rebuild = true) {
    const box = $('myPlaces'); if (!box) return;
    const home = placeHome(), cur = planPlace;
    const chip = (id, label, on, title) => `<button data-pl="${id}" class="${on ? 'on' : ''}"${title ? ` title="${esc(title)}"` : ''}>${label}</button>`;
    let h = chip('home', '⌂ Home' + (home ? '' : '…'), home && samePlace(home, cur), home && home.name) + chip('here', '◎ Here now', false);
    h += S.places.filter((x) => x.id !== S.homePlaceId).map((x) => chip(x.id, esc(x.name), samePlace(x, cur))).join('');
    h += chip('edit', $('myPlacesEdit').hidden ? '✎ My places' : '✓ Done', false);
    box.innerHTML = h;
    box.querySelectorAll('[data-pl]').forEach((b) => { b.onclick = () => placeChip(b.dataset.pl); });
    $('myPlacesMsg').innerHTML = placesMsg ? `<p class="small">${placesMsg}</p>` : '';
    if ($('myPlacesEdit').hidden) return;
    if (rebuild || !$('placeSaveCur')) { renderPlacesEdit(); return; }
    // the place in the plan changed while a name is being typed: only update its button, keep the name
    $('placeSaveCur').disabled = !planPlace; $('placeSaveCur').textContent = 'Save the place in the plan' + (planPlace ? ` (${planPlace.name})` : '');
  }
  function placeChip(k) {
    if (k === 'edit') { $('myPlacesEdit').hidden = !$('myPlacesEdit').hidden; placesMsg = ''; renderPlaces(); return; }
    if (k === 'home') {
      const home = placeHome();
      if (home) { usePlace(home); return; }
      placesMsg = 'No home set yet. Open <b>✎ My places</b> to make where you are now, or the place in the plan, your home.';
      $('myPlacesEdit').hidden = false; renderPlaces(); return;
    }
    if (k === 'here') {
      const p = herePlace();
      if (!p) { placesMsg = 'Your location is not known yet: allow location access, or type your location in Layers.'; renderPlaces(); return; }
      usePlace(p); return;
    }
    const x = S.places.find((q) => q.id === k); if (x) usePlace(x);
  }
  function renderPlacesEdit() {
    const box = $('myPlacesEdit'), home = placeHome(), cur = planPlace, here = herePlace();
    let h = '<h3>My places</h3>';
    h += S.places.length ? '<ul class="results">' + S.places.map((x) => `<li style="cursor:default"><div class="row" style="border:0;padding:0;margin:0"><input type="text" data-pn="${x.id}" value="${esc(x.name)}" style="flex:1;min-width:0;font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:#0b0f1a;color:inherit"></div>
      <span class="small">${latTxt(x.lat)}, ${Math.abs(x.lon).toFixed(2)}°${x.lon < 0 ? 'W' : 'E'}${x.id === S.homePlaceId ? ' · <b class="good">⌂ Home</b>' : ''}</span>
      <div class="chips">${x.id === S.homePlaceId ? '' : `<button data-ph="${x.id}">⌂ Make home</button>`}<button data-pu="${x.id}">Plan here</button><button data-pd="${x.id}">Delete</button></div></li>`).join('') + '</ul>'
      : '<p class="small">No saved places yet.</p>';
    h += '<h3>Add a place</h3>';
    h += `<div class="row"><input type="text" id="placeName" placeholder="Name, e.g. Home, Club site, Calar Alto" style="flex:1;min-width:0"></div>`;
    h += `<button id="placeSaveCur" style="width:100%;padding:10px;margin:4px 0"${cur ? '' : ' disabled'}></button>`;
    h += `<button id="placeSaveHere" style="width:100%;padding:10px;margin:4px 0"${here ? '' : ' disabled'}>Save where I am now${here ? ` (${latTxt(here.lat)}, ${Math.abs(here.lon).toFixed(2)}°${here.lon < 0 ? 'W' : 'E'})` : ': location not known yet'}</button>`;
    h += `<div class="row"><span>Make it my home</span><input type="checkbox" id="placeAsHome"${home ? '' : ' checked'}></div>`;
    h += '<p class="small">To add somewhere else, search for it or type its latitude and longitude below, then save the place in the plan. Home is where <b>⌂ Home</b> plans, and what <i>Only targets I can\'t get at home</i> compares with. Places are kept on this phone.</p>';
    box.innerHTML = h;
    $('placeSaveCur').textContent = 'Save the place in the plan' + (cur ? ` (${cur.name})` : '');
    const nameOf = () => $('placeName').value.trim();
    const after = (x) => { placesMsg = `Saved ${esc(x.name)}${x.id === S.homePlaceId ? ' as your home' : ''}.`; usePlace(x); planTripCache = null; };
    $('placeSaveCur').onclick = () => { if (planPlace) after(addPlace(planPlace, nameOf(), $('placeAsHome').checked)); };
    $('placeSaveHere').onclick = () => { const p = herePlace(); if (p) after(addPlace(p, nameOf() || ($('placeAsHome').checked ? 'Home' : p.name), $('placeAsHome').checked)); };
    box.querySelectorAll('[data-pn]').forEach((el) => { el.onchange = () => { const x = S.places.find((q) => q.id === el.dataset.pn); if (x && el.value.trim()) { x.name = el.value.trim().slice(0, 60); save(); if (samePlace(x, planPlace)) setPlanPlace(Object.assign({}, planPlace, { name: x.name })); renderPlaces(); } }; });
    box.querySelectorAll('[data-ph]').forEach((b) => { b.onclick = () => { S.homePlaceId = b.dataset.ph; save(); planTripCache = null; placesMsg = 'Home changed.'; renderPlaces(); }; });
    box.querySelectorAll('[data-pu]').forEach((b) => { b.onclick = () => { const x = S.places.find((q) => q.id === b.dataset.pu); if (x) usePlace(x); }; });
    box.querySelectorAll('[data-pd]').forEach((b) => { b.onclick = () => {
      const i = S.places.findIndex((q) => q.id === b.dataset.pd); if (i < 0) return;
      const [x] = S.places.splice(i, 1), wasHome = S.homePlaceId === x.id; if (wasHome) S.homePlaceId = null; save(); planTripCache = null;
      placesMsg = `Deleted ${esc(x.name)}. <a href="#" id="placeUndo">Undo</a>`; renderPlaces();
      const u = $('placeUndo'); if (u) u.onclick = (e) => { e.preventDefault(); S.places.splice(i, 0, x); if (wasHome) S.homePlaceId = x.id; save(); placesMsg = ''; renderPlaces(); };
    }; });
  }
  // Home for "Only targets I can't get at home": your saved home, else where the phone is.
  const planHome = () => { const x = placeHome(); return x ? { lat: x.lat, lon: x.lon } : homeLoc(); };
  // Import a trip from a calendar file (.ics) exported by a travel app or calendar
  const fmtYmd = (ymd, opt) => new Date(ymd + 'T12:00:00Z').toLocaleDateString([], Object.assign({ day: 'numeric', month: 'short', timeZone: 'UTC' }, opt));
  async function geocodeTrip(loc) {
    const lower = loc.toLowerCase();
    let fallback = null;
    for (const q of Sky.placeQueries(loc)) {
      const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=' + encodeURIComponent(q));
      const res = ((await r.json()).results || []).filter((p) => !/^(PCL|ADM|CONT)/.test(p.feature_code || ''));
      const hit = res.find((p) => p.country && lower.includes(p.country.toLowerCase()));
      if (hit) return hit;
      if (!fallback && res.length) fallback = res[0];
    }
    return fallback;
  }
  function setPlanNights(n) {
    const sel = $('planNights'), v = String(n);
    if (![...sel.options].some((o) => o.value === v)) {
      const o = document.createElement('option'); o.textContent = v;
      sel.insertBefore(o, [...sel.options].find((x) => +x.value > n) || null);
    }
    sel.value = v;
  }
  async function useTrip(t) {
    const ul = $('planTrips');
    $('planDate').value = t.from; setPlanNights(t.nights);
    const go = () => { ul.innerHTML = ''; $('planRun').onclick(); };
    if (t.lat !== null) { setPlanPlace({ name: t.location || t.title, lat: t.lat, lon: t.lon, tz: lonTz(t.lon) }); return go(); }
    ul.innerHTML = `<li class="small">Finding ${esc(t.location)}…</li>`;
    try {
      const p = await geocodeTrip(t.location);
      if (!p) { savePlan(); ul.innerHTML = `<li class="small">Couldn't find "${esc(t.location)}". The dates are set: search for the place above, or type its latitude and longitude.</li>`; return; }
      setPlanPlace({ name: [p.name, p.country].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude, tz: p.timezone || lonTz(p.longitude) });
      go();
    } catch (e) { savePlan(); ul.innerHTML = '<li class="small">Finding the place needs an internet connection. The dates are set: type the latitude and longitude below.</li>'; }
  }
  // Save every stop of an imported trip as its own plan (looked up by name when the file has no coordinates)
  async function saveAllStops(trips) {
    const btn = $('planSaveAll'), missed = [];
    let n = 0;
    btn.disabled = true;
    for (const t of trips) {
      btn.textContent = `Saving ${n + missed.length + 1} of ${trips.length}…`;
      let place = null;
      if (t.lat !== null) place = { name: t.location || t.title, lat: t.lat, lon: t.lon, tz: lonTz(t.lon) };
      else try { const p = await geocodeTrip(t.location); if (p) place = { name: [p.name, p.country].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude, tz: p.timezone || lonTz(p.longitude) }; } catch (e) { /* offline */ }
      if (!place) { missed.push(t.location || t.title); continue; }
      storePlan(Object.assign(place, { date: t.from, nights: t.nights, minAlt: $('planMinAlt').value, away: $('planAway').checked }));
      n++;
    }
    btn.textContent = `Saved ${n} stop${n === 1 ? '' : 's'} in My plans` + (missed.length ? ` · couldn't find ${missed.join(', ')} (needs internet, or add it by hand)` : '');
    renderSaved(); $('planSaved').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // Built-in example trip (switch it on in Plan ahead): David's San Blas, Panama shooting list
  const EX = typeof EXAMPLE_TRIP !== 'undefined' ? EXAMPLE_TRIP : null;
  $('planExampleOn').checked = !!S.showExample;
  $('planExample').hidden = !EX || !S.showExample;
  $('planExampleOn').onchange = () => { S.showExample = $('planExampleOn').checked; save(); $('planExample').hidden = !EX || !S.showExample; };
  $('planExample').onclick = () => {
    $('planTrips').innerHTML = '';
    setPlanPlace(Object.assign({ example: true }, EX.place));
    $('planDate').value = EX.from; setPlanNights(EX.nights); $('planMinAlt').value = String(EX.minAlt); $('planAway').checked = true;
    planSel = 0; $('planRun').onclick();
  };
  const desig = (s) => [...String(s).matchAll(/\b(M|NGC|IC|RCW) ?(\d+)/g)].map((m) => m[1] + m[2]);
  function exampleTarget(id, name) {
    const k = desig(id)[0], base = name.replace(/\s*\(.*$/, '').replace(/,.*$/, '');
    const t = (k && targets.find((x) => desig(x.name).includes(k))) || targets.find((x) => x.name === base);
    if (t) return t;
    const o = EX.objects[id] || [0, 0, 10, 10]; // sizes in arcminutes; the app uses degrees
    return { name: `${base} (${id})`, type: 'deep-sky object', ra: o[0], dec: o[1], maj: o[2] / 60, min: o[3] / 60, pa: 0, v: Sky.raDecToVec(o[0], o[1]) };
  }
  function exampleTime(ymd, hm) { // evening date + local clock time; times before noon are the next morning
    const [h, m] = hm.split(':').map(Number), [y, mo, d] = ymd.split('-').map(Number);
    return new Date(Date.UTC(y, mo - 1, d + (h < 12 ? 1 : 0), h - EX.place.utcOffset, m));
  }
  function exampleListHtml(ymd, T) {
    const night = EX.list[ymd]; if (!night) return { html: '', rows: [] };
    const rows = [];
    const row = (x, kind) => { rows.push(x.concat(ymd)); const i = rows.length - 1;
      return `<tr data-e="${i}"><td>${T(exampleTime(ymd, x[0]))}–<br>${T(exampleTime(ymd, x[1]))}</td><td><b>${esc(x[3])}</b><br><span class="small">${esc(x[2])} · <span class="${/Duo/.test(x[4]) ? 'bad' : 'good'}">${esc(x[4])}</span> · ${esc(x[7])}</span></td><td>${kind === 'b' ? esc(x[6]) : esc(x[6]).replace(' → ', '→<br>')}</td><td>${esc(x[5])}</td></tr>`; };
    let h = `<h3>Example shooting list</h3><p class="small">${esc(EX.source)}: ${esc(EX.optics)}. ${esc(night.note)}. ${esc(EX.intro)} Tap a row to see it in that night's sky.</p>`;
    h += '<table class="plan"><tr><th>Time</th><th>Target</th><th>Alt</th><th>Spain</th></tr>' + night.slots.map((x) => row(x, 's')).join('') + '</table>';
    h += '<p class="small">Backups from the list, if palms, cabins or hills block the south:</p><table class="plan"><tr><th>Window</th><th>Target</th><th>Dir.</th><th>Spain</th></tr>' + EX.backups.map((x) => row(x, 'b')).join('') + '</table>';
    return { html: h, rows };
  }
  $('planImport').onclick = () => { $('planFile').value = ''; $('planFile').click(); };
  $('planFile').onchange = async () => {
    const f = $('planFile').files[0], ul = $('planTrips'); if (!f) return;
    let text = '';
    try { text = await f.text(); } catch (e) { /* unreadable */ }
    if (!/BEGIN:VCALENDAR/i.test(text)) { ul.innerHTML = '<li class="small">That isn\'t a calendar file. Export the trip from your travel app or calendar as .ics and try again.</li>'; return; }
    const trips = Sky.parseIcs(text, ymdLocal(new Date()));
    if (!trips.length) { ul.innerHTML = '<li class="small">No upcoming events with a place in that file.</li>'; return; }
    ul.innerHTML = '<li class="small" style="cursor:default">Tap a stop to plan its nights:</li>' + trips.map((t, i) => {
      const last = new Date(Date.UTC(+t.from.slice(0, 4), +t.from.slice(5, 7) - 1, +t.from.slice(8, 10) + t.nights - 1)).toISOString().slice(0, 10);
      const when = t.nights > 1 ? `${fmtYmd(t.from)} – ${fmtYmd(last, { year: 'numeric' })}` : fmtYmd(t.from, { weekday: 'short', year: 'numeric' });
      return `<li data-t="${i}"><b>${esc(t.title)}</b><br><span class="small">${t.location && t.location !== t.title ? esc(t.location) + ' · ' : ''}${when} · ${t.nights} night${t.nights > 1 ? 's' : ''}</span></li>`;
    }).join('');
    ul.insertAdjacentHTML('beforeend', `<li style="cursor:default"><button id="planSaveAll" style="width:100%;padding:10px">Save all ${trips.length} stops in My plans</button></li>`);
    ul.querySelectorAll('li[data-t]').forEach((li) => { li.onclick = () => useTrip(trips[+li.dataset.t]); });
    $('planSaveAll').onclick = () => saveAllStops(trips);
  };
  $('planQ').onkeydown = (e) => { if (e.key === 'Enter') searchPlace(); };
  for (const id of ['planLat', 'planLon']) $(id).onchange = () => {
    const la = parseFloat($('planLat').value), lo = parseFloat($('planLon').value);
    if (isFinite(la) && isFinite(lo) && Math.abs(la) <= 90) setPlanPlace({ name: placeName({ lat: la, lon: lo }), lat: la, lon: lo, tz: lonTz(lo) });
  };
  $('planDate').onchange = $('planNights').onchange = savePlan;
  $('planMinAlt').onchange = $('planAway').onchange = () => { savePlan(); if (planSel >= 0 && planNights.length) showPlanNight(planEst, false); };
  $('planRun').onclick = () => {
    if (!planPlace) { $('planBody').innerHTML = '<p class="warn">Choose a place first: search for it, or type its latitude and longitude.</p>'; return; }
    savePlan();
    $('planBody').innerHTML = '<p class="small">Working it out…</p>';
    setTimeout(makePlan, 30);
  };
  function nightGrade(n) {
    if (!n.darkH) return 'bad';
    const f = n.moonFreeH / n.darkH; return f >= 0.75 ? 'good' : f >= 0.35 ? 'meh' : 'bad';
  }

  // ---------- observing weather: cloud forecast from Open-Meteo, kept for offline use ----------
  const WX_KEY = 'myskyview.wx';
  let wxStore = {}; try { wxStore = JSON.parse(localStorage.getItem(WX_KEY)) || {}; } catch (e) { wxStore = {}; }
  const wxBusy = {}, wxFail = {};
  const wxKey = (lat, lon) => lat.toFixed(1) + ',' + lon.toFixed(1);
  // The forecast for a place: what we have now (maybe old, maybe null). Fetches a new one in the background when it's
  // over an hour old; wxChanged() redraws what shows it when it arrives.
  function getWx(lat, lon) {
    if (!isFinite(lat) || !isFinite(lon)) return null;
    const k = wxKey(lat, lon), c = wxStore[k];
    const fresh = c && Date.now() - c.at < 3600e3;
    if (!fresh && !wxBusy[k] && !(wxFail[k] && Date.now() - wxFail[k] < 5 * 60e3) && navigator.onLine !== false && typeof fetch === 'function') {
      wxBusy[k] = true;
      fetch(Sky.weatherUrl(lat, lon)).then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))).then((j) => {
        const hours = Sky.parseWeather(j).filter((x) => x.t > Date.now() - 24 * 3600e3);
        if (!hours.length) throw new Error('empty forecast');
        wxStore[k] = { at: Date.now(), hours };
        Object.keys(wxStore).sort((a, b) => wxStore[b].at - wxStore[a].at).slice(8).forEach((x) => delete wxStore[x]); // the 8 latest places
        try { localStorage.setItem(WX_KEY, JSON.stringify(wxStore)); } catch (e) { /* full: keep it in memory */ }
      }).catch(() => { wxFail[k] = Date.now(); }).finally(() => { wxBusy[k] = false; wxChanged(); });
    }
    return c || null;
  }
  const wxLoading = (lat, lon) => !!wxBusy[wxKey(lat, lon)];
  function wxChanged() {
    try {
      if ($('infoSheet').classList.contains('open')) renderInfo();
      if ($('planSheet').classList.contains('open')) { fillPlanWx(); renderSaved(); }
    } catch (e) { /* never let the forecast break the app */ }
  }
  const WX_ICON = { good: '☀', meh: '⛅', bad: '☁' };
  const wxAge = (at) => { const m = Math.round((Date.now() - at) / 60e3); return m < 2 ? 'just now' : m < 90 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
  // Hour-by-hour table, like Clear Outside: overall rating, then low / mid / high cloud, rain chance, dew and wind.
  function wxStrip(hours, from, to, tz) {
    const hs = hours.filter((x) => x.t >= from - 30 * 60e3 && x.t < to + 30 * 60e3);
    if (!hs.length) return '';
    const R = hs.map((x) => Sky.rateHour(x));
    const hh = (t) => new Date(t).toLocaleTimeString([], Object.assign({ hour: '2-digit', hourCycle: 'h23' }, tz ? { timeZone: tz } : {}));
    const shade = (v) => `background:rgba(200,210,230,${v === null ? 0 : (v / 100 * 0.55).toFixed(2)})`;
    const cell = (v) => `<td style="${shade(v)}">${v === null ? '' : Math.round(v)}</td>`;
    const row = (label, f) => `<tr><th>${label}</th>${hs.map(f).join('')}</tr>`;
    return '<div class="wx"><table>' + row('', (x) => `<td class="small">${hh(x.t)}</td>`) +
      row('Sky', (x, i) => `<td class="wx-${R[i].rating}" title="${R[i].eff}% cloud">${R[i].rating === 'clear' ? '✓' : R[i].rating === 'partly' ? '½' : '✕'}</td>`) +
      row('Low', (x) => cell(x.low)) + row('Mid', (x) => cell(x.mid)) + row('High', (x) => cell(x.high)) +
      row('Rain', (x) => `<td>${x.rain ? x.rain : ''}</td>`) +
      row('Dew', (x, i) => `<td>${R[i].fog ? 'fog' : R[i].dew === 'high' ? '💧' : R[i].dew === 'some' ? '·' : ''}</td>`) +
      row('Wind', (x) => `<td>${x.wind === null ? '' : Math.round(x.wind)}</td>`) + '</table></div>';
  }
  // The forecast box for one night at a place: verdict, clear spell, dew warning and the hourly table.
  function wxNightHtml(lat, lon, from, to, tz) {
    const w = getWx(lat, lon);
    if (!w) return `<p class="small">${wxLoading(lat, lon) ? 'Getting the cloud forecast…' : 'No cloud forecast yet: it needs an internet connection once, then it is kept for offline use.'}</p>`;
    const r = Sky.rateNight(w.hours, from, to);
    if (!r) return `<p class="small">This night is past or beyond the 16-day cloud forecast.</p>`;
    const T = (t) => new Date(t).toLocaleTimeString([], Object.assign({ hour: '2-digit', minute: '2-digit' }, tz ? { timeZone: tz } : {}));
    let h = `<p><b class="${r.verdict}">${WX_ICON[r.verdict]} ${r.text}</b>`;
    if (r.best && r.verdict !== 'good') h += `: clearest ${T(r.best.from)}–${T(r.best.to)}`;
    else if (r.verdict !== 'bad') h += ` (${r.clear} of ${r.hours} hours clear)`;
    h += '.' + (r.dew ? ' Dew or fog likely: bring a dew heater or lens hood.' : '') + '</p>';
    h += wxStrip(w.hours, from, to, tz);
    h += `<p class="small">Cloud cover in % (darker = more cloud). Low cloud blocks the most, high thin cloud the least. Rain = chance in %, wind in km/h. Forecast from Open-Meteo, updated ${wxAge(w.at)}; far-off nights are less certain.</p>`;
    return h;
  }
  // One word for a night (plan table, saved plans).
  function wxNightShort(lat, lon, from, to) {
    const w = getWx(lat, lon), r = w && Sky.rateNight(w.hours, from, to);
    return r ? `<span class="${r.verdict}">${WX_ICON[r.verdict]} ${r.verdict === 'good' ? 'Clear' : r.verdict === 'meh' ? 'Some cloud' : 'Cloudy'}</span>` : '';
  }
  // The stargazing window of a planned night: darkness, or 9 pm to 4 am where it never gets fully dark.
  const nightWindow = (n) => [n.darkStart ? n.darkStart.getTime() : n.noon.getTime() + 9 * 3600e3, n.darkEnd ? n.darkEnd.getTime() : n.noon.getTime() + 16 * 3600e3];
  function fillPlanWx() {
    const p = planPlace; if (!p || !$('planBody')) return;
    $('planBody').querySelectorAll('[data-wxn]').forEach((el) => { const n = planNights[+el.dataset.wxn]; if (n) { const [a, b] = nightWindow(n); el.innerHTML = wxNightShort(p.lat, p.lon, a, b); } });
    const box = $('planBody').querySelector('#wxPlan'), n = planNights[planSel];
    if (box && n) { const [a, b] = nightWindow(n); box.innerHTML = wxNightHtml(p.lat, p.lon, a, b, p.tz); }
  }
  function makePlan() {
    const p = planPlace, first = $('planDate').value || ymdLocal(new Date()), count = +$('planNights').value || 7;
    planNights = []; planTripCache = null;
    for (let i = 0; i < count; i++) {
      const ymd = addDays(first, i);
      try { planNights.push(Object.assign({ ymd }, Sky.planNight(Sky.localNoon(ymd, p.lon), p.lat, p.lon, 0))); } catch (e) { /* skip */ }
    }
    const est = planEst = Sky.estimateBortle(p.lat, p.lon, SKYDATA.cities);
    // best nights: most Moon-free darkness, then most Milky Way core time
    const ranked = planNights.map((n, i) => ({ i, k: n.moonFreeH + 0.3 * n.core.moonFree })).sort((a, b) => b.k - a.k);
    const bestK = ranked.length ? ranked[0].k : 0;
    const top = new Set(ranked.filter((r) => r.k > 0.5 && r.k >= bestK - 0.4).map((r) => r.i));
    const tz = p.tz;
    let h = `<p class="small"><b style="color:var(--fg)">${esc(p.name)}</b> · estimated Bortle ${est.bortle} (from nearby towns) · times in ${esc(tz.replace(/_/g, ' '))}. Gold bar = best nights. The plan for the highlighted night is below; tap another night to see its plan.</p>`;
    h += '<table class="plan"><tr><th>Night</th><th>Dark</th><th>Moon</th><th>MW core</th></tr>';
    planNights.forEach((n, i) => {
      const g = nightGrade(n);
      const moon = `${Math.round(n.moonFrac * 100)}%<br><span class="${g}">${n.darkH ? hrs(n.moonFreeH) + ' dark' : '–'}</span>`;
      const core = n.core.hours ? `${fmtTz(n.core.from, tz)}–${fmtTz(n.core.to, tz)}<br><span class="small">${hrs(n.core.moonFree)} no Moon</span>` : '<span class="small">not up</span>';
      h += `<tr data-n="${i}" class="${top.has(i) ? 'top' : ''}${i === planSel ? ' sel' : ''}"><td>${fmtDay(n.noon, tz)}<br><span class="small" data-wxn="${i}"></span></td><td>${n.darkStart ? fmtTz(n.darkStart, tz) + '–<br>' + fmtTz(n.darkEnd, tz) : '<span class="small">no full dark</span>'}</td><td>${moon}</td><td>${core}</td></tr>`;
    });
    h += '</table><button id="planSave" style="width:100%;padding:10px;margin:4px 0"></button><p class="small">Dark = astronomical darkness (Sun 18° down). Moon column: % lit, then hours of darkness with the Moon below the horizon. MW core = Milky Way centre at least 15° up in darkness. ☀ ⛅ ☁ = cloud forecast for the dark hours (up to 16 days ahead, needs internet once).</p><div id="planNight"></div>';
    $('planBody').innerHTML = h;
    const cur = currentPlanEntry(), saved = () => S.savedPlans.some((x) => planKey(x) === planKey(cur));
    const label = () => { $('planSave').textContent = saved() ? '✓ Saved in My plans (tap to update)' : 'Save this plan'; };
    label(); $('planSave').onclick = () => { storePlan(currentPlanEntry()); label(); renderSaved(); };
    renderSaved();
    $('planBody').querySelectorAll('tr[data-n]').forEach((tr) => { tr.onclick = () => { planSel = +tr.dataset.n; showPlanNight(est, true); $('planBody').querySelectorAll('tr[data-n]').forEach((x) => x.classList.toggle('sel', x === tr)); }; });
    // open a night straight away (the one picked before, else the best), so the shooting plan shows without a tap
    if (planSel < 0 || planSel >= planNights.length) planSel = ranked.length ? ranked[0].i : -1;
    $('planBody').querySelectorAll('tr[data-n]').forEach((x) => x.classList.toggle('sel', +x.dataset.n === planSel));
    if (planSel >= 0) showPlanNight(est, false);
    fillPlanWx();
    $('planBody').scrollIntoView({ behavior: 'smooth', block: 'start' }); // the results start below the Make plan button
  }
  function showPlanNight(est, scroll = true) {
    const n = planNights[planSel], p = planPlace, tz = p.tz; if (!n) return;
    const T = (d) => fmtTz(d, tz);
    let h = `<h3>${fmtDay(n.noon, tz)} night</h3>`;
    h += `<p>Sunset ${T(n.sunset)}. ${n.darkStart ? `Fully dark ${T(n.darkStart)} to ${T(n.darkEnd)} (${hrs(n.darkH)})` : 'It never gets fully dark'}. Sunrise ${T(n.sunrise)}.</p>`;
    h += '<h3>Clear sky forecast</h3><div id="wxPlan"></div>';
    const mr = n.moonrise, ms = n.moonset;
    h += `<p>Moon: ${n.moonPhase}, ${Math.round(n.moonFrac * 100)}% lit. ${[mr ? ['rises', mr] : null, ms ? ['sets', ms] : null].filter(Boolean).sort((a, b) => a[1] - b[1]).map((x) => `${x[0] === 'rises' ? 'Rises' : 'Sets'} ${fmtDay(x[1], tz)} ${T(x[1])}`).join(', ')}. <span class="${nightGrade(n)}">${hrs(n.moonFreeH)} of darkness without the Moon.</span></p>`;
    h += n.core.hours ? `<p>Milky Way core: above 15° from ${T(n.core.from)} to ${T(n.core.to)}, highest ${Math.round(n.core.bestAlt)}° at ${T(n.core.best)}; ${hrs(n.core.moonFree)} of that with no Moon.</p>` : '<p>Milky Way core: not up in darkness this night.</p>';
    h += n.planets.length ? '<p>Planets (10° or more up after sunset/before sunrise). Tap one to see it in the sky:</p><ul class="vis">' + n.planets.map((q) => `<li data-go="planet" data-name="${q.name}" data-at="${q.at.getTime()}" style="cursor:pointer"><b>${q.name}</b>: ${q.to - q.from < 30 * 60e3 ? 'around ' + T(q.from) : T(q.from) + ' to ' + T(q.to)}, highest ${Math.round(q.maxAlt)}° at ${T(q.at)}${goMark}</li>`).join('') + '</ul>' : '<p>No planets well placed.</p>';
    { const [a, b] = nightWindow(n); h += cometsNightHtml(p.lat, p.lon, a, b, T) + asteroidsNightHtml(p.lat, p.lon, a, b, T); }
    { const [a, b] = nightWindow(n); h += meteorsNightHtml(p.lat, p.lon, a, b, T, (planEst || Sky.estimateBortle(p.lat, p.lon, SKYDATA.cities)).sqm) + doublesVarsNightHtml(p.lat, p.lon, a, b, T); }
    { const w = nightWindow(n); h += eventsNightHtml(p.lat, p.lon, n.sunset ? n.sunset.getTime() : w[0], n.sunrise ? n.sunrise.getTime() : w[1], T, false, [n.noon.getTime() - 12 * 3600e3, n.noon.getTime() + 12 * 3600e3]); }
    { const w = nightWindow(n); h += satsNightHtml(p.lat, p.lon, n.sunset ? n.sunset.getTime() : w[0], n.sunrise ? n.sunrise.getTime() : w[1], T); }
    const at = n.darkStart || n.sunset || n.noon;
    h += `<button id="planShow" style="width:100%;padding:12px;margin:6px 0">Show this sky (${T(at)})</button>`;
    if (n.core.hours) h += `<button id="planShowCore" style="width:100%;padding:12px;margin:0 0 6px">Show the Milky Way core (${T(n.core.best)})</button>`;
    const exList = EX && p.example ? exampleListHtml(n.ymd, T) : { html: '', rows: [] };
    h += exList.html;
    // the shooting plan for this night (worked out for the whole trip, so targets can be stacked over several nights)
    const minAlt = +$('planMinAlt').value || 20, home = planHome(), away = $('planAway').checked && home, sc = currentScope();
    const trip = tripPlan(est, minAlt, home, away, sc), sch = (trip && trip[planSel]) || { slots: [], backups: [] };
    const homeTxt = (x) => (x === null || x === undefined ? '' : x < 0 ? 'Never' : Math.round(x) + '°');
    const altTxt = (a) => (a < 15 ? a.toFixed(1) : Math.round(a)) + '°';
    const setTxt = (x) => `<span class="${x.filter === 'Duo-Band' ? 'bad' : 'good'}">${esc(x.settings)}</span>`;
    if (sch.slots.length) {
      h += `<h3>${exList.html ? 'Astro Traveller\'s own plan' : 'Shooting plan'}</h3><p class="small"><b style="color:var(--fg)">${esc(moonNote(n, T))}.</b> ${sc ? scopeTitle(sc) + ', ' : ''}${minAlt}° minimum altitude${horizonAt(planPlace) ? `, clear of your horizon “${esc(horizonRecAt(planPlace).name)}”` : ''}${away ? '; every target either never rises at home or stays under 20° there' : ''}. Alt is the altitude at the start → end of the slot, then the direction to look. ${sc && sc.rig ? `Times are suggested sub-exposures for your f/${sc.info.fRatio.toFixed(1)} rig at about unity gain. ${sc.rig.mono ? 'Hα + OIII = narrowband filters for emission nebulae; LRGB for the rest.' : 'Duo-Band = dual narrowband filter (emission nebulae, cuts through moonlight); No filter = UV/IR cut only.'}` : 'Duo-Band = dual narrowband filter (emission nebulae, cuts through moonlight); Astro = no filter.'}${sc && /^dwarf|^draco/.test(sc.id) ? ' G = gain.' : ''} Stack #2 = the same target again on a later night, for a longer total exposure.${home ? ' Home = highest it ever gets from home.' : ''} Tap a row to see it in that night's sky.</p>`;
      h += `<table class="plan"><tr><th>Time</th><th>Target</th><th>Alt</th>${home ? '<th>Home</th>' : ''}</tr>` + sch.slots.map((x, i) => x.t
        ? `<tr data-s="${i}"><td>${T(x.from)}–<br>${T(x.to)}</td><td>${thumbHtml(x.t, 44)}<b>${esc(x.t.name)}</b><br><span class="small">${esc(typeLabel(x.t.type))}${x.t.maj >= 0.01 ? ` · ${fmtSize(x.t.maj)}` : ''} · ${setTxt(x)} · ${esc(x.note)}${fitShort(x.t)}</span></td><td>${altTxt(x.altFrom)}→<br>${altTxt(x.altTo)}<br><span class="small">${esc(x.dir)}</span></td>${home ? `<td>${homeTxt(x.home)}</td>` : ''}</tr>`
        : `<tr><td>${T(x.from)}–<br>${T(x.to)}</td><td colspan="${home ? 3 : 2}" class="small">Nothing suitable above ${minAlt}°</td></tr>`).join('') + '</table>';
    } else h += `<p class="small">${esc(moonNote(n, T))}. No targets clear ${minAlt}° in darkness this night.</p>`;
    if (sch.backups.length) {
      h += `<p class="small">Backups, if trees, buildings or hills block part of the sky. Window = when it is above ${minAlt}° in darkness; tap one to see it at its highest.</p>`;
      h += `<table class="plan"><tr><th>Window</th><th>Target</th><th>Dir.</th>${home ? '<th>Home</th>' : ''}</tr>` + sch.backups.map((x, i) =>
        `<tr data-b="${i}"><td>${T(x.from)}–<br>${T(x.to)}</td><td>${thumbHtml(x.t, 44)}<b>${esc(x.t.name)}</b><br><span class="small">${esc(typeLabel(x.t.type))}${x.t.maj >= 0.01 ? ` · ${fmtSize(x.t.maj)}` : ''} · ${setTxt(x)} · ${esc(x.note)}; highest ${Math.round(x.maxAlt)}° at ${T(x.at)}</span></td><td>${esc(x.dir)}</td>${home ? `<td>${homeTxt(x.home)}</td>` : ''}</tr>`).join('') + '</table>';
    }
    $('planNight').innerHTML = h;
    wireGo($('planNight'), true);
    fillPlanWx();
    $('planShow').onclick = () => enterPlanView(at);
    if ($('planShowCore')) $('planShowCore').onclick = () => { enterPlanView(n.core.best); const v = Sky.raDecToVec(Sky.MW_CORE.ra, Sky.MW_CORE.dec); goTo({ name: 'Galactic Center (Milky Way core)', type: 'centre of our galaxy', maj: 20, min: 10, v }); };
    $('planNight').querySelectorAll('tr[data-e]').forEach((tr) => { tr.onclick = () => { const x = exList.rows[+tr.dataset.e]; enterPlanView(exampleTime(x[8], x[0])); goTo(exampleTarget(x[2], x[3])); }; });
    $('planNight').querySelectorAll('tr[data-s]').forEach((tr) => { tr.onclick = () => { const x = sch.slots[+tr.dataset.s]; enterPlanView(x.from); goTo(Object.assign({}, x.t, { v: x.t.v || Sky.raDecToVec(x.t.ra, x.t.dec) })); }; });
    $('planNight').querySelectorAll('tr[data-b]').forEach((tr) => { tr.onclick = () => { const x = sch.backups[+tr.dataset.b]; enterPlanView(x.at); goTo(Object.assign({}, x.t, { v: x.t.v || Sky.raDecToVec(x.t.ra, x.t.dec) })); }; });
    if (scroll) $('planNight').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // One line on the Moon for a planned night, e.g. "Moon sets 12:59 AM (about 4 h of dark sky)".
  function moonNote(n, T) {
    const pct = Math.round(n.moonFrac * 100), dark = `about ${hrs(n.moonFreeH)} of dark sky`;
    if (!n.darkStart) return `Moon ${pct}% lit; it never gets fully dark`;
    const inDark = (d) => d && d > n.darkStart && d < n.darkEnd;
    const ev = [n.moonrise && inDark(n.moonrise) ? ['rises', n.moonrise] : null, n.moonset && inDark(n.moonset) ? ['sets', n.moonset] : null].filter(Boolean).sort((a, b) => a[1] - b[1]);
    if (ev.length) return `Moon ${ev.map((e) => `${e[0]} ${T(e[1])}`).join(', ')} (${pct}% lit, ${dark})`;
    if (n.moonFreeH >= n.darkH - 0.2) return `No Moon in the dark hours (${dark})`;
    return `Moon up all night, ${pct}% lit: narrowband nebulae and star clusters work best`;
  }
  // Shooting plan for every night of the trip (cached until the settings change)
  function tripPlan(est, minAlt, home, away, sc) {
    const p = planPlace, key = [minAlt, home && home.lat, !!away, dimsKey(sc), sc && sc.rig ? JSON.stringify(sc.rig) : '', S.scopeOrient, planNights.length, hzKeyAt(p)].join('|');
    if (planTripCache && planTripCache.key === key) return planTripCache.plan;
    let plan = null;
    try {
      const nights = planNights.map((n) => Sky.darkSamples(n.noon, p.lat, p.lon, 0, 10));
      plan = Sky.planTrip(planTargets(), nights, { minAlt, bortle: est.bortle, frame: sc ? scopeDims(sc) : null, scopeId: sc ? sc.id : '', rig: sc && sc.rig,
        homeLat: home ? home.lat : null, onlyAway: !!away, homeLimit: 20, horizon: horizonAt(p) });
    } catch (e) { /* leave empty */ }
    planTripCache = { key, plan };
    return plan;
  }
  function enterPlanView(at, backEl = 'planNight') {
    planView = { lat: planPlace.lat, lon: planPlace.lon, name: planPlace.name, tz: planPlace.tz }; planReturn = true; planBackEl = backEl;
    tOffsetH = (at.getTime() - Date.now()) / 3600e3;
    openSheet(null); closePopup(); recompute(true);
  }
  // ---------- Messier planner (2.49): all 110 objects, when each is well placed, and which are hard from here ----------
  const MESSIER_MON = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const MESSIER_MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MESSIER_TYPE = { snr: 'supernova remnant', gc: 'globular cluster', oc: 'open cluster', sfr: 'emission nebula', pos: 'asterism', pn: 'planetary nebula', s: 'spiral galaxy', e: 'elliptical galaxy', rn: 'reflection nebula', i: 'irregular galaxy' };
  // The 110 objects from the catalogue, each with the imaging target that covers it (for its picture and the sky view).
  const messierObjs = SKYDATA.messier.map(([id, nm, ra, dec, maj, min, type, mag]) => {
    const n = +id.slice(1), re = new RegExp('\\bM ?' + n + '\\b');
    const t = baseTargets.find((x) => re.test(x.name)) || null;
    let name = nm;
    if (t) { const own = t.name.replace(/\s*\(.*\)\s*$/, ''); if (!/&/.test(own) && !/^M ?\d+$/.test(own)) name = own; }
    return { n, id: 'M ' + n, name: name || '', ra, dec, maj, min, type: ({ 24: 'star cloud', 40: 'double star' })[n] || (t && t.type && !/&/.test(t.name) ? t.type : MESSIER_TYPE[type]) || 'deep sky object', mag, t, v: Sky.raDecToVec(ra, dec) };
  });
  if (!S.messier) S.messier = { filter: 'all', sort: 'num' };
  let messierCache = null, mBestCache = null;
  // Best dates from today for a place (they depend only on the place): when each object crosses the meridian in the dark.
  function messierBest(p) {
    const key = [p.lat.toFixed(2), p.lon.toFixed(2), ymdLocal(new Date())].join('|');
    if (!mBestCache || mBestCache.key !== key) { let list = []; try { list = Sky.messierBestDates(messierObjs, p.lat, p.lon, ymdLocal(new Date())); } catch (e) { /* none */ } mBestCache = { key, list }; }
    return mBestCache.list;
  }
  const dm = (ymd) => fmtYmd(ymd, {});
  const latTxt = (lat) => `${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'}`;
  const dirWord = (d) => (d === 'S' ? 'south' : 'north');
  function messierPlace() {
    if (planPlace) return planPlace;
    const h = homeLoc(); if (!h) return null;
    setPlanPlace({ name: placeName(h), lat: h.lat, lon: h.lon, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || lonTz(h.lon) });
    return planPlace;
  }
  // Work out (or reuse) the night and the year ahead for the place, date, minimum altitude and horizon.
  function messierData(p, ymd, minAlt) {
    const hz = horizonAt(p), key = [p.lat.toFixed(3), p.lon.toFixed(3), ymd, minAlt, hzKeyAt(p)].join('|');
    if (messierCache && messierCache.key === key) return messierCache;
    const opts = { minAlt, lat: p.lat, horizon: hz };
    let night = { samples: [] };
    try { night = Sky.darkSamples(Sky.localNoon(ymd, p.lon), p.lat, p.lon, 0, 10); } catch (e) { /* no darkness */ }
    const res = Sky.messierNight(messierObjs, night, opts), year = Sky.messierYear(messierObjs, p.lat, p.lon, ymd, opts);
    const reach = messierObjs.map((o) => Sky.messierReach(o.dec, p.lat));
    messierCache = { key, night, res, year, reach };
    return messierCache;
  }
  // Messier marathon: all 110 in one night, in observing order (2.49)
  if (!S.messier.slot) S.messier.slot = 4;
  if (!S.messier.mAlt) S.messier.mAlt = 10;
  let marathonCache = null, marNights = null; // this night's list; the best nights, for a place and settings
  const marNightsKey = (p) => [p.lat.toFixed(3), p.lon.toFixed(3), S.messier.slot, S.messier.mAlt, hzKeyAt(p)].join('|');
  function marathonHtml(p, ymd, T) {
    const st = S.messier, M = messierObjs, key = [p.lat.toFixed(3), p.lon.toFixed(3), ymd, st.slot, st.mAlt, hzKeyAt(p)].join('|');
    if (!marathonCache || marathonCache.key !== key) {
      let m = null; try { m = Sky.messierMarathon(M, Sky.localNoon(ymd, p.lon), p.lat, p.lon, { minAlt: st.mAlt, slotMin: st.slot, horizon: horizonAt(p) }); } catch (e) { /* leave empty */ }
      marathonCache = { key, m };
    }
    const m = marathonCache.m, opt = (v, list, unit) => list.map((x) => `<option value="${x}"${+v === x ? ' selected' : ''}>${x}${unit}</option>`).join('');
    let h = `<div class="row"><span>Minutes per object</span><select id="marSlot">${opt(st.slot, [2, 3, 4, 5, 6, 8, 10], ' min')}</select></div>`;
    h += `<div class="row"><span>Lowest altitude</span><select id="marAlt">${opt(st.mAlt, [5, 10, 15], '°')}</select></div>`;
    if (!m || !m.start) return h + '<p class="warn">It does not get dark enough for a marathon this night.</p>';
    const hardTxt = (i) => { const R = Sky.messierReach(M[i].dec, p.lat); return R.level === 'hard' || R.level === 'low' ? ` <span class="${R.level === 'hard' ? 'bad' : 'meh'}" title="Only ${Math.round(R.maxAlt)}° up at best from here">⚠</span>` : ''; };
    const pct = Math.round(m.moonFrac * 100), miss = m.missed.length;
    h += `<p><b class="${m.list.length >= 105 ? 'good' : m.list.length >= 95 ? 'meh' : 'bad'}">${m.list.length} of 110</b> fit in this night at ${st.slot} minutes each, from ${T(m.start)} to ${T(m.end)} (Sun 10° down). Moon ${pct}% lit${pct > 25 ? ': a marathon wants a night near new Moon' : ''}.</p>`;
    h += `<p class="small">Earliest to set goes first: start low in the west straight after sunset, sweep east through the night, and finish low in the east in the dawn. Each row is the time to start that object and the time it is gone by (sets below ${st.mAlt}°, drops behind your horizon or is lost in the dawn). Objects that never reach ${st.mAlt}° from here count when near their highest.</p>`;
    h += `<button id="marNights" style="width:100%;padding:10px;margin:4px 0">Find the best marathon nights from here</button><div id="marNightList">${marNights && marNights.key === marNightsKey(p) ? marathonNightsHtml(marNights.list) : ''}</div>`;
    h += `<button id="marCopy" style="width:100%;padding:10px;margin:4px 0">Copy the shooting list</button>`;
    h += `<table class="plan"><tr><th>#</th><th>Start</th><th>Object</th><th>Alt</th></tr>` + m.list.map((x, k) => {
      const o = M[x.i], urgent = x.until - x.t < 20 * 60e3 && !x.last;
      return `<tr data-mm="${k}"><td>${k + 1}</td><td>${T(x.t)}<br><span class="small${urgent ? ' bad' : ''}">gone ${T(x.until)}</span></td><td>${o.t ? thumbHtml(o.t, 36) : ''}<b>${o.id}</b>${hardTxt(x.i)}${o.name ? ' ' + esc(o.name) : ''}<br><span class="small">${esc(typeLabel(o.type))}${o.mag ? ` · mag ${o.mag}` : ''}</span></td><td>${Math.round(x.alt)}°<br><span class="small">${x.dir}</span></td></tr>`;
    }).join('') + '</table>';
    if (miss) {
      const why = { never: 'never rises here', day: 'not up in the dark this night', time: 'no time left before it sets: try fewer minutes each', dark: 'no darkness' };
      h += `<p class="small"><b style="color:var(--fg)">Missed (${miss}):</b> ` + m.missed.map((x) => `${M[x.i].id} (${why[x.why]})`).join(', ') + '.</p>';
    }
    return h;
  }
  function marathonNightsHtml(list) {
    if (!list.length) return '<p class="small">No marathon nights found.</p>';
    const top = Math.max(...list.map((x) => x.count));
    return '<p class="small">Best night near each new Moon in the coming year (tap one to plan it):</p><ul class="vis">' + list.map((x) =>
      `<li data-mn="${x.ymd}" style="cursor:pointer"><b class="${x.count === top ? 'good' : ''}">${fmtYmd(x.ymd, { weekday: 'short', year: 'numeric' })}</b>: ${x.count} of 110${x.count === top ? ' ★' : ''}, Moon ${Math.round(x.moonFrac * 100)}%${goMark}</li>`).join('') + '</ul>';
  }
  function wireMarathon(p, ymd, T) {
    const st = S.messier, m = marathonCache && marathonCache.m;
    if ($('marSlot')) $('marSlot').onchange = () => { st.slot = +$('marSlot').value; save(); renderMessier(false); };
    if ($('marAlt')) $('marAlt').onchange = () => { st.mAlt = +$('marAlt').value; save(); renderMessier(false); };
    const wireNights = () => $('marNightList').querySelectorAll('[data-mn]').forEach((li) => { li.onclick = () => { $('messierDate').value = li.dataset.mn; renderMessier(false); }; });
    if ($('marNights')) $('marNights').onclick = () => {
      $('marNightList').innerHTML = '<p class="small">Working it out…</p>';
      setTimeout(() => {
        let list = []; try { list = Sky.marathonNights(messierObjs, p.lat, p.lon, ymdLocal(new Date()), { minAlt: st.mAlt, slotMin: st.slot, horizon: horizonAt(p) }); } catch (e) { /* none */ }
        marNights = { key: marNightsKey(p), list };
        $('marNightList').innerHTML = marathonNightsHtml(list); wireNights();
      }, 30);
    };
    if ($('marNightList')) wireNights();
    if (!m) return;
    if ($('marCopy')) $('marCopy').onclick = () => {
      const txt = `Messier marathon, ${p.name}, night of ${fmtYmd(ymd, { weekday: 'short', year: 'numeric' })} (${st.slot} min each)\n` +
        m.list.map((x, k) => { const o = messierObjs[x.i]; return `${k + 1}. ${T(x.t)}  ${o.id}${o.name ? ' ' + o.name : ''}  ${Math.round(x.alt)}° ${x.dir}  (gone ${T(x.until)})`; }).join('\n') +
        (m.missed.length ? `\nMissed: ${m.missed.map((x) => messierObjs[x.i].id).join(', ')}` : '');
      const done = () => { $('marCopy').textContent = '✓ Copied'; setTimeout(() => { if ($('marCopy')) $('marCopy').textContent = 'Copy the shooting list'; }, 2000); };
      if (navigator.share && /Android|iPhone|iPad/.test(navigator.userAgent)) navigator.share({ title: 'Messier marathon', text: txt }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, () => {});
    };
    $('messierList').querySelectorAll('tr[data-mm]').forEach((tr) => { tr.onclick = () => {
      const x = m.list[+tr.dataset.mm], o = messierObjs[x.i];
      enterPlanView(x.t, 'messierBody');
      const t = o.t || { name: o.id + (o.name ? ' ' + o.name : ''), ra: o.ra, dec: o.dec, maj: o.maj, min: o.min, type: o.type, mag: o.mag };
      goTo(Object.assign({}, t, { v: t.v || Sky.raDecToVec(t.ra, t.dec) }));
    }; });
  }
  function renderMessier(scroll) {
    const box = $('messierBody'); if (!box) return;
    const p = messierPlace();
    if (!p) { box.innerHTML = '<p class="warn">Choose a place first: search for it above, or type its latitude and longitude.</p>'; return; }
    if (!$('messierDate')) {
      box.innerHTML = `<div class="row"><span>Night of</span><input type="date" id="messierDate"></div><div id="messierList"></div>`;
      $('messierDate').onchange = () => renderMessier(false);
    }
    if (!$('messierDate').value) $('messierDate').value = (planNights[planSel] && planNights[planSel].ymd) || $('planDate').value || ymdLocal(new Date());
    const ymd = $('messierDate').value, minAlt = +$('planMinAlt').value || 20, tz = p.tz, T = (d) => fmtTz(d, tz);
    const D = messierData(p, ymd, minAlt), M = messierObjs, st = S.messier;
    const up = (i) => D.res[i].hours >= 1, lvl = (i) => D.reach[i].level;
    const hard = M.map((o, i) => i).filter((i) => lvl(i) === 'hard' || lvl(i) === 'never'), low = M.map((o, i) => i).filter((i) => lvl(i) === 'low');
    const nUp = M.filter((o, i) => up(i)).length;
    const dark = D.night.samples.length ? `dark from ${T(D.night.start)} to ${T(D.night.end)}${D.night.limit < -17 ? '' : ' (it never gets fully dark: twilight times)'}` : 'it does not get dark enough this night';
    let h = `<p class="small"><b style="color:var(--fg)">${esc(p.name)}</b> (${latTxt(p.lat)}) · ${fmtYmd(ymd, { weekday: 'short' })} night, ${dark} · times in ${esc(tz.replace(/_/g, ' '))}. Up = at least ${minAlt}° high in darkness${horizonAt(p) ? ' and clear of your horizon' : ''}.</p>`;
    h += `<p><b>${nUp} of 110</b> are up for an hour or more this night.</p>`;
    if (hard.length || low.length) {
      const list = (ix) => ix.map((i) => M[i].id).join(', ');
      const southish = hard.concat(low).filter((i) => D.reach[i].dir === 'S').length >= hard.concat(low).length / 2;
      h += `<div class="warnbox"><p><b class="bad">⚠ Hard from ${latTxt(p.lat)}</b>`;
      if (hard.length) h += `<br><span class="bad">Under 20° at best:</span> ${list(hard)}`;
      if (low.length) h += `<br><span class="meh">20–30° at best:</span> ${list(low)}`;
      h += `</p><p class="small">These never climb high from here, so they sit in the thickest air and the most light pollution, and trees or buildings hide them easily. Catch them as they cross the meridian (due ${southish ? 'south' : 'north'}), on a clear, transparent night, from a site with a flat, dark ${southish ? 'southern' : 'northern'} horizon. Every degree of latitude you travel ${southish ? 'south' : 'north'} lifts them one degree higher. Each one's best dates are on its row below.</p></div>`;
    } else h += `<p class="small good">Every Messier object climbs above 30° from ${latTxt(p.lat)}.</p>`;
    const chip = (k, label) => `<button data-mf="${k}" class="${st.filter === k ? 'on' : ''}">${label}</button>`;
    h += `<div class="chips" id="messierChips">${chip('all', 'All 110')}${chip('up', `Up this night (${nUp})`)}${chip('hard', `Hard from here (${hard.length + low.length})`)}${chip('marathon', '🏃 Marathon')}</div>`;
    if (st.filter === 'marathon') {
      $('messierList').innerHTML = h + marathonHtml(p, ymd, T);
      $('messierList').querySelectorAll('[data-mf]').forEach((b) => { b.onclick = () => { st.filter = b.dataset.mf; save(); renderMessier(false); }; });
      wireMarathon(p, ymd, T);
      if (scroll) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    h += `<div class="row"><span>Sort by</span><select id="messierSort"><option value="num">Messier number</option><option value="time">Best time this night</option><option value="alt">Highest this night</option><option value="season">Best date</option></select></div>`;
    let idx = M.map((o, i) => i);
    if (st.filter === 'up') idx = idx.filter(up);
    else if (st.filter === 'hard') idx = idx.filter((i) => lvl(i) !== 'ok');
    const yr = D.year, B = messierBest(p);
    const by = { num: (i) => M[i].n, time: (i) => (up(i) ? D.res[i].at.getTime() : 9e15 + M[i].n), alt: (i) => -(up(i) ? D.res[i].bestAlt : -100 + D.res[i].hours),
      season: (i) => (B[i] ? Date.parse(B[i].best) : 9e15) + M[i].n };
    idx.sort((a, b) => by[st.sort](a) - by[st.sort](b));
    h += `<table class="plan"><tr><th>Object</th><th>This night</th></tr>` + idx.map((i) => {
      const o = M[i], r = D.res[i], R = D.reach[i], Y = yr.objs[i];
      const strip = yr.months.map((x, k) => `<span class="mstrip${Y.good[k] ? ' on' : Y.hours[k] > 0 ? ' some' : ''}" title="${MESSIER_MONTH[x.month]}: ${Y.hours[k].toFixed(1)} h">${MESSIER_MON[x.month]}</span>`).join('');
      const flag = R.level === 'never' ? `<br><span class="bad">⚠ Never rises from ${latTxt(p.lat)}</span>`
        : R.level === 'hard' ? `<br><span class="bad">⚠ Hard: only ${Math.round(R.maxAlt)}° up at best, due ${dirWord(R.dir)}</span>`
        : R.level === 'low' ? `<br><span class="meh">Low: ${Math.round(R.maxAlt)}° at best, due ${dirWord(R.dir)}</span>` : '';
      const b = B[i], best = !b ? '' : `<br><span class="small"><b style="color:var(--fg)">Best ${b.allYear ? 'all year' : `${dm(b.from)} – ${dm(b.to)}`}</b>, when it is highest (${Math.round(b.maxAlt)}° ${R.dir}) in full dark. Best night <a href="#" data-mb="${b.best}">${dm(b.best)}</a>, highest at ${T(b.at)}</span>`;
      const thr = Sky.messierMinAlt(o, minAlt, p.lat);
      let night;
      if (R.level === 'never') night = '<span class="small">Never up</span>';
      else if (r.hours > 0) night = `${T(r.from)}–<br>${T(r.to)}<br><span class="small">highest ${Math.round(r.bestAlt)}° ${r.dir} at ${T(r.at)}${thr < minAlt ? `; ${Math.round(thr)}°+ counts as up` : ''}${r.moonSep !== null && r.moonSep < 40 ? `; <span class="meh">Moon ${Math.round(r.moonSep)}° away</span>` : ''}</span>`;
      else night = `<span class="small">Not up in darkness${b ? `.<br>Best ${dm(b.best)}` : Y.best !== null ? `.<br>Best in ${MESSIER_MONTH[Y.best]}` : ''}</span>`;
      return `<tr data-m="${i}"><td>${o.t ? thumbHtml(o.t, 44) : ''}<b>${o.id}</b>${o.name ? ' ' + esc(o.name) : ''}<br><span class="small">${esc(typeLabel(o.type))}${o.mag ? ` · mag ${o.mag}` : ''}</span>${flag}${best}<br><span class="mstrips">${strip}</span></td><td>${night}</td></tr>`;
    }).join('') + '</table>';
    h += `<p class="small">Best = the dates it crosses the meridian (due south or north, its highest) while it is fully dark, and the night it does so in the middle of the dark hours; tap that date to plan it. Months: bright = well placed (1.5 h or more up in darkness on the 15th, near its best), dim = up a little. Tap an object to see it on the sky at its highest this night, or in its best month when it is not up. ⚠ Hard and Low use your place's latitude: an object's highest altitude is 90° minus the gap between its declination and your latitude.</p>`;
    $('messierList').innerHTML = h;
    $('messierSort').value = st.sort;
    $('messierSort').onchange = () => { st.sort = $('messierSort').value; save(); renderMessier(false); };
    $('messierList').querySelectorAll('[data-mf]').forEach((b) => { b.onclick = () => { st.filter = b.dataset.mf; save(); renderMessier(false); }; });
    $('messierList').querySelectorAll('[data-mb]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); e.stopPropagation(); $('messierDate').value = a.dataset.mb; renderMessier(true); }; });
    $('messierList').querySelectorAll('tr[data-m]').forEach((tr) => { tr.onclick = () => {
      const i = +tr.dataset.m, o = M[i], r = D.res[i], Y = yr.objs[i];
      const at = r.hours > 0 ? r.at : (B[i] && B[i].at) || Y.at || r.at || D.night.start || new Date(Sky.localNoon(ymd, p.lon).getTime() + 10 * 3600e3);
      enterPlanView(at, 'messierBody');
      const t = o.t || { name: o.id + (o.name ? ' ' + o.name : ''), ra: o.ra, dec: o.dec, maj: o.maj, min: o.min, type: o.type, mag: o.mag };
      goTo(Object.assign({}, t, { v: t.v || Sky.raDecToVec(t.ra, t.dec) }));
    }; });
    if (scroll) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('planMessier').onclick = () => {
    const box = $('messierBody'), open = box.hidden;
    box.hidden = !open; $('planMessier').textContent = open ? 'Hide the Messier planner' : '✦ Messier planner: all 110 objects';
    if (open) { box.innerHTML = '<p class="small">Working it out…</p>'; setTimeout(() => { box.innerHTML = ''; renderMessier(true); }, 30); }
  };
  $('planMinAlt').addEventListener('change', () => { if (!$('messierBody').hidden) renderMessier(false); });
  // Start-up choice: the live sky here, or plan ahead
  $('startAsk').checked = S.startAsk !== false;
  $('startAsk').onchange = () => { S.startAsk = $('startAsk').checked; save(); };
  $('startSkip').onchange = () => { S.startAsk = !$('startSkip').checked; $('startAsk').checked = S.startAsk; save(); };
  $('startNow').onclick = () => { $('startChoice').hidden = true; };
  $('startPlan').onclick = () => { $('startChoice').hidden = true; openPlan(); };
  if (S.startAsk !== false) $('startChoice').hidden = false;

  // coordinate choices (Layers)
  const COORDS = [['j2000', 'RA/Dec J2000'], ['jnow', 'RA/Dec of date'], ['altaz', 'Alt/Az'], ['gal', 'Galactic'], ['ecl', 'Ecliptic']];
  function renderCoordOpts() {
    $('coordChips').innerHTML = COORDS.map(([k, l]) => `<button data-c="${k}" class="${S.coords[k] ? 'on' : ''}">${l}</button>`).join('');
    $('coordChips').querySelectorAll('button').forEach((bt) => { bt.onclick = () => { S.coords[bt.dataset.c] = !S.coords[bt.dataset.c]; save(); renderCoordOpts(); }; });
    $('coordFmt').value = S.coords.fmt;
  }
  $('coordFmt').onchange = () => { S.coords.fmt = $('coordFmt').value; save(); };
  renderCoordOpts();

  // layer toggles
  $('toggles').innerHTML = LAYERS.map(([k, t]) => `<label><input type="checkbox" data-layer="${k}"> ${t}</label>`).join('');
  document.querySelectorAll('[data-layer]').forEach((el) => {
    el.checked = !!S.layers[el.dataset.layer];
    el.onchange = () => { S.layers[el.dataset.layer] = el.checked; save(); renderStatus(); dirty = true; if (el.dataset.layer === 'sats') { if (el.checked) loadSats('bright'); updateSats(); } };
  });
  // Which imaging targets are drawn: by catalogue, by kind, and by brightness and size. Search, Tonight and plans still use them all.
  const TCATS = [['core', 'Built-in targets (Messier, Caldwell, best NGC/IC)'], ['ngc', 'More NGC/IC objects'], ['sh2', 'Sharpless nebulae'], ['b', 'Barnard dark nebulae'], ['abell', 'Abell planetary nebulae']];
  const TKINDS = [['galaxy', 'Galaxies'], ['cluster', 'Star clusters'], ['nebula', 'Nebulae'], ['planetary', 'Planetary nebulae'], ['dark', 'Dark nebulae']];
  function renderTargetFilter() {
    const f = S.tfilt, nExtra = targets.filter((t) => t.extra).length, nQso = targets.filter((t) => t.quasar).length;
    const box = (grp, k, t) => `<label><input type="checkbox" data-tf="${grp}" data-k="${k}"${f[grp][k] !== false ? ' checked' : ''}> ${t}</label>`;
    const shown = targets.filter((t) => Sky.targetShown(t, f)).length;
    $('tfilt').innerHTML = `<p class="small">Catalogues${nExtra ? '' : ' (the last four come with the All you can eat download)'}</p>
      <div class="toggles">${TCATS.map(([k, t]) => box('cat', k, t)).join('')}</div>
      <p class="small">Kinds of object</p><div class="toggles">${TKINDS.map(([k, t]) => box('kind', k, t)).join('')}</div>
      <div class="row"><span>Hide fainter than</span><select id="tfMag" style="width:auto">${[[0, 'Show all'], [8, 'mag 8'], [9, 'mag 9'], [10, 'mag 10'], [11, 'mag 11'], [12, 'mag 12']].map(([v, t]) => `<option value="${v}"${+f.mag === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="row"><span>Hide smaller than</span><select id="tfSize" style="width:auto">${[[0, 'Show all'], [2, '2′'], [5, '5′'], [10, '10′'], [20, '20′'], [60, '1°']].map(([v, t]) => `<option value="${v}"${+f.size === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <h3>Quasars</h3><p class="small">The ${nQso} brightest quasars (to magnitude 16), drawn in pink: the cores of galaxies billions of light years away, powered by giant black holes. 3C 273 (magnitude 12.9) is the brightest; tap one for its redshift and how long its light has travelled.</p>
      <div class="toggles">${box('cat', 'qso', 'Show quasars')}</div>
      <div class="row"><span>Quasars brighter than</span><select id="tfQmag" style="width:auto">${[[0, 'mag 16 (all)'], [15, 'mag 15'], [14.5, 'mag 14.5'], [14, 'mag 14']].map(([v, t]) => `<option value="${v}"${+f.qmag === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <p class="small">Showing <b>${shown.toLocaleString('en')}</b> of ${targets.length.toLocaleString('en')} targets on the sky. Search, Tonight and the shooting plans still use them all. Nebulae and dark clouds with no known brightness are kept by the brightness limit.</p>
      <h3>Minor planets and asteroids</h3><p class="small">${astList.length ? `${astList.length} dwarf planets and asteroids, drawn as orange points: Ceres, Pluto and the other dwarf planets, the asteroids that get brighter than magnitude 12 in the coming year (Vesta, Pallas, Juno, Hygiea…), and near-Earth asteroids passing close enough to reach magnitude 15. ${astViews.filter(astShown).length} of them are shown now. Tap one for its distance, size and how fast it moves, with links to JPL's Small-Body Database. Orbits from JPL, updated ${astList.updated || 'weekly'}.` : 'The list of minor planets loads the first time the app is online.'}</p>
      <div class="toggles">${box('cat', 'ast', 'Show minor planets')}${box('cat', 'dwarf', 'Always show the dwarf planets, however faint')}${box('cat', 'neo', 'Near-Earth asteroids')}</div>
      <div class="row"><span>Minor planets brighter than</span><select id="tfAmag" style="width:auto">${[[0, 'Show all'], [14, 'mag 14'], [13, 'mag 13'], [12, 'mag 12'], [11, 'mag 11'], [10, 'mag 10'], [9, 'mag 9'], [8, 'mag 8']].map(([v, t]) => `<option value="${v}"${+f.amag === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
    $('tfilt').insertAdjacentHTML('beforeend', `<h3>Double and variable stars</h3><p class="small">${dblList.length ? `${dblList.length.toLocaleString('en')} double stars (teal pairs of rings) from the Washington Double Star Catalog and ${varList.length} variable stars (dashed pink rings, with their likely brightness now) from the General Catalogue of Variable Stars` : 'Double and variable stars load the first time the app is online'}, drawn once you zoom in (or choose a telescope). Tap one for its separation and colours, or its range, period and next eclipse or maximum. Tonight and the plans list eclipses, variables near their brightest and the showpiece doubles.</p>
      <div class="toggles">${box('cat', 'dbl', 'Double stars')}${box('cat', 'vars', 'Variable stars')}</div>
      <div class="row"><span>Doubles brighter than</span><select id="tfDmag" style="width:auto">${[[0, 'mag 7 (all)'], [6, 'mag 6'], [5, 'mag 5'], [4, 'mag 4']].map(([v, t]) => `<option value="${v}"${+f.dmag === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="row"><span>Doubles wider than</span><select id="tfDsep" style="width:auto">${[[0, 'any (1″)'], [2, '2″'], [5, '5″'], [10, '10″']].map(([v, t]) => `<option value="${v}"${+f.dsep === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="row"><span>Variables brighter than</span><select id="tfVmag" style="width:auto">${[[0, 'mag 8.5 (all)'], [7, 'mag 7'], [6, 'mag 6'], [5, 'mag 5']].map(([v, t]) => `<option value="${v}"${+f.vmag === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`);
    ['Dmag', 'Dsep', 'Vmag'].forEach((k) => { $('tf' + k).onchange = () => { f[k.toLowerCase()] = +$('tf' + k).value; save(); dirty = true; }; });
    $('tfilt').querySelectorAll('[data-tf]').forEach((el) => { el.onchange = () => { f[el.dataset.tf][el.dataset.k] = el.checked; save(); dirty = true; if (el.checked && /^(dbl|vars)$/.test(el.dataset.k)) loadStars2(); renderTargetFilter(); }; });
    $('tfMag').onchange = () => { f.mag = +$('tfMag').value; save(); dirty = true; renderTargetFilter(); };
    $('tfSize').onchange = () => { f.size = +$('tfSize').value; save(); dirty = true; renderTargetFilter(); };
    $('tfQmag').onchange = () => { f.qmag = +$('tfQmag').value; save(); dirty = true; renderTargetFilter(); };
    $('tfAmag').onchange = () => { f.amag = +$('tfAmag').value; save(); dirty = true; renderTargetFilter(); };
  }
  renderTargetFilter();
  // Satellites (Layers): Starlink on the sky, the frame's trail warning, passes in Tonight and the plans
  function renderSatOpts() {
    const el = $('satOpts'); if (!el) return;
    const b = satData.bright, sl = satData.starlink, age = (d) => { const a = satAge(d); return a === null ? 'not loaded yet' : a ? `${a} day${a > 1 ? 's' : ''} old` : 'from today'; };
    const box = (k, t) => `<label><input type="checkbox" data-sat="${k}"${S.sat[k] ? ' checked' : ''}> ${t}</label>`;
    el.innerHTML = `<p class="small">With <b>Satellites</b> on (above), the International Space Station, China's Tiangong station, Hubble and about ${b.list.length > 20 ? b.list.length : 150} of the brightest satellites and rocket stages are drawn as green points moving across the sky while they are in sunlight and it is dark enough to see them. Tap one for its height, brightness and next passes.</p>
      <div class="toggles">${box('starlink', 'Starlink on the sky')}${box('warn', 'Starlink trail warning for the telescope frame')}${box('passes', 'Passes and Starlink times in Tonight and plans')}</div>
      <p class="small">The trail warning checks all ${sl.list.length ? sl.list.length.toLocaleString('en') : '10,000 or so'} Starlink satellites and the bright ones over the next 30 minutes, and lists any that will cross your telescope's frame in sunlight (under the frame's name). Tonight and each planned night show bright satellite passes (up to a week ahead) and when Starlink trails are fewest.</p>
      <p class="small">Orbits from <a href="https://celestrak.org" target="_blank" rel="noopener">CelesTrak</a> (Dr T.S. Kelso): bright satellites ${age(b)}, Starlink ${age(sl)}. When online the app fetches fresh ones at most every 12 hours, and keeps them for offline use. Times are good to a minute or so for orbits a few days old; Starlink satellites manoeuvre often, so treat their times as a guide.</p>`;
    el.querySelectorAll('[data-sat]').forEach((c) => { c.onchange = () => {
      S.sat[c.dataset.sat] = c.checked; save(); satUp = null; satWarn.key = ''; satPassCache.clear();
      if (c.checked && c.dataset.sat !== 'passes') loadSats('starlink');
      updateSats(); dirty = true;
    }; });
  }
  renderSatOpts();
  // Session log (Layers, and the Log button)
  (function renderLogOpts() {
    const el = $('logOpts'); if (!el) return;
    el.innerHTML = `<div class="row"><span>Session log (the Log button)</span><input type="checkbox" id="logOn"${S.logOn ? ' checked' : ''}></div>
      <p class="small">Record what you shot, where and with which rig: target, start time, telescope (your own rigs included), filter, subs, gain, seeing and notes, with the place, Bortle and Moon filled in. It adds up the integration time per target over all nights, and exports as CSV or a JSON backup.</p>`;
    const apply = () => { if ($('logBtn')) $('logBtn').hidden = !S.logOn; };
    $('logOn').onchange = () => { S.logOn = $('logOn').checked; save(); apply(); };
    apply();
  })();
  if ($('logBtn')) $('logBtn').onclick = () => { renderLog(); openSheet('logSheet'); };
  // Mount and plate solving (Scope sheet)
  (function renderMountOpts() {
    const el = $('mountOpts'); if (!el) return;
    el.innerHTML = `<div class="row"><span>“Mount / plate solve” buttons</span><input type="checkbox" id="mountOn"${S.mount ? ' checked' : ''}></div>
      <p class="small">Adds a button to every info box, and <b>Mount</b> to the telescope bar, with the target's (or the frame centre's) J2000 and JNow coordinates to copy into ASIAIR, N.I.N.A., Ekos or SkySafari, the frame rotation, every mosaic panel's centre, a CSV download and a link to share.</p>`;
    $('mountOn').onchange = () => { S.mount = $('mountOn').checked; save(); renderScopeBar(); };
  })();
  if ($('scopeCoordsBtn')) $('scopeCoordsBtn').onclick = () => { if (!lastFrameCentre || !M) return; openMount(S.frameLock ? S.frameLock.name : 'Frame centre', Sky.mulMtV(M, lastFrameCentre), true); };
  // Eclipses and occultations (Layers)
  (function renderEvOpts() {
    const el = $('evOpts'); if (!el) return;
    el.innerHTML = `<div class="row"><span>Eclipses and occultations in Tonight and plans</span><input type="checkbox" id="evOn"${S.events ? ' checked' : ''}></div>
      <p class="small">Lunar and solar eclipses seen from where you are, and the Moon passing in front of planets, the bright stars, the Pleiades and the Beehive, with the times it covers and uncovers them. Tonight also lists what is coming up from here (occultations in the next two months, eclipses in the next few years).</p>`;
    $('evOn').onchange = () => { S.events = $('evOn').checked; save(); evCache.clear(); if ($('infoSheet').classList.contains('open')) renderInfo(); };
  })();
  // Your own horizon (Layers): mark trees, roofs and hills on the sky, saved for this place
  function hzDraft(pts) { hzEdit.pts = pts; hzEdit.hz = Sky.makeHorizon(pts); hzLabel(); dirty = true; }
  function hzPush() { hzEdit.hist.push(hzEdit.pts.map((q) => q.slice())); if (hzEdit.hist.length > 60) hzEdit.hist.shift(); }
  function hzAdd(az, alt) { hzPush(); hzDraft(hzEdit.pts.concat([[Math.round(wrap360(az) * 10) / 10, Math.round(clamp(alt, -2, 89) * 10) / 10]])); }
  function hzLabel() {
    const n = hzEdit.pts.length, hz = hzEdit.hz, ph = hzEdit.shots.length;
    $('hzTrace').hidden = !hzEdit.panoPx || !!hzCam || !!hzEdit.imp; $('hzImport').hidden = !!hzCam || !!hzEdit.imp;
    $('hzRetakeBtn').hidden = !hzCam; $('hzHighBtn').hidden = !hzCam; $('hzHelpBtn').classList.toggle('on', !!hzEdit.help);
    if (hzEdit.help) {
      $('hzLbl').innerHTML = `<b>How to take your horizon photos</b> (best in daylight)<br>
        1. Stand at the telescope and hold the phone upright at eye height. Keep it over the same spot all the way round.<br>
        2. Face north: the arrow and “Turn left / right” show the way. Hold still on the circle and photo 1 is taken by itself.<br>
        3. Turn right 30° to the next circle, hold still, and repeat for all 12. Keep the phone level: the prompt tells you to tilt up or down, or to turn it if it leans.<br>
        4. Tall palms, trees or a roof cut off at the top of the photo? Face them and press <b>High photo ▲</b>: tilt up as told and one more photo is taken above the level one, shown as an outer segment on the ring. Then carry on round.<br>
        5. The ring (top right) fills in green as each photo is taken; yellow is the next one, and the needle is where the phone points. Tap a green segment twice to retake that photo, or press <b>Retake last</b>.<br>
        6. If the stars and lines slide against the camera picture as you turn, move <b>Camera field</b> until they stay put.<br>
        7. When the ring is all green, tap <b>Camera</b> to stop, then <b>Trace skyline</b>, check it, and <b>Save</b>.<br>
        Tap <b>Help</b> again to close this.`;
      return;
    }
    $('hzAlignRow').hidden = !hzEdit.imp;
    if (hzEdit.imp) {
      const m = hzEdit.imp.m;
      document.querySelectorAll('#hzAlignRow [data-hzwide]').forEach((b) => { b.hidden = m.sphere; });
      $('hzLbl').innerHTML = `<b>Line up your photo</b>${m.sphere ? ' (photo sphere' + (m.heading ? ', its compass direction is already set' : '') + ')' : ` (panorama, ${Math.round(m.degX * hzEdit.imp.w)}° wide)`}. Turn it until something you know the direction of sits in its true direction (N, E, S and W are marked on the sky; in Follow mode, aim the phone at it), and move it up or down until the far horizon sits on the 0° line.${m.sphere ? '' : ' Use Width if the photo is stretched or squeezed compared with the sky.'} Then tap Done and Trace skyline.`;
      return;
    }
    if (hzCam) {
      $('hzLbl').innerHTML = `<b>${esc(hzEdit.rec.name)}</b>: ${ph} photo${ph === 1 ? '' : 's'} this time. Stand at the telescope and hold the phone upright at eye height over the same spot. Start facing north, then turn right 30° at a time for 12 photos, keeping the phone level. Hold still on each circle and the photo is taken by itself (or press <b>Photo</b>). Best in daylight. When done, tap Camera to stop and mark the skyline on the photo.`;
      return;
    }
    $('hzLbl').innerHTML = `<b>${esc(hzEdit.rec.name)}</b>: ${n} mark${n === 1 ? '' : 's'}${n ? `, highest ${Math.round(hz.max)}°` : ''}${hzEdit.panoPx ? ', on your 360° photo' : ''}. Mark the top and corners of each tree, roof or hill, and where it starts and ends, in any order. Tap a mark to remove it. ` +
      (hzEdit.panoPx ? '<b>Trace skyline</b> finds it on the photo for you; then add or remove marks where it went wrong. ' : 'Or tap <b>Camera</b> to take photos all round and mark the skyline on them. ') + (S.view === 'follow' ? 'Aim the circle at the skyline and press <b>Mark centre</b>.' : 'Tap on the sky, or drag the cross onto the skyline and press <b>Mark centre</b>. Follow mode lets you aim the phone at the real skyline.');
  }
  function hzTap(x, y) {
    if (hzCam && hzCam.ring && hzCam.targets && Math.hypot(x - hzCam.ring.x, y - hzCam.ring.y) < hzCam.ring.R + 16 * DPR) {
      const az = wrap360(Math.atan2(x - hzCam.ring.x, -(y - hzCam.ring.y)) * R2D), T = hzCam.targets, t = T[Math.round(az / hzCam.spacing) % T.length];
      if (!t.done) return;
      if (hzCam.retakeAsk && hzCam.retakeAsk.t === t && Date.now() - hzCam.retakeAsk.at < 4000) { hzCam.retakeAsk = null; hzRetake(t); }
      else { hzCam.retakeAsk = { t, at: Date.now() }; hzFlash('Tap it again to retake that photo', true); }
      return;
    }
    if (!lastView) return;
    const { cam, k } = lastView, cx = W / 2, cy = H / 2;
    for (let i = 0; i < hzEdit.pts.length; i++) {
      const p = Sky.project(Sky.azAltToEnu(hzEdit.pts[i][0], hzEdit.pts[i][1]), cam);
      if (p && p.z > 0 && Math.hypot(cx + p.x * k - x, cy - p.y * k - y) < 22 * DPR) { hzPush(); hzDraft(hzEdit.pts.filter((_, j) => j !== i)); return; }
    }
    const a = Sky.enuToAzAlt(Sky.unproject((x - cx) / k, (cy - y) / k, cam));
    hzAdd(a.az, a.alt);
  }
  function hzStartEdit(rec) {
    const L = loc();
    if (!rec) {
      if (!L) { const el = $('hzHereMsg'); if (el) el.textContent = 'Needs a location first.'; return; }
      rec = horizonRecAt(L) || { id: 'h' + Date.now().toString(36), name: `My horizon ${horizons.length + 1}`, lat: +L.lat.toFixed(5), lon: +L.lon.toFixed(5), pts: [], at: 0 };
    }
    hzEdit = { rec, hist: [], shots: [], pano: null, panoPx: null, panoNew: false };
    if (rec.pano) hzPanoLoad(rec.id).then((px) => { if (hzEdit && hzEdit.rec === rec && px && !hzEdit.pano) { hzEdit.pano = Sky.panoFromPixels(px); hzEdit.panoPx = px; hzLabel(); dirty = true; } }).catch(() => {});
    hzDraft(rec.pts.map((q) => q.slice()));
    closePopup(); selected = null; sheets.forEach((id) => $(id).classList.remove('open'));
    document.body.classList.add('hzedit'); $('hzBar').hidden = false; $('scopeBar').hidden = true;
    if (S.view !== 'follow' && S.fov > 100) S.fov = 90;
    dirty = true;
  }
  async function hzStop(keep) {
    if (!hzEdit) return;
    hzCamStop();
    if (hzEdit.imp) hzEdit.imp = null;
    if (keep) {
      const r = hzEdit.rec, px = hzEdit.panoNew && hzEdit.panoPx;
      r.pts = hzEdit.pts.slice().sort((a, b) => a[0] - b[0]); r.at = Date.now();
      if (!horizons.includes(r)) horizons.push(r);
      if (px) {
        try { const b = await hzPanoBlob(px); await hzPanoIo('readwrite', (st) => st.put(b, r.id)); r.pano = true; panoShown = { key: r.id + '@' + r.at, px, loading: '' }; }
        catch (e) { $('hzLbl').textContent = 'Could not save the photo on this phone (storage full?). The marks were saved.'; }
      }
      hzSave();
    }
    hzEdit = null; document.body.classList.remove('hzedit'); $('hzBar').hidden = true;
    renderScopeBar(); renderHzOpts(); dirty = true;
  }
  function hzSave() {
    try { localStorage.setItem(HZ_KEY, JSON.stringify(horizons)); } catch (e) { /* storage full */ }
    hzCache.clear(); bestKey = ''; planTripCache = null; dirty = true;
  }
  // The phone camera behind the sky while marking (Follow mode), and photos all round blended into a 360° panorama
  async function hzCamStart() {
    if (hzCam || !hzEdit) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('hzLbl').textContent = 'This browser can’t use the camera.'; return; }
    if (S.view !== 'follow') setView('follow'); // now, while the tap still counts (iPhone asks for motion access)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      const video = document.createElement('video');
      video.id = 'hzVideo'; video.playsInline = true; video.muted = true; video.srcObject = stream;
      video.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;background:#000';
      canvas.before(video); await video.play();
      // base: the horizon's photo before this round (kept under the new photos); frames: this round's photos, so one can be retaken
      hzCam = { video, stream, hist: [], lastShot: 0, base: hzEdit.panoPx ? hzEdit.panoPx.slice() : null, extra: [], flash: null }; camFovPrev = S.fov;
      $('hzCamBtn').classList.add('on'); $('hzSnap').hidden = false; $('hzCamRow').hidden = false; hzFovShow(); hzLabel(); dirty = true;
    } catch (e) {
      $('hzLbl').textContent = 'The camera is not available: ' + (e && e.name === 'NotAllowedError' ? 'allow camera access for Astro Traveller and try again.' : (e && e.message) || 'unknown error.');
    }
  }
  function hzCamStop() {
    if (!hzCam) return;
    hzCam.stream.getTracks().forEach((t) => t.stop()); hzCam.video.remove(); hzCam = null;
    if (camFovPrev) S.fov = camFovPrev;
    $('hzCamBtn').classList.remove('on'); $('hzSnap').hidden = true; $('hzCamRow').hidden = true;
    if (hzEdit) hzLabel(); dirty = true;
  }
  // The camera's focal length in its own pixels, and the sky's zoom set to match the picture on screen.
  function hzCamGeom() {
    const v = hzCam && hzCam.video, vw = v && v.videoWidth, vh = v && v.videoHeight;
    if (!vw || !vh) return null;
    const fv = vw / 2 / Math.tan(S.camFov * D2R / 2), c = Math.max(W / vw, H / vh);
    return { vw, vh, fv, fs: fv * c, hfov: S.camFov, vfov: 2 * Math.atan(vh / 2 / fv) * R2D };
  }
  function hzCamFit() { const g = hzCamGeom(); if (g) S.fov = 4 * Math.atan(Math.min(W, H) / g.fs / 4) * R2D; }
  function hzFovShow() { $('hzFov').value = S.camFov; $('hzFovLbl').textContent = `${S.camFov}°`; }
  $('hzFov').oninput = () => { S.camFov = +$('hzFov').value; save(); hzFovShow(); if (hzCam) hzCam.targets = null; dirty = true; };
  const hzFlash = (text, good) => { if (hzCam) { hzCam.flash = { text, good, until: performance.now() + 1800 }; dirty = true; } };
  function hzSnap() {
    const g = hzCamGeom(); if (!g || !orientCam || !hzEdit) return false;
    const sc = Math.min(1, 480 / Math.max(g.vw, g.vh)), w = Math.round(g.vw * sc), h = Math.round(g.vh * sc);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const gx = c.getContext('2d', { willReadFrequently: true }); gx.drawImage(hzCam.video, 0, 0, w, h);
    const data = gx.getImageData(0, 0, w, h).data;
    hzCam.lastShot = performance.now();
    // too dark to show the skyline: don't keep it
    let L = 0, n = 0; for (let o = 0; o < data.length; o += 64) { L += 0.3 * data[o] + 0.55 * data[o + 1] + 0.15 * data[o + 2]; n++; }
    if (L / n < 18) { hzFlash('Too dark to see the skyline: try in daylight', false); return false; }
    const cam = { f: orientCam.f.slice(), r: orientCam.r.slice(), u: orientCam.u.slice() }, frame = { data, w, h, f: g.fv * sc, cam, at: Date.now() };
    // which of the twelve this photo is (the nearest circle within a third of the way to the next)
    let t = null;
    for (const x of hzAllTargets()) if (angDeg(cam.f, x.v) < 0.35 * hzCam.spacing && (!t || angDeg(cam.f, x.v) < angDeg(cam.f, t.v))) t = x;
    if (t) { const redo = !!t.frame; t.frame = frame; t.done = true; if (redo) hzRebuild(); else hzAddFrame(frame); }
    else { hzCam.extra.push(frame); hzAddFrame(frame); }
    hzEdit.shots.push(cam.f);
    const T = hzCam.targets, k = T ? T.filter((x) => x.done).length : 0;
    if (t && t.high && hzCam.focus === t) hzCam.focus = null;
    hzFlash(t && t.high ? 'High photo ✓ Back to the level row' : t ? (k === T.length ? 'All 12 photos taken ✓' : `Photo ${k} of ${T.length} ✓`) : 'Photo added ✓', true);
    if (navigator.vibrate) navigator.vibrate(30);
    hzLabel(); dirty = true; return true;
  }
  function hzAddFrame(frame) {
    if (!hzEdit.pano) hzEdit.pano = hzCam.base ? Sky.panoFromPixels(hzCam.base) : Sky.newPano();
    Sky.panoAdd(hzEdit.pano, frame);
    hzEdit.panoPx = Sky.panoPixels(hzEdit.pano, hzEdit.panoPx); hzEdit.panoNew = true;
  }
  // the panorama again from the photo it started from and this round's photos (after one is retaken or dropped)
  function hzRebuild() {
    hzEdit.pano = hzCam.base ? Sky.panoFromPixels(hzCam.base) : Sky.newPano();
    const frames = hzCam.extra.concat(hzAllTargets().filter((t) => t.frame).map((t) => t.frame));
    for (const fr of frames) Sky.panoAdd(hzEdit.pano, fr);
    hzEdit.panoPx = hzCam.base || frames.length ? Sky.panoPixels(hzEdit.pano) : null;
    if (!hzEdit.panoPx) hzEdit.pano = null;
    hzEdit.panoNew = true; dirty = true;
  }
  // Retake a photo: drop it and go back to its circle
  function hzRetake(t) {
    if (!hzCam || !t) return;
    t.done = false; t.frame = null; hzCam.lastShot = performance.now(); hzRebuild();
    if (t.high) hzCam.focus = t;
    hzFlash(`Retake: turn to the ${t.high ? 'high ' : ''}${['north', 'NNE', 'ENE', 'east', 'ESE', 'SSE', 'south', 'SSW', 'WSW', 'west', 'WNW', 'NNW'][Math.round(t.az / 30) % 12]} circle`, true);
    hzLabel();
  }
  // Guided photos: twelve shots, starting facing north and turning right 30° each time, with the phone level (camera on
  // the horizon, not tilted up or down, not leaning). The app says which way to turn and corrects the tilt and lean,
  // and takes the photo itself once you hold still on the point.
  const angDeg = (a, b) => Math.acos(clamp(Sky.dot(a, b), -1, 1)) * R2D;
  function hzTargets() {
    if (hzCam.targets) return hzCam.targets;
    if (!hzCamGeom()) return null;
    const n = 12, alt = 0;
    hzCam.targets = Array.from({ length: n }, (_, i) => ({ az: i * 360 / n, alt, v: Sky.azAltToEnu(i * 360 / n, alt), done: false }));
    hzCam.spacing = 360 / n;
    return hzCam.targets;
  }
  const hzAllTargets = () => (hzCam && hzCam.targets ? hzCam.targets.concat(hzCam.high || []) : []);
  // High photo: for tall trees or roofs in the direction you face, one more photo tilted up above the level one
  function hzHigh() {
    if (!hzCam || !orientCam || !hzTargets()) return;
    const g = hzCamGeom(), alt = Math.round(clamp(g.vfov * 0.6, 30, 50)), az = (Math.round(Sky.enuToAzAlt(orientCam.f).az / 30) % 12) * 30;
    hzCam.high = hzCam.high || [];
    let t = hzCam.high.find((x) => x.az === az);
    if (!t) { t = { az, alt, v: Sky.azAltToEnu(az, alt), done: false, high: true }; hzCam.high.push(t); }
    else if (t.done) { hzRetake(t); return; }
    hzCam.focus = t; hzCam.lastShot = performance.now(); dirty = true;
  }
  // What to do next: {t (target), text, ok (on the point, upright)}
  function hzGuide() {
    const T = hzTargets(); if (!T || !orientCam) return null;
    const cur = Sky.enuToAzAlt(orientCam.f), left = T.filter((t) => !t.done);
    if (!left.length && !(hzCam.focus && !hzCam.focus.done)) return { t: null, text: `All ${T.length} photos taken ✓`, sub: 'Tap Camera to stop, then mark the skyline on the photo', ok: true };
    const dAzOf = (t) => ((t.az - cur.az + 540) % 360) - 180;
    // in order: north first, then 30° to the right each time; a high photo you asked for comes first
    const t = hzCam.focus && !hzCam.focus.done ? hzCam.focus : left[0];
    const roll = Math.atan2(orientCam.r[2], orientCam.u[2]) * R2D, dAz = dAzOf(t), dAlt = t.alt - cur.alt, done = T.length - left.length;
    let text;
    const dir = ['north', 'NNE', 'ENE', 'east', 'ESE', 'SSE', 'south', 'SSW', 'WSW', 'west', 'WNW', 'NNW'][Math.round(t.az / 30) % 12];
    if (cur.alt < -50 || cur.alt > 70) text = 'Hold the phone upright, camera facing the horizon';
    else if (t.high && Math.abs(dAz) > 3) text = `High photo: turn ${dAz > 0 ? 'right' : 'left'} ${Math.round(Math.abs(dAz))}° to ${dir}`;
    else if (t.high && Math.abs(dAlt) > 3) text = `High photo: tilt ${dAlt > 0 ? 'up' : 'down'} ${Math.round(Math.abs(dAlt))}°`;
    else if (Math.abs(dAz) > 3) text = done === 0 ? `Face north: turn ${dAz > 0 ? 'right' : 'left'} ${Math.round(Math.abs(dAz))}°` : `Turn ${dAz > 0 ? 'right' : 'left'} ${Math.round(Math.abs(dAz))}° to ${dir}`;
    else if (Math.abs(dAlt) > 3) text = `Keep it level: tilt ${dAlt > 0 ? 'up' : 'down'} ${Math.round(Math.abs(dAlt))}°`;
    else if (Math.abs(roll) > 3) text = `Keep it level: turn it ${roll > 0 ? 'clockwise' : 'anticlockwise'} ${Math.round(Math.abs(roll))}°`;
    else text = 'Hold still…';
    return { t, text, done, n: T.length, ok: angDeg(orientCam.f, t.v) <= 3 && Math.abs(roll) <= 3 };
  }
  function hzAutoShot() {
    if (!hzCam || !hzEdit || !orientCam) return;
    const t = performance.now(), f = orientCam.f, H0 = hzCam.hist;
    H0.push({ t, f: f.slice() }); while (H0.length && t - H0[0].t > 500) H0.shift();
    const gd = hzGuide(); hzCam.guide = gd;
    if (!gd || !gd.t || !gd.ok || t - hzCam.lastShot < 1200 || H0.length < 5 || H0[0].t > t - 450) return;
    if (H0.some((x) => angDeg(x.f, f) > 0.6)) return;
    hzSnap();
  }
  // The aiming points and what to do next, drawn over the camera picture
  // The 360° ring: twelve segments, north at the top, turning green as each photo is taken; the needle is where the
  // phone points. Tap a green segment twice to retake that photo.
  function drawHzRing(T, gd) {
    const R = 36 * DPR, x = W - R - 14 * DPR, y = 205 * DPR, n = T.length, gap = 4;
    hzCam.ring = { x, y, R };
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x, y, R + 14 * DPR, 0, 2 * Math.PI); ctx.fill();
    ctx.lineWidth = 9 * DPR; ctx.lineCap = 'butt';
    T.forEach((t, i) => {
      const a0 = (t.az - 180 / n + gap / 2 - 90) * D2R, a1 = (t.az + 180 / n - gap / 2 - 90) * D2R;
      ctx.strokeStyle = hzCam.retakeAsk && hzCam.retakeAsk.t === t ? '#ff9c8c' : t.done ? '#3ecf6a' : gd && gd.t === t ? '#ffcf6e' : 'rgba(200,205,220,0.35)';
      ctx.beginPath(); ctx.arc(x, y, R, a0, a1); ctx.stroke();
    });
    for (const t of hzCam.high || []) {
      ctx.lineWidth = 5 * DPR; ctx.strokeStyle = t.done ? '#3ecf6a' : gd && gd.t === t ? '#ffcf6e' : 'rgba(200,205,220,0.35)';
      ctx.beginPath(); ctx.arc(x, y, R + 9 * DPR, (t.az - 180 / n + gap / 2 - 90) * D2R, (t.az + 180 / n - gap / 2 - 90) * D2R); ctx.stroke();
    }
    if (orientCam) {
      const az = Sky.enuToAzAlt(orientCam.f).az, a = (az - 90) * D2R;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * DPR; ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (R - 8 * DPR), y + Math.sin(a) * (R - 8 * DPR)); ctx.stroke();
    }
    const k = T.filter((t) => t.done).length;
    ctx.textAlign = 'center';
    label(k === n ? '360°' : `${k}/${n}`, x, y + 5 * DPR, k === n ? '#3ecf6a' : '#d8dde8', 'bold ' + Math.round(13 * DPR) + 'px system-ui, sans-serif');
    label('N', x, y - R - 13 * DPR, '#ffcf6e', 'bold ' + Math.round(11 * DPR) + 'px system-ui, sans-serif');
    ctx.textAlign = 'left';
  }
  function drawHzGuide(P, cx, cy, fs) {
    const T = hzCam.targets; let gd = hzCam.guide; if (!T) return;
    const TT = hzAllTargets();
    const k = scale(), rPx = Math.max(10 * DPR, 2 * Math.tan(2.5 * D2R / 2) * k);
    for (const t of TT) {
      const p = P(t.v); if (!p || p.z <= 0) continue;
      const next = gd && gd.t === t;
      ctx.lineWidth = (next ? 3 : 1.5) * DPR; ctx.strokeStyle = t.done ? 'rgba(120,230,140,0.9)' : next ? '#ffcf6e' : 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(p.x, p.y, next ? rPx * 1.3 : rPx, 0, 2 * Math.PI); ctx.stroke();
      if (t.done) { ctx.beginPath(); ctx.moveTo(p.x - rPx * 0.45, p.y); ctx.lineTo(p.x - rPx * 0.1, p.y + rPx * 0.35); ctx.lineTo(p.x + rPx * 0.5, p.y - rPx * 0.35); ctx.stroke(); }
    }
    if (!gd) return;
    if (gd.t) { // an arrow from the centre towards the next point
      const p = P(gd.t.v);
      let dx = p && p.z > 0 ? p.x - cx : (((gd.t.az - Sky.enuToAzAlt(orientCam.f).az + 540) % 360) - 180), dy = p && p.z > 0 ? p.y - cy : 0;
      const L = Math.hypot(dx, dy);
      if (L > 40 * DPR) {
        dx /= L; dy /= L; const a0 = 30 * DPR, a1 = Math.min(L - rPx * 1.5, 110 * DPR);
        ctx.strokeStyle = '#ffcf6e'; ctx.fillStyle = '#ffcf6e'; ctx.lineWidth = 4 * DPR;
        ctx.beginPath(); ctx.moveTo(cx + dx * a0, cy + dy * a0); ctx.lineTo(cx + dx * a1, cy + dy * a1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + dx * (a1 + 14 * DPR), cy + dy * (a1 + 14 * DPR));
        ctx.lineTo(cx + dx * a1 - dy * 10 * DPR, cy + dy * a1 + dx * 10 * DPR); ctx.lineTo(cx + dx * a1 + dy * 10 * DPR, cy + dy * a1 - dx * 10 * DPR); ctx.fill();
      }
    }
    drawHzRing(T, gd);
    ctx.textAlign = 'center';
    const y = 120 * DPR, fl = hzCam.flash && performance.now() < hzCam.flash.until ? hzCam.flash : null;
    if (fl) gd = { text: fl.text, ok: fl.good, sub: fl.good ? 'The ring shows your progress' : 'Photo not kept' };
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.font = 'bold ' + fs(20); const tw = ctx.measureText(gd.text).width;
    const sub = gd.sub || (gd.t && gd.t.high ? 'High photo for tall trees or roofs · keep the phone over the same spot' : `Photo ${gd.done + 1} of ${gd.n} · keep the phone level, over the same spot`);
    ctx.font = fs(13); const bw = Math.max(tw, ctx.measureText(sub).width);
    ctx.fillRect(cx - bw / 2 - 12 * DPR, y - 26 * DPR, bw + 24 * DPR, 56 * DPR);
    label(gd.text, cx, y, gd.ok ? '#8fe39a' : fl ? '#ff9c8c' : '#ffcf6e', 'bold ' + fs(20));
    label(sub, cx, y + 22 * DPR, '#d8dde8', fs(13));
    ctx.textAlign = 'left';
  }
  $('hzTrace').onclick = () => {
    if (!hzEdit || !hzEdit.panoPx) return;
    const pts = Sky.traceSkyline(hzEdit.panoPx);
    if (!pts.length) { $('hzLbl').textContent = 'Could not find the sky on the photo: it needs daylight photos with open sky in their upper part. Mark the skyline by tapping instead.'; return; }
    hzPush(); hzDraft(pts.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]));
  };
  // Import a panorama or photo sphere you already have (phone pano mode, Google Camera photo sphere, a 360° camera)
  $('hzImport').onclick = () => { $('hzFile').value = ''; $('hzFile').click(); };
  $('hzFile').onchange = async () => {
    const f = $('hzFile').files[0]; if (!f || !hzEdit) return;
    try {
      // photo sphere tags sit in the XMP near the start of the JPEG
      const head = await f.slice(0, 256 * 1024).text(), gp = Sky.parseGPano(head);
      const bmp = await createImageBitmap(f), sc = Math.min(1, 4096 / bmp.width, 2048 / bmp.height);
      const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc), c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, w, h);
      const m = Sky.panoImportMap(bmp.width, bmp.height, gp, 180);
      // the map is in the original's pixels; the copy is scaled by sc
      m.degX /= sc; m.degY /= sc;
      hzEdit.imp = { data: g.getImageData(0, 0, w, h).data, w, h, m, before: hzEdit.panoPx };
      if (S.view === 'follow' && !hzCam) setView('S');
      hzImpDraw();
    } catch (e) { $('hzLbl').textContent = 'Could not open that picture: ' + ((e && e.message) || 'unknown error'); }
  };
  function hzImpDraw() {
    const I = hzEdit.imp; I.m.az0 = wrap360(I.m.az0);
    hzEdit.panoPx = Sky.panoFromImage({ data: I.data, w: I.w, h: I.h }, I.m); hzEdit.pano = Sky.panoFromPixels(hzEdit.panoPx); hzEdit.panoNew = true;
    hzLabel(); dirty = true;
  }
  document.querySelectorAll('#hzAlignRow [data-hza]').forEach((b) => { b.onclick = () => { if (!hzEdit || !hzEdit.imp) return; hzEdit.imp.m.az0 += +b.dataset.hza; hzImpDraw(); }; });
  document.querySelectorAll('#hzAlignRow [data-hzv]').forEach((b) => { b.onclick = () => { if (!hzEdit || !hzEdit.imp) return; hzEdit.imp.m.altTop += 0.5 * +b.dataset.hzv; hzImpDraw(); }; });
  document.querySelectorAll('#hzAlignRow [data-hzw]').forEach((b) => { b.onclick = () => {
    const I = hzEdit && hzEdit.imp; if (!I || I.m.sphere) return;
    const span = clamp(I.m.degX * I.w + +b.dataset.hzw, 30, 360), mid = I.m.az0 + I.m.degX * I.w / 2, midAlt = I.m.altTop - I.m.degY * I.h / 2;
    I.m.degX = I.m.degY = span / I.w; I.m.az0 = mid - span / 2; I.m.altTop = midAlt + I.m.degY * I.h / 2; hzImpDraw();
  }; });
  $('hzAlignOk').onclick = () => { if (!hzEdit) return; hzEdit.imp = null; hzLabel(); dirty = true; };
  $('hzCamBtn').onclick = () => { if (hzCam) hzCamStop(); else hzCamStart(); };
  $('hzSnap').onclick = () => hzSnap();
  $('hzRetakeBtn').onclick = () => {
    if (!hzCam || !hzCam.targets) return;
    const last = hzAllTargets().filter((t) => t.frame).sort((a, b) => b.frame.at - a.frame.at)[0];
    if (last) hzRetake(last); else hzFlash('No photo to retake yet', false);
  };
  $('hzHighBtn').onclick = () => hzHigh();
  $('hzHelpBtn').onclick = () => { if (hzEdit) { hzEdit.help = !hzEdit.help; hzLabel(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hzCamStop(); });
  $('hzMark').onclick = () => { if (!hzEdit || !lastView) return; const a = Sky.enuToAzAlt(lastView.cam.f); hzAdd(a.az, a.alt); };
  $('hzUndo').onclick = () => { if (hzEdit && hzEdit.hist.length) hzDraft(hzEdit.hist.pop()); };
  $('hzClear').onclick = () => { if (hzEdit && hzEdit.pts.length) { hzPush(); hzDraft([]); } };
  $('hzCancel').onclick = () => { hzStop(false); openSheet('scopeSheet'); };
  $('hzDone').onclick = () => { hzStop(true); openSheet('scopeSheet'); const el = $('hzOptsH'); if (el) el.scrollIntoView({ block: 'start' }); };
  let hzDel = null;
  function renderHzOpts() {
    const el = $('hzOpts'); if (!el) return;
    const L = homeLoc(), here = horizonRecAt(L);
    const fmtKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`);
    const list = horizons.slice().sort((a, b) => (L ? Sky.distKm(L.lat, L.lon, a.lat, a.lon) - Sky.distKm(L.lat, L.lon, b.lat, b.lon) : 0));
    el.innerHTML = `<div class="row"><span>Use my horizon on the sky, in Tonight and in plans</span><input type="checkbox" id="hzOn"${S.hzOn ? ' checked' : ''}></div>
      <p class="small" id="hzHereMsg">${here ? `Here: <b style="color:var(--fg)">${esc(here.name)}</b>, ${here.pts.length} marks, highest ${Math.round(hzOf(here).max)}°${here.pano ? ', with a 360° photo' : ''}.` : L ? 'No horizon saved within 500 m of here: the sky is drawn with a flat horizon.' : 'Needs a location first.'}</p>
      <p class="small"><b style="color:var(--accent)">Beta</b>: still being built and may change. Stand at your telescope in daylight and take 12 photos all round: start facing north and turn right 30° each time, keeping the phone level. The app guides and corrects you and joins the photos into a 360° picture.</p>
      <button id="hzShootHere" style="width:100%;padding:10px;margin:4px 0">Take photos all round${here ? ` for “${esc(here.name)}”` : ''}</button>
      <button id="hzImportHere" style="width:100%;padding:8px;margin:4px 0">Import a 360° panorama</button>
      <button id="hzEditHere" style="width:100%;padding:8px;margin:4px 0">${here ? `Edit “${esc(here.name)}” on the sky` : 'Mark it by hand on the sky'}</button>
      ${list.length ? '<ul class="results saved" id="hzList">' + list.map((r) => `<li><span><input type="text" data-hzn="${r.id}" value="${esc(r.name)}" style="width:100%"><br><span class="small">${r.lat.toFixed(4)}°, ${r.lon.toFixed(4)}° · ${r.pts.length} marks, highest ${Math.round(hzOf(r).max)}°${r.pano ? ' · 360° photo <a href="#" data-hzp="' + r.id + '">remove</a>' : ''}${L ? ' · ' + fmtKm(Sky.distKm(L.lat, L.lon, r.lat, r.lon)) + ' away' : ''}</span></span><button data-hze="${r.id}">Edit</button><button data-hzd="${r.id}">${hzDel === r.id ? 'Sure?' : '✕'}</button></li>`).join('') + '</ul>' : ''}
      <p class="small">Trees, roofs and hills hide part of the sky. Mark them once at your observing spot: what is behind them is hidden on the sky, rise and set times become the times a target clears them, and Tonight's best targets and the shooting plans only count time when a target is clear of them. A horizon belongs to the place where it was made and is used anywhere within 500 m, including plans for that place. Already have a panorama or photo sphere taken from the spot? <b>Import photo</b> in the editor lays it round the horizon: photo spheres with a compass direction line up by themselves, others you turn and raise until they match. Or, best in daylight: <b>Camera</b> in the editor shows the camera behind the sky (Follow mode) and takes photos as you turn round, which are blended into a 360° photo placed by the compass. Mark the skyline on it then or later, even indoors. The photo is shown as your horizon on the sky (darkened at night). If the drawing slides against the camera picture as you turn, adjust <b>Camera field</b> until it stays put.</p>`;
    $('hzOn').onchange = () => { S.hzOn = $('hzOn').checked; save(); hzCache.clear(); bestKey = ''; planTripCache = null; dirty = true; };
    $('hzEditHere').onclick = () => hzStartEdit(null);
    $('hzShootHere').onclick = () => { hzStartEdit(null); if (hzEdit) hzCamStart(); };
    $('hzImportHere').onclick = () => { hzStartEdit(null); if (hzEdit) { $('hzFile').value = ''; $('hzFile').click(); } };
    el.querySelectorAll('[data-hze]').forEach((b) => { b.onclick = () => hzStartEdit(horizons.find((r) => r.id === b.dataset.hze)); });
    el.querySelectorAll('[data-hzd]').forEach((b) => { b.onclick = () => {
      if (hzDel !== b.dataset.hzd) { hzDel = b.dataset.hzd; renderHzOpts(); return; }
      const id = hzDel; horizons = horizons.filter((r) => r.id !== id); hzDel = null; hzSave(); renderHzOpts();
      hzPanoIo('readwrite', (st) => st.delete(id)).catch(() => {});
    }; });
    el.querySelectorAll('[data-hzp]').forEach((a) => { a.onclick = (e) => {
      e.preventDefault(); const r = horizons.find((x) => x.id === a.dataset.hzp); if (!r) return;
      r.pano = false; r.at = Date.now(); hzSave(); renderHzOpts(); hzPanoIo('readwrite', (st) => st.delete(r.id)).catch(() => {});
    }; });
    el.querySelectorAll('[data-hzn]').forEach((i) => { i.onchange = () => { const r = horizons.find((x) => x.id === i.dataset.hzn); if (r) { r.name = i.value.trim() || r.name; hzSave(); } }; });
  }
  if ($('scopeBtn')) $('scopeBtn').addEventListener('click', () => renderHzOpts()); // drawn when Scope opens (it needs the location)
  $('limitStars').checked = !!S.limitStars;
  $('limitStars').onchange = () => { S.limitStars = $('limitStars').checked; save(); dirty = true; };

  // Bortle / location settings
  $('bortleManual').checked = !!S.bortleManual; $('bortleValue').value = String(S.bortleValue);
  $('bortleManual').onchange = () => { S.bortleManual = $('bortleManual').checked; save(); recompute(true); };
  $('bortleValue').onchange = () => { S.bortleValue = +$('bortleValue').value; save(); recompute(true); };
  $('locManual').checked = !!S.locManual; $('mLat').value = S.mLat ?? ''; $('mLon').value = S.mLon ?? '';
  $('locManual').onchange = () => { S.locManual = $('locManual').checked; save(); recompute(true); };
  for (const id of ['mLat', 'mLon']) $(id).oninput = () => { const v = parseFloat($(id).value); S[id] = isFinite(v) ? v : null; save(); recompute(true); };
  $('corr').value = S.corr || 0; $('corrLbl').textContent = (S.corr || 0) + '°';
  $('corr').oninput = () => { S.corr = +$('corr').value; $('corrLbl').textContent = S.corr + '°'; save(); };

  function renderBortle() {
    if (!site) { $('bortleBody').innerHTML = '<p>Needs a location first.</p>'; return; }
    const e = site.est, L = loc();
    const src = e.contrib.length ? 'Main light sources: ' + e.contrib.map((c) => `${SKYDATA.cityNames[c.i]} (${Math.round(c.dist)} km)`).join(', ') + '.' : 'No sizeable towns within reach.';
    const sky = eff ? `<p><b>Sky now: Bortle ${eff.bortle}</b>, stars to magnitude ${eff.nelm.toFixed(1)}${eff.why.length ? ` <span class="warn">(${esc(eff.why.join(', '))})</span>` : ''}.<br>Milky Way: ${Sky.milkyWayVerdict(eff.sqm)}.</p>` : '';
    $('bortleBody').innerHTML = sky + `
      <p><b>Estimate for ${planView ? esc(planView.name) : 'here'}: Bortle ${e.bortle}</b> (about ${e.sqm.toFixed(2)} mag/arcsec²). ${src}</p>
      ${site.manual ? `<p>Using your setting: <b>Bortle ${site.bortle}</b>.</p>` : ''}
      <p class="small">${Sky.BORTLE_TEXT[site.bortle - 1]}</p>`;
    $('locBody').textContent = L ? `Now using ${L.lat.toFixed(4)}°, ${L.lon.toFixed(4)}° (${L.src === 'gps' ? 'GPS' : L.src === 'last' ? 'last GPS fix' : 'entered by hand'})${fix && fix.acc ? `, accuracy ±${Math.round(fix.acc)} m` : ''}. Magnetic declination ${decl.toFixed(1)}°.` : 'No location yet.';
    $('lpLink').innerHTML = L ? `When online you can compare with the satellite-based <a href="https://www.lightpollutionmap.info/#zoom=9&lat=${L.lat.toFixed(4)}&lon=${L.lon.toFixed(4)}" target="_blank" rel="noopener">light pollution map</a>.` : '';
  }

  function where(b) {
    const hz = horizonAt(loc());
    return `${Math.round(b.alt)}° up in the ${compass(b.az)}${hz && b.alt < hz.altAt(b.az) ? ' (behind your horizon)' : ''}`;
  }
  function renderInfo() {
    const L = loc();
    if (!L || !eff) { $('infoBody').innerHTML = '<p>Needs a location first.</p>'; return; }
    const d = now(), moon = bodies.find((b) => b.kind === 'moon');
    const h = [];
    if (tOffsetH) h.push(`<p class="small">Showing the sky at ${d.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })} (time shifted ${offTxt()}).</p>`);
    if (tn) {
      if (tn.noDark) h.push('<p>No full darkness tonight at this latitude (the Sun stays above −18°).</p>');
      else h.push(`<p><b>Properly dark</b> ${tn.darkStart ? 'from ' + fmtT(tn.darkStart) : 'now'} until ${fmtT(tn.darkEnd)}.</p>`);
      // clouds from now (or sunset) until sunrise; where it never gets dark, until the darkest part is over
      const a = Math.max(d.getTime(), tn.sunset ? tn.sunset.getTime() : d.getTime()), b = tn.sunrise ? tn.sunrise.getTime() : (tn.darkEnd ? tn.darkEnd.getTime() : a + 10 * 3600e3);
      h.push('<h3>Clear sky forecast</h3>' + (b > a + 1800e3 ? wxNightHtml(L.lat, L.lon, a, b, null) : '<p class="small">Night is over.</p>'));
    }
    h.push(`<p><b>Moon</b>: ${Sky.moonPhaseName(moon.phaseAngle)}, ${Math.round(moon.frac * 100)}% lit, ${moon.alt > 0 ? where(moon) : 'below the horizon'}.` +
      (tn ? ` Rises ${fmtT(tn.moonrise)}, sets ${fmtT(tn.moonset)}.` : '') + '</p>');
    h.push(`<h3>Your sky right now</h3><p>Bortle ${eff.bortle} (site ${site.bortle}${site.manual ? ', your setting' : ', estimated'}). Faintest stars about magnitude ${eff.nelm.toFixed(1)}.${eff.why.length ? ' Brighter than the site allows because of ' + eff.why.join(' and ') + '.' : ''}</p>`);
    // Milky Way
    const mw = milkyWayNow();
    h.push(`<h3>Milky Way</h3><p><b>${Sky.milkyWayVerdict(eff.sqm)}.</b></p><p>${mw}</p>`);
    // planets
    const pl = bodies.filter((b) => b.kind === 'planet');
    h.push('<h3>Planets</h3><ul class="vis">' + pl.map((b) => {
      const up = b.alt > 0, seen = b.mag <= eff.nelm;
      return `<li${up ? ` data-go="planet" data-name="${b.name}" style="cursor:pointer"` : ''}><b>${b.name}</b> (mag ${b.mag.toFixed(1)}): ${up ? where(b) + (seen ? '' : ', too faint to see by eye') + goMark : 'below the horizon'}</li>`;
    }).join('') + '</ul>');
    if (tn) { const a = tn.darkStart ? Math.max(d.getTime(), tn.darkStart.getTime()) : d.getTime(), b = tn.darkEnd ? tn.darkEnd.getTime() : a + 8 * 3600e3; if (b > a) h.push(cometsNightHtml(L.lat, L.lon, a, b, fmtT), asteroidsNightHtml(L.lat, L.lon, a, b, fmtT)); }
    if (tn) { const a = tn.darkStart ? Math.max(d.getTime(), tn.darkStart.getTime()) : d.getTime(), b = tn.darkEnd ? tn.darkEnd.getTime() : a + 8 * 3600e3; if (b > a) h.push(meteorsNightHtml(L.lat, L.lon, a, b, fmtT, site.sqm), doublesVarsNightHtml(L.lat, L.lon, a, b, fmtT)); }
    if (tn) { const a = Math.max(d.getTime(), tn.sunset ? tn.sunset.getTime() : d.getTime()), b = tn.sunrise ? tn.sunrise.getTime() : a + 10 * 3600e3; if (b > a) h.push(eventsNightHtml(L.lat, L.lon, a, b, fmtT, true)); }
    if (tn) { const a = Math.max(d.getTime(), tn.sunset ? tn.sunset.getTime() : d.getTime()), b = tn.sunrise ? tn.sunrise.getTime() : a + 10 * 3600e3; if (b > a) h.push(satsNightHtml(L.lat, L.lon, a, b, fmtT)); }
    // showpieces
    const dsoNow = dsos.map((o) => ({ o, a: Sky.enuToAzAlt(Sky.mulMV(M, o.v)) })).filter((x) => x.a.alt > 15);
    const seen = dsoNow.filter((x) => eff.bortle <= x.o.need), notSeen = dsoNow.filter((x) => eff.bortle > x.o.need);
    h.push('<h3>Naked-eye showpieces up now</h3>' + (seen.length ? '<ul class="vis">' + seen.map((x) => `<li data-go="dso" data-name="${esc(x.o.name)}" style="cursor:pointer"><b>${x.o.name}</b>: ${where(x.a)}${goMark}</li>`).join('') + '</ul>' : '<p>None at this sky brightness.</p>') +
      (notSeen.length ? `<p class="small">Up but needs darker skies: ${notSeen.map((x) => `${x.o.name} (Bortle ${x.o.need} or better)`).join(', ')}.</p>` : ''));
    h.push('<h3>Best targets tonight</h3><div id="tnBest"></div><p><button id="tnMore">More targets and search</button></p>');
    h.push(`<h3>What Bortle ${eff.bortle} looks like</h3><p class="small">${Sky.BORTLE_TEXT[eff.bortle - 1]}</p>`);
    $('infoBody').innerHTML = h.join('');
    wireGo($('infoBody'), false);
    const r = bestRows(8, 'all'); $('tnBest').innerHTML = r.html; wireBest($('tnBest'), r.items);
    $('tnMore').onclick = () => { $('findQ').value = ''; openSheet('findSheet'); renderFind(); };
  }
  // Where is the Milky Way now: its highest bright part, and the galactic centre.
  function milkyWayNow() {
    let best = null;
    for (let r = 0; r < MW.h; r += 2) for (let c = 0; c < MW.w; c += 2) {
      if (MW.g[r * MW.w + c] < 3) continue;
      const v = Sky.mulMV(M, Sky.raDecToVec((c + 0.5) / 2, 90 - (r + 0.5) / 2));
      if (!best || v[2] > best.v[2]) best = { v };
    }
    const gc = Sky.enuToAzAlt(Sky.mulMV(M, Sky.raDecToVec(266.42, -29.0)));
    const parts = [];
    if (best && best.v[2] > 0) {
      const a = Sky.enuToAzAlt(best.v);
      let near = null, nd = -2;
      for (const c of constNames) { const d = Sky.dot(Sky.mulMV(M, c.v), best.v); if (d > nd) { nd = d; near = c.name; } }
      parts.push(`Its brightest part above you now is ${a.alt > 80 ? 'right overhead' : `${Math.round(a.alt)}° up in the ${compass(a.az)}`}, near ${near}.`);
    } else parts.push('The bright parts are below the horizon right now.');
    parts.push(gc.alt > 0 ? `The galactic centre (Sagittarius) is ${Math.round(gc.alt)}° up in the ${compass(gc.az)}.` : `The galactic centre (Sagittarius) is below the horizon now; it is best in ${loc().lat >= 0 ? 'summer evenings (June to August)' : 'winter evenings (June to August)'}.`);
    return parts.join(' ');
  }

  // ---------- Wikipedia ----------
  // The article title to look up: Messier / NGC / IC / Caldwell numbers are reliable article names; otherwise the name.
  // Right ascension / declination (J2000, as in star charts) plus altitude/azimuth, for the info box.
  // Coordinates for the info box, in the systems chosen in Layers.
  function coordText(b) {
    const C = S.coords, f = C.fmt, a = Sky.enuToAzAlt(b.v), lines = [];
    const deg = (x, signed) => Sky.fmtDeg(x, f, signed);
    if (b.kind === 'pole') {
      if (C.j2000 || C.jnow) lines.push(`Dec ${b.name.startsWith('North') ? '+' : '−'}90° <span class="dim">of date</span>`);
    } else {
      const c = Sky.coordSystems(Sky.mulMtV(M, b.v), now());
      if (C.j2000) lines.push(`RA ${Sky.fmtHours(c.j2000.ra, f)} · Dec ${deg(c.j2000.dec)} <span class="dim">J2000</span>`);
      if (C.jnow && c.jnow) lines.push(`RA ${Sky.fmtHours(c.jnow.ra, f)} · Dec ${deg(c.jnow.dec)} <span class="dim">of date</span>`);
      if (C.gal && c.gal) lines.push(`Galactic l ${deg(c.gal.l, false)} · b ${deg(c.gal.b)}`);
      if (C.ecl && c.ecl) lines.push(`Ecliptic λ ${deg(c.ecl.lon, false)} · β ${deg(c.ecl.lat)}`);
    }
    if (C.altaz) lines.push(`Alt ${deg(a.alt)} · Az ${deg(a.az, false)}`);
    return lines.join('<br>');
  }
  function poleText(b) {
    const north = b.name.startsWith('North');
    let t = `<br>The whole sky turns around this point once a day. Its height above the horizon equals your latitude.`;
    const want = north ? 'Polaris' : 'Sigma Octantis';
    for (const [i, n] of starName) if (n === want) {
      const sv = Sky.mulMV(M, [starVec[i * 3], starVec[i * 3 + 1], starVec[i * 3 + 2]]);
      const d = Math.acos(clamp(sv[0] * b.v[0] + sv[1] * b.v[1] + sv[2] * b.v[2], -1, 1)) * R2D;
      t += `<br>${want} is ${d.toFixed(2)}° from it.`;
    }
    if (north) t += `<br>Line an equatorial mount's polar axis up here.`;
    else t += `<br>No bright star marks it: Sigma Octantis (mag 5.4) is the nearest faint one.`;
    return t;
  }
  function wikiQuery(b) {
    const n = b.name || '';
    if (b.kind === 'planet' || b.kind === 'star') return n === 'Star' ? null : n === 'Mercury' ? 'Mercury (planet)' : n;
    if (b.kind === 'moon') return 'Moon';
    if (b.kind === 'pole') return 'Celestial pole';
    if (b.kind === 'con') return n + ' (constellation)';
    if (b.kind === 'comet') return n;
    if (b.kind === 'meteor') return b.meteor ? b.meteor.sh.wiki : n;
    if (b.kind === 'double' || b.kind === 'var') return /^HIP /.test(n) ? null : n;
    if (b.kind === 'asteroid') return b.asteroid ? b.asteroid.short : n;
    let m = n.match(/\bM ?(\d+)\b/); if (m) return 'Messier ' + m[1];
    m = n.match(/\b(NGC|IC) ?(\d+)\b/); if (m) return m[1] + ' ' + m[2];
    m = n.match(/\bC ?(\d+)\b/); if (m) return 'Caldwell ' + m[1];
    return n.replace(/\s*\(.*\)\s*$/, '') || null;
  }
  // Open Wikipedia. For deep-sky objects (cands from Sky.wikiCandidates) ask Wikipedia which of the likely titles has a
  // real article (following redirects, skipping disambiguation pages) and open that one; otherwise fall back to a search.
  let wikiSeq = 0;
  async function openWiki(q, title, cands) {
    const seq = ++wikiSeq, show = (url) => {
      if (seq !== wikiSeq) return;
      $('wikiFrame').src = navigator.onLine === false ? 'about:blank' : url;
      $('wikiExt').href = url.replace('en.m.', 'en.');
    };
    $('wikiTitle').textContent = title || q;
    $('wikiOff').hidden = navigator.onLine !== false;
    $('wikiPanel').hidden = false;
    const search = 'https://en.m.wikipedia.org/w/index.php?search=' + encodeURIComponent(q) + '&title=Special:Search&go=Go';
    if (!cands || !cands.length || navigator.onLine === false) { show(search); return; }
    $('wikiFrame').src = 'about:blank';
    const t = await wikiFind(cands);
    show(t ? 'https://en.m.wikipedia.org/wiki/' + encodeURIComponent(t.replace(/ /g, '_')) : search);
  }
  // The first of the candidate titles that has a real Wikipedia article (null if none, offline or slow).
  async function wikiFind(cands) {
    if (!cands || !cands.length || navigator.onLine === false) return null;
    try {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 5000);
      const api = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=description%7Cpageprops&ppprop=disambiguation&titles=' +
        encodeURIComponent(cands.slice(0, 40).map((c) => c.title).join('|'));
      const j = await (await fetch(api, { signal: ctrl.signal })).json(); clearTimeout(timer);
      const qy = j.query || {}, hop = (list, x) => ((list || []).find((r) => r.from === x) || {}).to || x;
      const pages = new Map((qy.pages || []).map((p) => [p.title, p]));
      for (const c of cands) {
        const p = pages.get(hop(qy.redirects, hop(qy.normalized, c.title)));
        if (!p || p.missing || p.invalid || (p.pageprops && 'disambiguation' in p.pageprops)) continue;
        if (c.need && !new RegExp(c.need, 'i').test((p.description || '') + ' ' + p.title)) continue;
        return p.title;
      }
    } catch (e) { /* offline or slow */ }
    return null;
  }
  $('wikiClose').onclick = () => { $('wikiPanel').hidden = true; $('wikiFrame').src = 'about:blank'; };


  // Planet surface maps (Solar System Scope, CC BY 4.0; the Moon: NASA SVS / LRO, public domain), loaded once.
  const texCache = {};
  function planetTexture(file) {
    if (texCache[file]) return texCache[file].data ? texCache[file] : null;
    const im = new Image(); texCache[file] = { im };
    im.onload = () => {
      const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const c = cv.getContext('2d'); c.drawImage(im, 0, 0);
      texCache[file].w = cv.width; texCache[file].h = cv.height; texCache[file].data = c.getImageData(0, 0, cv.width, cv.height).data;
      if (popupOpen && $('planetCv')) refreshPlanet();
    };
    im.src = 'planets/' + file;
    return null;
  }
  let refreshPlanet = () => {};
  const PLANET_TEX = { Moon: 'moon.jpg', Mercury: 'mercury.jpg', Mars: 'mars.jpg', Jupiter: 'jupiter.jpg', Saturn: 'saturn.jpg', Uranus: 'uranus.jpg', Neptune: 'neptune.jpg' };
  // Render the globe (and Saturn's rings) pole-up into an image of radius R px: texture on a sphere turned to the
  // right central meridian and tilt, lit from the Sun's direction, with limb darkening.
  function renderGlobe(v, R) {
    const ringOut = v.name === 'Saturn' ? 2.33 : 1, half = Math.ceil(R * ringOut) + 2, size = 2 * half;
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const c = cv.getContext('2d'), img = c.createImageData(size, size), px = img.data;
    const tex = PLANET_TEX[v.name] ? planetTexture(PLANET_TEX[v.name]) : null;
    const ring = v.name === 'Saturn' ? planetTexture('saturn_ring.png') : null;
    const flat = v.name === 'Jupiter' ? 0.935 : v.name === 'Saturn' ? 0.902 : 1;
    const D = (v.poleTilt || 0) * D2R, cD = Math.cos(D), sD = Math.sin(D);
    const pa = (v.limbPA - v.polePA) * D2R, ph = (v.phaseAngle || 0) * D2R;
    const sun = [-Math.sin(pa) * Math.sin(ph), Math.cos(pa) * Math.sin(ph), Math.cos(ph)];
    const plain = { Venus: [245, 238, 214], Mercury: [180, 170, 160] }[v.name] || [210, 200, 180];
    const cm = (v.cm || 0) * D2R;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5 - half) / R, y = (half - j - 0.5) / R, k = (j * size + i) * 4;
        let r = 0, g = 0, b = 0, a = 0;
        // globe
        const yy = y / flat, rr = x * x + yy * yy;
        let zg = -9;
        if (rr <= 1) {
          zg = Math.sqrt(1 - rr);
          const Y = yy * cD + zg * sD, Z = -yy * sD + zg * cD;
          let col = plain;
          if (tex) {
            const lat = Math.asin(clamp(Y, -1, 1)), lon = cm + Math.atan2(x, Z);
            const u = ((lon / (2 * Math.PI) + 0.5) % 1 + 1) % 1, w = 0.5 - lat / Math.PI;
            const ti = (Math.min(tex.h - 1, Math.floor(w * tex.h)) * tex.w + Math.floor(u * tex.w)) * 4;
            col = [tex.data[ti], tex.data[ti + 1], tex.data[ti + 2]];
          }
          const lit = clamp(x * sun[0] + yy * sun[1] + zg * sun[2], 0, 1);
          const limb = v.name === 'Venus' ? 0.45 + 0.55 * Math.pow(zg, 0.6) : 0.55 + 0.45 * Math.pow(zg, 0.5);
          let f = Math.pow(lit, 0.75) * limb * 1.08;
          if (v.name === 'Moon') f = Math.max(f, 0.07 * limb); // faint earthshine shows the whole disc
          r = col[0] * f; g = col[1] * f; b = col[2] * f; a = 255;
        }
        // Saturn's rings: where the line of sight meets the ring plane
        if (ring && Math.abs(sD) > 0.002) {
          const t = -y * cD / sD, rad = Math.sqrt(x * x + y * y + t * t);
          if (rad >= 1.24 && rad <= 2.33 && (zg === -9 || t > zg)) {
            const ti = Math.min(ring.w - 1, Math.floor((rad - 1.24) / (2.33 - 1.24) * ring.w)) * 4, al = ring.data[ti + 3] / 255 * 0.95;
            const br = 1.15;
            r = r * (1 - al) + ring.data[ti] * br * al; g = g * (1 - al) + ring.data[ti + 1] * br * al; b = b * (1 - al) + ring.data[ti + 2] * br * al;
            a = Math.max(a, al * 255);
          }
        }
        px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = a;
      }
    }
    c.putImageData(img, 0, 0);
    return { cv, half };
  }
  // Close-up of the planet, north up, east left, filling the canvas.
  function drawPlanetClose(cv, v) {
    const c = cv.getContext('2d'), Wc = cv.width, Hc = cv.height;
    c.fillStyle = '#04050a'; c.fillRect(0, 0, Wc, Hc);
    const ringOut = v.name === 'Saturn' ? 2.33 : 1;
    const R = Math.floor(Math.min(Wc / 2 / ringOut, Hc / 2) * 0.86);
    const g = renderGlobe(v, R);
    c.save(); c.translate(Wc / 2, Hc / 2); c.rotate(-v.polePA * D2R);
    c.drawImage(g.cv, -g.half, -g.half); c.restore();
    c.fillStyle = 'rgba(200,200,215,0.6)'; c.font = `${Math.round(Wc / 30)}px system-ui, sans-serif`; c.fillText('N ↑   E ←', 8, Hc - 8);
  }
  // Galilean moons: facts for the tap box.
  const MOON_FACTS = {
    Io: '3,643 km across, orbits in 1.8 days. The most volcanic world in the Solar System.',
    Europa: '3,122 km across, orbits in 3.6 days. An icy shell over a salty ocean.',
    Ganymede: '5,268 km across, orbits in 7.2 days. The largest moon in the Solar System, bigger than Mercury.',
    Callisto: '4,821 km across, orbits in 16.7 days. One of the most heavily cratered surfaces known.',
    Mimas: '396 km across, orbits in 22.6 hours. Its giant Herschel crater makes it look like the Death Star. Magnitude about 12.9.',
    Enceladus: '504 km across, orbits in 1.4 days. Ice geysers from its south pole feed Saturn\'s E ring. Magnitude about 11.7.',
    Tethys: '1,062 km across, orbits in 1.9 days. Almost pure water ice. Magnitude about 10.2.',
    Dione: '1,123 km across, orbits in 2.7 days. Bright ice cliffs on its trailing side. Magnitude about 10.4.',
    Rhea: '1,527 km across, orbits in 4.5 days. Saturn\'s second-largest moon. Magnitude about 9.7.',
    Titan: '5,150 km across, orbits in 15.9 days. A thick orange atmosphere and lakes of liquid methane. Magnitude about 8.3, easy in a small telescope.',
    Hyperion: '270 km across, orbits in 21.3 days. A tumbling, sponge-like moon. Magnitude about 14, hard.',
    Iapetus: '1,470 km across, orbits in 79 days. One side is dark and the other bright, so it looks brighter (about 10) west of Saturn than east (about 12).',
    Phobos: '22 km across, orbits Mars in 7.7 hours, faster than Mars turns. Magnitude about 11.4, lost in Mars\'s glare.',
    Deimos: '12 km across, orbits Mars in 30 hours. Magnitude about 12.5.',
    Miranda: '470 km across, orbits in 1.4 days. Huge cliffs and patchwork terrain. Magnitude about 16.',
    Ariel: '1,158 km across, orbits in 2.5 days. Magnitude about 14.',
    Umbriel: '1,169 km across, orbits in 4.1 days. The darkest of Uranus\'s big moons. Magnitude about 15.',
    Titania: '1,577 km across, orbits in 8.7 days. Uranus\'s largest moon. Magnitude about 13.7.',
    Oberon: '1,523 km across, orbits in 13.5 days. Magnitude about 13.9.',
    Triton: '2,707 km across, orbits Neptune backwards in 5.9 days, probably a captured Kuiper belt object. Magnitude about 13.5.',
  };
  // Moons whose positions the app does not compute (no reliable model built in): listed with facts and links.
  const LISTED_MOONS = { Mars: ['Phobos', 'Deimos'], Uranus: ['Miranda', 'Ariel', 'Umbriel', 'Titania', 'Oberon'], Neptune: ['Triton'] };
  const moonWikiTitle = (n) => n + ' (moon)';
  let pickedMoon = null;
  function showMoonInfo(name, planet, where) {
    if (!$('moonInfo')) return;
    $('moonInfo').innerHTML = name ? `<div style="margin-top:6px"><b style="color:var(--fg)">${name}</b>, moon of ${planet}<br>${MOON_FACTS[name] || ''}${where ? '<br>' + where : ''}<br><button id="moonWiki" style="margin-top:6px;padding:6px 14px">${name} on Wikipedia</button></div>` : '';
    if (name) $('moonWiki').onclick = () => openWiki(moonWikiTitle(name), name);
  }
  // Wide view: the planet and its moons at their positions now.
  function drawPlanetView(cv, v) {
    const c = cv.getContext('2d'), Wc = cv.width, Hc = cv.height, cx = Wc / 2, cy = Hc / 2;
    c.fillStyle = '#04050a'; c.fillRect(0, 0, Wc, Hc);
    let rx = v.diam / 2 * 1.3, ry = v.diam / 2 * 1.3;
    const inner = (m) => Math.hypot(m.dx, m.dy) <= v.diam / 2 * 24; // Saturn: fit out to Titan; Hyperion/Iapetus may sit at the edge
    for (const m of v.moons) if (inner(m)) { rx = Math.max(rx, Math.abs(m.dx) * 1.12); ry = Math.max(ry, Math.abs(m.dy) * 1.25); }
    const s = Math.min((Wc / 2) / rx, (Hc / 2) / ry), R = Math.max(v.diam / 2 * s, 4);
    const g = renderGlobe(v, R);
    c.save(); c.translate(cx, cy); c.rotate(-v.polePA * D2R); c.drawImage(g.cv, -g.half, -g.half); c.restore();
    c.save(); c.translate(cx, cy);
    c.font = `${Math.round(Wc / 24)}px system-ui, sans-serif`; c.textAlign = 'center';
    const notes = []; cv._moons = [];
    v.moons.forEach((m, idx) => {
      let x = -m.dx * s, y = -m.dy * s; const onDisc = Math.hypot(x, y) < R;
      const off = Math.abs(x) > cx - 10 || Math.abs(y) > cy - 10;
      if (off) { const f = Math.min((cx - 14) / Math.abs(x || 1e-9), (cy - 14) / Math.abs(y || 1e-9)); x *= f; y *= f; }
      if (onDisc && m.behind) { notes.push(`${m.name} is behind ${v.name}`); return; }
      const ly = y + (Wc / 20) * (idx % 2 === 0 ? -0.65 : 1.2);
      cv._moons.push({ name: m.name, x: x + cx, y: y + cy, ly: ly + cy, dist: Math.hypot(m.dx, m.dy), rj: Math.hypot(m.dx, m.dy) / (v.diam / 2) });
      if (pickedMoon === m.name) { c.strokeStyle = '#ffe066'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, Wc / 28, 0, 2 * Math.PI); c.stroke(); }
      c.fillStyle = onDisc ? '#2a2418' : '#fffbe8'; c.shadowColor = '#fff8d0'; c.shadowBlur = onDisc ? 0 : 6;
      c.beginPath(); c.arc(x, y, Math.max(3, Wc / 120), 0, 2 * Math.PI); c.fill(); c.shadowBlur = 0;
      const tw = c.measureText(m.name).width / 2 + 4;
      c.fillStyle = 'rgba(235,235,245,0.95)'; c.fillStyle = pickedMoon === m.name ? '#ffe066' : 'rgba(235,235,245,0.95)'; c.fillText(off ? (x < 0 ? '← ' : '') + m.name + (x > 0 ? ' →' : '') : m.name, clamp(x, tw - cx + (off ? 14 : 0), cx - tw - (off ? 14 : 0)), ly);
      if (onDisc) notes.push(`${m.name} is crossing in front of ${v.name}`);
    });
    c.restore();
    c.fillStyle = 'rgba(200,200,215,0.6)'; c.textAlign = 'left'; c.font = `${Math.round(Wc / 30)}px system-ui, sans-serif`;
    c.fillText('N ↑   E ←', 8, Hc - 8);
    return notes;
  }
  function planetPanel(name) {
    let v; try { v = Sky.planetView(name, now()); } catch (e) { return ''; }
    const pct = Math.round(v.frac * 100);
    const extra = [];
    if (v.name === 'Moon') extra.push(`${Sky.moonPhaseName(Astronomy.MoonPhase(now()))}, ${pct}% lit`, `${(v.diam / 60).toFixed(1)}′ across, ${Math.round(v.distAU * 149597870.7).toLocaleString()} km away`, 'map: NASA LRO');
    else extra.push(`${v.diam >= 10 ? Math.round(v.diam) : v.diam.toFixed(1)}″ across${pct < 98 ? `, ${pct}% lit` : ''}`);
    if (v.name === 'Saturn') extra.push(`rings tilted ${Math.abs(v.ringTilt).toFixed(0)}°`);
    if (v.name === 'Jupiter') extra.push('below: its four big moons where they are now. Tap a moon');
    if (v.name === 'Saturn') extra.push('below: its eight main moons where they are now (Meeus theory). Tap a moon. ← → = off the edge');
    const listed = LISTED_MOONS[v.name];
    const chips = listed ? `<div class="small" style="margin-top:8px">Moons: ${listed.map((n) => `<button class="moonChip" data-m="${n}" style="padding:4px 10px;margin:2px;min-width:0">${n}</button>`).join('')}<br>Positions not shown: the app has no reliable model for ${listed.length > 1 ? 'these moons' : 'this moon'} yet.</div><div id="moonInfo" class="small"></div>` : '';
    const st = 'width:260px;border-radius:10px;margin-top:8px;display:block;margin-left:auto;margin-right:auto';
    return { v, html: `<canvas id="planetCv" width="520" height="${v.name === 'Saturn' ? 300 : 400}" style="${st};height:${v.name === 'Saturn' ? 150 : 200}px"></canvas>` +
      (v.moons.length ? `<canvas id="moonCv" width="520" height="240" style="${st};height:120px;cursor:pointer"></canvas><div id="moonInfo" class="small"></div>` : '') + `<div class="small" id="planetNote">${extra.join(' · ')}</div>` + chips };
  }

  // ---------- find: search and tonight's best targets ----------
  let searchList = Sky.buildSearch(targets, SKYDATA.search);
  let selected = null; // {name, v (J2000 unit vector)} picked from search or the best-targets list
  // Yellow ring round the picked object, or an arrow at the screen edge pointing to it.
  function drawSelected(P, onScreen, enu, k, cx, cy, fs) {
    if (!selected) return;
    const e = enu(selected.v), p = e[2] > -0.3 ? P(e) : null;
    ctx.strokeStyle = '#ffe066'; ctx.fillStyle = '#ffe066'; ctx.lineWidth = 2 * DPR;
    if (onScreen(p, -10 * DPR)) {
      const r = Math.max((selected.maj || 0) / 2 * D2R * k + 8 * DPR, 18 * DPR);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI); ctx.stroke();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.moveTo(p.x + dx * r, p.y + dy * r); ctx.lineTo(p.x + dx * (r + 10 * DPR), p.y + dy * (r + 10 * DPR)); ctx.stroke(); }
      if (e[2] < 0) { ctx.textAlign = 'center'; label('below horizon', p.x, p.y + r + 22 * DPR, '#ffe066', fs(12)); ctx.textAlign = 'left'; }
      return;
    }
    // Off screen: arrow from the centre towards it. Use the projected point if there is one, else the camera's sense of left/right.
    const cam = camera(); if (!cam) return;
    let dx, dy;
    if (p) { dx = p.x - cx; dy = p.y - cy; } else { dx = Sky.dot(e, cam.r || [1, 0, 0]); dy = -Sky.dot(e, cam.u || [0, 0, 1]); }
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const m = 46 * DPR, tt = Math.min((W / 2 - m) / Math.abs(dx || 1e-9), (H / 2 - m * 2.2) / Math.abs(dy || 1e-9));
    const ax = cx + dx * tt, ay = cy + dy * tt, ang = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(16 * DPR, 0); ctx.lineTo(-8 * DPR, -10 * DPR); ctx.lineTo(-8 * DPR, 10 * DPR); ctx.closePath(); ctx.fill();
    ctx.restore();
    const a = Sky.enuToAzAlt(e);
    ctx.textAlign = 'center';
    ctx.font = 'bold ' + fs(12);
    const half = ctx.measureText(selected.name).width / 2 + 6 * DPR, lx = clamp(ax - dx * 34 * DPR, half, W - half);
    label(`${selected.name}`, lx, ay - dy * 34 * DPR - 6 * DPR, '#ffe066', 'bold ' + fs(12));
    label(`${compass(a.az)} ${Math.round(a.az)}°, ${Math.round(a.alt)}° up`, lx, ay - dy * 34 * DPR + 10 * DPR, '#ffe066', fs(11));
    ctx.textAlign = 'left';
  }
  // Next 24 hours of sky orientation, every 15 minutes, for rise / highest / set times.
  let dayMats = null, dayKey = '';
  function dayMatrices() {
    const L = loc(), d = now(), key = `${L.lat.toFixed(2)},${L.lon.toFixed(2)},${Math.floor(d.getTime() / 900e3)}`;
    if (key !== dayKey) {
      dayKey = key; dayMats = [];
      for (let m = 0; m <= 24 * 60; m += 15) { const t = new Date(d.getTime() + m * 60e3); dayMats.push({ t, M: Sky.eqjToEnu(t, L.lat, L.lon, L.alt) }); }
    }
    return dayMats;
  }
  // When an object (J2000 vector) is up over the next day, and the best time tonight to look at it.
  function visibility(v) {
    const mats = dayMatrices(), hz = horizonAt(loc());
    // with your own horizon, "up" means above the trees and roofs, not just the ground
    const alts = mats.map((x) => { const e = Sky.mulMV(x.M, v), a = Math.asin(clamp(e[2], -1, 1)) * R2D; return hz && e[2] >= 0 && e[2] < hz.sinAt(e) ? Math.min(a - hz.altAt(Sky.enuToAzAlt(e).az), -0.01) : a; });
    if (alts.every((x) => x < 0)) return { text: hz ? 'Never clears your horizon here.' : 'Never rises from here.' };
    const dark = (t) => tn && tn.darkStart && tn.darkEnd ? t >= tn.darkStart && t <= tn.darkEnd : true;
    let hi = -1; // highest point during darkness in the next 24 h (any time if there's no darkness)
    mats.forEach((x, i) => { if (dark(x.t) && (hi < 0 || alts[i] > alts[hi])) hi = i; });
    if (hi < 0) hi = alts.indexOf(Math.max(...alts));
    const parts = [];
    if (alts[0] <= 0) {
      const r = alts.findIndex((x) => x > 0);
      const e0 = Sky.mulMV(mats[0].M, v);
      parts.push(hz && e0[2] >= 0 ? `<b>Behind your horizon now</b> (trees, roofs or hills). Clears it about ${fmtT(mats[r].t)}.` : `<b>Below the horizon now.</b> ${hz ? 'Clears your horizon' : 'Rises'} about ${fmtT(mats[r].t)}.`);
    } else if (alts.every((x) => x > 0)) parts.push(hz ? 'Stays clear of your horizon all day.' : 'Never sets from here.');
    else { const s2 = alts.findIndex((x) => x <= 0); parts.push(`${hz ? 'Goes behind your horizon' : 'Sets'} about ${fmtT(mats[s2].t)}.`); }
    if (alts[hi] <= 0) { parts.push(hz ? 'Not clear of your horizon while it is dark tonight: try another time of year.' : 'Not up while it is dark tonight: try another time of year.'); return { text: parts.join(' ') }; }
    parts.push(`Highest ${tn && tn.darkStart ? 'in darkness ' : ''}${hi === 0 ? 'now' : 'about ' + fmtT(mats[hi].t)} at ${Math.round(alts[hi])}°.`);
    const at = hi > 2 && alts[hi] > 10 ? mats[hi].t : null;
    return { text: parts.join(' '), at };
  }
  // Turn the view towards an object and show its info. obj: {name, v (J2000), maj, min, pa, type, mag}
  function goTo(obj, hitLike) {
    if (!M) return;
    selected = { name: obj.name, v: obj.v, maj: obj.maj || 0 };
    const e = Sky.mulMV(M, obj.v), a = Sky.enuToAzAlt(e);
    sheets.forEach((s) => $(s).classList.remove('open'));
    if (S.view !== 'follow') {
      if (a.alt > -10) {
        const want = currentScope() ? null : clamp(Math.max((obj.maj || 0) * 5, 20), MIN_FOV, 60);
        if (want) S.fov = want;
        // put it in the upper part of the screen, clear of the info box
        const yH = -(0.28 * H) / scale(), baseAlt = -2 * Math.atan(yH / 2) * R2D, up = 2 * Math.atan(0.27 * H / scale() / 2) * R2D;
        pan.az = ((a.az - VIEW_AZ[S.view] + 540) % 360) - 180; pan.alt = clamp(a.alt - baseAlt - up, -40, 80);
        // Use the N/E/S/W view nearest the object so the compass labels stay sensible
        const near = ['N', 'E', 'S', 'W'][Math.round(wrap360(a.az) / 90) % 4];
        if (near !== S.view) { S.view = near; document.querySelectorAll('#bottom button').forEach((b) => b.classList.toggle('on', b.dataset.view === near)); pan.az = ((a.az - VIEW_AZ[near] + 540) % 360) - 180; }
      }
    }
    save(); dirty = true;
    const info = Object.assign({ kind: 'dso', target: true }, hitLike || {});
    for (const k2 of ['name', 'type', 'maj', 'min', 'pa']) if (obj[k2] !== undefined) info[k2] = obj[k2];
    info.v = e; showInfo(info, true);
  }
  const typeLabel = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
  function renderFind() {
    const q = $('findQ').value.trim();
    $('findBest').hidden = !!q;
    if (!q) { $('findList').innerHTML = ''; renderBest(); return; }
    const res = searchList.length ? Sky.searchItems(searchList, q, 30) : [];
    const extra = [];
    const nq = Sky.normName(q);
    for (const b of bodies) if (b.kind !== 'sun' && Sky.normName(b.name).startsWith(nq)) extra.push({ body: b });
    for (const [i, nm] of SKYDATA.starNames) if (Sky.normName(nm).startsWith(nq)) extra.push({ star: i, name: nm });
    for (const c of constNames) if (Sky.normName(c.name).startsWith(nq)) extra.push({ con: c });
    if (nq.length >= 2 || /^comet/.test(nq)) for (const cv of cometViews) if (/^comet/.test(nq) || Sky.normName(cv.name).includes(nq)) extra.push({ comet: cv });
    const anyAst = /^(asteroid|minor|dwarf)/.test(nq), neoQ = /^(neo|near)/.test(nq);
    if (nq.length >= 2 || /^\d/.test(nq)) for (const av of astViews) {
      const k = av.a.kind;
      if (anyAst ? (!/^dwarf/.test(nq) || k === 'dwarf') : neoQ ? k === 'neo' : av.name.split(/[\s()]+/).concat(av.desig, av.short).some((w) => w && Sky.normName(w).startsWith(nq)) || (nq.length >= 3 && Sky.normName(av.name).includes(nq))) extra.push({ ast: av });
    }
    // satellites: the stations and bright ones by name or number (Starlink only by its full name or number)
    if (nq.length >= 2 || /^\d/.test(nq)) {
      for (const s of satData.bright.list) if (Sky.normName(satName(s)).startsWith(nq) || Sky.normName(s.name).startsWith(nq) || String(s.id) === q.trim() || (/^sat/.test(nq) && Sat.STATIONS.has(s.id))) extra.push({ sat: s });
      if (/^starlink\d|^\d{5}/.test(nq)) for (const s of satData.starlink.list) if (Sky.normName(s.name).startsWith(nq) || String(s.id) === q.trim()) extra.push({ sat: s });
    }
    // double and variable stars by name or designation, or "double" / "variable" for the showpieces and the brightest
    if (nq.length >= 2) {
      const dq = /^doub/.test(nq), vq = /^vari/.test(nq), match = (x) => Sky.normName(x.name).startsWith(nq) || (x.gcvs && Sky.normName(x.gcvs).startsWith(nq));
      for (const x of dblList) if (dq ? x.show : match(x)) extra.push({ dbl: x });
      for (const x of varList) if (vq ? x.max <= 3.5 && x.min - x.max >= 1 : match(x)) extra.push({ vstar: x });
    }
    // a star that is also a double or variable: show it as that (it carries more to say)
    { const dv = new Set(extra.filter((x) => x.dbl || x.vstar).map((x) => (x.dbl || x.vstar).name)); for (let i = extra.length - 1; i >= 0; i--) if (extra[i].star !== undefined && dv.has(extra[i].name)) extra.splice(i, 1); }
    // the same star as both a double and a variable: keep one row each, already the case
    // meteor showers by name, or type "meteor" for those active now
    if (metOK && (nq.length >= 3 || /^met/.test(nq))) for (const sh of Meteors.SHOWERS) if (/^meteor/.test(nq) ? Meteors.activeOn(sh, now()) : Sky.normName(sh.name).includes(nq) || Sky.normName(sh.wiki).includes(nq) || sh.code.toLowerCase() === nq) extra.push({ met: sh });
    const rows = extra.slice(0, 8).map((x, i) => {
      if (x.dbl) return `<li data-x="${i}"><b>${esc(x.dbl.name)}</b><span class="small"> Double star, ${x.dbl.sep}″, mag ${x.dbl.mag}</span></li>`;
      if (x.vstar) return `<li data-x="${i}"><b>${esc(x.vstar.name)}</b><span class="small"> Variable star, mag ${x.vstar.max}–${x.vstar.min}</span></li>`;
      if (x.met) return `<li data-x="${i}"><b>${esc(x.met.name)}</b><span class="small"> Meteor shower${Meteors.activeOn(x.met, now()) ? ', active now' : ''}, ZHR ${x.met.zhr}</span></li>`;
      if (x.sat) return `<li data-x="${i}"><b>${esc(satName(x.sat))}</b><span class="small"> ${Sat.STATIONS.has(x.sat.id) ? 'Space station' : x.sat.which === 'starlink' ? 'Starlink satellite' : 'Satellite'}, catalogue number ${x.sat.id}</span></li>`;
      const nm = x.ast ? x.ast.name : x.comet ? x.comet.name : x.body ? x.body.name : x.star !== undefined ? x.name : x.con.name;
      const what = x.ast ? `${astKind(x.ast.a)}, mag ${x.ast.mag.toFixed(1)}` : x.comet ? `Comet${x.comet.mag !== null ? ', mag ' + x.comet.mag.toFixed(1) : ''}` : x.body ? (x.body.kind === 'moon' ? 'Moon' : 'Planet') : x.star !== undefined ? 'Star' : 'Constellation';
      return `<li data-x="${i}"><b>${esc(nm)}</b><span class="small"> ${what}</span></li>`;
    }).concat(res.map((r, i) => `<li data-r="${i}"><b>${esc(r.name)}</b>${r.hit ? ` <span class="small">(${esc(r.hit)})</span>` : ''}<br><span class="small">${esc(typeLabel(r.t.type))}${r.t.maj >= 0.01 ? ` · ${fmtSize(r.t.maj)}` : ''}${upNow(r.t)}</span></li>`));
    $('findList').innerHTML = rows.length ? rows.join('') : '<li class="small">Nothing found. Try a catalogue number like M 31, NGC 7000, IC 434 or C 14, or a name.</li>';
    $('findList').querySelectorAll('li[data-r]').forEach((li) => { li.onclick = () => { const t = res[+li.dataset.r].t; goTo(Object.assign({}, t, { v: t.v || Sky.raDecToVec(t.ra, t.dec) })); }; });
    $('findList').querySelectorAll('li[data-x]').forEach((li) => {
      li.onclick = () => {
        const x = extra[+li.dataset.x];
        if (x.comet) { goTo({ name: x.comet.name, v: x.comet.v }, { kind: 'comet', comet: x.comet }); return; }
        if (x.ast) { goTo({ name: x.ast.name, v: x.ast.v }, { kind: 'asteroid', asteroid: x.ast }); return; }
        if (x.sat) { goSat(x.sat.id, null, false); return; }
        if (x.met) { goObject('meteor', x.met.code, null, false); return; }
        if (x.dbl) { goObject('double', x.dbl.name, null, false); return; }
        if (x.vstar) { goObject('var', x.vstar.name, null, false); return; }
        if (x.body) { const e = Sky.azAltToEnu(x.body.az, x.body.alt); goTo({ name: x.body.name, v: Sky.mulMtV(M, e) }, { kind: x.body.kind, mag: x.body.mag, body: x.body }); }
        else if (x.star !== undefined) goTo({ name: x.name, v: [starVec[x.star * 3], starVec[x.star * 3 + 1], starVec[x.star * 3 + 2]] }, { kind: 'star', mag: starMag[x.star] });
        else goTo({ name: x.con.name, v: x.con.v }, { kind: 'con' });
      };
    });
  }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const upNow = (t) => { if (!M) return ''; const a = Sky.enuToAzAlt(Sky.mulMV(M, t.v || Sky.raDecToVec(t.ra, t.dec))); return a.alt > 0 ? ` · ${Math.round(a.alt)}° up in the ${compass(a.az)}` : ' · below horizon now'; };
  // Best targets for tonight, cached until the hour, place, Bortle or telescope changes.
  let bestCache = null, bestKey = '', bestFilter = 'all';
  function bestList() {
    const L = loc(); if (!L || !site) return null;
    const sc = currentScope(), d = now();
    const key = `${L.lat.toFixed(1)},${L.lon.toFixed(1)},${Math.floor(d.getTime() / 1800e3)},${site.bortle},${dimsKey(sc)},${hzKeyAt(L)}`;
    if (key !== bestKey) {
      bestKey = key;
      const night = Sky.nightSamples(d, L.lat, L.lon, L.alt);
      bestCache = { night, list: Sky.bestTonight(planTargets(), night, { bortle: site.bortle, frame: sc ? scopeDims(sc) : null, horizon: horizonAt(L) }) };
    }
    return bestCache;
  }
  function fitShort(t) {
    const sc = currentScope(); if (!sc || !t.maj) return '';
    const d = scopeDims(sc), best = Sky.bestFraming(d.w, d.h, t.maj, t.min || t.maj, 0, d.h >= d.w, OVERLAP);
    const n = best.plan.nx * best.plan.ny;
    if (n <= 1) return ' · fits one frame';
    const ok = Sky.withinLimit(best.plan, scopeLimit(sc), d.w, d.h);
    return ` · ${best.plan.nx}×${best.plan.ny} mosaic${ok ? '' : ' <span class="warn">(over limit)</span>'}`;
  }
  function bestRows(n, filter) {
    const b = bestList(); if (!b) return { html: '<p>Needs a location first.</p>', items: [] };
    const items = b.list.filter((x) => filter === 'all' || (filter === 'nebula' ? x.group === 'emission' || x.group === 'nebula' : x.group === filter)).slice(0, n);
    if (!items.length) return { html: `<p class="small">Nothing suitable above 30°${horizonAt(loc()) ? ' and clear of your horizon' : ''} in darkness tonight.</p>`, items };
    const html = '<ol class="best">' + items.map((x, i) => `<li data-b="${i}">${thumbHtml(x.t, 56)}<b>${esc(x.t.name)}</b><br><span class="small">${esc(typeLabel(x.t.type))}${x.t.maj >= 0.01 ? ` · ${fmtSize(x.t.maj)}` : ''} · highest ${fmtT(x.bestTime)} at ${Math.round(x.maxAlt)}° · ${x.hours.toFixed(1)} h above 30°${fitShort(x.t)}</span></li>`).join('') + '</ol>';
    return { html, items };
  }
  function wireBest(el, items) {
    el.querySelectorAll('li[data-b]').forEach((li) => { li.onclick = () => { const t = items[+li.dataset.b].t; goTo(Object.assign({}, t, { v: t.v || Sky.raDecToVec(t.ra, t.dec) })); }; });
  }
  function renderBest() {
    const b = bestList();
    const r = bestRows(25, bestFilter);
    const moonPct = b ? Math.round(b.night.moonFrac * 100) : 0;
    const win = b && b.night.samples.length ? `Darkness ${fmtT(b.night.samples[0].t)} to ${fmtT(b.night.samples[b.night.samples.length - 1].t)}${b.night.deep ? '' : ' (twilight only)'}, Moon ${moonPct}% lit. ` : '';
    const hzr = S.hzOn && horizonRecAt(loc());
    $('bestNote').innerHTML = `${win}${hzr && hzr.pts.length ? `Your horizon “${esc(hzr.name)}” is taken into account. ` : ''}Ranked for ${currentScope() ? scopeTitle(currentScope()) + ', ' : ''}a Bortle ${site ? site.bortle : '?'} site: high in the sky for longest, bright and big enough, and away from the Moon. Galaxies drop down the list in bright or moonlit skies.`;
    $('bestBody').innerHTML = r.html; wireBest($('bestBody'), r.items);
    document.querySelectorAll('#bestFilters button').forEach((x) => x.classList.toggle('on', x.dataset.f === bestFilter));
  }
  document.querySelectorAll('#bestFilters button').forEach((x) => { x.onclick = () => { bestFilter = x.dataset.f; renderBest(); }; });
  $('findBtn').onclick = () => { openSheet('findSheet'); renderFind(); };
  $('findQ').oninput = renderFind;
  $('findClear').onclick = () => { $('findQ').value = ''; renderFind(); $('findQ').focus(); };

  // ---------- touch: drag to look around, pinch to zoom, tap for info ----------
  const ptrs = new Map(); let pinch0 = null, dragged = false, down = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged = false; down = { x: e.clientX, y: e.clientY, t: Date.now() };
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: S.fov }; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2 && pinch0) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      S.fov = clamp(pinch0.fov * pinch0.d / Math.max(d, 1), MIN_FOV, 150); dragged = true; dirty = true; return;
    }
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) dragged = true;
    if (dragged && S.view !== 'follow') {
      const degPerPx = (S.fov / innerWidth);
      pan.az -= dx * degPerPx; pan.alt += dy * degPerPx; pan.alt = clamp(pan.alt, -40, 80); dirty = true;
    }
  });
  const end = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) { if (pinch0) save(); pinch0 = null; }
    if (ptrs.size === 0 && !dragged && down && Date.now() - down.t < 500) tap(e.clientX * DPR, e.clientY * DPR);
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch0 = null; });
  canvas.addEventListener('wheel', (e) => { S.fov = clamp(S.fov * (e.deltaY > 0 ? 1.1 : 0.9), MIN_FOV, 150); save(); dirty = true; }, { passive: true });

  function tap(x, y) {
    if (hzEdit) { hzTap(x, y); return; }
    let best = null, bd = 1e9;
    // Stars, planets and the Moon are points, so they win over a big deep-sky circle when the tap is close to them.
    for (const h of hits) { const d = Math.hypot(h.x - x, h.y - y), sc = h.kind === 'dso' ? d * 1.6 : h.kind === 'con' ? d * 2.5 : h.exact ? d * 0.3 : d; if (d < h.r && sc < bd) { bd = sc; best = h; } }
    if (!best) best = conLineAt(x, y);
    if (!best) { closePopup(); selected = null; dirty = true; return; }
    showInfo(best);
  }
  // The constellation whose stick figure passes closest to a tap, if it's within a finger's width.
  function conLineAt(x, y) {
    if (!S.layers.constLines || !lastView || !M) return null;
    const { cam, k } = lastView, cx = W / 2, cy = H / 2, lim = 16 * DPR;
    let bi = -1, bd = lim;
    const sp = (v) => { const e = Sky.mulMV(M, v); if (e[2] < 0) return null; const p = Sky.project(e, cam); return p && p.z > -0.6 ? [cx + p.x * k, cy - p.y * k] : null; };
    constLines.forEach((segs, i) => {
      for (const seg of segs) {
        let a = sp(seg[0]);
        for (let j = 1; j < seg.length; j++) {
          const b = sp(seg[j]);
          if (a && b) {
            const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
            const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1);
            const d = Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
            if (d < bd) { bd = d; bi = i; }
          }
          a = b;
        }
      }
    });
    if (bi < 0) return null;
    const c = conByAbbr[constAbbr[bi]];
    return c ? { kind: 'con', name: c.name, ab: c.ab, v: Sky.mulMV(M, c.v) } : null;
  }
  // What the info box says about a minor planet: what it is, how bright, how far, how big and how fast it moves.
  function asteroidText(av) {
    const a = av.a, AUKM = 149597870.7, d = av.delta * AUKM;
    const dist = av.delta < 0.05 ? `${Math.round(d).toLocaleString('en')} km from Earth (${(d / 384400).toFixed(1)} times the Moon's distance)`
      : av.delta < 5 ? `${(d / 1e6).toFixed(av.delta < 0.5 ? 1 : 0)} million km from Earth` : `${av.delta.toFixed(1)} AU from Earth (light takes ${(av.delta * 499 / 3600).toFixed(1)} hours)`;
    const size = a.diam ? `About ${a.diam >= 100 ? Math.round(a.diam) : a.diam} km across` : `Roughly ${(() => { const km = 1329 / Math.sqrt(0.14) * Math.pow(10, -a.H / 5); return km < 1 ? Math.round(km * 1000 / 10) * 10 + ' m' : km.toFixed(1) + ' km'; })()} across (guessed from its brightness)`;
    let rate = '';
    try {
      const t = now(), v2 = Sky.asteroidView(a, new Date(t.getTime() + 3600e3)), v1 = Sky.asteroidView(a, t);
      const am = Math.acos(clamp(Sky.dot(v1.v, v2.v), -1, 1)) * R2D * 60;
      rate = am >= 60 ? `${(am / 60).toFixed(1)}° an hour` : am >= 1 ? `${am.toFixed(1)}′ an hour` : `${(am * 60).toFixed(0)}″ an hour`;
    } catch (e) { /* skip */ }
    const pk = a.peak !== undefined && a.peakAt ? new Date(a.peakAt + 'T12:00:00Z') : null;
    return `<br>${astKind(a)}: ${cometEye(av.mag)}` +
      `<br>${dist}, ${av.r.toFixed(2)} AU from the Sun` +
      `<br>${size}${a.H !== undefined ? ` (H ${a.H})` : ''}` +
      (rate ? `<br>Moves ${rate} against the stars` : '') +
      (pk ? `<br><span class="small">${pk < now() ? 'Was brightest' : 'Brightest in the coming year'}: about magnitude ${a.peak} around ${pk.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}.` +
        `${a.kind === 'neo' && av.delta < 0.2 ? ' Near a close pass its position can be off by a few arcminutes or more: check JPL before imaging.' : ''}</span>` : '');
  }
  // Info box for an object (a tap hit, or a search result). best.v is its ENU direction now.
  function showInfo(best, low) {
    const a = Sky.enuToAzAlt(best.v);
    const tgt = best.kind === 'dso' || best.kind === 'search' ? targetByName.get(best.name) : null;
    let txt = `<b>${best.name}</b>${tgt ? thumbHtml(tgt, 220).replace('class="thumb', 'class="thumb big') + '<span class="small">Long-press the picture to use your own photo</span>' : ''}<br>${Math.round(a.alt)}° up, bearing ${Math.round(a.az) % 360}° (${compass(a.az)})`;
    if (best.mag !== undefined && best.kind !== 'dso' && best.kind !== 'comet' && best.kind !== 'asteroid') txt += `<br>Magnitude ${best.mag.toFixed(1)}`;
    if (best.kind === 'comet' && best.comet) {
      const cv = best.comet, c = cv.c, Tp = new Date((c.T - 2440587.5) * 864e5);
      txt += `<br>Comet: ${cometEye(cv.mag)}` +
        `<br>${(cv.delta * 149.598).toFixed(cv.delta < 0.5 ? 1 : 0)} million km from Earth, ${cv.r.toFixed(2)} AU from the Sun` +
        `<br>${Tp < now() ? 'Was closest' : 'Closest'} to the Sun on ${Tp.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} (${c.q.toFixed(2)} AU)` +
        (c.peak !== undefined && c.peakAt ? `<br><span class="small">Brightest about magnitude ${c.peak} around ${new Date(c.peakAt + 'T12:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}. Comet forecasts are rough; the tail is drawn pointing away from the Sun.</span>` : '');
    }
    const ast = best.kind === 'asteroid' && best.asteroid ? best.asteroid : null;
    if (ast) txt += asteroidText(ast);
    if (best.kind === 'meteor' && best.meteor) txt += meteorText(best.meteor);
    if (best.kind === 'double' && best.dbl) txt += doubleText(best.dbl);
    if (best.kind === 'var' && best.vstar) txt += variableText(best.vstar);
    const sat = best.kind === 'sat' && best.sat ? best.sat : null;
    if (sat) { txt += satText(sat); selected = { name: best.name, v: Sky.mulMtV(M, best.v), maj: 0, sat }; dirty = true; }
    const pp = best.kind === 'planet' ? planetPanel(best.name) : best.kind === 'moon' ? planetPanel('Moon') : null;
    if (pp) txt += pp.html;
    if (best.kind === 'moon' && !pp) txt += `<br>${Sky.moonPhaseName(best.body.phaseAngle)}, ${Math.round(best.body.frac * 100)}% lit`;
    if (best.kind === 'con') {
      const c = constNames.find((x) => x.name === best.name);
      if (c && !best.ab) best.ab = c.ab;
      txt += `<br>Constellation${best.ab ? ` (${best.ab})` : ''}` + `<br><span class="small">Height and bearing are for its middle.${best.ab && constAbbr.includes(best.ab) ? ' Its stick figure is shown in yellow.' : ''}</span>`;
    }
    pickedCon = best.kind === 'con' ? best.ab || null : null; dirty = true;
    if (best.kind === 'pole') txt += poleText(best);
    const ct = best.kind !== 'con' ? coordText(best) : '';
    if (ct) txt += `<br><span class="small">${ct}</span>`;
    if (best.kind === 'dso' || best.kind === 'star') {
      // which constellation it's in
      const q = Sky.mulMtV(M, best.v), raH = ((Math.atan2(q[1], q[0]) * R2D + 360) % 360) / 15, dec = Math.asin(clamp(q[2], -1, 1)) * R2D;
      try { txt += `<br><span class="small">In ${Astronomy.Constellation(raH, dec).name}</span>`; } catch (e) { /* ignore */ }
    }
    if (best.kind === 'dso' && tgt && tgt.quasar) txt += `<br>Quasar, magnitude ${(Math.round(tgt.mag * 10 + 1e-6) / 10).toFixed(1)}, redshift ${tgt.z.toFixed(3)}<br><span class="small">Its light set out about ${Sky.lookbackGyr(tgt.z).toFixed(1)} billion years ago. It shows as a faint star; the picture is ${Math.round(tgt.fov * 60)}′ across.</span>`;
    else if (best.kind === 'dso') txt += (best.target ? `<br>${best.type ? best.type[0].toUpperCase() + best.type.slice(1) + ', s' : 'S'}ize about ${fmtSize(best.maj)} × ${fmtSize(best.min)}` : `<br>${best.visible ? 'Should be visible by eye here now' : `Needs Bortle ${best.need} or darker`}`) + fitText(best);
    const vis = best.kind === 'dso' || best.kind === 'star' || best.kind === 'search' || best.kind === 'asteroid' || best.kind === 'double' || best.kind === 'var' ? visibility(Sky.mulMtV(M, best.v)) : null;
    if (vis) txt += `<br>${vis.text}` + (vis.at ? `<br><button id="atBtn" style="margin-top:6px">Show the sky at ${fmtT(vis.at)}</button>` : '');
    if (best.kind === 'double' && best.dbl && best.dbl.wds) txt += `<br><a class="extLink" href="https://www.stelledoppie.it/index2.php?cerca_database=${encodeURIComponent(best.dbl.wds)}&azione=cerca_testo_database&nofilter=1" target="_blank" rel="noopener">Stelle Doppie (WDS ${esc(best.dbl.wds)})</a>`;
    if (best.kind === 'var' && best.vstar) txt += `<br><a class="extLink" href="https://www.aavso.org/vsx/index.php?view=results.get&ident=${encodeURIComponent(best.vstar.gcvs)}" target="_blank" rel="noopener">AAVSO VSX</a>`;
    if (sat) txt += `<br><a class="extLink" href="https://www.heavens-above.com/SatInfo.aspx?satid=${sat.id}" target="_blank" rel="noopener">Heavens-Above</a> <a class="extLink" href="https://celestrak.org/satcat/table-satcat.php?CATNR=${sat.id}" target="_blank" rel="noopener">CelesTrak</a>`;
    if (currentScope() && best.kind !== 'star' && best.kind !== 'con' && best.kind !== 'sat' && best.kind !== 'meteor' && best.kind !== 'double' && best.kind !== 'var') txt += `<br><br><button id="frameBtn">Put ${scopeTitle(currentScope())} frame here</button>` + (best.maj ? ` <button id="bestBtn">Best framing</button>` : '');
    if (S.view === 'follow' && orientCam) txt += `<br><br><button id="alignBtn">Line up on this</button><div class="small" style="margin-top:6px">Only if you are pointing the phone straight at it now.</div>`;
    // Quasars: SIMBAD and NED (searched at its position) have the real data; Wikipedia only if it has an article.
    const qso = tgt && tgt.quasar ? tgt : null;
    const wq = qso || ast || sat ? null : wikiQuery(best);
    if (qso) {
      const simbad = `https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=${qso.ra}+${qso.dec >= 0 ? '%2B' : ''}${qso.dec}&CooFrame=ICRS&CooEpoch=2000&CooEqui=2000&Radius=10&Radius.unit=arcsec`;
      const ned = `https://ned.ipac.caltech.edu/conesearch?search_type=Near%20Position%20Search&in_csys=Equatorial&in_equinox=J2000&coordinates=${qso.ra}d%20${qso.dec}d&radius=0.17`;
      txt += `<br><a class="extLink" href="${simbad}" target="_blank" rel="noopener">SIMBAD</a> <a class="extLink" href="${ned}" target="_blank" rel="noopener">NED</a><span id="qsoWiki"></span>`;
    }
    if (ast) {
      // JPL's Small-Body Database and the Minor Planet Center have the real data; Wikipedia only if it has an article.
      const id = encodeURIComponent(ast.desig);
      txt += `<br><a class="extLink" href="https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${id}" target="_blank" rel="noopener">JPL Small-Body Database</a> <a class="extLink" href="https://minorplanetcenter.net/db_search/show_object?object_id=${id}" target="_blank" rel="noopener">Minor Planet Center</a><span id="astWiki"></span>`;
    }
    if (planView && planReturn) txt += `<br><button id="hintPlan" style="margin-top:8px;padding:6px 14px">◂ Back to plan</button>`;
    const mountable = S.mount && M && !['sat', 'meteor', 'con', 'pole'].includes(best.kind);
    txt += `<br>` + (S.logOn && !['sat', 'meteor', 'con', 'pole'].includes(best.kind) ? `<button id="logThis" style="margin-top:8px;padding:6px 14px">Log</button> ` : '') + (mountable ? `<button id="mountBtn" style="margin-top:8px;padding:6px 14px">Mount / plate solve</button> ` : '') + (wq ? `<button id="wikiBtn" style="margin-top:8px;padding:6px 14px">Wikipedia</button> ` : '') + (best.kind === 'comet' && best.comet ? `<button id="jplBtn" style="margin-top:8px;padding:6px 14px">NASA JPL</button> ` : '') + `<button id="hintClose" style="margin-top:8px;padding:6px 14px">Close</button>`;
    popupOpen = true; $('hint').style.top = low ? '66%' : ''; $('hint').innerHTML = txt; $('hint').style.display = 'block'; fitHint(low);
    $('hint').querySelectorAll('img').forEach((im) => { if (!im.complete) im.addEventListener('load', () => fitHint(low), { once: true }); });
    fitHint();
    if (pp && $('planetCv')) {
      refreshPlanet = () => { drawPlanetClose($('planetCv'), pp.v); if ($('moonCv')) drawPlanetView($('moonCv'), pp.v); };
      refreshPlanet();
      const notes = $('moonCv') ? drawPlanetView($('moonCv'), pp.v) : [];
      if (notes.length) $('planetNote').innerHTML += '<br>' + notes.join('. ') + '.';
      if ($('moonCv')) {
        pickedMoon = null;
        $('moonCv').onclick = (ev) => {
          const cv = $('moonCv'), r = cv.getBoundingClientRect(), k = cv.width / r.width;
          const x = (ev.clientX - r.left) * k, y = (ev.clientY - r.top) * k;
          let hit = null, hd = 40 * k; // generous: the dot or its name
          for (const m of cv._moons || []) { const d = Math.min(Math.hypot(m.x - x, m.y - y), Math.hypot(m.x - x, (m.ly - 8) - y)); if (d < hd) { hd = d; hit = m; } }
          pickedMoon = hit ? hit.name : null; drawPlanetView(cv, pp.v);
          showMoonInfo(hit ? hit.name : null, pp.v.name, hit ? `Now ${Math.round(hit.dist)}″ from ${pp.v.name} (${hit.rj.toFixed(1)} ${pp.v.name} radii) in the eyepiece.` : '');
        };
      }
      document.querySelectorAll('#hint .moonChip').forEach((b) => { b.onclick = () => { document.querySelectorAll('#hint .moonChip').forEach((x) => x.classList.toggle('on', x === b)); showMoonInfo(b.dataset.m, pp.v.name, ''); }; });
    }
    $('hintClose').onclick = () => { closePopup(); selected = null; dirty = true; };
    if (qso && navigator.onLine !== false) {
      const cands = Sky.wikiCandidates(best.name, qso);
      wikiFind(cands).then((title) => {
        const el = $('qsoWiki'); if (!title || !el) return;
        el.innerHTML = ' <button id="qsoWikiBtn" style="margin-top:8px;padding:6px 14px">Wikipedia</button>';
        $('qsoWikiBtn').onclick = () => openWiki(title, best.name, [{ title }]);
        fitHint();
      });
    }
    if (ast && navigator.onLine !== false) {
      const a = ast.a, nm = a.short && a.short !== a.desig ? a.short : null;
      const cands = (a.num === 1 ? ['Ceres (dwarf planet)'] : a.num === 134340 ? ['Pluto'] : [])
        .concat(a.num && nm ? [`${a.num} ${nm}`, `${nm} (dwarf planet)`] : [], a.num ? [`(${a.num}) ${a.desig}`] : [], a.desig ? [a.desig] : [])
        .map((title) => ({ title, need: 'asteroid|minor planet|dwarf planet|plutoid|trans-neptunian|object|belt|trojan|centaur' }));
      wikiFind(cands).then((title) => {
        const el = $('astWiki'); if (!title || !el) return;
        el.innerHTML = ' <button id="astWikiBtn" style="margin-top:8px;padding:6px 14px">Wikipedia</button>';
        $('astWikiBtn').onclick = () => openWiki(title, best.name, [{ title }]);
        fitHint();
      });
    }
    if ($('wikiBtn')) $('wikiBtn').onclick = () => openWiki(wq, best.name, best.kind === 'dso' || best.kind === 'search' ? Sky.wikiCandidates(best.name, tgt || (best.t && best.t)) : null);
    if ($('hintPlan')) $('hintPlan').onclick = backToPlan;
    if ($('logThis')) $('logThis').onclick = () => { closePopup(); logNew({ name: best.name, v: Sky.mulMtV(M, best.v) }); };
    if ($('mountBtn')) $('mountBtn').onclick = () => { closePopup(); openMount(best.name, Sky.mulMtV(M, best.v), false); };
    if ($('jplBtn')) $('jplBtn').onclick = () => window.open('https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=' + encodeURIComponent(best.comet.desig), '_blank', 'noopener');
    if ($('atBtn')) $('atBtn').onclick = () => {
      const obj = { name: best.name, v: Sky.mulMtV(M, best.v), maj: best.maj, min: best.min, pa: best.pa, type: best.type };
      tOffsetH = Math.round((vis.at - Date.now()) / 3600e3 * 4) / 4; recompute(true);
      goTo(obj, best);
    };
    if ($('frameBtn')) $('frameBtn').onclick = () => {
      S.frameLock = { name: best.name, v: Sky.mulMtV(M, best.v), maj: best.maj, min: best.min, pa: best.pa || 0 };
      closePopup(); renderScopeBar(); zoomToFrame();
    };
    if ($('bestBtn')) $('bestBtn').onclick = () => {
      S.frameLock = { name: best.name, v: Sky.mulMtV(M, best.v), maj: best.maj, min: best.min, pa: best.pa || 0 };
      closePopup(); bestFraming();
    };
    if ($('alignBtn')) $('alignBtn').onclick = () => {
      // Turn the compass so this object sits where the phone is pointing.
      const f = Sky.enuToAzAlt(orientCam.f);
      let dAz = a.az - f.az; dAz = ((dAz + 540) % 360) - 180;
      S.corr = clamp(Math.round(((S.corr || 0) + dAz) * 2) / 2, -30, 30); $('corr').value = S.corr; $('corrLbl').textContent = S.corr + '°'; save();
      orientCam = null; closePopup();
    };
  }


  // ---------- mount and plate solving: coordinates to copy, a share link, the frame centre and mosaic panels as CSV ----------
  // Pointing an ASIAIR, NINA, Ekos or SkySafari setup at a target: they all take J2000 (or JNow) RA/Dec typed or pasted in.
  const hms = (deg) => { let t = Math.round((((deg % 360) + 360) % 360) / 15 * 36000) / 10; const h = Math.floor(t / 3600) % 24; t -= Math.floor(t / 3600) * 3600; const m = Math.floor(t / 60); return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}m${(t - m * 60).toFixed(1).padStart(4, '0')}s`; };
  const dms = (deg) => { const sg = deg < 0 ? '-' : '+'; let t = Math.round(Math.abs(deg) * 3600); const d = Math.floor(t / 3600); t -= d * 3600; const m = Math.floor(t / 60); return `${sg}${String(d).padStart(2, '0')}°${String(m).padStart(2, '0')}'${String(t - m * 60).padStart(2, '0')}"`; };
  const radec = (q) => { const c = Sky.coordSystems(q, now()); return { j: c.j2000, n: c.jnow || c.j2000 }; };
  // Position angle (degrees east of north) of the frame's "up" at its centre t (ENU), as NINA's framing calls rotation
  function framePA(t) {
    if (!M) return 0;
    const q = Sky.mulMtV(M, t), nDir = Sky.norm([-q[0] * q[2], -q[1] * q[2], 1 - q[2] * q[2]]), eDir = Sky.norm(Sky.cross([0, 0, 1], q));
    const up = Sky.frameBasis(t, frameUp(), S.scopeRot).up, N = Sky.mulMV(M, nDir), E = Sky.mulMV(M, eDir);
    return wrap360(Math.atan2(Sky.dot(up, E), Sky.dot(up, N)) * R2D);
  }
  function copyText(txt, btn) {
    const done = () => { if (btn) { const o = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = o; }, 1500); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => prompt('Copy:', txt));
    else prompt('Copy:', txt);
  }
  function download(name, text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  // The panel: name and J2000 vector of a target (q), or the telescope frame (with its rotation and mosaic panels)
  function openMount(name, q, frame) {
    const el = $('mountBody'); if (!el || !q) return;
    const c = radec(q), shareUrl = LIVE + '#t=' + c.j.ra.toFixed(5) + ',' + c.j.dec.toFixed(5) + ',' + encodeURIComponent(name);
    const rows = [
      ['J2000 (ASIAIR, NINA, Ekos, SkySafari)', `${hms(c.j.ra)} ${dms(c.j.dec)}`],
      ['J2000, decimal degrees', `${c.j.ra.toFixed(5)} ${c.j.dec >= 0 ? '+' : ''}${c.j.dec.toFixed(5)}`],
      ['JNow (of date)', `${hms(c.n.ra)} ${dms(c.n.dec)}`],
    ];
    let panels = [];
    const sc = frame && currentScope();
    if (sc && lastFrameCentre) {
      const pa = framePA(lastFrameCentre), d = scopeDims(sc);
      rows.push(['Frame rotation (position angle of its top, east of north)', `${pa.toFixed(1)}°`]);
      const plan = S.mosaic ? currentPlan(sc, lastFrameCentre) : null;
      if (plan && plan.nx * plan.ny > 1) {
        const basis = Sky.frameBasis(lastFrameCentre, frameUp(), S.scopeRot), sx = d.w * (1 - OVERLAP), sy = d.h * (1 - OVERLAP);
        for (let j = 0; j < plan.ny; j++) for (let i = 0; i < plan.nx; i++) {
          const cc = radec(Sky.mulMtV(M, Sky.offsetCentre(lastFrameCentre, basis, (i - (plan.nx - 1) / 2) * sx, ((plan.ny - 1) / 2 - j) * sy)));
          panels.push({ n: panels.length + 1, row: j + 1, col: i + 1, c: cc.j });
        }
      }
    }
    el.innerHTML = `<p><b>${esc(name)}</b></p>` + rows.map(([k, v], i) => `<div class="row"><span><span class="small">${k}</span><br><b style="font-variant-numeric:tabular-nums">${v}</b></span><button data-copy="${i}" style="padding:6px 12px">Copy</button></div>`).join('') +
      (panels.length ? `<p class="small">Mosaic: ${panels.length} panels, ${Math.round(OVERLAP * 100)}% overlap.</p><table class="plan"><tr><th>Panel</th><th>RA (J2000)</th><th>Dec</th></tr>${panels.map((p) => `<tr><td>${p.n} (r${p.row} c${p.col})</td><td>${hms(p.c.ra)}</td><td>${dms(p.c.dec)}</td></tr>`).join('')}</table>` : '') +
      `<button id="mShare" style="width:100%;padding:10px;margin:6px 0">Share a link to this target</button>` +
      `<button id="mCsv" style="width:100%;padding:10px;margin:0 0 6px">Download as CSV${panels.length ? ' (all panels)' : ''}</button>` +
      `<p class="small">In <b>ASIAIR</b>: Preview or Autorun › Go To › enter the J2000 RA and Dec, then use Plate Solve to centre. In <b>N.I.N.A.</b>: Framing Assistant › paste the coordinates and set the rotation; the CSV loads into the Advanced Sequencer's target import. In <b>Ekos</b> and <b>SkySafari</b>: search or type the coordinates. Smart telescopes (Seestar, DWARF) take the target by name in their own apps. Coordinates are J2000 unless marked JNow; most mounts and plate solvers want J2000.</p>`;
    el.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => copyText(rows[+b.dataset.copy][1], b); });
    $('mShare').onclick = () => {
      const text = `${name}: ${rows[0][1]} (J2000)`;
      if (navigator.share) navigator.share({ title: name, text, url: shareUrl }).catch(() => {}); else copyText(`${text} ${shareUrl}`, $('mShare'));
    };
    $('mCsv').onclick = () => {
      const fn = (name.replace(/[^\w-]+/g, '_') || 'target') + '.csv', q2 = (s) => `"${String(s).replace(/"/g, '""')}"`;
      const pa = sc && lastFrameCentre ? framePA(lastFrameCentre).toFixed(1) : '';
      const lines = ['Name,RA (J2000),Dec (J2000),RA deg,Dec deg,Rotation deg'].concat(
        (panels.length ? panels.map((p) => ({ nm: `${name} panel ${p.n}`, c: p.c })) : [{ nm: name, c: c.j }]).map((x) => [q2(x.nm), hms(x.c.ra), q2(dms(x.c.dec)), x.c.ra.toFixed(5), x.c.dec.toFixed(5), pa].join(',')));
      download(fn, lines.join('\r\n') + '\r\n');
    };
    openSheet('mountSheet');
  }
  // A shared link (…#t=RA,Dec,name) opens the app on that target
  function openSharedTarget() {
    const m = location.hash.match(/^#t=(-?[\d.]+),(-?[\d.]+),?(.*)$/); if (!m || !M) return;
    const name = decodeURIComponent(m[3] || '') || 'Shared target';
    history.replaceState(null, '', location.pathname + location.search);
    const known = targetByName.get(name);
    goTo(known ? { name, v: known.v || Sky.raDecToVec(+m[1], +m[2]), maj: known.maj, min: known.min, pa: known.pa, type: known.type } : { name, v: Sky.raDecToVec(+m[1], +m[2]) }, { kind: 'search', target: !!known });
  }


  // ---------- session log: what you shot, where, when and with which rig (kept on the phone; CSV and JSON export) ----------
  const LOG_KEY = 'astrotraveller.log';
  const logLoad = () => { try { const a = JSON.parse(localStorage.getItem(LOG_KEY)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const logSave = (a) => localStorage.setItem(LOG_KEY, JSON.stringify(a));
  const FILTERS = ['None', 'UV/IR cut', 'Light pollution (broadband)', 'Duo-band (Hα + OIII)', 'Hα', 'OIII', 'SII', 'L', 'R', 'G', 'B', 'Other'];
  const fmtDur = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
  const localInput = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16); };
  let logDraft = null, logDel = null;
  // Start a new entry, filled in from now: the target (if any), where you are, your telescope, the sky and the Moon
  function logNew(target) {
    const L = homeLoc() || loc(), sc = currentScope(), moon = bodies.find((b) => b.kind === 'moon');
    const q = target && target.v ? target.v : null, c = q ? Sky.coordSystems(q, now()).j2000 : null; // target.v: J2000 unit vector
    logDraft = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), start: Date.now(), target: target ? target.name : '',
      ra: c ? +c.ra.toFixed(4) : null, dec: c ? +c.dec.toFixed(4) : null, place: L ? (planView ? planView.name : placeName(L)) : '', lat: L ? +L.lat.toFixed(3) : null, lon: L ? +L.lon.toFixed(3) : null,
      rig: sc ? scopeTitle(sc) : '', filter: 'None', sub: 60, count: 0, gain: '', seeing: 3, notes: '',
      bortle: site ? site.bortle : null, moon: moon ? Math.round(moon.frac * 100) : null };
    renderLog(); openSheet('logSheet');
    const f = $('logForm'); if (f) f.scrollIntoView({ block: 'start' });
  }
  function renderLog() {
    const el = $('logBody'); if (!el) return;
    const all = logLoad().sort((a, b) => b.start - a.start);
    let h = '';
    if (logDraft) {
      const d = logDraft, rigs = allScopes().map(scopeTitle);
      if (d.rig && !rigs.includes(d.rig)) rigs.unshift(d.rig);
      h += `<div id="logForm"><h3>${all.some((x) => x.id === d.id) ? 'Edit entry' : 'New entry'}</h3>
        <div class="row"><span>Target</span><input type="text" id="lgTarget" value="${esc(d.target)}" placeholder="M 31, NGC 7000…" style="width:60%"></div>
        <div class="row"><span>Started</span><input type="datetime-local" id="lgStart" value="${localInput(d.start)}" style="width:auto"></div>
        <div class="row"><span>Telescope</span><select id="lgRig" style="width:auto;max-width:60%"><option value="">–</option>${rigs.map((r) => `<option${r === d.rig ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
        <div class="row"><span>Filter</span><select id="lgFilter" style="width:auto">${FILTERS.map((f) => `<option${f === d.filter ? ' selected' : ''}>${f}</option>`).join('')}</select></div>
        <div class="row"><span>Sub-exposure (s)</span><input type="number" id="lgSub" min="0" step="1" value="${d.sub}"></div>
        <div class="row"><span>Number of subs</span><input type="number" id="lgCount" min="0" step="1" value="${d.count || ''}" placeholder="0"></div>
        <div class="row"><span>Gain / ISO</span><input type="text" id="lgGain" value="${esc(d.gain)}"></div>
        <div class="row"><span>Seeing (1 poor – 5 great)</span><select id="lgSeeing" style="width:auto">${[1, 2, 3, 4, 5].map((n) => `<option${n === d.seeing ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="row" style="display:block"><span>Notes</span><textarea id="lgNotes" rows="3" style="width:100%;margin-top:6px;font:inherit;color:var(--fg);background:#111521;border:1px solid var(--line);border-radius:8px;padding:6px 8px">${esc(d.notes)}</textarea></div>
        <p class="small">${esc(d.place || 'Place unknown')}${d.bortle ? `, Bortle ${d.bortle}` : ''}${d.moon !== null ? `, Moon ${d.moon}% lit` : ''}.</p>
        <div style="display:flex;gap:8px"><button id="lgSave" style="flex:1;padding:10px">Save</button><button id="lgCancel" style="flex:1;padding:10px">Cancel</button></div></div>`;
    } else h += `<button id="lgNew" style="width:100%;padding:12px;margin:4px 0">＋ New entry</button>`;
    if (!all.length) h += '<p class="small">Nothing logged yet. Add an entry here, or tap <b>Log</b> in any target\'s info box to start one with the target, place, telescope, sky and Moon filled in.</p>';
    else {
      // integration time per target, over all nights
      const tot = new Map(); for (const e of all) if (e.target) { const t = tot.get(e.target) || { s: 0, nights: new Set() }; t.s += (+e.sub || 0) * (+e.count || 0); t.nights.add(new Date(e.start).toDateString()); tot.set(e.target, t); }
      const top = [...tot.entries()].filter(([, t]) => t.s > 0).sort((a, b) => b[1].s - a[1].s).slice(0, 8);
      if (top.length) h += '<h3>Integration so far</h3><ul class="vis">' + top.map(([n, t]) => `<li><b>${esc(n)}</b>: ${fmtDur(t.s)} over ${t.nights.size} night${t.nights.size > 1 ? 's' : ''}</li>`).join('') + '</ul>';
      // by night (the evening's date) and place
      const groups = new Map();
      for (const e of all) { const ev = new Date(e.start - 12 * 3600e3), k = ev.toDateString() + '|' + (e.place || ''); if (!groups.has(k)) groups.set(k, { ev, place: e.place, list: [] }); groups.get(k).list.push(e); }
      h += '<h3>Sessions</h3>';
      for (const g of groups.values()) {
        h += `<p style="margin-top:12px"><b>Night of ${g.ev.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b>${g.place ? ` · ${esc(g.place)}` : ''}</p><ul class="results">` +
          g.list.map((e) => `<li data-log="${e.id}"><b>${esc(e.target || 'Untitled')}</b> <span class="small">${new Date(e.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${e.rig ? ' · ' + esc(e.rig) : ''}${e.filter && e.filter !== 'None' ? ' · ' + esc(e.filter) : ''}${e.count ? ` · ${e.count} × ${e.sub} s = ${fmtDur(e.count * e.sub)}` : ''}${e.gain ? ' · gain ' + esc(e.gain) : ''} · seeing ${e.seeing}/5${e.bortle ? ` · Bortle ${e.bortle}` : ''}${e.moon !== null && e.moon !== undefined ? ` · Moon ${e.moon}%` : ''}</span>${e.notes ? `<br><span class="small">${esc(e.notes)}</span>` : ''}` +
            `<br><button data-lgedit="${e.id}" style="padding:4px 10px;margin-top:6px">Edit</button> <button data-lgdel="${e.id}" style="padding:4px 10px;margin-top:6px">${logDel === e.id ? 'Tap again to delete' : 'Delete'}</button>${e.ra !== null && e.ra !== undefined ? ` <button data-lgsky="${e.id}" style="padding:4px 10px;margin-top:6px">Show on sky</button>` : ''}</li>`).join('') + '</ul>';
      }
    }
    h += `<h3>Export and backup</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="lgCsv" style="flex:1;padding:10px"${all.length ? '' : ' disabled'}>Download CSV</button><button id="lgJson" style="flex:1;padding:10px"${all.length ? '' : ' disabled'}>Back up (JSON)</button><button id="lgImport" style="flex:1;padding:10px">Restore…</button></div><input type="file" id="lgFile" accept=".json,application/json" hidden>
      <p class="small">The log is kept on this phone only. Back it up now and then, or restore it on another phone; restoring adds entries you don't already have.</p>`;
    el.innerHTML = h;
    const v = (id) => $(id).value;
    if ($('lgNew')) $('lgNew').onclick = () => logNew(null);
    if ($('lgCancel')) $('lgCancel').onclick = () => { logDraft = null; renderLog(); };
    if ($('lgSave')) $('lgSave').onclick = () => {
      const d = Object.assign(logDraft, { target: v('lgTarget').trim(), start: new Date(v('lgStart')).getTime() || logDraft.start, rig: v('lgRig'), filter: v('lgFilter'),
        sub: Math.max(0, +v('lgSub') || 0), count: Math.max(0, Math.round(+v('lgCount') || 0)), gain: v('lgGain').trim(), seeing: +v('lgSeeing'), notes: v('lgNotes').trim() });
      // a target typed in by name: find its position if the app knows it
      if (d.target && (d.ra === null || d.ra === undefined)) { const t = targetByName.get(d.target) || (() => { try { const r = Sky.searchItems(searchList, d.target, 1); return r[0] && r[0].t; } catch (e) { return null; } })(); if (t) { d.ra = t.ra; d.dec = t.dec; } }
      const a = logLoad().filter((x) => x.id !== d.id); a.push(d); logSave(a); logDraft = null; renderLog();
    };
    el.querySelectorAll('[data-lgedit]').forEach((b) => { b.onclick = () => { logDraft = Object.assign({}, logLoad().find((x) => x.id === b.dataset.lgedit)); renderLog(); $('logForm').scrollIntoView({ block: 'start' }); }; });
    el.querySelectorAll('[data-lgdel]').forEach((b) => { b.onclick = () => { if (logDel === b.dataset.lgdel) { logSave(logLoad().filter((x) => x.id !== logDel)); logDel = null; } else logDel = b.dataset.lgdel; renderLog(); }; });
    el.querySelectorAll('[data-lgsky]').forEach((b) => { b.onclick = () => { const e = logLoad().find((x) => x.id === b.dataset.lgsky); if (e) { openSheet(null); goTo({ name: e.target, v: Sky.raDecToVec(e.ra, e.dec) }, { kind: 'search', target: targetByName.has(e.target) }); } }; });
    const stamp = new Date().toISOString().slice(0, 10);
    $('lgCsv').onclick = () => {
      const q2 = (s) => `"${String(s === null || s === undefined ? '' : s).replace(/"/g, '""')}"`;
      const cols = ['start', 'target', 'ra', 'dec', 'place', 'lat', 'lon', 'rig', 'filter', 'sub', 'count', 'gain', 'seeing', 'bortle', 'moon', 'notes'];
      const rows = logLoad().sort((a, b) => a.start - b.start).map((e) => cols.map((c) => q2(c === 'start' ? new Date(e.start).toISOString() : e[c])).join(','));
      download(`astro-traveller-log-${stamp}.csv`, ['start (UTC),target,RA J2000 deg,Dec J2000 deg,place,lat,lon,telescope,filter,sub-exposure s,subs,gain,seeing 1-5,Bortle,Moon % lit,notes'].concat(rows).join('\r\n') + '\r\n');
    };
    $('lgJson').onclick = () => download(`astro-traveller-log-${stamp}.json`, JSON.stringify({ app: 'Astro Traveller', log: logLoad() }, null, 1));
    $('lgImport').onclick = () => $('lgFile').click();
    $('lgFile').onchange = async () => {
      const f = $('lgFile').files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text()), add = (Array.isArray(j) ? j : j.log || []).filter((e) => e && e.id && isFinite(e.start));
        const a = logLoad(), have = new Set(a.map((x) => x.id)); for (const e of add) if (!have.has(e.id)) a.push(e);
        logSave(a); renderLog();
      } catch (e) { $('lgImport').textContent = 'Not a log backup'; }
    };
  }

  // hint box hides when a sheet opens; tap outside hides
  $('hint').addEventListener('pointerdown', (e) => e.stopPropagation());

  // smart telescope controls
  const scopeOpt = (x) => { const f = Sky.scopeFov(x, 'tele'); return `<option value="${x.id}">${esc(x.name)} (${f.long.toFixed(1)}°×${f.short.toFixed(1)}°${x.wide ? ', + wide' : ''})</option>`; };
  function fillScopeSel() {
    $('scopeSel').innerHTML = '<option value="">None</option><optgroup label="Smart telescopes">' + Sky.SCOPES.map(scopeOpt).join('') + '</optgroup>' +
      (S.rigs.length ? '<optgroup label="My telescopes">' + S.rigs.map((r) => scopeOpt(Sky.rigScope(r))).join('') + '</optgroup>' : '') +
      '<option value="__add">＋ Add my own telescope (Askar, Celestron, Sky-Watcher or any other)…</option>';
    $('scopeSel').value = S.scope || '';
    renderRigList();
  }
  // "My telescopes": each saved rig with Edit and Delete; a delete can be undone until the next one.
  let rigUndo = null; // {rig, index, wasCurrent}
  function deleteRig(rig) {
    const index = S.rigs.indexOf(rig); if (index < 0) return;
    rigUndo = { rig, index, wasCurrent: S.scope === rig.id };
    S.rigs.splice(index, 1);
    if (rigUndo.wasCurrent) { S.scope = ''; S.frameLock = null; }
    save(); fillScopeSel(); renderCamSel(); renderRigBox(); renderScopeBar(); dirty = true;
  }
  function undoDeleteRig() {
    if (!rigUndo) return;
    const { rig, index, wasCurrent } = rigUndo; rigUndo = null;
    if (!S.rigs.some((r) => r.id === rig.id)) S.rigs.splice(Math.min(index, S.rigs.length), 0, rig);
    if (wasCurrent && !S.scope) S.scope = rig.id;
    save(); fillScopeSel(); renderCamSel(); renderRigBox(); renderScopeBar(); dirty = true;
  }
  // Each telescope is a row: tap it to edit, swipe it left or right to show a trash can (a long swipe deletes).
  const TRASH = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>';
  function renderRigList() {
    const box = $('rigList'); if (!box) return;
    box.hidden = !S.rigs.length && !rigUndo;
    box.innerHTML = (S.rigs.length ? '<p class="small" style="margin:8px 0 2px">My telescopes · tap to edit, swipe left or right to delete</p>' : '') +
      S.rigs.map((r) => { const f = Sky.scopeFov(Sky.rigScope(r), 'tele');
        return `<div class="rigItem" data-rig="${esc(r.id)}" style="position:relative;overflow:hidden;border-radius:12px;margin:6px 0">` +
          `<div data-rigbg style="position:absolute;inset:0;visibility:hidden;display:flex;justify-content:space-between;align-items:stretch;background:#b3261e">` +
          `<button data-rigdel aria-label="Delete ${esc(r.name)}" style="width:72px;background:none;border:0;color:#fff;padding:0;display:flex;align-items:center;justify-content:center">${TRASH}</button>` +
          `<button data-rigdel aria-label="Delete ${esc(r.name)}" style="width:72px;background:none;border:0;color:#fff;padding:0;display:flex;align-items:center;justify-content:center">${TRASH}</button></div>` +
          `<div class="row" data-rigfg style="position:relative;margin:0;touch-action:pan-y;transition:transform .2s;background:#1e2230;cursor:pointer${S.scope === r.id ? ';box-shadow:inset 3px 0 0 var(--accent)' : ''}">` +
          `<span>${esc(r.name)}</span><span class="small">${f.long.toFixed(1)}°×${f.short.toFixed(1)}°${S.scope === r.id ? ' · editing' : ''}</span></div></div>`; }).join('') +
      (rigUndo ? `<div class="row"><span class="small">Deleted ${esc(rigUndo.rig.name)}.</span><button id="rigUndo" style="padding:4px 12px">Undo</button></div>` : '');
    box.querySelectorAll('.rigItem').forEach((item) => {
      const rig = S.rigs.find((r) => r.id === item.dataset.rig), fg = item.querySelector('[data-rigfg]'), bg = item.querySelector('[data-rigbg]');
      item.querySelectorAll('[data-rigdel]').forEach((b) => { b.onclick = () => deleteRig(rig); });
      let x0 = null, y0 = 0, dx = 0, open = 0, moved = false;
      // the red trash layer only shows while the row is moved, so its corners never peek out
      const set = (x, anim) => { fg.style.transition = anim ? 'transform .2s' : 'none'; fg.style.transform = x ? `translateX(${x}px)` : '';
        if (x) bg.style.visibility = 'visible'; else setTimeout(() => { if (!item._open && x0 === null) bg.style.visibility = 'hidden'; }, anim ? 220 : 0); };
      const closeOthers = () => box.querySelectorAll('.rigItem').forEach((o) => { if (o !== item && o._open) { o._open = 0; const f = o.querySelector('[data-rigfg]'); f.style.transition = 'transform .2s'; f.style.transform = ''; setTimeout(() => { o.querySelector('[data-rigbg]').style.visibility = 'hidden'; }, 220); } });
      fg.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; open = item._open || 0; });
      fg.addEventListener('pointermove', (e) => {
        if (x0 === null) return;
        const mx = e.clientX - x0, my = e.clientY - y0;
        if (!moved && Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) { moved = true; closeOthers(); try { fg.setPointerCapture(e.pointerId); } catch (_) { /* fine without */ } }
        if (!moved && Math.abs(my) > 8) { x0 = null; return; } // a scroll
        if (moved) { dx = mx; set(open + dx, false); }
      });
      const end = () => {
        if (x0 === null) return; x0 = null;
        if (!moved) { // a tap
          if (item._open) { item._open = 0; set(0, true); return; }
          S.scope = rig.id; rigUndo = null; save(); fillScopeSel(); renderCamSel(); renderRigBox(); renderScopeBar(); dirty = true; return;
        }
        const x = open + dx, w = item.offsetWidth;
        if (Math.abs(x) > w * 0.6) { set(x > 0 ? w : -w, true); setTimeout(() => deleteRig(rig), 180); return; } // long swipe deletes
        item._open = Math.abs(x) > 50 ? (x > 0 ? 72 : -72) : 0; set(item._open, true);
      };
      fg.addEventListener('pointerup', end); fg.addEventListener('pointercancel', () => { if (x0 !== null) { x0 = null; set(item._open || 0, true); } });
    });
    if ($('rigUndo')) $('rigUndo').onclick = undoDeleteRig;
  }
  fillScopeSel();
  // ---------- your own telescope + camera ----------
  const FACTORS = [[1, 'None'], [0.5, '0.5× reducer'], [0.63, '0.63× reducer'], [0.7, '0.7× reducer'], [0.72, '0.72× reducer'], [0.74, '0.74× reducer'], [0.75, '0.75× reducer'], [0.77, '0.77× reducer'],
    [0.8, '0.8× reducer'], [0.85, '0.85× reducer'], [0.9, '0.9× flattener'], [0.95, '0.95× coma corrector'], [1.5, '1.5× Barlow'], [2, '2× Barlow'], [2.5, '2.5× Barlow'], [3, '3× Barlow'], [4, '4× Barlow'], [5, '5× Barlow']];
  function newRig() {
    let n = 1; while (S.rigs.some((r) => r.id === 'rig' + n)) n++;
    const s = Sky.SENSORS[0];
    const rig = { id: 'rig' + n, name: 'My telescope' + (n > 1 ? ' ' + n : ''), aperture: 72, fl: 420, factor: 1, sensor: s.id, w: s.w, h: s.h, px: s.px, mono: false, portrait: false };
    S.rigs.push(rig); return rig;
  }
  const currentRig = () => S.rigs.find((r) => r.id === S.scope) || null;
  function renderRigBox() {
    const box = $('rigBox'); if (!box) return;
    const rig = currentRig(); box.hidden = !rig; if (!rig) { box.innerHTML = ''; return; }
    const sen = Sky.SENSORS.find((x) => x.id === rig.sensor);
    const num = (id, v, step, unit) => `<span style="display:flex;align-items:center;gap:4px"><input type="number" id="${id}" value="${v}" min="0" step="${step}" inputmode="decimal">${unit}</span>`;
    const model = Sky.TELESCOPES.find((x) => x.id === rig.model);
    const brands = [...new Set(Sky.TELESCOPES.map((x) => x.brand))];
    // the model's own reducers first, then the generic list
    const facOpts = model && model.reducers.length
      ? (model.reducers.some(([f]) => f === 1) ? '' : '<option value="1">None</option>') + `<optgroup label="${esc(model.name)}">` + model.reducers.map(([f, t]) => `<option value="${f}">${esc(t)} · ${Math.round(model.fl * f)} mm f/${(model.fl * f / model.aperture).toFixed(1)}</option>`).join('') +
        '</optgroup><optgroup label="Other">' + FACTORS.filter(([f]) => f !== 1).map(([f, t]) => `<option value="${f}">${t}</option>`).join('') + '</optgroup>'
      : FACTORS.map(([f, t]) => `<option value="${f}">${t}</option>`).join('');
    box.innerHTML = `<div class="row"><span>Telescope</span><select id="rigModel" style="width:auto;max-width:60%"><option value="">Enter my own…</option>${brands.map((b) => `<optgroup label="${esc(b)}">` +
      Sky.TELESCOPES.filter((x) => x.brand === b).map((x) => `<option value="${x.id}">${esc(x.name)} · ${x.aperture} mm f/${(x.fl / x.aperture).toFixed(1)}</option>`).join('') + '</optgroup>').join('')}</select></div>
      <div class="row"><span>Name</span><input type="text" id="rigName" value="${esc(rig.name)}" maxlength="40" style="width:11em"></div>
      <div class="row"><span>Aperture</span>${num('rigAp', rig.aperture, 1, 'mm')}</div>
      <div class="row"><span>Focal length</span>${num('rigFl', rig.fl, 1, 'mm')}</div>
      <div class="row"><span>Reducer / Barlow</span><select id="rigFactor" style="width:auto;max-width:60%">${facOpts}</select></div>
      <div class="row"><span>Camera sensor</span><select id="rigSensor" style="width:auto;max-width:60%"><option value="">Enter my own…</option>${Sky.SENSORS.map((x) => `<option value="${x.id}">Sony ${x.id} · ${x.mmW.toFixed(1)}×${x.mmH.toFixed(1)} mm · ${x.px} µm</option>`).join('')}</select></div>
      <p class="small" id="rigCams">${sen ? `${sen.w}×${sen.h} px, ${sen.px} µm pixels, ${sen.kind === 'both' ? 'colour or mono' : sen.kind}. In: ${esc(sen.cams)}.` : 'Enter your sensor’s size in pixels and its pixel size (on the maker’s page).'}</p>
      <div id="rigManual" ${sen ? 'hidden' : ''}>
        <div class="row"><span>Width</span>${num('rigW', rig.w, 1, 'px')}</div>
        <div class="row"><span>Height</span>${num('rigH', rig.h, 1, 'px')}</div>
        <div class="row"><span>Pixel size</span>${num('rigPx', rig.px, 0.01, 'µm')}</div>
      </div>
      <div class="row"><span>Colour or mono</span><select id="rigMono" style="width:auto" ${sen && sen.kind !== 'both' ? 'disabled' : ''}><option value="0">Colour (one-shot)</option><option value="1">Mono (filters)</option></select></div>
      <div class="row"><span>Shoots</span><select id="rigPortrait" style="width:auto"><option value="0">Landscape</option><option value="1">Portrait</option></select></div>
      <p class="small" id="rigSum"></p>
      <div class="row" style="justify-content:flex-end"><button id="rigDel" style="padding:6px 12px">Delete this telescope</button></div>`;
    $('rigModel').value = model ? model.id : ''; $('rigFactor').value = String(rig.factor); $('rigSensor').value = rig.sensor || ''; $('rigMono').value = rig.mono ? '1' : '0'; $('rigPortrait').value = rig.portrait ? '1' : '0';
    const upd = () => {
      rig.name = $('rigName').value.trim() || 'My telescope';
      rig.aperture = +$('rigAp').value || 0; rig.fl = +$('rigFl').value || 0; rig.factor = +$('rigFactor').value || 1;
      if (!rig.sensor) { rig.w = +$('rigW').value || 0; rig.h = +$('rigH').value || 0; rig.px = +$('rigPx').value || 0; }
      rig.mono = $('rigMono').value === '1'; rig.portrait = $('rigPortrait').value === '1';
      rigChanged();
    };
    box.querySelectorAll('input,select').forEach((el) => { if (el.id !== 'rigSensor' && el.id !== 'rigModel') el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', upd); });
    $('rigModel').onchange = () => {
      const x = Sky.TELESCOPES.find((y) => y.id === $('rigModel').value), old = Sky.TELESCOPES.find((y) => y.id === rig.model);
      rig.model = x ? x.id : '';
      if (x) {
        // take the model's name unless you have typed your own
        if (/^My telescope/.test(rig.name) || (old && rig.name === old.name)) rig.name = x.name;
        rig.aperture = x.aperture; rig.fl = x.fl; rig.factor = x.factor;
      }
      rigChanged(); renderRigBox();
    };
    // typing your own aperture or focal length means it is no longer the preset
    ['rigAp', 'rigFl'].forEach((id) => $(id).addEventListener('input', () => { if (rig.model) { rig.model = ''; save(); $('rigModel').value = ''; } }));
    $('rigSensor').onchange = () => {
      const x = Sky.SENSORS.find((y) => y.id === $('rigSensor').value);
      rig.sensor = x ? x.id : '';
      if (x) { rig.w = x.w; rig.h = x.h; rig.px = x.px; if (x.kind !== 'both') rig.mono = x.kind === 'mono'; }
      rigChanged(); renderRigBox();
    };
    $('rigDel').onclick = () => deleteRig(rig);
    rigSummary(rig);
  }
  function rigSummary(rig) {
    const i = Sky.rigInfo(rig), el = $('rigSum'); if (!el) return;
    el.innerHTML = i.ok ? `<b style="color:var(--fg)">${Math.round(i.efl)} mm${i.ap ? ` at f/${i.fRatio.toFixed(1)}` : ''} · field ${i.long.toFixed(2)}°×${i.short.toFixed(2)}° (${(i.long * 60).toFixed(0)}′×${(i.short * 60).toFixed(0)}′) · ${i.scale.toFixed(2)}″ per pixel</b>, ${i.sampling}. This frame is drawn on the sky, used for mosaics, and picks the targets and exposure times in your shooting plans.`
      : '<span class="warn">Fill in the focal length and sensor to see the field of view.</span>';
  }
  function rigChanged() {
    save(); const rig = currentRig(); if (rig) rigSummary(rig);
    const o = [...$('scopeSel').options].find((x) => x.value === S.scope);
    if (rig && o) { const f = Sky.scopeFov(Sky.rigScope(rig), 'tele'); o.textContent = `${rig.name} (${f.long.toFixed(1)}°×${f.short.toFixed(1)}°)`; }
    renderRigList(); renderScopeBar(); dirty = true;
  }
  function renderCamSel() {
    const sc = currentScope();
    $('scopeCamRow').hidden = !(sc && sc.wide);
    if (sc && sc.wide) {
      const t = Sky.scopeFov(sc, 'tele'), w = Sky.scopeFov(sc, 'wide');
      $('scopeCam').innerHTML = `<option value="tele">Telephoto ${t.long.toFixed(1)}°×${t.short.toFixed(1)}°</option><option value="wide">Wide-angle ${Math.round(w.long)}°×${Math.round(w.short)}°</option>`;
      $('scopeCam').value = camWhich(sc);
    }
  }
  $('scopeCam').onchange = () => { S.scopeCam = $('scopeCam').value; save(); renderScopeBar(); dirty = true; };
  $('scopeOrient').value = S.scopeOrient || 'auto';
  $('scopeSel').onchange = () => {
    S.scope = $('scopeSel').value;
    if (S.scope === '__add') { S.scope = newRig().id; fillScopeSel(); }
    if (!S.scope) S.frameLock = null;
    save(); renderCamSel(); renderRigBox(); renderScopeBar(); dirty = true;
  };
  $('scopeOrient').onchange = () => { S.scopeOrient = $('scopeOrient').value; save(); renderScopeBar(); dirty = true; };
  $('scopeZoom').onclick = zoomToFrame;
  const setRot = (r) => { S.scopeRot = ((Math.round(r) + 540) % 360) - 180; if (S.scopeRot === -180) S.scopeRot = 180; $('scopeRot').value = S.scopeRot; $('scopeRotLbl').textContent = S.scopeRot + '°'; save(); renderScopeBar(); dirty = true; };
  $('rotL').onclick = () => setRot((S.scopeRot || 0) - 15);
  $('rotR').onclick = () => setRot((S.scopeRot || 0) + 15);
  $('scopeRot').value = S.scopeRot || 0; $('scopeRotLbl').textContent = (S.scopeRot || 0) + '°';
  $('scopeRot').oninput = () => setRot(+$('scopeRot').value);
  $('scopeMount').value = S.scopeMount || 'altaz';
  $('scopeMount').onchange = () => { S.scopeMount = $('scopeMount').value; save(); renderScopeBar(); dirty = true; };
  // Download target pictures so they are there at a dark site with no signal. Three packs:
  // Small (Messier and the big favourites), Medium (every target), Large (every target, twice as sharp).
  const nFav = Sky.TARGETS.length + Sky.SOUTHERN.length;
  const PACKS = {
    small: { label: 'Small', what: 'Messier objects and the big favourites', px: 512, list: baseTargets.filter((t, i) => i < nFav || /\bM ?\d+\b/.test(t.name)) },
    medium: { label: 'Medium', what: 'every imaging target', px: 512, list: baseTargets },
    large: { label: 'Large', what: 'every imaging target, twice as sharp (1024 px)', px: 1024, list: baseTargets },
  };
  // All you can eat: adds about 2,000 more objects to the catalogue (brighter NGC/IC galaxies, clusters and nebulae from
  // OpenNGC, every Sharpless HII region, Barnard dark nebula and Abell planetary nebula), with a picture of each.
  const extraList = () => (targets.some((t) => t.extra) ? targets.filter((t) => t.extra)
    : Sky.extraTargets(typeof SKYEXTRA === 'undefined' ? [] : SKYEXTRA, baseTargets).filter((t) => !targetByName.has(t.name)));
  PACKS.all = { label: 'All you can eat', what: '', px: 1024, extra: true, list: extraList() };
  PACKS.all.what = `adds ${PACKS.all.list.length.toLocaleString('en')} more objects to the catalogue, with sharp 1024 px pictures like the Large pack: brighter NGC/IC galaxies, clusters and nebulae, every Sharpless nebula, Barnard dark nebula and Abell planetary nebula`;
  // Typical size of one picture, until this phone has measured real ones (kept in localStorage).
  const PIC_KB = { 512: 45, 1024: 150 };
  const picKb = (px) => { const m = picMeas(px); return m.n >= 20 ? m.bytes / m.n / 1024 : PIC_KB[px]; };
  const fmtMB = (kb) => (kb < 1024 ? Math.max(1, Math.round(kb)) + ' kB' : kb < 10240 ? (kb / 1024).toFixed(1) + ' MB' : Math.round(kb / 1024) + ' MB');
  let picsBusy = null; // key of the pack being downloaded
  const packMsg = {}; // progress or failure line per pack
  const packUrls = (p) => p.list.map((t) => Sky.targetImage(t, p.px).url);
  const picMeas = (px) => Object.assign({ n: 0, bytes: 0 }, safeParse(localStorage.getItem('msv-picsize-' + px)));
  async function packHave(p) {
    if (!('caches' in window)) return 0;
    const c = await caches.open('myskyview-img'); let n = 0;
    for (const u of packUrls(p)) if (await c.match(u)) n++;
    return n;
  }
  // One row per pack: size before you download; a green tick and a greyed-out button once it is saved.
  async function renderPicPacks() {
    const box = $('picPacks'); if (!box) return;
    const have = {};
    for (const k in PACKS) have[k] = await packHave(PACKS[k]).catch(() => 0);
    const largeDone = have.large >= PACKS.large.list.length;
    box.innerHTML = Object.entries(PACKS).map(([k, p]) => {
      const n = p.list.length, h = have[k], done = h >= n || (largeDone && (k === 'small' || k === 'medium')), busy = picsBusy === k;
      const sub = packMsg[k] || (done ? (h >= n ? `${n} pictures, saved on this phone` : 'Not needed: the Large pack has them all')
        : `${n} pictures, about ${fmtMB(n * picKb(p.px))}${h ? `. ${h} already saved, about ${fmtMB((n - h) * picKb(p.px))} to go` : ''}`);
      return `<div class="row pack${done ? ' done' : ''}"><span><b>${p.label}</b>${done ? ' <span class="tick">✓</span>' : ''}<br><span class="small">${esc(p.what)}<br><span class="packSub">${esc(sub)}</span></span></span>` +
        `<button data-pack="${k}"${done || picsBusy ? ' disabled' : ''}>${done ? 'Downloaded' : busy ? 'Saving…' : h ? 'Download rest' : 'Download'}</button></div>`;
    }).join('');
    box.querySelectorAll('button[data-pack]').forEach((b) => { b.onclick = () => downloadPack(b.dataset.pack); });
  }
  async function downloadPack(k) {
    const p = PACKS[k]; if (picsBusy) return;
    picsBusy = k; packMsg[k] = 'Starting…';
    if (p.extra && !S.extraPack) {
      // The objects join the catalogue straight away; their pictures follow.
      S.extraPack = true; save(); addExtras();
      searchList = Sky.buildSearch(targets, SKYDATA.search); bestCache = null; dirty = true; renderTargetFilter();
    }
    await renderPicPacks();
    const list = packUrls(p);
    let ok = 0, fail = 0;
    const c = 'caches' in window ? await caches.open('myskyview-img') : null;
    const meas = picMeas(p.px);
    for (const url of list) {
      try {
        if (c && await c.match(url)) { ok++; } else {
          // Readable (CORS) when the server allows it, so the real size is measured; else an opaque copy.
          let r; try { r = await fetch(url, { mode: 'cors' }); if (!r.ok) throw new Error(r.status); } catch (e) { r = await fetch(url, { mode: 'no-cors' }); }
          if (r.type !== 'opaque') { const b = await r.clone().blob(); meas.n++; meas.bytes += b.size; }
          if (c) await c.put(url, r); ok++;
        }
      } catch (e) { fail++; }
      packMsg[k] = `Saved ${ok} of ${list.length}${fail ? `, ${fail} failed (are you online?)` : ''}`;
      const el = document.querySelector(`#picPacks button[data-pack="${k}"]`)?.parentElement.querySelector('.packSub');
      if (el) el.textContent = packMsg[k];
    }
    if (meas.n) localStorage.setItem('msv-picsize-' + p.px, JSON.stringify(meas));
    if (!p.extra && p.px > (S.picPx || 512) && !fail) { S.picPx = p.px; save(); refreshThumbs(); dirty = true; }
    picsBusy = null;
    packMsg[k] = fail ? `Saved ${ok} of ${list.length}, ${fail} failed (are you online?). Tap Download rest to try again.` : '';
    await renderPicPacks();
  }
  renderPicPacks();
  $('scopeFree').onclick = () => { S.frameLock = null; S.mosaic = false; save(); renderScopeBar(); dirty = true; };
  $('scopeMos').onclick = () => { S.mosaic = !S.mosaic; save(); renderScopeBar(); zoomToFrame(); };
  $('scopeBest').onclick = () => bestFraming();
  $('mosaicMax').value = S.mosaicMax || 'auto';
  $('mosaicMax').onchange = () => { S.mosaicMax = $('mosaicMax').value; save(); renderScopeBar(); dirty = true; };
  renderCamSel(); renderRigBox(); renderScopeBar();

  // ---------- version and updates ----------
  // Bump APP_VERSION together with CACHE in sw.js on every change.
  const APP_VERSION = '2.54 (12 Dec 2026: Object card stays clear of the Android buttons; Back closes it)';
  $('verLbl').textContent = 'Version ' + APP_VERSION + (APK ? ' (Android app)' : '');
  const LIVE = 'https://unixuser101.github.io/AstroTraveller/';
  const APK_URL = 'https://github.com/unixuser101/AstroTraveller/releases/latest/download/AstroTraveller.apk';
  // Android: a link to the newest APK under the update message (opens in the phone's browser, which downloads it)
  function apkLink(text) {
    const a = document.createElement('a'); a.href = APK_URL; a.textContent = text;
    a.style.cssText = 'display:block;margin-top:6px;color:#7fb2ff;font-weight:600';
    $('updMsg').appendChild(a);
  }
  // the result goes to Settings, and to the startup screen while it is still showing
  function updMsg(text, splashText, keep) {
    $('updMsg').textContent = text;
    if (splashText && window.Splash && window.Splash.active) window.Splash.say(splashText, keep);
  }
  async function checkUpdate(auto) {
    updMsg('Checking…');
    try {
      // the Android app runs its own copy, so it compares with the newest code on GitHub and offers the new APK
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 10000);
      const r = await fetch((APK ? RAW : LIVE) + 'app.js?check=' + Date.now(), { cache: 'no-store', signal: ctrl.signal }); clearTimeout(t);
      const m = (await r.text()).match(/APP_VERSION = '([^']*)'/);
      if (!m) throw new Error('no version');
      if (m[1] === APP_VERSION) { updMsg('You have the latest version.', '✓ Up to date'); return; }
      if (APK) {
        if (parseFloat(m[1]) < parseFloat(APP_VERSION)) { updMsg('You have the latest version.', '✓ Up to date'); return; }
        updMsg(`Version ${m[1]} is out. Download the new Android app and open it to install it over this one (your plans and settings stay).`, `Version ${m[1].split(' ')[0]} is out: see Settings`);
        apkLink('⬇ Download Astro Traveller ' + m[1].split(' ')[0]);
        return;
      }
      // automatic check: only once per app start, so a stale server copy can't cause a reload loop
      if (auto && sessionStorage.getItem('msv-upd') === m[1]) { updMsg('Version ' + m[1] + ' is out: tap Check for updates to try again.', 'Version ' + m[1] + ' is out'); return; }
      sessionStorage.setItem('msv-upd', m[1]);
      updMsg(`Updating to version ${m[1]}…`, `Updating to version ${m[1]}…`, true);
      // running the copy built into the Android app (no connection when it started): go to the live app
      if (!location.href.startsWith(LIVE)) { location.href = LIVE; return; }
      // drop the app's cached files (not the saved target pictures) and reload from the network
      if ('caches' in window) for (const k of await caches.keys()) if (k.startsWith('myskyview-') && k !== 'myskyview-img' && k !== 'myskyview-tiles') await caches.delete(k);
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg) await reg.update().catch(() => {});
      location.reload();
    } catch (e) { updMsg('Could not check: are you online?', 'Could not check for updates: using the copy on your phone'); }
  }
  $('updBtn').onclick = () => checkUpdate(false);
  // An Android app from before 2.52 loads the app from the internet, so it can't open with no signal: offer the new one.
  if (OLD_APK) {
    updMsg('This Android app needs a connection to start. Install the new Android app (2.52 or later) and it opens anywhere, with no signal. Your plans and settings stay.');
    apkLink('⬇ Download the new Android app');
    if (!sessionStorage.getItem('msv-oldapk')) { sessionStorage.setItem('msv-oldapk', '1'); setTimeout(() => { try { openSheet('layersSheet'); } catch (e) { /* skip */ } }, 1500); }
  }
  // automatic check at start: the startup screen runs it as its last stage; without one (it was skipped), after 4 s
  if (OLD_APK) { /* keeps the message about the new Android app */ }
  else if (window.Splash && window.Splash.active) { if (navigator.onLine !== false) window.Splash.check(() => checkUpdate(true)); }
  else if (navigator.onLine !== false) setTimeout(() => checkUpdate(true), 4000);

  // ---------- find a dark sky: certified dark sky places on a map, nearest first (darksky.js) ----------
  const loadJs = (src) => new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  const DARK_COL = { O: '#ffcf6e', R: '#3ecf6a', RD: '#3ecf6a', D: '#6fa8ff', XR: '#c58bff', XP: '#c58bff', XS: '#c58bff', XC: '#c58bff', K: '#d0d6e2' };
  let darkMap = null, darkLayer = null, darkMe = null, darkLights = null, darkFilter = 'all', darkSel = null, darkMarks = new Map(), darkFrom = null, darkAll = false;
  // where distances are measured from: a planned place (when opened from Plan ahead), else where you are
  const darkOrigin = () => darkFrom || homeLoc();
  if (!$('darkBtn') && $('bottom')) { $('bottom').style.gridTemplateColumns = 'repeat(6, 1fr)'; const b = document.createElement('button'); b.id = 'darkBtn'; b.title = 'Find a dark sky near me'; b.textContent = '⚑ Dark'; b.style.fontSize = '13px'; $('bottom').appendChild(b); }
  if (!$('darkIcCss')) {
    const st = document.createElement('style'); st.id = 'darkIcCss';
    st.textContent = '.dk-ic{background:none;border:0}.dk-dot{display:flex;width:22px;height:22px;border-radius:50%;align-items:center;justify-content:center;font:700 12px/1 system-ui,sans-serif;color:#05070c;border:1.5px solid #000;box-shadow:0 0 3px #000}.dk-star{display:flex;width:22px;height:22px;align-items:center;justify-content:center;font-size:19px;line-height:1;filter:drop-shadow(0 0 2px #000)}';
    document.head.appendChild(st);
  }
  if (!$('darkPanel')) {
    const t = document.createElement('template');
    t.innerHTML = '<div id="darkPanel" hidden style="position:fixed;inset:0;z-index:45;background:#05070c;display:flex;flex-direction:column"><div id="darkBar" style="display:flex;gap:8px;align-items:center;padding:calc(env(safe-area-inset-top) + 8px) 12px 8px"><b style="flex:1">⚑ Find a dark sky</b><label><input type="checkbox" id="darkLights"> Night lights</label><button id="darkClose">Close</button></div><div id="darkMap" style="height:46vh"></div><div id="darkList" style="flex:1;overflow-y:auto;padding:6px 12px"></div></div>';
    document.body.insertBefore(t.content.firstChild, $('redFilter'));
  }
  // Sky quality at a site: the published SQM where there is one, otherwise the offline estimate from nearby towns.
  function darkSky(s) {
    if (s.sqm) return { sqm: s.sqm, bortle: Sky.sqmToBortle(s.sqm), est: false };
    const e = Sky.estimateBortle(s.lat, s.lon, SKYDATA.cities); return { sqm: e.sqm, bortle: e.bortle, est: true };
  }
  const darkKm = (d) => (d === null ? '' : d < 10 ? d.toFixed(1) + ' km' : Math.round(d) + ' km');
  function darkSites() {
    const L = darkOrigin();
    return darkSitesNear(L && L.lat, L && L.lon).filter((s) => darkFilter === 'all' || (darkFilter === 'O' ? s.t === 'O' : s.t !== 'O' && s.t !== 'K'));
  }
  function darkPopup(s) {
    const q = darkSky(s);
    return `<b>${esc(s.n)}</b><br><span style="color:var(--dim)">${esc(DARKSKY.kinds[s.t])} · ${esc(s.r)}</span><br>` +
      `Bortle ${q.bortle}${q.est ? ' (estimate)' : ''} · SQM ${q.sqm.toFixed(1)}${s.d !== null && s.d !== undefined ? ' · ' + darkKm(s.d) + ' away' : ''}` +
      `<br><button data-dkplan>Plan a night here</button><a class="extLink" style="margin-top:6px;padding:5px 10px;font-size:13px" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}">Directions</a>`;
  }
  function darkPlan(s) {
    $('darkPanel').hidden = true;
    setPlanPlace({ name: s.n, lat: s.lat, lon: s.lon, tz: darkSiteTz(s) || lonTz(s.lon) });
    openPlan();
  }
  function darkSelect(s, fly) {
    darkSel = s.n;
    const m = darkMarks.get(s.n);
    if (darkMap && m) { if (fly) darkMap.setView([s.lat, s.lon], Math.max(darkMap.getZoom(), 8)); m.openPopup(); }
    $('darkList').querySelectorAll('li').forEach((li) => li.classList.toggle('sel', li.dataset.dk === s.n));
  }
  function darkRenderList(list) {
    const L = darkOrigin();
    let h = `<div class="chips">${[['all', 'All'], ['S', 'Certified dark sky places'], ['O', 'Observatories']].map(([k, t]) => `<button data-dkf="${k}" class="${darkFilter === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    h += `<p class="small">The number on each dot is its Bortle class (⭐ = Bortle 1, the darkest). ${L ? `Nearest first from ${darkFrom ? '<b style="color:var(--accent)">' + esc(darkFrom.name) + '</b> (your plan)' : L.src === 'manual' ? 'the location you typed in' : 'where you are'}.` : 'Your location is not known yet, so places are in name order.'} ` +
      `<span style="color:${DARK_COL.XP}">●</span> International Dark Sky Place <span style="color:${DARK_COL.R}">●</span> Starlight Reserve <span style="color:${DARK_COL.D}">●</span> Starlight Destination <span style="color:${DARK_COL.O}">●</span> Observatory <span style="color:${DARK_COL.K}">●</span> famous dark site. ` +
      `Parks and reserves can cover a whole district: the dot is roughly its middle. Bortle is the app's offline estimate unless a measured SQM is known.` +
      `${navigator.onLine === false ? ' <b class="warn">Offline:</b> the map background needs internet (areas you have looked at before are kept), the list works anywhere.' : ''}</p><ul>`;
    const shown = darkAll || list.length <= 40 ? list : list.slice(0, 30);
    for (const s of shown) {
      const q = darkSky(s);
      h += `<li data-dk="${esc(s.n)}" class="${darkSel === s.n ? 'sel' : ''}"><span class="dot" style="background:${DARK_COL[s.t]}"></span><span class="nm">${esc(s.n)}<small>${esc(DARKSKY.kinds[s.t])} · ${esc(s.r)}</small></span>` +
        `<span class="km">${darkKm(s.d)}<small>${q.bortle === 1 ? '⭐ ' : ''}Bortle ${q.bortle}${q.est ? '' : ' · SQM ' + q.sqm.toFixed(1)}</small></span></li>`;
    }
    h += `</ul>${shown.length < list.length ? `<button id="darkMore" style="width:100%;padding:8px">Show all ${list.length} places</button>` : ''}<p class="small">Places: ${esc(DARKSKY.source)}. Night lights: NASA Black Marble (VIIRS, 2016). Map: © OpenStreetMap contributors.</p>`;
    $('darkList').innerHTML = h;
    $('darkList').querySelectorAll('[data-dkf]').forEach((b) => { b.onclick = () => { darkFilter = b.dataset.dkf; darkAll = false; darkRender(false); }; });
    if ($('darkMore')) $('darkMore').onclick = () => { darkAll = true; darkRenderList(list); };
    $('darkList').querySelectorAll('li[data-dk]').forEach((li) => { li.onclick = () => { const s = list.find((x) => x.n === li.dataset.dk); if (s) darkSelect(s, true); }; });
  }
  function darkRender(fit) {
    const list = darkSites();
    darkRenderList(list);
    if (!darkMap) return;
    darkLayer.clearLayers(); darkMarks.clear();
    for (const s of list.slice().reverse()) { // nearest drawn last, on top
      // the dot shows the Bortle class; Bortle 1 skies get a star
      const q = darkSky(s), html = q.bortle === 1 ? '<span class="dk-star">⭐</span>' : `<span class="dk-dot" style="background:${DARK_COL[s.t]}">${q.bortle}</span>`;
      const m = L.marker([s.lat, s.lon], { icon: L.divIcon({ className: 'dk-ic', html, iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -10] }), title: s.n })
        .bindPopup(() => darkPopup(s)).on('click', () => darkSelect(s, false));
      m.addTo(darkLayer); darkMarks.set(s.n, m);
    }
    const H = darkOrigin();
    if (darkMe) { darkMe.remove(); darkMe = null; }
    if (H) {
      darkMe = L.layerGroup([
        L.circle([H.lat, H.lon], { radius: 100e3, color: '#9fc3ff', weight: 1, dashArray: '4 6', fill: false, interactive: false }),
        L.circleMarker([H.lat, H.lon], { radius: 7, color: '#fff', weight: 2, fillColor: darkFrom ? '#ffcf6e' : '#2f7dff', fillOpacity: 1 }).bindTooltip(darkFrom ? esc(darkFrom.name) + ' (your plan)' : 'You are here'),
      ]).addTo(darkMap);
    }
    if (fit) {
      const near = H && list[0] && list[0].d !== null ? list.slice(0, 4) : list;
      const pts = near.map((s) => [s.lat, s.lon]); if (H) pts.push([H.lat, H.lon]);
      if (!H) darkMap.setView([30, 0], 2);
      else if (pts.length) darkMap.fitBounds(pts, { padding: [30, 30], maxZoom: 9 });
    }
  }
  function darkSetLights() {
    if (!darkMap) return;
    if ($('darkLights').checked) darkLights.addTo(darkMap); else darkLights.remove();
  }
  async function openDark(from) {
    darkFrom = from && isFinite(from.lat) && isFinite(from.lon) ? { lat: from.lat, lon: from.lon, name: from.name || 'your planned place' } : null;
    darkAll = false;
    $('darkPanel').hidden = false;
    $('darkLights').checked = !!S.darkLights;
    try {
      if (typeof DARKSKY === 'undefined') await loadJs('darksky.js');
    } catch (e) { $('darkList').innerHTML = '<p class="small">Could not load the dark sky places. Are you online?</p>'; return; }
    darkRenderList(darkSites());
    try {
      if (typeof L === 'undefined' || !L.map) {
        if (!document.querySelector('link[href="vendor/leaflet/leaflet.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/leaflet/leaflet.css'; document.head.appendChild(l); }
        await loadJs('vendor/leaflet/leaflet.js');
      }
    } catch (e) { $('darkMap').innerHTML = '<p class="small" style="padding:12px">The map could not be loaded. The list below still works.</p>'; return; }
    if (!darkMap) {
      darkMap = L.map('darkMap', { zoomControl: true, attributionControl: true, worldCopyJump: true });
      darkMap.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, className: 'dk-base', attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(darkMap);
      darkMap.createPane('lights'); darkMap.getPane('lights').style.zIndex = 250; darkMap.getPane('lights').style.pointerEvents = 'none';
      darkLights = L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
        { pane: 'lights', maxNativeZoom: 8, maxZoom: 17, opacity: 0.75, attribution: 'Night lights: <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>' });
      darkLayer = L.layerGroup().addTo(darkMap);
      darkMap.on('popupopen', (e) => {
        const b = e.popup.getElement().querySelector('[data-dkplan]'), s = darkSites().find((x) => x.n === darkSel);
        if (b && s) b.onclick = () => darkPlan(s);
      });
    }
    darkMap.invalidateSize();
    darkSetLights();
    darkRender(true);
  }
  $('darkBtn').onclick = () => openDark(null);
  // Plan ahead: find a dark sky near the planned place (or near you when no place is chosen yet)
  if (!$('planDark') && $('planLon')) {
    const b = document.createElement('button'); b.id = 'planDark'; b.textContent = '⚑ Find a dark sky near this place';
    b.style.cssText = 'width:100%;padding:10px;margin:4px 0'; $('planLon').closest('.row').after(b);
  }
  if ($('planDark')) $('planDark').onclick = () => openDark(planPlace);
  $('darkClose').onclick = () => { $('darkPanel').hidden = true; };
  $('darkLights').onchange = () => { S.darkLights = $('darkLights').checked; save(); darkSetLights(); };

  // ---------- go ----------
  applyNight(); setView(S.view); recompute(true); keepAwake();
  // a shared target link (#t=…): open it once the sky is ready
  if (/^#t=/.test(location.hash)) { const tryOpen = (n) => { if (M) openSharedTarget(); else if (n > 0) setTimeout(() => tryOpen(n - 1), 1000); }; setTimeout(() => tryOpen(20), 800); }
  addEventListener('hashchange', () => { if (/^#t=/.test(location.hash)) openSharedTarget(); });
  if (!loc() && !('geolocation' in navigator)) geoErr = 'not supported';
  requestAnimationFrame(loop);
  setInterval(() => { if (S.view !== 'follow') dirty = true; renderStatus(); }, 30000);

  // the Android app has every file on the phone already, so it needs no service worker
  if ('serviceWorker' in navigator && !APK) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
