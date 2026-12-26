// Recommendation signals use elapsed listening time, not a seeked position.
let sessionSong;
function heard(t, now = performance.now()) {
  const s = sessionSong;
  if (!s || s.id !== t?.id || !s.running) return;
  if (!audio.seeking && audio.readyState >= 2) {
    const delta = audio.currentTime - s.position;
    s.seconds += Math.max(0, Math.min(delta, (now - s.time) / 1000));
  }
  s.time = now;
  s.position = audio.currentTime;
}
function listen(t) {
  if (!sessionSong || sessionSong.id !== t.id)
    sessionSong = {
      id: t.id,
      seconds: 0,
      duration: t.duration || audio.duration,
    };
  Object.assign(sessionSong, {
    running: true,
    position: audio.currentTime,
    time: performance.now(),
  });
}
function finishListen(skipped = false) {
  const s = sessionSong;
  if (!s) return;
  sessionSong = null;
  if (D[s.id]?.local) return;
  const signal =
    s.seconds >= Math.min(90, (s.duration || 200) * 0.72)
      ? 2
      : skipped && s.seconds < 20
        ? -3
        : s.seconds >= 35
          ? 1
          : 0;
  if (!signal) return;
  if (signal > 0 && D[s.id]?.artists?.length) {
    const habits = (st.habits ??= {});
    const slot = (habits[Math.floor(new Date().getHours() / 6)] ??= {});
    for (const artist of D[s.id].artists) {
      if (!artist.id) continue;
      const n = (slot[artist.id] || 0) + signal;
      delete slot[artist.id];
      slot[artist.id] = Math.min(12, n);
      if (Object.keys(slot).length > 100) delete slot[Object.keys(slot)[0]];
    }
  }
  const stamps = (st.heardAt ??= {});
  stamps[s.id] = Date.now();
  const scores = (st.signals ??= {});
  const score = Math.max(-9, Math.min(9, (scores[s.id] || 0) + signal));
  delete scores[s.id];
  scores[s.id] = score;
  if (Object.keys(scores).length > 300) {
    const oldest = Object.keys(scores)[0];
    delete scores[oldest];
    delete stamps[oldest];
  }
}
const languages = [
  "Hindi",
  "English",
  "Punjabi",
  "Tamil",
  "Telugu",
  "Bengali",
  "Marathi",
  "Malayalam",
  "Kannada",
  "Gujarati",
  "Bhojpuri",
  "Urdu",
];
let draft;
function selectedLanguages() {
  return (st.languages || (st.language ? [st.language] : [])).filter((code) =>
    languages.some((name) => name.toLowerCase() === code),
  );
}
function languageSummary() {
  const list = selectedLanguages().map((x) => x[0].toUpperCase() + x.slice(1));
  return list.length > 2
    ? list.length + " languages"
    : list.join(" + ") || "Auto";
}
function welcome() {
  draft = {
    langs: new Set(selectedLanguages()),
    level: st.discovery ?? 1,
    quality: st.quality || 160,
    vinyl: !!st.vinyl,
    background: st.background || "adaptive",
    motion: st.motion !== false,
    autoplay: !!st.autoplay,
  };
  setupStep(1);
}
function setupSteps(step) {
  return (
    '<div class="steps" aria-label="Step ' +
    step +
    ' of 5">' +
    "<i></i>".repeat(5) +
    "</div>"
  );
}
function setupStep(step) {
  if (step === 5) return editor(true);
  if (step === 3 || step === 4) {
    const visuals = step === 3;
    const options = (name, key, items) =>
      "<h3>" +
      name +
      '</h3><div class="selectors">' +
      items
        .map(([value, text]) => btn("setupPick " + key + " " + value, text))
        .join("") +
      "</div>";
    show(
      "Quick setup",
      '<section class="quick step' +
        step +
        '">' +
        setupSteps(step) +
        "<h1>" +
        (visuals ? "Your player" : "How do you listen?") +
        "</h1><p>" +
        (visuals
          ? "Choose a look for Now Playing."
          : "Quality changes apply to the next song.") +
        "</p>" +
        (visuals
          ? options("Artwork", "vinyl", [
              [false, "Immersive"],
              [true, "Vinyl"],
            ]) +
            options("Cover colours", "background", [
              ["adaptive", "Soft"],
              ["rich", "Rich"],
              ["plain", "Black"],
            ]) +
            options("Animations", "motion", [
              [true, "Smooth"],
              [false, "Reduced"],
            ])
          : options("Stream quality", "quality", [
              [96, "96 kbps"],
              [160, "160 kbps"],
              [320, "320 kbps"],
            ]) +
            options("When the queue ends", "autoplay", [
              [false, "Stop"],
              [true, "Play similar"],
            ]) +
            "<small>96 kbps uses less mobile data. Higher quality depends on the song.</small>") +
        '<div class="setupFoot">' +
        ic(
          "setupPage " + (step - 1),
          "ChevronLeft",
          "Previous step",
          "prevStep",
        ) +
        btn("setupPage " + (step + 1), "Next" + I("ChevronRight"), "butter") +
        "</div></section>",
    );
    syncDraft();
    return;
  }
  const more = step === 2;
  const levels = [
    ["Disc3", "Familiar", "More songs from artists you love"],
    ["Shuffle", "A little of both", "Your favourites alongside fresh finds"],
    ["Orbit", "Surprise me", "More artists you haven’t heard yet"],
  ];
  const body = more
    ? '<div class="mixLevels">' +
      levels
        .map(([icon, name, sub], i) =>
          btn(
            "discovery " + i,
            I(icon) + copy(name, sub) + I("Check"),
            "level",
          ),
        )
        .join("") +
      "</div>"
    : '<div class="languages">' +
      languages
        .map((name) =>
          btn("language " + name.toLowerCase(), I("Check") + name, "lang"),
        )
        .join("") +
      "</div>";
  show(
    "Quick setup",
    '<section class="quick step' +
      step +
      '">' +
      setupSteps(step) +
      '<div class="pressing" aria-hidden="true"><i></i><i></i><i></i></div>' +
      "<h1>" +
      (more ? "How adventurous?" : "What do you listen to?") +
      "</h1><p>" +
      (more
        ? "Choose how Hush mixes songs for you."
        : "Pick as many languages as you like.") +
      "</p>" +
      body +
      '<div class="setupFoot">' +
      (more
        ? ic("setupBack", "ChevronLeft", "Previous step", "prevStep")
        : btn("clearLanguages", "Automatic", "autoLang")) +
      btn(
        more ? "setupPage 3" : "setupNext",
        "Next" + I("ChevronRight"),
        "butter",
      ) +
      "</div>" +
      (window.HushAndroid && !more && !st.recent.length && !st.liked.length
        ? btn("restoreStart", "Import my library", "restoreStart") +
          '<input id="setupBackup" type="file" accept="application/json,.json" hidden>'
        : "") +
      (!more ? '<div id="setupDownload"></div>' : "") +
      "</section>",
  );
  const backup = sheet.querySelector?.("#setupBackup");
  if (backup)
    backup.onchange = () => {
      if (backup.files[0]) restoreBackup(backup.files[0]);
    };
  syncDraft();
}
function syncDraft() {
  for (const b of sheet.querySelectorAll('[data-do^="setupPick "]')) {
    const [, key, value] = b.dataset.do.split(" ");
    b.setAttribute("aria-pressed", String(String(draft[key]) === value));
  }
  for (const b of sheet.querySelectorAll(".lang,.level,.autoLang")) {
    const [action, value] = b.dataset.do.split(" ");
    b.setAttribute(
      "aria-pressed",
      String(
        action === "language"
          ? draft.langs.has(value)
          : action === "discovery"
            ? draft.level === +value
            : !draft.langs.size,
      ),
    );
  }
}
function startWelcome() {
  if (st.introduced && (!st.language || st.languages || st.offeredMulti))
    return;
  const first = !st.introduced && !savedContext() && !st.history.length;
  if (
    (first || (st.language && !st.languages)) &&
    !location.search &&
    !sheet.open &&
    view === "home"
  ) {
    welcome();
    st.offeredMulti = true;
  }
  st.introduced = true;
  save();
}
function enhancedLines(value) {
  const clock = (m, s) => Number(m) * 60 + Number(s);
  return value
    .split("\n")
    .flatMap((l) => {
      const match = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.+)/);
      if (!match) return [];
      const text = match[3];
      const words = Array.from(
        text.matchAll(/<(\d+):(\d+(?:\.\d+)?)>([^<]+)/g),
        (m) => [clock(m[1], m[2]), m[3]],
      );
      return [
        [
          clock(match[1], match[2]),
          text.replace(/<\d+:\d+(?:\.\d+)?>/g, ""),
          words,
        ],
      ];
    })
    .sort((a, b) => a[0] - b[0]);
}
function lyricCopy(line) {
  if (!line[2].length || line[2].map((w) => w[1]).join("") !== line[1])
    return esc(line[1]);
  return (
    '<span class="wordsTimed">' +
    line[2]
      .map((w) => '<span data-at="' + w[0] + '">' + esc(w[1]) + "</span>")
      .join("") +
    "</span>"
  );
}
function lyricPulse(row, seconds) {
  if (!row) return;
  for (const word of row.querySelectorAll("[data-at]"))
    word.classList.toggle("sung", +word.dataset.at <= seconds);
}

// User-selected audio is stored on this device. Browser object URLs are
// generated only at playback time and never exported or sent to the cloud.
let localStore, localPlaying;
function localTransaction(mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = localStore.transaction("files", mode);
    const result = fn(tx.objectStore("files"));
    tx.oncomplete = () => resolve(result?.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
async function openLocal() {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("hush-audio", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject(request.error);
  });
  localStore = db;
  for (const t of Object.values(st.local || {})) D[t.id] = t;
}
async function addAudio(files) {
  if (!files.length) return;
  let added = 0;
  for (const file of files) {
    if (
      !file.type.startsWith("audio/") ||
      !file.size ||
      !audio.canPlayType(file.type)
    )
      continue;
    const name = file.name.replace(/\.[^.]+$/, "").slice(0, 160);
    if (
      Object.values(st.local || {}).some(
        (t) => t.name === name && t.size === file.size,
      )
    )
      continue;
    const id = "local-" + crypto.randomUUID();
    try {
      await localTransaction("readwrite", (store) => store.put(file, id));
      st.local ??= {};
      st.local[id] = D[id] = {
        id,
        name,
        local: true,
        size: file.size,
        artists: [],
        album: {},
        streams: [],
      };
      added++;
    } catch {
      break;
    }
  }
  save();
  if (view === "library") render();
  toast(added + " of " + files.length + " files added");
}
function removeAudio(id) {
  if (cur()?.id === id) return toast("Switch tracks before removing this file");
  show(
    "Remove from this device?",
    copy(D[id].name) +
      "<p>This removes Hush’s copy and its entries in your playlists. The original file stays on your device.</p>" +
      btn("deleteAudio " + id, "Remove", "pill") +
      btn("close", "Cancel", "muted"),
  );
}
async function deleteAudio(id) {
  if (!D[id]?.local || cur()?.id === id) return;
  try {
    await localTransaction("readwrite", (store) => store.delete(id));
    st.index -= st.queue.slice(0, st.index).filter((k) => k === id).length;
    for (const key of ["recent", "liked", "queue", "original"])
      if (st[key]) st[key] = st[key].filter((k) => k !== id);
    for (const list of Object.values(st.lists))
      list.ids = list.ids.filter((k) => k !== id);
    delete st.plays[id];
    delete st.local[id];
    delete D[id];
    sheet.close();
    save();
    go("library");
    paint();
  } catch {
    toast("Couldn’t remove the file");
  }
}
async function playLocal(id, token) {
  isLoading = true;
  paint();
  try {
    const file = await localTransaction("readonly", (store) => store.get(id));
    if (token !== playToken) return;
    if (!file) throw Error();
    localPlaying = URL.createObjectURL(file);
    candidates = [localPlaying];
    tryStream();
  } catch {
    if (token !== playToken) return;
    isLoading = false;
    paint();
    toast("File missing. Add it again from Library.");
  }
}
function listeningAction(s) {
  const [cmd, id] = s.split(" ");
  switch (cmd) {
    case "restoreStart":
      $("#setupBackup").click();
      break;
    case "welcome":
      welcome();
      break;
    case "language":
      if (draft.langs.has(id)) draft.langs.delete(id);
      else draft.langs.add(id);
      syncDraft();
      break;
    case "clearLanguages":
      draft.langs.clear();
      syncDraft();
      break;
    case "setupNext":
      setupStep(2);
      break;
    case "setupBack":
      setupStep(1);
      break;
    case "discovery":
      draft.level = +id;
      syncDraft();
      break;
    case "setupPage":
      setupStep(+id);
      break;
    case "setupPick": {
      const v = s.split(" ")[2];
      draft[id] =
        id === "quality" ? +v : id === "background" ? v : v === "true";
      syncDraft();
      break;
    }
    case "setupSave":
      for (const k of ["quality", "vinyl", "background", "motion", "autoplay"])
        st[k] = draft[k];
      if (typeof applyPalette === "function") {
        applyPalette();
        document.body.classList.toggle("still", !st.motion);
        paint();
      }
      st.languages = [...draft.langs];
      st.language = st.languages[0] || "";
      st.discovery = draft.level;
      save();
      sheet.close();
      toast("Home updated");
      if (feed.loading) feed.pendingLanguage = true;
      else refreshFeed(true);
      break;
    case "hidePick": {
      const excluded = new Set(st.excluded || []);
      if (excluded.has(id)) excluded.delete(id);
      else excluded.add(id);
      st.excluded = [...excluded].slice(-500);
      save();
      sheet.close();
      updateTaste();
      toast(
        excluded.has(id)
          ? "Removed from recommendations"
          : "Back in recommendations",
      );
      break;
    }
    case "importAudio":
      $("#audioFiles").click();
      break;
    case "removeAudio":
      removeAudio(id);
      break;
    case "deleteAudio":
      deleteAudio(id);
      break;
    default:
      return false;
  }
  return true;
}
document.addEventListener("change", (e) => {
  if (e.target.id === "audioFiles") addAudio([...e.target.files]);
});
