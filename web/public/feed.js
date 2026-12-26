"use strict";
// Catalogue data lives separately from the personal library. Only saved, queued
// or played tracks get written to the main store.
const feed = {
  chart: null,
  fresh: null,
  artists: {},
  history: [],
  loading: false,
  error: false,
  last: 0,
  slide: 0,
  turn: 0,
  decks: [],
};
const periods = ["Night", "Morning", "Afternoon", "Evening"];
const dayPart = () => Math.floor(new Date().getHours() / 6);
const dayKey = () => new Date().toDateString() + dayPart();
const seedNumber = (s) =>
  Array.from(s).reduce(
    (v, c) => Math.imul(v ^ c.charCodeAt(0), 16777619) >>> 0,
    2166136261,
  );
const uniqueSongs = (ids) => {
  const seen = new Set();
  return uniq(ids).filter((i) => {
    const t = D[i];
    if (!t?.streams?.length) return false;
    const key = shortName(t.name).toLowerCase() + " " + t.artists[0]?.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
const shortName = (s) =>
  String(s || "")
    .replace(/^song\s*:\s*/i, "")
    .replace(/\s*\(from\s.*$/i, "")
    .trim();
const compactNames = (t) =>
  t.artists
    .slice(0, 2)
    .map((a) => a.name)
    .join(", ") || names(t);
const savedContext = () =>
  st.recent.length ||
  st.artists.length ||
  st.liked.length ||
  st.albums.length ||
  st.saved.length ||
  Object.values(st.lists).some((p) => p.ids.length);
function recommendable(id) {
  return D[id]?.streams?.length && !st.excluded?.includes(id) && (st.signals?.[id] || 0) > -3;
}
function taste() {
  const scores = new Map(),
    langs = new Map();
  function add(key, n) {
    if (key && entities.artists[key])
      scores.set(key, (scores.get(key) || 0) + n);
  }
  function vote(i, n) {
    const t = D[i];
    if (!t || st.excluded?.includes(i) || (st.signals?.[i] || 0)<0) return;
    for (const a of t.artists) add(a.id, n / Math.sqrt(t.artists.length));
    if (t.language) langs.set(t.language, (langs.get(t.language) || 0) + n);
  }
  st.artists.forEach((a, i) => add(a.id, 22 / (1 + i * 0.08)));
  st.recent
    .slice(0, 35)
    .forEach((i, j) =>
      vote(
        i,
        Math.max(0, 10 / (1 + j * 0.46) + Math.min(5, Math.log2(1 + (st.plays[i] || 0))) + (st.signals?.[i] || 0) * 1.5),
      ),
    );
  st.liked.slice(0, 50).forEach((i, j) => vote(i, 9 / (1 + j * 0.12)));
  for (const p of [
    ...Object.values(st.lists),
    ...st.saved.map(collection).filter(Boolean),
  ].slice(-12)) {
    for (const i of p.ids.slice(0, 18)) vote(i, 1.3);
  }
  for (const a of st.albums.slice(-10))
    vote(
      Object.keys(D).find((i) => D[i].album?.id === a.id),
      6,
    );
  const top = (m) => Array.from(m.keys()).sort((a, b) => m.get(b) - m.get(a));
  const order = top(scores);
  const preferred = st.languages?.length ? st.languages : [st.language || top(langs)[0] || "hindi"];
  const priority = st.artists
    .filter((a) => scores.has(a.id))
    .slice(0, 2)
    .map((a) => a.id);
  return {
    scores,
    artists: uniq([...priority, ...order]),
    language: preferred[0], languages: preferred,
  };
}
// Learn from completed listens, likes and actual repeats. Compare several recent
// favourites so a single accidental tap cannot redirect the entire queue.
function listeningSeeds(nowPlaying) {
  const liked = new Set(st.liked);
  const choices = uniq([...st.recent.slice(0,32), ...st.liked.slice(0,24)])
    .filter(i=>recommendable(i) && (st.signals?.[i] || 0)>=0)
    .map((id,index)=>{
      const signal=st.signals?.[id]||0;
      const age=Math.max(0,Date.now()-(st.heardAt?.[id]||Date.now()))/86400000;
      const repeats=Math.min(3,Math.max(0,(st.plays[id]||0)-1));
      const weight=(signal*1.4+repeats+(liked.has(id)?5:0))/(1+index*.14+age/21);
      return {id,weight};
    }).filter(x=>x.weight>0).sort((a,b)=>b.weight-a.weight);
  if(nowPlaying && recommendable(nowPlaying.id)) choices.unshift({id:nowPlaying.id,weight:18});
  const seen=new Set();
  return choices.filter(x=>!seen.has(x.id) && seen.add(x.id)).slice(0,8);
}
function soundType(name) {
  return /\b(lo[ -]?fi|remix|acoustic|unplugged|instrumental|slowed|cover|live|reprise)\b/i
    .exec(name||"")?.[1].toLowerCase().replace(/[ -]/g,"") || "";
}
function closeness(song,ref) {
  const performers=song.artists.filter(a=>a.id && ref.artists.some(b=>a.id===b.id)).length;
  const era=Number(song.year) && Number(ref.year) ? Math.max(0,1-Math.abs(song.year-ref.year)/8) : 0;
  const length=song.duration && ref.duration ? Math.max(0,1-Math.abs(song.duration-ref.duration)/85) : 0;
  const version=soundType(song.name), reference=soundType(ref.name);
  return (performers?4+Math.min(2,performers-1):0) +
    (song.album?.id && song.album.id===ref.album?.id ? 3:0) +
    (song.language && song.language===ref.language ? 1.6:0) + era*1.5 + length*.65 +
    (version && version===reference?3:version && !reference?-2:0);
}
function rankTracks(ids, profile, seed, nowPlaying=null) {
  const recent = new Set(st.recent.slice(0, 20)), liked = new Set(st.liked);
  const excluded = new Set(st.excluded || []);
  const languages = profile.languages || [profile.language];
  const level = st.discovery ?? 1;
  const period = st.habits?.[dayPart()] || {};
  const primary = new Map(), album = new Map(), count = new Map();
  // Follow a listen to other tracks on that record. A short skip never seeds a radio.
  const records = new Set([...st.albums.map(a=>a.id), ...[...liked,...recent]
    .filter(id=>!excluded.has(id) && (st.signals?.[id] || 0)>=0 && (st.signals?.[id]>0 || liked.has(id)))
    .map(id=>D[id]?.album?.id)].filter(Boolean));
  const anchors=listeningSeeds(nowPlaying);
  const pool = uniqueSongs(ids.filter(recommendable)).map((id, j) => {
    const t = D[id], lang = t.language;
    const affinity = Math.max(0, ...t.artists.map(a => profile.scores.get(a.id) || 0));
    const atHour = Math.max(0,...t.artists.map(a => period[a.id] || 0));
    const fresh = !affinity && !st.plays[id] && !liked.has(id);
    const familiar = t.artists.filter(a => profile.scores.has(a.id)).length;
    const links = (records.has(t.album?.id) ? 4 : 0) + (familiar>1 ? 2 : 0);
    const affinities=anchors.map(a=>a.id===id?0:closeness(t,D[a.id]) * Math.min(1,.45+a.weight/15));
    const similarity=affinities.length ? Math.max(...affinities)*.72+
      affinities.reduce((sum,x)=>sum+x,0)*.28/affinities.length : 0;
    // A bounded tie-breaker using public catalogue counts, never private telemetry.
    const audience=Math.min(1.5, Math.log10(1+(t.audience||0))*.17);
    const score = similarity * (nowPlaying?1.55:[1.3,1,.52][level]) + audience + links * [1,.75,.25][level] + Math.log2(affinity + 1) * [4,3,1.6][level] +
      Math.log2(1+atHour)*1.75 + (st.signals?.[id] || 0) * 2 +
      (languages.includes(lang) ? 3 : -2) + (fresh ? [0,2,8][level] : 0) +
      (seedNumber(id + seed) % 355) / 100 + 2 / (1+j*.06) -
      (recent.has(id) ? 16 : 0) - Math.min(5,Math.log2(1+(st.plays[id]||0))) - (liked.has(id) ? 4 : 0);
    return {id,score,lang,a:t.artists[0]?.id,b:t.album?.id};
  });
  const ranked = [];
  // Give each requested language a turn while there are good candidates.
  // Skip penalties can still outweigh the bonus for an underplayed language.
  while (pool.length && ranked.length < 32) {
    const available = languages.filter(l => pool.some(t => t.lang===l && (st.signals?.[t.id] || 0)>-3));
    const low = Math.min(...available.map(l => count.get(l)||0));
    const last = D[ranked[ranked.length-1]];
    let winner = 0, high = -Infinity;
    pool.forEach((t,i) => {
      const turn = available.length>1 && available.includes(t.lang) && (count.get(t.lang)||0)===low;
      const score = t.score + (turn ? 20 : 0) -
        (t.a && last?.artists.some(a=>a.id===t.a) ? 11 : 0) -
        (t.b && last?.album?.id===t.b ? 12 : 0) -
        (primary.get(t.a)||0)*(3+level) - (album.get(t.b)||0)*6;
      if (score > high) {high=score; winner=i;}
    });
    const [t]=pool.splice(winner,1);
    ranked.push(t.id);
    if(t.a) primary.set(t.a,(primary.get(t.a)||0)+1);
    if(t.b) album.set(t.b,(album.get(t.b)||0)+1);
    count.set(t.lang,(count.get(t.lang)||0)+1);
  }
  return ranked;
}
function combineLists(parts,key,langs) {
  const lists=langs.map(l=>parts[l]).filter(Boolean);
  if(lists.length<2) return lists[0];
  const ids=[];
  for(let i=0; i<Math.max(...lists.map(list=>list.ids.length)); i++)
    for(const list of lists) if(list.ids[i]) ids.push(list.ids[i]);
  return {id:"blend-"+key+"-"+langs.join("-"), generated:true, remote:true,
    name:(key==="chart"?"Trending":"New music")+" · "+langs.map(l=>l[0].toUpperCase()+l.slice(1)).join(" + "),
    art:D[ids[0]]?.image || lists[0].art, ids:uniq(ids)};
}
function captureContext() {
  const t = cur(),
    o = st.origin,
    p = collection(o);
  const k = ["artists", "albums"].find((k) => o.startsWith(k));
  const x = k && entities[k][o.slice(k.length)];
  if (p && o !== "liked" && !st.lists[o] && !st.saved.includes(o)) {
    st.visited ??= {};
    st.visited[o] = { ...p, ids: p.ids.slice() };
  }
  const context = x
    ? {
        kind: k,
        id: x.id,
        name: x.name,
        image: x.image,
        sub: x.sub,
        year: x.year,
      }
    : p
      ? { kind: "mix", id: o }
      : null;
  st.contexts = [
    { song: t.id, context },
    ...(st.contexts || []).filter((v) => v.song !== t.id),
  ].slice(0, 18);
  const keep = new Set(
    st.contexts
      .map((x) => x.context?.id)
      .filter(Boolean)
      .slice(0, 6),
  );
  for (const key of Object.keys(st.visited || {}))
    if (!keep.has(key)) delete st.visited[key];
}
function historyItems() {
  let items = [],
    seen = new Set();
  const add = (key, x) => {
    if (!seen.has(key)) {
      seen.add(key);
      items.push(x);
    }
  };
  for (const i of st.recent) {
    const t = D[i];
    if (!t) continue;
    const c = st.contexts?.find((x) => x.song === i)?.context;
    add("song" + i, {
      name: shortName(t.name),
      image: t.image,
      sub: compactNames(t),
      action: "replay " + i,
    });
    if (c?.kind === "mix") {
      let p = collection(c.id);
      if (p)
        add(p.generated ? "generated" + p.name : "mix" + c.id, {
          name: p.name,
          image: p.art,
          sub: p.generated ? "Personal mix" : "Playlist",
          action: "mix " + c.id,
        });
    } else if (c) {
      entities[c.kind][c.id] ??= c;
      add(c.kind + c.id, {
        ...c,
        sub: c.kind === "albums" ? "Album" : "Artist",
        action: "detail " + c.kind + " " + c.id,
        round: c.kind === "artists",
      });
    }
    if (items.length >= 12) break;
  }
  // The album and its current track often share a jacket. Keep both actions,
  // but avoid putting the same cover side by side when other music is available.
  const covers = new Set(),
    visible = [],
    repeated = [];
  for (const item of items) {
    if (covers.has(item.image)) repeated.push(item);
    else {
      covers.add(item.image);
      visible.push(item);
    }
  }
  return visible.concat(repeated);
}
function cacheFeed() {
  const { chart, fresh, artists, last, lang } = feed;
  const needed = uniq([
    ...(chart?.ids || []),
    ...(fresh?.ids || []),
    ...Object.values(artists).flatMap((a) => a.ids),
  ]);
  const songs = Object.fromEntries(
    needed.filter((i) => D[i]).map((i) => [i, D[i]]),
  );
  try {
    localStorage.setItem(
      "hush-discovery-1",
      JSON.stringify({ songs, chart, fresh, artists, last, lang, turn:feed.turn }),
    );
  } catch {
    try {
      localStorage.removeItem("hush-discovery-1");
    } catch {}
  }
}
function restoreFeed() {
  try {
    const c = JSON.parse(localStorage.getItem("hush-discovery-1"));
    if (!c?.last || Date.now() - c.last > 7 * 86400000) return;
    Object.assign(D, c.songs);
    Object.assign(feed, {
      lang: c.lang || "hindi",
      chart: c.chart,
      fresh: c.fresh,
      artists: c.artists,
      last: c.last,
      turn: Number(c.turn)||0,
    });
  } catch {}
}
async function catalogueList(query, pattern, language="", deadline=Infinity) {
  const remaining=()=>Math.max(1,Math.min(8000,deadline-Date.now()));
  const data = await api(
    "search/playlists?query=" + encodeURIComponent(query) + "&page=1&limit=10",remaining(),
  );
  const res = data.results.filter((x) => idok(x.id) && x.image?.length);
  const matches = res.filter(x => x.name.toLowerCase().includes(language));
  const candidate = matches.find(x=>pattern.test(x.name)) || matches[0] ||
    res.find(x=>pattern.test(x.name)) || res[0];
  if (!candidate) throw Error("No matches");
  const d = await api(
    "playlists?id=" + candidate.id + "&limit=100&page=1",remaining(),
  );
  const ids = uniq(tracks(d.songs));
  if (!ids.length) throw Error("No streams");
  indexTracks();
  let p = {
    id: String(candidate.id),
    name: decode(d.name || candidate.name),
    art: entity(d).image || entity(candidate).image,
    ids,
    nextPage: d.songCount > d.songs.length ? 2 : 0,
    remote: true,
  };
  // Standalone lists can paginate immediately. Language drafts wait for the full feed.
  if(!language) M[p.id]=p;
  return p;
}
const artistCache = new Map();
async function artistPool(id, force = false) {
  const key = String(id);
  if (!force && artistCache.has(key)) return artistCache.get(key);
  const task = (async () => {
    const [songs, albums] = await Promise.allSettled([
      api("artists/" + id + "/songs?page=0&limit=20",8000),
      api(
        "artists/" +
          id +
          "/albums?page=0&limit=10&sortBy=latest&sortOrder=desc",8000,
      ),
    ]);
    const ids = uniqueSongs(tracks(songs.value?.songs || [])).filter((i) =>
      D[i].artists.some((a) => a.id === id),
    );
    const releases = (albums.value?.albums || [])
      .filter((x) => idok(x.id) && x.image?.length)
      .map(entity)
      .slice(0, 5);
    if (!ids.length && !releases.length) throw Error("Artist unavailable");
    indexTracks();
    return { ids, releases };
  })();
  artistCache.set(key, task);
  try {
    return await task;
  } catch (e) {
    artistCache.delete(key);
    throw e;
  }
}
let personaliseTimer,
  seedKey = "";
function updateTaste() {
  if (!feed.ready) return;
  clearTimeout(personaliseTimer);
  personaliseTimer = setTimeout(() => {
    if (feed.loading) { feed.tastePending=true;return; }
    const p = taste();
    buildFeed();
    repaintFeed();
    if (p.languages.join(",") !== feed.lang && !feed.loading) {
      refreshFeed();
      return;
    }
    if (seedKey !== p.artists.slice(0, 3).join(",")) {
      // Preload for the next interaction. Avoid moving the rows under a finger.
      fetchArtists(p).then(next=>{
        if(!next || feed.loading) return;
        feed.artists=next;
        cacheFeed();
      });
    }
  }, 500);
}
let artistToken = 0;
async function fetchArtists(profile, force = false) {
  const ids = profile.artists.slice(0, 3),
    token = ++artistToken;
  seedKey = ids.join(",");
  const responses = await Promise.allSettled(
    ids.map((id) => artistPool(id, force)),
  );
  if (token !== artistToken) return;
  const next = {};
  ids.forEach((id, i) => {
    const v = responses[i].value || feed.artists[id];
    if (v) next[id] = v;
  });
  return next;
}
// Search sometimes returns a much more popular playlist in another language.
// Verify each song, then fall back to direct catalogue results for that language.
async function languageList(language,key,query,pattern) {
  const deadline=Date.now()+10500;
  for (const q of [query,language+(key==="chart"?" hits":" new songs")]) {
    try {
      if(Date.now()>=deadline)break;
      const list=await catalogueList(q,pattern,language,deadline);
      const ids=list.ids.filter(id=>D[id].language===language);
      if(!ids.length) continue;
      if(ids.length===list.ids.length) return list;
      return {...list,id:"filtered-"+language+"-"+list.id,art:D[ids[0]].image,ids,nextPage:0,generated:true};
    } catch {}
  }
  const q = (key==="chart"?"popular ":"new ")+language+" songs";
  if(Date.now()>=deadline) throw Error("Catalogue timeout");
  const data=await api("search/songs?query="+encodeURIComponent(q)+"&page=1&limit=40",Math.max(1,deadline-Date.now()));
  const ids=uniqueSongs(tracks(data.results)).filter(id=>D[id].language===language);
  if(!ids.length) throw Error("No matching songs");
  indexTracks();
  return {id:"discovery-"+language+"-"+key, ids, remote:true,generated:true,
    art:D[ids[0]].image,name:language[0].toUpperCase()+language.slice(1)+(key==="chart"?" hits":" releases")};
}
async function refreshFeed(manual = false) {
  if (feed.loading) return;
  const profile = taste(),
    lang = profile.languages.join(",");
  const same = feed.lang===lang;
  if (!manual && same && feed.chart && !feed.error && Date.now()-feed.last<30*60000) {
    seedKey=profile.artists.slice(0,3).join(",");
    return;
  }
  feed.loading = true;
  feed.attempt=Date.now();
  feed.period = dayKey();
  const spinner=globalThis.document?.querySelector?.('[data-do="refreshHome"]');
  spinner?.classList.add("spinning");
  const artists=fetchArtists(profile,manual);
  let results = 0;
  const pending = profile.languages.slice();
  const parts = {chart:{}, fresh:{}};
  for(const key of ["chart","fresh"]) {
    const cached=same && feed[key];
    if(!cached) continue;
    for(const l of profile.languages) {
      const ids=cached.ids.filter(id=>D[id]?.language===l);
      if(ids.length) parts[key][l]={...cached,ids};
    }
  }
  async function receive(language,key,query,pattern) {
    try {
      const value = await languageList(language,key,query,pattern);
      if(feed.pendingLanguage) return;
      const other=key==="chart"?"fresh":"chart";
      if(parts[other][language]?.id===value.id) {
        if(key==="fresh") return;
        delete parts.fresh[language];

      }
      parts[key][language]=value;
      results++;
    } catch {}
  }
  async function worker() {
    while(pending.length && !feed.pendingLanguage) {
      const l=pending.shift();
      await Promise.allSettled([
        receive(l,"chart","top 50 "+l,/top 50|superhits/i),
        receive(l,"fresh","latest "+l,/new hits|taaza|latest|fresh/i)
      ]);
    }
  }
  const [artistResults]=await Promise.all([artists,worker(),worker()]);
  feed.loading=false;
  spinner?.classList.remove("spinning");
  if (feed.pendingLanguage) {
    feed.pendingLanguage = false;
    return refreshFeed(true);
  }
  // A single commit for both language lists and artist data, regardless of
  // completion order. Keep cached lists for a failed request in the same language.
  if(manual) feed.turn++;
  if(manual || !same) feed.slide=0;
  feed.lang=lang;
  feed.artists=artistResults || feed.artists;
  feed.chart=combineLists(parts.chart,"chart",profile.languages);
  feed.fresh=combineLists(parts.fresh,"fresh",profile.languages);
  if(feed.chart && feed.fresh?.id===feed.chart.id) feed.fresh=null;
  feed.error=!results;
  if(results) feed.last=Date.now();
  else if(!same) feed.last=0;
  seedPlayer();
  buildFeed();
  cacheFeed();
  repaintFeed();
  if(feed.tastePending){
    feed.tastePending=false;
    const current=taste();
    if(seedKey!==current.artists.slice(0,3).join(",")) fetchArtists(current).then(next=>{
      if(next && !feed.loading){ feed.artists=next;cacheFeed(); }
    });
  }
  if (manual)
    toast(
      profile.languages.every(l=>parts.chart[l] || parts.fresh[l]) && results
        ? "Home refreshed"
        : results
          ? "Some music couldn’t refresh"
          : "Couldn’t refresh. Try again shortly.",
    );
}
function seedPlayer() {
  // A catalogue refresh can offer a mix, never change the user's queue.
  document.body.classList.remove("finding");
}
function releaseList(p) {
  const records = [],
    seen = new Set();
  function push(a) {
    if (!a?.id || !a.image || seen.has(a.id)) return;
    seen.add(a.id);
    entities.albums[a.id] = a;
    records.push({ ...a, action: "detail albums " + a.id });
  }
  const artists = p.artists.filter((id) => feed.artists[id]);
  for (let i = 0; i < 4; i++) {
    for (const id of artists) {
      const a = feed.artists[id].releases[i];
      if (a) push({ ...a, sub: entities.artists[id].name });
    }
    for (const id of (feed.fresh?.ids || []).slice(i * 3, i * 3 + 3))
      push(entities.albums[D[id]?.album?.id]);
  }
  return records.slice(0, 12);
}
function buildFeed() {
  const p = taste(),
    chart = feed.chart,
    fresh = feed.fresh;
  for (const item of [chart, fresh]) {
    if (!item) continue;
    M[item.id] = item;
    if (st.saved.includes(item.id)) {
      st.remote ??= {};
      st.remote[item.id] = item;
    }
  }
  const signature = dayKey() + "-" + feed.turn;
  const live = uniq([
    ...(chart?.ids || []),
    ...(fresh?.ids || []),
    ...p.artists.flatMap((a) => feed.artists[a]?.ids || []),
  ]);
  const local = uniq([
    ...st.recent, ...st.liked, ...Object.values(st.lists).flatMap(list=>list.ids),
    ...st.artists.flatMap((a) => byArtist(a.id).map((t) => t.id)),
  ]);
  // Use the bundled catalogue only until a real feed is available.
  const starter = !live.length && typeof initial!=="undefined" && initial
    ? [...initial].filter(id=>!D[id]?.local) : [];
  const source = live.length ? uniq([...live, ...local.filter(id=>!st.recent.slice(0,20).includes(id))]) : uniq([...local,...starter]);
  const ranked = rankTracks(source, p, signature);
  const picks = [];
  function make(name, ids, image, sub) {
    if (!ids.length) return;
    const key =
      "radio-" + seedNumber(name + signature + ids.join(":")).toString(36);
    M[key] = { id: key, name, art: image, ids, remote: true, generated: true };
    picks.push({ name, image, sub, action: "mix " + key });
  }
  if (ranked.length > 2) {
    make(
      "A mix for you",
      ranked.slice(0, 22),
      D[ranked[0]].image,
      compactNames(D[ranked[0]]),
    );
    const artists = uniq([
      ...p.artists,
      ...ranked.flatMap((i) => D[i].artists.map((x) => x.id)),
    ]).filter((id) => entities.artists[id]);
    const openers = new Set();
    for (const id of artists) {
      let artist = entities.artists[id];
      const matches = uniqueSongs([
        ...ranked.filter((i) => D[i].artists.some((a) => a.id === id)),
        ...(feed.artists[id]?.ids || []).filter(recommendable),
      ]);
      if (!matches.length || (!p.artists.includes(id) && matches.length < 2))
        continue;
      const opening = matches.findIndex((i) => !openers.has(i));
      if (opening < 0) continue;
      matches.unshift(...matches.splice(opening, 1));
      openers.add(matches[0]);
      const collaborators = new Set(
        matches
          .flatMap((i) => D[i].artists.map((a) => a.id))
          .filter((a) => a !== id),
      );
      const related = ranked
        .filter((i) => !matches.includes(i))
        .sort((a, b) => {
          const weight = (i) =>
            (D[i].artists.some((a) => collaborators.has(a.id)) ? 8 : 0) +
            (D[i].language === D[matches[0]].language ? 4 : 0) +
            (seedNumber(signature + id + i) % 11);
          return weight(b) - weight(a);
        });
      const ids = uniqueSongs(
        matches
          .slice(0, 10)
          .flatMap((m, j) => [m, related[j]])
          .concat(related)
          .filter(Boolean),
      ).slice(0, 16);
      make(
        artist.name + " mix",
        ids,
        artist.image || D[ids[0]].image,
        matches.length >= 4 ? "Artist radio" : "With similar artists",
      );
      if (picks.length >= 5) break;
    }
    const unheard = ranked
      .filter((i) => !st.plays[i] && !st.recent.includes(i) && !st.liked.includes(i))
      .sort((a,b)=>Number(p.scores.has(D[a].artists[0]?.id))-Number(p.scores.has(D[b].artists[0]?.id)))
      .slice(0, 16);
    if (unheard.length > 3)
      make(
        "Fresh finds",
        unheard,
        D[unheard[0]].image,
        compactNames(D[unheard[0]]),
      );
  }
  feed.history = historyItems();
  feed.picks = picks.filter(
    (x) =>
      !feed.history.some(
        (h) => h.action.startsWith("mix ") && h.name === x.name,
      ),
  );
  if (!feed.picks.length) feed.picks = picks;
  feed.ranked = ranked;
  feed.releases = releaseList(p);
  const decks = [];
  if (st.recent.length && cur() && selected) {
    const t = cur(),
      context = st.contexts?.find((x) => x.song === t.id)?.context;
    let label = collection(st.origin)?.name || context?.name || "";
    const action = collection(st.origin)
      ? "mix " + st.origin
      : context && context.kind !== "mix"
        ? "detail " + context.kind + " " + context.id
        : "showCurrent";
    decks.push({
      name: shortName(t.name),
      sub: label || compactNames(t),
      info: !audio.paused ? "Now playing" : "Continue listening",
      action,
      id: t.id,
      play: "toggle",
    });
  }
  if(!decks.length && ranked.length && !selected) {
    const mix=picks.find(x=>x.name==="A mix for you");
    if(mix) {
      const id=mix.action.split(" ")[1];
      decks.push({name:mix.name,sub:compactNames(D[ranked[0]]),info:"Picked today",
        action:mix.action,id:ranked[0],play:"feature "+id+" 0"});
    }
  }
  for (const [list, label] of [
    [chart, "Trending now"],
    [fresh, "New releases"],
  ]) {
    if (!list) continue;
    let ix =
      (feed.turn + (list === chart ? 0 : dayPart())) %
      Math.min(list.ids.length, 6);
    if (decks.some((d) => d.id === list.ids[ix]))
      ix = (ix + 1) % list.ids.length;
    const t = D[list.ids[ix]];
    if (t && !decks.some((d) => d.id === t.id))
      decks.push({
        name: shortName(t.name),
        sub: compactNames(t),
        id: t.id,
        info: label,
        action: "mix " + list.id,
        play: "feature " + list.id + " " + ix,
      });
  }
  feed.decks = decks;
  feed.slide = Math.min(feed.slide, Math.max(0, decks.length - 1));
  buildShelves(p, ranked, live, signature);
}

// Each row owns its playback order, including when opened through See all.
function buildShelves(profile, ranked, live, signature) {
  const used = new Set([...feed.decks.map(d=>d.id), ...(feed.chart?.ids.slice(0,4)||[]), ...st.recent.slice(0,4)]);
  const rows = feed.rows = {};
  const covers = new Set([...used].map(id=>D[id]?.image).concat(feed.picks.map(pick=>pick.image)).filter(Boolean));
  const anchor = st.recent.find(id=>recommendable(id) && (st.signals?.[id] || 0)>=0 &&
    (st.signals?.[id]>0 || st.liked.includes(id)));
  function row(key,name,ids,min=3) {
    const songs = uniqueSongs(ids.filter(recommendable));
    if (songs.length < min) return;
    // Several recordings can share one album cover. Keep those in the queue,
    // but show distinct artwork first, preserving play-count order for repeats.
    const first = [], later = [];
    const visible = key==="quick" ? 9 : 6;
    for (const id of songs) {
      const image = D[id].image;
      if (key!=="repeat" && image && covers.has(image)) later.push(id);
      else {
        first.push(id);
        if (image && first.length<=visible) covers.add(image);
      }
    }
    const queue = first.concat(later).slice(0,18);
    const id = "radio-"+seedNumber(key+signature+queue.join(":")).toString(36);
    rows[key] = M[id] = {id,name,art:D[queue[0]].image,ids:queue,remote:true,generated:true};
    queue.slice(0,visible).forEach(i=>used.add(i));
  }
  const repeat = Object.keys(st.plays).filter(id=>st.plays[id]>1 && (st.signals?.[id]||0)>=0 && D[id] && !D[id].local)
    .sort((a,b)=>st.plays[b]-st.plays[a] || (st.signals?.[b]||0)-(st.signals?.[a]||0));
  row("repeat","On repeat",repeat);
  if (anchor) {
    const t = D[anchor], artists = new Set(t.artists.map(a=>a.id).filter(Boolean));
    const related = uniq([...ranked,...live]).filter(id=>D[id] && id!==anchor && !used.has(id) &&
      (D[id]?.artists.some(a=>artists.has(a.id)) || (t.album?.id && D[id]?.album?.id===t.album.id)));
    const title=shortName(t.name);
    row("because","Because you played "+title,
      related.filter(id=>shortName(D[id].name).toLowerCase()!==title.toLowerCase())
        .sort((a,b)=>closeness(D[b],t)-closeness(D[a],t)));
  }
  const quick = ranked.filter(id=>!used.has(id));
  row("quick","Quick picks",quick.length>=3 ? quick : ranked.filter(id=>id!==feed.decks[0]?.id));
  const emerging = uniq(ranked.flatMap(i=>D[i].artists.map(a=>a.id)))
    .filter(id=>entities.artists[id]?.image && !profile.scores.has(id));
  feed.suggested = emerging.slice(0,10).map(id=>({...entities.artists[id],round:true,action:"detail artists "+id}));
  if(profile.languages.length>1) {
    for(const lang of profile.languages.slice(0,4)){
      const songs = uniq([...ranked,...live]).filter(id=>!used.has(id) && D[id]?.language===lang && !st.plays[id]);
      row("lang-"+lang,lang[0].toUpperCase()+lang.slice(1)+" finds",songs,4);
    }
  }
}
function featureCard(r) {
  const active = r && cur()?.id === r.id && !audio.paused;
  // All three playback surfaces must read from the same catalogue entry.
  const art = r ? url(D[r.id]?.image) : "";
  return (
    '<div class="featureCard" role="group" aria-roledescription="slide">' +
    '<div class="horizon" data-art="' +
    esc(art) +
    '">' +
    (art
      ? '<img class="vista" src="' +
        esc(art) +
        '" alt="" draggable="false" referrerpolicy="no-referrer" onerror="this.remove()">'
      : "") +
    "</div>" +
    '<div class="featureBase">' +
    (r
      ? '<div class="between">' +
        btn(
          r.action,
          '<span class="grow"><small class="cap">' +
            esc(r.info) +
            '</small><h1 class="cut">' +
            esc(r.name) +
            '</h1><small class="cut">' +
            esc(r.sub) +
            "</small></span>",
          "grow left",
        ) +
        ic(
          active ? "toggle" : r.play,
          active ? "Pause" : "Play",
          (active ? "Pause " : "Play ") + r.name,
          "circle fill heroPlay",
        ) +
        "</div>"
      : feed.error
        ? block("refreshHome", "Retry discovery", "RefreshCw")
        : '<div class="waitLines"></div>') +
    "</div></div>"
  );
}
function feature() {
  return (
    '<div class="featureRail" role="region" aria-label="Featured music" aria-roledescription="carousel">' +
    (feed.decks.length ? feed.decks.map(featureCard).join("") : featureCard()) +
    "</div>" +
    '<div class="between topLine"><h1>Home</h1><div class="row">' +
    ic(
      "refreshHome",
      "RefreshCw",
      "Refresh Home",
      feed.loading ? "spinning" : "",
    ) +
    btn(
      "profile",
      typeof avatarMarkup==="function" ? avatarMarkup() : I("UserRound"),
      "avatar",
      "Profile and settings",
    ) +
    "</div></div>" +
    (feed.decks.length > 1
      ? '<div class="markers">' +
        feed.decks
          .map((d, i) =>
            btn(
              "slide " + i,
              "<i></i>",
              "",
              "Show " + d.info,
            ),
          )
          .join("") +
        "</div>"
      : "")
  );
}
function shelf(title, items, key) {
  if (!items.length) return "";
  return (
    head(
      title,
      key === "daily"
        ? ic(
            "welcome",
            "SlidersHorizontal",
            "Tune recommendations",
            "tuneFeed",
          )
        : "",
    ) +
    '<div class="shelf" data-row="' +
    key +
    '">' +
    items
      .map((x) =>
        btn(
          x.action,
          cover(x.image, x.round ? "round" : "") +
            '<b class="cut">' +
            esc(x.name) +
            "</b>" +
            (x.sub ? '<small class="cut">' + esc(x.sub) + "</small>" : ""),
          "card",
        ),
      )
      .join("") +
    "</div>"
  );
}
function songShelf(key, compact=false) {
  const list=feed.rows?.[key];
  if(!list) return "";
  const more=btn("mix "+list.id,"See all"+I("ChevronRight"),"moreFeed","See all · "+list.name);
  const limit=compact ? Math.min(9,Math.floor(list.ids.length/3)*3) : 6;
  const items=list.ids.slice(0,limit).map((id,i)=>{
    const song=D[id], play="feature "+list.id+" "+i;
    if(compact) return '<div class="track">'+btn(play,cover(song.image)+copy(shortName(song.name),compactNames(song)),"left grow")+
      ic("menu "+id,"Ellipsis","Options for "+song.name,"more")+'</div>';
    return btn(play,cover(song.image)+'<b class="cut">'+esc(shortName(song.name))+'</b><small class="cut">'+esc(compactNames(song))+'</small>',"card");
  });
  return head(list.name,more)+'<div class="shelf '+(compact?"pickGrid":"")+'" data-row="'+key+'">'+items.join("")+'</div>';
}
function homeSections() {
  const chart = feed.chart;
  let trend = "";
  if (chart) {
    trend =
      head(
        "Trending now",
        btn("mix " + chart.id, "See all" + I("ChevronRight"), "moreFeed"),
      ) +
      chart.ids
        .slice(0, 4)
        .map(
          (id, i) =>
            '<div class="track rank">' +
            btn(
              "feature " + chart.id + " " + i,
              '<span class="rankNo">' +
                (i + 1) +
                "</span>" +
                cover(D[id].image) +
                copy(shortName(D[id].name), compactNames(D[id])),
              "left grow",
            ) +
            ic("menu " + id, "Ellipsis", "Options for " + D[id].name, "more") +
            "</div>",
        )
        .join("");
  }
  return (
    (feed.error
      ? btn(
          "refreshHome",
          I("CloudOff") +
            (feed.chart
              ? "Showing saved results · Retry"
              : "Connect to refresh · Retry"),
          "muted offline",
        )
      : "") +
    shelf("Recently played", feed.history, "recent") +
    songShelf("quick",true) +
    shelf(
      savedContext() ? "Made for you" : "Discover mixes",
      feed.picks,
      "daily",
    ) +
    (!feed.picks.length && !feed.error
      ? '<div class="waitCards"><i></i><i></i><i></i></div>'
      : "") +
    songShelf("because") +
    (st.artists.length
      ? shelf(
          "Your artists",
          st.artists.map((a) => ({
            ...a,
            round: true,
            action: "detail artists " + a.id,
          })),
          "artists",
        )
      : shelf("Artists to explore",feed.suggested||[],"artists")) +
    songShelf("repeat") +
    trend +
    shelf("New releases", feed.releases, "latest") +
    Object.keys(feed.rows||{}).filter(key=>key.startsWith("lang-")).map(key=>songShelf(key)).join("") +
    moods() +
    btn(
      "favorites",
      I("UsersRound") +
        copy(
          st.artists.length ? "Edit favourite artists" : "Choose artists",
          "Tune your recommendations",
        ) +
        I("ChevronRight"),
      "simple tune",
    )
  );
}
function home() {
  return (
    '<div class="banner feature">' +
    feature() +
    '</div><section id="homeSections">' +
    homeSections() +
    "</section>"
  );
}
function repaintFeed() {
  if (afterReturn(repaintFeed)) return;
  if (view === "search" && !query.trim()) {
    results();
    return;
  }
  const root = $("#homeSections");
  if (view !== "home" || !root) return;
  const scroll = page.scrollTop;
  const offsets = Array.from(root.querySelectorAll(".shelf")).map((el) => [
    el.dataset.row,
    el.scrollLeft,
  ]);
  const header = page.querySelector(".feature");
  const html = feature();
  if (html !== header._last) {
    const prev = header.querySelector(".featureCard:not([aria-hidden]) .horizon");
    header.innerHTML = html;
    bindFeature(header, html);
    const next = header.querySelector(".featureCard:not([aria-hidden]) .horizon");
    if (next && prev?.dataset.art !== next.dataset.art) {
      motion(next, [{opacity: 0.25}, {opacity: 1}], 380);
      motion(next.nextElementSibling, [
        {opacity: 0.15, translate: "0 10px"}, {opacity: 1, translate: "0 0"},
      ], 405);
    }
  }
  const content = homeSections();
  if (root._last !== content) {
    const wasEmpty = !!root.querySelector(".waitCards");
    const before = root.querySelector("[data-row=daily] button")?.dataset.do;
    const previousY = root
      .querySelector("[data-row=daily]")
      ?.getBoundingClientRect().top;
    const hadRecent = !!root.querySelector("[data-row=recent]");
    root.innerHTML = content;
    root._last = content;
    for (const [name, x] of offsets) {
      const el = root.querySelector('[data-row="' + name + '"]');
      if (el) el.scrollLeft = x;
    }
    const daily = root.querySelector("[data-row=daily]");
    if (previousY < 0 && daily)
      page.scrollTop = scroll + daily.getBoundingClientRect().top - previousY;
    if (daily && before !== daily.firstElementChild?.dataset.do) {
      Array.from(daily.children)
        .slice(0, 4)
        .forEach((el, i) =>
          motion(
            el,
            [
              { opacity: 0.25, translate: "12px 0" },
              { opacity: 1, translate: "0 0" },
            ],
            435,
            48 * i,
          ),
        );
    }
    if (!hadRecent)
      motion(
        root.querySelector("[data-row=recent]"),
        [
          { opacity: 0, translate: "0 -13px" },
          { opacity: 1, translate: "0 0" },
        ],
        480,
      );
    if (!wasEmpty && previousY < 0 && daily) {window.refreshDesktop?.();return;}
  }
  page.scrollTop = scroll;
  window.refreshDesktop?.();
}
const moodTags = [
  ["Chill", "Wind"],
  ["Workout", "Zap"],
  ["Romance", "Heart"],
  ["Focus", "Orbit"],
  ["Rain", "CloudRain"],
  ["Road trip", "Route"],
];
function moods() {
  return (
    head("Explore moods") +
    '<div class="moods">' +
    moodTags
      .map(([name, icon], i) =>
        btn("mood " + i, I(icon) + "<b>" + name + "</b>", "mood"),
      )
      .join("") +
    "</div>"
  );
}
function discoverSearch() {
  return (
    head("Discover") +
    (feed.releases.length
      ? feed.releases
          .slice(0, 3)
          .map((a) => entry(a, "albums"))
          .join("")
      : feed.ranked
          .slice(0, 3)
          .map((i) =>
            btn(
              "single " + i,
              cover(D[i].image) + copy(D[i].name, names(D[i])),
              "simple",
            ),
          )
          .join(""))
  );
}
function feedAction(cmd) {
  const [a, b, c] = cmd.split(" ");
  if(a==="rowStep") {
    const row=Array.from(page.querySelectorAll(".shelf")).find(el=>el.dataset.row===b);
    if(row)row.scrollBy({left:row.clientWidth*.85*Number(c),behavior:motionOK()?"smooth":"instant"});
    return true;
  }
  if (a === "moreTracks") {
    loadPlaylistPage(b);
    return true;
  }
  if (a === "refreshHome") {
    refreshFeed(true);
    return true;
  }
  if (a === "slide") {
    changeSlide(+b);
    return true;
  }
  if (a === "mood") {
    query = moodTags[b][0];
    mode = "playlists";
    go("search", "moods");
    look();
    return true;
  }
  if (a === "feature") {
    if (cur()?.id === M[b].ids[c] && audio.src) toggle();
    else start(M[b].ids, +c, b);
    return true;
  }
  if (a === "replay") {
    if (b === cur()?.id) toggle();
    else {
      const source = st.contexts?.find((x) => x.song === b)?.context;
      const group = source?.kind === "mix" ? collection(source.id) : null;
      if (group?.ids.includes(b))
        start(group.ids, group.ids.indexOf(b), group.id);
      else start(uniq([b, ...feed.ranked, ...st.recent]), 0, "recent");
    }
    return true;
  }
  if (a === "showCurrent") {
    if (narrow()) openPlayer();
    else queue();
    return true;
  }
  return false;
}
function changeSlide(i) {
  const rail = page.querySelector(".featureRail");
  if (!rail || !feed.decks.length) return;
  const index = Math.max(0, Math.min(i, feed.decks.length - 1));
  rail.scrollTo({
    left: index * rail.clientWidth,
    behavior: motionOK() ? "smooth" : "instant",
  });
}
function startDiscovery() {
  feed.ready = true;
  feed.period = dayKey();
  document.body.classList.toggle(
    "finding",
    !st.recent.length && !feed.chart && !feed.fresh,
  );
  render();
  paint();
  launch();
  if (earlyTab) action(earlyTab);
  refreshFeed();
  window.addEventListener("online", () => refreshFeed());
  const check = () => {
    if (
      !document.hidden && Date.now()-(feed.attempt||0)>300000 &&
      (dayKey() !== feed.period || Date.now() - feed.last > 30 * 60000)
    )
      refreshFeed();
  };
  document.addEventListener("visibilitychange", check);
  setInterval(check, 300000);
}
