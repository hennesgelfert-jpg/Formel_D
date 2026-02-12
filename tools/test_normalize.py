import re

def normalize_name(s):
    if not s:
        return ""
    result = s.lower()
    result = result.replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue')
    result = result.replace('Ä', 'ae').replace('Ö', 'oe').replace('Ü', 'ue')
    result = result.replace('ß', 'ss')
    result = re.sub(r'[^a-z0-9\s]', ' ', result)
    result = re.sub(r'\s+', ' ', result).strip()
    return result

# Test raw track names from data_full.json
raw_names = [
    "Nordküsten Kurzstrecke Schleswig Holstein",
    "Nordküsten–Kurzstrecke Schleswig-Holstein"
]

# Track name from data.json
track_name = "Schleswig Holstein Küstenkurs"
normalized_track = normalize_name(track_name)

print(f"Normalized track name: '{normalized_track}'")
print()

for raw in raw_names:
    normalized_raw = normalize_name(raw)
    print(f"Raw: '{raw}'")
    print(f"Normalized: '{normalized_raw}'")
    print(f"  Would Jaccard match succeed? Let's check tokens...")
    raw_tokens = set(normalized_raw.split())
    track_tokens = set(normalized_track.split())
    intersection = raw_tokens & track_tokens
    union = raw_tokens | track_tokens
    if union:
        jaccard = len(intersection) / len(union)
        print(f"  Raw tokens: {raw_tokens}")
        print(f"  Track tokens: {track_tokens}")
        print(f"  Intersection: {intersection}")
        print(f"  Jaccard: {len(intersection)}/{len(union)} = {jaccard:.2f}")
        print(f"  >= 0.3? {jaccard >= 0.3}")
    print()

# Test hardcoded map
print("Testing hardcoded map matching:")
hardmaps = {
    "nordkuesten kurzstrecke schleswig holstein": "nordküsten-kurzstrecke-schleswig-holstein",
    "nordkuesten schleswig holstein": "nordküsten-kurzstrecke-schleswig-holstein"
}

for test_name in [
    "Nordküsten Kurzstrecke Schleswig Holstein",
    "Nordküsten–Kurzstrecke Schleswig-Holstein"
]:
    normalized = normalize_name(test_name)
    if normalized in hardmaps:
        print(f"  '{normalized}' -> {hardmaps[normalized]}")
    else:
        print(f"  '{normalized}' -> NOT IN HARDMAP")
