const app = document.getElementById("app");
let DATA;
let DATA_FULL;
let DATA_FULL_ORIG = null;
let selectedYear = null;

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

function looksLikeDriverName(s) {
  if (!s) return false;
  const str = s.toString().trim();
  // filter out obvious time/number strings like "1:12.34" or pure numbers
  if (/^\d+:\d{2}(?:\.\d+)?$/.test(str)) return false;
  if (/^[0-9\-:\.]+$/.test(str)) return false;
  // must contain at least one letter
  return /[A-Za-zÄÖÜäöüß]/.test(str) && str.length >= 2;
}

function cleanClassification(classif) {
  // Keep only rows that look like driver entries and assign sequential positions
  const rows = [];
  for (const entry of classif || []) {
    let driver = (entry?.driver ?? "").toString().trim();
    let team = (entry?.team ?? "").toString().trim();

    const driverIsTime = /^\d+:\d{2}(?:\.\d+)?$/.test(driver);
    const teamIsTime = /^\d+:\d{2}(?:\.\d+)?$/.test(team);
    const driverHasLetters = /[A-Za-zÄÖÜäöüß]/.test(driver);
    const teamHasLetters = /[A-Za-zÄÖÜäöüß]/.test(team);
    const driverIsNumeric = /^\d+$/.test(driver);
    const teamIsNumeric = /^\d+$/.test(team);

    // If driver looks like a time but team looks like a name, swap
    if (driverIsTime && teamHasLetters) {
      [driver, team] = [team, driver];
    }

    // If driver is numeric-only but team contains letters, it's likely swapped
    if (driverIsNumeric && teamHasLetters) {
      [driver, team] = [team, driver];
    }

    // If both driver and team are numeric-only or time-like, skip as noise
    if (
      (driverIsNumeric || driverIsTime) &&
      (teamIsNumeric || teamIsTime) &&
      !driverHasLetters &&
      !teamHasLetters
    )
      continue;

    // If driver still doesn't contain letters and is not a numeric id, skip
    if (!driverHasLetters && !driverIsNumeric) continue;

    // Strip clearly time-like values from team column
    // capture time-like values and remove them from driver/team for display
    let duration = entry.duration || entry.gesamtzeit || entry.total_time || "";
    let fastest =
      entry.fastest ||
      entry.fastest_lap ||
      entry.schnellste_runde ||
      entry.best_lap ||
      "";
    if (driverIsTime) {
      const v = driver;
      driver = "";
      const t = parseTimeToSeconds(v);
      if (t != null && t >= 600) duration = duration || v;
      else fastest = fastest || v;
    }
    if (teamIsTime) {
      const v = team;
      team = "";
      const t = parseTimeToSeconds(v);
      if (t != null && t >= 600) duration = duration || v;
      else fastest = fastest || v;
    }

    // Final sanity: driver must have at least one letter or be a numeric id > 0
    if (!/[A-Za-zÄÖÜäöüß]/.test(driver) && !/^\d+$/.test(driver)) continue;

    rows.push({
      driver: driver,
      team: team,
      duration: duration,
      fastest: fastest,
    });
  }
  return rows.map((r, i) => ({
    pos: i + 1,
    driver: r.driver,
    team: r.team,
    duration: r.duration || "",
    fastest: r.fastest || "",
  }));
}

function findTrackMatch(rawName) {
  if (!rawName) return null;
  const nRaw = normalizeName(rawName);
  const rawTokens = nRaw.split(/\s+/).filter(Boolean);

  // exact normalized match on name or id
  let found = DATA.tracks.find(
    (t) => normalizeName(t.name) === nRaw || normalizeName(t.id) === nRaw,
  );
  if (found) return found;

  // compute token-based Jaccard similarity
  function tokens(s) {
    return (s || "")
      .toString()
      .toLowerCase()
      .replace(/[äöüß]/g, (m) =>
        m === "ä" ? "ae" : m === "ö" ? "oe" : m === "ü" ? "ue" : "ss",
      )
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => x.trim());
  }

  const rawSet = new Set(rawTokens);

  let best = { score: 0, track: null };
  for (const t of DATA.tracks) {
    const tTokens = tokens(t.name);
    const setT = new Set(tTokens);
    let inter = 0;
    for (const tok of rawSet) if (setT.has(tok)) inter++;
    const union = new Set([...rawSet, ...setT]).size || 1;
    const jaccard = inter / union;
    if (jaccard > best.score) best = { score: jaccard, track: t };
  }

  // accept matches with reasonable similarity (lower threshold for better coverage)
  if (best.score >= 0.3) return best.track;

  // final fallback: substring containment
  found = DATA.tracks.find(
    (t) =>
      normalizeName(t.name).includes(nRaw) ||
      nRaw.includes(normalizeName(t.name)),
  );
  if (found) return found;

  // explicit hardcoded mapping for problematic names
  const hardmaps = {
    "nordkuesten kurzstrecke schleswig holstein":
      "nordküsten-kurzstrecke-schleswig-holstein",
    "nordkuesten schleswig holstein":
      "nordküsten-kurzstrecke-schleswig-holstein",
  };
  if (hardmaps[nRaw]) {
    const track = DATA.tracks.find((t) => t.id === hardmaps[nRaw]);
    if (track) {
      console.info(
        `[findTrackMatch] Hardcoded map matched: '${nRaw}' -> ${track.id}`,
      );
      return track;
    }
  }

  // fuzzy token-based fallback: if ALL tokens from raw are in a track's name, match it
  for (const t of DATA.tracks) {
    const tTokens = tokens(t.name);
    const setT = new Set(tTokens);
    let allMatch = true;
    for (const tok of rawSet) {
      if (!setT.has(tok)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch && rawSet.size > 0) {
      console.info(`[findTrackMatch] Fuzzy token match: '${nRaw}' -> ${t.id}`);
      return t;
    }
  }

  return null;
}

function applyFullDataToTracks(full) {
  if (!full || !full.seasons) return;
  // initialize seasons containers
  for (const t of DATA.tracks) t.seasons = t.seasons || {};

  console.info(
    `[applyFullDataToTracks] Starting to apply data for ${full.seasons.length} seasons`,
  );

  for (const season of full.seasons) {
    const year = season.year;
    for (const race of season.races || []) {
      const rawTrack = race.track || race.track_name || race.name || "";
      let cleaned = cleanClassification(race.classification || []);
      // If cleaning removed too many rows, try to parse the raw race text as a fallback
      if ((cleaned.length || 0) < 10 && race.raw) {
        const parsed = parseRawClassification(race.raw || "");
        if (parsed.length > cleaned.length) cleaned = parsed;
      }
      // If still too small and we have an original backup, try parsing the original raw block
      if ((cleaned.length || 0) < 10 && DATA_FULL_ORIG) {
        const origSeason = (DATA_FULL_ORIG.seasons || []).find(
          (s) => s.year === season.year,
        );
        if (origSeason) {
          const origRace = (origSeason.races || []).find(
            (rr) =>
              rr.round === race.round ||
              normalizeName(rr.track) === normalizeName(race.track),
          );
          if (origRace && origRace.raw) {
            const parsed2 = parseRawClassification(origRace.raw || "");
            if (parsed2.length > cleaned.length) cleaned = parsed2;
          }
        }
      }
      if (!cleaned.length) continue;
      const matched = findTrackMatch(rawTrack);
      if (matched) {
        matched.seasons[year] = cleaned;
        if (
          normalizeName(rawTrack).includes("schleswig") ||
          normalizeName(rawTrack).includes("nordkuesten")
        ) {
          console.info(
            `[placements] Matched Schleswig/Nordküsten: ${rawTrack} -> ${matched.id}`,
          );
        }
      } else {
        console.warn("[placements] Unmatched track from data_full:", rawTrack);
      }
    }
  }

  // Debug: show which tracks have seasons populated
  const tracksWithSeasons = DATA.tracks.filter(
    (t) => Object.keys(t.seasons || {}).length > 0,
  );
  console.info(
    `[applyFullDataToTracks] Complete. ${tracksWithSeasons.length}/${DATA.tracks.length} tracks have seasons:`,
    tracksWithSeasons.map(
      (t) => `${t.id} (${Object.keys(t.seasons).join(", ")})`,
    ),
  );
}

function parseRawClassification(raw) {
  if (!raw) return [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const placements = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // Case A: line contains only the position number -> next lines are driver/team
    if (/^[1-9][0-9]?$/.test(l)) {
      const driver = lines[i + 1] || "";
      const team = lines[i + 2] || "";
      if (looksLikeDriverName(driver) || /\d+/.test(driver)) {
        const entryObj = { driver: driver.trim(), team: team.trim() };
        // consider next line as time field if present
        const possibleTime = (lines[i + 3] || "").trim();
        if (/^\d+:\d{2}(?:\.\d+)?$/.test(possibleTime))
          entryObj.time = possibleTime;
        const times = extractTimesFromEntry(entryObj);
        placements.push({
          pos: parseInt(l, 10),
          driver: entryObj.driver,
          team: entryObj.team,
          duration: times.duration || "",
          fastest: times.fastest || "",
        });
      }
      continue;
    }

    // Case B: line starts with position then the rest in same line e.g. "1 John Doe — Team"
    const m = l.match(/^([1-9][0-9]?)\s+(.+)$/);
    if (m) {
      const pos = parseInt(m[1], 10);
      let rest = m[2].trim();
      // try common separators
      let driver = rest;
      let team = "";
      if (rest.includes(" - "))
        [driver, team] = rest.split(" - ", 2).map((s) => s.trim());
      else if (rest.includes(" – "))
        [driver, team] = rest.split(" – ", 2).map((s) => s.trim());
      else if (rest.includes("—"))
        [driver, team] = rest.split("—", 2).map((s) => s.trim());
      else if (rest.includes("|"))
        [driver, team] = rest.split("|", 2).map((s) => s.trim());
      else {
        // heuristics: if last token looks like a team (contains a capitalized word AND not a single number), treat it as team
        const parts = rest.split(/\s{2,}|\s-\s|\s\|\s/).filter(Boolean);
        if (parts.length >= 2) {
          driver = parts[0];
          team = parts.slice(1).join(" ");
        }
      }

      // swap if driver ends up numeric and team contains letters
      if (/^\d+$/.test(driver) && /[A-Za-zÄÖÜäöüß]/.test(team)) {
        [driver, team] = [team, driver];
      }

      if (looksLikeDriverName(driver) || /^\d+$/.test(driver)) {
        const entryObj = { driver: driver.trim(), team: team.trim() };
        // also try to parse time directly from the rest string
        const times = extractTimesFromEntry(entryObj);
        placements.push({
          pos,
          driver: entryObj.driver,
          team: entryObj.team,
          duration: times.duration || "",
          fastest: times.fastest || "",
        });
      }
    }
  }
  // reindex sequentially to avoid duplicates
  return placements.map((p, idx) => ({
    pos: idx + 1,
    driver: p.driver,
    team: p.team,
    duration: p.duration || "",
    fastest: p.fastest || "",
  }));
}

function parseTimeToSeconds(s) {
  if (!s) return null;
  const m = s
    .toString()
    .trim()
    .match(/^(\d+):(\d{2}(?:\.\d+)?)$/);
  if (!m) return null;
  const minutes = parseInt(m[1], 10);
  const seconds = parseFloat(m[2]);
  return minutes * 60 + seconds;
}

function extractTimesFromEntry(entry) {
  // look for time-like substrings in all fields and return {duration, fastest}
  const times = [];
  const fields = [
    entry.driver,
    entry.team,
    entry.time,
    entry.duration,
    entry.fastest,
    entry.gesamtzeit,
    entry.rundendauer,
    entry.schnellste_runde,
    entry.pos_time,
    entry.lap_time,
    entry.race_time,
    entry.total_time,
    entry.fastest_lap,
    entry.best_lap,
  ];
  for (const f of fields) {
    if (!f) continue;
    const str = f.toString().trim();
    // match times like "1:02.35" or "72:44.83"
    const found = str.match(/(\d+:\d{2}(?:\.\d+)?)/g);
    if (found)
      for (const t of found) {
        const secs = parseTimeToSeconds(t);
        if (secs != null) times.push({ raw: t, secs });
      }
  }
  // if we have pre-set duration/fastest, use them
  if ((entry.duration || entry.fastest) && !times.length) {
    return { duration: entry.duration || "", fastest: entry.fastest || "" };
  }
  if (!times.length) return { duration: "", fastest: "" };
  // pick min as fastest, max as duration
  times.sort((a, b) => a.secs - b.secs);
  const fastest = times[0].raw;
  const duration = times[times.length - 1].raw;
  // heuristic: if only one time and minutes>=10 treat as duration
  if (times.length === 1) {
    const m = times[0].raw.match(/^(\d+):/);
    if (m && parseInt(m[1], 10) >= 10)
      return { duration: times[0].raw, fastest: "" };
    return { duration: "", fastest: times[0].raw };
  }
  return { duration, fastest };
}

// === Teams Loader (3.1) — direkt unterhalb von extractTimesFromEntry(...) einfügen ===
const TEAMS_URL = "teams.json";
let TEAMS = null;
async function getTeams() {
  if (TEAMS) return TEAMS;
  const res = await fetch(TEAMS_URL);
  if (!res.ok) throw new Error("Konnte teams.json nicht laden");
  TEAMS = await res.json();
  return TEAMS;
}
``;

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

async function renderTeams() {
  const data = await getTeams();
  document.getElementById("title").textContent = "Teams";

  const cards = (data.teams || [])
    .map(
      (t) => `
    <article class="card team-card">
      <div class="team-card-body">
        <img class="team-logo"
             src="${t.logo}"
             alt="${t.name}"
             onerror="this.src='https://picsum.photos/seed/${t.id}/160/160'">
        <h2>${t.name}</h2>
      </div>
    </article>
  `,
    )
    .join("");

  app.innerHTML = `<section class="grid grid-teams">${cards}</section>`
}

function renderTrack(id) {
  console.info(`[renderTrack] Requested track ID: '${id}'`);
  console.info(
    `[renderTrack] Available track IDs:`,
    DATA.tracks.map((t) => t.id).slice(0, 5),
    "... and",
    DATA.tracks.length,
    "total",
  );
  const t = DATA.tracks.find((x) => x.id === id);
  if (!t) {
    console.error(`[renderTrack] Track not found with ID '${id}'`);
    console.error(
      `[renderTrack] All available IDs:`,
      DATA.tracks.map((x) => x.id),
    );
    app.innerHTML = '<p style="padding:18px">Strecke nicht gefunden.</p>';
    return;
  }
  console.info(
    `[renderTrack] Found track:`,
    t.name,
    `with seasons:`,
    Object.keys(t.seasons || {}),
  );

  try {
    // keep global title unchanged on track detail to avoid repeating track name

    // Siegerliste (wie gehabt)
    const winners =
      (t.winners_last3 || [])
        .map(
          (w) =>
            `<li><strong>${w.season}:</strong> ${w.driver}${w.team ? ` <em>${w.team}</em>` : ""}</li>`,
        )
        .join("") || "<li>Keine Daten</li>";

    // Rundenrekord (wie gehabt)
    const record = t.lap_record
      ? `<div class="record"><strong>Rundenrekord:</strong> ${t.lap_record.time} – ${t.lap_record.driver} (${t.lap_record.season})</div>`
      : "";

    // Jahr für Platzierungen (wie gehabt)
    const year =
      selectedYear || (DATA.seasons && DATA.seasons[0] && DATA.seasons[0].year);

    console.debug(
      `renderTrack: ${t.id} - available seasons: ${t.seasons ? Object.keys(t.seasons).join(",") : "<none>"} - requested year: ${year}`,
    );

    const seasonPlacements = (t.seasons && t.seasons[year]) || [];

    // Deine vorhandene Bereinigungs-/Mappinglogik (unverändert)
    function buildDisplayPlacements(placements) {
      const out = [];
      for (const p of placements) {
        let driver = (p.driver || "").toString().trim();
        let team = (p.team || "").toString().trim();

        const driverHasLetters = /[A-Za-zÄÖÜäöüß]/.test(driver);
        const teamHasLetters = /[A-Za-zÄÖÜäöüß]/.test(team);
        if (!driverHasLetters && teamHasLetters) {
          [driver, team] = [team, driver];
        }

        const times = extractTimesFromEntry({
          driver,
          team,
          time: p.time || p.duration,
          duration: p.duration,
          fastest: p.fastest,
        });

        const driverLooksLikeName =
          looksLikeDriverName(driver) || /[A-Za-zÄÖÜäöüß]/.test(driver);
        const driverIsTime = parseTimeToSeconds(driver) !== null;
        const teamIsTime = parseTimeToSeconds(team) !== null;
        const driverIsNumeric = /^\d+$/.test(driver);
        const isPureNumericNoise =
          driverIsNumeric && !teamHasLetters && !driverIsTime;

        if (isPureNumericNoise) continue;

        if (
          (driverIsTime ||
            teamIsTime ||
            (times && (times.duration || times.fastest))) &&
          !driverLooksLikeName &&
          out.length
        ) {
          const last = out[out.length - 1];
          if (times.duration) last.duration = last.duration || times.duration;
          if (times.fastest) last.fastest = last.fastest || times.fastest;
          continue;
        }

        if (/^\d+$/.test((team || "").trim())) team = "";

        if (out.length && out[out.length - 1].driver === driver) {
          const last = out[out.length - 1];
          last.team = last.team || team;
          if (times.duration) last.duration = last.duration || times.duration;
          if (times.fastest) last.fastest = last.fastest || times.fastest;
          if (p.duration) last.duration = last.duration || p.duration;
          if (p.fastest) last.fastest = last.fastest || p.fastest;
          continue;
        }

        out.push({
          pos: p.pos,
          driver: driver,
          team: team,
          duration: times.duration || p.duration || "",
          fastest: times.fastest || p.fastest || "",
        });
      }
      return out.map((r, i) => ({ pos: i + 1, ...r }));
    }

    const displayRows = buildDisplayPlacements(seasonPlacements || []);
    console.debug("displayRows sample", displayRows.slice(0, 10));

    const placementsHtml = displayRows.length
      ? `<table class="placements">
           <thead>
             <tr>
               <th>#</th><th>Fahrer</th><th>Team</th><th>Renndauer</th><th>Schnellste Runde</th>
             </tr>
           </thead>
           <tbody>
             ${displayRows
               .map(
                 (p, idx) =>
                   `<tr>
                      <td>${idx + 1}</td>
                      <td class="driver">${p.driver}</td>
                      <td class="team">${p.team}</td>
                      <td class="duration">${p.duration || ""}</td>
                      <td class="fastest">${p.fastest || ""}</td>
                    </tr>`,
               )
               .join("")}
           </tbody>
         </table>`
      : `<p>Keine Platzierungsdaten für Saison ${year} vorhanden.</p>`;

    // NEU: Mini‑Map. map_id > map_image (image is ignored, use map_id only)
    const mapSrc = t.map_id ? `maps/${t.map_id}.png` : null;
    const mapHTML = mapSrc
      ? `<img class="track-map" src="${mapSrc}" alt="Streckenkarte ${t.name}" onerror="console.warn('Map image failed to load: ' + this.src)">`
      : "";

    const debugMode = location.search.includes("debug=1");
    const debugHtml = debugMode
      ? `<section class="section">
           <h4>DEBUG: mapped seasons</h4>
           <pre style="white-space:pre-wrap;color:var(--muted);max-height:300px;overflow:auto">
${JSON.stringify(t.seasons, null, 2)}
           </pre>
         </section>`
      : "";

    // Markup: links großes Bild, rechts Titel + Rekord + Mini‑Map + Beschreibung
    const fictionalIds = [
      "senftenberg-see-rundkurs",
      "bodensee-ring-konstanz-stadtkurs",
      "breisgau-sprintkurs-freiburg",
      "nordküsten-kurzstrecke-schleswig-holstein",
    ];

    app.innerHTML = `
      <a class="back" href="#/">← Zurück</a>
      <section class="hero">
        <img src="${t.image}" alt="${t.name}" onerror="this.src='https://picsum.photos/seed/${t.id}/800/450'">
        <div class="track-side">
          <div class="track-info">
            <p class="description">${t.description || ""}</p>
          </div>
          ${
            !t.description && fictionalIds.includes(t.id)
              ? `
            <div class="desc-editor">
              <textarea id="desc-input" placeholder="Beschreibung hier einfügen..." rows="6" style="width:100%"></textarea>
              <div style="margin-top:8px"><button id="desc-save">Speichern</button> <button id="desc-export">Export</button></div>
            </div>
            `
              : ``
          }
        </div>
      </section>

      <section class="section track-bottom">
        <div class="col-left">
          <h3>Grand‑Prix‑Sieger der letzten 3 Saisons</h3>
          <ul class="winners">${winners}</ul>
         </div>
        <aside class="col-right">
          ${mapHTML}
        </aside>
      </section>

      <section class="section">
        <h3>Platzierungen — Saison ${year}</h3>
        ${placementsHtml}
      </section>

      ${debugHtml}
    `;

    // attach editor handlers (if present)
    const descTextarea = document.getElementById("desc-input");
    if (descTextarea) {
      const saveBtn = document.getElementById("desc-save");
      const exportBtn = document.getElementById("desc-export");
      saveBtn.addEventListener("click", () => {
        const v = descTextarea.value.trim();
        try {
          localStorage.setItem(`track_desc_${t.id}`, v);
        } catch (e) {
          console.warn("Could not save description:", e);
        }
        t.description = v;
        const descEl = document.querySelector(".description");
        if (descEl) descEl.textContent = v;
        const editor = document.querySelector(".desc-editor");
        if (editor) editor.remove();
      });
      exportBtn.addEventListener("click", () => {
        const payload = { id: t.id, description: descTextarea.value.trim() };
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `description-${t.id}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
    }

    console.info(
      `[renderTrack] Successfully rendered track page for '${t.name}'`,
    );
  } catch (err) {
    console.error(`[renderTrack] Error rendering track:`, err);
    app.innerHTML = `<p style="padding:18px">Fehler beim Anzeigen der Strecke: ${err.message}</p>`;
  }
}

function route() {
  const hash = location.hash.slice(1);
  
  // Update active tab styling
  updateActiveTab();
  
  if (hash.startsWith("track/")) {
    const trackId = decodeURIComponent(hash.split("/")[1]);
    console.info(`[route] Decoded track ID from hash: '${trackId}'`);
    return renderTrack(trackId);
  }

  if (hash === "/teams") {
    renderTeams();
    return;
  }
  renderGallery();
}

// Function to update active tab based on current hash
function updateActiveTab() {
  const hash = location.hash.slice(1) || '/';
  const tabs = document.querySelectorAll(".tabs .tab");
  tabs.forEach((tab) => {
    const href = tab.getAttribute('href').slice(1); // remove the # from href
    if (href === hash) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });
}

async function init() {
  const res = await fetch("data.json");
  DATA = await res.json();
  // restore any locally saved track descriptions (user edits)
  try {
    for (const t of DATA.tracks || []) {
      const saved = localStorage.getItem(`track_desc_${t.id}`);
      if (saved) t.description = saved;
    }
  } catch (e) {
    console.warn("Could not restore saved descriptions:", e);
  }
  // try to load full race data and merge placements
  try {
    const r2 = await fetch("data_full.json");
    DATA_FULL = await r2.json();
    applyFullDataToTracks(DATA_FULL);
    console.info("Applied data_full.json placements to tracks");
  } catch (err) {
    console.warn("data_full.json not available or failed to load:", err);
  }
  // also try to load original backup (if present) for more robust fallback parsing
  try {
    const r3 = await fetch("data_full.original.json");
    DATA_FULL_ORIG = await r3.json();
    console.info("Loaded data_full.original.json for fallback parsing");
  } catch (e) {
    DATA_FULL_ORIG = null;
  }
  // populate season select with real years from DATA
  const sel = document.getElementById("Saison");
  if (sel && DATA.seasons && DATA.seasons.length) {
    sel.innerHTML = "";
    for (const s of DATA.seasons) {
      const opt = document.createElement("option");
      opt.value = s.year;
      opt.textContent = s.season_name || `Saison ${s.season_no || s.year}`;
      sel.appendChild(opt);
    }
    // default selected year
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
  app.innerHTML = '<p style="padding:18px">Fehler beim Laden der Daten.</p>';
});
document.getElementById("Saison").addEventListener("change", function () {
  console.log(this.value);
});
const tabs = document.querySelectorAll(".tabs > a");
console.log("Found tabs: ", tabs);
tabs.forEach((tab) => {
  tab.addEventListener("click", (e) => {
    console.log("Tab clicked:", e.target.textContent);
    // Active class will be updated automatically by updateActiveTab() in route()
  });
});
