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

## Run it locally

```sh
git clone https://github.com/Brezzeyboi/Hush.git
cd Hush
python3 -m http.server 3000 --bind 127.0.0.1 --directory web/public
```

Open [localhost:3000](http://localhost:3000). The web player uses plain JavaScript and CSS. Find the APK under **Profile → Download for Android**, in quick setup or in a Jam invite. Static hosting skips server routes such as Spotify imports and Android release detection. Online Jams connect to the hosted Hush relay. This repo contains the clients and the download and import functions. The hosted room service runs separately.

Run `node --test tests/*.test.mjs` with Node.js 22 to check the release links and Jam prompts. See [the Android build guide](android/README.md) for local APK builds.

## Credits & license

Hush uses the JioSaavn catalogue through the unofficial [Saavn API](https://saavn.sumit.co/), [LRCLIB](https://lrclib.net/) for lyrics and public Spotify metadata for matching. Hush is independent of these services. Music, artwork and external data belong to their respective owners.

[MIT](LICENSE) covers Hush’s original code and illustrations. [Nunito](web/public/OFL.txt) and [import libraries](web/public/import-notices.txt) carry their own licenses.

<p align="center"><sub>Made by <a href="https://github.com/Brezzeyboi">Brezzeyboi</a> for people who always have one more song to share.</sub></p>
