"""Build the "All you can eat" object pack (extra.js): extra imaging targets added to the app when that pack is downloaded.
Usage: python3 -I build_extra.py OPENNGC_DIR STELLARIUM_DIR ABELL_JSON EXISTING_JSON OUT_FILE

OPENNGC_DIR      NGC.csv and addendum.csv from https://github.com/mattiaverga/OpenNGC (CC BY-SA 4.0, Mattia Verga)
STELLARIUM_DIR   catalog.txt and names.dat from https://github.com/Stellarium/stellarium/tree/master/nebulae/default
                 (positions and sizes of the Sharpless 1959 and Barnard 1927 objects, with their cross-identifications)
ABELL_JSON       positions and sizes of the Abell 1966 planetary nebulae, as a list of
                 {name, ra_hours, dec_degrees, size_arcmin, mag}; each position is checked against Stellarium's catalogue
EXISTING_JSON    the app's current targets, made with:
                 node -e "global.Astronomy=require('./vendor/astronomy.min.js');const S=require('./sky.js'),D=require('./data.js');
                 console.log(JSON.stringify(S.allTargets(D.messier,D.catalog).map(t=>[t.label,t.name,t.ra,t.dec,t.maj])))" > existing.json

What goes in (the cutoff keeps it to objects a small telescope can usefully frame):
  OpenNGC   galaxies to V 12.0 and at least 1.5' across; globular clusters to V 12; open clusters to V 10 and 3' across;
            planetary nebulae to V 13 or at least 1' across; every bright, reflection, dark and supernova-remnant nebula 1'+
  Sharpless every HII region (313)
  Barnard   every dark nebula
  Abell     every planetary nebula in Abell (1966) still classed as one
Objects the app already has (same NGC/IC/M/C/Sh2/B number, or the same patch of sky at a similar size) are left out.
Each entry: [label, RA deg, Dec deg, major deg, minor deg, PA, type, mag or null, survey, other names].
survey: 'p' = Pan-STARRS DR1 colour (sharper, for compact objects north of Dec -29), 'd' = DSS2 colour (big Hα nebulae,
dark clouds, and the far south, where Pan-STARRS has no data).
"""
import csv, json, math, os, re, sys

ongc_dir, stel_dir, abell_fn, existing_fn, out = sys.argv[1:6]

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None
def hms(v, hours):
    sg = -1 if v.strip().startswith('-') else 1
    p = [float(x) for x in v.strip().lstrip('+-').split(':')]
    return sg * (p[0] + p[1] / 60 + p[2] / 3600) * (15 if hours else 1)
def nice(name):
    m = re.match(r'(NGC|IC)0*(\d+)(.*)', name)
    return f'{m.group(1)} {m.group(2)}{m.group(3)}' if m else name
def vec(ra, dec):
    a, d = math.radians(ra), math.radians(dec)
    return (math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d))
def sep(a, b):
    return math.degrees(math.acos(max(-1, min(1, sum(x * y for x, y in zip(a, b))))))
IDRE = re.compile(r'\b(M|NGC|IC|C|Sh2-|B|Abell) ?(\d+)\b')
ids_of = lambda s: {m.group(1).rstrip('-') + m.group(2) for m in IDRE.finditer(s)}

# ---- what the app already has ----
have_ids, have_pos = set(), []
for label, name, ra, dec, maj in json.load(open(existing_fn, encoding='utf-8')):
    have_ids |= ids_of(label + ' ' + name)
    have_pos.append((vec(ra, dec), maj))
picked = []  # [rec, ids, vec]
def dup(ids, ra, dec, maj):
    if ids & have_ids: return True
    v = vec(ra, dec)
    for pv, pmaj in have_pos:
        # same object under another name: centre inside the other one and a similar size
        if sep(v, pv) < max(0.5 * pmaj, 0.02) and 0.33 * pmaj < maj < 3 * pmaj: return True
    return False
def add(label, ra, dec, maj, mnr, pa, typ, mag, ids, aka):
    if dup(ids, ra, dec, maj): return False
    south_or_big = dec < -29 or maj > 1.0 or typ in ('emission nebula', 'dark nebula', 'supernova remnant', 'nebula')
    rec = [label, round(ra, 4), round(dec, 4), round(maj, 4), round(mnr or maj, 4), int(pa or 0), typ,
           None if mag is None else round(mag, 1), 'd' if south_or_big else 'p', '|'.join(aka)]
    picked.append(rec)
    have_ids.update(ids)
    have_pos.append((vec(ra, dec), maj))
    return True

# ---- OpenNGC ----
KEEP = {'G': 'galaxy', 'GPair': 'galaxy pair', 'GTrpl': 'galaxy triplet', 'GGroup': 'galaxy group', 'PN': 'planetary nebula',
        'HII': 'emission nebula', 'EmN': 'emission nebula', 'Neb': 'nebula', 'RfN': 'reflection nebula', 'SNR': 'supernova remnant',
        'OCl': 'open cluster', 'GCl': 'globular cluster', 'Cl+N': 'cluster with nebula', 'DrkN': 'dark nebula'}
rows = []
for fn in ('NGC.csv', 'addendum.csv'):
    rows += list(csv.DictReader(open(os.path.join(ongc_dir, fn), encoding='utf-8'), delimiter=';'))
cand = []
for r in rows:
    t = r['Type']
    if t not in KEEP or not r['RA']: continue
    maj, mnr = num(r['MajAx']), num(r['MinAx'])
    mag = num(r['V-Mag']) if num(r['V-Mag']) is not None else (num(r['B-Mag']) - 0.8 if num(r['B-Mag']) is not None else None)
    if maj is None: continue
    if t.startswith('G') and t != 'GCl': ok = mag is not None and mag <= 12.0 and maj >= 1.5
    elif t == 'GCl': ok = mag is not None and mag <= 12.0
    elif t == 'OCl': ok = mag is not None and mag <= 10.0 and maj >= 3
    elif t == 'PN': ok = (mag is not None and mag <= 13.0) or maj >= 1.0
    else: ok = maj >= 1.0
    if not ok: continue
    name = nice(r['Name'])
    aka = []
    if r['M']: aka.append(f"M {int(r['M'])}")
    for col in ('NGC', 'IC'):
        for x in (r[col] or '').split(','):
            if x.strip(): aka.append(nice(col + x.strip()))
    for x in (r['Identifiers'] or '').split(','):
        x = x.strip()
        if re.match(r'^(C|Sh2|B|LBN|LDN|vdB|Abell|Cr|Mel|Tr|Stock|Arp) ?-?\d', x): aka.append(re.sub(r'^C 0*', 'C ', x))
    common = next((x.strip() for x in (r['Common names'] or '').split(',') if x.strip() and not x.strip().startswith('Amas')), '')
    ids = ids_of(' '.join([name] + aka))
    label = f'{name} {common}' if common else name
    cand.append(((mag if mag is not None else 12) - 2 * math.log10(max(maj, 1)), label, hms(r['RA'], True), hms(r['Dec'], False),
                 maj / 60, (mnr or maj) / 60, num(r['PosAng']), KEEP[t], mag, ids, [a for a in aka if a != name]))
n0 = len(picked)
for c in sorted(cand, key=lambda c: c[0]): add(*c[1:])
n_ongc = len(picked) - n0

# ---- Stellarium: Sharpless and Barnard ----
names = {}
for line in open(os.path.join(stel_dir, 'names.dat'), encoding='utf-8'):
    if line.startswith('#') or len(line) < 21: continue
    m = re.search(r'_\("([^"]+)"\)', line)
    if m: names.setdefault((line[:5].strip().upper(), line[5:20].strip()), m.group(1))
STYPE = {'HII': 'emission nebula', 'EN': 'emission nebula', 'NB': 'nebula', 'SNR': 'supernova remnant', 'RN': 'reflection nebula',
         'DN': 'dark nebula', 'C+N': 'cluster with nebula', 'BN': 'nebula', 'PN': 'planetary nebula', 'OC': 'open cluster'}
sh2, barn, stel_pn = [], [], []
for line in open(os.path.join(stel_dir, 'catalog.txt'), encoding='utf-8'):
    if line.startswith('#'): continue
    f = [x.strip() or '0' if i >= 16 else x.strip() for i, x in enumerate(line.rstrip('\n').split('\t'))]
    if len(f) < 26: continue
    ra, dec, maj, mnr, pa = float(f[1]), float(f[2]), num(f[7]) or 0, num(f[8]) or 0, num(f[9]) or 0
    cross = [f'NGC {f[16]}' if f[16] != '0' else '', f'IC {f[17]}' if f[17] != '0' else '', f'M {f[18]}' if f[18] != '0' else '',
             f'C {f[19]}' if f[19] != '0' else '', f'LBN {f[25]}' if f[25] != '0' else '', f'LDN {f[24]}' if f[24] != '0' else '',
             f'vdB {f[22]}' if f[22] != '0' else '']
    cross = [c for c in cross if c]
    stel_pn.append((vec(ra, dec), maj, num(f[4])))
    if f[21] != '0': sh2.append((int(f[21]), ra, dec, maj, mnr, pa, STYPE.get(f[5], 'emission nebula'), cross + ([f'B {f[20]}'] if f[20] != '0' else [])))
    elif f[20] != '0': barn.append((int(f[20]), ra, dec, maj, mnr, pa, 'dark nebula', cross))

# ---- Abell planetary nebulae ----
n0 = len(picked); checked = 0
for a in json.load(open(abell_fn, encoding='utf-8')):
    n = int(a['name'].split()[1]); ra, dec = a['ra_hours'] * 15, a['dec_degrees']
    maj = (a.get('size_arcmin') or 1.0) / 60
    v = vec(ra, dec)
    match = min(stel_pn, key=lambda p: sep(v, p[0]))
    if sep(v, match[0]) < 2 / 60: checked += 1
    else: print(f'warning: Abell {n} has no Stellarium object within 2\'', file=sys.stderr)
    label = f'Abell {n} Medusa Nebula' if n == 21 else f'Abell {n}'
    add(label, ra, dec, maj, maj, 0, 'planetary nebula', a.get('mag'), {f'Abell{n}'}, [])
n_abell = len(picked) - n0

n0 = len(picked)
for n, ra, dec, maj, mnr, pa, typ, cross in sorted(sh2):
    nm = names.get(('SH2', str(n)))
    add(f'Sh2-{n} {nm}' if nm else f'Sh2-{n}', ra, dec, max(maj, 1) / 60, max(mnr or maj, 1) / 60, pa, typ, None,
        ids_of(f'Sh2-{n} ' + ' '.join(cross)), cross)
n_sh2 = len(picked) - n0
n0 = len(picked)
for n, ra, dec, maj, mnr, pa, typ, cross in sorted(barn):
    nm = names.get(('B', str(n)))
    add(f'B {n} {nm}' if nm else f'B {n}', ra, dec, max(maj, 1) / 60, max(mnr or maj, 1) / 60, pa, typ, None,
        ids_of(f'B {n} ' + ' '.join(cross)), cross)
n_b = len(picked) - n0

with open(out, 'w', encoding='utf-8') as fh:
    fh.write('// Generated by tools/build_extra.py: the "All you can eat" object pack. Sources: OpenNGC (CC BY-SA 4.0, Mattia Verga);\n'
             '// Sharpless (1959) HII regions and Barnard (1927) dark nebulae via the Stellarium DSO catalogue; Abell (1966) planetary nebulae.\n'
             '// [label, RA deg, Dec deg, major deg, minor deg, PA, type, mag, survey (p = Pan-STARRS, d = DSS2), other names]\n')
    fh.write('const SKYEXTRA = ' + json.dumps(picked, separators=(',', ':'), ensure_ascii=False) + ';\n')
    fh.write("if (typeof module !== 'undefined') module.exports = SKYEXTRA;\n")
print(f'extra objects {len(picked)}: OpenNGC {n_ongc}, Abell {n_abell} ({checked} positions confirmed by Stellarium), Sharpless {n_sh2}, Barnard {n_b};',
      'Pan-STARRS', sum(1 for p in picked if p[8] == 'p'), 'DSS2', sum(1 for p in picked if p[8] == 'd'), 'size', os.path.getsize(out))
