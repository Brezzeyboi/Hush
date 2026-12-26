// Exercise the production build with local catalogue data. No music provider is contacted.
import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";

const server = await preview({
  preview: { port: 4173, host: "127.0.0.1", strictPort: true },
});
const origin = "http://127.0.0.1:4173";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [360, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (err) => {
      console.error(err.stack);
      errors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().startsWith("Failed to load"))
        console.error(msg.text().slice(0, 220));
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/android")
        return route.fulfill({ json: { available: true } });
      return route.continue();
    });
    const code = "0123456789abcdef01234567";
    await page.goto(origin + "/#jam=" + code, {
      waitUntil: "domcontentloaded",
    });
    const click = (cmd) =>
      page
        .locator('[data-do="' + cmd + '"]:visible')
        .first()
        .click();
    const anchor = page.locator("#sheet .getHush a");
    await anchor.waitFor();
    assert.equal(
      await anchor.getAttribute("href"),
      "https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk",
    );
    assert.equal(
      await page.locator(".jamOpen").getAttribute("href"),
      "hush://jam/" + code,
    );
    await click("close");
    await page.locator("#homeSections").waitFor();
    await click("profile");
    await page.locator("a.getHush").waitFor();
    await page.locator('#sheet [data-do="settings"]').click();
    await click("quality 320");
    await click("option autoplay");
    await click("close");
    await click("search");
    const query = page.locator("#q");
    await query.fill("Tu Mil");
    await page.locator(".matches .track").first().waitFor();
    assert.equal(await query.inputValue(), "Tu Mil");
    await click("library");
    await click("tab Albums");
    await page.locator(".lib").waitFor();
    await click("home");
    await page.locator("#homeSections").waitFor();
    const settings = await page.evaluate(() => JSON.parse(localStorage.hush3));
    assert.equal(settings.quality, 320);
    assert.equal(settings.autoplay, true);
    assert.deepEqual(errors, []);
    console.log(
      "Passed mobile/desktop navigation, invite, download, preferences and search at " +
        width,
    );
    // Simulate the media element so a track can reach Now Playing offline.
    await page.evaluate(() => {
      const audio = document.getElementById("audio");
      let paused = true;
      Object.defineProperties(audio, {
        src: { writable: true, value: "" },
        paused: { get: () => paused },
        duration: { value: 180 },
      });
      audio.play = async () => {
        paused = false;
        audio.onplaying?.();
      };
      audio.pause = () => {
        paused = true;
        audio.onpause?.();
      };
    });
    await click("search");
    await query.fill("Tu Mil");
    await page.locator('#page .matches [data-do="song 0"]').click();
    const title = page.locator("#player .now h1");
    await title.waitFor({ state: "attached" });
    assert.match(await title.textContent(), /Tu Mil/i);
    assert.deepEqual(errors, []);
    console.log("Passed offline player selection at " + width);
    await page.close();
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
