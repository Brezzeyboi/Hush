"use strict";
const $ = (s) => document.querySelector(s),
  page = $("#page"),
  player = $("#player"),
  sheet = $("#sheet"),
  mini = $("#mini");
let audio = $("#audio"), selected=false;
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const decode = (s) =>
  String(s || "").replace(
    /&(?:amp|quot|apos|#039|#39|#x27|#34|nbsp);/gi,
    (k) =>
      ({ "&amp;": "&", "&quot;": '"', "&#34;": '"', "&nbsp;": " " })[k] || "'",
  );
const idok = (id) => /^[\w-]+$/.test(String(id)),
  url = (s) =>
    typeof s === "string" &&
    /^https:\/\/([\w-]+\.)*(saavncdn\.com|jiosaavn\.com)\//i.test(s)
      ? s
      : "";
function btn(action, content, c = "", label = "") {
  return (
    '<button type="button" data-do="' +
    esc(action) +
    '" class="' +
    c +
    '" ' +
    (label ? 'aria-label="' + esc(label) + '"' : "") +
    ">" +
    content +
    "</button>"
  );
}
const ic = (a, n, label, c = "") => btn(a, I(n), c, label);
const time = (t) =>
  Math.floor((+t || 0) / 60) +
  ":" +
  String(Math.floor((+t || 0) % 60)).padStart(2, "0");
const head = (title, end = "") =>
  '<div class="between section"><h2>' + esc(title) + "</h2>" + end + "</div>";
const copy = (title, sub = "") =>
  '<span class="grow"><b class="cut">' +
  esc(title) +
  "</b>" +
  (sub ? '<small class="cut">' + esc(sub) + "</small>" : "") +
  "</span>";
const eq = '<span class="eq"><i></i><i></i><i></i></span>';
const status = (text) => '<div class="space">' + esc(text) + "</div>";
const back = () => ic("back", "ChevronLeft", "Back");
const names = (t) =>
  t.local ? "On device" : t.artists.map((a) => a.name).join(", ") || "Unknown artist";
const uniq = (a) => [...new Set(a)];
let timer;
function toast(s) {
  let el = $("#notice");
  (sheet.open ? sheet : document.body).append(el);
  el.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ""), 3300);
}
function cover(x = -1, cls = "", extra = "") {
  const pic = typeof x === "string" ? url(x) : "";
  const n = Number.isInteger(x) ? Math.max(0, Math.min(9, x + 1)) : 0;
  return (
    '<span class="art ' +
    (pic ? "remote" : "artwork" + n) +
    " " +
    cls +
    '">' +
    (pic
      ? '<img alt="" decoding="async" src="' +
        esc(pic) +
        '" referrerpolicy="no-referrer" draggable="false" onerror="this.remove()">'
      : "") +
    extra +
    "</span>"
  );
}
let D,
  M,
  initial,
  shown = [],
  group = "",
  view = "home",
  param = "",
  tab = "Playlists",
  stack = [],
  query = "",
  mode = "songs",
  debounce,
  request = 0,
  morePage = 1,
  result = [],
  findError = false,
  waiting = false,
  libFilter = "",
  activeCollection,
  playToken = 0,
  played = false,
  pendingTime = 0,
  earlyTab = "";
const read = () => {
  try {
    return JSON.parse(localStorage.getItem("hush3")) || {};
  } catch {
    return {};
  }
};
const st = {
  liked: [],
  lists: {},
  saved: [],
  artists: [],
  albums: [],
  recent: [],
  recentMix: [],
  plays: {},
  history: [],
  queue: [],
  index: 0,
  origin: "",
  resume: {},
  repeat: 0,
  shuffle: false,
  vinyl: false,
  wave: false,
  quality: 160,
  minutes: {},
  ...read(),
};
function save() {
  const used = new Set([
    st.pin,
    st.lastTrack?.id,
    ...st.liked,
    ...st.queue,
    ...st.recent,
    ...Object.values(st.visited || {}).flatMap((p) => p.ids),
    ...Object.keys(st.plays),
    ...st.saved.flatMap((k) => M[k]?.ids || []),
    ...Object.values(st.lists).flatMap((v) => v.ids),
  ]);
  st.extra = Object.fromEntries(
    [...used].filter((i) => !initial.has(i) && D[i] && !D[i].local).map((i) => [i, D[i]]),
  );
  try {
    localStorage.setItem("hush3", JSON.stringify(st));
  } catch {
    try {
      localStorage.removeItem("hush-discovery-1");
      localStorage.setItem("hush3", JSON.stringify(st));
    } catch {
      toast("Browser storage is full. Changes may not persist.");
    }
  }
}
const cur = () => D[st.queue[st.index]];
const collection = (id) =>
  id === "liked"
    ? { name: "Liked songs", art: 6, id, ids: st.liked }
    : st.lists[id] || M[id];
const byArtist = (id) =>
  Object.values(D).filter((t) => t.artists.some((a) => a.id === id));
const base = "https://saavn.sumit.co/api/";
async function api(path, timeoutMs=25000) {
  const r = await fetch(base + path, {
    signal: AbortSignal.timeout(timeoutMs),
    referrerPolicy: "no-referrer",
  });
  if (!r.ok) throw Error("Catalogue unavailable");
  const j = await r.json();
  if (!j.success || !j.data) throw Error("No response");
  return j.data;
}
function entity(x) {
  return {
    id: String(x.id),
    name: decode(x.name),
    image: url(x.image?.at(-1)?.url),
    year: x.year,
    sub: decode(x.artists?.primary?.[0]?.name || x.type),
  };
}
function track(t) {
  if (!t?.id || !idok(t.id)) return;
  const x = entity(t),
    variants = (t.downloadUrl || []).filter(v =>
      ["96kbps", "160kbps", "320kbps"].includes(v.quality) && url(v.url)),
    streams = variants.map(v => v.url),
    rates = variants.map(v => parseInt(v.quality, 10));
  if (!streams.length) return D[x.id];
  return (D[x.id] = {
    ...x,
    streams,
    rates,
    audience: Math.max(0,Number(t.playCount)||0),
    language: String(t.language || "").toLowerCase(),
    link: url(t.url),
    duration: Number(t.duration) || 0,
    album: { id: String(t.album?.id || ""), name: decode(t.album?.name) },
    artists: (t.artists?.primary?.length ? t.artists.primary :
      (t.artists?.all || []).filter(a=>/singer|primary/i.test(a.role))).filter(a=>idok(a.id)).map(entity),
  });
}
function tracks(a) {
  return (a || [])
    .map(track)
    .filter(Boolean)
    .map((t) => t.id);
}
const entities = { albums: {}, artists: {}, playlists: {} };
function indexTracks() {
  for (let t of Object.values(D)) {
    for (let a of t.artists)
      if (a.id && (!entities.artists[a.id]?.image || a.image))
        entities.artists[a.id] = a;
    let a = t.album;
    if (a?.id)
      entities.albums[a.id] ??= {
        id: String(a.id),
        name: decode(a.name),
        image: t.image,
        year: t.year,
        sub: names(t),
      };
  }
  for (let [k, a] of [
    ["albums", st.albums],
    ["artists", st.artists],
    ["playlists", st.saved.map((x) => M[x]).filter(Boolean)],
  ])
    for (let v of a) entities[k][v.id] = v;
}
function song(id, i, album = false) {
  let t = D[id];
  if (!t) return "";
  return (
    '<div class="track">' +
    btn(
      "song " + i,
      cover(t.image || entities.albums[t.album?.id]?.image) +
        copy(shortName(t.name), names(t)) +
        (cur()?.id === id && !audio.paused ? eq : "") +
        (album ? "<small>" + time(t.duration) + "</small>" : ""),
      "grow left",
    ) +
    ic("menu " + id, "Ellipsis", "Options for " + t.name, "more") +
    "</div>"
  );
}
function rows(ids, origin, album = false) {
  shown = ids.filter((i) => D[i]);
  group = origin;
  return shown.map((id, i) => song(id, i, album)).join("");
}
function mixRow(id) {
  let x = collection(id);
  return (
    '<div class="track">' +
    btn(
      "mix " + id,
      cover(
        x.art,
        "",
        id === "liked" ? '<span class="fav">' + I("Heart") + "</span>" : "",
      ) +
        copy(x.name, x.ids.length + (x.ids.length === 1 ? " song" : " songs")) +
        (st.origin === id && !audio.paused ? eq : ""),
      "grow left",
    ) +
    ic("listmenu " + id, "Ellipsis", "Playlist options", "more") +
    "</div>"
  );
}
const block = (a, title, icon, detail = "") =>
  btn(
    a,
    (icon ? I(icon) : "") +
      '<span class="grow cut">' +
      esc(title) +
      "</span><small>" +
      esc(detail) +
      "</small>" +
      I("ChevronRight"),
    "simple",
  );
function entry(v, k) {
  return (
    '<div class="track">' +
    btn(
      "detail " + k + " " + v.id,
      cover(v.image || v.art, k === "artists" ? "round" : "") +
        copy(v.name, k === "artists" ? "Artist" : v.sub || "Playlist") +
        I("ChevronRight"),
      "left grow",
    ) +
    "</div>"
  );
}
function library() {
  let tabs = ["Playlists", "Albums", "Artists"];
  if (localStore) tabs.push("On device");
  return (
    "<header><h1>Library</h1>" +
    '<div class="row">' +
    ic("imports", "Link2", "Import music") +
    ic("create", "Plus", "New playlist") +
    "</div>" +
    '</header><div class="tabs">' +
    tabs.map((k) => btn("tab " + k, k, k === tab ? "active" : "")).join("") +
    '</div><div class="lib">' +
    (tab === "On device" ? localLibrary() : tab === "Playlists"
      ? uniq(["liked", ...Object.keys(st.lists), ...st.saved])
          .filter((i) => collection(i))
          .map(mixRow)
          .join("")
      : st[tab.toLowerCase()]
          .map((v) => entry(v, tab.toLowerCase()))
          .join("") ||
        status(
          "Your " +
            (tab === "Artists" ? "followed artists" : "saved albums") +
            " will appear here.",
        ) + btn("search", "Explore music", "pill")) +
    "</div>"
  );
}
function search() {
  return (
    "<header><h1>Search</h1>" +
    (param === "moods" ? back() : "") +
    '</header><label class="field">' +
    I("Search") +
    '<input id="q" type="search" maxlength="100" placeholder="Songs, artists, albums" autocomplete="off" value="' +
    esc(query) +
    '" aria-label="Search music">' + ic("clearQuery","X","Clear search","clearQuery") + '</label><div id="results"></div>'
  );
}
function results() {
  if (afterReturn(results)) return;
  let box = $("#results");
  if (!box) return;
  if (!query.trim()) {
    let h = st.history;
    box.innerHTML =
      (h.length
        ? head("Recent searches", btn("clear", "Clear", "muted")) +
          h
            .slice(0, 4)
            .map(
              (q, i) =>
                '<div class="track">' +
                btn("history " + i, I("History") + copy(q), "left grow") +
                ic("forget " + i, "X", "Remove search") +
                "</div>",
            )
            .join("")
        : discoverSearch()) + moods();
    return;
  }
  let items =
    mode === "songs"
      ? rows(result, "search")
      : result.map((v) => entry(v, mode)).join("");
  if (box.dataset.mode !== mode || !box.querySelector(".matches")) {
    box.dataset.mode = mode;
    box.innerHTML =
      '<div class="tabs">' +
      ["songs", "albums", "artists", "playlists"]
        .map((k) =>
          btn(
            "mode " + k,
            k[0].toUpperCase() + k.slice(1),
            k === mode ? "active" : "",
          ),
        )
        .join("") +
      '</div><div class="matches"></div>';
  }
  box.querySelector(".matches").innerHTML =
    (findError
      ? '<p class="muted">Live search unavailable. Showing local matches.</p>' +
        btn("retry", "Retry", "muted")
      : "") +
    items +
    (waiting
      ? status("Searching JioSaavn…")
      : !items
        ? status("No matches. Try another spelling.")
        : morePage && !findError
          ? btn("more", "Load more", "pill ghost")
          : "");
}
function remember() {
  let q = query.trim();
  if (q) {
    st.history = uniq([q, ...st.history]).slice(0, 12);
    save();
  }
}
function look(append = false, delay = 0) {
  let key = ++request,
    q = query.trim(),
    type = mode;
  clearTimeout(debounce);
  findError = false;
  if (!append) {
    morePage = 1;
    let src =
      mode === "songs" ? Object.values(D) : Object.values(entities[mode]);
    let matches = src.filter((t) =>
      (t.name + " " + (t.artists ? names(t) : ""))
        .toLowerCase()
        .includes(q.toLowerCase()),
    );
    result = mode === "songs" ? matches.map((t) => t.id) : matches;
  }
  waiting = !!q;
  results();
  if (!q) return;
  debounce = setTimeout(async () => {
    try {
      let data = await api(
        "search/" +
          type +
          "?query=" +
          encodeURIComponent(q) +
          "&page=" +
          morePage +
          "&limit=20",
      );
      if (request !== key) return;
      let list = data.results || [],
        found =
          type === "songs"
            ? tracks(list)
            : list.filter((v) => idok(v.id)).map(entity);
      if (type === "songs") indexTracks();
      else for (let x of found) entities[type][x.id] = x;
      result = [
        ...new Map(
          (append ? [...result, ...found] : [...found, ...result]).map((x) => [
            x.id || x,
            x,
          ]),
        ).values(),
      ];
      if (type === "songs") {
        let seen = new Set();
        result = result.filter((id) => {
          let t = D[id],
            key = t.name + "|" + names(t) + "|" + t.duration;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      morePage = morePage * 20 < data.total && list.length ? morePage + 1 : 0;
    } catch {
      if (request !== key) return;
      findError = true;
    }
    waiting = false;
    const incoming =
      !append && view === "search" && !page.querySelector(".matches .track");
    results();
    if (incoming) revealCards(page.querySelector(".matches"));
  }, delay);
}
function collectionPage(kind, art, title, description, menu, actions, body) {
  return (
    '<div class="bar collectionBar">' +
    back() +
    '<b class="cut">' +
    esc(kind) +
    "</b>" +
    (menu || '<span class="menuSpace"></span>') +
    "</div>" +
    '<div class="coverDock">' +
    art +
    "</div>" +
    '<div class="collectionInfo"><h1>' +
    esc(title) +
    "</h1>" +
    description +
    "</div>" +
    '<div class="collectionActions">' +
    actions +
    "</div>" +
    '<div class="collectionTracks">' +
    body +
    "</div>"
  );
}
function runtime(ids) {
  const seconds = ids.reduce((s, i) => s + (D[i]?.duration || 0), 0);
  return (
    "<small>" +
    ids.length +
    (ids.length === 1 ? " song · " : " songs · ") +
    Math.round(seconds / 60) +
    " min</small>"
  );
}
function playlist(id) {
  const p = collection(id);
  if (!p) return back() + status("Playlist unavailable");
  const own = !!st.lists[id],
    liked = id === "liked";
  const kind = own
    ? "Your playlist"
    : liked
      ? "Library"
      : p.generated
        ? "Personal mix"
        : p.remote
          ? "JioSaavn playlist"
          : "Mix";
  const art = cover(
    p.art,
    "",
    liked ? '<span class="fav">' + I("Heart") + "</span>" : "",
  );
  const saveList = own
    ? ic("addsearch", "Plus", "Find songs to add")
    : liked
      ? ""
      : ic(
          "keep " + id,
          st.saved.includes(id) ? "BookmarkCheck" : "Bookmark",
          st.saved.includes(id)
            ? "Remove playlist from library"
            : "Save playlist",
        );
  const playing = st.origin === id && !audio.paused;
  const more = p.nextPage
    ? btn("moreTracks " + id, "Load more songs", "pill ghost")
    : "";
  return collectionPage(
    kind,
    art,
    p.name,
    runtime(p.ids),
    ic("listmenu " + id, "Ellipsis", "Playlist options"),
    saveList +
      btn(
        "start " + id,
        playing
          ? I("Pause") + "Pause"
          : I("Play") + (st.resume[id] ? "Resume" : "Play"),
        "pill fill",
      ) +
      ic("random", "Shuffle", "Shuffle playlist"),
    rows(p.ids, id) + more ||
      status("Use the song menu to add tracks here.") +
        btn("search", "Find music", "pill"),
  );
}
const pendingLists = new Set();
async function loadPlaylistPage(id) {
  const list = collection(id);
  if (!list?.nextPage || pendingLists.has(id)) return;
  const next = list.nextPage;
  pendingLists.add(id);
  const button = lastTap;
  if (button) {
    button.textContent = "Loading…";
    button.disabled = true;
  }
  try {
    const data = await api("playlists?id=" + encodeURIComponent(id) +
      "&limit=100&page=" + next);
    if (collection(id) !== list) return;
    const ids = uniq([...list.ids, ...tracks(data.songs)]);
    list.nextPage = ids.length > list.ids.length &&
      (next - 1) * 100 + (data.songs?.length || 0) < data.songCount
      ? next + 1 : 0;
    list.ids = ids;
    indexTracks();
    if (st.saved.includes(id)) {
      st.remote ??= {};
      st.remote[id] = list;
      save();
    }
    if (view === "mix" && param === id) settleCollection(playlist(id));
  } catch {
    toast("Couldn’t load more songs. Try again.");
  } finally {
    pendingLists.delete(id);
    if (button?.isConnected) {
      button.disabled = false;
      button.textContent = "Load more songs";
    }
  }
}
function remotePlaylist(id, failed = false) {
  const item = entities.playlists[id] || M[id];
  const message = failed ? "Playlist unavailable." : "Loading tracks…";
  const retry = failed ? btn("refresh", "Retry", "pill ghost") : "";
  shown = [];
  if (!item) return back() + status(message) + retry;
  return collectionPage(
    "JioSaavn playlist",
    cover(item.image || item.art),
    item.name,
    '<small role="status">' + message + "</small>",
    "",
    retry,
    "",
  );
}
function detailPage(k, id, ids, pending, failed) {
  const v = entities[k][id],
    artist = k === "artists",
    saved = st[k].some((x) => x.id === id);
  const controls =
    (artist
      ? btn("toggleSave", saved ? "Following ✓" : "Follow", "pill ghost")
      : ic(
          "toggleSave",
          saved ? "BookmarkCheck" : "Bookmark",
          saved ? "Remove album" : "Save album",
        )) +
    (st.origin === k + id && !audio.paused
      ? ic("playall", "Pause", "Pause", "circle fill")
      : ic("playall", "Play", "Play all", "circle fill")) +
    ic("random", "Shuffle", artist ? "Shuffle artist" : "Shuffle album");
  const intro = artist
    ? head("In your library") +
      btn(
        "artistliked",
        cover(6, "", '<span class="fav">' + I("Heart") + "</span>") +
          copy(likedCount(id)) +
          I("ChevronRight"),
        "simple",
      ) +
      head(ids.some((i) => st.plays[i]) ? "Played by you & more" : "Songs")
    : "";
  const sub = [v.sub, v.year].filter(Boolean).join(" · ");
  const meta = artist
    ? ""
    : (sub ? '<small class="cut">' + esc(sub) + "</small>" : "") +
      (!ids.length && pending
        ? "<small>Loading tracks…</small>"
        : runtime(ids));
  return collectionPage(
    artist ? "Artist" : "Album",
    cover(v.image, artist ? "round" : ""),
    v.name,
    meta,
    ic("detailmenu", "Ellipsis", "More"),
    controls,
    intro +
      rows(ids, k + id, !artist) +
      (pending
        ? artist || ids.length
          ? status("Loading tracks…")
          : ""
        : failed
          ? status("Couldn’t load the full selection.") +
            btn("refresh", "Retry", "pill ghost")
          : !ids.length
            ? status("No playable tracks available.")
            : "") +
      (artist ? albumShelf(ids) : ""),
  );
}
// Keep the original header and its running animations while live rows arrive.
function settleCollection(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const dock = page.querySelector(".coverDock");
  if (!dock || !template.content.querySelector(".coverDock")) {
    page.innerHTML = html;
    return;
  }
  const reveal = !page.querySelector(".collectionTracks .track");
  for (const cls of [
    ".collectionBar",
    ".collectionInfo",
    ".collectionActions",
    ".collectionTracks",
  ]) {
    const current = page.querySelector(cls);
    const next = template.content.querySelector(cls);
    if (current.innerHTML !== next.innerHTML)
      current.replaceChildren(...next.childNodes);
  }
  dockCover();
  if (reveal) {
    rise(page.querySelector(".collectionActions"), 6, 0, 265);
    revealCards(page.querySelector(".collectionTracks"));
  }
}
let loadId = 0;
async function detail(k, id, cached) {
  // On Back use the exact ordered tracks that produced the album grid.
  // Opening a new page still fetches a fresh selection.
  if (cached?.length) {
    page.innerHTML = detailPage(k, id, cached, false, false);
    return;
  }
  let key = ++loadId,
    local =
      k === "artists"
        ? byArtist(id)
        : Object.values(D).filter((t) => String(t.album?.id) === id);
  let ids = local.map((t) => t.id),
    failed = false;
  page.innerHTML =
    k === "playlists"
      ? remotePlaylist(id)
      : detailPage(k, id, ids, true, false);
  try {
    let d = await api(
      k === "artists"
        ? "artists/" + id + "/songs?page=0&limit=30"
        : k + "?id=" + id + (k === "playlists" ? "&limit=100" : ""),
    );
    if (key !== loadId) return;
    let list = tracks(d.songs);
    indexTracks();
    if (k === "playlists") {
      if (!list.length) throw Error();
      M[id] = {
        id,
        name: decode(d.name),
        art:
          entities.playlists[id]?.image ||
          entities.playlists[id]?.art ||
          url(d.image?.at(-1)?.url),
        ids: uniq(list),
        nextPage: d.songCount > d.songs.length ? 2 : 0,
        remote: true,
      };
      view = "mix";
      param = id;
      settleCollection(playlist(id));
      return;
    }
    if (list.length) ids = k === "artists" ? uniq([...list, ...ids]) : list;
  } catch {
    failed = true;
  }
  if (key !== loadId) return;
  if (k === "artists")
    ids.sort((a, b) => (st.plays[b] || 0) - (st.plays[a] || 0));
  settleCollection(
    k === "playlists"
      ? remotePlaylist(id, true)
      : detailPage(k, id, ids, false, failed),
  );
}
function render(cached) {
  ++loadId;
  selectDestination(roots.includes(view) ? view : stack[0]?.[0] || "home");
  if (view === "home") {
    buildFeed();
    page.innerHTML = home();
    bindFeature(page.querySelector(".feature"));
  }
  if (view === "library") page.innerHTML = library();
  if (view === "search") {
    page.innerHTML = search();
    results();
  }
  if (view === "mix") page.innerHTML = playlist(param);
  if (["albums", "artists", "playlists"].includes(view))
    detail(view, param, cached);
  dockCover();
  window.refreshDesktop?.();
}
function go(k, id = "", restore = null) {
  const trip = preRoute(k, restore);
  if (k === "search" && id === "moods" && !restore)
    trip.origin.fromMoods = true;
  if (restore?.fromMoods && k === "search") {
    clearTimeout(debounce);
    ++request;
    query = "";
    mode = "songs";
    result = [];
    waiting = false;
  }
  if (sheet.open) sheet.close();
  if (player.classList.contains("open")) {
    hidePlayer();
    history.replaceState({}, "");
  }
  if (!restore) {
    if (
      ["home", "library", "search"].includes(k) &&
      !(k === "search" && id === "moods")
    )
      stack = [];
    else {
      stack.push([view, param, trip.origin]);
      history.pushState({ detail: true }, "");
    }
  }
  view = k;
  param = id;
  render(restore?.ids);
  page.scrollTop = 0;
  postRoute(trip);
}
// Keep a bounded envelope per track. For a complete timeline, decode a
// downsampled copy once on demand, then discard all PCM except 68 RMS bins.
const waveBins = 68;
const envelopes=new Map();
const completeWaves=new Set();
function rememberWave(id,levels){
  if(!envelopes.has(id) && envelopes.size>=48){
    const oldest=envelopes.keys().next().value;
    envelopes.delete(oldest);
    completeWaves.delete(oldest);
  }
  envelopes.set(id,levels);
}
function measureWave(id,p,analyser,samples) {
  let levels=envelopes.get(id);
  if(!levels) rememberWave(id,levels=new Float32Array(waveBins));
  const bin=Math.min(waveBins-1,Math.max(0,Math.floor(p*waveBins)));
  analyser.getFloatTimeDomainData(samples);
  let sum=0;
  for(const x of samples) sum+=x*x;
  // Soft compression preserves dynamics in loud masters.
  const rms=Math.sqrt(sum/samples.length);
  levels[bin]=Math.max(levels[bin],rms/(rms+.22));
  return bin;
}
function analyseBins(buffer) {
  const channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
  const values=Array.from({length:waveBins},(_,i)=>{
    const start=Math.floor(i*buffer.length/waveBins);
    const stop=Math.floor((i+1)*buffer.length/waveBins);
    let sum=0;
    for(const ch of channels) for(let j=start;j<stop;j++) sum+=ch[j]*ch[j];
    return 10*Math.log10(1e-9+sum/Math.max(1,(stop-start)*channels.length));
  });
  const sorted=[...values].sort((a,b)=>a-b);
  const top=sorted[Math.floor(waveBins*.96)];
  const base=Math.max(top-18,Math.min(top-3,sorted[Math.floor(waveBins*.09)]));
  return Float32Array.from(values,n=>n < -65 ? 0 : .14+.86*Math.max(0,Math.min(1,(n-base)/(top-base))));
}
let analysisJob, waveFrame=0;
async function prepareWave(t) {
  if(analysisJob && analysisJob.id!==t.id) analysisJob.abort();
  if(!st.wave || !window.OfflineAudioContext || document.hidden ||
     completeWaves.has(t.id) || analysisJob?.id===t.id) return;
  const cachedKey="hush-wave-2-"+t.id;
  try {
    const arr=JSON.parse(localStorage.getItem(cachedKey));
    if(Array.isArray(arr)&&arr.length===waveBins&&arr.every(n=>Number.isFinite(n)&&n>=0&&n<=1)) {
      rememberWave(t.id,Float32Array.from(arr));
      completeWaves.add(t.id);
      return;
    }
  }catch{}
  if(!played || !audio.src)return;
  const task=analysisJob=new AbortController();
  task.id=t.id;
  if((!t.local && navigator.connection?.saveData) || audio.duration>540 || t.duration>540) return;
  const source=t.local ? audio.src : url(t.streams[t.rates?.indexOf(96)] || audio.src);
  if(!source) return;
  try {
    const request=src=>fetch(src,{signal:task.signal,referrerPolicy:"no-referrer",credentials:"omit"});
    let res=await request(source).catch(()=>null);
    if(!res?.ok && !task.signal.aborted && audio.src!==source && url(audio.src))
      res=await request(audio.src);
    if(!res?.ok || +res.headers.get("Content-Length")>14000000) {task.abort();return;}
    const bytes=await res.arrayBuffer();
    if(task!==analysisJob || bytes.byteLength>14000000) return;
    const ctx=new OfflineAudioContext(1,1,8000);
    const decoded=await ctx.decodeAudioData(bytes);
    if(task!==analysisJob || Math.abs(decoded.duration-(audio.duration||t.duration))>4) return;
    const bins=analyseBins(decoded);
    rememberWave(t.id,bins);
    completeWaves.add(t.id);
    try {localStorage.setItem(cachedKey,JSON.stringify(Array.from(bins,n=>+n.toFixed(3))));} catch{}
    if(!document.hidden && cur()?.id===t.id) setProgress();
  } catch {} // A normal seek rail remains available on any decode/network error.
}
function drawWave(wave,p) {
  const t=cur(),id=t.id;
  if(!completeWaves.has(id)) {
    if(graph?.analyser && audio!==standardAudio && played && !audio.paused && !audio.seeking && !mixing)
      measureWave(id,p,graph.analyser,graph.samples);
    prepareWave(t);
  }
  const complete=completeWaves.has(id);
  const levels=envelopes.get(id);
  if(!complete || wave.dataset.drawn===id) return;
  wave.dataset.drawn=id;
  const path=Array.from(levels,(level,i)=>{
    const h=1.25+level*12;
    return "M"+(i*5+2.5)+" "+(16-h).toFixed(2)+"v"+(h*2).toFixed(2);
  }).join("");
  const lines='<svg viewBox="0 0 340 32" preserveAspectRatio="none"><path d="'+path+'" stroke="currentColor" stroke-linecap="round" stroke-width="3.05"/></svg>';
  wave.innerHTML=lines+'<span>'+lines+'</span>';
  wave.classList.add("ready");
}
function progressFrame(){
  waveFrame=0;
  if(morph.active)return;
  if(!selected||document.hidden||audio.paused||!played||!cur()) return;
  const duration=audio.duration||cur().duration;
  if(duration>0){
    const percent=100*Math.min(1,(pendingTime||audio.currentTime||0)/duration);
    document.documentElement.style.setProperty("--pct",percent+"%");
  }
  waveFrame=requestAnimationFrame(progressFrame);
}
function followTime(){
  if(!waveFrame && !audio.paused && !document.hidden && played)
    waveFrame=requestAnimationFrame(progressFrame);
}
function setProgress() {
  if(morph.active)return;
  if(!selected || !cur()) return;
  followTime();
  let d = audio.duration || cur().duration || 0,
    t = pendingTime || audio.currentTime || 0,
    p = d ? Math.min(100, (t / d) * 100) : 0;
  document.documentElement.style.setProperty("--pct", p + "%");
  if (
    !window.HushAndroid && "mediaSession" in navigator &&
    navigator.mediaSession.setPositionState &&
    isFinite(d) &&
    d > 0
  ) {
    try {
      navigator.mediaSession.setPositionState({
        duration: d,
        playbackRate: 1,
        position: Math.max(0, Math.min(d, t)),
      });
    } catch {}
  }
  if ($("#seek")) {
    $("#seek").value = p * 10;
    const wave = player.querySelector(".wave");
    if (wave) drawWave(wave, p / 100);
    $("#seek").setAttribute("aria-valuetext", time(t) + " of " + time(d));
    $("#clock").textContent = time(t);
    $("#dur").textContent = time(d);
  }
}
let coverKey = "",
  isLoading = false;
function tint(t) {
  const id = t.image + "|" + st.background;
  if (coverKey === id) return;
  coverKey = id;
  const root = document.documentElement;
  const source = st.background === "plain" ? "" : url(t.image);
  root.style.setProperty("--sleeve","none");
  root.classList.remove("coverFallback");
  if (!source) {
    root.style.setProperty("--tint", "#000");
    return;
  }
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onerror = () => {
    if (coverKey !== id) return;
    root.style.setProperty("--tint", "#171717");
    root.style.setProperty("--sleeve","url("+JSON.stringify(source)+")");
    root.classList.add("coverFallback");
  };
  img.onload = () => {
    if (coverKey !== id) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 12;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, 12, 12);
      const data = ctx.getImageData(0, 0, 12, 12).data;
      let acc = [0, 0, 0],
        weight = 0;
      for (let i = 0; i < data.length; i += 4) {
        const c = [data[i], data[i + 1], data[i + 2]];
        const w = (0.12 + (Math.max(...c) - Math.min(...c)) / 255) ** 2;
        for (let j = 0; j < 3; j++) acc[j] += c[j] * w;
        weight += w;
      }
      const max = Math.max(...acc, weight * 42);
      const rgb = acc.map((c) => Math.round(4 + ((st.background==="rich" ? 110 : 68) * c) / max));
      root.style.setProperty("--tint", "rgb(" + rgb.join(",") + ")");
      // Bake a tiny colour wash once rather than filtering a full-screen image during drag.
      const wash=document.createElement("canvas");
      wash.width=wash.height=4;
      wash.getContext("2d").drawImage(canvas,0,0,4,4);
      root.style.setProperty("--sleeve","url("+wash.toDataURL()+")");
    } catch {
      img.onerror();
    }
  };
  img.src = t.image;
}
function paint() {
  if (morph.active) {
    morph.needsPaint = true;
    return;
  }
  if(!selected || !cur()){
    document.body.classList.add("idle");
    mini.replaceChildren();
    player.dataset.mark="";
    player.innerHTML='<div class="idlePlayer"><div class="pressing" aria-hidden="true"><i></i><i></i><i></i></div><h2>Pick a song</h2>'+
      btn("search","Search music","pill ghost")+(cur() ? btn("toggle","Resume "+esc(shortName(cur().name)),"pill"):"")+"</div>";
    window.refreshDesktop?.();
    return;
  }
  document.body.classList.remove("idle");
  const lastArt = player.querySelector(".jacket .art");
  let was = player.dataset.song;
  let t = cur(),
    next = st.repeat === 2 ? t : D[st.queue[st.index + 1]] || D[st.queue[0]],
    playing = !audio.paused;
  let toggle = (c) =>
    ic(
      "toggle",
      isLoading ? "LoaderCircle" : playing ? "Pause" : "Play",
      playing ? "Pause" : "Play",
      "fill " + c,
    );
  let subtitle = (typeof jamLink==="function" && jamLink() && "Jam · "+(room?.mode==="guest"?"Listening together":"Hosting")) ||
    collection(st.origin)?.name ||
    st.contexts?.find((x) => x.song === t.id)?.context?.name ||
    { search: "Search", recent: "Listen again", device: "On device" }[st.origin] ||
    "Now playing";
  const mark = JSON.stringify([
    t.id,
    t.name,
    subtitle,
    st.wave,
    st.vinyl,
    st.volumeButton,
    st.shuffle,
    st.repeat,
    st.liked.includes(t.id),
    st.index,
    st.queue.length,
    next?.id,
  ]);
  if (player.dataset.mark === mark) {
    const controls = [
      mini.querySelector('[data-do="toggle"]'),
      player.querySelector('.controls [data-do="toggle"]'),
    ];
    for (const el of controls) {
      el.setAttribute("aria-label", playing ? "Pause" : "Play");
      const glyph = isLoading ? "LoaderCircle" : playing ? "Pause" : "Play";
      if (glyph !== el.dataset.glyph) {
        el.dataset.glyph = glyph;
        el.innerHTML = I(glyph);
        if (!isLoading)
          motion(
            el.firstElementChild,
            [
              { scale: 0.68, opacity: 0.25 },
              { scale: 1, opacity: 1 },
            ],
            240,
          );
      }
    }
  } else {
    player.dataset.mark = mark;
    mini.innerHTML =
      btn(
        "expand",
        cover(t.image) +
          '<span class="grow"><b class="cut">' +
          esc(shortName(t.name)) +
          '</b><small class="cut">' +
          esc(names(t)) +
          '</small><span class="line"><i></i></span></span>',
        "grow left",
        "Now playing",
      ) +
      toggle("miniPlay") +
      ic("next", "SkipForward", "Next", "fill");
    let wave = st.wave && window.OfflineAudioContext
      ? '<div class="wave" aria-hidden="true"></div>'
      : "";
    let albumArt = cover(t.image);
    player.innerHTML =
      '<div class="full ' +
      (st.vinyl ? "vinyl" : "") +
      '"><div class="bar">' +
      ic("closeplayer", "ChevronDown", "Collapse player", "collapse") +
      btn(
        "queue",
        '<b class="cut">' + esc(subtitle) + "</b>" + I("ChevronDown"),
        "cut",
        "Open queue",
      ) +
      ic("devices","Devices","Switch device","deviceBtn") +
      ic("menu " + t.id, "Ellipsis", "Track options") +
      "</div>" +
      '<div class="jacket">' +
      (st.vinyl
        ? '<div class="record"><div class="disc"></div>' + albumArt + "</div>"
        : '<div class="scene">' + albumArt + "</div>") +
      "</div>" +
      '<div class="now"><div class="between titleRow"><div class="grow"><h1>' +
      esc(shortName(t.name)) +
      "</h1>" +
      (t.local ? '<small class="by">On device</small>' : btn("credits " + t.id, esc(names(t)), "by cut")) +
      "</div>" +
      ic(
        "like " + t.id,
        "Heart",
        st.liked.includes(t.id) ? "Unlike" : "Like",
        st.liked.includes(t.id) ? "fill" : "",
      ) +
      '</div><div class="seek">' +
      wave +
      '<input type="range" id="seek" min="0" max="1000" aria-label="Seek"></div><div class="between time"><span id="clock"></span><span id="dur"></span></div><div class="between controls">' +
      ic("shuffle", "Shuffle", "Shuffle", st.shuffle ? "on" : "off") +
      ic("prev", "SkipBack", "Previous", "fill") +
      toggle("circle") +
      ic("next", "SkipForward", "Next", "fill") +
      ic(
        "repeat",
        st.repeat === 2 ? "Repeat1" : "Repeat",
        "Repeat",
        st.repeat ? "on" : "off",
      ) +
      "</div>" +
      '<div class="playerFoot">' +
      btn(
        "queue",
        (st.index + 1 < st.queue.length || st.repeat
          ? cover(next.image) + copy("Up next", shortName(next.name)+" · "+names(next))
          : copy("Queue", "End of queue")) + I("ListMusic"),
        "next grow",
      ) +
      (t.local ? "" : ic("lyrics " + t.id, "Captions", "Lyrics", "lyricBtn")) +
      (st.volumeButton===false ? "" : ic("volume",typeof musicLevel!=="undefined" && musicLevel===0?"Quiet":"Speaker","Volume","volumeBtn")) +
      ic("sleep", "Moon", "Sleep timer", "sleepBtn") +
      "</div></div></div>";
  }
  player.style.setProperty("--motion", playing ? "running" : "paused");
  tint(t);
  setProgress();
  finishPaint(t, lastArt, was);
  if (view === "home" && feed.ready && document.hidden) feed.deferredPaint=true;
  if (view === "home" && feed.ready && !document.hidden) {
    // Pausing or resuming should change the hero control, never reshuffle rows.
    const context=[t.id,st.origin,st.recent[0],st.plays[t.id]].join("|");
    if(feed.playContext!==context){
      feed.playContext=context;
      buildFeed();
    } else if(feed.decks[0]?.play==="toggle"){
      feed.decks[0].info=playing?"Now playing":"Continue listening";
    }
    repaintFeed();
  }
  if (view === "mix") {
    let signature = [t.id, st.origin, playing, played, st.recent[0]].join("|");
    if (page.dataset.playback !== signature) {
      page.dataset.playback = signature;
      let y = page.scrollTop;
      const focused = document.activeElement;
      const current = page.contains(focused) ? focused.dataset.do : null;
      settleCollection(playlist(param));
      if (current)
        page
          .querySelector('[data-do="' + CSS.escape(current) + '"]')
          ?.focus({ preventScroll: true });
      page.scrollTop = y;
    }
  }
  if (["albums", "artists", "search", "library"].includes(view)) {
    const playAll = page.querySelector('[data-do="playall"]');
    if (playAll) {
      const pause = playing && st.origin === group;
      playAll.innerHTML = I(pause ? "Pause" : "Play");
      playAll.setAttribute("aria-label", pause ? "Pause" : "Play all");
    }
    for (const row of page.querySelectorAll('.track button[data-do^="song "], .track button[data-do^="mix "]')) {
      const [action, key] = row.dataset.do.split(" ");
      const active = playing && (action === "song" ? shown[key] === t.id : st.origin === key);
      const bars = row.querySelector(".eq");
      if (!active) bars?.remove();
      else if (!bars) row.insertAdjacentHTML("beforeend", eq);
    }
  }
  if ("mediaSession" in navigator && !window.HushAndroid)
    navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  if ("mediaSession" in navigator && !window.HushAndroid && "MediaMetadata" in window)
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.name,
      artist: names(t),
      album: t.album?.name,
      artwork: url(t.image) ? [{ src: t.image }] : [],
    });
}
function resumePosition(pos, duration) {
  if (!Number.isFinite(pos) || pos < 0 || (duration && pos >= duration)) return 0;
  return Math.round(pos*1000)/1000;
}
// Keep a small, device-local clock. Large libraries should not be serialized on each tick.
let latestClock=0, restoredSong="";
function saveClock(){
  const t=cur();
  if(!selected || !t || (!played && restoredSong!==t.id))return;
  const duration=Number.isFinite(audio.duration) && audio.duration>0 ? audio.duration : t.duration || 0;
  const pos=audio.ended ? 0 : resumePosition(pendingTime || audio.currentTime || 0,duration);
  const point={id:t.id,origin:st.origin,pos,duration,at:Date.now()};
  latestClock=point.at;
  st.resume[st.origin]=point;
  st.lastTrack=point;
  try{localStorage.setItem("hush-clock",JSON.stringify(point));}catch{}
  return point;
}
function snapshot(){
  if(saveClock())save();
}
function restorePlayback(){
  const originalId=st.queue[st.index];
  const activeIndex=st.queue.slice(0,st.index).filter(id=>D[id]).length;
  st.queue=st.queue.filter(id=>D[id]);
  st.index=activeIndex;
  const legacy=st.resume[st.origin];
  const known=legacy?.id===originalId && D[originalId];
  let point=known ? legacy : st.lastTrack;
  if(!point && originalId && st.recent[0]===originalId && st.plays[originalId]>0)
    point={id:originalId,pos:0};
  // Never promote a recommendation or another queued item after a track disappears.
  if(!point || !D[point.id] || !st.queue.includes(point.id)){
    st.queue=[];st.original=[];st.index=0;st.origin="";
    return;
  }
  if(cur()?.id!==point.id)st.index=st.queue.indexOf(point.id);
  if(point.origin!==undefined)st.origin=point.origin;
  const t=cur();
  try {
    const local=JSON.parse(localStorage.getItem("hush-clock"));
    if(local?.id===t.id && local.origin===st.origin && local.at>=(point.at||0))point=local;
  }catch{}
  try{
    const last=JSON.parse(window.HushAndroid?.lastClock?.() || "null");
    if(last?.id===t.id && last.at>(point.at||0))point=last;
  }catch{}
  if(Number.isFinite(point.duration) && point.duration>0)t.duration=point.duration;
  pendingTime=resumePosition(point.pos,t.duration);
  selected=true;
  restoredSong=t.id;
  st.resume[st.origin]={...point,pos:pendingTime};
  // No audio source, autoplay, or listen credit until the listener presses play.
}
function storeSeek(){
  if(!selected || isLoading)return;
  saveClock();
  if(window.HushAndroid && cur()){
    nativeMark="";
    publishAndroid(cur());
  }
}
function resetOrder(ids, index) {
  if (!st.shuffle) return [ids.slice(), index];
  let pool = ids.filter((_, i) => i !== index);
  for (let j = pool.length - 1; j > 0; j--) {
    let k = Math.floor(Math.random() * (j + 1));
    [pool[j], pool[k]] = [pool[k], pool[j]];
  }
  return [[ids[index], ...pool], 0];
}
function start(ids, index, origin, pos = 0) {
  if (!ids.length) {
    toast("Choose a song first");
    return;
  }
  snapshot();
  st.original = ids.slice();
  [st.queue, st.index] = resetOrder(ids, index);
  st.origin = origin;
  if (collection(origin))
    st.recentMix = uniq([origin, ...st.recentMix]).slice(0, 10);
  loadSong(pos);
}
let candidates = [],
  refreshed = false;
function loadSong(pos = 0) {
  if(!cur()) return;
  if(analysisJob && analysisJob.id!==cur().id) {
    analysisJob.abort();
    analysisJob=null;
  }
  window.HushAndroid?.notifications?.(false);
  selected=true;
  restoredSong="";
  finishListen();
  if (localPlaying) {
    URL.revokeObjectURL(localPlaying);
    localPlaying = null;
  }
  stopTail();
  suggestedFor = "";
  clearTimeout(loadAlarm);
  ++playToken;
  audio.onpause = null;
  audio.onerror = null;
  if(audio!==standardAudio) audio.pause();
  audio.removeAttribute("src");
  audio.load();
  useBrowser=false;
  chooseEngine(cur().local);
  pendingTime = pos;
  played = false;
  refreshed = false;
  if (cur().local) { save(); return playLocal(cur().id, playToken); }
  candidates = streamOrder(cur());
  tryStream();
  save();
}
function streamOrder(t) {
  // Older library entries store the rate in the CDN filename only.
  const choices = t.streams.map((src, index) => ({
    src: url(src),
    rate: t.rates?.[index] || Number(src.match(/_(96|160|320)\./)?.[1]) ||
      (t.streams.length === 3 ? [96, 160, 320][index] : 0),
  })).filter(item => item.src);
  const score = rate => !rate ? 1000 :
    rate <= st.quality ? st.quality - rate : 400 + rate - st.quality;
  choices.sort((a,b) => score(a.rate) - score(b.rate));
  return uniq(choices.map(item => item.src));
}
async function tryStream() {
  clearTimeout(loadAlarm);
  let n = ++playToken,
    t = cur(),
    src = candidates.shift();
  if (!src) {
    if(audio===standardAudio) audio.load();
    if (t.local) {
      isLoading = false;
      paint();
      toast("Unable to play this file on this device");
      return;
    }
    if (!refreshed) {
      refreshed = true;
      try {
        let v = (await api("songs/" + encodeURIComponent(t.id)))[0];
        if (n !== playToken) return;
        let u = track(v);
        if (u) {
          candidates = streamOrder(u).filter(x => x !== audio.src);
          if (!candidates.length) candidates = streamOrder(u).slice(0,1);
          return tryStream();
        }
      } catch {}
    }
    if (n !== playToken) return;
    isLoading = false;
    paint();
    show(
      "Stream unavailable",
      "<p>JioSaavn couldn’t play this song here. Try another track or open it on JioSaavn.</p>" +
        btn("retrytrack", "Try again", "pill") +
        " " +
        btn("skip", "Next track", "pill ghost") +
        external(t),
    );
    return;
  }
  isLoading = true;
  paint();
  if(audio!==standardAudio && (needsEffects() || st.sleep || st.sleepEnd)) initSound();
  if (graph && audio!==standardAudio) graph.ctx.resume().catch(() => {});
  audio.src = src;
  audio.onseeked = () => {
    if (n===playToken && played)storeSeek();
  };
  audio.onloadedmetadata = () => {
    if (n !== playToken) return;
    if (t.local && isFinite(audio.duration)) t.duration = Math.round(audio.duration);
    if (pendingTime && pendingTime < audio.duration)
      audio.currentTime = pendingTime;
    pendingTime = 0;
    setProgress();
  };
  const fail = () => {
    if (n === playToken) {
      pendingTime = pendingTime || audio.currentTime;
      tryStream();
    }
  };
  loadAlarm = setTimeout(() => {
    if (isLoading) fail();
  }, 18000);
  audio.onerror = fail;
  // A stalled request can stay pending indefinitely after the first play.
  audio.onwaiting = () => {
    if (audio.paused || audio.seeking || n !== playToken) return;
    clearTimeout(loadAlarm);
    const stalledAt = audio.currentTime;
    loadAlarm = setTimeout(() => {
      if (n === playToken && !audio.paused && audio.currentTime === stalledAt) fail();
    }, 10000);
  };
  audio.onpause = () => {
    if (!audio.paused) return;
    clearTimeout(loadAlarm);
    heard(cur());
    if (sessionSong) sessionSong.running = false;
    stopTail();
    isLoading = false;
    paint();
    snapshot();
  };
  try {
    await audio.play();
  } catch (e) {
    if (n !== playToken) return;
    if (e.name === "NotAllowedError" || e.name === "AbortError") {
      clearTimeout(loadAlarm);
      isLoading = false;
      paint();
      toast("Tap play to continue");
    } else fail();
  }
}
function toggle() {
  if(!cur()) {toast("Pick a song to start");return;}
  if (graph && audio!==standardAudio) graph.ctx.resume().catch(() => {});
  if (isLoading) {
    clearTimeout(loadAlarm);
    ++playToken;
    audio.onerror = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    isLoading = false;
    paint();
    return;
  }
  if (!audio.paused) {
    audio.pause();
    stopTail();
    return;
  }
  if (!audio.getAttribute("src") || audio.error) return loadSong(pendingTime);
  if (audio!==standardAudio && needsEffects() && !graph) initSound();
  audio.play().catch(() => toast("Tap play to resume"));
}
function skip(delta, automatic = false) {
  if(!cur()) return;
  if (delta < 0 && (pendingTime || audio.currentTime) > 4) {
    pendingTime=0;
    if(audio.readyState)audio.currentTime=0;
    setProgress();
    storeSeek();
    return;
  }
  if (automatic && st.repeat === 2) {
    loadSong();
    return;
  }
  let idx = st.index + delta;
  if (automatic && idx >= st.queue.length && !st.repeat) {
    audio.currentTime = 0;
    paint();
    snapshot();
    return;
  }
  finishListen(!automatic && delta > 0);
  st.index = (idx + st.queue.length) % st.queue.length;
  loadSong();
}
audio.onended = () => {
  finishListen();
  if (st.sleepEnd) {
    st.sleepEnd = false;
    audio.currentTime = 0;
    pendingTime = 0;
    snapshot();
    paint();
    toast("Sleep timer ended");
    return;
  }
  if (st.continuous && !st.fade && !mixing && spare?.readyState >= 3 &&
      nextSong() && preparing === streamOrder(nextSong())[0]) {
    transitionTick(true);
    if (mixing) return;
  }
  skip(1, true);
};
audio.onplaying = () => {
  clearTimeout(loadAlarm);
  tick = Date.now();
  listen(cur());
  isLoading = false;
  if (!played) {
    played = true;
    let t = cur();
    document.body.classList.remove("finding");
    captureContext();
    feed.slide = 0;
    updateTaste();
    st.recent = uniq([t.id, ...st.recent]).slice(0, 80);
    st.plays[t.id] = (st.plays[t.id] || 0) + 1;
    snapshot();
  }
  paint();
};
let tick = 0, lastSnapshot=0,
  loadAlarm;
audio.ontimeupdate = () => {
  if (!cur()) return;
  heard(cur());
  if (window.HushAndroid && audio!==standardAudio && played && !audio.paused) publishProgress();
  if(!document.hidden) setProgress();
  if(played && !audio.paused && Date.now()-latestClock>=(document.hidden?10000:1500))saveClock();
  transitionTick();
  if (played && !audio.paused && Date.now() - tick > 1000) {
    let day = new Date().toDateString();
    st.minutes[day] =
      (st.minutes[day] || 0) + Math.min(2, (Date.now() - tick) / 1000);
    tick = Date.now();
    if (Date.now()-lastSnapshot > (document.hidden?15000:5000)) { lastSnapshot=Date.now();snapshot(); }
  }
};
window.addEventListener("pagehide", snapshot);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    saveClock();
    // Stop the second download for the waveform while the audio stream is audible.
    if(analysisJob){analysisJob.abort();analysisJob=null;}
  } else if(feed.deferredPaint){
    feed.deferredPaint=false;
    paint();
  } else if(selected && cur()) setProgress();
});
if ("mediaSession" in navigator && !window.HushAndroid)
  for (let [k, f] of Object.entries({
    play: () => {
      if (audio.paused && !isLoading) toggle();
    },
    pause: () => audio.pause(),
    nexttrack: () => skip(1),
    previoustrack: () => skip(-1),
    seekto: (d) => {
      if (audio.readyState) audio.currentTime = d.seekTime;
      else pendingTime = d.seekTime;
      setProgress();
    },
  }))
    try {
      navigator.mediaSession.setActionHandler(k, f);
    } catch {}
// Each panel remembers only the parent view and scroll offset. Rebuild that
// view on Back so that newly changed preferences and queue counts are current.
const panelTrail = [];
let restoringPanel = null;
function previousPanel() {
  if (!sheet.open || !panelTrail.length) return;
  restoringPanel = panelTrail.pop();
  try {
    action(restoringPanel.route);
  } finally {
    restoringPanel = null;
  }
}
sheet.addEventListener("cancel", (event) => {
  if (panelTrail.length) {
    event.preventDefault();
    previousPanel();
  }
});
function colorRail(el) {
  el.style.setProperty("--value",100*(el.value-el.min)/(el.max-el.min)+"%");
}
document.addEventListener("input", e=>{
  if(e.target.matches('#sheet input[type=range]')) colorRail(e.target);
});
function show(title, html, route = "") {
  const open = sheet.open;
  const same =
    open && title === sheet.dataset.title && route === sheet.dataset.route;
  const y = sheet.scrollTop;
  const previous = open && !same ? sheet.getBoundingClientRect().top : null;
  const active = sheet.contains(document.activeElement)
    ? document.activeElement.dataset.do
    : null;
  if (!open) panelTrail.length = 0;
  if (!same && !restoringPanel && open) {
    if (route && panelTrail.at(-1)?.route === route) panelTrail.pop();
    else if (sheet.dataset.route)
      panelTrail.push({ route: sheet.dataset.route, y, active });
  }
  sheet.className = "";
  sheet.dataset.title = title;
  sheet.dataset.route = route;
  const message = $("#notice");
  if (message) document.body.append(message);
  const backButton = panelTrail.length
    ? ic("panelBack", "ChevronLeft", "Back")
    : "";
  sheet.innerHTML =
    '<div class="between section panelHeader">' +
    backButton +
    '<h2 class="grow">' +
    esc(title) +
    "</h2>" +
    ic("close", "X", "Close") +
    "</div>" +
    html;
  sheet.querySelectorAll('input[type=range]').forEach(colorRail);
  for(const b of sheet.querySelectorAll(".quality button"))
    b.setAttribute("aria-pressed",String(b.classList.contains("picked")));
  if (!open) sheet.showModal();
  sheet.scrollTop = restoringPanel?.y ?? (same ? y : 0);
  const focus = restoringPanel?.active ?? (same ? active : null);
  if (focus)
    sheet
      .querySelector('[data-do="' + CSS.escape(focus) + '"]')
      ?.focus({ preventScroll: true });
  else if (open && !same)
    sheet.querySelector("button")?.focus({ preventScroll: true });
  if (!same) shiftSheet(previous, !!restoringPanel);
}
function external(t) {
  return url(t.link)
    ? '<p><a href="' +
        esc(t.link) +
        '" target="_blank" rel="noreferrer">Open on JioSaavn ↗</a></p>'
    : "";
}
function menu(id) {
  let t = D[id];
  show(
    t.name,
    block(
      "like " + id,
      st.liked.includes(id) ? "Remove from liked songs" : "Like song",
      "Heart",
    ) +
      (typeof jamLink==="function" && jamLink() && !t.local ? block("jamSong "+id,"Add to Jam","UsersRound") : "") +
      block("enqueue " + id, "Play next", "ListPlus") +
      block("append " + id, "Add to queue", "ListEnd") +
      (D[id].local ? "" : block("hidePick "+id, st.excluded?.includes(id) ? "Allow in recommendations" : "Don’t recommend this song", st.excluded?.includes(id) ? "Plus" : "Minus")) +
      block("add " + id, "Add to playlist", "Plus") +
      (view === "mix" && st.lists[param]?.ids.includes(id)
        ? block("remove " + id, "Remove from playlist", "Minus")
        : "") +
      (t.album?.id
        ? block("detail albums " + t.album.id, "View album", "Disc3")
        : "") +
      (t.local ? block("removeAudio " + id, "Remove from device", "Trash2") :
        block("credits " + id, "View artists", "UsersRound") +
        block("lyrics " + id, "Lyrics", "Captions")) +
      block("settings", "Player settings", "SlidersHorizontal") +
      external(t),
  );
}
function toggleList(arr, v) {
  let i = arr.indexOf(v);
  if (i < 0) arr.unshift(v);
  else arr.splice(i, 1);
}
function creator(id = "") {
  show(
    "New playlist",
    '<form id="newlist"><label class="field"><input id="listname" maxlength="50" required placeholder="Playlist name" aria-label="Playlist name"></label><button class="pill" type="submit">Create</button></form>',
  );
  $("#listname").focus();
  $("#newlist").onsubmit = (e) => {
    e.preventDefault();
    let name = $("#listname").value.trim();
    if (!name) return;
    let key = "p" + Date.now(),
      ids =
        id === "queue"
          ? uniq(st.queue)
          : id.startsWith("clone:")
            ? collection(id.slice(6)).ids.slice()
            : id
              ? [id]
              : [];
    st.lists[key] = {
      name,
      id: key,
      ids,
      art: ids.length ? D[ids[0]].image : Object.keys(st.lists).length % 9,
    };
    save();
    updateTaste();
    sheet.close();
    if (!id) {
      tab = "Playlists";
      go("mix", key);
    } else {
      toast("Playlist created");
      if (view === "library") render();
    }
  };
}
let lines = [],
  lyricTimer;
function action(s) {
  if (typeof connectAction==="function" && connectAction(s)) return;
  if (!feed.ready && roots.includes(s)) {
    earlyTab = s;
    return;
  }
  if (typeof studioAction==="function" && studioAction(s)) return;
  if (handoffAction(s) || listeningAction(s) || syncAction(s) || feedAction(s) || extraAction(s)) return;
  let [a, b, c] = s.split(" "),
    t = cur(),
    p = collection(param);
  if (["library", "home", "search"].includes(a)) {
    if (a === "home" && view === "home") {
      page.scrollTo({ top: 0, behavior: motionOK() ? "smooth" : "instant" });
      return;
    }
    go(a);
    if (a === "search") $("#q").focus();
    return;
  }
  switch (a) {
    case "tab":
      b = s.slice(4);
      if (tab !== b)
        switchCategory(() => {
          tab = b;
          render();
        });
      break;
    case "back":
      if (history.state?.detail && stack.length) {
        history.back();
        break;
      }
    case "pop": {
      let [k, id, origin] = stack.pop() || ["home", "", { y: 0, x: [] }];
      go(k, id, origin);
      break;
    }
    case "mix":
      go("mix", b);
      break;
    case "start": {
      let list = collection(b);
      const sameQueue = list.ids.length === st.queue.length &&
        list.ids.every(id => st.queue.includes(id));
      if (st.origin === b && audio.getAttribute("src") && !audio.error &&
          (!audio.paused || isLoading || sameQueue)) {
        toggle();
        break;
      }
      let r = st.resume[b],
        i = list.ids.indexOf(r?.id);
      start(list.ids, Math.max(0, i), b, i < 0 ? 0 : r.pos);
      break;
    }
    case "playall":
      if (st.origin === group && (!audio.paused || isLoading)) toggle();
      else start(shown, 0, group);
      break;
    case "random":
      if (sheet.open) sheet.close();
      if (!shown.length) {
        toast("Choose a song first");
        break;
      }
      st.shuffle = true;
      start(shown, Math.floor(Math.random() * shown.length), group);
      break;
    case "song":
      if (view === "search") remember();
      start(shown, +b, group);
      break;
    case "expand":
      openPlayer();
      break;
    case "closeplayer":
      collapse();
      break;
    case "toggle":
      toggle();
      break;
    case "prev":
      skip(-1);
      break;
    case "next":
      skip(1);
      break;
    case "retrytrack":
      sheet.close();
      loadSong();
      break;
    case "skip":
      sheet.close();
      skip(1);
      break;
    case "repeat":
      st.repeat = (st.repeat + 1) % 3;
      toast(["Repeat off", "Repeat queue", "Repeat song"][st.repeat]);
      save();
      paint();
      break;
    case "shuffle": {
      st.shuffle = !st.shuffle;
      if (st.shuffle) {
        st.original = st.queue.slice();
        [st.queue, st.index] = resetOrder(st.queue, st.index);
      } else restoreOrder();
      toast(st.shuffle ? "Shuffle on" : "Shuffle off");
      save();
      paint();
      break;
    }
    case "mode":
      if (mode !== b)
        switchCategory(() => {
          mode = b;
          look();
        });
      break;
    case "retry":
      look();
      break;
    case "more":
      look(true);
      break;
    case "clearQuery":
      $("#q").value = query = "";
      $("#q").focus();
      look();
      break;
    case "clear":
      st.history = [];
      save();
      results();
      break;
    case "forget":
      st.history.splice(+b, 1);
      save();
      results();
      break;
    case "history":
      query = st.history[b];
      $("#q").value = query;
      look();
      break;
    case "refresh":
      render();
      break;
    case "detail":
      if (view === "search") remember();
      go(b, c);
      break;
    case "credits":
      show(
        "Artists",
        D[b].artists.map((v) => entry(v, "artists")).join("") ||
          status("No artist information."),
      );
      break;
    case "toggleSave": {
      let arr = st[view],
        i = arr.findIndex((v) => v.id === param);
      updateTaste();
      if (i < 0) arr.unshift(entities[view][param]);
      else arr.splice(i, 1);
      save();
      sheet.close();
      render(page.querySelector(".collectionTracks .space") ? null : shown.slice());
      toast(i < 0 ? "Added to library" : "Removed from library");
      break;
    }
    case "artistliked": {
      let ids = byArtist(param)
        .filter((t) => st.liked.includes(t.id))
        .map((t) => t.id);
      show(
        "Liked songs",
        ids
          .map((id) =>
            btn(
              "single " + id,
              cover(D[id].image) + copy(D[id].name),
              "simple",
            ),
          )
          .join("") || status("Tap the heart on a song to save it here."),
      );
      break;
    }
    case "single":
      sheet.close();
      start([b], 0, "single");
      break;
    case "detailmenu":
      show(
        entities[view][param].name,
        block(
          "toggleSave",
          st[view].some((v) => v.id === param)
            ? "Remove from library"
            : "Save to library",
          "Bookmark",
        ) + block("random", "Shuffle", "Shuffle"),
      );
      break;
    case "menu":
      menu(b);
      break;
    case "lyrics":
      lyrics(b);
      break;
    case "line":
      syncLyrics = true;
      if (t?.id !== b) start([b], 0, "single", lines[c][0]);
      else if (!audio.src || audio.error) loadSong(lines[c][0]);
      else if (!audio.readyState) pendingTime = lines[c][0];
      else {
        audio.currentTime = lines[c][0];
        if (audio.paused) toggle();
      }
      break;
    case "panelBack":
      previousPanel();
      break;
    case "close":
      sheet.close();
      break;
    case "queue":
      queue();
      break;
    case "jump":
      sheet.close();
      st.index = +b;
      loadSong();
      break;
    case "up": {
      let i = +b;
      [st.queue[i - 1], st.queue[i]] = [st.queue[i], st.queue[i - 1]];
      if (st.index === i) st.index--;
      else if (st.index === i - 1) st.index++;
      queue();
      paint();
      save();
      break;
    }
    case "drop":
      st.queue.splice(+b, 1);
      if (+b < st.index) st.index--;
      queue();
      paint();
      save();
      break;
    case "enqueue":
    case "append":
      if (a === "append") st.queue.push(b);
      else st.queue.splice(st.index + 1, 0, b);
      sheet.close();
      paint();
      save();
      toast(a === "append" ? "Added to queue" : "Playing next");
      break;
    case "like":
      toggleList(st.liked, b);
      updateTaste();
      save();
      sheet.close();
      paint();
      toast(
        st.liked.includes(b)
          ? "Added to liked songs"
          : "Removed from liked songs",
      );
      if (view === "library" || param === "liked") render();
      else if (view === "artists") render(page.querySelector(".collectionTracks .space") ? null : shown.slice());
      break;
    case "keep":
      toggleList(st.saved, b);
      updateTaste();
      if (M[b]?.remote) {
        st.remote ??= {};
        if (st.saved.includes(b)) st.remote[b] = M[b];
        else delete st.remote[b];
      }
      save();
      sheet.close();
      render();
      toast(st.saved.includes(b) ? "Playlist saved" : "Playlist removed");
      break;
    case "create":
      creator(b);
      break;
    case "add":
      show(
        "Add to playlist",
        block("create " + b, "New playlist", "Plus") +
          Object.values(st.lists)
            .map((x) =>
              block(
                "put " + x.id + " " + b,
                x.name,
                "ListMusic",
                x.ids.includes(b) ? "Added" : "",
              ),
            )
            .join(""),
      );
      break;
    case "put": {
      let x = st.lists[b];
      if (!x.ids.length && !x.customArt) x.art = D[c].image;
      x.ids = uniq([...x.ids, c]);
      save();
      sheet.close();
      toast("Saved to " + x.name);
      updateTaste();
      if (view === "library" || view === "mix") render();
      break;
    }
    case "remove":
      p.ids = p.ids.filter((i) => i !== b);
      if (!p.customArt) p.art = D[p.ids[0]]?.image || -1;
      updateTaste();
      save();
      sheet.close();
      render();
      break;
    case "addsearch":
      picker(param);
      break;
    case "listmenu":
      listOptions(b);
      break;
    case "delete":
      show(
        "Delete this playlist?",
        btn("confirm " + b, "Delete", "pill") +
          " " +
          btn("close", "Cancel", "pill ghost"),
      );
      break;
    case "confirm":
      delete st.lists[b];
      updateTaste();
      sheet.close();
      save();
      go("library");
      break;
    case "profile":
      profile();
      break;
    case "sound":
      sound();
      break;
    case "preset":
      st.bands = presets[b].slice();
      save();
      sound();
      break;
    case "stats":
      stats(b || "7");
      break;
    case "settings":
      settings();
      break;
    case "about": aboutPage(); break;
    case "sleep":
      sleepPanel();
      break;
    case "timer":
      setSleep(b);
      break;
  }
}
document.addEventListener("click", (e) => {
  let el = e.target.closest("[data-do]");
  if (!el) return;
  let a = el.dataset.do;
  if (sheet.open && /^(start|random) /.test(a + " ")) sheet.close();
  lastTap = el;
  try {
    action(a);
  } finally {
    lastTap = null;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "q") {
    query = e.target.value;
    look(false, 320);
  }
  if (e.target.id === "seek") {
    if (mixing) stopTail();
    let pos = ((audio.duration || cur().duration) * e.target.value) / 1000;
    if (audio.readyState > 0) audio.currentTime = pos;
    else pendingTime = pos;
    setProgress();
    if(!audio.readyState)saveClock();
  }
});
document.addEventListener("change", e=>{if(e.target.id==="seek")storeSeek();});
document.addEventListener("keydown", (e) => {
  if (e.target.id === "q" && e.key === "Enter") {
    remember();
    e.target.blur();
    look();
  }
  if (
    sheet.open ||
    ["INPUT", "BUTTON", "SELECT", "A"].includes(e.target.tagName)
  )
    return;
  if (e.key === " ") {
    e.preventDefault();
    toggle();
  }
  if (e.key === "Escape") {
    if (player.classList.contains("open")) action("closeplayer");
    else if (stack.length) action("back");
  }
});
sheet.addEventListener("click", (e) => {
  if (e.target === sheet && (e.clientY < sheet.getBoundingClientRect().top || (sheet.dataset.route==="volume" && !insideMixer(e))))
    sheet.close();
});
sheet.addEventListener("close", () => {
  let n = $("#notice");
  if (n) document.body.append(n);
});
async function init() {
  let data = await (await fetch("catalog.json")).json();
  D = data.tracks;
  Object.assign(D,st.local);
  initial = new Set(Object.keys(D));
  Object.assign(D, st.extra);
  M = { ...st.visited, ...st.remote };
  for (const m of Object.values(M)) {
    if (m.generated && typeof m.art === "number")
      m.art = D[m.ids[0]]?.image || "";
  }
  // Version 2 bundled collections are read only for users who explicitly saved them.
  const legacy = st.saved.filter((id) => !M[id]);
  if (legacy.length)
    try {
      const old = await (await fetch("migrate.json")).json();
      for (const id of legacy)
        if (old[id]) {
          st.remote ??= {};
          M[id] = st.remote[id] = { ...old[id], id, remote: true };
        }
    } catch {}
  restoreFeed();
  await openLocal().catch(() => {});
  indexTracks();
  restorePlayback();
  startDiscovery();
  if(!receiveJam() && !receiveHandoff()) startWelcome();
  window.HushAndroid?.ready?.();
}
function likedCount(id) {
  let n = byArtist(id).filter((t) => st.liked.includes(t.id)).length;
  return n + (n === 1 ? " liked song" : " liked songs");
}
matchMedia("(min-width:760px)").onchange = (e) => {
  if (e.matches && player.classList.contains("open")) collapse();
};
const presets = {
    Flat: [0, 0, 0, 0, 0],
    Warm: [4, 2, 0, 1, 2],
    Vocal: [-2, 0, 2, 3, 0],
    Bass: [6, 3, 0, 0, 1],
  },
  bands = [60, 230, 910, 3600, 14000];
let graph;
st.bands ??= presets.Flat.slice();
function initSound() {
  if (!window.AudioContext) return false;
  if (!graph) {
    let ctx;
    try {
      ctx = new AudioContext();
    } catch {
      return false;
    }
    const src = ctx.createMediaElementSource(audio===standardAudio ? browserAudio : audio),
      gain = ctx.createGain(),
      filters = bands.map((f, i) => {
        let node = ctx.createBiquadFilter();
        node.type = i === 0 ? "lowshelf" : i === 4 ? "highshelf" : "peaking";
        node.frequency.value = f;
        node.Q.value = 0.85;
        return node;
      });
    src.connect(gain);
    const last = filters.reduce((a, b) => a.connect(b), gain);
    graph = buildEffects(ctx, src, gain, filters, last);
  }
  graph.ctx.resume().catch(() => {});
  applySound();
  applyEffects();
  return true;
}
function applySound() {
  activateEffects();
  let pre = Math.max(0, ...st.bands) + Number(st.bass || 0);
  graph.filters.forEach((n, i) =>
    n.gain.setTargetAtTime(st.bands[i], graph.ctx.currentTime, 0.016),
  );
  graph.gain.gain.setTargetAtTime(
    10 ** (-pre / 20),
    graph.ctx.currentTime,
    0.016,
  );
  if ($("#preamp")) $("#preamp").textContent = (pre ? -pre : 0) + " dB";
}
function sound() {
  if (!initSound()) {
    toast("Equaliser unavailable in this browser");
    return;
  }
  show(
    "Equaliser",
    '<div class="between presets">' +
      Object.keys(presets)
        .map((k) =>
          btn(
            "preset " + k,
            k,
            st.bands.join() === presets[k].join() ? "pill" : "muted",
          ),
        )
        .join("") +
      '</div><div class="sliders">' +
      bands
        .map(
          (hz, i) =>
            "<label><output>" +
            st.bands[i] +
            '</output><input type="range" min="-12" max="12" step="1" value="' +
            st.bands[i] +
            '" data-band="' +
            i +
            '" aria-label="' +
            hz +
            ' Hz"><small>' +
            (hz >= 1000 ? hz / 1000 + "k" : hz) +
            "</small></label>",
        )
        .join("") +
      '</div><div class="between"><b>Auto preamp</b><span id="preamp"></span></div><p>Gain drops automatically when you boost a frequency.</p>',
  );
  applySound();
}
document.addEventListener("input", (e) => {
  let i = e.target.dataset.band;
  if (i === undefined) return;
  st.bands[i] = +e.target.value;
  e.target.previousElementSibling.value = e.target.value;
  sheet
    .querySelectorAll(".presets button")
    .forEach((x) => (x.className = "muted"));
  applySound();
  save();
});
function stats(period) {
  const n = +period,
    days = Array.from({ length: n }, (_, i) => {
      let d = new Date();
      d.setDate(d.getDate() + i + 1 - n);
      return d;
    });
  let nums = days.map((d) => st.minutes[d.toDateString()] || 0);
  let sum = nums.reduce((a, b) => a + b, 0),
    high = Math.max(...nums, 1);
  show(
    "Listening stats",
    '<div class="tabs">' +
      btn("stats 7", "7 days", n === 7 ? "active" : "") +
      btn("stats 30", "30 days", n === 30 ? "active" : "") +
      "</div><h1>" +
      Math.floor(sum / 3600) +
      " h " +
      Math.floor((sum % 3600) / 60) +
      ' min</h1><small>Listening time</small><div class="chart">' +
      nums
        .map(
          (x, i) =>
            '<div title="' +
            days[i].toDateString() +
            '"><i style="height:' +
            Math.max(2, (x / high) * 105) +
            'px"></i>' +
            (n === 7
              ? "<small>" + days[i].toDateString()[0] + "</small>"
              : "") +
            "</div>",
        )
        .join("") +
      "</div>" +
      head("Most played · all time") +
      (Object.keys(st.plays)
        .filter((id) => D[id])
        .sort((a, b) => st.plays[b] - st.plays[a])
        .slice(0, 6)
        .map((id) =>
          btn(
            "single " + id,
            cover(D[id].image) +
              copy(D[id].name, names(D[id])) +
              "<small>" +
              st.plays[id] +
              (st.plays[id] === 1 ? " play" : " plays") +
              "</small>",
            "simple",
          ),
        )
        .join("") || status("Play a song to start your history.")),
  );
}
