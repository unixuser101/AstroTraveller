"""Build stars2.json: double stars and variable stars, each with its own switch in Layers.
Usage: python3 -I build_stars2.py D3_DIR STELLARIUM_DIR stars2.json

D3_DIR holds d3-celestial's stars.8.json and starnames.json (positions, magnitudes and names by Hipparcos number;
BSD-3-Clause, (c) Olaf Frohn, from the HYG database). STELLARIUM_DIR holds Stellarium's stars/hip_gaia3/wds_hip_part.dat
(the Washington Double Star Catalog, US Naval Observatory, matched to Hipparcos stars) and gcvs.cat, gunzipped to gcvs.txt
(the General Catalogue of Variable Stars 5.1, Samus et al., Sternberg Astronomical Institute).
Doubles kept: primary magnitude 7.0 or brighter, separation 1" to 60", plus the showpieces below.
Variables kept: Hipparcos stars brighter than magnitude 8.5 at maximum that change by 0.4 magnitude or more (or are Miras,
Cepheids or eclipsing binaries).
DOUBLES: [label, RA deg, Dec deg, primary mag, separation ", PA deg, year, WDS id(, companion mag, note for showpieces)]
VARS: [label, RA deg, Dec deg, max mag, min mag, type, period days or 0, epoch (JD of max, or of minimum for eclipsing) or 0, spectrum, GCVS name]
"""
import json, os, re, sys

d3, stel, out = sys.argv[1:4]
stars = {f['id']: f for f in json.load(open(os.path.join(d3, 'stars.8.json'), encoding='utf-8'))['features']}
names = json.load(open(os.path.join(d3, 'starnames.json'), encoding='utf-8'))
GREEK = dict(alf='α', bet='β', gam='γ', del_='δ', eps='ε', zet='ζ', eta='η', the='θ', iot='ι', kap='κ', lam='λ', mu='μ', nu='ν', xi='ξ',
             omi='ο', pi='π', rho='ρ', sig='σ', tau='τ', ups='υ', phi='φ', chi='χ', psi='ψ', ome='ω')
GREEK['del'] = 'δ'
def pos(hip):
    lon, lat = stars[hip]['geometry']['coordinates']
    return round((lon + 360) % 360, 4), round(lat, 4)
def label(hip, gcvs=None):
    n = names.get(str(hip), {})
    if n.get('name'): return n['name']
    if n.get('bayer') and n.get('c'): return f"{n['bayer']} {n['c']}"
    if gcvs:
        m = re.match(r'^([a-z]{2,3})(\d?) (\w{3})$', gcvs)
        if m and m.group(1) in GREEK: return f"{GREEK[m.group(1)]}{m.group(2)} {m.group(3)}"
        return gcvs
    if n.get('flam') and n.get('c'): return f"{n['flam']} {n['c']}"
    return f'HIP {hip}'
def fnum(x):
    try: return float(x)
    except ValueError: return None

# ---- doubles ----
# Showpiece pairs: the main pair's separation (") and position angle (deg, None if changing fast), companion magnitude and
# what to look for. The WDS rows matched to Hipparcos give one pair per star, not always the one people look at.
SHOW = {
  'Albireo': (34.6, 55, 4.7, 'gold and blue'), 'Mizar': (14.4, 152, 3.9, 'Alcor 12′ away'), 'Castor': (5.6, 50, 2.9, 'two white stars'),
  'Almach': (9.6, 63, 4.8, 'orange and blue'), 'Polaris': (18.2, 230, 8.7, 'faint companion'), 'Rigel': (9.5, 204, 6.8, 'tiny companion in the glare'),
  'Cor Caroli': (19.3, 229, 5.5, 'white and pale lilac'), 'Algieba': (4.7, 127, 3.6, 'two golden stars'), 'Rasalgethi': (4.7, 103, 5.4, 'orange and green'),
  'Izar': (2.9, 340, 4.8, 'gold and blue, tight'), 'Alnitak': (2.2, 166, 4.0, 'needs steady air'), 'Acrux': (4.0, 112, 1.8, 'two blue-white stars'),
  'Mesarthim': (7.4, 1, 4.6, 'matched white pair'), 'η Cas': (13.4, 327, 7.5, 'yellow and red'), 'β Mon': (7.1, 133, 5.0, 'a triple: the third star 2.8″ further'),
  'ι Cnc': (30.5, 307, 6.6, 'yellow and blue'), 'γ2 Del': (8.9, 265, 5.0, 'gold and pale green'), '61 Cyg': (31.6, 152, 6.0, 'two orange dwarfs, very near us'),
  'δ Cep': (40.6, 191, 6.3, 'yellow and blue'), 'ν1 Dra': (62.0, 295, 4.9, 'twin white stars, binoculars'), 'ζ1 Lyr': (43.7, 150, 5.7, 'easy pair'),
  'ε1 Lyr': (208.0, 172, 4.6, 'the Double Double: each star splits again at about 2.3″'), 'β Cep': (13.6, 249, 7.8, 'faint companion'),
  'Alya': (22.3, 104, 4.9, 'matched white pair'), 'Porrima': (3.3, None, 3.5, 'matched pair, slowly widening'),
}
def labels(hip):
    n = names.get(str(hip), {}); out = set()
    if n.get('name'): out.add(n['name'])
    if n.get('bayer') and n.get('c'): out.add(f"{n['bayer']} {n['c']}")
    if n.get('flam') and n.get('c'): out.add(f"{n['flam']} {n['c']}")
    return out
dbl, wdsId = {}, {}
for l in open(os.path.join(stel, 'wds_hip_part.dat'), encoding='utf-8'):
    p = l.rstrip('\n').split('\t')
    if l.startswith('#') or len(p) < 5: continue
    hip, wds, year, pa, sep = int(p[0]), p[1], fnum(p[2]), fnum(p[3]), fnum(p[4])
    wdsId[hip] = wds
    if hip not in stars or sep is None or not (1 <= sep <= 60) or stars[hip]['properties']['mag'] > 7.0: continue
    if hip in dbl and dbl[hip][4] >= sep: continue
    ra, dec = pos(hip)
    dbl[hip] = [label(hip), ra, dec, stars[hip]['properties']['mag'], sep, int(pa or 0), int(year or 0), wds]
found = set()
for hip in sorted(stars, key=lambda h: stars[h]['properties']['mag']):
    hit = labels(hip) & set(SHOW)
    if not hit or stars[hip]['properties']['mag'] > 7.5: continue
    k = hit.pop()
    if k in found: continue  # both stars of a wide pair carry the name: keep the brighter (stars are not sorted, so check)
    sep, pa, m2, note = SHOW[k]; found.add(k)
    ra, dec = pos(hip)
    wds = wdsId.get(hip, '')
    dbl[hip] = [label(hip), ra, dec, stars[hip]['properties']['mag'], sep, pa, 0, wds, m2, note]
missing = set(SHOW) - found
if missing: print('showpiece doubles not found:', missing)
doubles = sorted(dbl.values(), key=lambda x: x[3])

# ---- variables ----
var = {}
for l in open(os.path.join(stel, 'gcvs.txt'), encoding='utf-8'):
    p = l.rstrip('\n').split('\t')
    if l.startswith('#') or len(p) < 12: continue
    try: hip = int(p[0])
    except ValueError: continue
    if hip > 200000 or hip not in stars or p[4] != '0': continue
    mx, mn = fnum(p[3]), fnum(p[5])
    if mx is None or mx > 8.5: continue
    typ = p[2]
    big = re.match(r'^(M|DCEP|CEP|EA|EB|RV|SRA|SRB)\b', typ)
    if mn is None or mn - mx < (0.25 if big else 0.4): continue
    per, ep = fnum(p[9]) or 0, fnum(p[8]) or 0
    if ep and ep < 100000: ep += 2400000
    ra, dec = pos(hip)
    var[hip] = [label(hip, p[1]), ra, dec, mx, mn, typ, per, round(ep, 4), p[11], p[1]]
vars_ = sorted(var.values(), key=lambda x: x[3])

with open(out, 'w', encoding='utf-8') as fh:
    json.dump({'source': 'Washington Double Star Catalog (USNO) and General Catalogue of Variable Stars 5.1 (Samus et al.), matched to Hipparcos by Stellarium; positions and names from d3-celestial/HYG',
               'doubles_fields': 'label, RA, Dec, primary mag, separation arcsec, PA deg, year measured (0 = showpiece, current), WDS id, companion mag, note',
               'vars_fields': 'label, RA, Dec, max mag, min mag, GCVS type, period days, epoch JD (max, or minimum if eclipsing), spectrum, GCVS name',
               'doubles': doubles, 'vars': vars_}, fh, ensure_ascii=False, separators=(',', ':'))
print('doubles', len(doubles), 'variables', len(vars_), 'size', os.path.getsize(out))
print([d for d in doubles if d[0] in ('Albireo', 'Mizar', 'Castor', 'γ And', 'Almach')][:5])
print([v for v in vars_ if v[0] in ('Algol', 'Mira', 'δ Cep', 'β Lyr', 'Betelgeuse', 'χ Cyg', 'R Leo')])
