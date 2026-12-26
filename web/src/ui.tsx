import { type ReactNode, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { Home } from "./components/Home";
import { Library, Search } from "./components/Browse";
import {
  Player,
  MiniPlayer,
  Idle,
  type PlayerProps,
} from "./components/Player";
import { Panel, Invite, Profile, Settings } from "./components/Panels";
import { Download } from "./Download";

// Transitions measure the new layout in the same frame. Each persistent host
// owns exactly one React root until the player navigates to a detail view.
const roots = new WeakMap<Element, Root>();
function render(host: Element, node: ReactNode) {
  let root = roots.get(host);
  if (!root) {
    host.replaceChildren();
    root = createRoot(host);
    roots.set(host, root);
  }
  flushSync(() => root.render(node));
}
function drop(host: Element | null) {
  if (!host) return;
  roots.get(host)?.unmount();
  roots.delete(host);
}
export const views = {
  drop,
  home: (host: Element, p: ComponentProps<typeof Home>) =>
    render(host, <Home {...p} />),
  library: (host: Element, p: ComponentProps<typeof Library>) =>
    render(host, <Library {...p} />),
  search: (host: Element, p: ComponentProps<typeof Search>) =>
    render(host, <Search {...p} />),
  idle: (host: Element, mini: Element, resume?: string) => {
    render(mini, null);
    render(host, <Idle resume={resume} />);
  },
  now: (host: Element, mini: Element, props: PlayerProps) => {
    render(mini, <MiniPlayer {...props} />);
    render(host, <Player key={props.song.id} {...props} />);
  },
  profile: (props: ComponentProps<typeof Profile>) => <Profile {...props} />,
  settings: (props: ComponentProps<typeof Settings>) => <Settings {...props} />,
  invite: (code: string) => <Invite code={code} />,
  setupDownload: (host: Element) => render(host, <Download compact />),
  panel: (host: Element, title: string, back: boolean, content: ReactNode) =>
    render(
      host,
      <Panel title={title} back={back}>
        {content}
      </Panel>,
    ),
};
