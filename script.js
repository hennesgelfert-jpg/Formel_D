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
  console.debug(
    `renderTrack: ${t.id} - available seasons: ${t.seasons ? Object.keys(t.seasons).join(",") : "<none>"} - requested year: ${year}`,
  );
  const seasonPlacements = (t.seasons && t.seasons[year]) || [];
  if (!(t.seasons && t.seasons[year])) {
    console.debug(
      `No placements for track=${t.id} year=${year}. keys=${t.seasons ? Object.keys(t.seasons).join(",") : "<none>"}`,
    );
  }
  const placementsHtml = seasonPlacements.length
    ? `<table class="placements"><thead><tr><th>#</th><th>Fahrer</th><th>Team</th></tr></thead><tbody>${seasonPlacements
        .map(
          (p) =>
            `<tr><td>${p.pos}</td><td>${p.driver}</td><td>${p.team}</td></tr>`,
        )
        .join("")}</tbody></table>`
    : `<p>Keine Platzierungsdaten für Saison ${year} vorhanden.</p>`;

  const debugMode = location.search.includes("debug=1");
  const debugHtml = debugMode
    ? `<section class="section"><h4>DEBUG: mapped seasons</h4><pre style="white-space:pre-wrap;color:var(--muted);max-height:300px;overflow:auto">${JSON.stringify(
        t.seasons,
        null,
        2,
      )}</pre></section>`
    : "";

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

  // routing and init
}

function route() {
  const hash = location.hash.slice(1);
  if (hash.startsWith("track/")) {
    return renderTrack(hash.split("/")[1]);
  }
  renderGallery();
}

async function init() {
  const res = await fetch("data.json");
  DATA = await res.json();
  route();
  window.addEventListener("hashchange", route);
}

init().catch((err) => {
  console.error(err);
  app.innerHTML = '<p style="padding:18px">Fehler beim Laden der Daten.</p>';
});
document.getElementById("Saison").addEventListener("change", function () {
  console.log(this.value);
});
