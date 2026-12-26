"use strict";
const defaults = {
  background: "adaptive",
  motion: true,
  rotateHome: true,
  volumeButton: true,
  autoplay: false,
  bass: 0,
  width: 100,
  room: 0,
  fade: 0,
  snooze: 30,
};
for (const [k, v] of Object.entries(defaults)) st[k] ??= v;
if (st.background === "lake") st.background = "adaptive";
let installEvent,
  ignoreClick = 0,
  moveFrom = -1,
  manualReturn = false;
const narrow = () => matchMedia("(max-width:759px)").matches;
const standalone = () =>
  matchMedia("(display-mode: standalone)").matches || navigator.standalone;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
});
window.addEventListener("appinstalled", () => {
  installEvent = null;
  toast("Hush installed");
});
function launch() {
  document.body.classList.toggle("still", !st.motion);
  if (!window.HushAndroid && "serviceWorker" in navigator && window.self === window.top)
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  const where = new URL(location.href).searchParams.get("open");
  if (where) {
    history.replaceState({}, "", location.pathname);
    if (where === "player") openPlayer();
    if (where === "library" || where === "search") go(where);
  }
  if (!navigator.onLine && Object.keys(st.local || {}).length) { tab = "On device"; go("library"); }
  else if (!navigator.onLine) toast("Offline. Add audio from Library.");
}
window.addEventListener("offline", () =>
  toast("Offline. Streaming needs a connection."),
);
window.addEventListener("online", () => toast("Back online"));
function openPlayer() {
  if(!selected || !cur()){ if(cur()) queue(); else go("search"); return; }
  if (!narrow() || player.classList.contains("open")) return;
  history.pushState({ player: true }, "");
  player.scrollTop = 0;
  movePlayer(true);
}
function hidePlayer() {
  movePlayer(false);
}
function collapse() {
  hidePlayer();
  if (history.state?.player) {
    manualReturn = true;
    history.back();
  }
}
window.addEventListener("popstate", () => {
  if (manualReturn) {
    manualReturn = false;
    return;
  }
  if (sheet.open) sheet.close();
  if (player.classList.contains("open")) {
    hidePlayer();
    return;
  }
  if (stack.length) action("pop");
});
function finishPaint(t, old, was) {
  const swipe = pendingSwipe;
  pendingSwipe = null;
  if (was && was !== t.id && old && motionOK()) {
    const frame = player.querySelector(".scene,.record");
    const next = frame?.querySelector(".art");
    if (next) {
      old.classList.add("previousArt");
      frame.append(old);
      const start = swipe?.from || { opacity: 1, translate: "0 0" };
      const end = swipe ? -swipe.step * 105 + "% 0" : "0 0";
      motion(
        old,
        [start, { opacity: 0, translate: end, scale: 0.98 }],
        410,
      ).onfinish = () => old.remove();
      motion(
        next,
        [
          {
            opacity: 0.15,
            translate: swipe ? swipe.step * 70 + "% 0" : "0 0",
            scale: swipe ? 0.965 : 1.04,
          },
          { opacity: 1, translate: "0 0", scale: 1 },
        ],
        470,
      );
    }
  }
  const lyricPlay = sheet.querySelector(".lyricSong button");
  if (lyricPlay)
    lyricPlay.innerHTML = I(
      lyricPlay.dataset.do === "lyricPlay " + t.id && !audio.paused
        ? "Pause"
        : "Play",
    );
  if (was && was !== t.id) {
    changeSong();
    if (sheet.open && lyricPlay?.dataset.do === "lyricPlay " + was)
      lyrics(t.id);
    if (sheet.open && sheet.dataset.edit === "" && $("#sort:not(.sorting)"))
      queue();
  }
  player.dataset.song = t.id;
  publishAndroid(t);
  const pos = player.querySelector(".bar");
  if (pos) pos.classList.add("handle");
}
document.addEventListener(
  "click",
  (e) => {
    if (Date.now() < ignoreClick) {
      e.stopImmediatePropagation();
      e.preventDefault();
      return;
    }
  },
  true,
);
function restoreOrder() {
  const ids = st.original || collection(st.origin)?.ids || [];
  const rest = st.queue.map((id, index) => ({id, index}));
  const ordered = [];
  for (const id of ids) {
    const i = rest.findIndex(item => item.id === id);
    if (i >= 0) ordered.push(...rest.splice(i, 1));
  }
  ordered.push(...rest);
  st.index = ordered.findIndex(item => item.index === st.index);
  st.queue = ordered.map(item => item.id);
}
function albumShelf(ids) {
  const list = uniq(ids.map((i) => D[i].album?.id))
    .map((id) => entities.albums[id])
    .filter(Boolean)
    .slice(0, 6);
  return list.length
    ? head("Albums & singles") +
        '<div class="grid">' +
        list
          .map((x) =>
            btn(
              "detail albums " + x.id,
              cover(x.image) + '<span class="cut">' + esc(x.name) + "</span>",
              "card",
            ),
          )
          .join("") +
        "</div>"
    : "";
}
function personalShelf() {
  if (!st.artists.length) return "";
  return (
    head("Your artists") +
    '<div class="grid">' +
    st.artists
      .slice(0, 3)
      .map((a) =>
        btn(
          "detail artists " + a.id,
          cover(a.image, "round") +
            '<span class="cut">' +
            esc(a.name) +
            "</span>",
          "card",
        ),
      )
      .join("") +
    "</div>"
  );
}
function listOptions(id) {
  let p = collection(id),
    own = !!st.lists[id];
  show(
    p.name,
    block("start " + id, "Play or pause", "Play") +
      (view === "mix" && param === id
        ? ""
        : block("mix " + id, "Open playlist", "ListMusic")) +
      (own
        ? block("pick " + id, "Add songs", "ListPlus") +
          block("edit " + id, "Edit name and cover", "Pencil") +
          block("reorder " + id, "Reorder songs", "ListOrdered")
        : "") +
      block("create clone:" + id, "Make a copy", "Copy") +
      (own
        ? block("delete " + id, "Delete playlist", "Trash2")
        : id !== "liked"
          ? block(
              "keep " + id,
              st.saved.includes(id) ? "Remove from saved" : "Save to library",
              "Bookmark",
            )
          : ""),
  );
}
function editList(id) {
  const p = st.lists[id];
  show(
    "Edit playlist",
    '<form id="change"><label class="field"><input maxlength="50" aria-label="Playlist name" value="' +
      esc(p.name) +
      '" required></label>' +
      head("Cover") +
      '<div class="swatches">' +
      [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8]
        .map((n) =>
          btn(
            "art " + n,
            cover(n),
            p.art === n ? "chosen" : "",
            "Cover " + (n + 2),
          ),
        )
        .join("") +
      '</div><button class="pill">Save changes</button></form>',
  );
  const form = $("#change");
  let chosen = p.art;
  form.onclick = (e) => {
    let el = e.target.closest('[data-do^="art "]');
    if (!el) return;
    form.querySelector(".chosen")?.classList.remove("chosen");
    el.classList.add("chosen");
    chosen = +el.dataset.do.split(" ")[1];
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    let name = form.querySelector("input").value.trim();
    if (!name) return;
    p.name = name;
    p.art = chosen;
    p.customArt = true;
    save();
    sheet.close();
    render();
    paint();
  };
}
function picker(id) {
  const p = st.lists[id];
  show(
    "Add to " + p.name,
    '<label class="field">' +
      I("Search") +
      '<input type="search" placeholder="Find songs" aria-label="Find songs" maxlength="90"></label><div id="picks"></div>',
  );
  let input = sheet.querySelector("input"),
    el = $("#picks"),
    seq = 0,
    delay;
  function list(ids) {
    el.innerHTML =
      ids
        .map((k) =>
          btn(
            "selectsong " + k,
            cover(D[k].image) +
              copy(D[k].name, names(D[k])) +
              I(p.ids.includes(k) ? "Check" : "Plus"),
            "simple",
          ),
        )
        .join("") || status("No songs found.");
  }
  function recent() {
    list(uniq([...st.recent, ...st.liked, ...feed.ranked]).slice(0, 12));
  }
  recent();
  input.focus();
  input.oninput = () => {
    let n = ++seq,
      q = input.value.trim();
    clearTimeout(delay);
    if (!q) return recent();
    el.innerHTML = status("Searching…");
    delay = setTimeout(async () => {
      try {
        let d = await api(
          "search/songs?query=" + encodeURIComponent(q) + "&page=1&limit=20",
        );
        if (n === seq) {
          list(tracks(d.results));
          indexTracks();
        }
      } catch {
        if (n === seq)
          el.innerHTML = status("Couldn’t reach search. Try again.");
      }
    }, 350);
  };
  el.onclick = (e) => {
    const target = e.target.closest("button");
    if (!target) return;
    let k = target.dataset.do.split(" ")[1];
    if (p.ids.includes(k)) {
      toast("Already added");
      return;
    }
    if (!p.ids.length && !p.customArt) p.art = D[k].image;
    p.ids.push(k);
    updateTaste();
    target.querySelector("svg:last-child").outerHTML = I("Check");
    save();
    render();
  };
}
function queue(id = "") {
  const editing = !!id,
    ids = editing ? st.lists[id].ids : st.queue;
  const top = editing
    ? ""
    : block("jam","Jam","UsersRound",jamLink() ? "Manage" : "Invite friends") + btn("create queue", "Save as playlist", "pill ghost") +
      block(
        "option autoplay",
        "Autoplay similar songs",
        "Radio",
        st.autoplay ? "On" : "Off",
      );
  const list = ids
    .map(
      (key, i) =>
        '<div class="track mover" data-idx="' +
        i +
        '">' +
        btn(
          "playrow " + i,
          cover(D[key].image) +
            copy(D[key].name, names(D[key])) +
            (!editing && selected && i === st.index ? eq : ""),
          "grow left",
        ) +
        ic("move " + i, "GripHorizontal", "Move " + D[key].name, "grip") +
        (editing || i !== st.index
          ? ic("delrow " + i, "X", "Remove " + D[key].name)
          : '<span class="menuSpace" aria-hidden="true"></span>') +
        "</div>",
    )
    .join("");
  show(
    editing ? "Reorder songs" : "Queue",
    top +
      '<div id="sort">' +
      (list || status("Add songs to start arranging.")) +
      "</div>",
  );
  sheet.dataset.edit = id;
  bindQueue($("#sort"), id);
}
// Existing indices, rather than song IDs, keep repeated tracks distinct.
function newRowIndex(i, from, to) {
  if (i === from) return to;
  if (i > from && (to < 0 || i <= to)) return i - 1;
  if (i < from && to >= 0 && i >= to) return i + 1;
  return i;
}
function bindQueue(list, id) {
  let drag, raf;
  function update() {
    if (!drag || !sheet.open || !list.isConnected) return;
    const { row, rows, start, client, scroll, from, step, ceiling, floor } =
      drag;
    const edge =
      client > floor ? client - floor : client < ceiling ? client - ceiling : 0;
    if (edge)
      sheet.scrollTop += Math.sign(edge) * Math.min(12, Math.abs(edge) * 0.35);
    const dy = Math.max(
      -from * step,
      Math.min(
        (rows.length - 1 - from) * step,
        client - start + sheet.scrollTop - scroll,
      ),
    );
    row.style.transform = "translateY(" + dy + "px)";
    const at = from + Math.round(dy / step);
    if (drag.at !== at) {
      const low = Math.min(at, drag.at),
        high = Math.max(at, drag.at);
      for (let i = low; i <= high; i++) {
        if (i === from) continue;
        const diff = newRowIndex(i, from, at) - i;
        rows[i].style.transform = diff
          ? "translateY(" + diff * step + "px)"
          : "";
      }
      drag.at = at;
    }
    if (edge) raf = requestAnimationFrame(update);
  }
  list.onpointerdown = (e) => {
    const handle = e.target.closest(".grip");
    if (!handle || e.button !== 0 || !e.isPrimary || list.children.length < 2)
      return;
    const row = handle.closest(".mover"),
      from = +row.dataset.idx;
    const bounds = sheet.getBoundingClientRect();
    drag = {
      row,
      rows: list.children,
      from,
      at: from,
      pointer: e.pointerId,
      start: e.clientY,
      scroll: sheet.scrollTop,
      step: list.children[1].offsetTop - list.children[0].offsetTop,
      ceiling: bounds.top + 92,
      floor: bounds.bottom - 48,
    };
    handle.setPointerCapture(e.pointerId);
  };
  list.onpointermove = (e) => {
    if (!drag || drag.pointer !== e.pointerId) return;
    if (!drag.active) {
      if (Math.abs(e.clientY - drag.start) < 5) return;
      drag.active = true;
      drag.row.classList.add("moving");
      list.classList.add("sorting");
    }
    drag.client = e.clientY;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(update);
  };
  function release(e) {
    if (!drag || drag.pointer !== e.pointerId) return;
    if (drag.active && e.type === "pointerup") {
      drag.client = e.clientY;
      cancelAnimationFrame(raf);
      update();
    }
    cancelAnimationFrame(raf);
    const { active, from, at, row, rows } = drag;
    drag = null;
    if (!active) return;
    ignoreClick = Date.now() + 180;
    if (e.type === "pointerup" && at !== from) {
      rearrange(id, from, at);
    } else {
      row.classList.remove("moving");
      list.classList.remove("sorting");
      for (const item of rows) item.style.transform = "";
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    list.addEventListener(event, release);
}
function rowPositions(from, to) {
  const rows = $("#sort")?.children;
  if (!rows || !motionOK()) return [];
  const prior = [];
  for (let i = 0; i < rows.length; i++) {
    const next = newRowIndex(i, from, to);
    if (next < 0) continue;
    const top = rows[i].getBoundingClientRect().top;
    if (top > -100 && top < innerHeight + 100) prior.push({ next, top });
  }
  return prior;
}
function settleRows(prior) {
  const rows = $("#sort").children;
  const layout = prior
    .filter(({ next }) => rows[next])
    .map(({ next, top }) => [
      rows[next],
      top - rows[next].getBoundingClientRect().top,
    ]);
  for (const [row, dy] of layout) {
    if (Math.abs(dy) > 0.5)
      motion(
        row,
        [{ transform: "translateY(" + dy + "px)" }, { transform: "none" }],
        260,
      );
  }
}
function rearrange(id, i, to) {
  let ids = id ? st.lists[id].ids : st.queue,
    y = sheet.scrollTop;
  if (
    i < 0 ||
    i >= ids.length ||
    to >= ids.length ||
    (!id && i === st.index && to < 0)
  )
    return;
  const prior = rowPositions(i, to);
  let [key] = ids.splice(i, 1);
  if (to >= 0) ids.splice(to, 0, key);
  if (!id) st.index = newRowIndex(st.index, i, to);
  else {
    if (!st.lists[id].customArt) st.lists[id].art = D[ids[0]]?.image || -1;
    updateTaste();
  }
  save();
  paint();
  if (id) render();
  queue(id);
  sheet.scrollTop = y;
  settleRows(prior);
  if (to >= 0) {
    sheet
      .querySelector('[data-do="move ' + to + '"]')
      ?.focus({ preventScroll: true });
  }
}
async function importLink() {
  show(
    "Import playlist",
    '<form id="linkForm"><p>Paste a public JioSaavn playlist link or playlist ID. You’ll get an editable copy.</p><label class="field"><input required placeholder="JioSaavn playlist link" aria-label="Playlist link"></label><button class="pill">Import playlist</button><p role="status"></p></form>',
  );
  const f = $("#linkForm");
  f.onsubmit = async (e) => {
    e.preventDefault();
    let val = f.querySelector("input").value.trim(),
      msg = f.querySelector("[role=status]"),
      b = f.querySelector("button");
    if (
      !/^(?:\d+|https:\/\/(?:www\.)?jiosaavn\.com\/(?:s\/)?(?:featured|playlist|playlists)\/[^\s]+)$/.test(
        val,
      )
    ) {
      msg.textContent = "Enter a JioSaavn playlist URL or numeric ID.";
      return;
    }
    b.disabled = true;
    msg.textContent = "Opening playlist…";
    try {
      let d = await api(
        "playlists?" +
          (/^\d+$/.test(val) ? "id=" : "link=") +
          encodeURIComponent(val) +
          "&limit=100&page=1",
      );
      let ids = tracks(d.songs);
      if (!ids.length) throw Error();
      const count = Number(d.songCount) || ids.length;
      for (
        let i = 2;
        ids.length < count && i <= 10 && f.isConnected && sheet.open;
        i++
      ) {
        try {
          let extra = await api(
            "playlists?id=" + encodeURIComponent(d.id) + "&limit=100&page=" + i,
          );
          let next = uniq([...ids, ...tracks(extra.songs)]);
          if (next.length === ids.length) break;
          ids = next;
        } catch {
          break;
        }
      }
      if (!f.isConnected || !sheet.open) return;
      let id = "p" + Date.now();
      st.lists[id] = {
        id,
        name: decode(d.name) || "Imported playlist",
        art: url(d.image?.at(-1)?.url) || -1,
        customArt: true,
        ids: uniq(ids),
      };
      indexTracks();
      save();
      updateTaste();
      go("mix", id);
      toast(ids.length + " of " + count + " songs imported");
    } catch {
      msg.textContent =
        "No tracks found. Check the link or search by playlist name.";
      b.disabled = false;
    }
  };
}
function restoreBackup(file) {
  if (!file || file.size > 5500000) {
    toast("Choose a Hush backup under 5 MB");
    return;
  }
  file
    .text()
    .then((raw) => {
      const v = JSON.parse(raw);
      if (
        v.format !== "hush-1" ||
        !Array.isArray(v.lists) ||
        !Array.isArray(v.songs)
      )
        throw Error();
      const safeId = (i) =>
        typeof i === "string" &&
        /^[a-z0-9_-]{1,90}$/i.test(i) &&
        !(i in Object.prototype);
      const clean = (x) => ({
        id: String(x.id),
        name: String(x.name).slice(0, 250),
        image: url(String(x.image)),
        sub: String(x.sub || "").slice(0, 250),
      });
      const songs = v.songs
        .filter((t) => safeId(t.id) && t.streams.some((u) => url(u)))
        .map((t) => ({
          ...clean(t),
          link: url(t.link),
          duration: Number(t.duration) || 0,
          language: String(t.language || "").slice(0, 40),
          rates: t.streams.map((u,i) => url(u) ? Number(t.rates?.[i]) || 0 : null).filter(n => n !== null),
          streams: t.streams.filter((u) => url(u)),
          artists: t.artists.map(clean).filter((a) => safeId(a.id)),
          album:
            t.album?.id && safeId(String(t.album.id)) ? clean(t.album) : {},
        }));
      const available = new Set([...Object.keys(D), ...songs.map((t) => t.id)]);
      const ids = (a) => uniq(a.filter((i) => available.has(i)));
      const lists = v.lists.map((x) => ({
        ids: ids(x.ids),
        name: String(x.name).slice(0, 50),
        customArt: !!x.customArt,
        art:
          Number.isInteger(x.art) && x.art >= -1 && x.art <= 8
            ? x.art
            : url(String(x.art)) || -1,
      }));
      const likes = ids(v.liked),
        artists = v.artists.map(clean).filter((t) => safeId(t.id)),
        albums = v.albums.map(clean).filter((t) => safeId(t.id));
      show(
        "Merge library",
        "<p>Add " +
          lists.length +
          " playlists and " +
          likes.length +
          ' likes to your current library? Existing playlists stay in place.</p><button class="pill" id="merge">Merge library</button>',
      );
      $("#merge").onclick = () => {
        const stamp = Date.now();
        songs.forEach((t) => (D[t.id] ??= t));
        lists.forEach((l, i) => {
          let id = "p" + stamp + "_" + i;
          st.lists[id] = { id, ...l };
        });
        st.liked = uniq(st.liked.concat(likes));
        for (let [to, from] of [
          [st.artists, artists],
          [st.albums, albums],
        ])
          for (let x of from) if (!to.some((t) => t.id === x.id)) to.push(x);
        indexTracks();
        save();
        updateTaste();
        tab = "Playlists";
        go("library");
      };
    })
    .catch(() => toast("Invalid Hush backup"));
}
function exportBackup() {
  let lists = [
    ...Object.values(st.lists),
    ...st.saved.map(collection).filter(Boolean),
  ];
  let songs = uniq([...st.liked, ...lists.flatMap((x) => x.ids)])
    .map((i) => D[i])
    .filter(t => t && !t.local);
  let data = JSON.stringify({
    format: "hush-1",
    songs,
    lists,
    liked: st.liked,
    albums: st.albums,
    artists: st.artists,
  });
  if (window.HushAndroid) return HushAndroid.exportLibrary(data);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  a.download =
    "Hush-library-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const pref = (key, title, detail = "") =>
  '<button type="button" class="simple settingSwitch" role="switch" data-do="option ' +
  key +
  '" aria-checked="' +
  !!st[key] +
  '"><span class="grow">' +
  esc(title) +
  "</span>" +
  (detail ? "<small>" + esc(detail) + "</small>" : "") +
  '<span aria-hidden="true" class="toggleTrack"></span></button>';
function settingGroup(title, content) {
  return '<section class="preferenceGroup"><h3>' + esc(title) + "</h3>" + content + "</section>";
}
function settings() {
  const sleep = st.sleepEnd ? "End of track" : st.sleep > Date.now()
    ? Math.ceil((st.sleep - Date.now()) / 60000) + " min" : "Off";
  const quality = [96, 160, 320].map(rate =>
    btn("quality " + rate, rate + " kbps", st.quality === rate ? "picked" : "")
  ).join("");
  const sound = '<div class="quality"><b>Stream quality</b>' +
    '<div class="timeChoices" role="group" aria-label="Stream quality">' + quality +
    "</div><small>Applies to the next song when available.</small></div>" +
    block("sound", "Equaliser", "SlidersVertical") +
    block("effects", "Audio effects", "AudioLines");
  const playerOptions = block("appearance", "Appearance", "Palette", st.vinyl ? "Vinyl" : "Immersive") +
    pref("autoplay", "Autoplay similar songs") + block("sleep", "Sleep timer", "Moon", sleep);
  const androidOptions = window.HushAndroid ? settingGroup("Android",
    block("notifications", "Media controls & island", "Smartphone") +
    block("pinPlayer", "Add home screen widget", "Disc3")) : "";
  show("Player settings",
    settingGroup("Player", playerOptions) + androidOptions + settingGroup("Sound", sound) +
    settingGroup("Library & app", block("data", "Library backup", "FolderHeart") +
      androidDownloadLink() + block("about", "About Hush", "Info")), "settings");
}
function profile() {
  show("Profile", profileCard() +
      block("jam", "Jam", "UsersRound", jamLink() ? "Live" : "") +
      androidDownloadLink() +
      block("appearance","Personalisation","Palette",st.vinyl?"Vinyl":"Immersive") +
      block("settings", "Player settings", "Settings2") +
      block("stats", "Listening stats", "ChartNoAxesColumn") +
      block("queue", "Queue", "ListMusic") +
      block("devices","Switch device","Devices") +
      block("sleep", "Sleep timer", "Moon") +
      block("welcome", "Music preferences", "Languages", languageSummary()) +
      block("favorites", "Choose artists", "UsersRound") +
      block("data", "Library and imports", "FolderHeart") +
      (!window.HushAndroid && !standalone() ? block("install", "Install web app", "Smartphone") : "") +
      block("about", "About Hush", "Info"),
    "profile",
  );
}
function favorites() {
  const picks = uniq([
    ...st.artists.map((a) => a.id),
    ...feed.ranked.flatMap((id) => D[id].artists.map((a) => a.id)),
    ...Object.keys(entities.artists),
  ])
    .map((id) => entities.artists[id])
    .filter((a) => a?.image)
    .slice(0, 15);
  show(
    "What’s on repeat?",
    '<p>Follow artists to shape your mixes and see their new releases.</p><div class="grid">' +
      picks
        .map((a) =>
          btn(
            "favArtist " + a.id,
            cover(a.image, "round") +
              '<span class="cut">' +
              esc(a.name) +
              "</span>",
            "card " + (st.artists.some((x) => x.id === a.id) ? "selected" : ""),
          ),
        )
        .join("") +
      '</div><div class="between section">' +
      btn("search", "Find more", "muted") +
      btn("close", "Done", "pill") +
      "</div>",
  );
  for (const el of sheet.querySelectorAll('[data-do^="favArtist "]'))
    el.setAttribute("aria-pressed", String(el.classList.contains("selected")));
}
function storage() {
  show(
    "Your library",
    "<p>Your songs and playlists are saved in this browser. Back up before switching devices or clearing site data.</p>" +
      cloudControl() +
      block("spotify","Import from Spotify","ListMusic") +
      block("importLink", "Import JioSaavn playlist", "Link2") +
      block("export", "Export library", "Download") +
      block("restore", "Restore from backup", "Upload") +
      '<input type="file" id="backup" accept="application/json,.json" hidden><small>Includes playlists, liked songs, saved albums and followed artists. Audio, history and preferences stay out of the file.</small>',
  );
  $("#backup").onchange = (e) => restoreBackup(e.target.files[0]);
}
let sleepChoice=30;
function sleepPanel(edit=false) {
  const active = !edit && (st.sleepEnd || st.sleep>Date.now());
  sleepChoice = st.sleepEnd ? "end" : st.sleep>Date.now() ? Math.ceil((st.sleep-Date.now())/60000) : 30;
  const art = '<svg class="crescent" viewBox="0 0 160 94" aria-hidden="true">'+
    '<path d="M87 10C61 5 41 29 47 53s33 35 53 21q12-8 14-21C84 64 65 32 87 10Z" fill="#ffe498"/>'+
    '<path d="M57 48q4 6 9 0m8 7q4 6 9 0" fill="none" stroke="#3a2b21" stroke-linecap="round" stroke-width="3"/>'+
    '<g fill="#f1ba8a"><ellipse cx="55" cy="54" rx="5" ry="2.5"/><ellipse cx="85" cy="62" rx="5" ry="2.5"/></g>'+
    '<path class="stars" d="M107 6q1 11 10 11-9 1-10 12-1-11-10-12 9 0 10-11M30 32q1 7 7 7-6 1-7 8-1-7-7-8 6 0 7-7M132 55q1 6 6 6-5 1-6 7-1-6-6-7 5 0 6-6" fill="#fff1c7"/></svg>';
  show("Sleep timer", '<div class="bedtime">'+art+
    '<h1 id="count"></h1><p id="until"></p>'+
    (active ? '<div class="setupFoot">'+btn("editTimer","Change","autoLang")+btn("timer 0","Cancel timer","butter")+"</div>" :
    '<div class="timeChoices">'+[15,30,45,60].map(n=>btn("mins "+n,n+" min")).join("")+"</div>"+
    '<div class="minuteAdjust">'+ic("adjust -1","Minus","One minute less")+
      btn("mins end",I("Disc3")+"End of song")+ic("adjust 1","Plus","One minute more")+"</div>"+
    pref("snooze","Fade out gently",st.snooze ? "30 sec" : "Off")+
    btn("timer custom","Start timer","butter startTimer"))+"</div>");
  $(".bedtime").dataset.running=String(!!active);
  timerCopy();
}
function timerCopy() {
  document.body.classList.toggle("timed",!!st.sleepEnd || st.sleep>Date.now());
  if(!sheet.open || !$(".bedtime")) return;
  const active = $(".bedtime").dataset.running==="true";
  if(active && !st.sleepEnd && !st.sleep) return sleepPanel();
  const end = active ? st.sleepEnd : sleepChoice==="end";
  const stamp = active ? st.sleep : Date.now()+sleepChoice*60000;
  const counter = end ? "End of song" : active ?
    time(Math.max(0,Math.ceil((stamp-Date.now())/1000)))+" left" : sleepChoice+" min";
  const hint = end ? "Music will pause when this song ends." :
    "Music will pause at "+new Date(stamp).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})+".";
  if($("#count").textContent!==counter) $("#count").textContent=counter;
  if($("#until").textContent!==hint) $("#until").textContent=hint;
  if(!active) {
    for(const b of sheet.querySelectorAll('[data-do^="mins "]'))
      b.setAttribute("aria-pressed",String(b.dataset.do==="mins "+sleepChoice));
    const label=end ? "Stop after this song" : "Start timer";
    if($(".startTimer").textContent!==label) $(".startTimer").textContent=label;
  }
}
function setSleep(b) {
  const choice=b==="custom"?sleepChoice:0;
  st.sleepEnd = choice==="end";
  st.sleep = choice && !st.sleepEnd ? Date.now()+choice*60000 : 0;
  if(st.snooze && choice && audio!==standardAudio) initSound();
  if(graph) {
    graph.master.gain.cancelScheduledValues(graph.ctx.currentTime);
    graph.master.gain.value=1;
    graph.sleepTarget=null;
  }
  save();
  sheet.close();
  timerCopy();
  toast(!choice ? "Sleep timer off" : st.sleepEnd ? "Pausing after this song" : "Pausing in "+choice+" min");
}
// A timer that expired while the app was closed must not pause a fresh play.
if (st.sleep && st.sleep<=Date.now()) st.sleep=0;
setInterval(() => {
  timerCopy();
  let secs =
    st.sleepEnd && audio.duration
      ? audio.duration - audio.currentTime
      : st.sleep
        ? (st.sleep - Date.now()) / 1000
        : Infinity;
  if (st.sleep && secs <= 0) {
    st.sleep = 0;
    audio.pause();
    stopTail();
    save();
    toast("Sleep timer ended");
    secs = Infinity;
  }
  const target = st.snooze ? Math.min(1, Math.max(0, secs / 30)) : 1;
  if(audio===standardAudio && audio.readyState && audio.level!==target) {
    audio.level=target;
    audio.send("volume",Math.round(target*1000));
  }
  if (graph) {
    if (graph.sleepTarget !== target) {
      graph.sleepTarget = target;
      graph.master.gain.setTargetAtTime(target, graph.ctx.currentTime, 0.15);
    }
  }
}, 500);
function buildEffects(ctx, src, gain, filters, last) {
  const master = ctx.createGain(),
    bass = ctx.createBiquadFilter(),
    wet = ctx.createGain(),
    echo = ctx.createConvolver(),
    split = ctx.createChannelSplitter(2),
    merge = ctx.createChannelMerger(2);
  const first = ctx.createGain();
  src.disconnect();
  src.connect(first).connect(gain);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  gain.connect(analyser);
  bass.type = "lowshelf";
  bass.frequency.value = 115;
  last.connect(bass);
  bass.channelCount = 2;
  bass.channelCountMode = "explicit";
  bass.connect(split);
  const matrix = [];
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      let channel = ctx.createGain();
      split.connect(channel, i);
      channel.connect(merge, 0, j);
      matrix.push(channel);
    }
  merge.connect(master);
  master.connect(ctx.destination);
  const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.2, ctx.sampleRate);
  for (let n = 0; n < 2; n++) {
    let c = impulse.getChannelData(n);
    for (let j = 0; j < c.length; j++)
      c[j] = (Math.random() * 2 - 1) * (1 - j / c.length) ** 3;
  }
  echo.buffer = impulse;
  merge.connect(echo).connect(wet).connect(master);
  return {
    ctx,
    analyser,
    samples: new Float32Array(analyser.fftSize),
    gain,
    filters,
    master,
    bass,
    wet,
    matrix,
    inputs: new Map([[audio===standardAudio ? browserAudio : audio, first]]),
  };
}
function applyEffects() {
  if (!graph) return;
  let time = graph.ctx.currentTime;
  graph.bass.gain.setTargetAtTime(st.bass, time, 0.02);
  graph.wet.gain.setTargetAtTime(st.room / 100, time, 0.02);
  graph.matrix.forEach((v, i) =>
    v.gain.setTargetAtTime(
      (1 + ((i === 0 || i === 3 ? 1 : -1) * st.width) / 100) / 2,
      time,
      0.02,
    ),
  );
}
function effects() {
  if (!initSound()) {
    toast("Audio effects unavailable in this browser");
    return;
  }
  let range = (key, label, max, unit) =>
    '<label class="effect"><span class="between">' +
    label +
    "<output>" +
    st[key] +
    unit +
    '</output></span><input data-unit="' +
    unit +
    '" aria-label="' +
    label +
    '" data-effect="' +
    key +
    '" type="range" min="0" max="' +
    max +
    '" value="' +
    st[key] +
    '"></label>';
  show(
    "Audio effects",
    range("bass", "Bass boost", 9, " dB") +
      range("width", "Stereo width", 150, "%") +
      range("room", "Reverb", 45, "%") +
      head("Track transitions") +
      range("fade", "Crossfade", 10, " s") +
      pref("continuous", "Preload next song") +
      "<small>Preloading uses extra data. Crossfade needs a buffered next track and takes priority over preloading alone.</small>" +
      btn("resetfx", "Reset effects", "muted"),
  );
  sheet.querySelectorAll("[data-effect]").forEach(
    (el) =>
      (el.oninput = () => {
        st[el.dataset.effect] = +el.value;
        el.parentElement.querySelector("output").textContent =
          el.value + el.dataset.unit;
        applySound();
        applyEffects();
        save();
      }),
  );
}
let spare,
  tail,
  preparing = "",
  mixing = false,
  suggestedFor = "";
function stopTail() {
  if (tail) {
    tail.pause();
    tail = null;
  }
  if (graph) {
    const g = graph.inputs.get(audio)?.gain;
    g?.cancelScheduledValues(0);
    if (g) g.value = 1;
  }
  mixing = false;
}
function nextSong() {
  if (st.sleepEnd || st.repeat === 2) return null;
  return D[st.queue[st.index + 1]] || (st.repeat === 1 ? D[st.queue[0]] : null);
}
async function suggest() {
  let song = cur(),
    last = st.queue.length;
  if (
    song.local || !st.autoplay ||
    st.repeat ||
    st.sleepEnd ||
    st.index !== last - 1 ||
    suggestedFor === song.id
  )
    return;
  suggestedFor = song.id;
  // Use primary performers and collaborators. The final credit can be a lyricist.
  const artists=song.artists.filter(a=>a.id).slice(0,2);
  const choices=artists.flatMap(a=>byArtist(a.id).map(t=>t.id));
  await Promise.allSettled(artists.map(async a=>{
    const result=await api("artists/"+a.id+"/songs?page=0&limit=20",7500);
    choices.push(...tracks(result.songs));
  }));
  indexTracks();
  if (song.id !== cur()?.id || !st.autoplay || st.queue.length !== last ||
      st.repeat || st.sleepEnd || st.index !== last - 1) return;
  const queued = new Set(st.queue);
  const pool = uniq([...choices, ...(feed.ranked || []), ...(feed.chart?.ids || []), ...(feed.fresh?.ids || [])]);
  const titleKey=t=>shortName(t.name).toLowerCase()+"|"+(t.artists[0]?.id||"");
  const heardTitles=new Set([...queued].filter(id=>D[id]).map(id=>titleKey(D[id])));
  const add = rankTracks(pool.filter(id=>D[id] && !queued.has(id) && !heardTitles.has(titleKey(D[id]))),
    taste(),dayKey()+song.id,song).slice(0,6);
  if (add.length) {
    st.queue.push(...add);
    save();
    paint();
    if ($("#sort:not(.sorting)") && sheet.open && sheet.dataset.edit === "")
      queue();
  }
}
function transitionTick(ended = false) {
  if (!played || (audio.paused && !ended) || !audio.duration || mixing || audio.seeking)
    return;
  if (audio.duration - audio.currentTime < 45) suggest();
  const next = nextSong(),
    remaining = audio.duration - audio.currentTime;
  if (
    !next || next.local ||
    (!st.fade && !st.continuous) ||
    remaining > Math.max(14, st.fade + 6) ||
    !graph ||
    st.sleepEnd
  )
    return;
  if (!spare) {
    spare = new Audio();
    spare.volume = audio.volume;
    spare.crossOrigin = "anonymous";
    spare.preload = "auto";
    const input = graph.ctx.createGain();
    graph.ctx
      .createMediaElementSource(spare)
      .connect(input)
      .connect(graph.gain);
    graph.inputs.set(spare, input);
  }
  const nextStream = streamOrder(next)[0];
  if (!nextStream) return;
  if (preparing !== nextStream) {
    preparing = nextStream;
    spare.src = nextStream;
    spare.load();
  }
  if ((!st.fade && !ended) || (!ended && remaining > st.fade) || spare.readyState < 3) return;
  const old = audio,
    newSong = spare,
    token = playToken;
  const target = graph.inputs.get(newSong).gain;
  target.cancelScheduledValues(0);
  target.value = 0;
  mixing = true;
  newSong
    .play()
    .then(() => {
      if (
        token !== playToken ||
        (old.paused && !ended) ||
        !mixing ||
        nextSong()?.id !== next.id
      ) {
        if (newSong !== audio) newSong.pause();
        mixing = false;
        return;
      }
      const now = graph.ctx.currentTime,
        duration = ended ? 0 : Math.max(0.03, Math.min(remaining, st.fade));
      const out = graph.inputs.get(old).gain;
      out.cancelScheduledValues(now);
      out.setValueAtTime(1, now);
      out.linearRampToValueAtTime(0, now + duration);
      target.setValueAtTime(0, now);
      target.linearRampToValueAtTime(1, now + duration);
      ++playToken;
      for (const h of ["onplaying", "onpause", "onended", "ontimeupdate"]) {
        newSong[h] = old[h];
        old[h] = null;
      }
      old.onwaiting = null;
      old.onerror = null;
      old.onloadedmetadata = null;
      tail = old;
      spare = old;
      audio = newSong;
      preparing = "";
      finishListen();
      st.index = (st.index + 1) % st.queue.length;
      played = false;
      pendingTime = 0;
      audio.onerror = () => loadSong(audio.currentTime);
      audio.onplaying();
      setTimeout(
        () => {
          if (tail === old) stopTail();
        },
        duration * 1000 + 80,
      );
    })
    .catch(() => {
      mixing = false;
      if (ended && token === playToken) skip(1,true);
    });
}
let syncLyrics = true,
  lyricGeneration = 0;
async function lyrics(id) {
  const t = D[id],
    gen = ++lyricGeneration;
  if (t.local) { sheet.close(); return; }
  show(
    "Lyrics",
    '<div class="row lyricSong">' +
      cover(t.image) +
      copy(t.name, names(t)) +
      ic(
        "lyricPlay " + id,
        id === cur()?.id && !audio.paused ? "Pause" : "Play",
        "Play or pause",
        "fill",
      ) +
      '</div><div id="lyrics">' +
      status("Finding lyrics…") +
      "</div>" +
      btn("sync", I("AudioLines") + "Back to live", "pill live"),
  );
  sheet.className = "words";
  const el = $("#lyrics");
  syncLyrics = true;
  clearInterval(lyricTimer);
  try {
    let key = t.name.replace(/\s*\(From .*/i, "");
    const get = async (route, p) => {
      let r = await fetch(
        "https://lrclib.net/api/" + route + "?" + new URLSearchParams(p),
        { signal: AbortSignal.timeout(8500) },
      );
      if (!r.ok) return null;
      return r.json();
    };
    let v = await get("get", {
      artist_name: t.artists.at(-1)?.name || "",
      track_name: key,
      album_name: t.album?.name || "",
      duration: t.duration,
    }).catch(() => null);
    if (!v && el.isConnected && sheet.open) {
      const found = (await get("search", { track_name: key })) || [];
      v = found
        .filter(
          (x) =>
            Math.abs(x.duration - t.duration) < 6 &&
            t.artists.some((a) =>
              x.artistName.toLowerCase().includes(a.name.toLowerCase()),
            ),
        )
        .sort((a, b) => Number(!!b.syncedLyrics) - Number(!!a.syncedLyrics))[0];
    }
    if (!el.isConnected || gen !== lyricGeneration || !sheet.open) return;
    if (!v) throw Error();
    lines = enhancedLines(v.syncedLyrics || "");
    if (!lines.length) {
      el.textContent = v.plainLyrics || "No lyrics available.";
      rise(el, 8, 0, 280);
      return;
    }
    el.innerHTML = lines
      .map((l, i) =>
        btn(
          "line " + id + " " + i,
          lyricCopy(l) + "<small>" + time(l[0]) + "</small>",
          "simple",
        ),
      )
      .join("");
    rise(el, 9, 0, 295);
    let prev = -2;
    for (let event of ["touchmove", "wheel", "pointerdown"])
      el.addEventListener(
        event,
        () => {
          syncLyrics = false;
          sheet.classList.add("manual");
        },
        { passive: true },
      );
    lyricTimer = setInterval(() => {
      if (!el.isConnected || !sheet.open || gen !== lyricGeneration) {
        clearInterval(lyricTimer);
        return;
      }
      if (cur()?.id !== id) return;
      let i = lines.findLastIndex((x) => x[0] <= audio.currentTime);
      lyricPulse(el.children[i],audio.currentTime);
      if (i !== prev || (syncLyrics && sheet.classList.contains("manual"))) {
        el.children[prev]?.classList.remove("sing");
        el.children[i]?.classList.add("sing");
        if (syncLyrics) {
          sheet.classList.remove("manual");
          const current = el.children[i];
          if (current) {
            const center =
              current.offsetTop + (current.offsetHeight - el.clientHeight) / 2;
            el.scrollTo({
              top: Math.max(0, center),
              behavior: motionOK() ? "smooth" : "instant",
            });
          }
        }
        prev = i;
      }
    }, lines.some(line => line[2].length) ? 65 : 200);
  } catch {
    if (el.isConnected)
      el.innerHTML =
        status("Lyrics are unavailable for this recording.") +
        btn("lyrics " + id, "Retry", "pill ghost");
  }
}
function extraAction(s) {
  let [k, a, b] = s.split(" ");
  switch (k) {
    case "install":
      if (installEvent) {
        installEvent.prompt();
        installEvent = null;
      } else
        show(
          "Install Hush",
          "<p>Open this page in Chrome on Android. In the ⋮ menu, choose “Add to Home screen”, then “Install” if offered.</p><p>If Chrome only offers a shortcut, you can still launch Hush from there.</p>",
        );
      break;
    case "favorites":
      favorites();
      break;
    case "favArtist": {
      let n = st.artists.findIndex((x) => x.id === a);
      if (n < 0) st.artists.unshift(entities.artists[a]);
      else st.artists.splice(n, 1);
      save();
      updateTaste();
      const picked = sheet.querySelector(
        '[data-do="favArtist ' + CSS.escape(a) + '"]',
      );
      if (picked) {
        picked.classList.toggle("selected", n < 0);
        picked.setAttribute("aria-pressed", String(n < 0));
        motion(
          picked.querySelector(".art"),
          [{ scale: 0.91 }, { scale: 1.03, offset: 0.7 }, { scale: 1 }],
          370,
        );
      }
      if (view === "home") {
        buildFeed();
        repaintFeed();
      } else if (view === "library") render();
      break;
    }
    case "lyricPlay":
      if (cur()?.id === a) toggle();
      else start([a], 0, "single");
      break;
    case "sync":
      syncLyrics = true;
      break;
    case "data":
      storage();
      break;
    case "export":
      exportBackup();
      break;
    case "restore":
      $("#backup").click();
      break;
    case "importLink":
      importLink();
      break;
    case "pick":
      picker(a);
      break;
    case "edit":
      editList(a);
      break;
    case "reorder":
      queue(a);
      break;
    case "playrow":
      if (sheet.dataset.edit)
        start(st.lists[sheet.dataset.edit].ids, +a, sheet.dataset.edit);
      else {
        st.index = +a;
        loadSong();
      }
      sheet.close();
      break;
    case "move": {
      const id = sheet.dataset.edit,
        ids = id ? st.lists[id].ids : st.queue;
      show(
        "Move song",
        copy(D[ids[a]].name) +
          '<div class="between">' +
          (+a ? btn("to " + a + " " + (+a - 1), "Move up", "pill ghost") : "") +
          (+a < ids.length - 1
            ? btn("to " + a + " " + (+a + 1), "Move down", "pill ghost")
            : "") +
          "</div>" +
          btn("reorder " + id, "Done"),
      );
      break;
    }
    case "to":
      rearrange(sheet.dataset.edit, +a, +b);
      break;
    case "delrow":
      rearrange(sheet.dataset.edit, +a, -1);
      break;
    case "appearance":
      appearance();
      break;
    case "option":
      st[a] = a === "snooze" ? (st.snooze ? 0 : 30) : !st[a];
      save();
      if (a === "motion") {
        document.body.classList.toggle("still", !st.motion);
        dockCover();
      }
      if (a === "autoplay") suggestedFor = "";
      if (a === "continuous") activateEffects();
      if (a === "volumeButton") paint();
      if (a === "snooze" && st.snooze && (st.sleepEnd || st.sleep) && audio!==standardAudio) initSound();
      if (lastTap?.matches(".settingSwitch")) {
        lastTap.setAttribute("aria-checked", String(!!st[a]));
        if (a === "snooze")
          lastTap.querySelector("small").textContent = st[a] ? "30 sec" : "Off";
      } else if ($("#sort")) queue();
      break;
    case "notifications": notificationPanel(); break;
    case "effects":
      effects();
      break;
    case "resetfx":
      Object.assign(st, {
        width: 100,
        bass: 0,
        fade: 0,
        room: 0,
        continuous: false,
      });
      save();
      effects();
      break;
    case "quality":
      st.quality=+a;
      save();
      for (const el of sheet.querySelectorAll(".quality button")) {
        el.classList.toggle("picked",el.dataset.do===s);
        el.setAttribute("aria-pressed",String(el.dataset.do===s));
      }
      break;
    case "editTimer": sleepPanel(true); break;
    case "adjust":
      sleepChoice=Math.max(1,Math.min(120,(sleepChoice==="end"?30:sleepChoice)+Number(a)));
      timerCopy();
      break;
    case "mins":
      sleepChoice=a==="end" ? a : Number(a);
      timerCopy();
      rise($("#count"), 4, 0, 210);
      break;
    default:
      return false;
  }
  return true;
}
init().catch((e) => {
  console.error(e);
  page.innerHTML = status("Couldn’t open the library. Reload to try again.");
});
