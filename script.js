const app = document.getElementById("app");
let DATA;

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
  `;
}

// ---- Vollständige Daten bei Bedarf laden (lazy) ----
const FULL_URL = 'data_full.json';
let FULL = null;

async function getFull() {
  if (FULL) return FULL;
  const res = await fetch(FULL_URL);
  if (!res.ok) throw new Error('Konnte data_full.json nicht laden');
  FULL = await res.json();
  return FULL;
}

// ---- Übersicht "Alle Daten" (Startseite des Full‑Tabs) ----
async function renderFullHome() {
  const full = await getFull();
  document.getElementById('title').textContent = 'Alle Daten';
  const seasons = full.seasons.map(s => `
    <article class="card" onclick="location.hash='#/full/s${s.season_no}'">
      <div class="card-body">
        <h2>Saison ${s.season_no} (${s.year})</h2>
        <p>${s.races.length} Rennen · Fahrer- & Teamwertung verfügbar</p>
      </div>
    </article>
  `).join('');
  app.innerHTML = `<section class="grid">${seasons}</section>`;
}

// ---- Saisonansicht innerhalb des Full‑Tabs ----
async function renderFullSeason(seasonNo) {
  const full = await getFull();
  const season = full.seasons.find(s => String(s.season_no) === String(seasonNo));
  if (!season) { app.innerHTML = '<p style="padding:18px">Saison nicht gefunden.</p>'; return; }
  document.getElementById('title').textContent = `Saison ${season.season_no} (${season.year})`;

  const list = season.races.map(r => `
    <li><a href="#/full/s${season.season_no}/r${r.round}">Runde ${r.round}: ${r.track}</a></li>
  `).join('');

  const drv = season.standings?.drivers?.slice(0,10).map(x => `<li>${x.position}. ${x.driver} – ${x.points} Pkt</li>`).join('') || '';
  const teams = season.standings?.teams?.slice(0,10).map(x => `<li>${x.position}. ${x.team} – ${x.points} Pkt</li>`).join('') || '';

  app.innerHTML = `
    <a class="back" href="#/full">← Zurück</a>
    <section class="section">
      <h3>Rennen</h3>
      <ul>${list}</ul>
    </section>
    <section class="section">
      <h3>Fahrerwertung (Top 10)</h3>
      <ul>${drv}</ul>
      <h3>Teamwertung (Top 10)</h3>
      <ul>${teams}</ul>
    </section>
  `;
}

// ---- Renn‑Detailansicht im Full‑Tab ----
async function renderFullRace(seasonNo, roundNo) {
  const full = await getFull();
  const season = full.seasons.find(s => String(s.season_no) === String(seasonNo));
  const race = season?.races.find(r => String(r.round) === String(roundNo));
  if (!season || !race) { app.innerHTML = '<p style="padding:18px">Rennen nicht gefunden.</p>'; return; }

  document.getElementById('title').textContent = `${race.track} – Runde ${race.round} (${season.year})`;

  const metaBits = [
    race.meta?.date ? `Datum: ${race.meta.date}` : null,
    race.meta?.distance_laps ? `Distanz: ${race.meta.distance_laps} Rdn` : null,
    race.meta?.base_lap_time_hint ? `Basis-Ø-Lap: ${race.meta.base_lap_time_hint}` : null,
    race.meta?.weather ? `Wetter: ${race.meta.weather}` : null,
    race.meta?.tyres?.length ? `Reifen: ${race.meta.tyres.join(', ')}` : null,
    race.meta?.fastest_overall ? `Schnellste Runde: ${race.meta.fastest_overall.time} – ${race.meta.fastest_overall.driver}` : null
  ].filter(Boolean).join(' · ');

  const rows = (race.classification || []).map(x => `
    <tr>
      <td>${x.position ?? ''}</td>
      <td>${x.driver ?? ''}</td>
      <td>${x.team ?? ''}</td>
      <td>${x.laps ?? ''}</td>
      <td>${x.total_time ?? ''}</td>
      <td>${x.avg_lap ?? ''}</td>
      <td>${x.best_lap ?? ''}</td>
      <td>${x.pit_stops ?? ''}</td>
      <td>${x.points ?? ''}</td>
    </tr>
  `).join('');

  const flist = (race.fastest_laps || []).map(f => `<li>${f.driver} (${f.team ?? ''}) – ${f.time}</li>`).join('');

  app.innerHTML = `
    <a class="back" href="#/full/s${season.season_no}">← Zurück</a>
    <section class="section">
      <div class="meta">${metaBits}</div>
      <h3>Ergebnis</h3>
      <table class="full">
        <thead>
          <tr>
            <th>Pos</th><th>Fahrer</th><th>Team</th><th>Rdn</th>
            <th>Gesamt</th><th>Ø‑Lap</th><th>Bestlap</th><th>Box</th><th>Pkt</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <h3>Fahrer – Schnellste Runde</h3>
      <ul>${flist}</ul>
    </section>
  `;
}

function route() {
  const hash = location.hash.replace(/^#/, '');

  // Track‑Detail aus der Galerie (wie bisher)
  if (hash.startsWith('/track/')) {
    renderTrack(hash.split('/')[2]);
    return;
  }

  // Neuer Bereich: Alle Daten (data_full.json)
  if (hash === '/full') {
    renderFullHome();
    return;
  }
  if (hash.startsWith('/full/s')) {
    const parts = hash.split('/');
    const sNo = parts[2]?.replace(/^s/, '');
    const rSeg = parts[3] || '';
    if (rSeg?.startsWith('r')) {
      renderFullRace(sNo, rSeg.replace(/^r/, ''));
    } else {
      renderFullSeason(sNo);
    }
    return;
  }

  // Standard: Galerie aus data.json
  renderGallery();
}
``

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
