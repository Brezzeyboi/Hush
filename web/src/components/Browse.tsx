import {
  Action,
  Copy,
  Cover,
  Head,
  Icon,
  Row,
  Track,
  type Item,
  type Song,
} from "./Controls";
import { MoodGrid, type Moods } from "./Home";

function Entry({ item, options }: { item: Item; options?: boolean }) {
  return (
    <div className="track">
      <Action command={item.action} className="left grow">
        <Cover
          art={item.image || item.art}
          round={item.round}
          liked={item.id === "liked"}
        />
        <Copy title={item.name} sub={item.sub} />
        {!options && <Icon name="ChevronRight" />}
      </Action>
      {options && (
        <Action
          command={"listmenu " + item.id}
          icon="Ellipsis"
          label="Playlist options"
          className="more"
        />
      )}
    </div>
  );
}
interface LibraryProps {
  tab: string;
  canImport: boolean;
  items: Item[];
  local: Song[];
  android: boolean;
}
export function Library({
  tab,
  canImport,
  items,
  local,
  android,
}: LibraryProps) {
  const tabs = [
    "Playlists",
    "Albums",
    "Artists",
    ...(canImport ? ["On device"] : []),
  ];
  return (
    <>
      <header>
        <h1>Library</h1>
        <div className="row">
          <Action command="imports" icon="Link2" label="Import music" />
          <Action command="create" icon="Plus" label="New playlist" />
        </div>
      </header>
      <div className="tabs">
        {tabs.map((t) => (
          <Action
            key={t}
            command={"tab " + t}
            className={t === tab ? "active" : ""}
          >
            {t}
          </Action>
        ))}
      </div>
      <div className="lib">
        {tab === "On device" ? (
          <>
            <input
              type="file"
              id="audioFiles"
              accept="audio/*"
              multiple
              hidden
            />
            <Row
              command="importAudio"
              icon="FolderOpen"
              title="Add audio files"
            />
            <p className="muted">
              {android
                ? "Play these files offline."
                : "Available while Hush is open."}{" "}
              Only add music you have permission to store. Files stay on this
              device.
            </p>
            {local.map((song, i) => (
              <Track key={song.id} song={song} play={"song " + i} />
            ))}
          </>
        ) : items.length ? (
          items.map((item) => (
            <Entry
              key={item.action}
              item={item}
              options={tab === "Playlists"}
            />
          ))
        ) : (
          <>
            <div className="space">
              Your {tab === "Artists" ? "followed artists" : "saved albums"}{" "}
              will appear here.
            </div>
            <Action command="search" className="pill">
              Explore music
            </Action>
          </>
        )}
      </div>
    </>
  );
}
const categories = ["songs", "albums", "artists", "playlists"];
interface SearchProps {
  query: string;
  mode: string;
  history: string[];
  songs: Song[];
  items: Item[];
  suggestions: Item[];
  moods: Moods;
  back: boolean;
  loading: boolean;
  failed: boolean;
  more: boolean;
}
export function Search({
  query,
  mode,
  history,
  songs,
  items,
  suggestions,
  moods,
  back,
  loading,
  failed,
  more,
}: SearchProps) {
  return (
    <>
      <header>
        <h1>Search</h1>
        {back && <Action command="back" icon="ChevronLeft" label="Back" />}
      </header>
      <label className="field">
        <Icon name="Search" />
        <input
          id="q"
          type="search"
          maxLength={100}
          placeholder="Songs, artists, albums"
          autoComplete="off"
          defaultValue={query}
          aria-label="Search music"
        />
        <Action
          command="clearQuery"
          icon="X"
          label="Clear search"
          className="clearQuery"
        />
      </label>
      <div id="results" data-mode={mode}>
        {!query.trim() ? (
          <>
            {history.length ? (
              <>
                <Head title="Recent searches">
                  <Action command="clear" className="muted">
                    Clear
                  </Action>
                </Head>
                {history.slice(0, 4).map((q, i) => (
                  <div className="track" key={q}>
                    <Action
                      command={"history " + i}
                      icon="History"
                      className="left grow"
                    >
                      <Copy title={q} />
                    </Action>
                    <Action
                      command={"forget " + i}
                      icon="X"
                      label="Remove search"
                    />
                  </div>
                ))}
              </>
            ) : (
              <>
                <Head title="Discover" />
                {suggestions.map((item) => (
                  <Entry key={item.action} item={item} />
                ))}
              </>
            )}
            <MoodGrid moods={moods} />
          </>
        ) : (
          <>
            <div className="tabs">
              {categories.map((k) => (
                <Action
                  key={k}
                  command={"mode " + k}
                  className={mode === k ? "active" : ""}
                >
                  {k[0].toUpperCase() + k.slice(1)}
                </Action>
              ))}
            </div>
            <div className="matches" aria-busy={loading}>
              {failed && (
                <>
                  <p className="muted">
                    Live search unavailable. Showing local matches.
                  </p>
                  <Action command="retry" className="muted">
                    Retry
                  </Action>
                </>
              )}
              {songs.map((song, i) => (
                <Track key={song.id} song={song} play={"song " + i} />
              ))}
              {items.map((item) => (
                <Entry key={item.action} item={item} />
              ))}
              {loading ? (
                <div className="space">Searching JioSaavn…</div>
              ) : !songs.length && !items.length ? (
                <div className="space">No matches. Try another spelling.</div>
              ) : more && !failed ? (
                <Action command="more" className="pill ghost">
                  Load more
                </Action>
              ) : null}
            </div>
          </>
        )}
      </div>
    </>
  );
}
