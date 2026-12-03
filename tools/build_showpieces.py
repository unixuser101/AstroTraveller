#!/usr/bin/env python3
"""Rebuild the SHOWPIECES block in sky.js: well-known imaging targets for small smart telescopes, with a one-line
note each for the shooting plan. Positions, sizes, types and magnitudes come from OpenNGC
(https://github.com/mattiaverga/OpenNGC, CC BY-SA 4.0). Usage: python3 tools/build_showpieces.py path/to/NGC.csv"""
import csv, json, re, sys, pathlib

# designation, nickname, note (the note is shown in the shooting plan; keep it short)
LIST = [
    # --- southern sky ---
    ('NGC 55', 'String of Pearls Galaxy', 'Bright edge-on starburst galaxy'),
    ('NGC 104', '47 Tucanae', 'Second-brightest globular; blazing core'),
    ('NGC 253', 'Sculptor Galaxy', 'Big dusty spiral; dust lanes resolve cleanly'),
    ('NGC 300', 'Sculptor Pinwheel', 'Face-on spiral, low surface brightness; give it 2 h+'),
    ('NGC 362', 'Tucana Globular', 'Bright globular beside the Small Magellanic Cloud'),
    ('NGC 1097', 'Fornax Spiral', 'Compact, but the bright core and bar show in 2 h+'),
    ('NGC 1232', 'Eridanus Spiral', 'Wide face-on spiral with many arms'),
    ('NGC 1261', 'Horologium Globular', 'Dense globular; cuts through moonlight'),
    ('NGC 1300', 'Eridanus Barred Spiral', 'Textbook barred spiral; small, needs dark sky'),
    ('NGC 1316', 'Fornax A', 'Bright dusty radio galaxy'),
    ('NGC 1365', 'Great Barred Spiral', 'Iconic southern barred spiral in Fornax'),
    ('NGC 1360', "Robin's Egg Nebula", 'Bright OIII shell, but small'),
    ('NGC 1535', "Cleopatra's Eye", 'Small bright blue planetary nebula'),
    ('NGC 1851', 'Columba Globular', 'Bright compact globular; handles moonlight'),
    ('NGC 2070', 'Tarantula Nebula', 'Brightest nebula in the Large Magellanic Cloud'),
    ('NGC 2467', 'Skull & Crossbones Nebula', 'Strong Hα/OIII; cuts through moonlight'),
    ('NGC 2516', 'Southern Beehive', 'Rich open cluster; cuts through moonlight'),
    ('NGC 2736', 'Pencil Nebula', 'Supernova shockwave in Vela'),
    ('NGC 2808', 'Carina Globular', 'Very dense, bright globular'),
    ('NGC 2997', 'Antlia Spiral', 'Large face-on spiral with knotty arms'),
    ('NGC 3132', 'Southern Ring Nebula', 'Bright planetary made famous by Webb'),
    ('NGC 3199', 'Banana Nebula', 'Bright Wolf-Rayet crescent bubble'),
    ('NGC 3372', 'Carina Nebula', 'Flagship southern emission nebula'),
    ('NGC 3532', 'Wishing Well Cluster', 'Huge, bright open cluster'),
    ('NGC 3576', 'Statue of Liberty Nebula', 'Frame it to include neighbour NGC 3603'),
    ('IC 2944', 'Running Chicken Nebula', 'Resolves dark Bok globules in dark sky'),
    ('IC 2602', 'Southern Pleiades', 'Bright blue cluster; fine in moonlight'),
    ('NGC 4038', 'Antennae Galaxies', 'Colliding pair; tiny, so the most challenging'),
    ('NGC 4372', 'Musca Globular', 'Loose globular beside the Dark Doodad'),
    ('NGC 4755', 'Jewel Box', 'Low gain keeps blue and orange stars crisp'),
    ('NGC 4945', 'Centaurus Edge-on Galaxy', 'Big dusty edge-on spiral'),
    ('NGC 5128', 'Centaurus A', 'Famous dusty active galaxy'),
    ('NGC 5139', 'Omega Centauri', 'Largest Milky Way globular; keep the core unclipped'),
    ('NGC 5189', 'Spiral Planetary Nebula', 'Twisted S-shaped planetary'),
    ('NGC 6188', 'Fighting Dragons of Ara', 'Rich Hα clouds with dark dragons'),
    ('NGC 6302', 'Bug Nebula', 'Bright bipolar planetary; small'),
    ('NGC 6334', "Cat's Paw Nebula", 'Bright Hα paw prints near the Milky Way core'),
    ('NGC 6357', 'War and Peace Nebula', 'Bright Hα next to the Cat\'s Paw'),
    ('NGC 6397', 'Ara Globular', 'One of the nearest globulars; big and loose'),
    ('NGC 6744', 'Peacock Galaxy', 'Large Milky Way look-alike spiral'),
    ('NGC 6752', 'Great Peacock Globular', 'Big bright globular'),
    ('NGC 7293', 'Helix Nebula', 'Large planetary; long OIII and Hα exposure pays'),
    ('NGC 7793', 'Sculptor Spiral', 'Flocculent spiral in the Sculptor group'),
    # --- equatorial and northern sky ---
    ('NGC 224', 'Andromeda Galaxy', 'The great spiral; a mosaic on small scopes'),
    ('NGC 598', 'Triangulum Galaxy', 'Face-on spiral with pink star-forming knots'),
    ('NGC 891', 'Silver Sliver Galaxy', 'Edge-on spiral with a dark dust lane'),
    ('NGC 1952', 'Crab Nebula', 'Supernova remnant; filaments show in narrowband'),
    ('NGC 1976', 'Orion Nebula', 'Brightest nebula in the sky; short subs keep the core'),
    ('NGC 2024', 'Flame Nebula', 'Frame with the Horsehead just south'),
    ('IC 434', 'Horsehead Nebula', 'Dark horse on a glowing Hα curtain'),
    ('NGC 2068', 'M78 reflection nebula', 'Bright blue reflection nebula; dark sky'),
    ('IC 2118', 'Witch Head Nebula', 'Faint reflection nebula; needs dark sky and hours'),
    ('NGC 1499', 'California Nebula', 'Long Hα cloud; a mosaic on small scopes'),
    ('IC 405', 'Flaming Star Nebula', 'Hα and blue reflection around a hot star'),
    ('IC 410', 'Tadpoles Nebula', 'Hα cloud with two tadpole tails'),
    ('IC 443', 'Jellyfish Nebula', 'Supernova arc beside Eta Geminorum'),
    ('NGC 2174', 'Monkey Head Nebula', 'Bright Hα nebula in Orion'),
    ('NGC 2237', 'Rosette Nebula', 'Big round Hα flower; cuts through moonlight'),
    ('NGC 2264', 'Cone & Christmas Tree', 'Cluster with Hα and the dark Cone'),
    ('NGC 2359', "Thor's Helmet", 'Wolf-Rayet bubble; strong OIII'),
    ('IC 2177', 'Seagull Nebula', 'Large Hα wings across Monoceros'),
    ('NGC 2392', 'Eskimo Nebula', 'Small bright planetary'),
    ('NGC 2403', 'Camelopardalis Spiral', 'Bright, close spiral with pink knots'),
    ('NGC 2903', 'Leo Barred Spiral', 'Bright barred spiral'),
    ('NGC 3031', "Bode's Galaxy", 'Bright grand spiral; frame with the Cigar Galaxy'),
    ('NGC 3034', 'Cigar Galaxy', 'Starburst galaxy with red Hα plumes'),
    ('NGC 3242', 'Ghost of Jupiter', 'Bright blue-green planetary'),
    ('NGC 3587', 'Owl Nebula', 'Round planetary with two dark eyes'),
    ('NGC 3627', 'Leo Triplet', 'Three bright galaxies in one frame'),
    ('NGC 4565', 'Needle Galaxy', 'Long thin edge-on spiral'),
    ('NGC 4594', 'Sombrero Galaxy', 'Bright edge-on with a sharp dust lane'),
    ('NGC 4631', 'Whale Galaxy', 'Edge-on spiral with the Hockey Stick nearby'),
    ('NGC 4826', 'Black Eye Galaxy', 'Bright galaxy with a dark dust eye'),
    ('NGC 4736', "Croc's Eye Galaxy", 'Bright ring galaxy'),
    ('NGC 4258', 'M106', 'Bright spiral with extra Hα arms'),
    ('NGC 4374', "Markarian's Chain", 'String of Virgo galaxies; frame M84 to M88'),
    ('NGC 5055', 'Sunflower Galaxy', 'Flocculent spiral'),
    ('NGC 5194', 'Whirlpool Galaxy', 'Interacting spiral; arms show in 2 h+'),
    ('NGC 5236', 'Southern Pinwheel Galaxy', 'Big bright barred spiral'),
    ('NGC 5457', 'Pinwheel Galaxy', 'Large face-on spiral; needs dark sky'),
    ('NGC 5272', 'M3', 'Bright globular; fine in moonlight'),
    ('NGC 5904', 'M5', 'Bright globular; fine in moonlight'),
    ('NGC 6121', 'M4', 'Close globular beside Antares'),
    ('NGC 6205', 'Hercules Globular', 'Great northern globular; fine in moonlight'),
    ('NGC 6341', 'M92', 'Bright compact globular'),
    ('NGC 6405', 'Butterfly Cluster', 'Bright open cluster near the Milky Way core'),
    ('NGC 6475', "Ptolemy's Cluster", 'Big bright open cluster'),
    ('NGC 6523', 'Lagoon Nebula', 'Big bright Hα nebula; frame it with the Trifid'),
    ('NGC 6514', 'Trifid Nebula', 'Red and blue nebula split by dark lanes'),
    ('NGC 6611', 'Eagle Nebula', 'Pillars of Creation; strong Hα'),
    ('NGC 6618', 'Omega Nebula', 'Bright swan-shaped Hα nebula'),
    ('NGC 6656', 'M22', 'Big bright globular'),
    ('NGC 6705', 'Wild Duck Cluster', 'Rich, dense open cluster'),
    ('NGC 6720', 'Ring Nebula', 'Small bright planetary'),
    ('NGC 6853', 'Dumbbell Nebula', 'Bright planetary; Hα and OIII lobes'),
    ('NGC 6888', 'Crescent Nebula', 'Wolf-Rayet shell; strong Hα and OIII'),
    ('NGC 6946', 'Fireworks Galaxy', 'Face-on spiral behind Milky Way dust'),
    ('NGC 6960', 'Western Veil', 'Supernova filaments of the Cygnus Loop'),
    ('NGC 6992', 'Eastern Veil', 'Bright supernova filaments'),
    ('NGC 7000', 'North America Nebula', 'Huge Hα cloud; a mosaic on small scopes'),
    ('IC 5070', 'Pelican Nebula', 'Hα pillars and fronts'),
    ('NGC 7023', 'Iris Nebula', 'Blue reflection nebula in dark dust; dark sky'),
    ('IC 5146', 'Cocoon Nebula', 'Small Hα and blue nebula at the end of a dark lane'),
    ('IC 1396', "Elephant's Trunk Nebula", 'Huge Hα region with a dark trunk'),
    ('NGC 7089', 'M2', 'Bright globular; fine in moonlight'),
    ('NGC 7078', 'Great Pegasus Cluster', 'Dense bright globular'),
    ('NGC 7331', 'Deer Lick Galaxy', 'Bright spiral with small companions'),
    ('NGC 7635', 'Bubble Nebula', 'Hα bubble; frame with M52'),
    ('NGC 7662', 'Blue Snowball', 'Small bright planetary'),
    ('NGC 281', 'Pacman Nebula', 'Bright Hα nebula with dark globules'),
    ('IC 1805', 'Heart Nebula', 'Large Hα heart; a mosaic on small scopes'),
    ('IC 1848', 'Soul Nebula', 'Large Hα region next to the Heart'),
    ('IC 63', 'Ghost of Cassiopeia', 'Faint Hα ghost lit by Gamma Cas'),
    ('NGC 869', 'Double Cluster', 'Two rich clusters side by side; fine in moonlight'),
    ('NGC 2632', 'Beehive Cluster', 'Big bright open cluster'),
    ('NGC 2682', 'M67', 'Old golden open cluster'),
    ('NGC 2168', 'M35', 'Rich cluster with NGC 2158 beside it'),
    ('NGC 1912', 'M38', 'Rich open cluster in Auriga'),
    ('NGC 2287', 'Little Beehive', 'Bright open cluster below Sirius'),
    ('NGC 2447', 'M93', 'Bright open cluster in Puppis'),
    ('NGC 1068', 'Cetus A', 'Bright active spiral'),
    ('NGC 628', 'Phantom Galaxy', 'Face-on spiral; needs dark sky'),
    ('NGC 246', 'Skull Nebula', 'Faint planetary with a skull face'),
    ('NGC 1904', 'Lepus Globular', 'Easy and bright, even in moonlight'),
    ('NGC 4590', 'Hydra Globular', 'Bright globular'),
    ('NGC 6822', "Barnard's Galaxy", 'Nearby dwarf with pink Hα knots'),
]
# Objects OpenNGC doesn't list: [RA deg, Dec deg, major arcmin, minor arcmin, type, mag]
EXTRA = {'M 45': ([56.75, 24.12, 110, 110, 'reflection nebula', 1.6], 'Pleiades', 'Blue reflection haze; needs dark sky'),
         'RCW 32': ([128.70, -40.60, 30, 30, 'emission nebula', 7.0], 'Gum 15', 'Large emission cloud with a bold dark lane')}
TYPES = {'G': 'galaxy', 'GPair': 'galaxy pair', 'GTrpl': 'galaxy group', 'GGroup': 'galaxy group', 'GCl': 'globular cluster',
         'OCl': 'open cluster', 'PN': 'planetary nebula', 'SNR': 'supernova remnant', 'HII': 'emission nebula', 'EmN': 'emission nebula',
         'RfN': 'reflection nebula', 'Neb': 'nebula', 'Cl+N': 'cluster with nebula', '*Ass': 'star cloud', 'DrkN': 'dark nebula'}
# Fixes where OpenNGC's size, type or magnitude doesn't suit imaging: desig -> (major', minor', type, mag); None keeps OpenNGC's
FIX = {
    'NGC 1851': (None, None, None, 7.1), 'NGC 2467': (25, 25, 'emission nebula', 7.1), 'NGC 2736': (None, None, None, 10.0),
    'NGC 2808': (None, None, None, 6.2), 'NGC 3199': (None, None, 'emission nebula', 9.0), 'NGC 3576': (25, 15, None, 8.0),
    'IC 2944': (60, 40, None, None), 'IC 2602': (None, None, None, 1.9), 'NGC 4755': (10, 10, None, 4.2),
    'NGC 6188': (40, 30, None, 8.0), 'NGC 6334': (35, 20, 'emission nebula', 8.0), 'NGC 6357': (50, 40, 'emission nebula', 8.0),
    'NGC 2024': (None, None, 'emission nebula', 7.0), 'IC 2118': (None, None, None, 9.0), 'IC 410': (None, None, 'emission nebula', 7.5),
    'NGC 2174': (None, None, 'emission nebula', 7.0), 'NGC 2237': (80, 60, 'emission nebula', 6.0), 'NGC 2359': (None, None, None, 9.0),
    'IC 2177': (None, None, 'emission nebula', 7.0), 'NGC 6611': (35, 28, 'emission nebula', None), 'NGC 6618': (20, 15, 'emission nebula', None),
    'NGC 6656': (None, None, None, 5.1), 'IC 1396': (170, 140, 'emission nebula', 3.5), 'NGC 7078': (None, None, None, 6.2),
    'NGC 7635': (None, None, None, 10.0), 'NGC 281': (None, None, None, 7.4), 'IC 63': (None, None, None, 11.0),
    'IC 434': (None, None, None, 7.0), 'IC 443': (None, None, None, 10.0), 'IC 405': (None, None, None, 6.0),
    'NGC 2168': (None, None, None, 5.3), 'IC 1805': (150, 150, 'emission nebula', None),
    'IC 1848': (150, 75, 'emission nebula', None), 'NGC 3132': (1.4, 1.0, None, None), 'NGC 3242': (1.3, 1.1, None, None),
    'NGC 869': (60, 30, None, None), 'NGC 1499': (None, None, 'emission nebula', None), 'NGC 1976': (None, None, 'emission nebula', None),
    'NGC 2068': (None, None, 'reflection nebula', None), 'NGC 6514': (None, None, 'emission nebula', None), 'NGC 6523': (None, None, 'emission nebula', None),
    'NGC 2264': (None, None, 'cluster with nebula', None), 'NGC 7023': (None, None, 'reflection nebula', None), 'IC 5146': (None, None, 'emission nebula', None),
}

def hms(s, hours):
    sg = -1 if s.strip().startswith('-') else 1
    p = [abs(float(x)) for x in s.strip().lstrip('+-').split(':')]
    v = p[0] + p[1] / 60 + p[2] / 3600
    return round(sg * v * (15 if hours else 1), 3)

def main(csv_path):
    rows = {r['Name']: r for r in csv.DictReader(open(csv_path, encoding='utf-8'), delimiter=';')}
    out = []
    for desig, nick, note in LIST:
        cat, num = desig.split()
        key = f'{cat}{int(num):04d}'
        r = rows[key]
        while r['Type'] == 'Dup':  # follow a duplicate entry to the main one
            r = rows['NGC' + r['NGC'].split(',')[0].zfill(4)] if r['NGC'] else rows['IC' + r['IC'].split(',')[0].zfill(4)]
        f = lambda k: float(r[k]) if r[k] else None
        maj = f('MajAx') or 10; mnr = f('MinAx') or maj
        typ = TYPES.get(r['Type'], 'nebula')
        mag = min([x for x in (f('V-Mag'), f('B-Mag')) if x is not None], default=None)
        fx = FIX.get(desig, (None,) * 4)
        maj, mnr = fx[0] or maj, fx[1] or (fx[0] or mnr)
        typ, mag = fx[2] or typ, fx[3] or mag
        m = r['M'].lstrip('0')
        ids = desig + (f'|M {m}' if m else '')
        out.append([ids, nick, hms(r['RA'], True), hms(r['Dec'], False), round(maj / 60, 3), round(mnr / 60, 3),
                    int(r['PosAng'] or 0), typ, mag, note])
    for desig, (d, nick, note) in EXTRA.items():
        out.append([desig, nick, d[0], d[1], round(d[2] / 60, 3), round(d[3] / 60, 3), 0, d[4], d[5], note])
    js = 'const SHOWPIECES = [\n' + ''.join('    ' + json.dumps(x, ensure_ascii=False) + ',\n' for x in out) + '  ];'
    sky = pathlib.Path(__file__).resolve().parent.parent / 'sky.js'
    src = sky.read_text(encoding='utf-8')
    src = re.sub(r'const SHOWPIECES = \[.*?\n  \];', lambda _: js, src, count=1, flags=re.S)
    sky.write_text(src, encoding='utf-8')
    print(len(out), 'showpieces written to', sky)

if __name__ == '__main__':
    main(sys.argv[1])
