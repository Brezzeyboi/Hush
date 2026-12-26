const ease = "cubic-bezier(.19,.84,.24,1)";
const motionOK = () =>
  st.motion &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches &&
  !!Element.prototype.animate;
const motion = (el, keyframes, duration = 400, delay = 0) => {
  if (!el || !motionOK()) return;
  return el.animate(keyframes, {
    duration,
    delay,
    easing: ease,
    fill: "backwards",
  });
};
let lastTap, flight, leaving, navRun;
const positions = new Map();
const roots = ["home", "search", "library"];
const dock = $("nav");
const dockButtons = Array.from(dock.querySelectorAll("button"));
let dockDrag;
function selectDestination(name) {
  const index = Math.max(0, roots.indexOf(name));
  dock.style.setProperty("--position", index);
  dockButtons.forEach((button, i) => {
    if (i === index) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
}
function dockOffset(index, delta, size) {
  return Math.max(-index * size, Math.min((2 - index) * size, delta));
}
// A tap works anywhere. Starting on the selected icon also lets a thumb
// slide the highlight across the dock and release to navigate.
dock.addEventListener("pointerdown", (e) => {
  if (typeof window !== "undefined" && window.innerWidth >= 990) return;
  const button = e.target.closest("button[aria-current]");
  if (!button || !e.isPrimary || e.button !== 0) return;
  dockDrag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    index: dockButtons.indexOf(button),
    size: button.offsetWidth,
    active: false,
  };
});
dock.addEventListener("pointermove", (e) => {
  const g = dockDrag;
  if (!g || e.pointerId !== g.id) return;
  const dx = e.clientX - g.x;
  if (!g.active) {
    if (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(e.clientY - g.y)) return;
    dock.setPointerCapture(g.id);
    g.active = true;
    dock.classList.add("scrubbing");
  }
  if (motionOK())
    dock.style.setProperty("--drag", dockOffset(g.index, dx, g.size) + "px");
});
function endDockDrag(e) {
  const g = dockDrag;
  if (!g || g.id !== e.pointerId) return;
  // Touchscreens initially capture on the child icon. Its bubbling loss
  // event is expected when the dock takes ownership of a horizontal drag.
  if (e.type === "lostpointercapture" && e.target !== dock) return;
  dockDrag = null;
  if (!g.active) return;
  dock.classList.remove("scrubbing");
  dock.style.removeProperty("--drag");
  if (e.type !== "pointerup") return;
  const step = Math.round(
    dockOffset(g.index, e.clientX - g.x, g.size) / g.size,
  );
  if (step && Math.abs(e.clientY - g.y) < 78) {
    const destination = g.index + step;
    dockButtons[destination].focus({ preventScroll: true });
    action(roots[destination]);
  }
}
for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
  dock.addEventListener(event, endDockDrag);
const detailArt = ".coverDock > .art";
const routeEase = "cubic-bezier(.26,.74,.18,1)";

function rise(el, offset, delay = 0, duration = 320) {
  return motion(
    el,
    [
      { opacity: 0, transform: "translateY(" + offset + "px)" },
      { opacity: 1, transform: "none" },
    ],
    duration,
    delay,
  );
}
function revealCards(root, delay = 0) {
  if (!root || !motionOK()) return;
  const cards = root.querySelectorAll(".track,.grid .card");
  Array.from(cards)
    .slice(0, 7)
    .forEach((el, i) => rise(el, 12, delay + i * 24, 335));
}

// The same jacket shrinks into the top bar as the track list scrolls.
// Its measured position is also the starting point for Back.
function dockCover() {
  const dock = page.querySelector(".coverDock");
  if (!dock) return;
  const art = dock.firstElementChild;
  const label = page.querySelector(".collectionBar b");
  const scroll = page.scrollTop;
  if (!scroll || !motionOK()) {
    art.style.transform = "";
    label.style.opacity = "";
    return;
  }
  const size = dock.offsetWidth;
  const travel = 52;
  const progress = Math.min(1, scroll / (size - 34 + travel));
  const y = travel * (1 - progress) - Math.max(0, travel - scroll);
  const scale = 1 - (1 - 34 / size) * progress;
  art.style.transform = "translateY(" + y + "px) scale(" + scale + ")";
  label.style.opacity = Math.max(0, 1 - scroll / 40);
}
function artFrame(el) {
  if (!el || !motionOK()) return;
  const box = el.getBoundingClientRect();
  const area = page.getBoundingClientRect();
  if (
    !box.width ||
    !box.height ||
    box.bottom <= area.top ||
    box.top >= area.bottom ||
    box.right <= area.left ||
    box.left >= area.right
  )
    return;
  const radius = getComputedStyle(el).borderTopLeftRadius;
  return {
    box,
    art: el,
    radius: radius.endsWith("%")
      ? parseFloat(radius)
      : (100 * parseFloat(radius)) / el.offsetWidth,
  };
}
function artPose(frame, area, edge) {
  const { box } = frame;
  return {
    transform:
      "translate3d(" +
      (box.left - area.left) +
      "px," +
      (box.top - area.top) +
      "px,0) scale(" +
      box.width / edge +
      ")",
  };
}
// A background refresh must not destroy the card while the cover lands.
function afterReturn(task) {
  if (!flight?.back) return false;
  flight.updates.add(task);
  return true;
}
function endFlight() {
  if (!flight) return;
  const { dest, layer, animation, updates } = flight;
  flight = null;
  dest.style.visibility = "";
  animation.cancel();
  layer.remove();
  leaving?.remove();
  leaving = null;
  for (const task of updates) queueMicrotask(task);
}
function travelCover(source, dest, back) {
  const end = artFrame(dest);
  if (!source || !end) return false;
  const area = page.getBoundingClientRect();
  const edge = Math.max(source.box.width, end.box.width);
  const layer = document.createElement("div");
  layer.className = "coverLayer";
  layer.setAttribute("aria-hidden", "true");
  layer.style.height = area.height + "px";
  const tile = document.createElement("div");
  tile.className = "flight";
  tile.style.width = edge + "px";
  // Move the already decoded artwork. Never fade a second copy over it.
  const art = source.art;
  const spacer = art.cloneNode(false);
  spacer.style.visibility = "hidden";
  art.replaceWith(spacer);
  art.removeAttribute("style");
  tile.append(art);
  layer.append(tile);
  page.parentNode.append(layer);
  dest.style.visibility = "hidden";
  // Keep position and scale on their own compositor layer. Round only
  // the inner clip so corner changes cannot stall the travelling tile.
  const timing = {
    duration: source.interrupted ? 270 : back ? 380 : 465,
    easing: routeEase,
    fill: "both",
  };
  const animation = tile.animate(
    [artPose(source, area, edge), artPose(end, area, edge)],
    timing,
  );
  if (Math.abs(source.radius - end.radius) > 0.1) {
    art.animate(
      [
        { borderRadius: source.radius + "%" },
        { borderRadius: end.radius + "%" },
      ],
      timing,
    );
  } else art.style.borderRadius = end.radius + "%";
  flight = {
    layer,
    tile,
    dest,
    animation,
    back,
    updates: new Set(),
    scroll: page.scrollTop,
    x: dest.closest(".shelf")?.scrollLeft,
  };
  animation.onfinish = () => {
    if (flight?.animation === animation) endFlight();
  };
  return true;
}

// Keep the outgoing rows for a short fade without duplicating the whole DOM.
// No interactive IDs or focus targets survive in the outgoing surface.
function fadePage(state, direction) {
  leaving?.remove();
  const old = document.createElement("div");
  old.className = "leaving";
  old.inert = true;
  old.setAttribute("aria-hidden", "true");
  old.style.height = page.clientHeight + "px";
  // Animate an inert snapshot. React still owns the live nodes during navigation.
  old.append(...Array.from(page.childNodes, node => node.cloneNode(true)));
  for (const el of old.querySelectorAll("[id]")) el.removeAttribute("id");
  page.parentNode.append(old);
  old.scrollTop = state.y;
  restoreShelves(old, state);
  leaving = old;
  const fade = old.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateX(" + -direction * 10 + "px)" },
    ],
    { duration: 185, easing: "ease-out", fill: "both" },
  );
  fade.onfinish = () => {
    // Avoid tearing down a long list in the middle of the cover animation.
    if (leaving === old && flight) return;
    old.remove();
    if (leaving === old) leaving = null;
  };
}
function restoreShelves(root, state) {
  for (const [name, x] of state.x) {
    const shelf = root.querySelector('[data-row="' + CSS.escape(name) + '"]');
    if (shelf) shelf.scrollLeft = x;
  }
}
function preRoute(k, restore) {
  const detail = !roots.includes(k);
  const tapped = lastTap;
  lastTap = null;
  const card =
    detail && !restore && tapped && page.contains(tapped) ? tapped : null;
  const name = card?.dataset.do;
  const row = card?.closest(".shelf")?.dataset.row;
  const origin = {
    y: page.scrollTop,
    name,
    row,
    x: Array.from(page.querySelectorAll(".shelf"), (el) => [
      el.dataset.row,
      el.scrollLeft,
    ]),
    ids:
      (view === "artists" || view === "albums") &&
      !page.querySelector('[data-do="refresh"]')
        ? shown.slice()
        : undefined,
  };
  if (roots.includes(view)) positions.set(view + ":" + param, origin);
  const from = restore
    ? page.querySelector(detailArt)
    : card?.querySelector(".art");
  let source = artFrame(from);
  if (source && flight?.dest === from) {
    // A second tap or a fast Back reverses at the painted position.
    const frame = artFrame(flight.tile);
    if (frame) {
      const mask = artFrame(flight.tile.firstElementChild);
      source = {
        ...frame,
        radius: mask?.radius ?? source.radius,
        art: from,
        interrupted: true,
      };
    }
  }
  if (source && !restore) {
    const start = from.getBoundingClientRect();
    origin.anchor = start.top;
    origin.left = start.left;
  }
  endFlight();
  navRun?.cancel();
  const tabChange = !restore && !detail;
  const dir = tabChange ? Math.sign(roots.indexOf(k) - roots.indexOf(view)) : 0;
  if (motionOK()) fadePage(origin, dir);
  return { source, origin, restore, dir, tabChange };
}
function returnCard(state) {
  if (!state.name) return;
  const selector = '[data-do="' + CSS.escape(state.name) + '"] .art';
  const shelf =
    state.row &&
    page.querySelector('[data-row="' + CSS.escape(state.row) + '"]');
  const dest = shelf
    ? shelf.querySelector(selector)
    : page.querySelector(selector);
  if (!dest) return;
  if (shelf && state.left != null) {
    const shift = dest.getBoundingClientRect().left - state.left;
    if (Math.abs(shift) > 4) shelf.scrollLeft += shift;
  }
  // A new row (e.g. Recently played) can appear above the tapped shelf.
  if (state.anchor != null) {
    const delta = dest.getBoundingClientRect().top - state.anchor;
    if (Math.abs(delta) > 3) page.scrollTop += delta;
  }
  return dest;
}
function postRoute({ source, restore, dir, tabChange }) {
  const state = restore || (tabChange && positions.get(view + ":" + param));
  if (state) {
    restoreShelves(page, state);
    if (restore || view !== "search") page.scrollTop = state.y;
  }
  const dest = restore ? returnCard(restore) : page.querySelector(detailArt);
  dockCover();
  if (restore && dest?.closest("button"))
    dest.closest("button").focus({ preventScroll: true });
  if (!motionOK()) return;
  const shared = travelCover(source, dest, !!restore);
  if (tabChange || restore || !shared) {
    navRun = motion(
      page,
      [
        { opacity: 0, translate: dir * 19 + "px 0" },
        { opacity: 1, translate: "0 0" },
      ],
      tabChange ? 310 : 270,
      30,
    );
  }
  if (!restore && !tabChange && dest) {
    rise(page.querySelector(".collectionBar"), -5, 30);
    rise(page.querySelector(".collectionInfo"), 13, 112, 345);
    rise(page.querySelector(".collectionActions"), 13, 149, 355);
    rise(page.querySelector(".collectionTracks"), 15, 178, 360);
  }
  if (tabChange && dir)
    motion(
      $("nav [aria-current] svg"),
      [
        { scale: 0.85, translate: "0 2px" },
        { scale: 1.04, offset: 0.62 },
        { scale: 1, translate: "0 0" },
      ],
      320,
    );
}
page.addEventListener(
  "scroll",
  () => {
    if (flight && page.scrollTop !== flight.scroll) endFlight();
    dockCover();
  },
  { passive: true },
);
page.addEventListener(
  "scroll",
  (e) => {
    if (
      flight?.back &&
      e.target !== page &&
      e.target.contains(flight.dest) &&
      e.target.scrollLeft !== flight.x
    )
      endFlight();
  },
  true,
);
// Closing the phone keyboard may resize a detail page during its entrance.
window.addEventListener("resize", () => {
  dockCover();
  if (!flight) return;
  const { tile, dest, layer, animation } = flight;
  const end = artFrame(dest);
  if (!end) return endFlight();
  const area = page.getBoundingClientRect();
  layer.style.height = area.height + "px";
  const frames = animation.effect.getKeyframes();
  animation.effect.setKeyframes([
    { transform: frames[0].transform },
    artPose(end, area, parseFloat(tile.style.width)),
  ]);
});
matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.(
  "change",
  () => {
    endFlight();
    dockCover();
  },
);
// Move the existing selection line, keeping the labels still.
function switchCategory(update) {
  const prior = page.querySelector(".tabs .active");
  const start = prior?.getBoundingClientRect();
  const x = prior?.parentElement.scrollLeft;
  update();
  const active = page.querySelector(".tabs .active");
  if (!active || !start) return;
  const tabs = active.parentElement;
  tabs.scrollLeft = x;
  const to = active.getBoundingClientRect();
  const clip = tabs.getBoundingClientRect();
  if (to.right > clip.right) tabs.scrollLeft += to.right - clip.right;
  if (to.left < clip.left) tabs.scrollLeft -= clip.left - to.left;
  if (!motionOK()) return;
  const dest = active.getBoundingClientRect();
  const line = document.createElement("i");
  line.className = "tabLine";
  active.append(line);
  const animation = motion(
    line,
    [
      {
        transform:
          "translateX(" +
          (start.left - dest.left) +
          "px) scaleX(" +
          start.width / dest.width +
          ")",
      },
      { transform: "none" },
    ],
    345,
  );
  animation.onfinish = () => line.remove();
  rise(page.querySelector(".lib, .matches"), 9, 0, 255);
}
let panelMove, pull;
function shiftSheet(oldTop, back) {
  panelMove?.cancel();
  if (!motionOK()) return;
  const switched = oldTop !== null;
  // Reveal the extra panel height without moving any hit targets.
  if (switched) {
    const inset = Math.min(90, oldTop - sheet.getBoundingClientRect().top);
    if (inset > 1)
      panelMove = motion(
        sheet,
        [
          { clipPath: "inset(" + inset + "px 0 0 round 24px 24px 0 0)" },
          { clipPath: "inset(0 0 0 round 24px 24px 0 0)" },
        ],
        265,
      );
  }
  const heading = sheet.querySelector(".panelHeader h2");
  motion(
    heading,
    [
      { translate: (back ? -12 : 12) + "px 0", opacity: 0 },
      { translate: "0 0", opacity: 1 },
    ],
    265,
    switched ? 0 : 60,
  );
  // Animate groups, never every song in a long queue or every lyric.
  Array.from(sheet.children)
    .slice(1, 14)
    .forEach((el, i) => {
      if (el.matches("#notice, .live, .chart")) return;
      motion(
        el,
        [
          {
            opacity: 0,
            translate: switched ? "0 0" : "0 8px",
          },
          { opacity: 1, translate: "0 0" },
        ],
        290,
        (switched ? 16 : 48) + Math.min(i, 6) * 12,
      );
    });
}
function releasePanel(event) {
  if (!pull || event.pointerId !== pull.id) return;
  const { offset, speed, last, height } = pull;
  pull = null;
  if (offset < 1 && !sheet.classList.contains("pulling")) return;
  const flick = performance.now() - last < 95 && speed > 0.56 && offset > 24;
  const close =
    event.type === "pointerup" &&
    (flick || offset > Math.min(135, height * 0.28));
  ignoreClick = Date.now() + 165;
  sheet.classList.remove("pulling");
  sheet.style.removeProperty("translate");
  sheet.style.removeProperty("--dim");
  if (close) sheet.close();
}
sheet.addEventListener("pointerdown", (e) => {
  if (
    !narrow() ||
    !e.isPrimary ||
    e.button !== 0 ||
    e.target.closest("button") ||
    !e.target.closest(".panelHeader")
  )
    return;
  pull = {
    id: e.pointerId,
    start: e.clientY,
    offset: 0,
    last: performance.now(),
    speed: 0,
    height: sheet.offsetHeight,
  };
  sheet.setPointerCapture(e.pointerId);
});
sheet.addEventListener(
  "pointermove",
  (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const offset = Math.max(0, e.clientY - pull.start - 3);
    const now = performance.now();
    pull.speed = (offset - pull.offset) / Math.max(4, now - pull.last);
    pull.offset = offset;
    pull.last = now;
    if (!motionOK()) return;
    sheet.classList.add("pulling");
    sheet.style.translate = "0 " + offset + "px";
    sheet.style.setProperty("--dim", Math.max(0, 1 - offset / pull.height));
  },
  { passive: true },
);
for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
  sheet.addEventListener(event, releasePanel);
sheet.addEventListener("close", () => {
  if (sheet.open) return;
  panelMove?.cancel();
  pull = null;
  sheet.classList.remove("pulling");
  sheet.style.removeProperty("translate");
  sheet.style.removeProperty("--dim");
});
function changeSong() {
  motion(
    mini.querySelector(".art"),
    [
      { opacity: 0.2, translate: "10px 0", scale: 0.87 },
      { opacity: 1, translate: "0 0", scale: 1 },
    ],
    400,
  );
  motion(
    mini.querySelector("b"),
    [
      { opacity: 0.15, translate: "0 8px" },
      { opacity: 1, translate: "0 0" },
    ],
    400,
  );
  motion(
    player.querySelector(".now .between"),
    [
      { opacity: 0, translate: "17px 0" },
      { opacity: 1, translate: "0 0" },
    ],
    450,
    50,
  );
}
document.addEventListener(
  "click",
  (e) => {
    const control = e.target.closest("button");

    if (!control) return;
    if (control.dataset.do?.startsWith("like ")) {
      requestAnimationFrame(() =>
        motion(
          player.querySelector('[data-do^="like "] svg'),
          [{ scale: 0.6 }, { scale: 1.28, offset: 0.42 }, { scale: 1 }],
          460,
        ),
      );
    }
  },
  true,
);
// One clock for Home, regardless of how often catalogue updates replace it.
// Touch ownership lasts through pointercancel when native panning takes over.
const bannerClock = (() => {
  let timer,
    frame,
    running,
    touching = false;
  const pointers = new Set();
  function canRun(rail) {
    return (
      rail &&
      page.contains(rail) &&
      rail.children.length > 1 &&
      view === "home" &&
      st.rotateHome &&
      motionOK() &&
      !document.hidden &&
      !sheet.open &&
      !player.classList.contains("open") &&
      !touching &&
      !pointers.size &&
      !rail.parentElement.querySelector(":focus-visible") &&
      page.scrollTop < rail.clientHeight * 0.45
    );
  }
  function settle() {
    if (!running) return;
    cancelAnimationFrame(frame);
    const { rail, first, from, count, progress } = running;
    running = null;
    first.style.removeProperty("transform");
    rail.scrollLeft =
      ((from + Math.round(progress)) % count) * rail.clientWidth;
    rail.classList.remove("rotating");
    rail.syncPosition();
  }
  function reset() {
    clearTimeout(timer);
    settle();
    const rail = page.querySelector(".featureRail");
    if (canRun(rail)) timer = setTimeout(advance, 5000);
  }
  function advance() {
    const rail = page.querySelector(".featureRail");
    if (!canRun(rail)) return;
    const count = rail.children.length,
      first = rail.firstElementChild;
    const from = Math.round(rail.scrollLeft / rail.clientWidth);
    rail.classList.add("rotating");
    // Extend the scroll area while wrapping so the last cover
    // rolls directly into the first, with no duplicate buttons or IDs.
    if (from === count - 1)
      first.style.transform = "translateX(" + count * 100 + "%)";
    running = { rail, first, count, from, progress: 0 };
    const start = performance.now();
    function animate(now) {
      if (!canRun(rail)) return settle();
      const t = Math.min(1, Math.max(0, (now - start) / 620));
      running.progress = t * t * (3 - 2 * t);
      rail.scrollLeft = (from + running.progress) * rail.clientWidth;
      if (t < 1) frame = requestAnimationFrame(animate);
      else settle();
    }
    frame = requestAnimationFrame(animate);
    timer = setTimeout(advance, 5000);
  }
  function pointer(e) {
    if (e.type === "pointerdown") pointers.add(e.pointerId);
    else pointers.delete(e.pointerId);
    reset();
  }
  function touch(e) {
    touching = !!e.touches.length;
    reset();
  }
  const passive = { capture: true, passive: true };
  for (const type of ["pointerdown", "pointerup", "pointercancel"])
    document.addEventListener(type, pointer, passive);
  for (const type of ["touchstart", "touchend", "touchcancel"])
    document.addEventListener(type, touch, passive);
  for (const type of ["blur", "pagehide", "pageshow", "focus"])
    window.addEventListener(type, () => {
      if (type === "blur" || type === "pagehide") {
        pointers.clear();
        touching = false;
        clearTimeout(timer);
        settle();
      } else reset();
    });
  document.addEventListener("visibilitychange", reset);
  sheet.addEventListener("close", reset);
  page.addEventListener("scroll", reset, { passive: true });
  page.addEventListener("focusin", reset);
  page.addEventListener("focusout", () => queueMicrotask(reset));
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
    "change",
    reset,
  );
  return { reset, moving: () => !!running };
})();

// Let the browser arbitrate touch gestures between the carousel and Home.
// Only a mouse needs explicit drag support.
function bindFeature(header) {
  const rail = header.querySelector(".featureRail");
  const cards = Array.from(rail.children);
  const dots = header.querySelectorAll(".markers button");
  let current = -1;
  function sync() {
    if (!page.contains(rail) || !rail.clientWidth) return;
    const i =
      Math.max(0, Math.round(rail.scrollLeft / rail.clientWidth)) %
      cards.length;
    if (current === i) return;
    feed.slide = current = i;
    cards.forEach((card, j) => {
      if (i === j) card.removeAttribute("aria-hidden");
      else card.setAttribute("aria-hidden", "true");
      card.querySelectorAll("button").forEach((button) => {
        button.tabIndex = i === j ? 0 : -1;
      });
    });
    dots.forEach((dot, j) => {
      dot.classList.toggle("selectedDot", i === j);
      dot.setAttribute("aria-current", String(i === j));
    });
  }
  rail.syncPosition = sync;
  rail.scrollLeft = feed.slide * rail.clientWidth;
  sync();
  updateParallax();
  bannerClock.reset();
  if (cards.length < 2) return;
  let autoScroll = false;
  rail.addEventListener(
    "scroll",
    () => {
      sync();
      if (bannerClock.moving()) autoScroll = true;
      else if (!autoScroll) bannerClock.reset();
    },
    { passive: true },
  );
  rail.addEventListener("scrollend", () => {
    if (!bannerClock.moving()) autoScroll = false;
  });
  header.addEventListener("keydown", stepFeature);
  let drag;
  rail.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: rail.scrollLeft,
      index: current,
    };
  });
  rail.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = drag.x - e.clientX;
    if (!drag.active) {
      if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(e.clientY - drag.y))
        return;
      drag.active = true;
      rail.setPointerCapture(drag.id);
      rail.classList.add("dragging");
    }
    rail.scrollLeft = drag.left + dx;
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.type === "lostpointercapture" && e.target !== rail) return;
    const g = drag;
    drag = null;
    if (!g.active) return;
    ignoreClick = Date.now() + 120;
    rail.classList.remove("dragging");
    const dx = g.x - e.clientX;
    const step =
      e.type === "pointerup" && Math.abs(dx) > 40 ? Math.sign(dx) : 0;
    changeSlide(g.index + step);
  }
  rail.addEventListener("pointerleave", () => {
    if (!drag?.active) drag = null;
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    rail.addEventListener(type, release);
}
function stepFeature(e) {
  if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
  e.preventDefault();
  const i = Math.min(
    feed.decks.length - 1,
    Math.max(0, feed.slide + (e.key === "ArrowRight" ? 1 : -1)),
  );
  page.querySelectorAll(".markers button")[i]?.focus({ preventScroll: true });
  changeSlide(i);
}
function updateParallax() {
  const rail = page.querySelector(".featureRail");
  if (rail && motionOK())
    rail.style.setProperty(
      "--parallax",
      Math.min(65, page.scrollTop * 0.19) + "px",
    );
}
page.addEventListener("scroll", updateParallax, { passive: true });

// The mini player supplies the starting rectangles. The actual full player
// elements are the moving pieces, so audio and controls never get cloned.
const morph = { active: false, p: 0, frame: 0, needsPaint: false };
const clamp01 = (v) => Math.min(1, Math.max(0, v));
function smoothStep(x) {
  const p = clamp01(x);
  return p * p * (3 - 2 * p);
}
const lerp = (a, b, p) => a + (b - a) * p;
function measurePlayer() {
  if (morph.active) return;
  const browse = $("#browse");
  const full = player.querySelector(".full");
  if (!full) return;
  mini
    .getAnimations({ subtree: true })
    .filter(
      (a) =>
        a instanceof Animation && a.effect?.target?.closest?.(".art,b,svg"),
    )
    .forEach((a) => a.cancel());
  for (const el of full.querySelectorAll(
    ".titleRow,.jacket .art,.miniPlay svg",
  ))
    el.getAnimations().forEach((a) => a.cancel());
  full.querySelector(".previousArt")?.remove();
  const target = (selector) => full.querySelector(selector);
  const first = (selector) => mini.querySelector(selector);
  const frame = mini.getBoundingClientRect();
  const end = player.getBoundingClientRect();
  const radius = parseFloat(getComputedStyle(mini).borderRadius);
  const art = target(".jacket .art");
  const originArt = first(".art");
  const corner = parseFloat(getComputedStyle(art).borderRadius);
  const smallCorner = parseFloat(getComputedStyle(originArt).borderRadius);
  const shelf = [
    target(".bar"),
    target('.titleRow [data-do^="like"]'),
    target(".time"),
    target(".controls [data-do=prev]"),
    target(".controls [data-do=shuffle]"),
    target(".controls [data-do=repeat]"),
    target(".playerFoot"),
    target(".disc"),
  ].filter(Boolean);
  const pairs = [
    [originArt, art, "image"],
    [first("b"), target("h1"), "text"],
    [first("small"), target(".by"), "text"],
    [first(".line"), target(".seek"), "seek"],
    [first(".miniPlay"), target(".controls [data-do=toggle]"), "button"],
    [first("[data-do=next]"), target(".controls [data-do=next]"), "button"],
  ].map(([small, large, type]) => {
    const a = small.getBoundingClientRect(),
      b = large.getBoundingClientRect();
    const sx =
      type === "text"
        ? parseFloat(getComputedStyle(small).fontSize) /
          parseFloat(getComputedStyle(large).fontSize)
        : a.width / b.width;
    const sy =
      type === "seek"
        ? a.height / 4
        : type === "button"
          ? a.height / b.height
          : sx;
    const dx = a.x - b.x;
    const dy = a.y - b.y + (a.height - b.height * sy) / 2;
    return {
      a,
      b,
      el: large,
      type,
      sx,
      sy,
      dx,
      dy,
      visible: Math.min(1, a.width / (b.width * sx)),
    };
  });
  const references = [...shelf, ...pairs.map((v) => v.el)];
  const restore = references.map((el) => [el, el.style.cssText]);
  const fullState = {
    frame,
    end,
    radius,
    corner,
    smallCorner,
    art,
    shelf,
    pairs,
    restore,
    browse,
    full,
  };
  morph.layout = fullState;
  morph.active = true;
  player.classList.add("travelling");
  browse.classList.add("underPlayer");
  for (const el of references) {
    el.style.willChange = "transform,opacity";
    el.style.transition = "none";
  }
  for (const pair of pairs) pair.el.style.transformOrigin = "0 0";
}
// A short initial lift separates the two rows before the jacket grows.
// The progress bar widens only after Play has cleared its right-hand edge.
function playerPaths(p, pairs) {
  const [cover, title, , seek, toggle] = pairs;
  const q = 1 - p;
  const lift = 66 * q * (1 - (1 - clamp01(p / 0.18)) ** 2);
  const size = p * smoothStep((p - 0.04) / 0.25);
  const center =
    p * smoothStep((p - 0.038) / 0.115) +
    1.25 * p * q * smoothStep((p - 0.1) / 0.22);
  const mid = lerp(
    cover.a.x + cover.a.width / 2,
    cover.b.x + cover.b.width / 2,
    center,
  );
  const w = lerp(cover.a.width, cover.b.width, size);
  const bottom = lerp(cover.a.bottom, cover.b.bottom, p) - lift;
  const buttonTravel = smoothStep((p - 0.1) / 0.9);
  const bounce = Math.min(39, Math.abs(cover.dy) * 0.094) * 4 * p * q;
  const right = lerp(seek.a.right, seek.b.right, smoothStep((p - 0.19) / 0.81));
  const left = lerp(seek.a.x, seek.b.x, p);
  return {
    lift,
    x: mid - w / 2 - cover.b.x,
    y: bottom - w - cover.b.y,
    scale: w / cover.b.width,
    buttonTravel,
    bounce,
    sx: (right - left) / seek.b.width,
    barOffset: seek.dy * q,
    buttonOffset: toggle.dy * q + bounce,
    textOffset: title.dy * q,
  };
}
function drawPlayer(progress) {
  const p = (morph.p = clamp01(progress));
  const {
    frame,
    end,
    radius,
    corner,
    smallCorner,
    art,
    shelf,
    pairs,
    browse,
    full,
  } = morph.layout;
  const q = 1 - p,
    path = playerPaths(p, pairs);
  const top = Math.max(0, (frame.top - end.top) * q - path.lift);
  const edge = q * (1 - 0.32 * p);
  player.style.clipPath =
    "inset(" +
    [
      top,
      (end.right - frame.right) * edge,
      (end.bottom - frame.bottom) * edge,
      (frame.left - end.left) * edge,
    ].join("px ") +
    "px round " +
    radius * q +
    "px)";
  player.style.setProperty("--opening", p);
  browse.style.opacity = q * q;
  full.style.setProperty("--miniFade", q);
  for (const { el, type, sx, sy, dx, dy, visible } of pairs) {
    let x = lerp(sx, 1, p),
      y = lerp(sy, 1, p),
      tx = dx * q,
      ty = dy * q;
    if (type === "image") {
      tx = path.x;
      ty = path.y;
      x = y = path.scale;
      art.style.borderRadius = lerp(smallCorner, corner, p) / x + "px";
    }
    if (type === "button") {
      tx = dx * (1 - path.buttonTravel);
      ty += path.bounce;
    }
    if (type === "seek") x = path.sx;
    if (type === "text")
      el.style.clipPath = "inset(0 " + 100 * (1 - visible) * q + "% 0 0)";
    el.style.transform =
      "translate3d(" + tx + "px," + ty + "px,0) scale(" + x + "," + y + ")";
  }
  for (const el of shelf) {
    const disc = el.classList.contains("disc"),
      header = el.classList.contains("bar");
    const foot = el.classList.contains("playerFoot"),
      time = el.classList.contains("time");
    const heart = el.dataset.do?.startsWith("like ");
    const threshold = disc
      ? 0.75
      : header
        ? 0.845
        : foot
          ? 0.79
          : time
            ? 0.68
            : heart
              ? 0.57
              : 0.59;
    const u = smoothStep((p - threshold) / (1 - threshold));
    const offset = heart
      ? path.textOffset
      : time
        ? path.barOffset
        : foot
          ? 18 * (1 - u)
          : header
            ? -12 * (1 - u)
            : path.buttonOffset;
    el.style.opacity = u;
    el.style.transform = disc
      ? "translate3d(" + -25 * (1 - u) + "%,0,0)"
      : "translate3d(0," + offset + "px,0) scale(" + (0.91 + 0.09 * u) + ")";
  }
}
function resetTransition() {
  cancelAnimationFrame(morph.frame);
  if (!morph.active) return;
  const { restore, browse, full } = morph.layout;
  for (const [el, css] of restore) el.style.cssText = css;
  player.style.removeProperty("clip-path");
  player.style.removeProperty("--opening");
  full.style.removeProperty("--miniFade");
  browse.style.removeProperty("opacity");
  browse.classList.remove("underPlayer");
  player.classList.remove("travelling");
  morph.active = false;
  morph.layout = null;
  if (!morph.needsPaint) setProgress();
  if (morph.needsPaint) {
    morph.needsPaint = false;
    paint();
  }
}
function movePlayer(opening, velocity = 0) {
  const animate =
    motionOK() &&
    narrow() &&
    mini.offsetWidth &&
    player.querySelector(".full") &&
    !document.hidden;
  if (!morph.active) morph.p = player.classList.contains("open") ? 1 : 0;
  if (animate) measurePlayer();
  const end = opening ? 1 : 0;
  player.classList.toggle("open", opening);
  $("#browse").inert = opening;
  bannerClock.reset();
  cancelAnimationFrame(morph.frame);
  if (!animate || Math.abs(end - morph.p) < 0.001) {
    morph.p = end;
    resetTransition();
    return;
  }
  const from = morph.p;
  const distance = Math.abs(end - from);
  const towards = Math.max(0, velocity * Math.sign(end - from));
  const duration = Math.max(
    145,
    ((opening ? 506 : 400) * Math.sqrt(distance)) / (1 + towards * 0.065),
  );
  // A damped response with no overshoot, evaluated by elapsed time so a drag
  // can reverse or settle from its current position on 60 or 120 Hz displays.
  // A late frame (e.g. while decoding artwork) should not skip the entire
  // opening. Preserve real time at ordinary frame rates.
  let previous = performance.now(),
    elapsed = 0;
  const rate = opening ? 7.05 : 5.7;
  const speed = Math.min(rate, (towards * duration) / 1000 / distance);
  function frame(now) {
    elapsed += Math.min(40, Math.max(0, now - previous));
    previous = now;
    const t = clamp01(elapsed / duration);
    const curve = (x) => 1 - (1 + (rate - speed) * x) * Math.exp(-rate * x);
    drawPlayer(lerp(from, end, curve(t) / curve(1)));
    if (t < 1) morph.frame = requestAnimationFrame(frame);
    else resetTransition();
  }
  frame(previous);
}
let gesture = null,
  pendingSwipe = null;
function bindDrag(source, opening) {
  source.addEventListener("pointerdown", (e) => {
    if (
      !narrow() ||
      !e.isPrimary ||
      e.button !== 0 ||
      sheet.open ||
      (morph.active && opening)
    )
      return;
    if (opening && e.target.closest("[data-do=next],[data-do=toggle]")) return;
    if (
      !opening &&
      (player.scrollTop > 0 ||
        !e.target.closest(".jacket,.bar") ||
        e.target.closest("button"))
    )
      return;
    gesture = {
      source,
      opening,
      canSkip:
        !morph.active &&
        !opening &&
        !!e.target.closest(".jacket") &&
        st.queue.length > 1,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      prev: e.clientY,
      when: e.timeStamp,
      velocity: 0,
      p: morph.active ? morph.p : opening ? 0 : 1,
      travel: Math.max(180, player.clientHeight * 0.62),
    };
  });
}
bindDrag(mini, true);
bindDrag(player, false);
window.addEventListener(
  "pointermove",
  (e) => {
    const g = gesture;
    if (!g || e.pointerId !== g.id) return;
    const dy = g.y - e.clientY,
      dx = e.clientX - g.x;
    if (
      !g.drag &&
      g.canSkip &&
      Math.abs(dx) > 8 &&
      Math.abs(dx) > Math.abs(dy) * 1.35
    ) {
      g.drag = true;
      g.horizontal = true;
      g.card = player.querySelector(".jacket .art");
      g.source.setPointerCapture(e.pointerId);
    }
    if (g.horizontal) {
      if (motionOK()) {
        g.card.style.translate = dx * 0.55 + "px 0";
        g.card.style.opacity = 1 - Math.min(0.52, Math.abs(dx) / 480);
      }
      return;
    }
    if (!g.drag) {
      if (Math.abs(dy) < 6) return;
      if (
        Math.abs(e.clientX - g.x) > Math.abs(dy) ||
        dy * (g.opening ? 1 : -1) < 0
      ) {
        gesture = null;
        return;
      }
      g.drag = true;
      g.source.setPointerCapture(e.pointerId);
      g.base = morph.active ? morph.p : g.opening ? 0 : 1;
      if (motionOK()) measurePlayer();
    }
    const dt = e.timeStamp - g.when;
    if (dt > 0) {
      const v = (g.prev - e.clientY) / dt;
      g.velocity = dt > 95 ? v : g.velocity * 0.4 + v * 0.6;
      g.prev = e.clientY;
      g.when = e.timeStamp;
    }
    g.p = clamp01(g.base + dy / g.travel);
    if (morph.active) {
      if (g.frameQueued) return;
      g.frameQueued = true;
      cancelAnimationFrame(morph.frame);
      morph.frame = requestAnimationFrame(() => {
        g.frameQueued = false;
        if (gesture === g && morph.active) drawPlayer(g.p);
      });
    }
  },
  { passive: true },
);
function releasePlayer(e) {
  const g = gesture;
  if (!g || g.id !== e.pointerId) return;
  if (e.type === "lostpointercapture" && e.target !== g.source) return;
  gesture = null;
  if (!g.drag) return;
  ignoreClick = Date.now() + 135;
  if (g.horizontal) {
    const dx = e.clientX - g.x;
    const card = g.card;
    const from = {
      translate: card.style.translate || "0 0",
      opacity: card.style.opacity || 1,
    };
    card.style.translate = "";
    card.style.opacity = "";
    if (
      e.type === "pointerup" &&
      Math.abs(dx) > Math.min(80, player.clientWidth * 0.17) &&
      card.isConnected
    ) {
      const step = dx < 0 ? 1 : -1;
      pendingSwipe = { from, step };
      finishListen(step > 0);
      st.index = (st.index + step + st.queue.length) % st.queue.length;
      loadSong();
    } else motion(card, [from, { translate: "0 0", opacity: 1 }], 335);
    return;
  }
  if (morph.active) drawPlayer(g.p);
  const velocity =
    e.timeStamp - g.when < 85 ? (g.velocity * 1000) / g.travel : 0;
  const goal =
    e.type !== "pointerup"
      ? !g.opening
      : g.p + velocity * 0.145 > (g.opening ? 0.43 : 0.57);
  if (goal === g.opening) {
    if (goal) {
      history.pushState({ player: true }, "");
      player.scrollTop = 0;
    } else if (history.state?.player) {
      manualReturn = true;
      history.back();
    }
  }
  movePlayer(goal, velocity);
}
for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
  window.addEventListener(type, releasePlayer);
function finishTransition() {
  if (gesture?.card) {
    gesture.card.style.translate = "";
    gesture.card.style.opacity = "";
  }
  gesture = null;
  if (morph.active) {
    morph.p = player.classList.contains("open") ? 1 : 0;
    resetTransition();
  }
}
window.addEventListener("resize", finishTransition);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) finishTransition();
});
matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
  "change",
  finishTransition,
);
