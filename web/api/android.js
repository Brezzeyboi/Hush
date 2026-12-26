// Return only an availability flag. No Jam code or visitor data is forwarded.
export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  try {
    const release = await fetch(
      "https://api.github.com/repos/Brezzeyboi/Hush/releases/latest",
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Hush-Web",
        },
        signal: AbortSignal.timeout(4500),
      },
    );
    if (release.status !== 404 && !release.ok)
      throw new Error("GitHub unavailable");
    const assets = release.ok ? (await release.json()).assets : [];
    const available = assets.some(
      (item) =>
        item.name === "Hush.apk" && item.state === "uploaded" && item.size > 0,
    );
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=3600",
    );
    return res.status(200).json({ available });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ available: false });
  }
}
