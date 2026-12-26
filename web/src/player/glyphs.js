function I(n) {
  const inside =
    n === "Ellipsis"
      ? [5, 12, 19]
          .map(
            (x) =>
              '<circle cx="' +
              x +
              '" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
          )
          .join("")
      : '<path d="' + (glyphs[n] || ring) + '"/>';
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" class="glyph ' +
    (n === "LoaderCircle" ? "loading" : "") +
    '" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" fill="none">' +
    inside +
    "</svg>"
  );
}
