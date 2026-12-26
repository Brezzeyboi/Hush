// Match the queue's media-element interface without playing a second stream.
// Time comes from Android. Interpolation only animates the UI between samples.
class AndroidStream {
  paused = true;
  ended = false;
  seeking = false;
  readyState = 0;
  duration = 0;
  src = "";
  position = 0;
  clock = 0;
  serial = 0;
  get currentTime() {
    const offset =
      this.paused || this.seeking || !this.readyState
        ? 0
        : Math.min(0.32, Math.max(0, (performance.now() - this.clock) / 1000));
    return Math.min(this.duration || Infinity, this.position + offset);
  }
  set currentTime(t) {
    this.position = t;
    this.clock = performance.now();
    this.ended = false;
    this.seeking = true;
    this.send("seek", Math.round(t * 1000));
  }
  send(action, value = 0) {
    if (this.serial) HushAndroid.transport(this.serial, action, value);
  }
  getAttribute(k) {
    return this[k];
  }
  removeAttribute() {
    this.src = "";
  }
  canPlayType(type) {
    return $("#audio").canPlayType(type);
  }
  load() {
    this.send("release");
    Object.assign(this, {
      serial: 0,
      readyState: 0,
      level: 1,
      duration: 0,
      position: 0,
      seeking: false,
      ended: false,
      paused: true,
    });
  }
  async play() {
    if (this.readyState && this.serial) {
      this.send("play");
      return;
    }
    this.serial = ++generation;
    const t = cur();
    this.paused = false;
    this.duration = t.duration || 0;
    this.position = pendingTime || 0;
    HushAndroid.stream(
      this.serial,
      this.src,
      Math.round(this.position * 1000),
      shortName(t.name),
      names(t),
      url(t.image),
      Math.round(this.duration * 1000),
      String(t.id),
      t.album?.name || "",
    );
  }
  pause() {
    if (this.paused) return;
    this.position = this.currentTime;
    this.paused = true;
    this.send("pause");
    this.onpause?.();
  }
}
let generation = 0,
  browserAudio = audio,
  standardAudio = new AndroidStream(),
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
