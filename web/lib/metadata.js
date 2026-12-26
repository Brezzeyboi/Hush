export async function spotifyEmbed(path) {
  const fail = () => new Response("Metadata unavailable", { status: 502 });
  if (!/^\/spotify\/(track|album|playlist)\/[a-zA-Z0-9]{22}$/.test(path))
    return new Response(null, { status: 400 });
  try {
    const response = await fetch(
      "https://open.spotify.com/embed/" + path.slice(9),
      {
        headers: { Accept: "text/html" },
        redirect: "error",
        signal: AbortSignal.timeout(12500),
      },
    );
    if (
      !response.ok ||
      !response.body ||
      Number(response.headers.get("Content-Length")) > 3000000
    )
      return fail();
    const reader = response.body.getReader(),
      parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > 3000000) {
        await reader.cancel();
        return fail();
      }
      parts.push(value);
    }
    return new Response(new Blob(parts), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return fail();
  }
}
