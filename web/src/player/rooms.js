// One Hush player and queue for both transports. Each listener resolves the
// shared catalogue IDs independently. No files, stream URLs or profile photos.
let room = null;
const onlineId = (id) =>
  typeof id === "string" &&
  /^[a-zA-Z0-9_-]{1,40}$/.test(id) &&
  !id.startsWith("local-") &&
  !(id in Object.prototype);
function inviteId(text) {
  const match = String(text)
    .trim()
    .match(
      /(?:^|#jam=|hush:\/\/jam\/|Join my Hush Jam · )([a-f0-9]{24})(?:\s|$)/i,
    );
  return match?.[1]?.toLowerCase() || "";
}
const randomRoomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
function receiveJam() {
  const id = inviteId(location.hash);
  if (id) {
    history.replaceState({}, "", location.pathname);
    if (window.HushAndroid) window.offerJam(id);
    else {
      show("Join Jam", ui.invite(id));
    }
    return true;
  }
  if (location.protocol === "http:" && /^#[0-9a-f]{32}$/.test(location.hash)) {
    jamPanel("", location.hash.slice(1));
    return true;
  }
  return false;
}
window.offerJam = (code) => {
  if (room) return toast("Leave the current Jam first");
  if (inviteId(code)) jamPanel(code);
};
const jamName = () =>
  String(st.nickname || "Listener")
    .trim()
    .slice(0, 32) || "Listener";
function jamPanel(code = "", lan = "") {
  if (room?.pending) {
    show(
      "Jam",
      '<div class="jamArt"><i></i><i></i><i></i></div><p class="jamCopy" role="status">Connecting…</p>' +
        btn("endJam", "Cancel", "pill ghost wideButton"),
      "jam",
    );
    return;
  }
  if (!room) {
    const eligible = selected && cur() && !cur().local;
    show(
      "Jam",
      '<div class="jamArt"><i></i><i></i><i></i></div><h2 class="jamHeading">Listen together</h2>' +
        '<p class="jamCopy">Pick songs together. Each listener can use their own headphones or just add to the queue.</p>' +
        (lan
          ? btn("joinLocal", "Join on Wi-Fi", "pill wideButton")
          : '<form id="joinForm"><label class="field">' +
            I("Link2") +
            '<input aria-label="Jam invite" required placeholder="Paste invite or code" maxlength="500" value="' +
            esc(code) +
            '"></label>' +
            '<button type="submit" class="pill wideButton">Join Jam</button></form>' +
            (eligible
              ? btn("startJam", "Start online Jam", "pill ghost wideButton") +
                (window.HushAndroid?.startJam
                  ? block("localJam", "Start on this Wi-Fi", "Devices")
                  : "")
              : btn(
                  "findJam",
                  "Pick a song to host",
                  "pill ghost wideButton",
                ))) +
        '<small class="jamCopy">' +
        (lan
          ? "Use trusted Wi-Fi only. Local rooms use plain HTTP."
          : "Anyone with the invite can join. The room shares your display name and online queue. It closes after two hours.") +
        "</small>",
      "jam",
    );
    if (lan)
      sheet.querySelector('[data-do="joinLocal"]').onclick = () =>
        joinLocal(lan);
    else
      $("#joinForm").onsubmit = (e) => {
        e.preventDefault();
        const id = inviteId($("#joinForm input").value);
        if (!id) return toast("Paste the full invite or 24-character code");
        startOnline(id);
      };
    return;
  }
  const host = room.mode === "host",
    local = room.local;
  show(
    "Jam",
    '<div class="jamStrip"><span class="jamPulse">' +
      eq +
      "</span>" +
      copy(
        host ? "You’re hosting" : room.data?.host + "’s Jam",
        local ? "Same Wi-Fi" : "Online",
      ) +
      "</div>" +
      '<div id="listeners"></div>' +
      (host
        ? btn("shareJam", "Invite friends", "pill wideButton") +
          (local
            ? '<p class="jamCopy">Share only on trusted Wi-Fi. Local connections use HTTP.</p>'
            : btn(
                "copyJam",
                '<span class="jamCode">' +
                  esc(hostInvite) +
                  "</span>" +
                  I("Copy"),
                "roomLink",
                "Copy Jam code",
              ) +
              '<button role="switch" aria-checked="' +
              room.control +
              '" class="simple settingSwitch" data-do="roomControl"><span class="grow">Let friends control playback</span><span class="toggleTrack"></span></button>')
        : btn(
            "followJam",
            room.follow ? "Stop listening here" : "Listen on this device",
            "pill wideButton",
          )) +
      (!local
        ? '<div class="reacts">' +
          ["Heart", "AudioLines", "Zap"]
            .map((name, i) =>
              ic("react " + i, name, ["Love it", "Good beat", "Energy"][i]),
            )
            .join("") +
          "</div>"
        : "") +
      block("queue", "Shared queue", "ListMusic") +
      block("findJam", "Find a song", "Search") +
      "<small>Use a song’s menu to add it to Jam. Only online songs are shared.</small>" +
      btn("endJam", host ? "End Jam" : "Leave Jam", "pill ghost wideButton"),
    "jam",
  );
  renderRoom();
}
function renderRoom() {
  if (!room || !sheet.open) return;
  const names =
    room.mode === "host"
      ? [st.nickname || "You", ...(room.people || []).map((x) => x.name)]
      : room.data?.members || [];
  const label = room.local
    ? room.mode === "host"
      ? guests + " connected"
      : "Joined"
    : names.slice(0, 12).join(" · ");
  const listeners = $("#listeners");
  if (listeners && listeners.textContent !== label)
    listeners.textContent = label;
  const preview = $("#sharedSongs");
  if (preview && room.data) {
    const tracks = [room.data.song, ...room.data.next].filter(Boolean);
    const key = tracks.map((t) => t.id).join();
    if (preview.dataset.key === key && preview.children.length) return;
    preview.dataset.key = key;
    preview.innerHTML =
      tracks
        .map(
          (t, i) =>
            '<div class="matchSong">' +
            cover(url(t.image)) +
            copy(t.name, t.by) +
            (i === 0 && room.data.song ? eq : "") +
            "</div>",
        )
        .join("") || status("Waiting for a song");
  }
}
function sharedQueue() {
  show(
    "Queue",
    block("jam", "Jam", "UsersRound", "Joined") +
      block("findJam", "Find a song", "Search") +
      '<div id="sharedSongs"></div>',
    "queue",
  );
  renderRoom();
}
function roomBase(mode, local = false) {
  const r = (room = {
    mode,
    local,
    pending: true,
    follow: false,
    control: false,
    started: Date.now(),
    data: null,
  });
  r.timeout = setTimeout(() => {
    if (room === r && r.pending)
      stopJam("Couldn’t connect. Check the invite or network.");
  }, 19500);
  jamPanel();
  return r;
}
function connected(r) {
  if (room !== r) return;
  r.pending = false;
  clearTimeout(r.timeout);
  clearInterval(r.retry);
  r.clock = setInterval(
    () => {
      if (room !== r) return;
      if (Date.now() - r.started > 7200000) return stopJam("Jam expired");
      if (!r.local) syncRoom(r);
      else if (r.mode === "host") publishRoom();
      else pollLocal(r);
    },
    r.local ? 1100 : 2000,
  );
  if (r.mode === "host") publishRoom();
  paint();
  if (sheet.open && sheet.dataset.route === "jam") jamPanel();
  else toast("Jam connected");
}
function publishRoom() {
  if (!room || room.mode !== "host" || room.pending) return;
  if (room.local) {
    const data = roomData();
    guests = HushAndroid.jamState(JSON.stringify(data));
    if (guests < 0) return stopJam("Jam expired");
  } else {
    syncRoom(room);
  }
  renderRoom();
}
function stopJam(message = "Jam ended") {
  const r = room;
  if (!r) return;
  room = null;
  hostInvite = "";
  requests = [];
  guestResults = {};
  guests = 0;
  clearInterval(r.clock);
  clearInterval(r.retry);
  clearTimeout(r.timeout);
  if (r.local && r.mode === "host") HushAndroid.stopJam();
  if (r.follow && st.origin === "jam") {
    if (isLoading) toggle();
    else audio.pause();
  }
  if (!r.local && r.code)
    relay(
      r.mode === "host"
        ? { op: "end", code: r.code, host: r.host }
        : { op: "poll", code: r.code, guest: r.guest, leave: true },
      true,
    ).catch(() => {});
  if (sheet.open && (sheet.dataset.route === "jam" || $("#sharedSongs")))
    jamPanel();
  else if (sheet.open && sheet.dataset.route === "profile") profile();
  else if (sheet.open && sheet.dataset.title === "Queue") queue();
  paint();
  toast(message);
}
function startHost(local = false) {
  if (!selected || !cur() || cur().local)
    return toast("Play an online song first");
  if (!local) return startOnline();
  const link = HushAndroid.startJam();
  if (!link) return toast("Connect to a private Wi-Fi network");
  const r = roomBase("host", true);
  hostInvite = link;
  connected(r);
}
function joinLocal(token) {
  const r = roomBase("guest", true);
  r.token = token;
  pollLocal(r);
}
async function localCall(r, path) {
  const res = await fetch(path, {
    method: path === "/state" ? "GET" : "POST",
    headers: { "X-Hush-Room": r.token },
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) throw Error();
  return res;
}
async function pollLocal(r) {
  if (r.busy) return;
  r.busy = true;
  try {
    acceptRoom(r, await (await localCall(r, "/state")).json());
  } catch {
    if (room === r && Date.now() - (r.last || r.started) > 10000)
      stopJam("Jam ended or Wi-Fi disconnected");
  } finally {
    r.busy = false;
  }
}
const relayOrigin =
  import.meta.env.VITE_JAM_ORIGIN || "https://huush.vercel.app";
async function relay(body, closing = false) {
  const response = await fetch(relayOrigin + "/api/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: closing,
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok)
    throw Object.assign(Error("Room unavailable"), { status: response.status });
  return response.json();
}
function relayState(r) {
  const { results, ...data } = roomData();
  return {
    ...data,
    members: [st.nickname || "Host", ...r.people.map((v) => v.name)],
    control: r.control,
    notices: r.notices,
  };
}
function seenEvent(r, id) {
  if (r.seen.has(id)) return true;
  r.seen.add(id);
  if (r.seen.size > 600) r.seen.delete(r.seen.values().next().value);
  return false;
}
function say(r, id, message) {
  r.notices.push({ id, message });
  r.notices = r.notices.slice(-20);
}
function hostEvents(r, guests) {
  r.people = guests;
  for (const guest of guests)
    for (const e of guest.events) {
      if (seenEvent(r, e.id)) continue;
      if (e.kind === "add" && onlineId(e.song)) {
        window.jamAdd(e.song).then(() => {
          if (room === r)
            say(
              r,
              e.id,
              guest.name + " · " + (guestResults[e.song] || "try again"),
            );
        });
      } else if (
        e.kind === "control" &&
        r.control &&
        ["play", "pause", "next", "prev"].includes(e.cmd)
      ) {
        window.hushCommand(e.cmd, 0);
        say(r, e.id, guest.name + " · " + e.cmd);
      } else if (e.kind === "react") {
        const message =
          guest.name + " · " + ["Loved it", "Good beat", "Energy!"][e.index];
        toast(message);
        say(r, e.id, message);
      }
    }
  renderRoom();
}
function queueEvent(r, action) {
  if (r.pending || r.local || r.mode !== "guest") return;
  r.events.push({ ...action, id: randomRoomId(), at: Date.now() });
  r.events = r.events.slice(-4);
  syncRoom(r);
}
async function syncRoom(r) {
  if (room !== r || r.busy || r.local) return;
  r.busy = true;
  const host = r.mode === "host";
  try {
    if (host) {
      const data = await relay({
        op: "push",
        code: r.code,
        host: r.host,
        state: relayState(r),
      });
      if (room !== r) return;
      hostEvents(r, data.guests);
    } else {
      r.events = r.events.filter((e) => Date.now() - e.at < 18000);
      const data = await relay({
        op: "poll",
        code: r.code,
        guest: r.guest,
        name: jamName(),
        events: r.events,
      });
      if (room !== r) return;
      const notices = data.state.notices || [];
      for (const n of notices) {
        if (!seenEvent(r, n.id) && !r.pending) toast(n.message);
        r.events = r.events.filter((e) => e.id !== n.id);
      }
      if (data.state.playing)
        data.state.position += Math.min(data.lag, 5000) / 1000;
      acceptRoom(r, data.state);
    }
    r.last = Date.now();
  } catch (error) {
    if (room !== r) return;
    if (error.status === 410 || error.status === 403)
      return stopJam("Jam ended or invite expired");
    if (error.status === 429) return stopJam("This Jam is full");
    if (Date.now() - (r.last || r.started) > 25000)
      stopJam("Lost connection to Jam");
  } finally {
    r.busy = false;
  }
}
async function startOnline(code = "") {
  if (room) return;
  const r = roomBase(code ? "guest" : "host");
  Object.assign(r, {
    code,
    guest: randomRoomId(),
    events: [],
    seen: new Set(),
    people: [],
    notices: [],
    last: Date.now(),
  });
  if (code) {
    r.retry = setInterval(() => syncRoom(r), 3000);
    return syncRoom(r);
  }
  try {
    const result = await relay({ op: "create", state: relayState(r) });
    if (room !== r) {
      relay({ op: "end", ...result }, true).catch(() => {});
      return;
    }
    if (!inviteId(result.code) || !result.host) throw Error();
    r.code = hostInvite = result.code;
    r.host = result.host;
    connected(r);
  } catch {
    if (room === r) stopJam("Couldn’t start Jam. Check your connection.");
  }
}
function acceptRoom(r, data) {
  if (room !== r || !data || !Array.isArray(data.next) || data.next.length > 30)
    return;
  const valid = (t) =>
    onlineId(t?.id) &&
    typeof t.name === "string" &&
    typeof t.by === "string" &&
    t.name.length <= 180 &&
    t.by.length <= 160;
  if ((data.song && !valid(data.song)) || !data.next.every(valid)) return;
  r.data = {
    ...data,
    host: String(data.host || "Host").slice(0, 32),
    members: Array.isArray(data.members)
      ? data.members.slice(0, 11).map((x) => String(x).slice(0, 32))
      : [],
    position: Math.min(86400, Math.max(0, Number(data.position) || 0)),
  };
  r.last = Date.now();
  if (r.pending) connected(r);
  renderRoom();
  if (r.follow) followHost(r);
}
async function followHost(r) {
  const id = r.data?.song?.id;
  if (!id || !r.data.playing) {
    if (st.origin === "jam" && isLoading) toggle();
    else if (st.origin === "jam" && !audio.paused) audio.pause();
    return;
  }
  if (r.loading) return;
  try {
    if (!D[id]?.streams?.length) {
      r.loading = true;
      const found = (await api("songs/" + id)).find((t) => t.id === id);
      if (room !== r || !r.follow || r.data?.song?.id !== id || !r.data.playing)
        return;
      if (!found || !track(found)) throw Error();
      indexTracks();
    }
    if (!D[id].streams?.length || D[id].local) throw Error();
    const at = r.data.position + Math.min(2, (Date.now() - r.last) / 1000);
    if (cur()?.id !== id || st.origin !== "jam" || !selected) {
      start([id], 0, "jam", at);
    } else if (!isLoading) {
      if (Math.abs(audio.currentTime - at) > 1.55) audio.currentTime = at;
      if (audio.paused && !audio.ended) await audio.play();
    }
  } catch {
    if (room === r) {
      r.follow = false;
      toast("Can’t play this song here. You can still add songs.");
      if (sheet.dataset.route === "jam" && sheet.open) jamPanel();
    }
  } finally {
    r.loading = false;
  }
}
async function shareRoom(copy) {
  if (!hostInvite) return;
  if (room.local) return HushAndroid.shareJam();
  if (window.HushAndroid) return HushAndroid.invite(hostInvite, copy);
  try {
    const url = relayOrigin + "/#jam=" + hostInvite;
    if (!copy && navigator.share)
      return await navigator.share({
        title: "Hush Jam",
        text: "Join my Hush Jam · " + hostInvite,
        url,
      });
    await navigator.clipboard.writeText(copy ? hostInvite : url);
    toast(copy ? "Jam code copied" : "Invite copied");
  } catch (err) {
    if (err.name !== "AbortError") toast("Use the code under Invite friends");
  }
}
async function requestSong(id) {
  if (!room || !onlineId(id) || !D[id] || D[id].local)
    return toast("Choose an online song");
  sheet.close();
  if (room.mode === "host") return window.jamAdd(id);
  if (room.local) {
    try {
      await localCall(room, "/add/" + id);
      toast("Sent to the host");
    } catch {
      toast("Wait a moment and retry");
    }
  } else {
    queueEvent(room, { kind: "add", song: id });
    toast("Sent to the Jam");
  }
}
function roomAction(value) {
  const [cmd, arg] = value.split(" ");
  if (cmd === "notices") {
    fetch("import-notices.txt")
      .then((r) => r.text())
      .then((t) => {
        if (sheet.open && sheet.dataset.route === "about")
          show(
            "Open-source licences",
            '<p class="reason" style="white-space:pre-wrap;overflow-wrap:anywhere">' +
              esc(t) +
              "</p>",
          );
      })
      .catch(() => toast("Licences unavailable"));
    return true;
  }
  if (room?.mode === "guest" && !room.pending) {
    if (cmd === "queue") {
      sharedQueue();
      return true;
    }
    if (["append", "enqueue"].includes(cmd)) {
      requestSong(arg);
      return true;
    }
    if (room.follow && ["toggle", "prev", "next"].includes(cmd)) {
      if (room.data.control)
        queueEvent(room, {
          kind: "control",
          cmd: cmd === "toggle" ? (room.data.playing ? "pause" : "play") : cmd,
        });
      else if (cmd === "toggle") {
        room.follow = false;
        audio.pause();
        toast("Stopped listening here");
      } else toast("The host controls playback");
      return true;
    }
    if (
      room.follow &&
      [
        "start",
        "song",
        "random",
        "playrow",
        "playall",
        "playPin",
        "resumeMove",
      ].includes(cmd)
    )
      room.follow = false;
  }
  switch (cmd) {
    case "stayWeb":
      startOnline(arg);
      break;
    case "jam":
      jamPanel();
      break;
    case "findJam":
      sheet.close();
      if (player.classList.contains("open")) collapse();
      go("search");
      break;
    case "startJam":
      startHost();
      break;
    case "localJam":
      startHost(true);
      break;
    case "endJam":
      stopJam(room?.mode === "guest" ? "Left Jam" : "Jam ended");
      break;
    case "shareJam":
      shareRoom(false);
      break;
    case "copyJam":
      shareRoom(true);
      if (window.HushAndroid) toast("Jam code copied");
      break;
    case "jamSong":
      requestSong(arg);
      break;
    case "roomControl":
      room.control = !room.control;
      publishRoom();
      jamPanel();
      break;
    case "followJam":
      room.follow = !room.follow;
      if (room.follow) {
        if (!audio.paused) audio.pause();
        followHost(room);
        if (!room?.data?.playing) toast("Waiting for the host to play");
      } else if (st.origin === "jam") audio.pause();
      jamPanel();
      break;
    case "react":
      if (room.mode === "host") {
        const msg =
          (st.nickname || "Host") +
          " · " +
          ["Loved it", "Good beat", "Energy!"][+arg];
        say(room, randomRoomId(), msg);
        toast(msg);
        publishRoom();
      } else queueEvent(room, { kind: "react", index: +arg });
      break;
    default:
      return false;
  }
  return true;
}
