const inks = {
  Butter: "#ffe18a",
  Peach: "#ffb9a4",
  Mint: "#9be4c3",
  Iris: "#c4b9ff",
  Snow: "#f5f4f0",
};
function applyPalette() {
  const root = document.documentElement;
  root.style.setProperty("--accent", inks[st.ink] || inks.Butter);
  root.dataset.wash = st.background || "adaptive";
}
applyPalette();

function appearance() {
  const song = cur() || D[st.pin] || D[feed.ranked?.[0]] || Object.values(D)[0];
  const choose = (key, choices) =>
    '<div class="selectors">' +
    Object.entries(choices)
      .map(([val, title]) => btn("style " + key + " " + val, title, ""))
      .join("") +
    "</div>";
  show(
    "Personalisation",
    '<div class="proof"><div class="proofCover">' +
      cover(song?.image || "") +
      "</div>" +
      '<div class="proofTitle">' +
      copy(song?.name || "Your player", song ? names(song) : "Choose a song") +
      '<div class="proofLine">' +
      Array.from(
        { length: 36 },
        (_, i) =>
          '<i style="height:' +
          (18 + 70 * Math.abs(Math.sin(i * 5) * Math.sin(i * 0.32))) +
          '%"></i>',
      ).join("") +
      "</div></div></div>" +
      choose("vinyl", { false: "Immersive", true: "Vinyl" }) +
      "<h3>Cover colours</h3>" +
      choose("background", { adaptive: "Soft", rich: "Rich", plain: "Black" }) +
      '<h3>Accent</h3><div class="inks">' +
      Object.entries(inks)
        .map(([name, hex]) =>
          btn(
            "style ink " + name,
            '<span style="background:' + hex + '">' + I("Check") + "</span>",
            "",
            name,
          ),
        )
        .join("") +
      "</div>" +
      (window.OfflineAudioContext
        ? "<h3>Timeline</h3>" +
          choose("wave", { false: "Classic", true: "Waveform" }) +
          '<small class="waveNote">Analysing a song uses extra data.</small>'
        : "") +
      '<div class="sBreak"></div>' +
      pref("volumeButton", "Volume dial", "Now playing") +
      pref("rotateHome", "Rotate Home covers", "5 sec") +
      pref("motion", "Soft motion"),
    "appearance",
  );
  const image = url(song?.image);
  if (image)
    sheet
      .querySelector(".proof")
      .style.setProperty("--preview", "url(" + JSON.stringify(image) + ")");
  previewStyle();
}
function previewStyle() {
  for (const item of sheet.querySelectorAll('[data-do^="style "]')) {
    const [, key, value] = item.dataset.do.split(" ");
    item.setAttribute(
      "aria-pressed",
      String(String(st[key] ?? "Butter") === value),
    );
  }
  const proof = sheet.querySelector(".proof");
  proof.classList.toggle("recordMode", !!st.vinyl);
  proof.classList.toggle("waves", !!st.wave);
}
function avatarMarkup(photo = st.photo, name = st.nickname) {
  if (
    typeof photo === "string" &&
    /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(photo)
  )
    return '<img class="face" src="' + photo + '" alt="">';
  return name ? esc(Array.from(name)[0].toUpperCase()) : I("UserRound");
}
function editor(setup = false) {
  const identity = setup
    ? (draft.profile ??= {
        nickname: st.nickname || "",
        bio: st.bio || "",
        photo: st.photo || "",
      })
    : st;
  const intro = setup
    ? '<section class="quick step5">' +
      setupSteps(5) +
      "<h1>What should we call you?</h1>" +
      "<p>Everything here is optional.</p></section>"
    : "";
  const submit = setup
    ? '<div class="setupFoot">' +
      ic("setupPage 4", "ChevronLeft", "Previous step", "prevStep") +
      '<button type="submit" class="butter">Build my Home</button></div>'
    : '<button type="submit" class="pill wideButton">Save profile</button>';
  const choices = uniq([st.pin, cur()?.id, ...st.liked, ...st.recent])
    .filter((id) => D[id])
    .slice(0, 36);
  show(
    setup ? "Quick setup" : "Edit profile",
    intro +
      '<form id="identityForm"><div class="identity"><span class="portrait">' +
      avatarMarkup(identity.photo, identity.nickname) +
      "</span>" +
      btn("photo", "Choose photo", "editChip") +
      btn("noPhoto", "Remove", "clearPhoto") +
      "</div>" +
      '<input type="file" id="portraitFile" accept="image/*" hidden>' +
      '<label>Display name<input name="nick" placeholder="Your name" maxlength="32" value="' +
      esc(identity.nickname || "") +
      '"></label>' +
      '<label>Bio<input name="bio" placeholder="What’s on repeat?" maxlength="86" value="' +
      esc(identity.bio || "") +
      '"></label>' +
      (!setup && choices.length
        ? '<h3>Pin a song</h3><div class="pinStrip">' +
          btn("pin", "None", "emptyPin") +
          choices
            .map((id) =>
              btn(
                "pin " + id,
                cover(D[id].image) +
                  '<small class="cut">' +
                  esc(D[id].name) +
                  "</small>",
                "",
                D[id].name,
              ),
            )
            .join("") +
          "</div>"
        : "") +
      "<small>Photo and bio stay on this device. People in your Jam can see your name.</small>" +
      submit +
      "</form>",
  );
  const form = $("#identityForm"),
    photo = $("#portraitFile"),
    saveButton = form.querySelector("[type=submit]");
  let draftPhoto = identity.photo || "",
    pin = st.pin || "",
    serial = 0;
  function refresh() {
    if (setup && form.isConnected)
      Object.assign(identity, {
        nickname: form.elements.nick.value,
        bio: form.elements.bio.value,
        photo: draftPhoto,
      });
    form.querySelector(".portrait").innerHTML = avatarMarkup(
      draftPhoto,
      form.elements.nick.value.trim(),
    );
    form.querySelector(".clearPhoto").hidden = !draftPhoto;
    for (const b of form.querySelectorAll(".pinStrip button"))
      b.setAttribute(
        "aria-pressed",
        String((b.dataset.do.split(" ")[1] || "") === pin),
      );
  }
  form.elements.nick.oninput = refresh;
  if (setup) form.elements.bio.oninput = refresh;
  form.querySelector('[data-do="photo"]').onclick = () => photo.click();
  form.querySelector(".clearPhoto").onclick = () => {
    serial++;
    saveButton.disabled = false;
    draftPhoto = "";
    refresh();
  };
  form.querySelectorAll(".pinStrip button").forEach(
    (b) =>
      (b.onclick = () => {
        pin = b.dataset.do.split(" ")[1] || "";
        refresh();
      }),
  );
  refresh();
  photo.onchange = async () => {
    const file = photo.files[0];
    if (!file) return;
    const n = ++serial;
    saveButton.disabled = true;
    try {
      if (
        file.size > 15 * 1024 * 1024 ||
        !/^image\/(jpeg|png|webp|avif|heic)$/i.test(file.type)
      )
        throw Error();
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        side = Math.min(image.width, image.height);
      canvas.width = canvas.height = 224;
      canvas
        .getContext("2d")
        .drawImage(
          image,
          (image.width - side) / 2,
          (image.height - side) / 2,
          side,
          side,
          0,
          0,
          224,
          224,
        );
      image.close();
      if (n === serial) {
        draftPhoto = canvas.toDataURL("image/jpeg", 0.87);
        refresh();
      }
    } catch {
      toast("Choose a JPG, PNG or WebP under 15 MB");
    } finally {
      if (n === serial) saveButton.disabled = false;
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (saveButton.disabled) return;
    Object.assign(st, {
      nickname: form.elements.nick.value.trim(),
      bio: form.elements.bio.value.trim(),
      photo: draftPhoto,
      pin,
    });
    if (setup) {
      listeningAction("setupSave");
      render();
    } else {
      save();
      render();
      profile();
    }
  };
}
function aboutPage() {
  show(
    "About Hush",
    '<div class="aboutMark"><img src="icon-192.png" alt=""><h1>Hush</h1><small>' +
      (window.HushAndroid ? "Android" : "Web") +
      " · 0.19</small></div>" +
      '<div class="credits"><h3>Music</h3><p>JioSaavn catalogue and streams via the unofficial saavn.sumit.co API. Lyrics from LRCLIB.</p>' +
      "<h3>On this device</h3><p>Your profile, history and library stay here. " +
      (window.HushAndroid
        ? "Export your library before switching phones. Jam shares your display name and online queue with invited listeners."
        : cloudControl()
          ? "Choose Sync now to copy your online library to your private account."
          : "Export a backup before switching browsers. Jam shares your display name and online queue with invited listeners.") +
      "</p>" +
      "<h3>Spotify imports</h3><p>We read public Spotify embed credits and look for the same recording on JioSaavn. No Spotify sign-in.</p><h3>Type</h3><p>Nunito · SIL Open Font License</p></div>" +
      block("data", "Library and imports", "FolderHeart") +
      block("license", "Font licence", "Info") +
      block("notices", "Open-source licences", "Info"),
    "about",
  );
}
function notificationPanel() {
  show(
    "Media controls",
    '<div id="mediaStatus" aria-live="polite"></div>' +
      '<div class="credits"><h3>Background playback</h3><p>Home and screen lock keep music playing. Swipe Hush out of Recents to stop playback and close Jam.</p>' +
      "<p>Android places music controls in the media panel. Check the lock screen and Quick Settings too.</p></div>",
    "notifications",
  );
  refreshNotificationState();
}
function refreshNotificationState() {
  const box = $("#mediaStatus");
  if (!box || !window.HushAndroid) return;
  const status = HushAndroid.notificationState(),
    island = HushAndroid.islandState?.();
  const detail = {
    permission: "Allow notifications for Hush.",
    disabled: "App notifications are off.",
    channel: "The Now playing channel is off.",
    ready: "Play a song to show media controls.",
    active: "Android has a media session with song details.",
    missing: "Android couldn’t find a complete media session.",
  };
  box.innerHTML =
    "<p>" +
    esc(detail[status] || "Check Android settings.") +
    "</p>" +
    (["active", "missing"].includes(status)
      ? btn("testNotice", "Refresh player", "pill wideButton")
      : "") +
    btn(
      "noticeSettings",
      status === "permission" ? "Allow notifications" : "Notification settings",
      "pill ghost wideButton",
    ) +
    (island
      ? '<div class="credits"><h3>Hush Island</h3><p>A small floating player over other apps. Tap the song for controls. Long press to dismiss.</p>' +
        "<p>Optional. Enable “Display over other apps” for Hush only if you want the floating player.</p></div>" +
        btn(
          "island " + (island === "on" ? "off" : "on"),
          island === "on"
            ? "Turn off Hush Island"
            : island === "permission"
              ? "Allow display over other apps"
              : "Enable Hush Island",
          "pill wideButton",
        ) +
        (island === "permission"
          ? btn("island off", "Keep off", "pill ghost wideButton")
          : "")
      : "") +
    '<div class="credits"><h3>Phone island</h3><p>' +
    (HushAndroid.vivoPhone?.()
      ? "On vivo, search Settings for Origin Island and enable music if available. "
      : "Check your status bar settings for live music controls. ") +
    "Your phone decides which players can appear here.</p></div>" +
    block("systemSettings", "Open phone settings", "Smartphone");
}
function studioAction(s) {
  const [cmd, key, val] = s.split(" ");
  switch (cmd) {
    case "style":
      if (!["vinyl", "background", "wave", "ink"].includes(key)) return true;
      st[key] = ["wave", "vinyl"].includes(key) ? val === "true" : val;
      applyPalette();
      previewStyle();
      paint();
      save();
      break;
    case "editname":
      editor();
      break;
    case "playPin":
      if (D[st.pin]) {
        sheet.close();
        start([st.pin], 0, "single");
      }
      break;
    case "license":
      fetch("OFL.txt")
        .then((r) => r.text())
        .then((t) => {
          if (sheet.open && sheet.dataset.route === "about")
            show(
              "Font licence",
              '<p style="white-space:pre-wrap">' + esc(t) + "</p>",
            );
        })
        .catch(() => toast("Couldn’t open licence"));
      break;
    case "island":
      HushAndroid.island(key === "on");
      break;
    case "testNotice":
      HushAndroid.testNotification();
      setTimeout(refreshNotificationState, 550);
      break;
    case "noticeSettings":
      HushAndroid.notifications(true);
      break;
    default:
      return false;
  }
  return true;
}

let hostInvite = "",
  roomClock = 0,
  guests = 0,
  requests = [],
  guestResults = {};
const jamLink = () =>
  hostInvite ||
  (typeof room !== "undefined" && room?.mode === "guest" ? "joined" : "");
function roomData() {
  const publicTrack = (t) =>
    t && !t.local
      ? {
          id: t.id,
          name: t.name.slice(0, 180),
          by: names(t).slice(0, 160),
          image: url(t.image).slice(0, 450),
        }
      : null;
  const now = selected ? publicTrack(cur()) : null;
  return {
    host: st.nickname || "Host",
    song: now,
    position: now
      ? (typeof pendingTime === "number" && pendingTime) || audio.currentTime
      : 0,
    playing: !!now && !audio.paused && played,
    next: st.queue
      .slice(st.index + 1, st.index + 31)
      .map((id) => publicTrack(D[id]))
      .filter(Boolean),
    results: guestResults,
  };
}
window.jamAdd = async (id) => {
  const invite = hostInvite;
  if (!invite || !/^[A-Za-z0-9_-]{1,40}$/.test(id) || id in Object.prototype)
    return;
  if (guestResults[id] === "pending") return;
  guestResults[id] = "pending";
  try {
    if (requests.length >= 100 && requests.some((x) => st.queue.includes(x)))
      throw Error();
    const t = D[id] || track((await api("songs/" + id))[0]);
    if (hostInvite !== invite) return;
    if (!t || t.id !== id || t.local || !t.streams?.length) throw Error();
    if (
      st.queue[st.index] === id ||
      (requests.includes(id) && st.queue.indexOf(id, st.index + 1) > st.index)
    )
      guestResults[id] = "already queued";
    else {
      requests = requests.filter(
        (x) => st.queue.indexOf(x, st.index + 1) > st.index,
      );
      const later = st.queue.indexOf(id, st.index + 1);
      if (later !== -1) st.queue.splice(later, 1);
      let at = st.index + 1;
      while (at < st.queue.length && requests.includes(st.queue[at])) at++;
      st.queue.splice(at, 0, id);
      requests.push(id);
      save();
      paint();
      guestResults[id] = "added";
      if (
        sheet.open &&
        sheet.dataset.title === "Queue" &&
        !sheet.dataset.edit &&
        moveFrom === -1
      )
        queue();
      toast("Jam added " + shortName(t.name));
    }
  } catch {
    if (hostInvite !== invite) return;
    guestResults[id] = "unavailable";
  }
  while (Object.keys(guestResults).length > 50)
    delete guestResults[Object.keys(guestResults)[0]];
  publishRoom();
};
