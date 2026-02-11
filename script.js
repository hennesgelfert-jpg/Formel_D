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
function normalizeName(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[äÄ]/g, "ae")
    .replace(/[öÖ]/g, "oe")
    .replace(/[üÜ]/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, "");
}

function namesMatch(a, b) {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  return na.includes(nb) || nb.includes(na);
}

function processDataFull(full) {
  const map = {}; // rawTrackName -> { year: [placements] }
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

      // finde Start der Ergebnisliste: nach 'Pos' oder der ersten Positionszahl
      let start = lines.findIndex((l) => /^Pos$/i.test(l));
      if (start !== -1) start = start + 1;
      if (start === -1) {
        start = lines.findIndex(
          (l, i) =>
            /^\d{1,2}$/.test(l) &&
            parseInt(l, 10) <= 30 &&
            /[A-Za-zÄÖÜäöüß]/.test(lines[i + 1] || ""),
        );
      }

      const placements = [];
      if (start !== -1) {
        for (let i = start; i < lines.length; i++) {
          const l = lines[i];
          // Stopp, wenn die nächste Tabelle "Fahrer" beginnt
          if (/^Fahrer$/i.test(l) && /^Team$/i.test(lines[i + 1] || "")) break;
          if (/^\d{1,2}$/.test(l) && parseInt(l, 10) <= 30) {
            const pos = parseInt(l, 10);
            const driver = lines[i + 1] || "";
            const team = lines[i + 2] || "";
            if (driver && /[A-Za-zÄÖÜäöüß]/.test(driver)) {
              placements.push({ pos, driver, team });
            }
          }
        }
      }

      if (!map[trackName]) map[trackName] = {};
      map[trackName][year] = placements;
    }
  }
  return map;
}
