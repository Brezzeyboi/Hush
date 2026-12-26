import { test } from "node:test";
import assert from "node:assert/strict";
import { AndroidStream } from "../src/media/AndroidStream.ts";
import { mediaURL, selectStreams } from "../src/media/sources.ts";
import { inviteId, onlineId, randomRoomId } from "../src/jam/links.ts";

test("the Android transport uses milliseconds and never reuses a released session", async () => {
  const commands = [];
  const bridge = {
    transport: (...args) => commands.push(args),
    stream: (...args) => commands.push(args),
  };
  const item = {
    id: "demo", title: "Example", artist: "Hush", album: "Test",
    art: "", duration: 31, position: 0.375,
  };
  const audio = new AndroidStream(() => bridge, () => item);
  audio.src = "example";
  await audio.play();
  audio.currentTime = 4.25;
  audio.pause();
  audio.readyState = 4;
  await audio.play();
  audio.load();
  assert.deepEqual(commands, [
    [1, "example", 375, "Example", "Hush", "", 31000, "demo", "Test"],
    [1, "seek", 4250],
    [1, "pause", 0],
    [1, "play", 0],
    [1, "release", 0],
  ]);
  assert.equal(audio.currentTime, 0);
  await audio.play();
  assert.equal(audio.serial, 2);
});

test("stream selection respects the quality cap and falls back in order", () => {
  const [low, mid, high] = [96, 160, 320].map(
    (rate) => "https://example.saavncdn.com/demo_" + rate + ".mp4",
  );
  const streams = [high, low, mid, low, "http://localhost/file"];
  assert.deepEqual(selectStreams({ streams }, 160), [mid, low, high]);
  assert.deepEqual(selectStreams({ streams }, 320), [high, mid, low]);
  assert.deepEqual(selectStreams({}, 320), []);
  assert.equal(mediaURL("https://saavncdn.com.example.net/"), "");
});

test("Jam links share one format across Android, the web and invite text", () => {
  const id = randomRoomId();
  assert.match(id, /^[a-f0-9]{24}$/);
  for (const prefix of ["#jam=", "hush://jam/", "Join my Hush Jam · ", ""]) {
    assert.equal(inviteId(prefix + id.toUpperCase()), id);
  }
  assert.equal(inviteId("#jam=" + id + "0"), "");
  assert.equal(onlineId("local-private"), false);
  assert.equal(onlineId("constructor"), false);
  assert.equal(onlineId("song-12"), true);
});
