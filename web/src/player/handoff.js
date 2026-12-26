// A handoff carries catalogue ID and elapsed milliseconds only. Always ask
// the receiving listener before replacing their queue or starting audio.
const siteOrigin = "https://huush.vercel.app";
const positionPattern = /^([A-Za-z0-9_-]{1,64})\.(\d{1,8})$/;
function parsePosition(value) {
  let text = String(value || "").trim();
  if (text.startsWith("https:")) {
    try {
      const u = new URL(text);
      if (
        u.origin !== siteOrigin &&
        u.origin !== "https://hush-rehan-27.ecliptic-lau-8360.chatgpt.site"
      )
        return null;
      text = u.searchParams.get("listen");
    } catch {
      return null;
    }
  }
  const m = positionPattern.exec(text);
  if (!m || m[1].startsWith("local-") || m[1] in Object.prototype) return null;
  return { id: m[1], ms: Number(m[2]) };
}
function handoffCode() {
  if (!selected || !cur() || cur().local) return "";
  return (
    cur().id + "." + Math.round((pendingTime || audio.currentTime || 0) * 1000)
  );
}
function nativeLink(code) {
  return (
    '<a class="simple openApp" href="intent://listen/' +
    esc(code) +
    '#Intent;scheme=hush;package=app.hush.player;end">' +
    I("Smartphone") +
    '<span class="grow">Open in Hush for Android</span>' +
    I("ChevronRight") +
    "</a>"
  );
}
function devices() {
  const t = cur(),
    code = handoffCode(),
    apk = !!window.HushAndroid;
  const phone = /Android/i.test(navigator.userAgent);
  show(
    "Switch device",
    '<div id="outputs"></div>' +
      block(
        "jam",
        "Jam",
        "UsersRound",
        jamLink() ? "Manage" : "Invite friends",
      ) +
      (code
        ? '<div class="deviceSong">' +
          cover(t.image) +
          copy(shortName(t.name), names(t)) +
          "</div>" +
          "<p>Move this song from the current position. Playback will pause here.</p>" +
          (apk
            ? block("chromeMove", "Open in Chrome", "Devices")
            : phone
              ? nativeLink(code)
              : "") +
          (apk || navigator.share
            ? block("sendMove", "Share a listening link", "Upload")
            : "") +
          block("copyMove", "Copy listening link", "Copy") +
          '<div id="linkCode" hidden><small>Or type this code on the other device</small><b></b></div>' +
          "<small>Open the link in your browser or paste it into Hush. Only the song ID and time travel with it.</small>"
        : "<p>" +
          (selected && t?.local
            ? "On-device files stay on this phone."
            : "Select a streaming song to send it to another device.") +
          "</p>") +
      head("Listen here") +
      '<form id="bring"><label class="field">' +
      I("Link2") +
      '<input aria-label="Listening link" placeholder="Listening link or code" maxlength="220"></label>' +
      '<button class="butter" type="submit">Find song</button></form>',
  );
  refreshOutputs();
  $("#bring").onsubmit = (e) => {
    e.preventDefault();
    window.openHandoff($("#bring input").value);
  };
  const link = sheet.querySelector(".openApp");
  if (link)
    link.onclick = () => {
      link.href =
        "intent://listen/" +
        handoffCode() +
        "#Intent;scheme=hush;package=app.hush.player;end";
      if (!audio.paused) audio.pause();
    };
}
let receiveSerial = 0;
window.openHandoff = async (raw) => {
  const info = parsePosition(raw);
  if (!info) return toast("Use a Hush listening link");
  const serial = ++receiveSerial;
  show("Listen here", '<p role="status">Finding your song…</p>');
  const marker = sheet.querySelector('p[role="status"]');
  try {
    const { id, ms } = info;
    let t = D[id];
    if (!t?.streams?.length) {
      const data = await api("songs/" + encodeURIComponent(id));
      t = track(data.find((x) => String(x.id) === id));
      indexTracks();
    }
    if (serial !== receiveSerial || !marker?.isConnected || !sheet.open) return;
    if (!t || t.local || !t.streams.length) throw Error();
    const pos = t.duration && ms / 1000 >= t.duration ? 0 : ms;
    show(
      "Listen here",
      '<div class="deviceSong">' +
        cover(t.image) +
        copy(shortName(t.name), names(t)) +
        "</div>" +
        btn(
          "resumeMove " + id + "." + pos,
          I("Play") + "Continue at " + time(pos / 1000),
          "butter playHere fill",
        ) +
        (!window.HushAndroid && /Android/i.test(navigator.userAgent)
          ? nativeLink(id + "." + pos)
          : ""),
    );
  } catch {
    if (serial === receiveSerial && marker?.isConnected && sheet.open)
      show(
        "Listen here",
        "<p>Song unavailable. Check your connection.</p>" +
          btn("receiveAgain " + info.id + "." + info.ms, "Try again", "pill"),
      );
  }
};
function receiveHandoff() {
  const code = new URL(location.href).searchParams.get("listen");
  if (!parsePosition(code)) return false;
  history.replaceState({}, "", location.pathname);
  window.openHandoff(code);
  return true;
}
async function moveSong(command) {
  const code = handoffCode();
  if (!parsePosition(code)) return toast("Choose a streaming song first");
  const link = siteOrigin + "/?listen=" + code;
  const wasPlaying = !audio.paused;
  if (wasPlaying) audio.pause();
  const display = $("#linkCode");
  if (display && command === "copyMove") {
    display.hidden = false;
    display.querySelector("b").textContent = code;
  }
  try {
    if (window.HushAndroid) {
      HushAndroid.move(command, code);
    } else if (command === "sendMove") {
      await navigator.share({ title: "Listen on Hush", url: link });
    } else await navigator.clipboard.writeText(link);
    if (command === "copyMove") toast("Listening link copied");
  } catch (error) {
    if (command === "copyMove" && display)
      return toast("Use the code below instead");
    if (wasPlaying && cur()?.id === parsePosition(code).id && audio.paused)
      toggle();
    if (error.name !== "AbortError")
      toast("Couldn’t share. Check browser permissions.");
  }
}
function handoffAction(value) {
  const [cmd, code] = value.split(" ");
  if (cmd === "devices") devices();
  else if (["chromeMove", "copyMove", "sendMove"].includes(cmd)) moveSong(cmd);
  else if (cmd === "receiveAgain") window.openHandoff(code);
  else if (cmd === "resumeMove") {
    const info = parsePosition(code);
    if (info && D[info.id]) {
      sheet.close();
      start([info.id], 0, "handoff", info.ms / 1000);
      openPlayer();
    }
  } else return false;
  return true;
}
