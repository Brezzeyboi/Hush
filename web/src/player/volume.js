// Hush's own level stays independent of Android's shared media stream.
// The native engine applies it alongside audio ducking and sleep fades.
let musicLevel = browserAudio.volume;
try {
  const saved = localStorage.getItem("hush-volume");
  if (saved !== null && saved !== "" && +saved >= 0 && +saved <= 1)
    musicLevel = +saved;
} catch {}
browserAudio.volume = musicLevel;
window.HushAndroid?.musicGain?.(Math.round(musicLevel * 1000));
function insideMixer(e) {
  const b = sheet.getBoundingClientRect();
  return (
    e.clientX >= b.left &&
    e.clientX <= b.right &&
    e.clientY >= b.top &&
    e.clientY <= b.bottom
  );
}
function volumeArc(x, y) {
  // 225° through 12 o'clock to 135°. The gap below the dial is inert.
  return (Math.atan2(x, -y) * 180) / Math.PI;
}
function readVolume() {
  return { level: Math.round(musicLevel * 100), min: 0, max: 100 };
}
function writeVolume(value) {
  musicLevel = value / 100;
  window.HushAndroid?.musicGain?.(value * 10);
  for (const el of new Set([browserAudio, audio, spare, tail]))
    if (el && el !== standardAudio) el.volume = musicLevel;
  try {
    localStorage.setItem("hush-volume", String(musicLevel));
  } catch {}
}
let lastAudible = 0;
function openVolume() {
  let { level, min, max } = readVolume();
  const arc = "M39.29 140.71A70 70 0 1 1 138.29 140.71";
  const ticks = Array.from(
    { length: 37 },
    (_, i) =>
      '<path d="M89 6v' +
      (i % 6 === 0 ? 6 : 3) +
      '" transform="rotate(' +
      (-135 + i * 7.5) +
      ' 89 91)"/>',
  ).join("");
  show(
    "Music volume",
    '<div class="mixer"><div class="wheel" role="slider" tabindex="0" aria-label="Volume" aria-valuemin="' +
      min +
      '" aria-valuemax="' +
      max +
      '">' +
      '<svg viewBox="0 0 178 160" aria-hidden="true"><g class="ticks">' +
      ticks +
      '</g><path class="rim" d="' +
      arc +
      '"/>' +
      '<path class="rim levelArc" pathLength="100" d="' +
      arc +
      '"/><g class="needle"><circle cx="89" cy="21" r="8"/><circle cx="89" cy="21" r="3"/></g></svg>' +
      '<div class="reading" aria-hidden="true"><b></b><span>%</span></div></div>' +
      '<div class="adjustVolume"><button type="button" aria-label="Volume down">' +
      I("Minus") +
      "</button>" +
      '<button type="button" class="silence"></button><button type="button" aria-label="Volume up">' +
      I("Plus") +
      "</button></div></div>",
    "volume",
  );
  const wheel = $(".wheel"),
    mute = $(".silence"),
    [minus, , plus] = sheet.querySelectorAll(".adjustVolume button");
  let drag = null;
  function paintLevel() {
    const percent = ((level - min) * 100) / (max - min);
    if (level > min) lastAudible = level;
    wheel.setAttribute("aria-valuenow", level);
    wheel.setAttribute("aria-valuetext", Math.round(percent) + "%");
    wheel.querySelector("b").textContent = Math.round(percent);
    wheel
      .querySelector(".levelArc")
      .setAttribute("stroke-dasharray", percent + " 100");
    wheel
      .querySelector(".needle")
      .setAttribute("transform", "rotate(" + (percent * 2.7 - 135) + " 89 91)");
    mute.innerHTML = I(level === min ? "Quiet" : "Speaker");
    mute.setAttribute("aria-label", level === min ? "Unmute" : "Mute");
    minus.disabled = level <= min;
    plus.disabled = level >= max;
    const btn = player.querySelector(".volumeBtn");
    if (btn) btn.innerHTML = I(level === min ? "Quiet" : "Speaker");
  }
  function set(n) {
    n = Math.min(max, Math.max(min, Math.round(n)));
    if (n === level) return;
    writeVolume(n);
    level = readVolume().level;
    paintLevel();
  }
  minus.onclick = () => set(level - 1);
  plus.onclick = () => set(level + 1);
  mute.onclick = () =>
    set(
      level > min
        ? min
        : lastAudible > min && lastAudible <= max
          ? lastAudible
          : min + 1,
    );
  function point(e) {
    const r = wheel.getBoundingClientRect();
    const x = ((e.clientX - r.left) * 178) / r.width - 89,
      y = ((e.clientY - r.top) * 160) / r.height - 91;
    return { angle: volumeArc(x, y), radius: Math.hypot(x, y) };
  }
  wheel.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary || drag) return;
    const { angle, radius } = point(e);
    if (radius >= 48 && Math.abs(angle) > 143) return;
    wheel.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      vertical: radius < 48,
      y: e.clientY,
      start: level,
      angle,
    };
    if (!drag.vertical) set(((angle + 135) / 270) * (max - min) + min);
  };
  wheel.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    if (drag.vertical)
      return set(drag.start + ((drag.y - e.clientY) * (max - min)) / 148);
    const { angle, radius } = point(e);
    if (radius < 30) return;
    // Hard stops prevent wrapping from silent to full volume.
    let turn = angle - drag.angle;
    if (turn > 180) turn -= 360;
    if (turn < -180) turn += 360;
    drag.angle = Math.max(-135, Math.min(135, drag.angle + turn));
    set(((drag.angle + 135) / 270) * (max - min) + min);
  };
  wheel.onlostpointercapture =
    wheel.onpointercancel =
    wheel.onpointerup =
      (e) => {
        if (drag?.id === e.pointerId) drag = null;
      };
  wheel.onkeydown = (e) => {
    const next = {
      ArrowRight: level + 1,
      ArrowUp: level + 1,
      ArrowLeft: level - 1,
      ArrowDown: level - 1,
      Home: min,
      End: max,
      PageUp: level + Math.ceil((max - min) / 10),
      PageDown: level - Math.ceil((max - min) / 10),
    };
    if (Object.hasOwn(next, e.key)) {
      e.preventDefault();
      set(next[e.key]);
    }
  };
  paintLevel();
  if (motionOK())
    sheet.animate(
      [
        { opacity: 0, transform: "translateY(14px) scale(.85)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 255, easing: "cubic-bezier(.19,.84,.24,1)" },
    );
}
