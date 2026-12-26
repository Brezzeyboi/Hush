// Match the queue's media-element interface without playing a second stream.
// Time comes from Android. Interpolation only animates the UI between samples.
export interface AndroidTransport {
  transport(serial: number, action: TransportAction, value: number): void;
  stream(
    serial: number, url: string, positionMs: number, title: string,
    artist: string, art: string, durationMs: number, id: string, album: string,
  ): void;
}
type TransportAction = "play" | "pause" | "seek" | "release";
interface NowPlaying {
  id: string;
  title: string;
  artist: string;
  art: string;
  album: string;
  duration: number;
  position: number;
}

export class AndroidStream {
  private generation = 0;
  private readonly bridge: () => AndroidTransport;
  private readonly current: () => NowPlaying;
  onpause?: (() => void) | null;
  level = 1;
  constructor(bridge: () => AndroidTransport, current: () => NowPlaying) {
    this.bridge = bridge;
    this.current = current;
  }
  paused = true;
  ended = false;
  seeking = false;
  readyState = 0;
  duration = 0;
  src = "";
  position = 0;
  clock = 0;
  serial = 0;
  get currentTime() {
    const offset =
      this.paused || this.seeking || !this.readyState
        ? 0
        : Math.min(0.32, Math.max(0, (performance.now() - this.clock) / 1000));
    return Math.min(this.duration || Infinity, this.position + offset);
  }
  set currentTime(t: number) {
    this.position = t;
    this.clock = performance.now();
    this.ended = false;
    this.seeking = true;
    this.send("seek", Math.round(t * 1000));
  }
  send(action: TransportAction, value = 0) {
    if (this.serial) this.bridge().transport(this.serial, action, value);
  }
  getAttribute(k: "src") {
    return this[k];
  }
  removeAttribute() {
    this.src = "";
  }
  canPlayType(type: string) {
    return document.querySelector<HTMLAudioElement>("#audio")!.canPlayType(type);
  }
  load() {
    this.send("release");
    Object.assign(this, {
      serial: 0,
      readyState: 0,
      level: 1,
      duration: 0,
      position: 0,
      seeking: false,
      ended: false,
      paused: true,
    });
  }
  async play() {
    if (this.readyState && this.serial) {
      this.send("play");
      return;
    }
    this.serial = ++this.generation;
    const t = this.current();
    this.paused = false;
    this.duration = t.duration || 0;
    this.position = t.position || 0;
    this.bridge().stream(
      this.serial,
      this.src,
      Math.round(this.position * 1000),
      t.title,
      t.artist,
      t.art,
      Math.round(this.duration * 1000),
      String(t.id),
      t.album,
    );
  }
  pause() {
    if (this.paused) return;
    this.position = this.currentTime;
    this.paused = true;
    this.send("pause");
    this.onpause?.();
  }
}
