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
let TEAMS = null;

async function getTeams() {
  if (TEAMS) return TEAMS;
  const res = await fetch(TEAMS_URL);
  if (!res.ok) throw new Error("Konnte teams.json nicht laden");
  TEAMS = await res.json();
  return TEAMS;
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
  const img = `<img class="thumb" src="${t.image}" alt="${t.name}"
     onerror="this.src='https://picsum.photos/seed/${t.id}/640/360'">`;

  return `
    <article class="card" onclick="location.hash='track/${t.id}'">
      ${img}
      <div class="card-body">
        <h2>${t.name}</h2>
        <p><span class="small">Letzter Sieger: ${lastTxt}</span></p>
      </div>
    </article>
  `;
}

function renderGallery() {
  document.getElementById("title").textContent = "Strecken";
  const cards = DATA.tracks.map(trackCard).join("");
  app.innerHTML = `<section class="grid">${cards}</section>`;
}

// ---------------------------------------------------------------
// TEAMS — Übersicht
// ---------------------------------------------------------------
async function renderTeams() {
  const data = await getTeams();
  document.getElementById("title").textContent = "Teams";

  const cards = (data.teams || [])
    .map(
      (t) => `
    <article class="card team-card" onclick="location.hash='#/team/${t.id}'"
      <div class="team-card-body">
        <img class="team-logo" src="${t.logo}" alt="${t.name}"
             onerror="this.src='https://picsum.photos/seed/${t.id}/160/160'">
        <h2>${t.name}</h2>
      </div>
    </article>
  `,
    )
    .join("");

  app.innerHTML = `<section class="grid grid-teams">${cards}</section>`;
}

// ---------------------------------------------------------------
// TEAM — Detailseite
// ---------------------------------------------------------------
// === TEAM-DETAIL: echte Fahrer & echte Siege ===
async function renderTeam(id) {
  const data = await getTeams();
  const team = (data.teams || []).find(x => x.id === id);
  if (!team) {
    app.innerHTML = `<p style="padding:18px">Team nicht gefunden.</p>`;
    return;
  }

  // Echte Siege pro Team & Fahrer auswerten
  const { teamWins, drivers } = computeTeamAndDriverWins(team.name);

  // Fahrer-Karten (nur Name + Siege)
  const driverCards = drivers.length
    ? drivers.map(d => `
        <article class="card driver-card">
          <div class="card-body">
            <h3 class="driver-name">${d.driver}</h3>
            <div class="driver-meta small">
              <span class="badge">Siege: ${d.wins}</span>
            </div>
          </div>
        </article>
      `).join('')
    : `<p class="small">Keine Sieger in den geladenen Daten.</p>`;

  // Seite rendern
  app.innerHTML = `
    #/teams← Zurück</a>

    <section class="hero">
      <img class="team-logo" src="${team.logo}" alt="${team.name}">
      <div class="hero-body">
        <h2 class="hero-title">${team.name}</h2>
        <div class="small">Gesamtsiege: <strong>${teamWins}</strong></div>
      </div>
    </section>

    <section class="section">
      <h3>Fahrer – Siege im Team</h3>
      <div class="drivers-grid">
        ${driverCards}
      </div>
    </section>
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
      <img src="${t.image}" alt="${t.name}" onerror="this.src='https://picsum.photos/seed/${t.id}/800/450'">
      <div class="track-side">
        <p class="description">${t.description || ""}</p>
      </div>
    </section>

    <section class="section track-bottom">
      <div class="col-left">
        <h3>Grand‑Prix‑Sieger der letzten 3 Saisons</h3>
        <ul class="winners">${winners}</ul>
        ${record}
      </div>
      <aside class="col-right">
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
      href === "/teams" &&
      (raw === "/teams" || raw.startsWith("team/"))
    ) {
      match = true;
    }

    if (match) tab.classList.add("active");
    else tab.classList.remove("active");
  });
}

function route() {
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
  const res = await fetch("data.json");
  DATA = await res.json();

  try {
    const r2 = await fetch("data_full.json");
    DATA_FULL = await r2.json();
  } catch (_) {}

  try {
    const r3 = await fetch("data_full.original.json");
    DATA_FULL_ORIG = await r3.json();
  } catch (_) {}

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
