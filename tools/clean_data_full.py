#!/usr/bin/env python3
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
IN = ROOT / 'data_full.json'
OUT = ROOT / 'data_full.cleaned.json'
REPORT = ROOT / 'data_full_clean_report.txt'

time_re = re.compile(r'^\d+:\d{2}(?:\.\d+)?$')
num_re = re.compile(r'^\d+$')
name_re = re.compile(r'[A-Za-zÄÖÜäöüß]')

with IN.open('r', encoding='utf-8') as f:
    data = json.load(f)

issues = []
fixed_count = 0
removed_count = 0
swapped_count = 0

seasons = data.get('seasons', [])
for s_idx, season in enumerate(seasons):
    season_year = season.get('year')
    season_no = season.get('season_no')
    for r_idx, race in enumerate(season.get('races', [])):
        track = race.get('track') or race.get('track_name') or race.get('name') or ''
        cls = race.get('classification') or []
        new_cls = []
        for i, entry in enumerate(cls):
            driver = entry.get('driver', '')
            team = entry.get('team', '')
            driver_s = str(driver).strip() if driver is not None else ''
            team_s = str(team).strip() if team is not None else ''
            is_time_driver = bool(time_re.match(driver_s))
            is_time_team = bool(time_re.match(team_s))
            is_num_driver = bool(num_re.match(driver_s))
            is_num_team = bool(num_re.match(team_s))
            is_name_driver = bool(name_re.search(driver_s))
            is_name_team = bool(name_re.search(team_s))

            action = None
            repaired = None

            # Case: driver is a time or pure short number
            if is_time_driver or (is_num_driver and len(driver_s) <= 3 and not is_name_driver):
                # If team looks like a name, swap them
                if is_name_team and not is_time_team:
                    repaired = dict(entry)
                    repaired['driver'] = team_s
                    repaired['team'] = driver_s
                    new_cls.append(repaired)
                    action = 'swapped'
                    swapped_count += 1
                else:
                    # drop this entry
                    action = 'removed'
                    removed_count += 1
            else:
                # if driver looks fine but team is a time string, clear team
                if is_time_team and not is_name_team:
                    repaired = dict(entry)
                    repaired['team'] = ''
                    new_cls.append(repaired)
                    action = 'cleared_team'
                    fixed_count += 1
                else:
                    new_cls.append(entry)

            if action:
                issues.append({
                    'season_index': s_idx,
                    'season_no': season_no,
                    'season_year': season_year,
                    'race_index': r_idx,
                    'track': track,
                    'classification_index': i,
                    'original': entry,
                    'action': action,
                    'repaired': repaired,
                })

        # reindex positions sequentially
        for idx_p, e in enumerate(new_cls):
            try:
                e['position'] = idx_p + 1
            except Exception:
                e['position'] = idx_p + 1
        race['classification'] = new_cls

# write cleaned file
with OUT.open('w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

# write report
with REPORT.open('w', encoding='utf-8') as f:
    f.write('data_full.json cleanup report\n')
    f.write('\n')
    f.write(f'Total seasons scanned: {len(seasons)}\n')
    f.write(f'Total issues found: {len(issues)}\n')
    f.write(f'Swapped entries: {swapped_count}\n')
    f.write(f'Cleared team fields: {fixed_count}\n')
    f.write(f'Removed entries: {removed_count}\n')
    f.write('\nDetailed issues (first 500 shown):\n')
    for idx, it in enumerate(issues[:500]):
        f.write(f"[{idx+1}] season={it['season_year']} (no={it['season_no']}) race_index={it['race_index']} track='{it['track']}' class_idx={it['classification_index']} action={it['action']}\n")
        f.write('  original: ' + json.dumps(it['original'], ensure_ascii=False) + '\n')
        if it['repaired']:
            f.write('  repaired: ' + json.dumps(it['repaired'], ensure_ascii=False) + '\n')
        f.write('\n')

print('Done. Wrote', OUT, 'and', REPORT)
print('Summary:', len(seasons), 'seasons, issues=', len(issues), 'swapped=', swapped_count, 'cleared_team=', fixed_count, 'removed=', removed_count)
