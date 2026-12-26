import {
  Action,
  Copy,
  Cover,
  coverURL,
  Head,
  Icon,
  Portrait,
  Track,
  type Item,
  type Song,
} from "./Controls";

export interface Deck extends Item {
  info: string;
  play: string;
  active: boolean;
}
export interface SongList {
  id: string;
  name: string;
  songs: Song[];
}
export type Moods = [string, string][];
export interface HomeProps {
  decks: Deck[];
  loading: boolean;
  error: boolean;
  history: Item[];
  picks: Item[];
  artists: Item[];
  hasArtists: boolean;
  releases: Item[];
  personal: boolean;
  rows: Record<string, SongList>;
  chart?: SongList;
  moods: Moods;
  photo?: string;
  name?: string;
}
export function MoodGrid({ moods }: { moods: Moods }) {
  return (
    <>
      <Head title="Explore moods" />
      <div className="moods">
        {moods.map(([name, icon], i) => (
          <Action key={name} command={"mood " + i} icon={icon} className="mood">
            <b>{name}</b>
          </Action>
        ))}
      </div>
    </>
  );
}
function Featured({ decks, error, loading, photo, name }: HomeProps) {
  const slides: (Deck | null)[] = decks.length ? decks : [null];
  return (
    <div className="banner feature">
      <div
        className="featureRail"
        role="region"
        aria-label="Featured music"
        aria-roledescription="carousel"
      >
        {slides.map((slide, index) => {
          const art = coverURL(slide?.image);
          return (
            <div
              key={index}
              className="featureCard"
              role="group"
              aria-roledescription="slide"
            >
              <div className="horizon" data-art={art}>
                {art && (
                  <img
                    className="vista"
                    src={art}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                  />
                )}
              </div>
              <div className="featureBase">
                {slide ? (
                  <div className="between">
                    <Action command={slide.action} className="grow left">
                      <span className="grow">
                        <small className="cap">{slide.info}</small>
                        <h1 className="cut">{slide.name}</h1>
                        <small className="cut">{slide.sub}</small>
                      </span>
                    </Action>
                    <Action
                      command={slide.active ? "toggle" : slide.play}
                      icon={slide.active ? "Pause" : "Play"}
                      label={(slide.active ? "Pause " : "Play ") + slide.name}
                      className="circle fill heroPlay"
                    />
                  </div>
                ) : error ? (
                  <Action
                    command="refreshHome"
                    icon="RefreshCw"
                    className="simple"
                  >
                    Retry discovery
                  </Action>
                ) : (
                  <div className="waitLines" />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="between topLine">
        <h1>Home</h1>
        <div className="row">
          <Action
            command="refreshHome"
            icon="RefreshCw"
            label="Refresh Home"
            className={loading ? "spinning" : ""}
          />
          <Action
            command="profile"
            className="avatar"
            label="Profile and settings"
          >
            <Portrait photo={photo} name={name} />
          </Action>
        </div>
      </div>
      {decks.length > 1 && (
        <div className="markers">
          {decks.map((d, i) => (
            <Action key={i} command={"slide " + i} label={"Show " + d.info}>
              <i />
            </Action>
          ))}
        </div>
      )}
    </div>
  );
}
function Shelf({
  title,
  items,
  id,
}: {
  title: string;
  items: Item[];
  id: string;
}) {
  if (!items.length) return null;
  return (
    <>
      <Head title={title}>
        {id === "daily" && (
          <Action
            command="welcome"
            icon="SlidersHorizontal"
            label="Tune recommendations"
            className="tuneFeed"
          />
        )}
      </Head>
      <div className="shelf" data-row={id}>
        {items.map((item, i) => (
          <Action key={item.action + i} command={item.action} className="card">
            <Cover art={item.image} round={item.round} />
            <b className="cut">{item.name}</b>
            {item.sub && <small className="cut">{item.sub}</small>}
          </Action>
        ))}
      </div>
    </>
  );
}
function Songs({ id, list }: { id: string; list?: SongList }) {
  if (!list) return null;
  const compact = id === "quick",
    limit = compact ? Math.min(9, Math.floor(list.songs.length / 3) * 3) : 6;
  const heading = (
    <Head title={list.name}>
      <Action
        command={"mix " + list.id}
        className="moreFeed"
        label={"See all · " + list.name}
      >
        See all
        <Icon name="ChevronRight" />
      </Action>
    </Head>
  );
  if (id === "chart")
    return (
      <>
        {heading}
        {list.songs.slice(0, 4).map((song, i) => (
          <Track
            key={song.id + i}
            rank={i + 1}
            play={"feature " + list.id + " " + i}
            song={song}
          />
        ))}
      </>
    );
  return (
    <>
      {heading}
      <div className={"shelf " + (compact ? "pickGrid" : "")} data-row={id}>
        {list.songs.slice(0, limit).map((song, i) => {
          const play = "feature " + list.id + " " + i;
          return compact ? (
            <Track key={song.id + i} song={song} play={play} />
          ) : (
            <Action key={song.id + i} command={play} className="card">
              <Cover art={song.art} />
              <b className="cut">{song.title}</b>
              <small className="cut">{song.by}</small>
            </Action>
          );
        })}
      </div>
    </>
  );
}
export function Home(props: HomeProps) {
  const {
    error,
    rows,
    history,
    chart,
    picks,
    artists,
    personal,
    hasArtists,
    moods,
    releases,
  } = props;
  return (
    <>
      <Featured key={JSON.stringify(props.decks)} {...props} />
      <section id="homeSections">
        {error && (
          <Action
            command="refreshHome"
            icon="CloudOff"
            className="muted offline"
          >
            {chart
              ? "Showing saved results · Retry"
              : "Connect to refresh · Retry"}
          </Action>
        )}
        <Shelf title="Recently played" items={history} id="recent" />
        <Songs id="quick" list={rows.quick} />
        <Shelf
          title={personal ? "Made for you" : "Discover mixes"}
          items={picks}
          id="daily"
        />
        {!picks.length && !error && (
          <div className="waitCards">
            <i />
            <i />
            <i />
          </div>
        )}
        <Songs id="because" list={rows.because} />
        <Shelf
          title={hasArtists ? "Your artists" : "Artists to explore"}
          items={artists}
          id="artists"
        />
        <Songs id="repeat" list={rows.repeat} />
        <Songs id="chart" list={chart} />
        <Shelf title="New releases" items={releases} id="latest" />
        {Object.keys(rows)
          .filter((k) => k.startsWith("lang-"))
          .map((k) => (
            <Songs key={k} id={k} list={rows[k]} />
          ))}
        <MoodGrid moods={moods} />
        <Action command="favorites" icon="UsersRound" className="simple tune">
          <Copy
            title={hasArtists ? "Edit favourite artists" : "Choose artists"}
            sub="Tune your recommendations"
          />
          <Icon name="ChevronRight" />
        </Action>
      </section>
    </>
  );
}
