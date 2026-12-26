import Papa from "papaparse";

interface Credits {
  name: string;
  uri: string;
  type: string;
  artists?: Array<{ name: string }>;
  trackList?: Credits[];
}

// Read inert JSON from the public Spotify embed, never execute embed scripts.
export function parse(html: string): Credits {
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const id of ["resource", "initial-state", "__NEXT_DATA__"]) {
    const payload = doc.querySelector("script#" + id)?.textContent?.trim();
    if (!payload) continue;
    const data =
      id === "__NEXT_DATA__"
        ? JSON.parse(payload)
        : JSON.parse(
            new TextDecoder().decode(
              Uint8Array.from(atob(payload), (c) => c.charCodeAt(0)),
            ),
          );
    const entity =
      id === "resource"
        ? data
        : id === "initial-state"
          ? data.data?.entity
          : data.props?.pageProps?.state?.data?.entity;
    if (
      entity &&
      typeof entity.uri === "string" &&
      typeof entity.name === "string"
    )
      return entity;
  }
  throw new Error("No Spotify credits in the public embed");
}

export function rows(csv: string) {
  return Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (heading) =>
      heading
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, ""),
  }).data;
}
