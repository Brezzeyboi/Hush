// Read fresh metadata on each play. The native bridge exists only inside Hush.
let browserAudio = audio,
  standardAudio = new AndroidStream(
    () => window.HushAndroid,
    () => {
      const track = cur();
      return {
        id: String(track.id),
        title: shortName(track.name),
        artist: names(track),
        art: url(track.image),
        album: track.album?.name || "",
        duration: track.duration,
        position: pendingTime,
      };
    },
  ),
  useBrowser = false;
const needsEffects = () =>
  st.bands?.some(Boolean) ||
  st.bass ||
  st.width !== 100 ||
  st.room ||
  st.fade ||
  st.continuous;
function chooseEngine(local = false) {
  const native =
    window.HushAndroid?.stream && !local && !needsEffects() && !useBrowser;
  if (Boolean(native) === (audio === standardAudio)) return;
  if (native) browserAudio = audio;
  const dest = native ? standardAudio : browserAudio;
  for (const k of ["onplaying", "onended", "ontimeupdate"]) {
    dest[k] = audio[k];
    audio[k] = null;
  }
  audio = dest;
}
window.streamEvent = (serial, kind, ms, length) => {
  if (audio !== standardAudio || serial !== audio.serial) return;
  if (kind === "error") {
    const retry = audio.src;
    pendingTime = audio.currentTime || pendingTime;
    audio.load();
    useBrowser = true;
    chooseEngine();
    candidates.unshift(retry);
    tryStream();
    return;
  }
  if (kind === "time" && (audio.paused || audio.seeking)) return;
  audio.position = ms / 1000;
  audio.clock = performance.now();
  if (length > 0) audio.duration = length / 1000;
  if (kind === "playing") {
    pendingTime = 0;
    audio.readyState = 4;
    audio.paused = audio.ended = audio.seeking = false;
    audio.onplaying?.();
  } else if (kind === "time") audio.ontimeupdate?.();
  else if (kind === "seeked") {
    audio.seeking = false;
    audio.onseeked?.();
    setProgress();
  } else if (kind === "paused") {
    const was = audio.paused;
    audio.paused = true;
    if (!audio.readyState) audio.serial = 0;
    if (!was) audio.onpause?.();
  } else if (kind === "ended") {
    audio.paused = audio.ended = true;
    audio.onpause?.();
    audio.onended?.();
  }
};
// Switch at the actual position when a Web Audio effect is engaged.
function activateEffects() {
  if (audio !== standardAudio || !needsEffects()) return;
  const pos = audio.currentTime,
    running = !audio.paused;
  if (running) loadSong(pos);
  else {
    audio.load();
    chooseEngine();
    pendingTime = pos;
    played = false;
  }
}
