import { spotifyEmbed } from "../lib/metadata.js";
export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  const { kind, id } = req.query;
  const result = await spotifyEmbed("/spotify/" + kind + "/" + id);
  for (const [k, v] of result.headers) res.setHeader(k, v);
  res.status(result.status).end(await result.text());
}
