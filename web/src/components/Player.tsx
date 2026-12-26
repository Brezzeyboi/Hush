import { Action, Cover, Copy, Icon, type Song } from "./Controls";
export interface PlayerProps {
  song: Song;
  next?: Song;
  playing: boolean;
  loading: boolean;
  liked: boolean;
  repeat: number;
  vinyl: boolean;
  shuffle: boolean;
  wave: boolean;
  volume: boolean;
  muted: boolean;
  subtitle: string;
}
function Play({
  playing,
  loading,
  style,
}: {
  playing: boolean;
  loading: boolean;
  style: string;
}) {
  return (
    <Action
      command="toggle"
      icon={loading ? "LoaderCircle" : playing ? "Pause" : "Play"}
      label={playing ? "Pause" : "Play"}
      className={"fill " + style}
    />
  );
}
export function MiniPlayer({ song, playing, loading }: PlayerProps) {
  return (
    <>
      <Action command="expand" className="grow left" label="Now playing">
        <Cover art={song.art} />
        <span className="grow">
          <b className="cut">{song.title}</b>
          <small className="cut">{song.by}</small>
          <span className="line">
            <i />
          </span>
        </span>
      </Action>
      <Play style="miniPlay" playing={playing} loading={loading} />
      <Action command="next" icon="SkipForward" label="Next" className="fill" />
    </>
  );
}
export function Player({
  song,
  next,
  subtitle,
  vinyl,
  liked,
  wave,
  shuffle,
  playing,
  loading,
  repeat,
  volume,
  muted,
}: PlayerProps) {
  return (
    <div className={"full " + (vinyl ? "vinyl" : "")}>
      <div className="bar">
        <Action
          command="closeplayer"
          icon="ChevronDown"
          label="Collapse player"
          className="collapse"
        />
        <Action command="queue" label="Open queue" className="cut">
          <b className="cut">{subtitle}</b>
          <Icon name="ChevronDown" />
        </Action>
        <Action
          command="devices"
          icon="Devices"
          label="Switch device"
          className="deviceBtn"
        />
        <Action
          command={"menu " + song.id}
          icon="Ellipsis"
          label="Track options"
        />
      </div>
      <div className="jacket">
        <div className={vinyl ? "record" : "scene"}>
          {vinyl && <div className="disc" />}
          <Cover art={song.art} />
        </div>
      </div>
      <div className="now">
        <div className="between titleRow">
          <div className="grow">
            <h1>{song.title}</h1>
            {song.local ? (
              <small className="by">On device</small>
            ) : (
              <Action command={"credits " + song.id} className="by cut">
                {song.by}
              </Action>
            )}
          </div>
          <Action
            command={"like " + song.id}
            icon="Heart"
            label={liked ? "Unlike" : "Like"}
            className={liked ? "fill" : ""}
          />
        </div>
        <div className="seek">
          {wave && <div className="wave" aria-hidden="true" />}
          <input type="range" id="seek" min={0} max={1000} aria-label="Seek" />
        </div>
        <div className="between time">
          <span id="clock" />
          <span id="dur" />
        </div>
        <div className="between controls">
          <Action
            command="shuffle"
            icon="Shuffle"
            label="Shuffle"
            className={shuffle ? "on" : "off"}
          />
          <Action
            command="prev"
            icon="SkipBack"
            label="Previous"
            className="fill"
          />
          <Play playing={playing} loading={loading} style="circle" />
          <Action
            command="next"
            icon="SkipForward"
            label="Next"
            className="fill"
          />
          <Action
            command="repeat"
            icon={repeat === 2 ? "Repeat1" : "Repeat"}
            label="Repeat"
            className={repeat ? "on" : "off"}
          />
        </div>
        <div className="playerFoot">
          <Action command="queue" className="next grow">
            {next ? (
              <>
                <Cover art={next.art} />
                <Copy title="Up next" sub={next.title + " · " + next.by} />
              </>
            ) : (
              <Copy title="Queue" sub="End of queue" />
            )}
            <Icon name="ListMusic" />
          </Action>
          {!song.local && (
            <Action
              command={"lyrics " + song.id}
              icon="Captions"
              label="Lyrics"
              className="lyricBtn"
            />
          )}
          {volume && (
            <Action
              command="volume"
              icon={muted ? "Quiet" : "Speaker"}
              label="Volume"
              className="volumeBtn"
            />
          )}
          <Action
            command="sleep"
            icon="Moon"
            label="Sleep timer"
            className="sleepBtn"
          />
        </div>
      </div>
    </div>
  );
}
export function Idle({ resume }: { resume?: string }) {
  return (
    <div className="idlePlayer">
      <div className="pressing" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <h2>Pick a song</h2>
      <Action command="search" className="pill ghost">
        Search music
      </Action>
      {resume && (
        <Action command="toggle" className="pill">
          Resume {resume}
        </Action>
      )}
    </div>
  );
}
