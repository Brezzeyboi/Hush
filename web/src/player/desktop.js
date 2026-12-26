const deskMode = matchMedia("(min-width:990px)");
const sidePlayer = matchMedia("(min-width:760px)");
function refreshDesktop() {
  if (!sidePlayer.matches || !feed.ready || !M) return;
  if (deskMode.matches) {
    const account = $("#deskAccount"),
      links = $("#deskLinks");
    const profile = btn(
      "profile",
      '<span class="avatar">' +
        avatarMarkup() +
        "</span>" +
        '<b class="cut">' +
        esc(st.nickname || "Your profile") +
        "</b>",
      "deskProfile",
      "Profile and settings",
    );
    if (account._html !== profile) {
      account.innerHTML = profile;
      account._html = profile;
    }
    const link = (action, glyph, title) =>
      btn(
        action,
        I(glyph) + '<span class="cut">' + esc(title) + "</span>",
        "deskLink",
        title,
      );
    const lists = uniq([...Object.keys(st.lists), ...st.saved]).filter((id) =>
      collection(id),
    );
    const nav =
      '<div class="deskGroup">' +
      link("mix liked", "Heart", "Liked songs") +
      link("jam", "UsersRound", "Jam") +
      link("stats", "ChartNoAxesColumn", "Listening stats") +
      "</div>" +
      '<section class="deskLists"><div class="between"><b>Playlists</b>' +
      ic("create", "Plus", "New playlist") +
      "</div>" +
      (lists.length
        ? lists
            .map((id) => link("mix " + id, "ListMusic", collection(id).name))
            .join("")
        : link("imports", "Link2", "Import music")) +
      '</section><div class="deskBottom">' +
      link("appearance", "Palette", "Personalisation") +
      link("settings", "Settings2", "Player settings") +
      "</div>";
    if (links._html !== nav) {
      links.innerHTML = nav;
      links._html = nav;
    }
    for (const el of links.querySelectorAll(".deskLink"))
      el.classList.toggle(
        "current",
        view === "mix" && el.dataset.do === "mix " + param,
      );
  }
  for (const shelf of page.querySelectorAll("#homeSections .shelf")) {
    const head = shelf.previousElementSibling;
    if (!head?.classList.contains("section")) continue;
    let arrows = head.querySelector(".stepShelf");
    if (shelf.scrollWidth <= shelf.clientWidth + 2) {
      arrows?.remove();
      continue;
    }
    if (arrows) continue;
    const title = head.querySelector("h2").textContent;
    const cmd = "rowStep " + shelf.dataset.row;
    head.insertAdjacentHTML(
      "beforeend",
      '<div class="stepShelf">' +
        ic(cmd + " -1", "ChevronLeft", "Previous · " + title) +
        ic(cmd + " 1", "ChevronRight", "Next · " + title) +
        "</div>",
    );
  }
  const idle = player.querySelector(".idlePlayer");
  if (!idle || selected) return;
  const pick =
    feed.picks?.find((p) => p.name === "Fresh finds") || feed.picks?.[0];
  if (!pick) return;
  const key = pick.action.split(" ")[1],
    list = M[key];
  if (!list?.ids.length) return;
  const mark = [key, list.name, ...list.ids.slice(0, 5)].join("|");
  if (idle.dataset.pick === mark) return;
  idle.dataset.pick = mark;
  idle.innerHTML =
    '<div class="between deskHeading"><h2>' +
    esc(list.name) +
    "</h2>" +
    ic("feature " + key + " 0", "Play", "Play " + list.name, "circle fill") +
    "</div>" +
    btn(
      pick.action,
      cover(D[list.ids[0]].image),
      "deskSleeve",
      "Open " + list.name,
    ) +
    '<div class="deskTracks">' +
    list.ids
      .slice(0, 5)
      .map((id, i) =>
        btn(
          "feature " + key + " " + i,
          cover(D[id].image) +
            copy(shortName(D[id].name), compactNames(D[id])) +
            I("Play"),
          "left",
        ),
      )
      .join("") +
    "</div>";
}
window.refreshDesktop = refreshDesktop;
let deskFrame;
window.addEventListener("resize", () => {
  cancelAnimationFrame(deskFrame);
  deskFrame = requestAnimationFrame(refreshDesktop);
});
document.addEventListener("keydown", (e) => {
  if (
    !deskMode.matches ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    sheet.open ||
    e.target.closest("input,textarea,[contenteditable]")
  )
    return;
  if (e.key === "/") {
    e.preventDefault();
    action("search");
    $("#q")?.focus();
  }
});
refreshDesktop();
