import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// The recovered queue, gesture and audio controllers share one playback state.
// Link their source files in dependency order inside a private ES module. The
// browser receives no script globals except the explicit Android callbacks.
function playerRuntime(): Plugin {
  const moduleId = "virtual:hush-player";
  const order = [
    "glyphs.js",
    "app.js",
    "engine.js",
    "handoff.js",
    "feed.js",
    "motion.js",
    "listening.js",
    "sync.js",
    "studio.js",
    "connect.js",
    "rooms.js",
    "plus.js",
    "volume.js",
    "desktop.js",
  ];
  const files = order.map((file) => resolve("src/player", file));
  return {
    name: "hush-player",
    resolveId(id) {
      if (id === moduleId) return "\0" + id;
    },
    load(id) {
      if (id !== "\0" + moduleId) return;
      const parts = files.map((file) => {
        this.addWatchFile(file);
        return readFileSync(file, "utf8");
      });
      return [
        'import {glyphs,ring} from "/src/glyphs.ts";',
        'import {AndroidStream} from "/src/media/AndroidStream.ts";',
        'import {mediaURL as url,selectStreams} from "/src/media/sources.ts";',
        'import {onlineId,inviteId,randomRoomId} from "/src/jam/links.ts";',
        'import * as HushMeta from "/src/metadata.ts";',
        'import catalog from "/src/data/catalog.json";',
        'import migratedLists from "/src/data/migrate.json";',
        "export function start(ui){",
        ...parts,
        "Object.assign(window,{refreshNotificationState,refreshOutputs});",
        "}",
      ].join("\n");
    },
  };
}
export default defineConfig({
  base: "./",
  plugins: [playerRuntime()],
  build: {
    target: "es2022",
    assetsDir: "",
    rollupOptions: {
      input: {
        index: resolve("index.html"),
        sw: resolve("src/service-worker.js"),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "sw" ? "sw.js" : "[name]-[hash].js",
      },
    },
  },
});
