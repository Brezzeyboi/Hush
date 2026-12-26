import { type ReactNode, useState } from "react";
import {
  Action,
  Row,
  Copy,
  Cover,
  Portrait,
  Icon,
  type Song,
} from "./Controls";
import { Download } from "../Download";

export function Panel({
  title,
  back,
  children,
}: {
  title: string;
  back: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <div className="between section panelHeader">
        {back && <Action command="panelBack" icon="ChevronLeft" label="Back" />}
        <h2 className="grow">{title}</h2>
        <Action command="close" icon="X" label="Close" />
      </div>
      {children}
    </>
  );
}

export function Invite({ code }: { code: string }) {
  return (
    <>
      <div className="jamArt">
        <i />
        <i />
        <i />
      </div>
      <h2 className="jamHeading">Where do you want to listen?</h2>
      <p className="jamCopy">You choose when to start listening.</p>
      <a className="pill wideButton jamOpen" href={"hush://jam/" + code}>
        Open in Hush
      </a>
      <Action command={"stayWeb " + code} className="pill ghost wideButton">
        Stay on web
      </Action>
      <Download compact />
    </>
  );
}
interface ProfileProps {
  name?: string;
  photo?: string;
  bio?: string;
  pin?: Song;
  minutes: number;
  lists: number;
  likes: number;
  vinyl: boolean;
  live: boolean;
  languages: string;
  install: boolean;
}
export function Profile({
  name,
  photo,
  bio,
  pin,
  minutes,
  lists,
  likes,
  vinyl,
  live,
  languages,
  install,
}: ProfileProps) {
  const time =
    (minutes >= 60 ? Math.floor(minutes / 60) + "h " : "") +
    (minutes % 60) +
    "m";
  return (
    <>
      <div className="identity">
        <span className="portrait">
          <Portrait name={name} photo={photo} />
        </span>
        <div>
          <Copy
            title={name || "Your profile"}
            sub={bio || "Saved on this device"}
          />
        </div>
        <Action command="editname" className="editChip">
          Edit
        </Action>
      </div>
      <div className="counters">
        {[
          [time, "Listened"],
          [likes, "Likes"],
          [lists, "Playlists"],
        ].map(([n, label]) => (
          <div key={label}>
            <b>{n}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      {pin && (
        <Action command="playPin" className="pinSong">
          <Cover art={pin.art} />
          <Copy title={pin.title} sub={"Pinned · " + pin.by} />
          <Icon name="Play" />
        </Action>
      )}
      <Row
        command="jam"
        title="Jam"
        icon="UsersRound"
        detail={live ? "Live" : ""}
      />
      <Download />
      <Row
        command="appearance"
        title="Personalisation"
        icon="Palette"
        detail={vinyl ? "Vinyl" : "Immersive"}
      />
      <Row command="settings" title="Player settings" icon="Settings2" />
      <Row command="stats" title="Listening stats" icon="ChartNoAxesColumn" />
      <Row command="queue" title="Queue" icon="ListMusic" />
      <Row command="devices" title="Switch device" icon="Devices" />
      <Row command="sleep" title="Sleep timer" icon="Moon" />
      <Row
        command="welcome"
        title="Music preferences"
        icon="Languages"
        detail={languages}
      />
      <Row command="favorites" title="Choose artists" icon="UsersRound" />
      <Row command="data" title="Library and imports" icon="FolderHeart" />
      {install && (
        <Row command="install" title="Install web app" icon="Smartphone" />
      )}
      <Row command="about" title="About Hush" icon="Info" />
    </>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="preferenceGroup">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
interface SettingsProps {
  sleep: string;
  vinyl: boolean;
  autoplay: boolean;
  quality: number;
  android: boolean;
}
export function Settings(props: SettingsProps) {
  const [quality, setQuality] = useState(props.quality);
  const [autoplay, setAutoplay] = useState(props.autoplay);
  return (
    <>
      <Group title="Player">
        <Row
          command="appearance"
          title="Appearance"
          icon="Palette"
          detail={props.vinyl ? "Vinyl" : "Immersive"}
        />
        <button
          type="button"
          role="switch"
          className="simple settingSwitch"
          data-do="option autoplay"
          aria-checked={autoplay}
          onClick={() => setAutoplay(!autoplay)}
        >
          <span className="grow">Autoplay similar songs</span>
          <span aria-hidden="true" className="toggleTrack" />
        </button>
        <Row
          command="sleep"
          title="Sleep timer"
          icon="Moon"
          detail={props.sleep}
        />
      </Group>
      {props.android && (
        <Group title="Android">
          <Row
            command="notifications"
            title="Media controls & island"
            icon="Smartphone"
          />
          <Row
            command="pinPlayer"
            title="Add home screen widget"
            icon="Disc3"
          />
        </Group>
      )}
      <Group title="Sound">
        <div className="quality">
          <b>Stream quality</b>
          <div className="timeChoices" role="group" aria-label="Stream quality">
            {[96, 160, 320].map((n) => (
              <button
                type="button"
                key={n}
                data-do={"quality " + n}
                onClick={() => setQuality(n)}
                className={n === quality ? "picked" : ""}
                aria-pressed={n === quality}
              >
                {n} kbps
              </button>
            ))}
          </div>
          <small>Applies to the next song when available.</small>
        </div>
        <Row command="sound" title="Equaliser" icon="SlidersVertical" />
        <Row command="effects" title="Audio effects" icon="AudioLines" />
      </Group>
      <Group title="Library & app">
        <Row command="data" title="Library backup" icon="FolderHeart" />
        <Download />
        <Row command="about" title="About Hush" icon="Info" />
      </Group>
    </>
  );
}
