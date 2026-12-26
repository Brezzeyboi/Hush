import assert from "node:assert/strict";
import { test } from "node:test";

test("only an uploaded APK enables the link", async () => {
  const handler = (await import("../api/android.js")).default;
  const prior = global.fetch;
  try {
    for (const [code, assets, result] of [
      [404, [], false],
      [503, [], false],
      [200, [], false],
      [200, [{ name: "Hush.apk", state: "uploaded", size: 42 }], true],
      [200, [{ name: "Hush.apk", state: "starter", size: 0 }], false],
      [200, [{ name: "source.zip", state: "uploaded", size: 42 }], false],
    ]) {
      global.fetch = async () => ({
        ok: code === 200,
        status: code,
        json: async () => ({ assets }),
      });
      const response = {
        setHeader() {},
        status() {
          return this;
        },
        json(body) {
          return body;
        },
      };
      assert.equal(
        (await handler({ method: "GET" }, response)).available,
        result,
      );
    }
  } finally {
    global.fetch = prior;
  }
});
