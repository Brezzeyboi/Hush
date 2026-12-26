// Spotify supplies track credits. Playback and library entries always use Hush's catalogue.
function spotifyRef(text) {
  const match =
    /^(?:https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/|embed\/)?(track|album|playlist)\/|spotify:(track|album|playlist):)([a-z0-9]{22})\/?(?:[?#].*)?$/i.exec(
      text.trim(),
    );
  return match ? [(match[1] || match[2]).toLowerCase(), match[3]] : null;
}
function spotTrack(name, artist, ms) {
  const artists = String(artist || "")
    .split(/[,;]|\s+&\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  return {
    name: String(name || "")
      .trim()
      .slice(0, 200),
    artists,
    seconds: Number(ms) / 1000 || 0,
  };
}
function spotRows(entity) {
  const rows = entity.type === "track" ? [entity] : entity.trackList || [];
  return rows
    .filter((x) => !x.uri || x.uri.startsWith("spotify:track:"))
    .map((x) =>
      spotTrack(
        x.title || x.name,
        x.artists?.map((a) => a.name).join(";") || x.subtitle,
        x.duration,
      ),
    );
}
function csvRows(text) {
  return HushMeta.rows(text).map((x) =>
    spotTrack(
      x.trackname || x.track || x.title || x.name,
      x.artistnames || x.artistname || x.artists || x.artist,
      x.durationms || x.trackdurationms,
    ),
  );
}
const folded = (s) =>
  String(s)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
const songCore = (s) =>
  s
    .replace(/\s*[(\[]?(?:feat(?:uring)?\.?|ft\.?)\s+.*$/i, "")
    .replace(/\s*(?:[-–(]\s*)?from\s+["“].*$/i, "")
    .trim();
function matchScore(source, t) {
  if (
    !source.name ||
    !source.artists.length ||
    !t?.name ||
    t.local ||
    !t.streams?.length
  )
    return 0;
  const title = folded(songCore(source.name));
  if (!title || title !== folded(songCore(t.name))) return 0;
  const credited = new Set(
    t.artists.map((a) => folded(a.name)).filter(Boolean),
  );
  const hits = source.artists.filter((a) => credited.has(folded(a))).length;
  if (
    !credited.has(folded(source.artists[0])) ||
    hits < Math.ceil(source.artists.length / 2)
  )
    return 0;
  const diff =
    source.seconds && t.duration ? Math.abs(t.duration - source.seconds) : 0;
  if (diff > Math.min(8, Math.max(4, source.seconds * 0.025))) return 0;
  const film = source.name.match(/\bfrom\s+["“]([^"”]+)/i)?.[1];
  const albumBonus =
    film && folded(film) === folded(t.album?.name || "") ? 10 : 0;
  return (
    50 +
    hits * 10 +
    albumBonus +
    (folded(source.name) === folded(t.name) ? 6 : 0) -
    diff
  );
}
function bestMatch(row, options) {
  let best = null,
    score = 0;
  for (const t of options) {
    const s = matchScore(row, t);
    if (s > score) {
      best = t;
      score = s;
    }
  }
  return best;
}
async function resolveSpotify(row, alive) {
  if (!row.name || !row.artists[0]) return;
  const cached = bestMatch(row, Object.values(D));
  if (cached) return cached;
  const title = songCore(row.name);
  for (const query of [title + " " + row.artists[0], title]) {
    if (!alive()) return;
    const answer = await api(
      "search/songs?query=" + encodeURIComponent(query) + "&limit=24",
    );
    if (!alive()) return;
    const options = answer.results
      .filter((x) => idok(x.id) && !(x.id in Object.prototype))
      .map(track);
    const t = bestMatch(row, options);
    if (t) return t;
  }
}
window.receiveSpotify = (link) => {
  spotifyPanel();
  if (spotifyRef(link)) $("#spotifyForm input").value = link;
  else
    $("#spotStatus").textContent =
      "Share a full Spotify track, album or playlist link.";
};
function spotifyPanel() {
  show(
    "Import from Spotify",
    '<p class="reason">Paste a public track, album or playlist link. Hush checks the title, artist and duration against JioSaavn.</p>' +
      '<form id="spotifyForm"><label class="field">' +
      I("Link2") +
      '<input required aria-label="Spotify link" placeholder="open.spotify.com/…" maxlength="600" autocomplete="off" autocapitalize="off"></label>' +
      '<button class="pill wideButton">Find matches</button></form>' +
      '<input type="file" hidden id="csvInput" accept=".csv,text/csv">' +
      block("loadCsv", "Choose a playlist CSV", "Upload") +
      "<small>For private or long playlists, use a CSV with Track Name and Artist Name(s). Links can only show tracks in the public embed.</small>" +
      '<p id="spotStatus" role="status"></p>',
    "spotify",
  );
  const form = $("#spotifyForm"),
    file = $("#csvInput"),
    status = $("#spotStatus");
  const alive = () => form.isConnected && sheet.open;
  async function read(upload) {
    const ref = spotifyRef(form.querySelector("input").value);
    if (!upload && !ref) {
      status.textContent = "Use a full open.spotify.com link or Spotify URI.";
      return;
    }
    if (upload?.size > 4000000) {
      status.textContent = "Choose a CSV under 4 MB.";
      return;
    }
    form.querySelector("button").disabled = true;
    const csvButton = sheet.querySelector('[data-do="loadCsv"]');
    csvButton.disabled = true;
    status.textContent = "Reading track credits…";
    try {
      let rows,
        title,
        single = false;
      if (upload) {
        rows = csvRows(await upload.text());
        title = upload.name.replace(/\.csv$/i, "");
      } else {
        const response = await fetch("/spotify/" + ref.join("/"), {
          signal: AbortSignal.timeout(21000),
        });
        if (!response.ok) throw Error();
        const entity = HushMeta.parse(await response.text());
        if (entity.uri !== "spotify:" + ref.join(":")) throw Error();
        rows = spotRows(entity);
        title = entity.name;
        single = entity.type === "track";
      }
      if (!alive()) return;
      if (!rows.some((r) => r.name && r.artists.length)) throw Error();
      if (rows.length > 500) {
        status.textContent =
          "Split this playlist into CSVs of up to 500 songs.";
        return;
      }
      reviewMatches(rows, title, single);
    } catch {
      status.textContent = upload
        ? "Check the Track Name and Artist Name columns."
        : "Couldn’t read this public embed. Check the link or choose a CSV.";
    } finally {
      form.querySelector("button").disabled = false;
      csvButton.disabled = false;
    }
  }
  file.onchange = () => {
    if (file.files[0]) read(file.files[0]);
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    read();
  };
}
async function reviewMatches(rows, title, single) {
  show(
    "Match songs",
    '<div id="matches"><h3>' +
      esc(title) +
      '</h3><div class="matchBar"><i></i></div>' +
      '<p role="status"></p><div class="matchedList"></div><div class="matchActions"></div></div>',
  );
  const root = $("#matches"),
    status = root.querySelector("p"),
    list = root.querySelector(".matchedList"),
    bar = root.querySelector("i");
  const active = () => sheet.open && root.isConnected;
  let next = 0,
    done = 0,
    errors = 0;
  const out = new Array(rows.length),
    chosen = new Set();
  async function run() {
    while (active() && next < rows.length) {
      const i = next++,
        row = rows[i];
      try {
        out[i] = await resolveSpotify(row, active);
      } catch {
        errors++;
      }
      if (!active()) return;
      if (out[i]) chosen.add(out[i].id);
      done++;
      bar.style.transform = "scaleX(" + done / rows.length + ")";
      status.textContent =
        done + " of " + rows.length + " checked · " + chosen.size + " matched";
      if (next < rows.length)
        await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }
  await Promise.all([run(), run(), run()]);
  if (!active()) return;
  const seen = new Set();
  list.innerHTML = rows
    .map((r, i) => {
      const t = out[i];
      if (!t)
        return (
          '<div class="miss">' +
          copy(r.name || "Missing title", r.artists.join(", ")) +
          "<small>Skipped</small></div>"
        );
      if (seen.has(t.id)) return "";
      seen.add(t.id);
      return btn(
        "markMatch " + i,
        cover(t.image) + copy(t.name, names(t)) + I("Check"),
        "matchSong",
      );
    })
    .join("");
  if (errors) status.textContent += " · " + errors + " lookups failed";
  const actions = root.querySelector(".matchActions");
  actions.innerHTML =
    (chosen.size ? btn("keepMatches", "", "pill wideButton") : "") +
    btn("retryImport", "Try another link", "pill ghost wideButton");
  const add = actions.querySelector('[data-do="keepMatches"]');
  actions.querySelector('[data-do="retryImport"]').onclick = spotifyPanel;
  if (!add) return;
  function refresh() {
    add.disabled = !chosen.size;
    add.textContent = single
      ? "Save to Liked songs"
      : "Create playlist · " + chosen.size;
  }
  list.querySelectorAll(".matchSong").forEach((b) => {
    b.setAttribute("aria-pressed", "true");
    b.onclick = () => {
      const id = out[+b.dataset.do.split(" ")[1]].id;
      if (chosen.has(id)) chosen.delete(id);
      else chosen.add(id);
      b.setAttribute("aria-pressed", String(chosen.has(id)));
      refresh();
    };
  });
  refresh();
  add.onclick = () => {
    const ids = uniq(out.filter((t) => chosen.has(t?.id)).map((t) => t.id));
    if (!ids.length) return;
    const id = single ? "liked" : "p" + Date.now();
    if (single) st.liked = uniq(ids.concat(st.liked));
    else
      st.lists[id] = {
        id,
        name: String(title || "From Spotify").slice(0, 60),
        ids,
        art: D[ids[0]].image || -1,
        customArt: true,
      };
    indexTracks();
    save();
    updateTaste();
    sheet.close();
    tab = "Playlists";
    go("mix", id);
    toast(single ? "Saved to Liked songs" : ids.length + " songs saved");
  };
}
function connectAction(value) {
  if (typeof roomAction === "function" && roomAction(value)) return true;
  const [cmd, id] = value.split(" ");
  switch (cmd) {
    case "imports":
      show(
        "Import music",
        block("spotify", "Spotify link or CSV", "ListMusic") +
          block("importLink", "JioSaavn playlist", "Link2") +
          block("data", "Backups and imports", "FolderHeart"),
        "imports",
      );
      break;
    case "spotify":
      spotifyPanel();
      break;
    case "loadCsv":
      $("#csvInput").click();
      break;
    case "route":
      selectRoute(id);
      break;
    case "btSettings":
      HushAndroid.bluetooth();
      break;
    case "systemSettings":
      HushAndroid.systemSettings();
      break;
    case "pinPlayer":
      HushAndroid.pinPlayer();
      break;
    case "volume":
      openVolume();
      break;
    default:
      return false;
  }
  return true;
}

let routeGeneration = 0;
async function refreshOutputs() {
  const box = $("#outputs");
  if (!box || !sheet.open) return;
  const generation = ++routeGeneration;
  if (window.HushAndroid?.outputs) {
    const state = JSON.parse(HushAndroid.outputs());
    const disabled = selected && audio !== standardAudio;
    box.innerHTML =
      head("Audio output") +
      (disabled
        ? "<small>Local files and audio effects follow Android’s current output.</small>"
        : "") +
      [{ id: 0, name: "Follow Android" }, ...state.list]
        .map((d) => {
          const active = state.active === d.id,
            picked = state.selected === d.id;
          const sub = active
            ? "Playing here"
            : picked && !disabled
              ? "Preferred"
              : d.kind === d.name
                ? ""
                : d.kind;
          return btn(
            "route " + d.id,
            I(d.kind === "Bluetooth" ? "Bluetooth" : "Smartphone") +
              copy(d.name, sub) +
              (active || (picked && !disabled) ? I("Check") : ""),
            "simple outputRow" + (active ? " on" : ""),
          );
        })
        .join("") +
      block("btSettings", "Bluetooth settings", "Bluetooth") +
      '<div class="sBreak"></div>';
  } else if (navigator.mediaDevices && typeof audio.setSinkId === "function") {
    let outputs = [];
    try {
      outputs = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === "audiooutput" && d.deviceId,
      );
    } catch {}
    if (generation !== routeGeneration || !box.isConnected) return;
    box.innerHTML =
      head("Audio output") +
      outputs
        .map((d, i) =>
          btn(
            "webRoute " + i,
            I("Devices") +
              copy(d.label || "Output " + (i + 1)) +
              (audio.sinkId === d.deviceId ? I("Check") : ""),
            "simple outputRow",
          ),
        )
        .join("") +
      (navigator.mediaDevices.selectAudioOutput
        ? block("systemRoute", "Choose an output", "Bluetooth")
        : "") +
      (!outputs.length
        ? "<small>Connect headphones in system Bluetooth settings.</small>"
        : "");
    box
      .querySelectorAll('[data-do^="webRoute "]')
      .forEach((b, i) => (b.onclick = () => webRoute(outputs[i])));
    const choose = box.querySelector('[data-do="systemRoute"]');
    if (choose) choose.onclick = () => webRoute();
  }
}
async function webRoute(device) {
  try {
    const target = device || (await navigator.mediaDevices.selectAudioOutput());
    await audio.setSinkId(target.deviceId);
    refreshOutputs();
  } catch (e) {
    if (e.name !== "AbortError")
      toast("Select this device in system audio settings");
  }
}
function selectRoute(id) {
  if (selected && audio !== standardAudio) return HushAndroid.bluetooth();
  HushAndroid.route(+id);
}
window.addEventListener("focus", refreshOutputs);
navigator.mediaDevices?.addEventListener?.("devicechange", refreshOutputs);
