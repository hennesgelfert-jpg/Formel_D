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

data = json.load(open(DATA_F, 'r', encoding='utf-8'))
full = json.load(open(FULL_F, 'r', encoding='utf-8'))

tracks = data.get('tracks', [])
track_map = {normalize(t['name']): t['id'] for t in tracks}

report = {t['id']:{ } for t in tracks}

# simple parseRawClassification
import math

def parse_raw(raw):
    if not raw: return []
    lines = [l.strip() for l in raw.splitlines() if l.strip()]
    si = None
    for idx,l in enumerate(lines):
        if re.match(r'^pos\b', l, re.I) or re.match(r'^\d+$', l):
            si = idx
            break
    if si is None: return []
    if re.match(r'^pos\b', lines[si], re.I): si+=1
    res=[]
    i=si
    while i < len(lines):
        if re.match(r'^fahrer$', lines[i], re.I): break
        if re.match(r'^[1-9][0-9]?$', lines[i]):
            pos = int(lines[i])
            driver = lines[i+1] if i+1 < len(lines) else ''
            team = lines[i+2] if i+2 < len(lines) else ''
            if re.search(r'[A-Za-zÄÖÜäöüß]', driver):
                res.append(driver)
            i += 3
        else:
            i+=1
    return res

for season in full.get('seasons',[]):
    y = season.get('year')
    for race in season.get('races',[]):
        raw = race.get('track') or ''
        # match id
        nr = normalize(raw)
        tid = track_map.get(nr)
        if not tid:
            # try token match
            rtoks = set(nr.split())
            best=None
            bestscore=0
            for t in tracks:
                tt = set(normalize(t['name']).split())
                inter = len(rtoks & tt)
                union = len(rtoks | tt) or 1
                j = inter/union
                if j>bestscore:
                    bestscore=j; best=t['id']
            if bestscore>0.35: tid=best
        if not tid: continue
        # count drivers: prefer classification driver names, else parse raw
        cls = race.get('classification') or []
        valid = sum(1 for e in cls if re.search(r'[A-Za-zÄÖÜäöüß]', str(e.get('driver',''))))
        if valid < 10:
            parsed = parse_raw(race.get('raw','') or '')
            if parsed:
                valid = len(parsed)
        report[tid][y] = report[tid].get(y,0) + valid

for tid in report:
    for y in sorted(report[tid].keys()):
        print(f'{tid},{y} -> {report[tid][y]}')
