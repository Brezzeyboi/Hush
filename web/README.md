# Hush web player

The same React 19 player runs in the browser and the Android WebView. The repository holds editable source. A clean checkout builds with Node.js 22.12+ and npm.

## First run

From this directory, run `npm ci` and `npm run dev`. Open the URL Vite prints, usually [localhost:5173](http://localhost:5173).

| Command | What it checks |
| --- | --- |
| `npm test` | Release availability, stream selection, Jam links and native playback commands |
| `npm run build` | Strict TypeScript checks and a production build in `dist/` |
| `npm run smoke` | Chrome at 360 and 1280 pixels, using a local catalogue, a fake media element and a simulated APK response. Run after building. |
| `npm run preview` | The built player on a local Vite server |

## Follow a tap

1. [main.tsx](src/main.tsx) mounts the [app shell](src/App.tsx) and starts the player once the audio element and navigation are ready.
2. The [view adapters](src/ui.tsx) render typed React components into persistent containers. A [track button](src/components/Controls.tsx) carries its action in `data-do`. The shared controller in [app.js](src/player/app.js) dispatches the tap to the queue.
3. [sources.ts](src/media/sources.ts) ranks available streams by the listener’s quality setting. [engine.js](src/player/engine.js) chooses browser audio for local files and web effects. Supported Android streams use [AndroidStream](src/media/AndroidStream.ts).
4. Playback events update [Now Playing and the mini player](src/components/Player.tsx). The controller owns the audio clock so switching pages can leave playback running.

## Working on the code

The original development tree was unavailable. This client combines new typed components with recovered JavaScript controllers. Those controllers still share queue and session state. [Vite](vite.config.ts) loads them in dependency order as one private module. Some secondary screens, including queue editing and lyrics, still use DOM rendering. When switching to a DOM view, release the React root with `views.drop` before changing its children.

Edit styles in [src/styles](src/styles). Put only static files that need stable URLs under [public](public). Icons, fonts, notices and the web app manifest go there. The root HTML loads the TypeScript entry point. Vite bundles the client and the service worker. Generated assets and dependencies stay out of Git.

## Services

* Vite serves the UI locally. The [release check](api/android.js) and [Spotify metadata endpoint](api/spotify.js) run as Vercel functions. Use `web` as the Vercel project root. Download links appear only when the latest GitHub release contains an uploaded `Hush.apk`.
* The online Jam client uses the hosted Hush relay by default. Its server runs separately from this repository. A compatible deployment can set `VITE_JAM_ORIGIN` to an origin without a trailing slash. The client sends requests to `/api/room`. A new deploy of this repository alone does not provision the relay.
* Every `VITE_*` value and everything sent to a browser is public. Keep credentials in server-side configuration. Never put signing keys or service credentials in the client.
