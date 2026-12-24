// SpoTV: a couch-sized face for Spotify. lie down, i'll do the work.
//
// how it hangs together:
//   api      asks Spotify for stuff and flattens the answers into simple items
//   nav      decides where focus goes when you push a direction
//   input    turns keys, remotes and controllers into the same few actions
//   views    draw things
//
// Spotify's own UI keeps running (hidden) underneath, F9 swaps between them.

(function spotv() {
  const S = window.Spicetify;
  // Spicetify fills itself in bit by bit, so hang around until it's ready for us
  if (!(document.body && S?.Player?.origin && S?.Platform?.LibraryAPI && S?.Platform?.PlaylistAPI && S?.GraphQL)) {
    setTimeout(spotv, 150);
    return;
  }
  if (document.getElementById("spotv")) return;

  // ------------------------------------------------------------------ helpers

  const LIKED = "spotify:collection:tracks";
  const LIKED_CARD = { uri: LIKED, type: "liked", name: "Liked Songs", sub: "Playlist" };
  const PAGE = 50;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const uriType = (uri) => (uri === LIKED || /:collection$/.test(uri) ? "liked" : String(uri).split(":")[1]);
  const time = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
  };

  // h("div.a.b", { props }, ...children). strings become text nodes, never HTML
  function h(spec, props, ...kids) {
    const [tag, ...cls] = spec.split(".");
    const el = document.createElement(tag || "div");
    if (cls.length) el.className = cls.join(" ");
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "style") el.style.cssText = v;
      else if (k.startsWith("aria-") || k === "role") el.setAttribute(k, v);
      else el[k] = v;
    }
    el.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
    return el;
  }

  // a thing you can land on. on = { select, menu, nav(dir) -> true if it handled the push }
  function focusable(spec, on, ...kids) {
    const el = h(spec, { tabIndex: -1, type: "button" }, ...kids);
    el.classList.add("f");
    el._on = on;
    return el;
  }

  const ICONS = {
    home: "M12 3 3 10.5V21h6.5v-6h5v6H21V10.5z",
    search: "M10.5 3a7.5 7.5 0 1 0 4.55 13.46L20.6 22 22 20.6l-5.54-5.55A7.5 7.5 0 0 0 10.5 3zm0 2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z",
    library: "M3 3h2.5v18H3zm5 0h2.5v18H8zm5.2.7 2.4-.7 5.2 17.3-2.4.7z",
    settings: "M3 6h9v2H3zm15 0h3v2h-3zM14 4h2v6h-2zM3 16h3v2H3zm9 0h9v2h-9zM8 14h2v6H8z",
    play: "M6 3.5v17L21 12z",
    pause: "M6 4h4v16H6zm8 0h4v16h-4z",
    next: "M5 4v16l11-8zm12 0h3v16h-3z",
    prev: "M19 4v16L8 12zM4 4h3v16H4z",
    shuffle: "M16 4h5v5h-2V7.4l-4.6 4.6-1.4-1.4L17.6 6H16zM3 6h4.2l11 11H19v-2h2v5h-5v-2h.8L6.4 8H3zm0 10h3.4l3-3 1.4 1.4L7.2 18H3z",
    repeat: "M7 5h10a4 4 0 0 1 4 4v3h-2V9a2 2 0 0 0-2-2H7v2.5L3 6l4-3.5zm10 14H7a4 4 0 0 1-4-4v-3h2v3a2 2 0 0 0 2 2h10v-2.5l4 3.5-4 3.5z",
    heart: "M12 21 4.2 13a5.3 5.3 0 0 1 0-7.5 5.2 5.2 0 0 1 7.4 0l.4.4.4-.4a5.2 5.2 0 0 1 7.4 0 5.3 5.3 0 0 1 0 7.5z",
    heartOff: "M12 21 4.2 13a5.3 5.3 0 0 1 0-7.5 5.2 5.2 0 0 1 7.4 0l.4.4.4-.4a5.2 5.2 0 0 1 7.4 0 5.3 5.3 0 0 1 0 7.5zm0-2.9 6.4-6.5a3.3 3.3 0 0 0 0-4.7 3.2 3.2 0 0 0-4.6 0L12 8.7l-1.8-1.8a3.2 3.2 0 0 0-4.6 0 3.3 3.3 0 0 0 0 4.7z",
    lyrics: "M4 3h16v14h-8l-5 4v-4H4zm3 4v2h10V7zm0 4v2h7v-2z",
    queue: "M3 5h18v2H3zm0 6h18v2H3zm0 6h11v2H3z",
    volDown: "M3 9v6h4l6 5V4L7 9zm12 2h7v2h-7z",
    volUp: "M3 9v6h4l6 5V4L7 9zm12 2h2.5V8.5h2V11H22v2h-2.5v2.5h-2V13H15z",
    more: "M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
    music: "M9 4v11.2A3.5 3.5 0 1 0 11 18V8h8v5.2a3.5 3.5 0 1 0 2 2.8V4z",
    person: "M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z",
    folder: "M3 5h7l2 2.5h9V19H3z",
    album: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
    exit: "M4 4h9v2H6v12h7v2H4zm12 3.5L20.5 12 16 16.5l-1.4-1.4 2.1-2.1H10v-2h6.7l-2.1-2.1z",
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", ICONS[name]);
    svg.append(p);
    return svg;
  }

  // ----------------------------------------------------------------- settings

  const DEFAULTS = {
    autostart: true,
    controller: true,
    confirm: "bottom",
    labels: "auto",
    overscan: 3,
    clock24: true,
    effects: true,
    ambient: 5,
    fullscreen: false,
  };
  const cfg = { ...DEFAULTS };
  try {
    Object.assign(cfg, JSON.parse(localStorage.getItem("spotv:settings") || "{}"));
  } catch {
    // somebody scribbled in our settings. defaults it is
  }
  function setCfg(key, value) {
    cfg[key] = value;
    localStorage.setItem("spotv:settings", JSON.stringify(cfg));
    applyCfg();
  }
  function applyCfg() {
    root.style.setProperty("--sv-overscan", cfg.overscan);
    root.classList.toggle("sv-plain", !cfg.effects);
    drawHints();
    drawClock();
    if (cfg.controller) startPad();
  }

  // ---------------------------------------------------------------------- api

  function imageUrl(images) {
    const list = (images || []).filter((i) => i?.url);
    if (!list.length) return "";
    // smallest one that still looks crisp at couch distance
    const sized = list.filter((i) => i.width >= 300).sort((a, b) => a.width - b.width)[0];
    const pick = sized || list.find((i) => i.label === "large") || list.find((i) => i.label === "standard") || list[0];
    return pick.url
      .replace(/^spotify:image:/, "https://i.scdn.co/image/")
      .replace(/^spotify:mosaic:(.+)$/, (_, ids) => `https://mosaic.scdn.co/300/${ids.replaceAll(":", "")}`);
  }
  const names = (artists) => (artists || []).map((a) => a?.profile?.name ?? a?.name).filter(Boolean).join(", ");
  const LABEL = { playlist: "Playlist", album: "Album", artist: "Artist", show: "Podcast", episode: "Episode", track: "Song", folder: "Folder", liked: "Playlist" };

  // GraphQL entity (wrapped or not) -> { uri, type, name, sub, img }
  function fromGraph(raw) {
    const d = raw?.item?.data ?? raw?.content?.data ?? raw?.itemV2?.data ?? raw?.data ?? raw;
    if (!d?.uri) return null;
    const type = uriType(d.uri);
    const base = { uri: d.uri, type, name: d.name ?? d.profile?.name ?? "" };
    if (!base.name) return null;
    switch (d.__typename) {
      case "Artist":
        return { ...base, sub: LABEL.artist, img: imageUrl(d.visuals?.avatarImage?.sources) };
      case "Album":
        return { ...base, sub: names(d.artists?.items) || String(d.date?.year ?? LABEL.album), img: imageUrl(d.coverArt?.sources) };
      case "Playlist":
        return { ...base, sub: d.ownerV2?.data?.name || LABEL.playlist, img: imageUrl(d.images?.items?.[0]?.sources) };
      case "Podcast":
        return { ...base, sub: d.publisher?.name || LABEL.show, img: imageUrl(d.coverArt?.sources) };
      case "Episode":
        return {
          ...base,
          sub: d.podcastV2?.data?.name || LABEL.episode,
          img: imageUrl(d.coverArt?.sources),
          ms: d.duration?.totalMilliseconds,
        };
      case "Track":
        return {
          ...base,
          sub: names(d.artists?.items),
          img: imageUrl(d.albumOfTrack?.coverArt?.sources),
          ms: (d.duration ?? d.trackDuration)?.totalMilliseconds,
          album: d.albumOfTrack?.uri,
          artist: d.artists?.items?.[0]?.uri,
          dead: d.playability?.playable === false,
        };
      default:
        return null;
    }
  }

  // items from LibraryAPI / PlaylistAPI / ShowAPI / the queue -> same shape
  function fromPlatform(d) {
    if (!d?.uri || !d.name) return null;
    // some accounts have Liked Songs as a playlist in disguise
    const liked = d.uri === S.Platform.LibraryAPI._likedSongsUri;
    const type = d.type === "folder" ? "folder" : liked ? "liked" : uriType(d.uri);
    if (!(type in LABEL)) return null;
    return {
      uri: liked ? LIKED : d.uri,
      uid: d.uid || undefined,
      type,
      name: d.name,
      sub: names(d.artists) || d.owner?.name || d.show?.name || d.publisher || LABEL[type],
      img: imageUrl(d.images?.length ? d.images : d.album?.images ?? d.show?.images),
      ms: d.duration?.milliseconds,
      album: d.album?.uri,
      artist: d.artists?.[0]?.uri,
      dead: d.isPlayable === false,
      raw: d,
    };
  }
  const tidy = (list, fn) => (list || []).map(fn).filter(Boolean);

  // The search query only registers once Spotify opens its own search page, so keep a copy
  // of its id (from client 1.2.96) for when that hasn't happened.
  const KNOWN = { searchDesktop: "db61238974d27839a136c9dc02bfdbe3fab7635f21cf85976ebff9a1ee281345" };
  async function gql(name, variables) {
    const def = S.GraphQL.Definitions?.[name] ?? (KNOWN[name] && { name, operation: "query", sha256Hash: KNOWN[name], value: null });
    if (!def) throw new Error(`Spotify has no "${name}" query in this version`);
    const res = await S.GraphQL.Request(def, variables);
    if (!res?.data) throw new Error(res?.errors?.[0]?.message || `"${name}" came back empty`);
    return res.data;
  }

  const api = {
    async home() {
      const data = await gql("home", {
        homeEndUserIntegration: "INTEGRATION_DESKTOP",
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        sp_t: "",
        facet: "",
        sectionItemsLimit: 12,
        includeEpisodeContentRatingsV2: false,
      });
      return (data.home?.sectionContainer?.sections?.items ?? [])
        .map((s) => ({
          title: s.data?.title?.transformedLabel || s.data?.title?.text || "Picked for you",
          items: tidy(s.sectionItems?.items, fromGraph),
        }))
        .filter((s) => s.items.length);
    },
    // filter ids come from Spotify's own library enum
    async library({ filter, folder, offset = 0, limit = PAGE }) {
      const ids = { album: "0", artist: "1", playlist: "2", show: "3" };
      const res = await S.Platform.LibraryAPI.getContents({
        filters: filter && !folder ? [ids[filter]] : [],
        folderUri: folder,
        sortOrder: "6", // recently played or added
        offset,
        limit,
      });
      const items = tidy(res.items, fromPlatform);
      return { items, seen: offset + res.items.length, total: res.totalLength ?? res.unfilteredTotalLength ?? 0, count: res.items.length };
    },
    async search(term) {
      const { searchV2: r } = await gql("searchDesktop", {
        searchTerm: term,
        offset: 0,
        limit: 20,
        numberOfTopResults: 5,
        includeAudiobooks: false,
        includeArtistHasConcertsField: false,
        includePreReleases: false,
        includeAlbumPreReleases: false,
        includeAuthors: false,
        includeEpisodeContentRatingsV2: false,
        isPrefix: null,
        sectionFilters: ["GENERIC"],
      });
      return {
        tracks: tidy(r?.tracksV2?.items, fromGraph),
        artists: tidy(r?.artists?.items, fromGraph),
        albums: tidy(r?.albumsV2?.items, fromGraph),
        playlists: tidy(r?.playlists?.items, fromGraph),
        podcasts: tidy(r?.podcasts?.items, fromGraph),
      };
    },
    async artist(uri) {
      const { artistUnion: a } = await gql("queryArtistOverview", { uri, locale: locale(), preReleaseV2: false });
      if (a?.__typename !== "Artist") throw new Error("artist not available");
      const releases = (g) => tidy((g?.items ?? []).map((i) => i.releases?.items?.[0] ?? i), (d) => fromGraph({ __typename: "Album", ...d }));
      return {
        name: a.profile.name,
        img: imageUrl(a.visuals?.avatarImage?.sources),
        listeners: a.stats?.monthlyListeners,
        tracks: tidy(a.discography?.topTracks?.items, (i) => fromGraph({ __typename: "Track", ...i.track })),
        popular: releases(a.discography?.popularReleasesAlbums),
        albums: releases(a.discography?.albums),
        singles: releases(a.discography?.singles),
        related: tidy(a.relatedContent?.relatedArtists?.items, (d) => fromGraph({ __typename: "Artist", ...d })),
      };
    },
    // header info for anything with a tracklist
    async meta(uri) {
      const type = uriType(uri);
      if (type === "liked") return { name: "Liked Songs", sub: "every song you've ever had a crush on", liked: true };
      if (type === "album") {
        const { albumUnion: a } = await gql("getAlbum", { uri, locale: locale(), offset: 0, limit: PAGE });
        if (a?.__typename !== "Album") throw new Error("album not available");
        const sub = [names(a.artists?.items), String(a.date?.isoString ?? "").slice(0, 4)].filter(Boolean).join(", ");
        return { name: a.name, sub, img: imageUrl(a.coverArt?.sources), artist: a.artists?.items?.[0]?.uri };
      }
      const m = await (type === "show" ? S.Platform.ShowAPI : S.Platform.PlaylistAPI).getMetadata(uri);
      return { name: m.name, sub: m.owner?.name ?? m.publisher ?? "", img: imageUrl(m.images) };
    },
    async tracks(uri, offset) {
      const type = uriType(uri);
      if (type === "album") {
        const { albumUnion: a } = await gql("getAlbum", { uri, locale: locale(), offset, limit: PAGE });
        const raw = a?.tracksV2?.items ?? [];
        const extra = { img: "", album: uri };
        const items = raw.map((i) => {
          const t = fromGraph({ __typename: "Track", ...i.track });
          return t && { ...t, ...extra, uid: i.uid };
        });
        return { items: items.filter(Boolean), count: raw.length, total: a?.tracksV2?.totalCount ?? 0 };
      }
      const q = { offset, limit: PAGE };
      let res;
      if (type === "liked") res = await S.Platform.LibraryAPI.getTracks(q);
      else if (type === "show") res = await S.Platform.ShowAPI.getContents(uri, q);
      else res = await S.Platform.PlaylistAPI.getContents(uri, q);
      return { items: tidy(res.items, fromPlatform), count: res.items.length, total: res.totalLength ?? 0 };
    },
    async lyrics(uri) {
      const id = uri.split(":")[2];
      const url = `https://spclient.wg.spotify.com/color-lyrics/v2/track/${id}?format=json&vocalRemoval=false&market=from_token`;
      const { lyrics } = (await S.CosmosAsync.get(url)) ?? {};
      if (!lyrics?.lines?.length) return null;
      return {
        synced: lyrics.syncType === "LINE_SYNCED",
        lines: lyrics.lines.map((l) => ({ at: Number(l.startTimeMs), text: l.words || "♪" })),
      };
    },
    // Library wants "is it saved", the answer is a list
    async saved(uri) {
      if (uriType(uri) === "playlist" && S.Platform.RootlistAPI?.contains) return !!(await S.Platform.RootlistAPI.contains([uri]))[0];
      return !!(await S.Platform.LibraryAPI.contains(uri))[0];
    },
    async save(uri, on) {
      if (uriType(uri) === "playlist") {
        const R = S.Platform.RootlistAPI;
        await (on ? R.add([uri], { before: "start" }) : R.remove([{ uri }]));
        // Spotify keeps quiet when this fails, so go and look
        for (let i = 0; (await this.saved(uri)) !== on; i++) {
          if (i === 5) throw new Error(`playlist was not ${on ? "saved" : "removed"}`);
          await new Promise((r) => setTimeout(r, 300));
        }
      } else await S.Platform.LibraryAPI[on ? "add" : "remove"]({ uris: [uri] });
    },
  };
  const locale = () => S.Locale?.getUrlLocale?.() ?? "";

  // ------------------------------------------------------------------- player

  const player = {
    get state() {
      return S.Player.origin._state ?? {};
    },
    get item() {
      const i = this.state.item ?? S.Player.data?.item;
      if (!i?.uri) return null;
      const n = fromPlatform(i);
      if (n) return n;
      const m = i.metadata ?? {}; // ads and other weirdos
      return { uri: i.uri, type: uriType(i.uri), name: i.name || m.title || "Something mysterious", sub: m.artist_name || m.advertiser || "", img: imageUrl(i.images) };
    },
    get playing() {
      return !!this.item && !this.state.isPaused;
    },
    get length() {
      return this.state.duration || 0;
    },
    get position() {
      const s = this.state;
      const run = s.isPaused || s.isBuffering ? 0 : (Date.now() - (s.timestamp || Date.now())) * (s.speed || 1);
      return clamp((s.positionAsOfTimestamp || 0) + run, 0, this.length || Infinity);
    },
    toggle() {
      if (this.item) S.Player.togglePlay();
      else toast("Nothing queued up yet. Pick something first");
    },
    seekBy(ms) {
      if (this.item && this.length) S.Player.seek(Math.round(clamp(this.position + ms, 0, this.length - 500)));
    },
    async volume(step) {
      const v = clamp((S.Player.getVolume() ?? 0) + step, 0, 1);
      S.Player.setVolume(v);
      toast(`Volume ${Math.round(v * 100)}%`);
    },
    async play(context, track) {
      const user = S.Platform.LibraryAPI._currentUsername;
      const uri = context === LIKED && user ? `spotify:user:${user}:collection` : context;
      const skipTo = track && { uri: track.uri, ...(track.uid && { uid: track.uid }) };
      await guard(() => S.Player.playUri(uri, {}, skipTo ? { skipTo } : {}));
    },
    async shuffle(context) {
      await guard(async () => {
        await S.Player.origin.setShuffle(true);
        await this.play(context);
      });
    },
    async enqueue(item) {
      await guard(async () => {
        let uris = [{ uri: item.uri }];
        if (item.type !== "track" && item.type !== "episode") uris = (await api.tracks(item.uri, 0)).items.map(({ uri }) => ({ uri }));
        await S.Player.origin.addToQueue(uris);
        toast(uris.length > 1 ? `${uris.length} songs added to the queue` : "Added to the queue");
      });
    },
  };

  async function guard(fn) {
    try {
      return await fn();
    } catch (e) {
      console.error("[SpoTV]", e);
      toast("Spotify said no to that one");
    }
  }

  // --------------------------------------------------------------------- shell

  const root = h("div", { id: "spotv" });
  const wash = h("canvas.sv-wash", { width: 32, height: 18 });
  const viewBox = h("div.sv-views");
  const clock = h("div.sv-clock");
  const TABS = [
    ["home", "Home"],
    ["search", "Search"],
    ["library", "Library"],
    ["settings", "Settings"],
  ];
  const tabEls = Object.fromEntries(TABS.map(([id, label]) => [id, focusable("button.sv-tab", { select: () => openTab(id, true) }, icon(id), label)]));
  const top = h("div.sv-top", {}, h("div", { style: "display:contents" }, Object.values(tabEls)), clock);
  group(top, "mem");

  const miniArt = h("div.sv-art");
  const miniT = h("div.t.sv-clip");
  const miniS = h("div.s.sv-clip");
  const miniFill = h("div.sv-fill");
  const hints = h("div.sv-hints");
  const now = focusable("button.sv-now", { select: () => openPlayer(), menu: () => player.item && openMenu(player.item) }, miniArt, h("div", {}, miniT, miniS));
  const mini = h("div.sv-mini", {}, h("div.sv-line", {}, miniFill), now, hints);
  group(mini);

  const toastEl = h("div.sv-toast", { role: "status" });
  const base = h("div.sv-base", {}, viewBox, top, mini);
  root.append(wash, base, toastEl);

  let toastTimer;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  function fillArt(el, item) {
    const kind = item?.type;
    el.classList.toggle("round", kind === "artist");
    el.classList.toggle("liked", kind === "liked");
    const fallback = icon({ liked: "heart", artist: "person", folder: "folder", album: "album" }[kind] ?? "music");
    el.replaceChildren(fallback);
    if (item?.img && kind !== "liked") el.append(h("img", { src: item.img, alt: "", loading: "lazy", decoding: "async", onerror: (e) => e.target.remove() }));
    return el;
  }

  // squash the cover to 32x18, let the GPU stretch it back out. instant mood lighting
  let washSrc;
  function paintWash(img) {
    if (washSrc === img) return;
    washSrc = img;
    const targets = [...root.querySelectorAll("canvas.sv-wash")];
    const clear = () => targets.forEach((c) => c.getContext("2d").clearRect(0, 0, 32, 18));
    if (!img || !cfg.effects) return clear();
    const pic = new Image();
    pic.onload = () => {
      if (washSrc !== img) return;
      clear();
      for (const c of targets) {
        const ctx = c.getContext("2d");
        ctx.filter = "blur(3px) saturate(1.3)";
        ctx.drawImage(pic, -4, -11, 40, 40);
      }
    };
    pic.src = img;
  }

  const drawClock = () => (clock.textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: !cfg.clock24 }).toUpperCase());

  const HINTS = {
    remote: { ok: "OK", back: "↩", song: "0" }, // most TV remotes have no menu key, rows have a ... button instead
    playstation: { ok: "✕", back: "○", menu: "□", song: "△" },
    xbox: { ok: "A", back: "B", menu: "X", song: "Y" },
    nintendo: { ok: "B", back: "A", menu: "Y", song: "X" },
  };
  let holding = "remote"; // what you used last, for automatic labels
  function drawHints() {
    const g = HINTS[cfg.labels === "auto" ? holding : cfg.labels];
    hints.hidden = !g;
    if (!g) return;
    const swap = g !== HINTS.remote && cfg.confirm === "right";
    const list = [
      [g.song, "Show current song"],
      [g.menu, "Options"],
      [swap ? g.back : g.ok, "Select"],
      [swap ? g.ok : g.back, "Back"],
    ];
    hints.replaceChildren(...list.filter(([k]) => k).map(([k, text]) => h("span", {}, h("kbd", {}, k), text)));
  }
  function nowHolding(kind) {
    if (holding === kind) return;
    holding = kind;
    drawHints();
  }

  // Slip out the back, music keeps playing. Window states are Spotify's own numbers:
  // 1 normal, 2 maximized, 3 minimized, 4 hidden (like minimized, but not in the taskbar).
  //
  // Coming back through the taskbar gives us focus, but Spotify keeps thinking it's hidden and
  // paints nothing: one big black window. No event tells us, so we watch for "hidden but focused"
  // and nudge it. Only then! Nudging a window that's already visible makes it lose track of
  // focus, and the controller goes dead.
  const windowApi = () => S.Platform.FocusMainWindowAPI._windowStateClient;
  let ticker = null;
  let away = null; // { left } while minimized
  let normalState = 1;

  function minimize() {
    padHeld = { stale: true };
    return guard(async () => {
      const set = (state) => windowApi().setWindowState({ state });
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const { state } = await windowApi().getWindowState({});
      away = { left: false };
      watchReturn();
      if (innerWidth >= screen.width && innerHeight >= screen.height) {
        // Never minimize something fullscreen: it can come back black, and Spotify gives us no
        // reliable sign when that happens. A hidden window only comes back by opening Spotify
        // again, and then Spotify wakes itself up properly.
        await set(4);
      } else {
        if (state === 3) {
          // came back earlier and still says "minimized", so it would ignore a new minimize
          await set(normalState);
          await wait(150);
        } else if (state) normalState = state;
        await set(3);
      }
      await wait(700);
      if (away && !away.left && !document.hidden) await set(4); // ignored us? then just hide
    });
  }
  function checkReturn() {
    if (!away) return;
    if (!document.hidden) {
      if (away.left) away = null;
    } else if (!document.hasFocus()) away.left = true;
    else if (away.left) {
      away = null;
      guard(() => windowApi().focusWindow({}));
    }
  }
  function watchReturn() {
    if (ticker) return;
    ticker = true;
    try {
      // timers in a hidden page get slowed down to a crawl, timers in a worker don't
      const code = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 250)"], { type: "text/javascript" }));
      const worker = new Worker(code);
      worker.onmessage = checkReturn;
      worker.onerror = () => setInterval(checkReturn, 250);
    } catch {
      setInterval(checkReturn, 250);
    }
  }

  // the real exit. closing properly also makes Chromium let go of your controller
  async function quit() {
    await guard(() => S.Platform.LifecycleAPI.shutdown());
  }

  // ----------------------------------------------------------------------- nav
  // Focusables live in groups. Pushing a direction tries the current group first,
  // then the closest group that way. "mem" groups remember where you left off.

  function group(el, mode = "") {
    el.dataset.nav = mode;
    return el;
  }
  const layers = []; // stacked on top of the base: player, then menus
  const layer = () => layers.at(-1)?.el ?? base;
  const visible = (el) => el.isConnected && el.getClientRects().length > 0;
  const items = (g) => [...g.querySelectorAll(".f")].filter((el) => el.closest("[data-nav]") === g && visible(el));
  const current = () => {
    const a = document.activeElement;
    return a?.classList?.contains("f") && layer().contains(a) && visible(a) ? a : null;
  };

  // how far is b from a if you push that way? null means it isn't that way at all
  function gap(a, b, dir) {
    const v = dir === "up" || dir === "down";
    const [s, e, cs, ce] = v ? ["top", "bottom", "left", "right"] : ["left", "right", "top", "bottom"];
    const fwd = dir === "down" || dir === "right" ? b[s] - a[e] : a[s] - b[e];
    if (fwd < -Math.min(a[e] - a[s], b[e] - b[s]) * 0.4) return null;
    const side = Math.max(0, b[cs] - a[ce], a[cs] - b[ce]);
    const centre = Math.abs((a[cs] + a[ce]) / 2 - (b[cs] + b[ce]) / 2);
    return Math.max(0, fwd) + side * 2 + centre * 0.05;
  }
  function nearest(from, els, dir) {
    let best = null;
    let min = Infinity;
    for (const el of els) {
      const d = gap(from, el.getBoundingClientRect(), dir);
      if (d !== null && d < min) [best, min] = [el, d];
    }
    return best;
  }

  function move(dir) {
    const el = current();
    if (!el) return refocus();
    if (el._on.nav?.(dir)) return;
    const from = el.getBoundingClientRect();
    const g = el.closest("[data-nav]");
    let to = nearest(from, items(g).filter((x) => x !== el), dir);
    if (!to) {
      const others = [...layer().querySelectorAll("[data-nav]")].filter((x) => x !== g && visible(x) && items(x).length);
      const scroller = el.closest(".sv-scroll");
      // stay inside the scrolling bit if we can: stuff scrolled off-screen still counts
      const near = scroller && nearest(from, others.filter((x) => scroller.contains(x)), dir);
      const next = near || nearest(from, others.filter((x) => !scroller?.contains(x)), dir);
      if (!next) return;
      const mem = next.dataset.nav === "mem" && next._last;
      const list = items(next);
      if (mem && list.includes(mem)) to = mem;
      else to = nearest(from, list, dir) ?? list[0];
    }
    focus(to);
  }

  function focus(el, scroll = true) {
    if (!el) return;
    el.focus({ preventScroll: true });
    const g = el.closest("[data-nav]");
    if (g) g._last = el;
    const v = views.at(-1);
    if (v?.el.contains(el)) v.last = el;
    if (layers.length) layers.at(-1).last = el;
    if (scroll) reveal(el);
    el._on.focus?.();
  }
  function reveal(el) {
    const behavior = cfg.effects ? "smooth" : "auto";
    const row = el.closest(".sv-row");
    const r = el.getBoundingClientRect();
    if (row) {
      const b = row.getBoundingClientRect();
      const pad = r.width * 0.6;
      const x = r.left - b.left + row.scrollLeft;
      if (x - pad < row.scrollLeft) row.scrollTo({ left: x - pad, behavior });
      else if (x + r.width + pad > row.scrollLeft + b.width) row.scrollTo({ left: x + r.width + pad - b.width, behavior });
    }
    const box = el.closest(".sv-scroll");
    if (!box) return;
    const b = box.getBoundingClientRect();
    const t = (el.closest(".sv-shelf") ?? el).getBoundingClientRect();
    const y = t.top - b.top + box.scrollTop;
    const pad = Math.min(b.height * 0.18, Math.max(0, (b.height - t.height) / 2));
    if (y - pad < box.scrollTop) box.scrollTo({ top: y - pad < b.height * 0.25 ? 0 : y - pad, behavior });
    else if (y + t.height + pad > box.scrollTop + b.height) box.scrollTo({ top: y + t.height + pad - b.height, behavior });
  }
  // focus wandered off (or its element died). go fetch it
  function refocus() {
    const l = layers.at(-1);
    const v = views.at(-1);
    const last = l ? l.last : v?.last;
    if (last && visible(last)) return focus(last);
    const place = l ? l.el : v?.el;
    focus((place && [...place.querySelectorAll(".f")].find(visible)) ?? tabEls[tab]);
  }

  function pushLayer(el, onClose) {
    layers.push({ el, onClose, last: null });
    root.append(el);
    root.append(toastEl);
  }
  function popLayer() {
    const l = layers.pop();
    l.el.remove();
    l.onClose?.();
    refocus();
  }

  // --------------------------------------------------------------------- views

  let tab = "home";
  const tabRoots = {};
  let views = []; // current tab's stack, last one is on screen

  function showTop() {
    for (const el of viewBox.children) el.hidden = el !== views.at(-1).el;
    for (const [id, el] of Object.entries(tabEls)) el.classList.toggle("on", id === tab);
    top._last = tabEls[tab];
  }
  function openTab(id, keepFocus) {
    while (layers.length) popLayer();
    for (const v of views.slice(1)) v.el.remove();
    tab = id;
    if (!tabRoots[id]) {
      tabRoots[id] = BUILD[id]();
      viewBox.append(tabRoots[id].el);
    }
    views = [tabRoots[id]];
    views[0].fromTab = !!keepFocus;
    showTop();
    views[0].shown?.();
    if (keepFocus) focus(tabEls[id]);
    else if (views[0].last && visible(views[0].last)) focus(views[0].last);
    else focus([...views[0].el.querySelectorAll(".f")].find(visible) ?? tabEls[id]);
  }
  function stepTab(by) {
    const ids = TABS.map(([id]) => id);
    openTab(ids[(ids.indexOf(tab) + by + ids.length) % ids.length]);
  }
  function push(view) {
    while (layers.length) popLayer();
    views.push(view);
    viewBox.append(view.el);
    showTop();
    refocus();
  }
  function back() {
    if (layers.length) return popLayer();
    if (views.length > 1) {
      views.pop().el.remove();
      showTop();
      return refocus();
    }
    minimize();
  }

  // focus lands on real content once it has loaded, unless you've moved on already
  function settle(view, el) {
    const a = document.activeElement;
    const idle = !current() || a === tabEls[tab] || view.el.contains(a);
    if (views.at(-1) === view && !layers.length && idle && !(top.contains(a) && view.fromTab)) focus(el);
  }

  function note(text, retry) {
    const el = h("div.sv-note", {}, h("p", {}, text));
    if (retry) el.append(group(h("div", {}, focusable("button.sv-btn", { select: retry }, "Try again"))));
    return el;
  }

  // keeps asking for more pages as you get close to the end
  function pager(box, load, render) {
    let offset = 0;
    let busy = false;
    let done = false;
    let count = 0;
    more.removed = () => (offset = Math.max(0, offset - 1)); // or the next page would skip one
    return more;
    async function more() {
      if (busy || done) return count;
      busy = true;
      try {
        const res = await load(offset);
        offset += res.count;
        // Liked Songs claims to have 0 songs in total, so only trust a real number
        done = !res.count || (res.total > 0 && offset >= res.total);
        const els = res.items.map((item, i) => render(item, count + i));
        count += res.items.length;
        const end = count;
        const f = els.slice(-12).flatMap((e) => (e.classList.contains("f") ? [e] : [...e.querySelectorAll(".f")]));
        // only the newest page's tail may ask for more, or walking past old edges loads everything
        if (!done) for (const x of f) x._on.focus = () => count === end && more().catch((e) => console.error("[SpoTV]", e));
        box.append(...els);
      } finally {
        busy = false;
      }
      // a page can be all unplayable leftovers, don't let that look like the end
      return !count && !done ? more() : count;
    }
  }

  function card(item) {
    const el = focusable(
      "button.sv-card",
      { select: () => open(item), menu: () => openMenu(item) },
      fillArt(h("div.sv-art"), item),
      h("div.t.sv-clip", {}, item.name),
      h("div.s.sv-clip", {}, item.sub || ""),
    );
    el.dataset.uri = item.uri;
    return el;
  }
  function shelf(title, list) {
    return h("section.sv-shelf", {}, h("h2.sv-clip", {}, title), group(h("div.sv-row", {}, list.map(card)), "mem"));
  }
  function trackRow(item, n, onSelect) {
    const el = h(
      "div.sv-track",
      {},
      focusable(
        "button.go",
        { select: () => (item.dead ? toast("Not available in your region") : onSelect()), menu: () => openMenu(item) },
        h("div.n", {}, String(n + 1)),
        fillArt(h("div.sv-art"), item),
        h("div", { style: "min-width:0" }, h("div.t.sv-clip", {}, item.name), h("div.s.sv-clip", {}, item.sub || "")),
        h("div.d", {}, item.ms > 0 ? time(item.ms) : ""),
      ),
      // most TV remotes have no menu key, so options need a button you can walk to
      focusable("button.more", { select: () => openMenu(item), menu: () => openMenu(item) }, icon("more")),
    );
    el.lastChild.setAttribute("aria-label", "Options");
    el.dataset.uri = item.uri;
    el.classList.toggle("dead", !!item.dead);
    return el;
  }
  function markPlaying() {
    const uri = player.item?.uri;
    let ctx = player.state.context?.uri;
    if (ctx && (ctx === S.Platform.LibraryAPI._likedSongsUri || uriType(ctx) === "liked")) ctx = LIKED;
    for (const el of root.querySelectorAll("[data-uri]")) el.classList.toggle("playing", !!uri && (el.dataset.uri === uri || el.dataset.uri === ctx));
  }

  function open(item) {
    switch (item.type) {
      case "track":
      case "episode":
        return player.play(item.uri);
      case "artist":
        return push(artistView(item));
      case "folder":
        return push(folderView(item));
      default:
        return push(listView(item));
    }
  }

  const BUILD = {
    home() {
      const el = h("div.sv-view.sv-scroll");
      const view = { el };
      async function load() {
        el.replaceChildren(note("Warming up..."));
        const [recent, feed] = await Promise.allSettled([api.library({ limit: 12 }), api.home()]);
        const shelves = [];
        const mine = (recent.value?.items ?? []).filter((i) => i.type !== "liked");
        if (recent.status === "fulfilled") {
          shelves.push(shelf("Jump back in", [LIKED_CARD, ...mine]));
          shelves[0].querySelector(".sv-row").dataset.mine = "";
        }
        for (const s of feed.value ?? []) shelves.push(shelf(s.title, s.items));
        for (const r of [recent, feed]) if (r.reason) console.error("[SpoTV] home:", r.reason);
        el.replaceChildren(...(shelves.length ? shelves : [note("Couldn't reach Spotify. Is the internet still plugged in?", load)]));
        view.loadedAt = Date.now();
        markPlaying();
        settle(view, el.querySelector(".f"));
      }
      // the feed goes stale after a while, so freshen it up when you come back
      view.shown = () => {
        if (view.loadedAt && Date.now() - view.loadedAt > 30 * 60e3) load();
      };
      load();
      return view;
    },

    library() {
      const el = h("div.sv-view.sv-scroll");
      const view = { el };
      const chips = group(h("div.sv-chips"), "mem");
      const body = h("div");
      const kinds = [["playlist", "Playlists"], ["album", "Albums"], ["artist", "Artists"], ["show", "Podcasts"]];
      let now;
      function show(kind) {
        [...chips.children].forEach((c, i) => c.classList.toggle("on", kinds[i][0] === kind));
        el.scrollTop = 0;
        now = kind;
        libraryStale = false;
        const load = async (offset) => {
          const res = await api.library({ filter: kind, offset });
          return { ...res, items: res.items.filter((i) => i.type !== "liked") }; // it already has the best seat
        };
        fillGrid(view, body, load, "Nothing here yet. Go collect some", () => show(kind), kind === "playlist" ? [LIKED_CARD] : []);
      }
      chips.append(...kinds.map(([id, label]) => focusable("button.sv-btn", { select: () => show(id) }, label)));
      el.append(chips, body);
      show("playlist");
      view.shown = () => libraryStale && show(now);
      return view;
    },

    search() {
      const el = h("div.sv-view.sv-search");
      const view = { el, typing: true };
      const box = h("div.sv-query");
      const results = h("div.sv-results.sv-scroll");
      let text = "";
      let timer;
      let ticket = 0;
      function draw() {
        box.classList.toggle("empty", !text);
        box.replaceChildren(...(text ? [text.slice(-22), h("i")] : ["What are you after?"]));
      }
      async function run() {
        const mine = ++ticket;
        const term = text.trim();
        if (!term) return results.replaceChildren(note("Type with the keys, or just use a real keyboard"));
        try {
          const r = await api.search(term);
          if (mine !== ticket) return;
          const out = [];
          if (r.tracks.length) {
            const list = group(h("div.sv-list", {}, r.tracks.slice(0, 5).map((t, i) => trackRow(t, i, () => player.play(t.uri)))));
            out.push(h("section.sv-shelf", {}, h("h2", {}, "Songs"), list));
          }
          for (const [key, title] of [["artists", "Artists"], ["albums", "Albums"], ["playlists", "Playlists"], ["podcasts", "Podcasts"]])
            if (r[key].length) out.push(shelf(title, r[key]));
          results.scrollTop = 0;
          results.replaceChildren(...(out.length ? out : [note(`Nothing for "${term}". Typo, or just very underground?`)]));
          markPlaying();
        } catch (e) {
          console.error("[SpoTV] search:", e);
          if (mine === ticket) results.replaceChildren(note("Search tripped over something", run));
        }
      }
      view.type = (ch) => {
        if (ch === "back") text = text.slice(0, -1);
        else if (ch === "clear") text = "";
        else if (text.length < 80) text += ch;
        draw();
        clearTimeout(timer);
        timer = setTimeout(run, 350);
      };
      const key = (label, value, cls = "") => focusable(`button${cls}`, { select: () => view.type(value) }, label);
      const keys = group(h("div.sv-keys", {}, [..."abcdefghijklmnopqrstuvwxyz1234567890"].map((c) => key(c, c))), "mem");
      keys.append(key("Space", " ", ".wide"), key("Delete", "back", ".wide"), key("Clear", "clear", ".wide"));
      el.append(h("div.sv-kb", {}, box, keys), results);
      draw();
      run();
      return view;
    },

    settings() {
      const el = h("div.sv-view.sv-scroll");
      const onOff = [[true, "On"], [false, "Off"]];
      const rows = [
        ["autostart", "Start in TV mode", "Skip the desktop layout when Spotify opens", onOff],
        ["labels", "Button hints", "Which labels to show in the bottom corner", [["auto", "Automatic"], ["remote", "Remote"], ["xbox", "Xbox"], ["playstation", "PlayStation"], ["nintendo", "Nintendo"], ["off", "Off"]]],
        ["controller", "Direct controller input", "Needed for the Show current song button. Turning it off needs a Spotify restart", onOff],
        ["confirm", "Confirm button", "Only for direct controller input", [["bottom", "Bottom"], ["right", "Right"]]],
        ["overscan", "Screen margin", "Raise this if your TV eats the edges", [[1.5, "Small"], [3, "Normal"], [5, "Large"]]],
        ["clock24", "24-hour clock", "Off gives you AM and PM", onOff],
        ["effects", "Smooth effects", "Turn off if things feel sluggish", onOff],
        ["ambient", "Open Now Playing when idle", "Only while music is playing", [[0, "Never"], [2, "2 min"], [5, "5 min"], [15, "15 min"]]],
        ["fullscreen", "Fullscreen on first press", "For regular desktops. Bigscreen doesn't need it", onOff],
      ].map(([key, title, about, options]) => {
        const value = h("span");
        const draw = () => (value.textContent = (options.find(([v]) => v === cfg[key]) ?? options[0])[1]);
        const step = (by) => {
          const i = options.findIndex(([v]) => v === cfg[key]);
          setCfg(key, options[(i + by + options.length) % options.length][0]);
          draw();
        };
        draw();
        const nav = (dir) => (dir === "left" || dir === "right") && (step(dir === "left" ? -1 : 1), true);
        return focusable("button.sv-set", { select: () => step(1), nav }, h("span", {}, h("b", {}, title), h("small", {}, about)), value);
      });
      // shows raw names, handy when a remote is being difficult
      const probe = h("span", {}, "Press something");
      onInput = (src, name, action) => (probe.textContent = `${src}: ${name}${action ? ` (${action})` : " (not used)"}`);
      const tester = focusable("button.sv-set", {}, h("span", {}, h("b", {}, "Button tester"), h("small", {}, "Shows the last button SpoTV received")), probe);
      const regular = focusable("button.sv-set", { select: () => setOn(false) }, h("span", {}, h("b", {}, "Show regular Spotify"), h("small", {}, "F9 brings you back")), h("span"));
      const exit = focusable("button.sv-set", { select: quit }, h("span", {}, h("b", {}, "Exit Spotify"), h("small", {}, "Closes everything, music included")), h("span"));
      el.append(group(h("div.sv-settings", {}, rows, tester, regular, exit)), h("p.sv-credit", {}, "SpoTV, made by Wiz (WhiteMCWizard)"));
      return { el };
    },
  };

  async function fillGrid(view, body, load, empty, retry, first = []) {
    const grid = group(h("div.sv-grid", {}, first.map(card)));
    grid.dataset.mine = "";
    const loading = note("Digging through your collection...");
    body.replaceChildren(loading);
    try {
      grid._more = pager(grid, load, card);
      const count = (await grid._more()) + first.length;
      if (body.firstChild !== loading) return; // you already picked another filter
      body.replaceChildren(count ? grid : note(empty));
      markPlaying();
      if (view.focusGrid) settle(view, grid.querySelector(".f"));
    } catch (e) {
      console.error("[SpoTV] grid:", e);
      if (body.firstChild === loading) body.replaceChildren(note("That didn't load", retry));
    }
  }

  function folderView(item) {
    const el = h("div.sv-view.sv-scroll");
    const body = h("div");
    const view = { el, focusGrid: true };
    el.append(h("div.sv-head", {}, h("div", {}, h("h1", {}, item.name))), body);
    const load = () => fillGrid(view, body, (offset) => api.library({ folder: item.uri, offset }), "This folder is empty", load);
    load();
    return view;
  }

  function header(item, sub, buttons) {
    return h("div.sv-head", {}, fillArt(h("div.sv-art"), item), h("div", {}, h("h1", {}, item.name), sub && h("p.sv-clip", {}, sub), group(h("div.sv-actions", {}, buttons))));
  }
  const btn = (ic, label, select, cls = "") => focusable(`button.sv-btn${cls}`, { select }, icon(ic), label);

  // Save or remove something and keep every list on screen honest. false means you backed out
  async function setSaved(uri, on) {
    if (!on && uriType(uri) === "playlist") {
      const meta = await S.Platform.PlaylistAPI.getMetadata(uri).catch(() => null);
      if (meta?.isOwnedBySelf && !(await confirmDelete(meta.name))) return false;
    }
    await api.save(uri, on);
    libraryStale = true;
    if (on) return true;
    for (const list of root.querySelectorAll("[data-mine]")) {
      const el = [...list.children].find((x) => x.dataset.uri === uri);
      if (!el) continue;
      const near = el.nextElementSibling ?? el.previousElementSibling;
      const target = near?.matches(".f") ? near : near?.querySelector(".f");
      const hadFocus = el.contains(document.activeElement);
      for (const v of views) if (v.last && el.contains(v.last)) v.last = target;
      el.remove();
      list._more?.removed();
      if (hadFocus) target ? focus(target) : refocus();
    }
    return true;
  }
  let libraryStale = false;

  function confirmDelete(name) {
    return new Promise((done) => {
      const pick = (yes) => () => (done(yes), popLayer());
      openSheet(`Delete ${name}?`, "You made this one, so removing it deletes it", [
        ["Keep it", "heart", pick(false)],
        ["Delete it", "exit", pick(true)],
      ], () => done(false));
    });
  }

  function saveBtn(uri, words = ["Save", "Saved"]) {
    let on = false;
    const el = focusable("button.sv-btn", {
      select: () =>
        guard(async () => {
          if (!(await setSaved(uri, !on))) return;
          on = !on;
          draw();
        }),
    });
    const draw = () => {
      el.classList.toggle("on", on);
      el.replaceChildren(icon(on ? "heart" : "heartOff"), words[+on]);
    };
    draw();
    api.saved(uri).then((v) => ((on = v), draw()), () => {});
    return el;
  }

  function listView(item) {
    const el = h("div.sv-view.sv-scroll");
    const view = { el };
    async function load() {
      el.replaceChildren(note("Fetching..."));
      try {
        const meta = await api.meta(item.uri);
        const full = { ...item, ...meta, img: meta.img || item.img };
        const list = group(h("div.sv-list"));
        const more = pager(list, (o) => api.tracks(item.uri, o), (t, i) => {
          const row = trackRow({ ...t, img: t.img || full.img }, i, () => player.play(item.uri, t));
          return row;
        });
        if (item.type === "liked") {
          list.dataset.mine = "";
          list._more = more;
        }
        const count = await more();
        const buttons = count
          ? [btn("play", "Play", () => player.play(item.uri), ".main"), btn("shuffle", "Shuffle", () => player.shuffle(item.uri))]
          : [];
        if (item.type !== "liked") buttons.push(saveBtn(item.uri));
        if (item.type === "album" && count) buttons.push(btn("queue", "Queue", () => player.enqueue(item)));
        if (meta.artist) buttons.push(btn("person", "Artist", () => open({ uri: meta.artist, type: "artist", name: "" })));
        el.replaceChildren(header(full, meta.sub, buttons), count ? list : note("No songs in here. Tragic"));
        markPlaying();
        settle(view, el.querySelector(".f"));
      } catch (e) {
        console.error("[SpoTV] list:", e);
        el.replaceChildren(note("That didn't load", load));
        settle(view, el.querySelector(".f"));
      }
    }
    load();
    return view;
  }

  function artistView(item) {
    const el = h("div.sv-view.sv-scroll");
    const view = { el };
    async function load() {
      el.replaceChildren(note("Fetching..."));
      try {
        const a = await api.artist(item.uri);
        const full = { ...item, name: a.name, img: a.img };
        const sub = a.listeners ? `${a.listeners.toLocaleString()} monthly listeners` : "";
        const out = [
          header(full, sub, [
            btn("play", "Play", () => player.play(item.uri), ".main"),
            btn("shuffle", "Shuffle", () => player.shuffle(item.uri)),
            saveBtn(item.uri, ["Follow", "Following"]),
          ]),
        ];
        if (a.tracks.length) {
          const list = group(h("div.sv-list", {}, a.tracks.slice(0, 5).map((t, i) => trackRow(t, i, () => player.play(item.uri, t)))));
          out.push(h("section.sv-shelf", {}, h("h2", {}, "Popular"), list));
        }
        for (const [key, title] of [["popular", "Popular releases"], ["albums", "Albums"], ["singles", "Singles and EPs"], ["related", "Fans also like"]])
          if (a[key].length) out.push(shelf(title, a[key]));
        el.replaceChildren(...out);
        markPlaying();
      } catch (e) {
        console.error("[SpoTV] artist:", e);
        el.replaceChildren(note("That didn't load", load));
      }
      settle(view, el.querySelector(".f"));
    }
    load();
    return view;
  }

  // ------------------------------------------------------------------ options

  function openSheet(title, sub, options, onClose) {
    const sheet = h("div.sv-sheet", {}, h("h2.sv-clip", {}, title), h("p.sv-clip", {}, sub || ""), options.map(([label, ic, select]) => focusable("button", { select }, icon(ic), label)));
    pushLayer(h("div.sv-modal", {}, group(sheet)), onClose);
    focus(sheet.querySelector(".f"));
  }

  async function openMenu(item) {
    if (layers.at(-1)?.el.classList.contains("sv-modal")) return;
    if (item.type === "folder") return open(item);
    const opts = [];
    // popping one layer keeps you in the player if that's where you were
    const add = (label, ic, fn) => opts.push([label, ic, () => (popLayer(), fn())]);
    const single = item.type === "track" || item.type === "episode";
    if (!item.dead) add("Play", "play", () => player.play(item.uri));
    if (!single) add("Shuffle", "shuffle", () => player.shuffle(item.uri));
    if (single || item.type === "album") add("Add to queue", "queue", () => player.enqueue(item));
    if (item.type !== "liked") {
      const on = await api.saved(item.uri).catch(() => false);
      const words = { track: ["Add to Liked Songs", "Remove from Liked Songs"], artist: ["Follow", "Unfollow"] }[item.type] ?? ["Save to library", "Remove from library"];
      add(words[+on], on ? "heart" : "heartOff", () =>
        guard(async () => {
          if (!(await setSaved(item.uri, !on))) return;
          toast(on ? "Removed" : "Saved");
          refreshNow();
        }),
      );
    }
    if (item.album && uriType(item.album) === "album") add("Go to album", "album", () => push(listView({ uri: item.album, type: "album", name: "" })));
    if (item.artist && uriType(item.artist) === "artist") add("Go to artist", "person", () => push(artistView({ uri: item.artist, type: "artist", name: "" })));
    if (layers.at(-1)?.el.classList.contains("sv-modal")) return; // double tap while we were asking
    openSheet(item.name, item.sub, opts);
  }

  // -------------------------------------------------------------- now playing

  let np = null;

  function openPlayer(panel) {
    if (np) {
      if (panel) np.panel(panel);
      return;
    }
    while (layers.length) popLayer();
    const art = h("div.sv-art");
    const title = h("h1");
    const who = h("div.who.sv-clip");
    const box = h("div.sv-panel", { hidden: true });
    const side = h("div.sv-side", {}, title, who, box);
    const at = h("span");
    const end = h("span");
    const fill = h("div.sv-fill");
    const seek = focusable(
      "button.sv-seek",
      { select: () => player.toggle(), nav: (d) => (d === "left" || d === "right") && (player.seekBy(d === "left" ? -10e3 : 10e3), setTimeout(tick, 60), true) },
      at,
      h("div.sv-track-bar", {}, fill),
      end,
    );
    seek.setAttribute("aria-label", "Seek");
    const ctl = (ic, label, select, cls = "") => {
      const b = focusable(`button.sv-ctl${cls}`, { select, menu: () => player.item && openMenu(player.item) }, icon(ic));
      b.setAttribute("aria-label", label);
      return b;
    };
    const c = {
      shuffle: ctl("shuffle", "Shuffle", () => guard(() => S.Player.origin.setShuffle(!player.state.shuffle))),
      prev: ctl("prev", "Previous", () => S.Player.back()),
      play: ctl("play", "Play or pause", () => player.toggle(), ".big"),
      next: ctl("next", "Next", () => S.Player.next()),
      repeat: ctl("repeat", "Repeat", () => guard(() => S.Player.origin.setRepeat(((player.state.repeat || 0) + 1) % 3))),
      like: ctl("heartOff", "Like", () => toggleLike()),
      lyrics: ctl("lyrics", "Lyrics", () => np.panel("lyrics")),
      queue: ctl("queue", "Queue", () => np.panel("queue")),
      volDown: ctl("volDown", "Volume down", () => player.volume(-0.05)),
      volUp: ctl("volUp", "Volume up", () => player.volume(0.05)),
      more: ctl("more", "Options", () => player.item && openMenu(player.item)),
    };
    const gapEl = () => h("div.sv-gap");
    const bar = group(h("div.sv-controls", {}, c.like, c.lyrics, c.queue, gapEl(), c.shuffle, c.prev, c.play, c.next, c.repeat, gapEl(), c.volDown, c.volUp, c.more), "mem");
    bar._last = c.play;
    const deck = h("div.sv-deck", {}, group(h("div", {}, seek)), bar);
    const el = h("div.sv-player", {}, h("canvas.sv-wash", { width: 32, height: 18 }), h("div.sv-stage", {}, art, side), deck);
    const setIcon = (b, name) => b.firstChild.replaceWith(icon(name));

    np = {
      open: null, // "lyrics" | "queue" | null
      lyr: null,
      uri: null,
      draw() {
        const it = player.item;
        const s = player.state;
        if (it?.uri !== this.uri) {
          this.uri = it?.uri;
          fillArt(art, it && { ...it, type: "album" });
          title.textContent = it?.name ?? "Nothing playing";
          who.textContent = it?.sub ?? "Go pick something, I'll wait";
          if (this.open === "lyrics") this.fillPanel();
        }
        setIcon(c.play, player.playing ? "pause" : "play");
        c.shuffle.classList.toggle("on", !!s.shuffle);
        c.repeat.classList.toggle("on", !!s.repeat);
        c.repeat.querySelector("em")?.remove();
        if (s.repeat === 2) c.repeat.append(h("em", {}, "1"));
        c.lyrics.classList.toggle("on", this.open === "lyrics");
        c.queue.classList.toggle("on", this.open === "queue");
        this.tick();
      },
      liked(on) {
        c.like.classList.toggle("on", on);
        setIcon(c.like, on ? "heart" : "heartOff");
      },
      tick() {
        const len = player.length;
        const p = player.position;
        at.textContent = time(p);
        end.textContent = time(len);
        fill.style.transform = `scaleX(${len ? p / len : 0})`;
        const l = this.lyr;
        if (!l?.synced) return;
        let i = l.lines.findLastIndex((x) => x.at <= p + 150);
        if (i === l.at) return;
        l.els[l.at]?.classList.remove("on");
        l.at = i;
        const line = l.els[i];
        line?.classList.add("on");
        if (line) l.box.scrollTo({ top: line.offsetTop - l.box.clientHeight / 2 + line.clientHeight / 2, behavior: cfg.effects ? "smooth" : "auto" });
      },
      panel(which) {
        this.open = this.open === which ? null : which;
        side.classList.toggle("paneled", !!this.open);
        box.hidden = !this.open;
        this.lyr = null;
        this.draw();
        if (this.open) this.fillPanel();
      },
      async fillPanel() {
        this.lyr = null;
        const uri = this.uri;
        if (this.open === "queue") {
          const q = S.Player.origin.getQueue?.() ?? {};
          const list = tidy([...(q.queued ?? []), ...(q.nextUp ?? [])].slice(0, 40), fromPlatform);
          const scroll = h("div.sv-scroll", { style: "height:100%" }, group(h("div.sv-list", {}, list.map((t, i) => trackRow(t, i, () => guard(() => S.Player.origin.skipTo(t.raw)))))));
          const hadFocus = box.contains(document.activeElement);
          box.replaceChildren(list.length ? scroll : note("Nothing lined up after this"));
          if (hadFocus) focus(box.querySelector(".f") ?? c.queue);
          return;
        }
        box.replaceChildren(note("Finding the words..."));
        let l = null;
        try {
          if (uriType(uri) === "track") l = await api.lyrics(uri);
        } catch (e) {
          console.warn("[SpoTV] lyrics:", e);
        }
        if (this.uri !== uri || this.open !== "lyrics") return;
        if (!l) return box.replaceChildren(note("No lyrics for this one. Hum along"));
        const els = l.lines.map((x) => h("p", {}, x.text));
        const pane = focusable(
          `button.sv-lyrics.sv-scroll.${l.synced ? "synced" : "flat"}`,
          {
            nav(d) {
              if (l.synced || (d !== "up" && d !== "down")) return false;
              const max = pane.scrollHeight - pane.clientHeight;
              if (d === "down" ? pane.scrollTop >= max - 2 : pane.scrollTop <= 2) return false;
              pane.scrollBy({ top: (d === "down" ? 0.4 : -0.4) * pane.clientHeight });
              return true;
            },
          },
          els,
        );
        box.replaceChildren(group(h("div", { style: "height:100%" }, pane)));
        this.lyr = { ...l, els, box: pane, at: -1 };
        this.tick();
      },
    };
    pushLayer(el, () => {
      np = null;
      root.classList.remove("sv-idle");
    });
    washSrc = undefined;
    refreshNow();
    if (panel) np.panel(panel);
    focus(c.play);
  }

  async function toggleLike() {
    const it = player.item;
    if (!it) return;
    await guard(async () => {
      const on = await api.saved(it.uri);
      await setSaved(it.uri, !on);
      toast(on ? "Removed from your library" : "Saved. Good taste");
      np?.liked(!on);
    });
  }

  let lastUri;
  function refreshNow() {
    const it = player.item;
    if (it?.uri !== lastUri) {
      lastUri = it?.uri;
      fillArt(miniArt, it && { ...it, type: "album" });
      miniT.textContent = it?.name ?? "Nothing playing";
      miniS.textContent = it?.sub ?? "It's so quiet in here";
    }
    paintWash(it?.img);
    np?.draw();
    if (np && it) api.saved(it.uri).then((on) => player.item?.uri === it.uri && np?.liked(on), () => {});
    markPlaying();
    tick();
  }
  function tick() {
    if (!on) return;
    miniFill.style.transform = `scaleX(${player.length ? player.position / player.length : 0})`;
    np?.tick();
  }
  S.Player.addEventListener("songchange", () => {
    refreshNow();
    if (np?.open === "queue") np.fillPanel();
  });
  S.Player.addEventListener("onplaypause", refreshNow);
  S.Player.origin._events?.addListener?.("update", () => np?.draw());
  setInterval(tick, 250);

  // -------------------------------------------------------------------- input
  // Everything ends up as one of these actions, no matter what you're holding:
  //   up down left right  ok:down ok:up  back  menu  prevTab nextTab
  //   playpause next prev rewind forward  player home search library lyrics queue like shuffle

  const KEYS = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    Enter: "ok:down", Select: "ok:down", Accept: "ok:down",
    Escape: "back", Cancel: "back", BrowserBack: "back", GoBack: "back", Backspace: "back",
    ContextMenu: "menu", Props: "menu", Info: "menu", m: "menu",
    BrowserForward: "player", BrowserHome: "home", BrowserSearch: "search", BrowserFavorites: "library",
    PageUp: "prev", PageDown: "next", ChannelDown: "prev", ChannelUp: "next",
    MediaRewind: "rewind", MediaFastForward: "forward",
    ColorF0Red: "shuffle", ColorF1Green: "like", ColorF2Yellow: "lyrics", ColorF3Blue: "queue",
    " ": "playpause",
    1: "home", 2: "search", 3: "library", 4: "prev", 5: "playpause", 6: "next", 7: "rewind", 8: "lyrics", 9: "forward", 0: "player",
  };

  const ACTIONS = {
    up: () => move("up"), down: () => move("down"), left: () => move("left"), right: () => move("right"),
    back, menu: () => current()?._on.menu?.(),
    prevTab: () => stepTab(-1), nextTab: () => stepTab(1),
    playpause: () => player.toggle(), next: () => S.Player.next(), prev: () => S.Player.back(),
    rewind: () => player.seekBy(-10e3), forward: () => player.seekBy(10e3),
    player: () => (np ? back() : openPlayer()),
    home: () => openTab("home"), search: () => openTab("search"), library: () => openTab("library"),
    lyrics: () => openPlayer("lyrics"), queue: () => openPlayer("queue"),
    like: toggleLike, shuffle: () => guard(() => S.Player.origin.setShuffle(!player.state.shuffle)),
  };

  let on = false;
  let onInput = null;
  let lastInput = Date.now();
  let hold = null; // OK is being held, waiting to see if it's a tap or a long press
  const recent = {};

  function act(action, source) {
    // One physical press can reach us twice: Bigscreen sends B as Cancel + Escape, and with
    // direct input on you can briefly get the pad and its fake keypress together.
    const t = performance.now();
    const seen = recent[action];
    if (seen && seen.source !== source && t - seen.t < 120) return;
    recent[action] = { source, t };

    lastInput = Date.now();
    const wasIdle = root.classList.contains("sv-idle");
    root.classList.remove("sv-idle");
    root.classList.add("sv-nocursor");
    if (wasIdle && action !== "ok:up") {
      if (action === "ok:down" || ["up", "down", "left", "right", "back"].includes(action)) return; // first push just wakes the controls
    }

    if (action === "ok:down") {
      const el = current();
      if (!el) return refocus();
      if (hold) return;
      hold = { el, timer: setTimeout(() => ((hold = null), el._on.menu?.()), el._on.menu ? 550 : 1e9) };
      return;
    }
    if (action === "ok:up") {
      const press = hold;
      hold = null;
      if (!press) return;
      clearTimeout(press.timer);
      if (current() === press.el) press.el._on.select?.();
      return;
    }
    if (hold) {
      clearTimeout(hold.timer);
      hold = null;
    }
    ACTIONS[action]?.();
  }

  let lastRepeat = 0;
  const keyName = (e) => (e.key === "Unidentified" || !e.key ? e.code || "Unidentified" : e.key);

  addEventListener(
    "keydown",
    (e) => {
      const key = keyName(e);
      if (key === "F9" && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return setOn(!on);
      }
      if (!on || e.ctrlKey || e.altKey || e.metaKey) return;
      let action = KEYS[key];
      if (/^Browser(Back|Forward)$/.test(key) && triggerDown()) action = null; // Bigscreen's idea of L2/R2, we have our own
      if (key === "Tab") action = e.shiftKey ? "prevTab" : "nextTab";
      if (Date.now() - lastPad > 1000) nowHolding("remote");
      if (!e.repeat) onInput?.("key", key === " " ? "Space" : key, action?.split(":")[0]);

      // on the search screen a real keyboard should just type
      const v = views.at(-1);
      if (v?.typing && !layers.length && (key.length === 1 || key === "Backspace")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        lastInput = Date.now();
        return v.type(key === "Backspace" ? "back" : key);
      }
      if (!action) {
        // stray letters would trigger Spotify's hidden shortcuts, media keys are welcome to pass
        if (key.length === 1) e.stopImmediatePropagation();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) {
        // only directions and seeking repeat, and not at machine-gun speed
        if (!["up", "down", "left", "right", "rewind", "forward"].includes(action)) return;
        if (performance.now() - lastRepeat < 70) return;
        lastRepeat = performance.now();
      }
      goFullscreen();
      act(action, `key:${key}`);
    },
    true,
  );
  addEventListener(
    "keyup",
    (e) => {
      if (!on) return;
      if (KEYS[keyName(e)] === "ok:down") act("ok:up", `key:${keyName(e)}`);
      if (KEYS[keyName(e)]) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  addEventListener("blur", () => {
    padHeld = { stale: true }; // whatever opens us again shouldn't also press something in here
    if (hold) clearTimeout(hold.timer);
    hold = null;
  });

  document.addEventListener("visibilitychange", () => {
    if (!on || document.hidden) return;
    lastInput = Date.now();
    refreshNow();
    if (!current()) refocus();
  });

  function goFullscreen() {
    if (!cfg.fullscreen || document.fullscreenElement) return;
    document.documentElement
      .requestFullscreen()
      .then(() => navigator.keyboard?.lock?.(["Escape"])) // otherwise Back would just leave fullscreen
      .catch(() => {});
  }

  // Bigscreen turns the right stick into a mouse, so pointing has to work too
  root.addEventListener("mousemove", (e) => {
    if (!e.movementX && !e.movementY) return;
    lastInput = Date.now();
    root.classList.remove("sv-idle", "sv-nocursor");
    const el = e.target.closest?.(".f");
    if (el && el !== document.activeElement && layer().contains(el)) focus(el, false);
  });
  root.addEventListener("mousedown", (e) => e.preventDefault()); // don't let clicks steal focus
  root.addEventListener("click", (e) => {
    const el = e.target.closest?.(".f");
    if (el && layer().contains(el)) {
      focus(el, false);
      el._on.select?.();
    }
  });
  root.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.target.closest?.(".f")?._on.menu?.();
  });

  // ------------------------------------------------- controllers, the direct way
  // Worth knowing: after the first navigator.getGamepads() call, Chromium keeps the controller
  // open until Spotify quits. While it's open, Bigscreen and KWin stop turning buttons into
  // key presses. Great in here (no more surprise keyboard on triangle), but Bigscreen's home
  // screen ignores the controller too while Spotify plays in the background.
  // So don't call it at all when the setting is off.

  const PAD = { 2: "menu", 3: "player", 4: "prevTab", 5: "nextTab", 6: "prev", 7: "next", 8: "back", 9: "playpause", 12: "up", 13: "down", 14: "left", 15: "right" };
  const DIRS = ["up", "down", "left", "right"];
  let padRunning = false;
  let padHeld = {};
  let lastPad = 0;

  const padKind = (id) => (/054c|sony|dualshock|dualsense|playstation/i.test(id) ? "playstation" : /057e|nintendo/i.test(id) ? "nintendo" : "xbox");
  const triggerDown = () => cfg.controller && [...navigator.getGamepads()].some((p) => p?.buttons[6]?.value > 0.1 || p?.buttons[7]?.value > 0.1);

  function startPad() {
    if (padRunning) return;
    padRunning = true;
    requestAnimationFrame(pollPad);
  }
  function readPads() {
    const down = new Set();
    const name = {};
    const [ok, no] = cfg.confirm === "right" ? [1, 0] : [0, 1];
    for (const p of navigator.getGamepads()) {
      if (!p?.connected) continue;
      const press = (action, label) => {
        down.add(action);
        name[action] = label;
        lastPad = Date.now();
        nowHolding(padKind(p.id));
      };
      p.buttons.forEach((b, i) => {
        if (!b.pressed && b.value < 0.5) return;
        const action = i === ok ? "ok" : i === no ? "back" : PAD[i];
        if (action) press(action, `button ${i}`);
      });
      const [x = 0, y = 0] = p.axes;
      // needs a firm push to start, less to keep going, so a wobbly stick doesn't stutter
      const lim = (d) => (padHeld[d] ? 0.4 : 0.6);
      if (Math.abs(x) > Math.abs(y)) {
        if (x < -lim("left")) press("left", "stick");
        if (x > lim("right")) press("right", "stick");
      } else {
        if (y < -lim("up")) press("up", "stick");
        if (y > lim("down")) press("down", "stick");
      }
    }
    return { down, name };
  }
  function pollPad() {
    if (!cfg.controller) {
      padRunning = false;
      padHeld = {};
      return;
    }
    requestAnimationFrame(pollPad);
    // getGamepads doesn't care about focus, so without this you'd be steering us from other apps
    if (!on || !document.hasFocus()) {
      padHeld = { stale: true };
      return;
    }
    const { down, name } = readPads();
    if (padHeld.stale) {
      // whatever is held while we regain focus belongs to the previous app
      if (down.size) return;
      padHeld = {};
    }
    const t = performance.now();
    for (const a of Object.keys(padHeld)) {
      if (down.has(a)) continue;
      delete padHeld[a];
      if (a === "ok") act("ok:up", "pad");
    }
    for (const a of down) {
      if (!(a in padHeld)) {
        padHeld[a] = t + 380;
        onInput?.("pad", name[a], a);
        act(a === "ok" ? "ok:down" : a, "pad");
      } else if (DIRS.includes(a) && t >= padHeld[a]) {
        padHeld[a] = t + 95;
        act(a, "pad");
      }
    }
  }

  // ------------------------------------------------------------------- lights on

  setInterval(() => {
    drawClock();
    if (!on || !player.playing) return root.classList.remove("sv-idle");
    const idle = Date.now() - lastInput;
    if (document.hidden) return (lastInput = Date.now());
    if (!np && cfg.ambient && !layers.length && idle > cfg.ambient * 60e3) openPlayer();
    if (np && layers.length === 1 && idle > 8000) root.classList.add("sv-idle", "sv-nocursor");
  }, 1000);

  function setOn(value) {
    on = value;
    document.body.classList.toggle("spotv-on", on);
    if (!on) {
      while (layers.length) popLayer();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      document.activeElement?.blur();
      return;
    }
    lastInput = Date.now();
    refreshNow();
    if (!views.length) openTab("home");
    else refocus();
  }

  document.body.append(root);
  applyCfg();
  try {
    new S.Topbar.Button("TV mode (F9)", '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M2 4h20v13H2zm2 2v9h16V6zm3 13h10v2H7z"/></svg>', () => setOn(true));
  } catch {
    // no button, no drama. F9 still works
  }
  if (cfg.autostart) setOn(true);
})();
