import json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
DATA_F = ROOT / 'data.json'
FULL_F = ROOT / 'data_full.json'

def normalize(s):
    if not s: return ''
    s = str(s).lower()
    s = s.replace('ä','ae').replace('ö','oe').replace('ü','ue').replace('ß','ss')
    s = re.sub(r'[^a-z0-9\s]',' ', s)
    s = re.sub(r'\s+',' ', s).strip()
    return s

def tokens(s):
    return [t for t in normalize(s).split(' ') if t]

data = json.load(open(DATA_F, 'r', encoding='utf-8'))
full = json.load(open(FULL_F, 'r', encoding='utf-8'))

tracks = data.get('tracks', [])
track_map = {normalize(t['name']): t['id'] for t in tracks}

# prepare report dict
report = {}
for t in tracks:
    report[t['id']] = {}

# build function to match name
from collections import Counter

def match_track(raw):
    nr = normalize(raw)
    if nr in track_map: return track_map[nr]
    rtoks = set(tokens(raw))
    best = (0, None)
    for t in tracks:
        ttoks = set(tokens(t['name']))
        inter = len(rtoks & ttoks)
        union = len(rtoks | ttoks) or 1
        j = inter/union
        if j > best[0]: best = (j, t['id'])
    if best[0] >= 0.35: return best[1]
    # fallback substr
    for t in tracks:
        if normalize(t['name']).find(nr) != -1 or nr.find(normalize(t['name']))!=-1:
            return t['id']
    return None

for season in full.get('seasons',[]):
    y = season.get('year')
    for race in season.get('races',[]):
        raw = race.get('track') or race.get('track_name') or race.get('name')
        cid = match_track(raw)
        cls = race.get('classification') or []
        # count valid driver entries (driver contains letters)
        valid = 0
        for e in cls:
            d = str(e.get('driver',''))
            if re.search(r'[A-Za-zÄÖÜäöüß]', d): valid += 1
        if cid:
            report[cid][y] = report[cid].get(y,0) + valid
        else:
            report.setdefault('__unmatched__', []).append({'year':y,'track_raw':raw,'valid':valid,'total':len(cls)})

# print summary for tracks of interest
interesting = ['bilster-berg','bodensee-ring-konstanz-stadtkurs','breisgau-sprintkurs-freiburg','hockenheimring-kurzlayout','lausitzring','motorsport-arena-oschersleben','nordküsten-kurzstrecke-schleswig-holstein','norisring-n-rnberg-stadtkurs','n-rburgring-verk-rzt','sachsenring-finale','schleizer-dreieck','senftenberg-see-rundkurs','tempelhofer-feld-berlin-rundkurs']

print('Track id, year -> valid driver count')
for tid in interesting:
    if tid in report:
        for y,c in report[tid].items():
            print(f'{tid},{y} -> {c}')
    else:
        print(f'{tid} -> MISSING in data.json')

print('\nUnmatched raw tracks sample (first 20):')
for u in report.get('__unmatched__',[])[:20]:
    print(u)
