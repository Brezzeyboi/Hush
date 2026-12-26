import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = path => readFileSync(new URL("../web/" + path, import.meta.url), "utf8");
const link = "https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk";

function player(available, native = false) {
  const status = { urls: [], markup: "", enabled: false };
  const context = vm.createContext({
    window: { HushAndroid: native },
    location: { protocol: "https:", pathname: "/", hash: "#jam=" + "a".repeat(24) },
    history: { replaceState() {} },
    document: { documentElement: { classList: { add() { status.enabled = true; } } } },
    show: (_, body) => { status.markup = body; },
    btn: (_, label) => label,
    I: icon => icon,
    fetch: async url => {
      status.urls.push(url);
      return { ok: true, json: async () => ({available}) };
    }
  });
  vm.runInContext(source("public/android.js"), context);
  return { status, context };
}

test("Jam offers deep link, browser, and latest APK without sharing the invite", async () => {
  const {status,context} = player(true);
  vm.runInContext(source("public/rooms.js").split("window.offerJam=")[0] + "\nreceiveJam()", context);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(status.enabled);
  assert.deepEqual(status.urls, ["/api/android"]);
  assert.ok(status.markup.includes('href="hush://jam/' + "a".repeat(24) + '"'));
  assert.ok(status.markup.includes("Stay on web"));
  assert.ok(status.markup.includes('href="' + link + '"'));
  assert.ok(status.markup.includes('rel="noopener noreferrer"'));
  assert.ok(vm.runInContext("androidDownloadLink()", context).includes(link));
});

test("native view skips download lookup, web hides link before release", async () => {
  const native = player(true, true);
  assert.equal(vm.runInContext("androidDownloadLink()", native.context), "");
  assert.equal(native.status.urls.length, 0);
  const web = player(false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(web.status.enabled, false);
  assert.match(source("public/studio.css"), /:not\(\.androidAvailable\).*getHush.*display: none/);
});

test("only an uploaded APK enables the link", async () => {
  const handler = (await import("../web/api/android.js")).default;
  const prior = global.fetch;
  try {
    for (const [code, assets, result] of [
      [404, [], false], [503, [], false], [200, [], false],
      [200, [{ name: "Hush.apk", state: "uploaded", size: 42 }], true],
      [200, [{ name: "Hush.apk", state: "starter", size: 0 }], false],
      [200, [{ name: "source.zip", state: "uploaded", size: 42 }], false]
    ]) {
      global.fetch = async () => ({ ok: code === 200, status: code, json: async () => ({assets}) });
      const response = { setHeader(){}, status(){return this}, json(body){ return body } };
      assert.equal((await handler({method:"GET"}, response)).available, result);
    }
  } finally { global.fetch = prior; }
});
