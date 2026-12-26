export const mediaURL = (s: unknown): string =>
  typeof s === "string" &&
  /^https:\/\/([\w-]+\.)*(saavncdn\.com|jiosaavn\.com)\//i.test(s)
    ? s
    : "";

export interface StreamChoices {
  streams?: readonly string[];
  rates?: readonly number[];
}

// Prefer the closest rate under the cap, then try higher rates in order.
// Missing quality data ranks last. Library imports can contain duplicate URLs.
export function selectStreams(t: StreamChoices, quality: number) {
  // Older library entries store the rate in the CDN filename only.
  const streams = t.streams ?? [];
  const choices = streams
    .map((src, index) => ({
      src: mediaURL(src),
      rate:
        t.rates?.[index] ||
        Number(String(src).match(/_(96|160|320)\./)?.[1]) ||
        (streams.length === 3 ? [96, 160, 320][index] : 0),
    }))
    .filter((item) => item.src);
  const score = (rate: number) =>
    !rate
      ? 1000
      : rate <= quality
        ? quality - rate
        : 400 + rate - quality;
  choices.sort((a, b) => score(a.rate) - score(b.rate));
  return [...new Set(choices.map((item) => item.src))];
}
