import type { ReactNode } from "react";
import { glyphs, ring } from "../glyphs";

export type CoverArt = string | number | undefined;
export type Song = {
  id: string;
  title: string;
  by: string;
  art?: CoverArt;
  local?: boolean;
};
export type Item = {
  id?: string;
  name: string;
  sub?: string;
  image?: CoverArt;
  art?: CoverArt;
  action: string;
  round?: boolean;
};
export function Icon({ name }: { name: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={"glyph " + (name === "LoaderCircle" ? "loading" : "")}
      stroke="currentColor"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    >
      {name === "Ellipsis" ? (
        [5, 12, 19].map((x) => (
          <circle
            key={x}
            cx={x}
            cy="12"
            r="1.7"
            fill="currentColor"
            stroke="none"
          />
        ))
      ) : (
        <path d={glyphs[name] || ring} />
      )}
    </svg>
  );
}
interface ActionProps {
  command: string;
  label?: string;
  icon?: string;
  className?: string;
  children?: ReactNode;
}
export function Action({
  command,
  label,
  icon,
  className = "",
  children,
}: ActionProps) {
  return (
    <button
      type="button"
      data-do={command}
      className={className}
      aria-label={label}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
export function coverURL(art: CoverArt) {
  return typeof art === "string" &&
    /^https:\/\/([\w-]+\.)*(saavncdn\.com|jiosaavn\.com)\//i.test(art)
    ? art
    : "";
}
export function Cover({
  art,
  round,
  liked,
}: {
  art: CoverArt;
  round?: boolean;
  liked?: boolean;
}) {
  const src = coverURL(art),
    fallback = typeof art === "number" ? Math.max(0, Math.min(9, art + 1)) : 0;
  return (
    <span
      className={
        "art " +
        (src ? "remote" : "artwork" + fallback) +
        (round ? " round" : "")
      }
    >
      {src && (
        <img
          key={src}
          alt=""
          decoding="async"
          src={src}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
      {liked && (
        <span className="fav">
          <Icon name="Heart" />
        </span>
      )}
    </span>
  );
}
export function Copy({ title, sub }: { title: string; sub?: string }) {
  return (
    <span className="grow">
      <b className="cut">{title}</b>
      {sub && <small className="cut">{sub}</small>}
    </span>
  );
}
export function Head({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="between section">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
export function Row({
  command,
  title,
  icon,
  detail,
}: {
  command: string;
  title: string;
  icon: string;
  detail?: string;
}) {
  return (
    <Action command={command} icon={icon} className="simple">
      <span className="grow cut">{title}</span>
      <small>{detail}</small>
      <Icon name="ChevronRight" />
    </Action>
  );
}
export function Track({
  song,
  play,
  rank,
}: {
  song: Song;
  play: string;
  rank?: number;
}) {
  return (
    <div className={"track" + (rank ? " rank" : "")}>
      <Action command={play} className="left grow">
        {rank && <span className="rankNo">{rank}</span>}
        <Cover art={song.art} />
        <Copy title={song.title} sub={song.by} />
      </Action>
      <Action
        command={"menu " + song.id}
        icon="Ellipsis"
        label={"Options for " + song.title}
        className="more"
      />
    </div>
  );
}
export function Portrait({ name, photo }: { name?: string; photo?: string }) {
  return photo && /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(photo) ? (
    <img className="face" src={photo} alt="" />
  ) : name ? (
    Array.from(name)[0].toUpperCase()
  ) : (
    <Icon name="UserRound" />
  );
}
