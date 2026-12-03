# Astro Traveller

(Formerly MySkyView. The repository and web address keep the old name so installed apps keep updating.)

A deliberately simple night sky app for Android phones, built as an installable, offline Progressive Web App. It shows the planets, the Moon and the Milky Way, and tells you what your sky's darkness (Bortle class) lets you see. It is meant for standing under a dark sky, not for studying a star atlas.

<p><img src="docs/screenshot-west.png" width="260" alt="Looking west from Galloway in December"> <img src="docs/screenshot-red.png" width="260" alt="Red night-vision mode"></p>

## Install

Open **https://unixuser101.github.io/MySkyView/** in Chrome on Android and choose **Add to Home screen** or **Install app** from the ⋮ menu. Allow location when asked. After that first visit the app works fully offline, so it is fine at dark sites with no signal.

## Using it

- **N / E / S / W**: four fixed views, each looking towards that compass point with the horizon near the bottom. Drag to look around, pinch to zoom; tap the button again to snap back.
- **Follow**: hold the phone up to the sky and the view follows it, using the compass and tilt sensors. Magnetic declination is corrected automatically (built-in World Magnetic Model). If the drawing is turned compared with the real sky, point the phone at the Moon, a planet or a bright star, tap it and choose **Line up on this**.
- **Layers**: switch the Milky Way, Moon, planets, stars, star names, constellation lines and names, showpiece objects, compass points and altitude grid on or off. Your choices are remembered.
- **Tonight**: when it is properly dark, the Moon's phase and rise/set, where the Milky Way is, which planets are up and which naked-eye showpieces you should see.
- **Bortle chip** (top): the sky quality estimate, its main light sources, and a manual override.
- **Red**: red night-vision mode, to keep your dark adaptation.
- **−1h / +1h**: look ahead (or back) to plan the night.
- **Smart telescope frame** (in Layers): pick a Seestar (S30, S30 Pro, S50, S50 Pro) or DWARF (II, 3, mini) and its camera frame is drawn on the sky, lined up with the horizon as an alt-az smart telescope sees it. Tap an object and choose **Put … frame here** to pin it, **Zoom** to fill the screen with it. Showpieces are drawn at their true size when zoomed in, and tapping one says whether it fits in one frame or roughly what mosaic it needs.

| Telescope | Telephoto camera | Wide-angle camera |
|---|---|---|
| Seestar S30 | 2.1° × 1.2° (150 mm, IMX662) | – |
| Seestar S30 Plus | 2.6° × 1.5° (160 mm, 3° diagonal) | 38° × 22° (6 mm, 43.5° diagonal, cropped) |
| Seestar S30 Pro | 4.0° × 2.2° (160 mm, IMX585) | 54° × 32° (6 mm, IMX586) |
| Seestar S50 | 1.3° × 0.7° (250 mm, IMX462) | – |
| Seestar S50 Pro | 2.5° × 1.4° (260 mm, 2.9 µm 4K) | 54° × 32° (6 mm, IMX586) |
| DWARF II | 3.2° × 1.8° (100 mm, IMX415) | 45° × 26° (6.7 mm, IMX307) |
| DWARF 3 | 2.9° × 1.7° (150 mm, IMX678) | 45° × 26° (6.7 mm, IMX307) |
| DWARF mini | 2.1° × 1.2° (150 mm, IMX662) | 45° × 26° (6.7 mm, OS02K10, 50.6° diagonal) |
| DWARF Draco | 1.7° × 1.2° (340 mm, OV50Q40, 4:3) | 78° × 49° (85.7° diagonal) |

Pick **Camera → Wide-angle** for models that have one, to frame Milky Way shots.

Frame tools:
- The frame centre's **RA/Dec (J2000) and Alt/Az** are shown under the telescope name, live as you move.
- **⟲ ⟳** rotate the frame in 15° steps (or use the Frame rotation slider in Layers). A dot marks the frame's top edge.
- **Mount mode**: Alt-az keeps the frame level with the horizon (how Seestar and DWARF normally run); Equatorial lines the frame's top up with the celestial pole (EQ mode).
- **Imaging targets**: about 500 of the best targets: all 110 Messier objects, all 109 Caldwell objects, the best-rated larger objects from the OpenNGC catalogue, about 20 large northern targets (Heart, Soul, California, Horsehead, Rosette, Veil, North America, Elephant's Trunk…) and about 20 big southern ones (Omega Centauri, 47 Tuc, Centaurus A, Sculptor Galaxy, Tarantula, Running Chicken, Prawn, Cat's Paw, Rho Ophiuchi, Jewel Box, Southern Pleiades, Coalsack, Helix, Thor's Helmet, Seagull, Vela SNR, Magellanic Clouds…) are outlined at true size and angle once you pick a telescope or zoom in. With **Target pictures** on, a real survey photo (Digitized Sky Survey colour, via the CDS hips2fits service) is laid under the outline at the right size and orientation, so you can see straight away whether one frame covers it or you need a mosaic. Pictures load when online; use **Download** in Layers before a trip to keep them for offline use. Tapping a target also estimates the mosaic size.
- **Hide / Show** (top right): hides every button and the status text so the whole screen is sky; tap Show to bring them back.
- **Find**: search by name or catalogue number (M 31, Messier 31, NGC 224, IC 434, C 14, Sh2-…, B 33, Mel 111), or a star, planet or constellation. About 2,700 objects can be found (all the imaging targets plus every NGC/IC object brighter than about magnitude 12.5). Picking one turns the view to it and rings it in yellow; in Follow mode an arrow at the screen edge shows which way to point the phone. The info box says when it rises, sets and is highest in darkness, with a button to jump the sky to that time.
- **Best targets tonight** (in Find, and the top 8 in Tonight): the imaging targets ranked for tonight's darkness at your place: hours above 30°, how high they get, brightness and size, the Moon (phase and distance) and your site's Bortle class. Galaxies and dusty nebulae drop in moonlit or light-polluted skies; emission nebulae less so, since they can be shot with a filter. With a telescope picked it also says whether each fits one frame or needs a mosaic. Filter by galaxies, nebulae or clusters.
- **Best framing and Mosaic**: with a frame pinned to an object, **Best framing** turns the frame to suit the object's long axis, switches on a mosaic if one frame is too small, and zooms to fit. **Mosaic** shows or hides the mosaic panels (15% overlap). Each telescope has a largest mosaic: Seestar about 2× the single frame each way, DWARF up to 4×4 panels (the DWARF II, mini and Draco limits are assumed to match the DWARF 3). If a mosaic is bigger than that, the outline turns orange and the panel says so. Change the limit under Layers → **Largest mosaic** if your firmware allows more.

Fields of view are worked out from focal length and sensor size where those are published, otherwise split from the published diagonal assuming a 16:9 frame (S30 Plus, DWARF mini wide, Draco wide). They agree with the makers' figures to within about 0.05° for the telephoto cameras; the wide-angle figures are less certain (a few degrees). Single frame, no mosaic.

Planets are drawn in gold, the Moon with its real phase, and showpieces (M31, Pleiades, Orion Nebula, Double Cluster and so on) as green ovals: solid if your sky should show them, dashed if they need darker skies.

## How the Bortle estimate works

With no internet, Astro Traveller estimates light pollution from about 5,500 towns and cities (Natural Earth populated places, population ≥ 20,000) using **Walker's law**: a town of population *P* brightens the sky at distance *d* km by about 0.01 × *P* × *d*<sup>−2.5</sup> of the natural sky brightness (measured 45° up towards the town; the app takes a third of that for the zenith). It adds up every town within 350 km, turns the total into a zenith sky brightness in mag/arcsec² (natural dark sky ≈ 22.0) and maps that onto the Bortle scale using the usual SQM boundaries.

It ignores small villages, isolated bright sites, terrain and weather, so treat it as about ±1 class. Spot checks: central London → Bortle 9, Galloway Forest Dark Sky Park → Bortle 3 (21.84), Exmoor → Bortle 4, mid-Pacific → Bortle 1. If you know your site's class, set it by hand.

The app then adds **twilight and moonlight** to the site's sky to get the sky you have *right now*. That sets the faintest stars drawn (naked-eye limiting magnitude), how much of the Milky Way is drawn and how strongly, and which showpieces count as visible.

## Accuracy

Positions come from [Astronomy Engine](https://github.com/cosinekitty/astronomy) (arcminute accuracy or better). A phone compass is good to a few degrees, which is plenty for finding things by eye.

## Development

Plain HTML/JS, no build step. `npm test` runs the maths tests (`node test/sky.test.js`). `npm start` serves the folder locally. `data.js` is generated by `tools/build_data.py` from the sources below; icons by `tools/icon/make.sh` (from the SVGs in `tools/icon`); `tools/screenshots.js` takes screenshots with Playwright.

## Android app (APK)

Every push to `main` builds an Android app with GitHub Actions (`.github/workflows/android.yml`, using `tools/android/build.sh`) and publishes it as a release. On the phone, download **[AstroTraveller.apk](https://github.com/unixuser101/MySkyView/releases/latest/download/AstroTraveller.apk)** and open it to install (Android will ask you to allow installs from your browser). It is the same app wrapped in an Android WebView (Capacitor), so it runs fully offline once installed; the first time, allow location access. The app opens the live web app from GitHub Pages, so changes merged here reach the phone by themselves (close and reopen the app while online); you only need a new APK if the Android wrapper itself changes. Once opened online it keeps working offline from its cache, and if it is ever started with no connection and no cache it falls back to a copy built into the APK. New APKs install over the old one. The signing key in `tools/android` is deliberately public so that every build can update the app; only install Astro Traveller APKs from this repository's releases.

## Credits and licences

- Comet orbits: [Minor Planet Center](https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt), refreshed weekly into `comets.json` by the "Update comets" GitHub workflow (`tools/build_comets.js`).
- Cloud forecast: [Open-Meteo](https://open-meteo.com/) (free, no key; data CC BY 4.0).
- Planet surface maps in `planets/`: [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), based on NASA imagery; resized. The Moon map (`planets/moon.jpg`): NASA's Scientific Visualization Studio, CGI Moon Kit, from Lunar Reconnaissance Orbiter LROC images (public domain); resized.

- Extra targets: [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga, CC BY-SA 4.0 (positions, sizes and angles in `data.js`).

- Star, constellation and Milky Way data: [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn (BSD-3-Clause); star positions originate from the HYG database (CC BY-SA 4.0).
- Towns: [Natural Earth](https://www.naturalearthdata.com/) populated places (public domain).
- Ephemerides: Astronomy Engine by Don Cross (MIT), bundled in `vendor/`.
- Magnetic declination: World Magnetic Model WMM2025 (NOAA/BGS, public domain).
- Target pictures (fetched at run time, not stored in this repo): Digitized Sky Survey II colour images via the [CDS hips2fits](https://alasky.cds.unistra.fr/hips-image-services/hips2fits) service. The DSS was produced at the Space Telescope Science Institute; please see its acknowledgement terms.

Everything runs on the phone; no data leaves it.
