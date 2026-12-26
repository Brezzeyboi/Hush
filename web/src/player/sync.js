function cloudControl() {
  return "";
}
function syncAction() {
  return false;
}
let nativeMark = "",
  nativeTime = -1;
function publishProgress() {
  const ms = Math.round(audio.currentTime * 1000);
  if (ms >= nativeTime && ms - nativeTime < 10000) return;
  nativeTime = ms;
  window.HushAndroid.progress?.(ms);
}
function publishAndroid(t) {
  if (!window.HushAndroid) return;
  if (isLoading && window.HushAndroid.stream) {
    nativeMark = "";
    return;
  }
  const loved = !!st.liked?.includes(t.id);
  const active = played && !audio.paused && !isLoading;
  const mark = [t.id, active, loved, audio.duration || t.duration].join("|");
  if (nativeMark === mark) return;
  nativeMark = mark;
  nativeTime = Math.round(audio.currentTime * 1000);
  HushAndroid.loved?.(loved);
  HushAndroid.track(
    shortName(t.name),
    names(t),
    url(t.image),
    active,
    Math.round((audio.duration || t.duration || 0) * 1000),
    Math.round((pendingTime || audio.currentTime || 0) * 1000),
    String(t.id),
    t.album?.name || "",
  );
}
window.hushCommand = function (cmd, position) {
  if (!feed.ready) return;
  if (cmd === "likeCurrent") {
    if (selected && cur()) action("like " + cur().id);
    return;
  }
  if (cmd === "back") {
    if (sheet.open) panelTrail.length ? previousPanel() : sheet.close();
    else if (player.classList.contains("open")) collapse();
    else if (stack.length) action("back");
    else if (view !== "home") action("home");
    else HushAndroid.minimize();
  } else if (cmd === "seek" && isFinite(position)) {
    if (audio.readyState) audio.currentTime = position / 1000;
    else pendingTime = position / 1000;
    setProgress();
  } else if (cmd === "play" && audio.paused && !isLoading) toggle();
  else if (cmd === "pause" && (!audio.paused || isLoading)) toggle();
  else if (["next", "prev", "toggle", "expand"].includes(cmd)) action(cmd);
};
