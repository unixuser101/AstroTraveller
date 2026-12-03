"""Build Astro Traveller's offline data file (data.js) from d3-celestial and Natural Earth sources.
Usage: python3 -I build_data.py SRC_DIR OUT_FILE [OPENNGC_DIR]
SRC_DIR holds the d3-celestial and Natural Earth files; OPENNGC_DIR holds OpenNGC's NGC.csv and addendum.csv
(https://github.com/mattiaverga/OpenNGC, CC BY-SA 4.0) for the top-500 imaging target list.
"""
import base64, csv, json, math, os, re, sys

src, out = sys.argv[1], sys.argv[2]
ongc = sys.argv[3] if len(sys.argv) > 3 else None
J = lambda n: json.load(open(os.path.join(src, n), encoding='utf-8'))
ra360 = lambda lon: round((lon + 360) % 360, 2)

# ---- stars (to mag 6) ----
stars = J('stars.6.json')['features']
names = J('starnames.json')
stars.sort(key=lambda f: f['properties']['mag'])
flat, named = [], []
for i, f in enumerate(stars):
    lon, lat = f['geometry']['coordinates']
    p = f['properties']
    try: bv = float(p.get('bv') or 0.6)
    except ValueError: bv = 0.6
    flat += [round(ra360(lon) * 100), round(lat * 100), round(p['mag'] * 100), round(bv * 100)]
    nm = names.get(str(f['id']), {}).get('name', '')
    if nm and p['mag'] < 2.6:
        named.append([i, nm])

# ---- constellation lines + names ----
lines = {}
for f in J('constellations.lines.json')['features']:
    lines[f['id']] = [[[ra360(x), round(y, 2)] for x, y in seg] for seg in f['geometry']['coordinates']]
cnames = []
for f in J('constellations.json')['features']:
    lon, lat = f['geometry']['coordinates']
    cnames.append([f['properties']['name'], ra360(lon), round(lat, 1), int(f['properties']['rank'])])

# ---- Milky Way raster: 0.5 deg grid in J2000 RA/Dec, value = brightest level 0..5 ----
W, H = 720, 360   # col c -> RA (c+0.5)/2 ; row r -> Dec 90-(r+0.5)/2
grid = [bytearray(W) for _ in range(H)]
for f in J('mw.json')['features']:
    level = int(f['id'][2:])
    # crossings[c] = decs where ring edges cross this column's meridian
    crossings = [[] for _ in range(W)]
    for poly in f['geometry']['coordinates']:
        for ring in poly:
            pts = [((x + 360) % 360, y) for x, y in ring]
            for (a0, d0), (a1, d1) in zip(pts, pts[1:] + pts[:1]):
                da = a1 - a0
                if da > 180: da -= 360
                if da < -180: da += 360
                if da == 0: continue
                lo, hi = (a0, a0 + da) if da > 0 else (a0 + da, a0)
                # column centres x in (lo, hi]
                c0 = math.floor(lo * 2 - 0.5) + 1
                c1 = math.floor(hi * 2 - 0.5)
                for c in range(c0, c1 + 1):
                    x = (c + 0.5) / 2
                    t = (x - a0) / da if da > 0 else (a0 - x) / -da
                    crossings[c % W].append(d0 + (d1 - d0) * t)
    for c in range(W):
        cr = sorted(crossings[c])
        for r in range(H):
            dec = 90 - (r + 0.5) / 2
            # even-odd count of crossings between this point and the north celestial pole
            n = sum(1 for d in cr if d > dec)
            if n % 2 == 1 and grid[r][c] < level:
                grid[r][c] = level
runs = bytearray()
for row in grid:
    v, n = row[0], 0
    for b in row:
        if b == v and n < 255: n += 1
        else:
            runs += bytes([v, n]); v, n = b, 1
    runs += bytes([v, n])
mw_b64 = base64.b64encode(bytes(runs)).decode()

# ---- populated places for the Bortle estimate ----
cities, cityNames = [], []
for f in J('ne_10m_populated_places_simple.geojson')['features']:
    p = f['properties']
    pop = p.get('pop_max') or 0
    if pop >= 20000:
        cities += [round(p['latitude'], 2), round(p['longitude'], 2), int(pop)]
        cityNames.append(p['nameascii'] or p['name'])

# ---- Messier catalogue: [id, common name, RA, Dec, major deg, minor deg, type, mag] ----
messier = []
for f in J('messier.json')['features']:
    p = f['properties']
    lon, lat = f['geometry']['coordinates']
    dim = [float(x) for x in str(p.get('dim') or '').split('x') if x.strip()]
    maj = dim[0] / 60 if dim else 0.05
    mnr = (dim[1] if len(dim) > 1 else dim[0]) / 60 if dim else 0.05
    name = (p.get('alt') or '').replace('\u00b4', "'").replace('\u2019', "'").strip()
    messier.append([f['id'], name, ra360(lon), round(lat, 3), round(maj, 3), round(mnr, 3), p['type'], p.get('mag')])

# ---- Top-500 imaging targets from OpenNGC ----
# Every Messier and Caldwell object, then the best of the rest for small smart telescopes: bright and large
# (score = magnitude - 2*log10(size in arcmin); lower is better). [label, RA, Dec, major deg, minor deg, PA, type, mag]
catalog = []
search = []
if ongc:
    rows = []
    for fn in ('NGC.csv', 'addendum.csv'):
        rows += list(csv.DictReader(open(os.path.join(ongc, fn), encoding='utf-8'), delimiter=';'))
    KEEP = {'G': 'galaxy', 'GPair': 'galaxy pair', 'GTrpl': 'galaxy triplet', 'GGroup': 'galaxy group', 'PN': 'planetary nebula',
            'HII': 'emission nebula', 'EmN': 'emission nebula', 'Neb': 'nebula', 'RfN': 'reflection nebula', 'SNR': 'supernova remnant',
            'OCl': 'open cluster', 'GCl': 'globular cluster', 'Cl+N': 'cluster with nebula', 'DrkN': 'dark nebula', '*Ass': 'star cloud'}
    def hms(v, hours):
        sg = -1 if v.strip().startswith('-') else 1
        p = [float(x) for x in v.strip().lstrip('+-').split(':')]
        d = p[0] + p[1] / 60 + p[2] / 3600
        return sg * d * (15 if hours else 1)
    def num(v):
        try: return float(v)
        except (TypeError, ValueError): return None
    def nice(name):
        m = re.match(r'(NGC|IC)0*(\d+)(.*)', name)
        if m: return f'{m.group(1)} {m.group(2)}{m.group(3)}'
        m = re.match(r'([A-Za-z]+)0*(\d+)$', name)
        return f'{m.group(1)} {m.group(2)}' if m else name
    picked = {}
    # Search index: every reasonably bright object, with all its names. [names joined by '|', RA, Dec, major deg, type]
    IDS = re.compile(r'^(C|Mel|Cr|Sh2|B|LDN|LBN|vdB|Abell|Tr|Stock|Col|UGC|PGC|Arp|Barnard)\b')
    search = []
    for r in rows:
        t = r['Type']
        if t not in KEEP or not r['RA']: continue
        maj = num(r['MajAx'])
        mag = num(r['V-Mag']) if num(r['V-Mag']) is not None else (num(r['B-Mag']) - 0.8 if num(r['B-Mag']) is not None else None)
        names = [nice(r['Name'])]
        if r['M']: names.append(f"M {int(r['M'])}")
        for col in ('NGC', 'IC'):
            for x in (r[col] or '').split(','):
                if x.strip(): names.append(nice((col if col == 'IC' else 'NGC') + x.strip()))
        for x in (r['Identifiers'] or '').split(','):
            x = x.strip()
            if IDS.match(x) and not x.startswith(('UGC', 'PGC')): names.append(re.sub(r'^C 0*', 'C ', x))
        common = [x.strip() for x in (r['Common names'] or '').split(',') if x.strip()]
        names += common
        if mag is None and not common and len(names) == 1: continue
        if mag is not None and mag > 12.5 and not common and not r['M']: continue
        names = list(dict.fromkeys(names))
        search.append(['|'.join(names), round(hms(r['RA'], True), 3), round(hms(r['Dec'], False), 3), round((maj or 1) / 60, 3), KEEP[t]])
    print('search index', len(search))
    for r in rows:
        t = r['Type']
        if t not in KEEP or not r['RA']: continue
        maj, mnr = num(r['MajAx']), num(r['MinAx'])
        mag = num(r['V-Mag']) if num(r['V-Mag']) is not None else (num(r['B-Mag']) - 0.8 if num(r['B-Mag']) is not None else None)
        mnum = int(r['M']) if r['M'] else (int(r['Name'][1:]) if re.fullmatch(r'M\d+', r['Name']) else None)
        cal = re.findall(r'(?:^|,)C (\d+)', r['Identifiers'] or '') or ([r['Name'][1:]] if re.fullmatch(r'C\d+', r['Name']) else [])
        cnum = int(cal[0]) if cal else None
        common = next((x.strip() for x in (r['Common names'] or '').split(',') if x.strip() and not x.strip().startswith('Amas')), '')
        must = mnum is not None or cnum is not None
        if not maj or (mag is None and not must and not common): continue
        # Too small to be worth framing with a 1-4 degree field, unless it is a catalogue classic
        if not must and (maj < 3.0 or (mag is not None and mag > 11.5)): continue
        sb = num(r['SurfBr'])
        if not must and t.startswith('G') and sb is not None and sb > 23.5: continue  # too faint and diffuse
        score = (mag if mag is not None else 9.0) - 2 * math.log10(max(maj, 1.0))
        # Smart-telescope imagers mostly want galaxies and nebulae; plain star clusters are less rewarding
        score += {'OCl': 1.5, '*Ass': 1.0}.get(t, 0) - (1.5 if t in ('HII', 'EmN', 'Neb', 'RfN', 'SNR', 'Cl+N', 'PN', 'DrkN') else 0) - (0.8 if t.startswith('G') and t != 'GCl' else 0)
        if must: score -= 100
        elif common: score -= 1.0
        tag = f'M {mnum}' if mnum else (f'C {cnum}' if cnum else nice(r['Name']))
        label = f'{tag} {common}'.strip() if common and common not in tag else tag
        key = tag
        rec = [label, round(hms(r['RA'], True), 4), round(hms(r['Dec'], False), 4), round(maj / 60, 4),
               round((mnr or maj) / 60, 4), int(num(r['PosAng']) or 0), KEEP[t], mag if mag is None else round(mag, 1), score]
        if key not in picked or picked[key][-1] > score: picked[key] = rec
    best = sorted(picked.values(), key=lambda x: x[-1])[:490]
    catalog = [x[:-1] for x in best]
    print('catalog', len(catalog), 'messier', sum(1 for x in catalog if x[0].startswith('M ')), 'caldwell', sum(1 for x in catalog if x[0].startswith('C ')))

with open(out, 'w', encoding='utf-8') as fh:
    fh.write('// Generated by tools/build_data.py. Sources: d3-celestial (BSD-3-Clause, (c) Olaf Frohn; star and Messier data from\n'
             '// the HYG database, CC BY-SA), OpenNGC (CC BY-SA 4.0, Mattia Verga), Natural Earth populated places (public domain).\n')
    fh.write('const SKYDATA = ' + json.dumps({
        'stars': flat, 'starNames': named, 'lines': lines, 'constNames': cnames,
        'mw': {'w': W, 'h': H, 'rle': mw_b64}, 'cities': cities, 'cityNames': cityNames, 'messier': messier, 'catalog': catalog, 'search': search,
    }, separators=(',', ':'), ensure_ascii=False) + ';\n')
    fh.write("if (typeof module !== 'undefined') module.exports = SKYDATA;\n")
print('stars', len(stars), 'named', len(named), 'cities', len(cities) // 3, 'mw bytes', len(runs),
      'size', os.path.getsize(out))
