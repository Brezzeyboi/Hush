<p align="center">
  <img width="100%" src="art/hush.svg" alt="Hush" />
</p>

<h3 align="center">One queue for the group chat.</h3>
<p align="center">
  Play music on Android and the web.<br />
  Start a Jam and pick songs together.
</p>

<p align="center">
  <a href="https://huush.vercel.app/"><img width="194" src="art/listen.svg" alt="Open web player" /></a>
  <a href="https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk"><img width="194" src="art/android.svg" alt="Download the latest Android APK" /></a>
</p>

<p align="center">
  <a href="https://github.com/topics/music-player"><code>music-player</code></a>
  <a href="https://github.com/topics/android"><code>android</code></a>
  <a href="https://github.com/topics/jiosaavn"><code>jiosaavn</code></a>
  <a href="https://github.com/topics/react"><code>react</code></a>
  <a href="https://github.com/topics/typescript"><code>typescript</code></a>
  <a href="https://github.com/topics/vite"><code>vite</code></a>
  <a href="https://github.com/topics/pwa"><code>pwa</code></a>
</p>

<img src="art/peek.svg" width="100%" alt="" />

## Your first Jam

1. **Pick the opener.** Play a song from the online catalogue and go to **Profile → Jam**.
2. **Invite the group.** Choose **Start online Jam** and send the link. Friends can open Hush or stay in their browser.
3. **Pass the queue.** Guests can add songs and react. You decide whether they can control playback.

Anyone with the link can join. A Jam shares display names and the online queue for up to two hours. Each device loads its own stream. Local audio stays on your device.

<img src="art/listening.svg" width="100%" alt="" />

## Listening solo

| If you want to… | Try this |
| --- | --- |
| Wind down | Set the sleep timer to stop at the end of the song. |
| Find your sound | Choose a streaming quality and adjust the equaliser. |
| Change the mood | Switch between vinyl and immersive views. Choose Butter, Peach, Mint, Iris or Snow as your accent. |
| Pick up on another screen | Use **Switch device** to share the current song and your place in it. |
| Bring a playlist over | Import local audio or match tracks from a public Spotify link. Matches depend on catalogue availability. |

### Hush for Android

[Download the APK](https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk) · [Release notes and checksums](https://github.com/Brezzeyboi/Hush/releases/latest) · Android 9 or newer

On the [web player](https://huush.vercel.app/), look for **Download for Android** in Profile, quick setup or a Jam invite.

**Moving your library?** The community app installs alongside earlier Hush builds and starts with its own library. Version 0.19.0 uses a disposable test signing key. Before replacing it with a differently signed build, export a copy using **Library backup**, then uninstall and reinstall. You'll need to select local audio files again.

**Media controls.** Your phone decides which apps appear in its built-in music island. For a floating player, enable Hush Island and grant permission to display over other apps. Standard media controls work with Hush Island off.

<img src="art/stretch.svg" width="100%" alt="" />

## Build Hush

Use Node.js 22.12 or later and npm.

```sh
git clone https://github.com/Brezzeyboi/Hush.git
cd Hush/web
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). Try changing the carousel in [Home.tsx](web/src/components/Home.tsx) or the Jam invite in [Panels.tsx](web/src/components/Panels.tsx).

| Inside the repo | Where to start |
| --- | --- |
| [React 19 + TypeScript](web/src/components) | Home, Search, Library, Now Playing, Profile, Settings and Jam invites |
| [Playback](web/src/media) | Stream selection and the Android audio bridge |
| [Player controllers](web/src/player) | Shared JavaScript for the queue, gestures, discovery, sync and extra dialogs |
| [Android](android/README.md) | Media controls, widgets, the floating player and local APK builds |

Run `npm test`, then `npm run build` for type checks and a production build. With Chrome installed, `npm run smoke` checks the built player at phone and desktop widths.

The web client was reconstructed from the deployed player and rebuilt with React. Vite writes bundles to `web/dist`. The local dev server skips the release and Spotify functions. Online Jams use a separately hosted room service. See the [web guide](web/README.md) for details.

<img src="art/goodnight.svg" width="100%" alt="" />

## Credits & license

Hush uses the JioSaavn catalogue through the unofficial [Saavn API](https://saavn.sumit.co/), [LRCLIB](https://lrclib.net/) for lyrics and public Spotify metadata for matching. Hush is independent of these services. Music, artwork and external data belong to their respective owners.

[MIT](LICENSE) covers Hush’s original code and illustrations. [Nunito](web/public/OFL.txt) and [import libraries](web/public/import-notices.txt) carry their own licenses.

<p align="center"><sub>Made by <a href="https://github.com/Brezzeyboi">Brezzeyboi</a> for people who always have one more song to share.</sub></p>
