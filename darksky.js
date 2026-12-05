// Dark sky places for "Find a dark sky": certified Starlight Reserves and Destinations and the big observatories.
// Spain first (from the Fundación Starlight list of certifications, July 2026). To add a country, add it to
// countries and add its sites with that country code; nothing else needs to change.
// Each site: n name, c country, r region, t kind (R Starlight Reserve, D Starlight Destination, RD both, O observatory),
// lat/lon (the observatory itself, or roughly the middle of a reserve or destination, which can cover a whole comarca),
// sqm a published typical zenith sky brightness in mag/arcsec² where one is well known (otherwise the app estimates it).
const DARKSKY = {
  source: 'Fundación Starlight certified Reserves and Destinations (list of July 2026) and professional observatories',
  kinds: {
    O: 'Observatory', R: 'Starlight Reserve', D: 'Starlight Destination', RD: 'Starlight Reserve and Destination',
  },
  countries: { ES: { name: 'Spain', tz: 'Europe/Madrid' } },
  sites: [
    // observatories (sites chosen for their dark, steady skies)
    { n: 'Roque de los Muchachos Observatory', c: 'ES', r: 'La Palma, Canarias', t: 'O', lat: 28.7569, lon: -17.8925, sqm: 21.9 },
    { n: 'Teide Observatory', c: 'ES', r: 'Tenerife, Canarias', t: 'O', lat: 28.3006, lon: -16.5097 },
    { n: 'Calar Alto Observatory', c: 'ES', r: 'Almería, Andalucía', t: 'O', lat: 37.2236, lon: -2.5463 },
    { n: 'Javalambre Observatory', c: 'ES', r: 'Teruel, Aragón', t: 'O', lat: 40.0425, lon: -1.0164, sqm: 22.0 },
    { n: 'Montsec Observatory and Astronomical Park', c: 'ES', r: 'Lleida, Cataluña', t: 'O', lat: 42.0247, lon: 0.7367 },
    { n: 'Sierra Nevada Observatory', c: 'ES', r: 'Granada, Andalucía', t: 'O', lat: 37.0642, lon: -3.3847 },
    { n: 'La Sagra Observatory', c: 'ES', r: 'Granada, Andalucía', t: 'O', lat: 37.9839, lon: -2.5644 },
    // Starlight Reserves (some are Destinations too)
    { n: 'La Palma', c: 'ES', r: 'Canarias', t: 'RD', lat: 28.68, lon: -17.84 },
    { n: 'Montsec', c: 'ES', r: 'Cataluña', t: 'RD', lat: 42.05, lon: 0.80 },
    { n: 'Cumbres de Tenerife (El Teide)', c: 'ES', r: 'Canarias', t: 'RD', lat: 28.27, lon: -16.62 },
    { n: 'Sierra Sur de Jaén', c: 'ES', r: 'Andalucía', t: 'RD', lat: 37.55, lon: -3.85 },
    { n: 'Sierra Morena Andaluza', c: 'ES', r: 'Andalucía', t: 'RD', lat: 38.00, lon: -5.60 },
    { n: 'Fuerteventura', c: 'ES', r: 'Canarias', t: 'R', lat: 28.40, lon: -14.05 },
    { n: 'Gúdar-Javalambre', c: 'ES', r: 'Teruel, Aragón', t: 'RD', lat: 40.25, lon: -0.80 },
    { n: 'Los Pedroches', c: 'ES', r: 'Córdoba, Andalucía', t: 'R', lat: 38.40, lon: -4.75 },
    { n: 'Aigüestortes i Estany de Sant Maurici National Park', c: 'ES', r: 'Lleida, Cataluña', t: 'RD', lat: 42.58, lon: 0.97 },
    { n: 'Cuencas Mineras', c: 'ES', r: 'Teruel, Aragón', t: 'RD', lat: 40.85, lon: -0.90 },
    { n: 'Menorca', c: 'ES', r: 'Baleares', t: 'RD', lat: 39.95, lon: 4.05 },
    { n: 'Sierra de Albarracín', c: 'ES', r: 'Teruel, Aragón', t: 'RD', lat: 40.40, lon: -1.45 },
    { n: 'Sierra de Gredos Regional Park', c: 'ES', r: 'Ávila, Castilla y León', t: 'R', lat: 40.25, lon: -5.20 },
    { n: 'Cielos de Guadalajara', c: 'ES', r: 'Castilla-La Mancha', t: 'R', lat: 40.85, lon: -2.15 },
    { n: 'Province of Soria', c: 'ES', r: 'Castilla y León', t: 'R', lat: 41.70, lon: -2.50 },
    { n: 'Sierra de Cazorla', c: 'ES', r: 'Jaén, Andalucía', t: 'R', lat: 37.92, lon: -2.92 },
    { n: 'Sierra de Segura de Jaén', c: 'ES', r: 'Andalucía', t: 'R', lat: 38.25, lon: -2.65 },
    { n: 'Sierra Mágina', c: 'ES', r: 'Jaén, Andalucía', t: 'R', lat: 37.73, lon: -3.47 },
    { n: 'Cabrera Archipelago National Park', c: 'ES', r: 'Baleares', t: 'R', lat: 39.15, lon: 2.95 },
    { n: 'Alto Turia', c: 'ES', r: 'Valencia and Cuenca', t: 'RD', lat: 39.82, lon: -1.05 },
    { n: 'Porto and Alta Sanabria', c: 'ES', r: 'Zamora, Castilla y León', t: 'R', lat: 42.15, lon: -6.80 },
    { n: 'Granada Geopark', c: 'ES', r: 'Andalucía', t: 'RD', lat: 37.55, lon: -2.85 },
    // Starlight Destinations
    { n: 'Rioja Biosphere Reserve (Leza, Jubera, Cidacos, Alhama)', c: 'ES', r: 'La Rioja', t: 'D', lat: 42.15, lon: -2.25 },
    { n: 'Granadilla de Abona', c: 'ES', r: 'Tenerife, Canarias', t: 'D', lat: 28.12, lon: -16.58 },
    { n: 'Gredos Norte', c: 'ES', r: 'Ávila, Castilla y León', t: 'D', lat: 40.37, lon: -5.05 },
    { n: 'Trevinca', c: 'ES', r: 'Ourense, Galicia', t: 'D', lat: 42.28, lon: -6.90 },
    { n: 'Atlantic Islands of Galicia National Park', c: 'ES', r: 'Galicia', t: 'D', lat: 42.22, lon: -8.90 },
    { n: 'Monfragüe', c: 'ES', r: 'Cáceres, Extremadura', t: 'D', lat: 39.83, lon: -6.03 },
    { n: 'Gran Canaria', c: 'ES', r: 'Canarias', t: 'D', lat: 27.96, lon: -15.62 },
    { n: 'Serranía de Cuenca', c: 'ES', r: 'Castilla-La Mancha', t: 'D', lat: 40.30, lon: -1.95 },
    { n: 'Valle de Roncal', c: 'ES', r: 'Navarra', t: 'D', lat: 42.85, lon: -0.95 },
    { n: 'Valle de Alcudia and Sierra Madrona', c: 'ES', r: 'Ciudad Real, Castilla-La Mancha', t: 'D', lat: 38.55, lon: -4.10 },
    { n: 'Fuencaliente de La Palma', c: 'ES', r: 'Canarias', t: 'D', lat: 28.49, lon: -17.84 },
    { n: 'Sierra del Segura', c: 'ES', r: 'Albacete, Castilla-La Mancha', t: 'D', lat: 38.45, lon: -2.30 },
    { n: 'Sierra de Alcaraz and Campo de Montiel', c: 'ES', r: 'Albacete, Castilla-La Mancha', t: 'D', lat: 38.65, lon: -2.50 },
    { n: 'Muntanyes de Prades and Serra de Montsant', c: 'ES', r: 'Tarragona, Cataluña', t: 'D', lat: 41.30, lon: 0.95 },
    { n: 'Allande', c: 'ES', r: 'Asturias', t: 'D', lat: 43.27, lon: -6.62 },
    { n: 'Tierra Bobal', c: 'ES', r: 'Valencia', t: 'D', lat: 39.52, lon: -1.20 },
    { n: 'Valle del Alto Guadiato', c: 'ES', r: 'Córdoba, Andalucía', t: 'D', lat: 38.30, lon: -5.30 },
    { n: 'Sierra de Cádiz', c: 'ES', r: 'Andalucía', t: 'D', lat: 36.76, lon: -5.40 },
    { n: 'Las Hurdes', c: 'ES', r: 'Cáceres, Extremadura', t: 'D', lat: 40.40, lon: -6.25 },
    { n: 'Comarca del Aranda', c: 'ES', r: 'Zaragoza, Aragón', t: 'D', lat: 41.55, lon: -1.60 },
    { n: 'Cabañeros National Park', c: 'ES', r: 'Castilla-La Mancha', t: 'D', lat: 39.40, lon: -4.45 },
    { n: 'Formentera', c: 'ES', r: 'Baleares', t: 'D', lat: 38.70, lon: 1.45 },
    { n: 'Costa da Morte', c: 'ES', r: 'A Coruña, Galicia', t: 'D', lat: 43.05, lon: -9.15 },
    { n: 'La Frontera (El Hierro)', c: 'ES', r: 'Canarias', t: 'D', lat: 27.75, lon: -18.03 },
    { n: 'Ancares Lucenses', c: 'ES', r: 'Lugo, Galicia', t: 'D', lat: 42.80, lon: -6.95 },
    { n: 'Hoces de Segovia', c: 'ES', r: 'Segovia, Castilla y León', t: 'D', lat: 41.33, lon: -3.85 },
    { n: 'Valle del Alberche and Tierra de Pinares', c: 'ES', r: 'Ávila, Castilla y León', t: 'D', lat: 40.42, lon: -4.55 },
    { n: 'Tierras Altas de Soria', c: 'ES', r: 'Castilla y León', t: 'D', lat: 41.97, lon: -2.27 },
    { n: 'Villuercas-Ibores-Jara Geopark', c: 'ES', r: 'Cáceres, Extremadura', t: 'D', lat: 39.45, lon: -5.35 },
    { n: 'La Siberia Biosphere Reserve', c: 'ES', r: 'Badajoz, Extremadura', t: 'D', lat: 39.05, lon: -5.05 },
    { n: 'Izki Natural Park', c: 'ES', r: 'Álava, País Vasco', t: 'D', lat: 42.68, lon: -2.48 },
    { n: 'Valderejo Natural Park', c: 'ES', r: 'Álava, País Vasco', t: 'D', lat: 42.88, lon: -3.23 },
    { n: 'Lagunas de Ruidera Natural Park', c: 'ES', r: 'Castilla-La Mancha', t: 'D', lat: 38.95, lon: -2.85 },
    { n: 'Sobrarbe', c: 'ES', r: 'Huesca, Aragón', t: 'D', lat: 42.45, lon: 0.10 },
    { n: 'Sierra de Gata', c: 'ES', r: 'Cáceres, Extremadura', t: 'D', lat: 40.25, lon: -6.65 },
  ],
};

// Great-circle distance in km.
function darkDistKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2), b = Math.sin((lon2 - lon1) * r / 2);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a * a + Math.cos(lat1 * r) * Math.cos(lat2 * r) * b * b)));
}
// Sites sorted by distance from lat/lon (all of them when no place is known), each with d (km, or null).
function darkSitesNear(lat, lon, sites) {
  const known = isFinite(lat) && isFinite(lon) && lat !== null && lon !== null;
  return (sites || DARKSKY.sites).map((s) => Object.assign({}, s, { d: known ? darkDistKm(lat, lon, s.lat, s.lon) : null }))
    .sort((a, b) => (known ? a.d - b.d : a.n.localeCompare(b.n)));
}
// Time zone of a site, for planning a night there.
function darkSiteTz(s) {
  if (s.c === 'ES' && s.lon < -13) return 'Atlantic/Canary';
  const c = DARKSKY.countries[s.c]; return c ? c.tz : undefined;
}

if (typeof module !== 'undefined') module.exports = { DARKSKY, darkDistKm, darkSitesNear, darkSiteTz };
