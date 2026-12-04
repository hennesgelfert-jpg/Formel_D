// ===============================================================
//  FORMEL D – CONTINENTAL SPRINT LIGA
//  Kompletter Script: Routing, Tracks, Teams, Team-Detailseiten
// ===============================================================

const app = document.getElementById("app");
let DATA;
let DATA_FULL;
let DATA_FULL_ORIG = null;
let selectedYear = null;

// ---------------------------------------------------------------
// Normalisierung von Namen (wie bestehend)
// ---------------------------------------------------------------
function normalizeName(s) {
  return (s || "")
    .toString()
    .toLowerCase()
    .replace(/[ä]/g, "ae")
    .replace(/[ö]/g, "oe")
    .replace(/[ü]/g, "ue")
    .replace(/[Ä]/g, "ae")
    .replace(/[Ö]/g, "oe")
    .replace(/[Ü]/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------
// Time parsing utils (wie bestehend)
// ---------------------------------------------------------------
function parseTimeToSeconds(s) {
  if (!s) return null;
  const m = s
    .toString()
    .trim()
    .match(/^(\d+):(\d{2}(?:\.\d+)?)/);
  if (!m) return null;
  const minutes = parseInt(m[1], 10);
  const seconds = parseFloat(m[2]);
  return minutes * 60 + seconds;
}

// ---------------------------------------------------------------
// Seeds für stabile Fahrerwerte
// ---------------------------------------------------------------
function seedRandom(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return function () {
    h ^= h << 13;
    h >>>= 0;
    h ^= h >>> 17;
    h >>>= 0;
    h ^= h << 5;
    h >>>= 0;
    return (h >>> 0) / 0xffffffff;
  };
}

function rndBetween(rnd, min, max) {
  return Math.floor(rnd() * (max - min + 1)) + min;
}

function pick(rnd, arr) {
  return arr[Math.floor(rnd() * arr.length)];
}

// ---------------------------------------------------------------
// TEAMS — Laden
// ---------------------------------------------------------------
const TEAMS_URL = "teams.json";
const SEASON_2029_SOURCE_URL = "formel_d_saison4_komplett_v2.js";
let TEAMS = null;
const FALLBACK_TEAM_BY_SEASON_POINTS = {
  2026: { 150: "Audi WD-40 Racing" },
  2027: { 154: "Audi WD-40 Racing" },
  2028: { 115: "Audi WD-40 Racing" }
};

async function getTeams() {
  if (TEAMS) return TEAMS;
  const res = await fetch(TEAMS_URL);
  if (!res.ok) throw new Error("Konnte teams.json nicht laden");
  TEAMS = await res.json();
  return TEAMS;
}

function decodePossiblyBrokenText(value) {
  const text = (value || "").toString();
  if (!/[Ãâ]/.test(text)) return text;

  try {
    return decodeURIComponent(escape(text));
  } catch (_) {
    return text;
  }
}

function displayText(value) {
  return decodeNormalizedText(value);
}

function decodeNormalizedText(value) {
  const text = value == null ? "" : String(value);
  if (!/[\u00C3\u00E2]/.test(text)) return text;

  try {
    return decodeURIComponent(escape(text));
  } catch (_) {
    return text;
  }
}

function isPlaceholderTeamName(value) {
  const team = displayText(value).trim();
  if (!team) return true;
  if (/^\d+$/.test(team)) return true;

  const normalized = team.toLowerCase();
  return normalized === "racing" || normalized === "rennen";
}

function isMeaningfulTeamName(value) {
  const team = displayText(value).trim();
  return Boolean(team) && !isPlaceholderTeamName(team);
}

function getCleanStandingTeamName(teamName, seasonYear, points) {
  const team = displayText(teamName).trim();
  if (isMeaningfulTeamName(team)) return team;
  return FALLBACK_TEAM_BY_SEASON_POINTS[seasonYear]?.[Number(points)] || null;
}

function getTeamIdByName(teamName) {
  const teams = TEAMS?.teams || [];
  const target = normalizeName(displayText(teamName));
  const match = teams.find(team => normalizeName(displayText(team.name)) === target);
  return match?.id || null;
}

function getTeamLogoPathByName(teamName) {
  const teams = TEAMS?.teams || [];
  const target = normalizeName(displayText(teamName));
  const match = teams.find(team => normalizeName(displayText(team.name)) === target);
  return match?.logo ? resolveAssetPath(match.logo) : null;
}

function getTeamCarImage(teamName) {
  const normalized = normalizeName(displayText(teamName));
  const map = {
    "audi wd 40 racing": "Audi_WD40_Racing.png",
    "audi redline racing": "Audi_Redline_Racing.png",
    "adac racing team": "ADAC_Racing_Team.png",
    "dekra bmw motorsport": "Dekra_BMW.png",
    "dhl racing": "DHL_Racing.png",
    "liqui moly motorsport": "Liqui_Moly.png",
    "mercedes amg petronas": "Mercedes_AMG.png",
    "opel performance motorsport": "opel_performance.png",
    "porsche motorsport": "Porsch_Motorsports.png",
    "aral mini racing": "Aral_Mini.png"
  };

  const fileName = map[normalized];
  return fileName ? resolveAssetPath(`Car_Pics/${fileName}`) : null;
}

function renderTeamLink(teamName) {
  const label = displayText(teamName).trim() || "-";
  const id = getTeamIdByName(label);
  return id
    ? `<a class="team-link" href="#/team/${encodeURIComponent(id)}">${label}</a>`
    : label;
}

function getSeasonWinnerImage(year) {
  return resolveAssetPath(`winnerpics/${year}.png`);
}

function computeSeasonDriverTeams(season) {
  const counts = new Map();

  const registerTeam = (driverName, teamName) => {
    const driver = displayText(driverName).trim();
    const team = displayText(teamName).trim();
    if (!driver || !isMeaningfulTeamName(team)) return;

    if (!counts.has(driver)) counts.set(driver, new Map());
    const perTeam = counts.get(driver);
    perTeam.set(team, (perTeam.get(team) || 0) + 1);
  };

  for (const race of season?.races || []) {
    for (const row of race.classification || []) {
      registerTeam(row?.driver, row?.team);
    }

    for (const lap of race.fastest_laps || []) {
      registerTeam(lap?.driver, lap?.team);
    }
  }

  const resolved = {};
  counts.forEach((teams, driver) => {
    const bestTeam = Array.from(teams.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"))[0]?.[0];
    if (bestTeam) resolved[driver] = bestTeam;
  });

  return resolved;
}

function buildSeasonDriverStandings(season) {
  const driverTeams = computeSeasonDriverTeams(season);

  return (season?.standings?.drivers || []).map(row => {
    const driver = displayText(row?.driver).trim();
    return {
      position: Number(row?.position) || 0,
      driver,
      team: driverTeams[driver] || "-",
      points: Number(row?.points) || 0
    };
  });
}

function buildSeasonTeamStandings(season) {
  const cleaned = new Map();

  for (const row of season?.standings?.teams || []) {
    const team = getCleanStandingTeamName(row?.team, season?.year, row?.points);
    if (!team) continue;

    const points = Number(row?.points) || 0;
    const position = Number(row?.position) || 999;
    const current = cleaned.get(team);

    if (
      !current ||
      points > current.points ||
      (points === current.points && position < current.position)
    ) {
      cleaned.set(team, { team, points, position });
    }
  }

  const teamRows = Array.from(cleaned.values())
    .sort((a, b) => b.points - a.points || a.team.localeCompare(b.team, "de"))
    .map((row, index) => ({
      position: index + 1,
      team: row.team,
      points: row.points
    }));

  return teamRows;
}

async function loadJsonWithFallback(urls) {
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      return await res.json();
    } catch (_) {}
  }

  throw new Error(`Konnte keine der Dateien laden: ${urls.join(", ")}`);
}

async function loadTextWithFallback(urls) {
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      return await res.text();
    } catch (_) {}
  }

  throw new Error(`Konnte keine der Dateien laden: ${urls.join(", ")}`);
}

function buildSeasonStandingsFromRaces(races) {
  const driverTotals = new Map();
  const teamTotals = new Map();

  for (const race of races || []) {
    for (const row of race.classification || []) {
      const driver = (row.driver || "").trim();
      const team = (row.team || "").trim();
      const points = Number(row.points) || 0;

      if (driver) driverTotals.set(driver, (driverTotals.get(driver) || 0) + points);
      if (team) teamTotals.set(team, (teamTotals.get(team) || 0) + points);
    }
  }

  const drivers = Array.from(driverTotals.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"))
    .map(([driver, points], index) => ({
      position: index + 1,
      driver,
      points
    }));

  const teams = Array.from(teamTotals.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"))
    .map(([team, points], index) => ({
      position: index + 1,
      team,
      points
    }));

  return { drivers, teams };
}

function normalizeSeason2029Race(rawRace) {
  return {
    round: Number(rawRace?.rennen_nummer) || 0,
    track: rawRace?.strecke || "–",
    meta: {
      date: rawRace?.datum || "–",
      distance_laps: rawRace?.distanz_runden ?? null,
      base_lap_time_hint: rawRace?.basis_rundenzeit || null,
      weather: rawRace?.wetter || null,
      fastest_overall: rawRace?.schnellste_runde_gesamt
        ? {
            driver: rawRace.schnellste_runde_gesamt.fahrer || null,
            team: rawRace.schnellste_runde_gesamt.team || null,
            time: rawRace.schnellste_runde_gesamt.zeit || null
          }
        : null
    },
    classification: (rawRace?.ergebnisse || []).map(row => ({
      position: Number(row?.pos) || null,
      driver: row?.fahrer || null,
      team: row?.team || null,
      laps: row?.runden ?? null,
      total_time: row?.gesamtzeit || null,
      avg_lap: row?.durchschnittsrunde || null,
      best_lap: row?.bestzeit || null,
      pit_stops: row?.stopps ?? null,
      points: row?.punkte ?? 0,
      fl_point: row?.fastest_lap_marked ? 1 : 0,
      status: row?.status || null,
      start_position: row?.startplatz ?? null
    })),
    fastest_laps: (rawRace?.fahrer_schnellste_runden || []).map(row => ({
      driver: row?.fahrer || null,
      team: row?.team || null,
      time: row?.zeit || null
    }))
  };
}

function transformSeason2029Data(rawSeason) {
  const races = (rawSeason?.rennen || [])
    .map(normalizeSeason2029Race)
    .sort((a, b) => (a.round || 0) - (b.round || 0));

  const computedStandings = buildSeasonStandingsFromRaces(races);

  const teamStandings = (rawSeason?.teamwertung_gesamt || []).length
    ? rawSeason.teamwertung_gesamt
        .map(row => ({
          position: Number(row?.pos) || 0,
          team: row?.team || null,
          points: Number(row?.punkte) || 0
        }))
        .sort((a, b) => a.position - b.position || b.points - a.points)
    : computedStandings.teams;

  return {
    season_no: Number(rawSeason?.saison) || 4,
    season_name: `Saison ${Number(rawSeason?.saison) || 4}`,
    year: Number(rawSeason?.jahr) || 2029,
    description: rawSeason?.beschreibung || rawSeason?.description || "",
    races,
    standings: {
      drivers: computedStandings.drivers,
      teams: teamStandings
    }
  };
}

async function loadSeason2029() {
  const text = await loadTextWithFallback([SEASON_2029_SOURCE_URL]);
  const start = text.indexOf("{");
  const end = text.lastIndexOf("};");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Konnte Saison-2029-Daten nicht parsen");
  }

  const objectText = text.slice(start, end + 1);
  const rawSeason = JSON.parse(objectText);
  return transformSeason2029Data(rawSeason);
}

function mergeSeasonIntoBaseData(season) {
  if (!season?.year) return;

  const seasonDescription = (DATA?.seasons || []).find(item => Number(item.year) === Number(season.year))?.description;
  if (seasonDescription) {
    season.description = seasonDescription;
  }

  if (DATA?.seasons) {
    const exists = DATA.seasons.some(item => Number(item.year) === Number(season.year));
    if (!exists) {
      DATA.seasons.push({
        id: `s${season.season_no || DATA.seasons.length + 1}`,
        year: Number(season.year),
        description: seasonDescription || ""
      });
      DATA.seasons.sort((a, b) => Number(a.year) - Number(b.year));
    }
  }

  if (DATA_FULL?.seasons) {
    DATA_FULL.seasons = DATA_FULL.seasons
      .filter(item => Number(item.year) !== Number(season.year))
      .concat(season)
      .sort((a, b) => Number(a.year) - Number(b.year));
  }
}

// === Team & Fahrer: Siege und Podiums pro Saison auswerten ===
function computeTeamDriverStats(teamName) {
  const norm = s => (s || '')
    .toString()
    .normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  const target = norm(teamName);
  const seasons = (DATA_FULL?.seasons || DATA?.seasons || []).map(s => s.year);
  const allSeasons = Array.from(new Set(seasons)).sort();

  const team = { winsBySeason: {}, podiumsBySeason: {}, totalWins: 0, totalPodiums: 0 };
  const drivers = new Map(); // name -> { winsBySeason, podiumsBySeason, totalWins, totalPodiums }

  const ensure = (map, name) => {
    if (!map.has(name)) {
      map.set(name, {
        driver: name,
        winsBySeason: {}, podiumsBySeason: {},
        totalWins: 0, totalPodiums: 0
      });
    }
    return map.get(name);
  };

  // --- Primär: vollständige Klassifikation aus data_full.json
  if (DATA_FULL?.seasons) {
    for (const season of DATA_FULL.seasons) {
      const year = season.year;
      for (const race of season.races || []) {
        for (const row of race.classification || []) {
          if (!row || norm(row.team) !== target) continue;

          const drv = (row.driver || '').trim();
          const pos = Number(row.position);
          if (!drv || !pos) continue;

          // Podium
          if (pos <= 3) {
            team.podiumsBySeason[year] = (team.podiumsBySeason[year] || 0) + 1;
            team.totalPodiums += 1;

            const ds = ensure(drivers, drv);
            ds.podiumsBySeason[year] = (ds.podiumsBySeason[year] || 0) + 1;
            ds.totalPodiums += 1;
          }
          // Sieg
          if (pos === 1) {
            team.winsBySeason[year] = (team.winsBySeason[year] || 0) + 1;
            team.totalWins += 1;

            const ds = ensure(drivers, drv);
            ds.winsBySeason[year] = (ds.winsBySeason[year] || 0) + 1;
            ds.totalWins += 1;
          }
        }
      }
    }
  }
  // --- Fallback: data.json (nur letzte 3 Sieger pro Strecke; keine Podiums verfügbar)
  else if (DATA?.tracks) {
    for (const tr of DATA.tracks) {
      for (const w of tr.winners_last3 || []) {
        if (norm(w.team) !== target) continue;
        const year = w.season;
        const drv = (w.driver || '').trim();

        team.winsBySeason[year] = (team.winsBySeason[year] || 0) + 1;
        team.totalWins += 1;

        const ds = ensure(drivers, drv);
        ds.winsBySeason[year] = (ds.winsBySeason[year] || 0) + 1;
        ds.totalWins += 1;
      }
    }
  }

  // Alle fehlenden Saisons mit 0 auffüllen (saubere Tabellen)
  const padSeasons = obj => { for (const y of allSeasons) obj[y] = obj[y] || 0; };
  padSeasons(team.winsBySeason); padSeasons(team.podiumsBySeason);
  for (const ds of drivers.values()) {
    padSeasons(ds.winsBySeason);
    padSeasons(ds.podiumsBySeason);
  }

  const driverList = Array.from(drivers.values())
    .sort((a,b) => b.totalWins - a.totalWins || b.totalPodiums - a.totalPodiums || a.driver.localeCompare(b.driver,'de'));

  return { seasons: allSeasons, team, drivers: driverList };
}

// === Strecken mit Podiums für ein Team ===
function computeTeamPodiumTracks(teamName) {
  const norm = s => (s || '')
    .toString()
    .normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  const target = norm(teamName);
  const podiumTracks = new Set();

  // --- Primär: vollständige Klassifikation aus data_full.json
  if (DATA_FULL?.seasons) {
    for (const season of DATA_FULL.seasons) {
      for (const race of season.races || []) {
        const trackName = race.track;
        for (const row of race.classification || []) {
          if (!row || norm(row.team) !== target) continue;
          const pos = Number(row.position);
          if (pos && pos <= 3) {
            podiumTracks.add(trackName);
          }
        }
      }
    }
  }

  return Array.from(podiumTracks).sort();
}

// === Hilfsfunktion: Bild-Name für Strecke ===
function getTrackImage(trackName) {
  const trackImageMap = {
    "Nürburgring (verkürzt)": "nürburgring-verkürzt.jpg",
    "Hockenheimring (Kurzlayout)": "hockenheimring-kurzlayout.jpg",
    "Lausitzring": "lausitzring.jpg",
    "Norisring – Nürnberg (Stadtkurs)": "norisring-nürnberg-stadtkurs.jpg",
    "Schleizer Dreieck": "schleizer-dreieck.jpg",
    "Motorsport Arena Oschersleben": "motorsport-arena-oschersleben.jpg",
    "Bilster Berg": "bilster-berg.jpg",
    "Tempelhofer Feld – Berlin Rundkurs": "tempelhofkurs-berlin.jpg",
    "Nordküsten Kurzstrecke Schleswig Holstein": "schleswig-holstein-küstenkurs.jpg",
    "Breisgau Sprintkurs Freiburg": "breisgau-sprintkurs.jpg",
    "Senftenberg See Rundkurs": "senftenberg-seerundkurs.jpg",
    "Senftenberg–See–Rundkurs": "senftenberg-seerundkurs.jpg",
    "Bodensee Ring Konstanz (Stadtkurs)": "stadtkurs-konstanz.jpg",
    "Sachsenring (Finale)": "sachsenring.jpg",
    "Breisgau–Sprintkurs Freiburg": "breisgau-sprintkurs.jpg",
    "Bodensee–Ring Konstanz (Stadtkurs)": "stadtkurs-konstanz.jpg",
    "Nordküsten–Kurzstrecke Schleswig-Holstein": "schleswig-holstein-küstenkurs.jpg"
  };

  if (trackImageMap[trackName]) {
    return `images/${trackImageMap[trackName]}`;
  }

  // Fallback: Normalisierung
  const norm = (s) => (s || '')
    .toString()
    .normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[ä]/g, "ae")
    .replace(/[ö]/g, "oe")
    .replace(/[ü]/g, "ue")
    .replace(/[ß]/g, "ss")
    .replace(/[^a-z0-9]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const base = norm(trackName);
  return `images/${base}.jpg`;
}

function resolveAssetPath(path) {
  if (!path) return path;
  return path.startsWith("/") ? path.slice(1) : path;
}

// === Fahrer-Historie pro Team: wer fuhr wann (inkl. Stints) ===
function computeTeamTenures(teamName) {
  const norm = s => (s || '')
    .toString()
    .normalize('NFD').replace(/\p{Diacritic}/gu, '') // Umlaute/Diakritika
    .toLowerCase().replace(/\s+/g, ' ').trim();

  const target = norm(teamName);
  const perDriverYears = new Map(); // driver -> Set(years)

  // Jahre-Liste aus FULL ableiten (für "aktueller Kader")
  let allYears = [];
  if (DATA_FULL?.seasons) {
    allYears = DATA_FULL.seasons.map(s => s.year);
  }

  // --- Primär: vollständige Klassifikation (data_full.json)
  if (DATA_FULL?.seasons) {
    for (const season of DATA_FULL.seasons) {
      const year = season.year;
      for (const race of season.races || []) {
        for (const row of race.classification || []) {
          if (!row) continue;
          if (norm(row.team) !== target) continue;
          const drv = (row.driver || '').trim();
          if (!drv) continue;
          if (!perDriverYears.has(drv)) perDriverYears.set(drv, new Set());
          perDriverYears.get(drv).add(year);
        }
      }
    }
  }
  // --- Fallback: data.json (nur Sieger; wenn FULL fehlt)
  else if (DATA?.tracks) {
    for (const tr of DATA.tracks) {
      for (const w of tr.winners_last3 || []) {
        if (norm(w.team) !== target) continue;
        const drv = (w.driver || '').trim();
        if (!perDriverYears.has(drv)) perDriverYears.set(drv, new Set());
        perDriverYears.get(drv).add(w.season);
        allYears.push(w.season);
      }
    }
  }

  // letztes verfügbares Jahr bestimmen (für "aktuellen Kader")
  const uniqueYears = Array.from(new Set(allYears)).sort((a,b)=>a-b);
  const latestYear = uniqueYears.length ? uniqueYears[uniqueYears.length - 1] : null;

  // Sets -> sortierte Arrays und in Stints (zusammenhängende Jahre) gruppieren
  const all = [];
  perDriverYears.forEach((set, drv) => {
    const ys = Array.from(set).sort((a,b)=>a-b);
    const stints = [];
    let start = null, prev = null;
    for (const y of ys) {
      if (start === null) { start = y; prev = y; continue; }
      if (y === prev + 1) { prev = y; continue; }
      stints.push({ from: start, to: prev });
      start = y; prev = y;
    }
    if (start !== null) stints.push({ from: start, to: prev });

    all.push({
      driver: drv,
      seasons: ys,
      stints,
      from: stints[0]?.from ?? ys[0] ?? null,
      to: stints[stints.length - 1]?.to ?? ys[ys.length - 1] ?? null
    });
  });

  // aktueller Kader = Fahrer, die im neuesten Jahr für das Team fuhren
  const current = latestYear
    ? all.filter(d => d.seasons.includes(latestYear)).map(d => d.driver)
    : [];

  // Sortierung: jüngste Zugehörigkeit zuerst, dann Name
  all.sort((a,b) => (b.to - a.to) || a.driver.localeCompare(b.driver, 'de'));

  return { latestYear, current: current.sort((a,b)=>a.localeCompare(b,'de')), all };
}


// === ECHTE Siege aus den Daten zählen (Team + Fahrer) ===
function computeTeamAndDriverWins(teamName) {
  // robuste Normalisierung für Team-/Fahrernamen
  const norm = s => (s || '')
    .toString()
    .normalize('NFD')                 // Umlaute trennen
    .replace(/\p{Diacritic}/gu, '')   // Diakritika entfernen
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  const target = norm(teamName);
  const byDriver = new Map();
  let teamWins = 0;

  // 1) Primär: data_full.json
  if (DATA_FULL && Array.isArray(DATA_FULL.seasons)) {
    for (const season of DATA_FULL.seasons) {
      for (const race of season.races || []) {
        const rows = race.classification || [];
        const win = rows.find(r => Number(r.position) === 1);
        if (win && norm(win.team) === target) {
          teamWins += 1;
          const drv = (win.driver || '').trim();
          byDriver.set(drv, (byDriver.get(drv) || 0) + 1);
        }
      }
    }
  }
  // 2) Fallback: data.json (letzte 3 Sieger pro Strecke)
  else if (DATA && Array.isArray(DATA.tracks)) {
    for (const tr of DATA.tracks) {
      for (const w of tr.winners_last3 || []) {
        if (norm(w.team) === target) {
          teamWins += 1;
          const drv = (w.driver || '').trim();
          byDriver.set(drv, (byDriver.get(drv) || 0) + 1);
        }
      }
    }
  }

  const drivers = Array.from(byDriver.entries())
    .map(([driver, wins]) => ({ driver, wins }))
    .sort((a, b) => b.wins - a.wins || a.driver.localeCompare(b.driver, 'de'));

  return { teamWins, drivers };
}

// ---------------------------------------------------------------
// Fahrerprofile pro Team erzeugen oder laden
// ---------------------------------------------------------------
function getOrCreateTeamProfile(team, seasons) {
  const key = `team_profile_${team.id}`;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved);
  } catch (_) {}

  const rnd = seedRandom(team.id);
  const FIRST = [
    "Luca",
    "Hennes",
    "Kenny",
    "Alexander",
    "Nico",
    "Charlie",
    "Ronny",
    "Thomas",
    "Max",
    "Pierre",
  ];
  const LAST = [
    "Kleeberg",
    "Gelfert",
    "Beier",
    "Wagler",
    "Löckle",
    "Rongus",
    "Gobilod",
    "Mustermann",
    "Gäsly",
    "Rookie",
  ];

  const drivers = Array.from({ length: 2 }).map((_, i) => {
    const name = `${pick(rnd, FIRST)} ${pick(rnd, LAST)}`;
    const cr = rndBetween(rnd, 68, 98);
    const sr = rndBetween(rnd, 70, 99);
    const perSeason = {};
    for (const s of seasons) {
      perSeason[s.year] = rndBetween(rnd, 0, 18);
    }
    return { id: `${team.id}-drv${i + 1}`, name, cr, sr, perSeason, wins: 0 };
  });

  const profile = { teamId: team.id, drivers };
  try {
    localStorage.setItem(key, JSON.stringify(profile));
  } catch (_) {}
  return profile;
}

// ---------------------------------------------------------------
// Team-Statistiken aus data.json Winners_last3
// ---------------------------------------------------------------
function computeTeamSeasonStats(teamName) {
  const bySeason = {};
  for (const s of DATA.seasons || []) {
    bySeason[s.year] = { wins: 0, points: 0 };
  }

  for (const trk of DATA.tracks || []) {
    for (const w of trk.winners_last3 || []) {
      if (w.team && w.team === teamName && bySeason[w.season]) {
        bySeason[w.season].wins += 1;
        bySeason[w.season].points += 25;
      }
    }
  }

  let totalWins = 0;
  let totalPoints = 0;
  for (const y of Object.keys(bySeason)) {
    totalWins += bySeason[y].wins;
    totalPoints += bySeason[y].points;
  }

  return { bySeason, totalWins, totalPoints };
}

// ---------------------------------------------------------------
// TRACK GALLERY — bestehend
// ---------------------------------------------------------------
function trackCard(t) {
  const last = t.winners_last3?.[0];
  const lastTxt = last ? `${last.driver} (${last.season})` : "–";
    const img = `<img class="thumb" src="${resolveAssetPath(t.image)}" alt="${t.name}"
      onerror="this.src='https://picsum.photos/seed/${t.id}/640/360'">`;

  return `
    <article class="card" onclick="location.hash='#/track/${t.id}'">
      ${img}
      <div class="card-body">
        <h2>${t.name}</h2>
        <p><span class="small">Letzter Sieger: ${lastTxt}</span></p>
      </div>
    </article>
  `;
}

// === Track-Name zu ID auflösen (mit explizitem Mapping) ===
function getTrackIdByName(trackName) {
  if (!trackName || !DATA?.tracks) return null;
  
  // Explizite Mapping-Tabelle für alle Namensvarianten in data_full.json -> data.json IDs
  const trackNameToId = {
    "Bilster Berg": "bilster-berg",
    "Bodensee Ring Konstanz (Stadtkurs)": "bodensee-ring-konstanz-stadtkurs",
    "Bodensee–Ring Konstanz (Stadtkurs)": "bodensee-ring-konstanz-stadtkurs",
    "Breisgau Sprintkurs Freiburg": "breisgau-sprintkurs-freiburg",
    "Breisgau–Sprintkurs Freiburg": "breisgau-sprintkurs-freiburg",
    "Hockenheimring (Kurzlayout)": "hockenheimring-kurzlayout",
    "Lausitzring": "lausitzring",
    "Motorsport Arena Oschersleben": "motorsport-arena-oschersleben",
    "Nordküsten Kurzstrecke Schleswig Holstein": "nordküsten-kurzstrecke-schleswig-holstein",
    "Nordküsten–Kurzstrecke Schleswig-Holstein": "nordküsten-kurzstrecke-schleswig-holstein",
    "Norisring – Nürnberg (Stadtkurs)": "norisring-n-rnberg-stadtkurs",
    "Nürburgring (verkürzt)": "n-rburgring-verk-rzt",
    "Sachsenring (Finale)": "sachsenring",
    "Schleizer Dreieck": "schleizer-dreieck",
    "Senftenberg See Rundkurs": "senftenberg-see-rundkurs",
    "Senftenberg–See–Rundkurs": "senftenberg-see-rundkurs",
    "Tempelhofer Feld – Berlin Rundkurs": "tempelhofer-feld-berlin-rundkurs"
  };
  
  const normalizedTrackName = normalizeName(trackName);
  
  // Direkt aus Mapping-Tabelle
  if (trackNameToId[trackName]) {
    return trackNameToId[trackName];
  }
  
  // Fallback: suche nach normalisiertem Namen in DATA.tracks
  const track = DATA.tracks.find(t => normalizeName(t.name || '') === normalizedTrackName);
  if (track?.id) return track.id;
  
  return null;
}

// === Rennstrecken für eine bestimmte Saison (sortiert nach Round) ===
function raceCardForSeason(race, raceIndex) {
  const trackName = race.track || "–";
  const trackId = getTrackIdByName(trackName) || normalizeName(trackName);
  const round = race.round || (raceIndex + 1);
  const displayDate = formatRaceDate(race.meta?.date);
  const date = getWeekendRange(race.meta?.date) || "–";
  const firstPlace = race.classification?.[0];
  const winner = firstPlace?.driver || "–";
  const winnerTeam = firstPlace?.team || "–";
  
  // Bild für die Strecke
  const img = `<img class="thumb" src="${getTrackImage(trackName)}" alt="${trackName}"
     onerror="this.src='https://picsum.photos/seed/${normalizeName(trackName)}/640/360'">`;

  return `
    <article class="card" onclick="location.hash='#/track/${trackId}'">
      <div class="race-round-badge">${round}. Rennen</div>
      ${img}
      <div class="card-body">
        <h2>${trackName}</h2>
        <p><span class="small race-date">${displayDate || date}</span></p>
        <p><span class="small">Sieger: ${winner} (${winnerTeam})</span></p>
      </div>
    </article>
  `;
}

// === Letzte 4 Rennen für eine Saison (für News-Sektion) ===
function getLatestRaces(year) {
  if (!DATA_FULL?.seasons) return [];
  const season = DATA_FULL.seasons.find(s => s.year === year);
  if (!season || !season.races) return [];
  
  // Nimm die letzten 4 Rennen
  const races = season.races.slice(-4).reverse();
  return races.map(race => {
    const firstPlace = race.classification?.[0];
    const secondPlace = race.classification?.[1];
    const thirdPlace = race.classification?.[2];
    return {
      track: race.track,
      date: race.meta?.date || "–",
      winner: firstPlace?.driver || "–",
      winnerTeam: firstPlace?.team || "–",
      second: secondPlace?.driver || "–",
      third: thirdPlace?.driver || "–"
    };
  });
}

// === Hilfsfunktion: Bundesland für Strecke ermitteln ===
function formatRaceDate(dateStr) {
  if (!dateStr) return dateStr || "â€“";

  const numericRange = dateStr.match(/(\d{1,2})\.(\d{1,2})\.(\d{4}).*?(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (numericRange) {
    const startDate = new Date(
      Number(numericRange[3]),
      Number(numericRange[2]) - 1,
      Number(numericRange[1])
    );
    const endDate = new Date(
      Number(numericRange[6]),
      Number(numericRange[5]) - 1,
      Number(numericRange[4])
    );

    const monthDisplay = (d) => d.toLocaleString("de-DE", { month: "long" });
    return `${startDate.getDate()}. ${monthDisplay(startDate)} bis ${endDate.getDate()}. ${monthDisplay(endDate)} ${endDate.getFullYear()}`;
    /*
    if (startDate.getMonth() === endDate.getMonth()) {
      return `${startDate.getDate()}.â€“${endDate.getDate()}. ${monthDisplay(startDate)} ${startDate.getFullYear()}`;
    }
    return `${startDate.getDate()}. ${monthDisplay(startDate)} â€“ ${endDate.getDate()}. ${monthDisplay(endDate)} ${startDate.getFullYear()}`;
  }

    */
  }
  return getWeekendRange(dateStr);
}

function getStateForTrack(trackName) {
  const s = (trackName || '').toLowerCase();
  if (s.includes('berlin') || s.includes('tempelhof')) return 'Berlin';
  if (s.includes('lausitz') || s.includes('senftenberg')) return 'Brandenburg';
  if (s.includes('breisgau') || s.includes('freiburg') || s.includes('konstanz') || s.includes('bodensee')) return 'Baden‑Württemberg';
  if (s.includes('hockenheim')) return 'Baden‑Württemberg';
  if (s.includes('nürburgring') || s.includes('nurburgring') || s.includes('n-rburgring')) return 'Rheinland‑Pfalz';
  if (s.includes('norisring') || s.includes('nürnberg') || s.includes('nurnberg')) return 'Bayern';
  if (s.includes('bilster')) return 'Nordrhein‑Westfalen';
  if (s.includes('oschersleben')) return 'Sachsen‑Anhalt';
  if (s.includes('sachsenring')) return 'Sachsen';
  // Schleizer Dreieck -> Thüringen
  if (s.includes('schleiz') || s.includes('schleizer')) return 'Thüringen';
  // Nord-/Nordküsten‑Rundkurs -> Schleswig-Holstein
  if (s.includes('nord') || s.includes('nordküsten') || s.includes('schleswig')) return 'Schleswig-Holstein';
  return trackName || 'Deutschland';
}

// === Helfer: Datum auf ganzes Wochenende erweitern ===
function getWeekendRange(dateStr) {
  if (!dateStr) return dateStr || '–';
  // Versuche ersten Tag, Monat und Jahr zu extrahieren
  const m = dateStr.match(/(\d{1,2}).*?([A-Za-zÄÖÜäöüß]+)\s+(\d{4})/);
  if (!m) return dateStr;
  const startDay = parseInt(m[1], 10);
  const monthName = m[2];
  const year = parseInt(m[3], 10);

  const months = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
    januar:0, februar:1, märz:2, maerz:2, april:3, mai:4, juni:5, juli:6, august:7, september:8, oktober:9, november:10, dezember:11,
    march:2, april:3, may:4, june:5, july:6
  };

  const key = monthName.toLowerCase().slice(0,3);
  const monthIdx = months[key] !== undefined ? months[key] : months[monthName.toLowerCase()] || 0;

  const startDate = new Date(year, monthIdx, startDay);
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 2);

  const monthDisplay = (d) => d.toLocaleString('de-DE', { month: 'long' });
  return `${startDate.getDate()}. ${monthDisplay(startDate)} bis ${endDate.getDate()}. ${monthDisplay(endDate)} ${endDate.getFullYear()}`;
  /*
  if (startDate.getMonth() === endDate.getMonth()) {
    return `${startDate.getDate()}.–${endDate.getDate()}. ${monthDisplay(startDate)} ${startDate.getFullYear()}`;
  }
  return `${startDate.getDate()}. ${monthDisplay(startDate)} – ${endDate.getDate()}. ${monthDisplay(endDate)} ${startDate.getFullYear()}`;
}

// === Helfer: Farbe für Trophäe pro Strecke ===
*/
}
function getTrophyColor(trackName) {
  const palette = ['#FFD700','#C0C0C0','#CD7F32','#d32f2f','#0066cc','#003366','#6B0033','#00D4FF','#004D00'];
  if (!trackName) return palette[0];
  let h = 0;
  for (let i=0;i<trackName.length;i++) h = (h*31 + trackName.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

// === Helfer: kleines animiertes Trophäen-SVG (inline) ===
function trophySVG(color) {
  return `
    <span class="news-trophy" style="--trophy-color:${color}">
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M8 2h8v2a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V2z" fill="var(--trophy-color)" />
        <path d="M6 6v2a4 4 0 0 0 4 4h4a4 4 0 0 0 4-4V6" stroke="#111" stroke-opacity="0.12" />
        <rect x="8" y="14" width="8" height="2" rx="1" fill="#222" opacity="0.6" />
      </svg>
    </span>
  `;
}

// === Erzeuge kurzen, spannenden Rennbericht für Newsfeed ===
function generateRaceReport(race) {
  const track = race.track || "unbekannter Strecke";
  const winner = race.winner || "ein Fahrer";
  const second = race.second || "ein Konkurrent";
  const third = race.third || "ein weiterer Fahrer";

  // Zufallsgenerator mit fester Seed für Konsistenz über Seitenladevorgänge
  function seededRandom(seed) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return function () {
      h ^= h << 13;
      h >>>= 0;
      h ^= h >>> 17;
      h >>>= 0;
      h ^= h << 5;
      h >>>= 0;
      return (h >>> 0) / 0xffffffff;
    };
  }
  const rnd = seededRandom(track + winner);

  const startPos = Math.floor(rnd() * 7) + 2; // 2–8

  // Templates für Variation
  const templates = [
    `Nach chaotischem Start auf der ${track} kämpfte sich ${winner} von Platz ${startPos} nach vorne und überholte ${second} in der letzten Runde.`,
    `${winner} dominierte das Feld am ${track} und lieferte sich ein spannendes Duell mit ${second}, bevor er sich vorn behauptete.`,
    `Am ${track} gab es ein dramatisches Finish: ${winner} setzte in Kurve 12 zum Überholmanöver gegen ${second} an und sicherte sich so den Sieg.`,
    `Trotz Startposition ${startPos} auf der ${track} arbeitete sich ${winner} Runde um Runde nach vorn und ließ ${second} und ${third} hinter sich.`,
    `Ein technisches Problem kostete ${winner} Zeit, doch auf der ${track} bewies er Kampfgeist und eroberte in einem spektakulären Schlussspurt den ersten Platz.`
  ];

  let report;
  // Sonderfall für namentlich genannten Fahrer
  if (winner.toLowerCase().includes("hennes gelfert")) {
    report = `Hennes Gelfert startete das Rennen auf dem ${track} überraschend nur von Platz ${startPos}, kämpfte sich aber unaufhaltsam an die Spitze zurück und gewann schließlich.`;
  } else {
    report = templates[Math.floor(rnd() * templates.length)];
  }

  return report + " Ein Rennen, das noch lange in Erinnerung bleibt!";
}
function renderGallery() {
  document.getElementById("title").textContent = "Strecken";
  
  // Setze Farbe auf Standard British Racing Green zurück
  document.documentElement.style.setProperty('--team-color', '#004225');
  
  // Wenn selectedYear gesetzt ist, zeige Rennen aus dieser Saison
  let cardsHTML = "";
  if (selectedYear && DATA_FULL?.seasons) {
    const season = DATA_FULL.seasons.find(s => s.year === selectedYear);
    if (season && season.races && season.races.length > 0) {
      // Sortiere Races nach round
      const sortedRaces = [...season.races].sort((a, b) => (a.round || 0) - (b.round || 0));
      cardsHTML = sortedRaces.map((race, idx) => raceCardForSeason(race, idx)).join("");
    } else if (DATA?.tracks) {
      // Fallback auf statische Tracks, falls Saison nicht in DATA_FULL vorhanden ist
      cardsHTML = DATA.tracks.map(trackCard).join("");
    }
  } else if (DATA?.tracks) {
    // Fallback auf statische Tracks, wenn selectedYear nicht gesetzt ist
    cardsHTML = DATA.tracks.map(trackCard).join("");
  }

  app.innerHTML = `<section class="grid">${cardsHTML}</section>`;
}

// ---------------------------------------------------------------
// TEAMS — Übersicht
// ---------------------------------------------------------------
async function renderTeams() {
  const data = await getTeams();
  document.getElementById("title").textContent = "Teams";
  
  // Setze Farbe auf Standard British Racing Green zurück
  document.documentElement.style.setProperty('--team-color', '#004225');

  const cards = (data.teams || [])
    .map(
      (t) => `
    <article class="card team-card" onclick="location.hash='#/team/${t.id}'">
      <div class="team-card-body">
        <img class="team-logo" src="${resolveAssetPath(t.logo)}" alt="${t.name}"
             onerror="this.src='https://picsum.photos/seed/${t.id}/160/160'">
        <h2>${t.name}</h2>
      </div>
    </article>
  `,
    )
    .join("");

  app.innerHTML = `<section class="grid grid-teams">${cards}</section>`;
}

async function renderSeason(year) {
  const seasonYear = Number(year);
  const season = DATA_FULL?.seasons?.find(s => Number(s.year) === seasonYear);

  if (!season) {
    app.innerHTML = `<p style="padding:18px">Saison nicht gefunden.</p>`;
    return;
  }

  try {
    await getTeams();
  } catch (_) {}

  document.getElementById("title").textContent = `Saison ${seasonYear}`;
  document.documentElement.style.setProperty("--team-color", "#004225");

  selectedYear = seasonYear;
  const sel = document.getElementById("Saison");
  if (sel) sel.value = String(seasonYear);

  const driverStandings = buildSeasonDriverStandings(season);
  const teamStandings = buildSeasonTeamStandings(season);
  const driverChampion = driverStandings[0];
  const teamChampion = teamStandings[0];
  const raceCount = (season.races || []).length;
  const winnerImage = getSeasonWinnerImage(seasonYear);
  const constructorLogo = getTeamLogoPathByName(teamChampion?.team);
  const seasonDescription = displayText(
    (DATA.seasons || []).find(item => Number(item.year) === seasonYear)?.description ||
    season.description ||
    ""
  );

  const driverRows = driverStandings.map(row => `
    <tr${row.position === 1 ? ` class="champion-row"` : ""}>
      <td>${row.position}</td>
      <td>${displayText(row.driver)}</td>
      <td>${renderTeamLink(row.team)}</td>
      <td>${row.points}</td>
    </tr>
  `).join("");

  const teamRows = teamStandings.map(row => `
    <tr${row.position === 1 ? ` class="champion-row"` : ""}>
      <td>${row.position}</td>
      <td>${renderTeamLink(row.team)}</td>
      <td>${row.points}</td>
    </tr>
  `).join("");

  app.innerHTML = `
    <section class="section season-shell">
      <div class="season-header">
        <div class="season-header-copy">
          <span class="season-kicker">Abschlussstand ${seasonYear}</span>
          <h2>Saison ${seasonYear}</h2>
          ${seasonDescription ? `<p class="season-description">${seasonDescription}</p>` : ``}
          <p class="small">${raceCount} Rennen - Fahrerwertung und Konstrukteursmeisterschaft</p>
        </div>
        ${
          constructorLogo
            ? `<figure class="season-constructor-mark">
                <img
                  src="${constructorLogo}"
                  alt="Konstrukteursmeister ${displayText(teamChampion?.team || "")}"
                  loading="lazy"
                  onerror="this.parentElement.style.display='none'">
                <figcaption>
                  <strong>${displayText(teamChampion?.team || "-")}</strong>
                  <span>Konstrukteursmeister</span>
                </figcaption>
              </figure>`
            : ""
        }
        <figure class="season-winner-media">
          <img
            src="${winnerImage}"
            alt="Saisonsieger ${displayText(driverChampion?.driver || "")} ${seasonYear}"
            loading="lazy"
            onerror="this.parentElement.style.display='none'">
          <figcaption>Champion ${displayText(driverChampion?.driver || "-")}</figcaption>
        </figure>
      </div>

      <div class="season-overview">
        <article class="season-summary">
          <span class="season-summary-label">Weltmeister</span>
          <strong class="season-summary-title">${displayText(driverChampion?.driver || "-")}</strong>
          <span class="season-summary-meta">${renderTeamLink(driverChampion?.team || "-")}</span>
          <span class="season-summary-points">${driverChampion?.points || 0} Punkte</span>
        </article>

        <article class="season-summary">
          <span class="season-summary-label">Konstrukteursmeister</span>
          <strong class="season-summary-title">${displayText(teamChampion?.team || "-")}</strong>
          <span class="season-summary-meta">Teamwertung Saison ${seasonYear}</span>
          <span class="season-summary-points">${teamChampion?.points || 0} Punkte</span>
        </article>
      </div>

      <div class="season-layout">
        <article class="season-panel">
          <h3>Abschlusstabelle Fahrer</h3>
          <table class="table standings-table">
            <thead>
              <tr>
                <th>Pos.</th>
                <th>Fahrer</th>
                <th>Team</th>
                <th>Punkte</th>
              </tr>
            </thead>
            <tbody>${driverRows}</tbody>
          </table>
        </article>

        <article class="season-panel">
          <h3>Konstrukteursmeisterschaft</h3>
          <table class="table standings-table">
            <thead>
              <tr>
                <th>Pos.</th>
                <th>Team</th>
                <th>Punkte</th>
              </tr>
            </thead>
            <tbody>${teamRows}</tbody>
          </table>
        </article>
      </div>
    </section>
  `;
}

// === Team-Farbe basierend auf Team-Namen ===
function getTeamAccentColor(teamName) {
  const colorMap = {
    "Audi WD-40 Racing": "#7B7500",           // Dunkelgelb
    "Audi Redline Racing": "#7B0000",        // Dunkelrot
    "ADAC Racing Team": "#7B7500",            // Dunkelgelb
    "DEKRA BMW Motorsport": "#004D00",       // Dunkelgrün
    "Opel Performance Motorsport": "#7B7500", // Dunkelgelb
    "Mercedes-AMG Petronas": "#006666",       // Dunkeltürkis
    "Porsche Motorsport": "#000000",         // Schwarz
    "Liqui Moly Motorsport": "#6B0033",      // Blau Rot (Dunkelrot mit Blau)
    "DHL Racing": "#7c0202",                   // Dunkles Rot
    "Aral-Mini Racing": "#003366"              // Blau
  };

  return colorMap[teamName] || "#004225"; // Fallback auf Standardgrün
}

// ---------------------------------------------------------------
// TEAM — Detailseite
// ---------------------------------------------------------------
// === TEAM-DETAIL: echte Fahrer + Siege/Podiums je Saison + Historie ===
async function renderTeam(id) {
  // Teams-Liste laden & Team finden
  const data = await getTeams();
  const team = (data.teams || []).find(x => x.id === id);
  if (!team) {
    app.innerHTML = `<p style="padding:18px">Team nicht gefunden.</p>`;
    return;
  }

  const carImage = getTeamCarImage(team.name);

  // Echte Stats aus den Daten berechnen
  const { seasons, team: teamStats, drivers } = computeTeamDriverStats(team.name);
  const tenure = computeTeamTenures(team.name);  // Historie (Stints, aktueller Kader)
  const podiumTracks = computeTeamPodiumTracks(team.name);  // Strecken mit Podiums
  const teamColor = getTeamAccentColor(team.name);

  // Setze Team-Farbe für Background-Gradient
  document.documentElement.style.setProperty('--team-color', teamColor);

  // Kopfbereich (Hero) inkl. funktionierendem Zurück-Link und echtem <img>
  app.innerHTML = `
    <a class="back" href="#/teams">← Zurück</a>

    <section class="hero">
      <img src="${resolveAssetPath(team.logo)}" alt="${team.name}" onerror="this.src='https://picsum.photos/seed/${team.id}/800/450'">
      <div class="hero-body">
        <h2 class="hero-title">${team.name}</h2>
        <div class="small">
          Team-Gesamtsiege: <strong>${teamStats.totalWins}</strong> ·
          Team-Podiums: <strong>${teamStats.totalPodiums}</strong>
        </div>
        <div class="hero-meta">
          ${podiumTracks.length > 0 ? `
            <div class="podium-tracks">
              <h4>Podium-Strecken:</h4>
              <div class="track-cards">
                ${podiumTracks.map(track => {
                  const trackId = getTrackIdByName(track);
                  return `
                    <div class="track-card" ${trackId ? `onclick="location.hash='#/track/${trackId}'"` : ''}>
                      <img src="${getTrackImage(track)}" alt="${track}" onerror="this.src='images/placeholder.jpg'">
                      <div class="track-name">${track}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
          ${carImage ? `
            <figure class="team-car-hero">
              <img src="${carImage}" alt="${team.name} Rennwagen" loading="lazy" onerror="this.src='images/placeholder.jpg'">
              <figcaption>livery 2029</figcaption>
            </figure>
          ` : ''}
        </div>
      </div>
    </section>

    <section class="section" id="team-body"></section>
  `;

  // ====== Tabellen/Listen im Body ======
  const root = document.getElementById('team-body');

  // Team: Siege & Podiums pro Saison
  const teamRows = seasons.map(y => `
    <tr><td>${y}</td><td>${teamStats.winsBySeason[y]}</td><td>${teamStats.podiumsBySeason[y]}</td></tr>
  `).join('');
  const teamTable = `
    <h3>Teamstatistik nach Saisons</h3>
    <table class="table">
      <thead><tr><th>Saison</th><th>Siege</th><th>Podiums (Top 3)</th></tr></thead>
      <tbody>${teamRows}</tbody>
    </table>
  `;

  // Historie: aktueller Kader + alle Fahrer mit Stints (von–bis)
  const fmtRange = s => s.from === s.to ? `${s.from}` : `${s.from}–${s.to}`;
  const currentList = (tenure.current.length
    ? tenure.current.map(n => `<li>${n}</li>`).join('')
    : '<li>—</li>'
  );
  const allList = (tenure.all.length
    ? tenure.all.map(d => `<li><strong>${d.driver}</strong>: ${d.stints.map(fmtRange).join(', ')}</li>`).join('')
    : '<li>—</li>'
  );
  const historyBlock = `
    <h3>Fahrer‑Historie</h3>
    <div class="tenure">
      <div class="tenure-current">
        <h4>Aktueller Kader ${tenure.latestYear ? `(${tenure.latestYear})` : ''}</h4>
        <ul>${currentList}</ul>
      </div>
      <div class="tenure-all">
        <h4>Alle Fahrer (von–bis)</h4>
        <ul>${allList}</ul>
      </div>
    </div>
  `;

  // Fahrer: Siege/Podiums je Saison (⇒ driverBlocks)
  const driverBlocks = drivers.length ? drivers.map(d => {
    const rows = seasons.map(y => `
      <tr><td>${y}</td><td>${d.winsBySeason[y]}</td><td>${d.podiumsBySeason[y]}</td></tr>
    `).join('');
    return `
      <article class="card driver-card">
        <div class="card-body">
          <h3 class="driver-name">${d.driver}</h3>
          <div class="driver-meta small">
            <span class="badge">Siege gesamt: ${d.totalWins}</span>
            <span class="badge">Podiums gesamt: ${d.totalPodiums}</span>
          </div>
          <table class="table driver-season">
            <thead><tr><th>Saison</th><th>Siege</th><th>Podiums</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </article>
    `;
  }).join('') : `<p class="small">Keine Fahrer mit Ergebnissen gefunden.</p>`;

  // Body zusammensetzen
  root.innerHTML = `
    ${teamTable}
    ${historyBlock}
    <h3>Fahrer – Saisonbilanz</h3>
    <div class="drivers-grid">${driverBlocks}</div>
  `;
}

// ---------------------------------------------------------------
// TRACKDETAIL — bleibt dein vorhandener Code (stark gekürzt)
// ---------------------------------------------------------------
function renderTrack(id) {
  const t = DATA.tracks.find((x) => x.id === id);
  if (!t) {
    app.innerHTML = `<p style="padding:18px">Strecke nicht gefunden.</p>`;
    return;
  }

  const year = selectedYear || (DATA.seasons && DATA.seasons[0]?.year);

  const winners =
    (t.winners_last3 || [])
      .map(
        (w) =>
          `<li><strong>${w.season}:</strong> ${w.driver} <em>${w.team}</em></li>`,
      )
      .join("") || "<li>Keine Daten</li>";

  const record = t.lap_record
    ? `<div class="record"><strong>Rundenrekord:</strong> ${t.lap_record.time} – ${t.lap_record.driver} (${t.lap_record.season})</div>`
    : "";

  const mapHTML = t.map_id
    ? `<img class="track-map" src="maps/${t.map_id}.png">`
    : "";

  app.innerHTML = `
    <a class="back" href="#/">← Zurück</a>

    <section class="hero">
      <img src="${resolveAssetPath(t.image)}" alt="${t.name}" onerror="this.src='https://picsum.photos/seed/${t.id}/800/450'">
      <div class="track-side">
        <p class="description">${t.description || ""}</p>
      </div>
    </section>

    <section class="section track-bottom">
      <div class="col-left">
        <h3>Grand‑Prix‑Sieger der letzten 3 Saisons</h3>
        <ul class="winners">${winners}</ul>
      </div>
      <aside class="col-right">
        ${record}
        ${mapHTML}
      </aside>
    </section>
  `;
}

// ---------------------------------------------------------------
// ROUTING
// ---------------------------------------------------------------
function updateActiveTab() {
  const raw = location.hash.slice(1) || "/";
  const tabs = document.querySelectorAll(".tabs .tab");

  tabs.forEach((tab) => {
    const href = tab.getAttribute("href").slice(1) || "/";
    let match = href === raw;

    if (
      !match &&
      href === "/" &&
      (raw === "/" || raw.startsWith("/track"))
    ) {
      match = true;
    }

    if (
      !match &&
      href === "/teams" &&
      (raw === "/teams" || raw.startsWith("/team"))
    ) {
      match = true;
    }

    if (match) tab.classList.add("active");
    else tab.classList.remove("active");
  });
}

function route() {
  updateActiveTab(); // Update active tab indicator
  const hash = location.hash.slice(1); // "#/team/abc" -> "/team/abc"

  // /team/:id
  if (hash.startsWith("/team/")) {
    const id = decodeURIComponent(hash.split("/")[2] || "");
    return renderTeam(id);
  }

  // /teams
  if (hash === "/teams") {
    return renderTeams();
  }

  // /season/:year
  if (hash.startsWith("/season/")) {
    const year = parseInt(hash.split("/")[2] || "", 10);
    return renderSeason(year);
  }

  // /track/:id
  if (hash.startsWith("/track/")) {
    const id = decodeURIComponent(hash.split("/")[2] || "");
    return renderTrack(id);
  }

  // Default: Galerie
  return renderGallery();
}

// ---------------------------------------------------------------
// INIT
// ---------------------------------------------------------------
async function init() {
  DATA = await loadJsonWithFallback(["data.json"]);

  try {
    DATA_FULL = await loadJsonWithFallback([
      "data_full.cleaned.json",
      "data_full.json"
    ]);
  } catch (_) {}

  try {
    DATA_FULL_ORIG = await loadJsonWithFallback(["data_full.original.json"]);
  } catch (_) {}

  try {
    const season2029 = await loadSeason2029();
    mergeSeasonIntoBaseData(season2029);
  } catch (err) {
    console.warn("Saison 2029 konnte nicht geladen werden:", err);
  }

  const sel = document.getElementById("Saison");
  if (sel && DATA.seasons && DATA.seasons.length) {
    sel.innerHTML = "";
    for (const s of DATA.seasons) {
      const opt = document.createElement("option");
      opt.value = s.year;
      opt.textContent = s.year;
      sel.appendChild(opt);
    }
    selectedYear = DATA.seasons[0].year;
    sel.value = selectedYear;
    sel.addEventListener("change", function () {
      selectedYear = parseInt(this.value, 10);
      if ((location.hash.slice(1) || "/").startsWith("/season/")) {
        location.hash = `#/season/${selectedYear}`;
        return;
      }
      route();
    });
  }

  route();
  window.addEventListener("hashchange", route);
}

init().catch((err) => {
  console.error(err);
  app.innerHTML = `<p style="padding:18px">Fehler beim Laden der Daten.</p>`;
});
