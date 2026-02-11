const app = document.getElementById("app");
let DATA;
let DATA_FULL;
let selectedYear = null;

function trackCard(t) {
  const last = t.winners_last3?.[0];
  const lastTxt = last ? `${last.driver} (${last.season})` : "–";
  const img = `<img class="thumb" src="${t.image}" alt="${t.name}" onerror="this.src='https://picsum.photos/seed/${t.id}/640/360'">`;
  return `<article class="card" onclick="location.hash='track/${t.id}'">${img}<div class="card-body"><h2>${t.name}</h2><p><span class="small">Letzter Sieger: ${lastTxt}</span></p></div></article>`;
}

function renderGallery() {
  document.getElementById("title").textContent = "Strecken";
  const cards = DATA.tracks.map(trackCard).join("");
  app.innerHTML = `<section class="grid">${cards}</section>`;
}

function renderTrack(id) {
  const t = DATA.tracks.find((x) => x.id === id);
  if (!t) {
    app.innerHTML = '<p style="padding:18px">Strecke nicht gefunden.</p>';
    return;
  }
  document.getElementById("title").textContent = t.name;
  const winners =
    (t.winners_last3 || [])
      .map(
        (w) =>
          `<li><strong>${w.season}:</strong> ${w.driver}${w.team ? ` <em>${w.team}</em>` : ""}</li>`,
      )
      .join("") || "<li>Keine Daten</li>";
  const record = t.lap_record
    ? `<div class="record"><strong>Rundenrekord:</strong> ${t.lap_record.time} – ${t.lap_record.driver} (${t.lap_record.season})</div>`
    : "";
  // Platzierungen für die aktuell ausgewählte Saison anzeigen
  const year =
    selectedYear || (DATA.seasons && DATA.seasons[0] && DATA.seasons[0].year);
  const seasonPlacements = (t.seasons && t.seasons[year]) || [];
  const placementsHtml = seasonPlacements.length
    ? `<table class="placements"><thead><tr><th>#</th><th>Fahrer</th><th>Team</th></tr></thead><tbody>${seasonPlacements
        .map(
          (p) =>
            `<tr><td>${p.pos}</td><td>${p.driver}</td><td>${p.team}</td></tr>`,
        )
        .join("")}</tbody></table>`
    : `<p>Keine Platzierungsdaten für Saison ${year} vorhanden.</p>`;

  app.innerHTML = `
    <a class="back" href="#">← Zurück</a>
    <section class="hero">
      <img src="${t.image}" alt="${t.name}" onerror="this.src='https://picsum.photos/seed/${t.id}/800/450'" />
      <div>
        <h2 style="margin:0">${t.name}</h2>
        ${record}
      </div>
    </section>
    <section class="section">
      <h3>Grand‑Prix‑Sieger der letzten 3 Saisons</h3>
      <ul class="winners">${winners}</ul>
    </section>
    <section class="section">
      <h3>Platzierungen — Saison ${year}</h3>
      ${placementsHtml}
    </section>
  `;
}

function route() {
  const hash = location.hash.slice(1);
  if (hash.startsWith("track/")) {
    return renderTrack(hash.split("/")[1]);
  }
  renderGallery();
}

async function init() {
  // Lade die minimalen Daten und die vollständigen Renn-Daten
  const res = await fetch("data.json");
  DATA = await res.json();
  try {
    const res2 = await fetch("data_full.json");
    DATA_FULL = await res2.json();
  } catch (err) {
    console.warn("data_full.json konnte nicht geladen werden:", err);
    DATA_FULL = null;
  }

  // Default-Jahr aus Auswahl oder aus DATA
  const sel = document.getElementById("Saison");
  selectedYear = sel && parseInt(sel.value, 10);

  // Verarbeite data_full und mappe Platzierungen auf die Tracks
  if (DATA_FULL) {
    const placementsMap = processDataFull(DATA_FULL);
    console.groupCollapsed("data_full parsing summary");
    Object.keys(placementsMap).forEach((raw) => {
      const years = Object.keys(placementsMap[raw])
        .map((y) => `${y}:${placementsMap[raw][y].length}`)
        .join(", ");
      console.debug(`raw track: "${raw}" → ${years}`);
    });
    console.groupEnd();
    // mappe nach Track-Name (versuche mehrere Matching-Strategien)
    DATA.tracks.forEach((t) => {
      t.seasons = t.seasons || {};
      for (const rawName of Object.keys(placementsMap)) {
        if (namesMatch(t.name, rawName)) {
          // merge
          Object.assign(t.seasons, placementsMap[rawName]);
        }
      }
    });
    // logging unmatched raw names to help debugging
    const unmatched = Object.keys(placementsMap).filter(
      (r) => !DATA.tracks.some((t) => namesMatch(t.name, r)),
    );
    if (unmatched.length) {
      console.groupCollapsed("Unmatched raw track names (need mapping)");
      unmatched.forEach((u) => console.warn(u));
      console.groupEnd();
    }
  }

  route();
  window.addEventListener("hashchange", route);

  // Saison-Wechsel
  document.getElementById("Saison").addEventListener("change", function () {
    selectedYear = parseInt(this.value, 10);
    route();
  });
}

init().catch((err) => {
  console.error(err);
  app.innerHTML = '<p style="padding:18px">Fehler beim Laden der Daten.</p>';
});

// ---- Hilfsfunktionen zum Parsen von data_full.json ----
function processDataFull(full) {
  const map = {}; // rawTrackName -> { year: [placements] }

  const tyreKeywords = [
    "reifen",
    "slick",
    "soft",
    "medium",
    "hard",
    "regen",
    "inter",
    "wet",
    "regenreifen",
  ];
  const teamKeywords = [
    "racing",
    "motorsport",
    "audi",
    "bmw",
    "dhl",
    "porsche",
    "mercedes",
    "opel",
    "liqui",
    "adac",
    "wd-40",
    "sap",
    "vw",
  ];
  const stopWords = ["fahrer", "team", "pos", "punkte", "schnellste", "runden"];

  function isTyreLine(s) {
    const low = (s || "").toLowerCase();
    return tyreKeywords.some((k) => low.includes(k));
  }
  function isHeaderLine(s) {
    const low = (s || "").toLowerCase();
    return stopWords.some(
      (w) => low === w || low.startsWith(w + " ") || low.includes(w + " "),
    );
  }
  function looksLikeDriver(s) {
    if (!s) return false;
    if (isHeaderLine(s) || isTyreLine(s)) return false;
    if (/\d/.test(s)) return false;
    const cntWords = s.split(/\s+/).filter(Boolean).length;
    return cntWords >= 2 && s.length >= 4 && /[A-Za-zÄÖÜäöüß\-]/.test(s);
  }
  function looksLikeTeam(s) {
    if (!s) return false;
    if (isHeaderLine(s) || isTyreLine(s)) return false;
    const low = s.toLowerCase();
    return (
      teamKeywords.some((k) => low.includes(k)) ||
      /team|racing|motorsport|audi|bmw|porsche|mercedes|opel|dhl|vw/.test(low)
    );
  }

  for (const season of full.seasons || []) {
    const year = season.year;
    for (const race of season.races || []) {
      const raw = race.raw || "";
      // track name: nach dem ersten ':' bis 'Datum:'
      const firstLine = raw.split("\n")[0] || "";
      let trackName = firstLine.includes(":")
        ? firstLine.split(":").slice(1).join(":").trim()
        : firstLine.trim();
      trackName = trackName.replace(/Datum:.*/i, "").trim();

      const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l !== "");

      const placements = [];
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        // Position must be 1..99 (vermeide 0)
        if (/^[1-9][0-9]?$/.test(l)) {
          const pos = parseInt(l, 10);

          // Suche Driver in den nächsten 1..6 Zeilen
          let driver = "";
          let team = "";
          let driverIdx = -1;
          for (let j = i + 1; j <= i + 6 && j < lines.length; j++) {
            const cand = lines[j];
            if (!cand) continue;
            // ignore pure headers/tyre lines
            if (isHeaderLine(cand) || isTyreLine(cand)) continue;
            // If cand contains multiple spaces/tabs maybe it's 'Driver    Team'
            const parts = cand
              .split(/\s{2,}|\t|\s–\s/)
              .map((p) => p.trim())
              .filter(Boolean);
            if (parts.length >= 2) {
              // try to detect which part is driver
              if (looksLikeDriver(parts[0])) {
                driver = parts[0];
                team = parts.slice(1).join(" ");
                driverIdx = j;
                break;
              }
            }
            if (looksLikeDriver(cand)) {
              driver = cand;
              driverIdx = j;
              break;
            }
          }

          // Falls Driver inline nicht gefunden, suche weiter für Team
          if (driver) {
            for (
              let k = driverIdx + 1;
              k <= driverIdx + 4 && k < lines.length;
              k++
            ) {
              const cand2 = lines[k];
              if (!cand2 || isHeaderLine(cand2) || isTyreLine(cand2)) continue;
              if (looksLikeTeam(cand2)) {
                team = cand2;
                break;
              }
              // fallback: first non-header non-tyre line
              if (!team) {
                team = cand2;
                break;
              }
            }
          }

          // Filter obvious junk
          const lowDriver = (driver || "").toLowerCase();
          const lowTeam = (team || "").toLowerCase();
          if (
            !driver ||
            stopWords.includes(lowDriver) ||
            lowDriver === "fahrer" ||
            lowTeam === "team"
          ) {
            continue;
          }

          placements.push({
            pos,
            driver: driver.trim(),
            team: (team || "").trim(),
          });
        }
      }

      // dedupe & sort
      const uniq = [];
      const seen = new Set();
      for (const p of placements.sort((a, b) => a.pos - b.pos)) {
        const key = `${p.pos}|${p.driver}|${p.team}`;
        if (!seen.has(key)) {
          seen.add(key);
          uniq.push(p);
        }
      }

      if (!map[trackName]) map[trackName] = {};
      map[trackName][year] = uniq;
    }
  }
  return map;
}
