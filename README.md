<p align="center">
  <img width="100%" src="art/hush.svg" alt="Hush, with a little yellow bunny listening under a sky of vinyl" />
</p>
<h3 align="center">One queue for the whole group chat.</h3>
<p align="center">A music player for Android and the web. Bring a playlist, pass a song to another screen, or let a friend pick what comes next.</p>

<p align="center">
  <a href="https://huush.vercel.app/"><img width="194" alt="Open the web player" src="art/listen.svg" /></a>
  <a href="https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk"><img width="194" alt="Download Hush for Android" src="art/android.svg" /></a>
</p>

<img src="art/heart.svg" width="100%" alt="" />

## Your first Jam

1. **Pick the opener.** Play a song from the online catalogue and open **Profile → Jam**.
2. **Send the invite.** Choose **Start online Jam** and share the link with friends. They can join in a browser without installing anything.
3. **Take turns.** Add songs to the queue, send a reaction or follow the host. The host chooses whether guests can control playback.

Anyone with the link can join. A Jam shares display names and the online queue for up to two hours. Each device loads its own stream. Local audio stays on your device.

<img src="art/moon.svg" width="100%" alt="" />

## A little room of your own

| | Try this |
| --- | --- |
| 🎧 **Tune the sound** | Choose a streaming quality, shape the equaliser or set a sleep timer for the end of the song. |
| 🍑 **Make it yours** | Switch between vinyl and immersive views. Pick Butter, Peach, Mint, Iris or Snow as your accent. |
| 🪐 **Switch screens** | Open **Switch device** to send a link with your current song and listening position. |
| 📚 **Bring your library** | Import local audio or match the credits from a public Spotify link. Matching depends on catalogue availability. |
| 🌱 **Keep a copy** | Use **Library backup** before moving devices. Exported library data doesn’t include local audio files. |

## Android

[Download the latest APK](https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk) · [Release notes and checksums](https://github.com/Brezzeyboi/Hush/releases/latest)

Android 9 or newer. The community build installs alongside earlier Hush builds and starts with its own library. Version 0.19.0 uses a disposable test signing key. **Export your library before replacing this build.** A future APK signed with a different key requires a reinstall.

Your phone decides which apps appear in its built-in music island. Hush Island is an optional floating player that requires permission to display over other apps. You can leave it off and use the standard media controls.

<img src="art/heart.svg" width="100%" alt="" />

## Make Hush yours

Start with Node.js 22.12 or later and npm.

```sh
git clone https://github.com/Brezzeyboi/Hush.git
cd Hush/web
npm ci
npm run dev
```

Visit [localhost:5173](http://localhost:5173). Try editing the welcome carousel in [Home.tsx](web/src/components/Home.tsx) or the Jam invite in [Panels.tsx](web/src/components/Panels.tsx).

| Where to look | What lives there |
| --- | --- |
| [React 19 + TypeScript](web/src/components) | Home, Search, Library, Now Playing, Profile, Settings and Jam invites |
| [Playback](web/src/media) | Stream quality selection and the Android transport |
| [Player controllers](web/src/player) | Shared JavaScript for the queue, gestures, discovery, sync and extra dialogs |
| [Android](android/README.md) | Native media controls, widgets, the optional floating player and APK build steps |

Run `npm test`, then `npm run build` for type checks and a production build. With Chrome installed, `npm run smoke` checks the built player at phone and desktop widths.

The web client was reconstructed from the deployed player and rebuilt with React. Vite writes bundles to `web/dist` at build time. [Read the web guide](web/README.md) for the project structure and local service setup.

On the [live site](https://huush.vercel.app/), find **Download for Android** in Profile, quick setup or a Jam invite. The local Vite server skips the release and Spotify functions. Online Jams use a separately hosted room service.

<img src="art/moon.svg" width="100%" alt="" />

## Credits & license

Hush uses the JioSaavn catalogue through the unofficial [Saavn API](https://saavn.sumit.co/), [LRCLIB](https://lrclib.net/) for lyrics and public Spotify metadata for matching. Hush is independent of these services. Music, artwork and external data belong to their respective owners.

[MIT](LICENSE) covers Hush’s original code and illustrations. [Nunito](web/public/OFL.txt) and [import libraries](web/public/import-notices.txt) carry their own licenses.

<p align="center"><sub>Made by <a href="https://github.com/Brezzeyboi">Brezzeyboi</a> for people who always have one more song to share.</sub></p>
