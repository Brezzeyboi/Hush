export const onlineId = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[a-zA-Z0-9_-]{1,40}$/.test(id) &&
  !id.startsWith("local-") &&
  !(id in Object.prototype);
export function inviteId(text: unknown) {
  const match = String(text)
    .trim()
    .match(
      /(?:^|#jam=|hush:\/\/jam\/|Join my Hush Jam · )([a-f0-9]{24})(?:\s|$)/i,
    );
  return match?.[1]?.toLowerCase() || "";
}
export const randomRoomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
