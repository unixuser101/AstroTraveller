// Astro Traveller: built-in example trip for Plan ahead (switch it on in the Plan ahead sheet).
// From David's DWARF mini southern sky shooting plan for the San Blas Islands, Panama, 17–21 Dec 2026 (made with Gemini).
// Slots: [start, end (local time, 24 h), id, name, filter · exposure · gain, Spain max altitude, Panama altitude, note].
// Objects: [RA°, Dec°, major′, minor′] (J2000), used when the app's own catalogue doesn't have the target.
const EXAMPLE_TRIP = {
  title: 'San Blas Islands, Panama: southern sky shooting plan',
  source: 'DWARF mini Southern Sky Shooting Plan (PDF)',
  place: { name: 'San Blas Islands, Panama', lat: 9.5, lon: -78.9, tz: 'America/Panama', utcOffset: -5 },
  from: '2026-12-17', nights: 4, minAlt: 10,
  optics: 'DWARF mini · 150 mm f/5 (30 mm) · Alt-Az',
  intro: 'Every target is either never above the horizon from southern Spain or peaks below 17° there.',
  list: {
    '2026-12-17': { note: 'Moon sets 12:59 AM (about 4 h of dark sky)', slots: [
      ['19:30', '21:20', 'NGC 55', 'String of Pearls Galaxy', 'Astro · 10s · G90', '14°', '40° → 26°', 'Bright edge-on starburst galaxy'],
      ['21:30', '22:50', 'NGC 1261', 'Horologium Globular', 'Astro · 10s · G100', 'Never', '25° → 23°', 'Dense globular; cuts through moonlight'],
      ['23:00', '00:45', 'NGC 2070', 'Tarantula Nebula (LMC)', 'Duo-Band · 10s · G200', 'Never', '10.7° → 11.4°', 'Tight transit window; check the south horizon is clear'],
      ['00:55', '02:10', 'NGC 2736', 'Pencil Nebula (Vela)', 'Duo-Band · 15s · G200', '7°', '25° → 32°', 'Supernova shockwave; dark sky begins'],
      ['02:20', '04:00', 'NGC 3372', 'Carina Nebula', 'Duo-Band · 15s · G180', 'Never', '13° → 19.5°', 'Flagship southern emission nebula'],
      ['04:10', '05:05', 'NGC 4755', 'Jewel Box Cluster', 'Astro · 10s · G80', 'Never', '11° → 16.5°', 'Low gain keeps blue and orange stars crisp'],
    ] },
    '2026-12-18': { note: 'Moon sets 1:49 AM (about 3.5 h of dark sky)', slots: [
      ['19:30', '21:20', 'NGC 55', 'String of Pearls Galaxy', 'Astro · 10s · G90', '14°', '40° → 26°', 'Stack #2 (3 h 40 m total)'],
      ['21:30', '22:50', 'NGC 1365', 'Great Barred Spiral', 'Astro · 10s · G90', '17°', '44° → 42°', 'Iconic southern barred spiral in Fornax'],
      ['23:00', '00:45', 'NGC 2070', 'Tarantula Nebula (LMC)', 'Duo-Band · 10s · G200', 'Never', '10.7° → 11.4°', 'Stack #2 (3 h 30 m total)'],
      ['00:55', '02:10', 'NGC 2736', 'Pencil Nebula (Vela)', 'Duo-Band · 15s · G200', '7°', '25° → 32°', 'Stack #2 (2 h 30 m total)'],
      ['02:20', '03:30', 'NGC 3372', 'Carina Nebula', 'Duo-Band · 15s · G180', 'Never', '13° → 18°', 'Stack #2 (2 h 50 m Duo-Band total)'],
      ['03:35', '04:05', 'NGC 3372', 'Carina Nebula, RGB star layer', 'Astro · 10s · G90', 'Never', '18° → 19.5°', 'Broadband stars to blend over the narrowband'],
      ['04:15', '05:05', 'NGC 5139', 'Omega Centauri', 'Astro · 10s · G100', '6°', '16° → 23°', 'Largest Milky Way globular; unclipped core'],
    ] },
    '2026-12-19': { note: 'Moon sets 2:43 AM (about 2.5 h of dark sky). In the morning, offload Nights 1–2 (~20 GB) and clear the DWARF mini storage.', slots: [
      ['19:30', '21:30', 'NGC 1365', 'Great Barred Spiral', 'Astro · 10s · G90', '17°', '33° → 44°', 'Stack #2 (3 h 20 m total)'],
      ['21:40', '23:30', 'NGC 1851', 'Columba Globular', 'Astro · 10s · G100', '13°', '33° → 40°', 'Bright compact globular; handles moonlight'],
      ['23:40', '01:20', 'NGC 2516', 'Southern Beehive', 'Astro · 10s · G80', 'Never', '13° → 19°', 'Rich open cluster; cuts through moonlight'],
      ['01:30', '02:30', 'NGC 3199', 'Banana Nebula', 'Duo-Band · 15s · G200', 'Never', '12° → 17.5°', 'Bright Wolf-Rayet crescent bubble'],
      ['02:40', '03:55', 'NGC 3576', 'Statue of Liberty Nebula', 'Duo-Band · 15s · G200', 'Never', '11.5° → 17°', 'Dark sky; frame to include neighbour NGC 3603'],
      ['04:05', '05:05', 'NGC 5128', 'Centaurus A', 'Astro · 10s · G90', '10°', '17° → 26°', 'Famous dusty active galaxy in dark sky'],
    ] },
    '2026-12-20': { note: 'Moon sets 3:44 AM (about 1.5 h of dark sky)', slots: [
      ['20:00', '21:30', 'NGC 1261', 'Horologium Globular', 'Astro · 10s · G100', 'Never', '22° → 25°', 'Stack #2 (2 h 50 m total)'],
      ['21:40', '23:30', 'NGC 1851', 'Columba Globular', 'Astro · 10s · G100', '13°', '33° → 40°', 'Stack #2 (3 h 40 m total)'],
      ['23:40', '01:20', 'NGC 2736', 'Pencil Nebula (Vela)', 'Duo-Band · 15s · G200', '7°', '16° → 28°', 'Stack #3 (4 h 10 m total); cuts moonlight'],
      ['01:30', '02:30', 'NGC 3199', 'Banana Nebula', 'Duo-Band · 15s · G200', 'Never', '12° → 17.5°', 'Stack #2 (2 h 00 m total)'],
      ['02:40', '03:55', 'NGC 3576', 'Statue of Liberty Nebula', 'Duo-Band · 15s · G200', 'Never', '11.5° → 17°', 'Stack #2 (2 h 30 m total)'],
      ['04:05', '05:05', 'IC 2944', 'Running Chicken Nebula', 'Duo-Band · 15s · G200', 'Never', '14° → 16.5°', 'Dark sky; resolves dark Bok globules'],
    ] },
  },
  // [start, end, id, name, settings, Spain max, direction, note]
  backups: [
    ['19:30', '21:30', 'NGC 253', 'Sculptor Galaxy', 'Astro · 10s · G90', '28°', 'S → SW', 'Best overall fit; dust lanes resolve cleanly'],
    ['23:30', '03:00', 'NGC 2467', 'Skull & Crossbones Nebula', 'Duo-Band · 15s · G180', '27°', 'SE → S → SW', 'Strong Hα/OIII; cuts through moonlight'],
    ['01:00', '04:30', 'RCW 32', 'Gum 15', 'Duo-Band · 15s · G200', '12°', 'SE → S → SW', 'Large emission cloud with a bold dark lane'],
    ['19:30', '22:00', 'NGC 300', 'Southern Pinwheel (NGC 300)', 'Astro · 10s · G90', '16°', 'S → SW', 'Lower surface brightness; give it 2 h+'],
    ['20:00', '23:00', 'NGC 1097', 'Fornax Spiral', 'Astro · 10s · G90', '23°', 'SE → S → SW', 'Compact, but the bright core and bar show in 2 h+'],
    ['22:00', '01:00', 'M79', 'Lepus Globular', 'Astro · 10s · G100', '29°', 'SE → S → SW', 'Easy and bright, even in moonlight'],
    ['20:30', '23:30', 'NGC 1360', "Robin's Egg Nebula", 'Duo-Band · 15s · G200', '28°', 'SE → S → SW', 'Bright OIII shell, but small'],
    ['03:00', '05:00', 'NGC 4038', 'Antennae Galaxies', 'Astro · 10s · G100', '35°', 'SE → S', 'Most challenging: tiny core at 4″/px'],
    ['03:30', '05:05', 'M68', 'M68 globular (Messier bonus)', 'Astro · 10s · G100', '27°', 'SE', 'Climbs high in pre-dawn dark sky'],
    ['04:00', '05:10', 'M83', 'Southern Pinwheel Galaxy (Messier bonus)', 'Astro · 10s · G90', '24°', 'SE', 'Climbs from ~20° at 4 AM to 33° at 5:10 AM'],
  ],
  objects: {
    'NGC 55': [3.72, -39.20, 32, 6], 'NGC 1261': [48.07, -55.22, 7, 7], 'NGC 2070': [84.66, -69.10, 40, 25],
    'NGC 2736': [135.07, -45.95, 30, 4], 'NGC 3372': [161.28, -59.87, 120, 120], 'NGC 4755': [193.41, -60.36, 10, 10],
    'NGC 1365': [53.40, -36.14, 11, 6], 'NGC 5139': [201.70, -47.48, 36, 36], 'NGC 1851': [78.53, -40.05, 11, 11],
    'NGC 2516': [119.52, -60.75, 30, 30], 'NGC 3199': [154.35, -57.92, 22, 20], 'NGC 3576': [167.95, -61.32, 25, 15],
    'NGC 5128': [201.37, -43.02, 26, 20], 'IC 2944': [174.58, -63.02, 60, 40], 'NGC 253': [11.89, -25.29, 27, 7],
    'NGC 2467': [118.08, -26.38, 25, 25], 'RCW 32': [128.70, -40.60, 30, 30], 'NGC 300': [13.72, -37.68, 22, 15],
    'NGC 1097': [41.58, -30.27, 9.3, 6.6], 'M79': [81.04, -24.52, 8.7, 8.7], 'NGC 1360': [53.31, -25.87, 6.4, 4.6],
    'NGC 4038': [180.47, -18.87, 5.2, 3.1], 'M68': [189.87, -26.74, 11, 11], 'M83': [204.25, -29.87, 13, 12],
  },
};
if (typeof module !== 'undefined') module.exports = EXAMPLE_TRIP;
