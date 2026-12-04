/* Tube: single-page app. Vanilla JS, no build step. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const html = document.documentElement;
  const main = $("#main");
  let viewEl = $("#view");
  const DESKTOP = html.dataset.app === "desktop";
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ------------------------------------------------------------------ icons (Lucide-style strokes)
  const P_ = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    subs: '<rect x="2" y="7" width="20" height="14" rx="3"/><path d="M5 3h14"/><path d="m10 11 5 3-5 3z"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    bookmark: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    bookmarked: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill="currentColor"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    settings: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3"/><path d="M14 2v4M8 10v4M16 18v4"/>',
    back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    forward: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor" stroke="none"/>',
    shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    verified: '<path d="M12 2.5l2.3 1.7 2.9-.1.9 2.7 2.4 1.7-.9 2.8.9 2.8-2.4 1.7-.9 2.7-2.9-.1L12 21.5l-2.3-1.7-2.9.1-.9-2.7-2.4-1.7.9-2.8-.9-2.8 2.4-1.7.9-2.7 2.9.1z" fill="currentColor" stroke="none"/><path d="m8.6 12.2 2.3 2.3 4.5-4.8" style="stroke:var(--bg)"/>',
    thumb: '<path d="M7 10v11"/><path d="M15 5.9 14 10h5.8a2 2 0 0 1 2 2.3l-1.4 7A2 2 0 0 1 18.4 21H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z"/>',
    comment: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    film: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    retry: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    kebab: '<circle cx="12" cy="5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/>',
    cc: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10.5 10.2a2.2 2.2 0 1 0 0 3.6M17 10.2a2.2 2.2 0 1 0 0 3.6"/>',
    lang: '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
    info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-4.5M12 8h.01"/>',
    more: '<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pin: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V17h14v-1.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
    sort: '<path d="m3 16 4 4 4-4M7 20V4M21 8l-4-4-4 4M17 4v16"/>',
    filter: '<path d="M3 6h18M7 12h10M10 18h4"/>',
    live: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/>',
    upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
    playlist: '<path d="M3 6h12M3 12h12M3 18h7"/><path d="m16 15 5 3-5 3z"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z" fill="currentColor"/>',
    tv: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="m17 2-5 5-5-5"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    game: '<rect x="2" y="6" width="20" height="12" rx="6"/><path d="M6.5 12h4M8.5 10v4"/><circle cx="15.5" cy="10.8" r=".6" fill="currentColor"/><circle cx="17.6" cy="13.4" r=".6" fill="currentColor"/>',
    fullscreen: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    shorts: '<path d="M15.6 2.8 7.4 7.1a3.6 3.6 0 0 0 .1 6.4l.5.3-.8.4a3.6 3.6 0 0 0 3.4 6.4l8.2-4.3a3.6 3.6 0 0 0-.1-6.4l-.5-.3.8-.4a3.6 3.6 0 0 0-3.4-6.4z"/><path d="m10.5 9.6 4 2.4-4 2.4z" fill="currentColor"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none"/>',
    playf: '<path d="M7.5 4.6v14.8c0 .8.9 1.3 1.6.9l11.4-7.4c.6-.4.6-1.4 0-1.8L9.1 3.7c-.7-.4-1.6.1-1.6.9z" fill="currentColor" stroke="none"/>',
    vol: '<path d="M11 5 6.5 9H3.5v6h3L11 19z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9.5 9.5 0 0 1 0 13"/>',
    mute: '<path d="M11 5 6.5 9H3.5v6h3L11 19z" fill="currentColor"/><path d="m22 9.5-5 5M17 9.5l5 5"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  };
  const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P_[n] || ""}</svg>`;
  const I = n => `<i data-icon="${n}">${svg(n)}</i>`;
  const hydrate = (root = document) => $$("i[data-icon]:empty", root).forEach(el => { el.innerHTML = svg(el.dataset.icon); });

  // ------------------------------------------------------------------ api + state
  async function api(path, opts) {
    const o = Object.assign({ headers: {} }, opts || {});
    if (o.json !== undefined) { o.method = o.method || "POST"; o.body = JSON.stringify(o.json); o.headers["Content-Type"] = "application/json"; }
    const r = await fetch(path, o);
    let data = null;
    try { data = await r.json(); } catch (e) { /* not json */ }
    if (!r.ok) throw new Error((data && data.error) || `Request failed (${r.status})`);
    return data;
  }
  const apiCache = new Map();     // url -> { t, p }: makes back/forward and hover-prefetched pages instant
  function apiGet(url, ttl = 180e3) {
    const hit = apiCache.get(url);
    if (hit && Date.now() - hit.t < ttl) return hit.p;
    const p = api(url);
    apiCache.set(url, { t: Date.now(), p });
    p.catch(() => apiCache.delete(url));
    if (apiCache.size > 60) apiCache.delete(apiCache.keys().next().value);
    return p;
  }
  const U = {
    video: (v, list) => `/api/video?v=${v}${list ? `&list=${list}` : ""}`,
    channel: (ref, tab, sort) => `/api/channel?id=${encodeURIComponent(ref)}&tab=${tab || "videos"}${sort ? `&sort=${encodeURIComponent(sort)}` : ""}`,
    playlist: id => `/api/playlist?list=${encodeURIComponent(id)}`,
  };
  const S = { subs: [], saved: [], history: [], searches: [], settings: {}, tools: null, desktop: DESKTOP, folderPicker: false };
  const saveT = {};
  function persist(key, delay = 300) {
    clearTimeout(saveT[key]);
    saveT[key] = setTimeout(() => { saveT[key] = 0; api("/api/state", { json: { key, value: S[key] } }).catch(e => toast(e.message)); }, delay);
  }
  // flush debounced saves when the window is hidden or closed, so a last-second change isn't lost
  addEventListener("pagehide", () => {
    for (const key of Object.keys(saveT)) {
      if (!saveT[key]) continue;
      clearTimeout(saveT[key]); saveT[key] = 0;
      try { navigator.sendBeacon("/api/state", new Blob([JSON.stringify({ key, value: S[key] })], { type: "application/json" })); } catch (e) {}
    }
  });
  const ITEMS = new Map();           // id -> last seen item (for actions on cards)
  const remember = it => { if (it && it.id) ITEMS.set(it.id, Object.assign(ITEMS.get(it.id) || {}, it)); return it; };

  // ------------------------------------------------------------------ formatting
  const viewsText = v => !v ? "" : /^\d[\d.,]*\s*[KMB]?$/i.test(v.trim()) ? `${v.trim()} views` : v;
  function ago(iso) {
    const t = Date.parse(iso); if (!t) return "";
    const s = Math.max(1, (Date.now() - t) / 1000);
    const u = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
    for (const [n, d] of u) if (s >= d) { const k = Math.floor(s / d); return `${k} ${n}${k > 1 ? "s" : ""} ago`; }
    return "just now";
  }
  const secs = t => { const p = String(t).split(":").map(Number); return p.reduce((a, b) => a * 60 + b, 0); };
  const hms = s => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(x).padStart(2, "0")}`; };
  const bytes = n => !n ? "" : n > 1e9 ? `${(n / 1e9).toFixed(2)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  function linkify(text) {
    let s = E(text);
    s = s.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, u => {
      const raw = u.replace(/&amp;/g, "&");
      if (/^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//.test(raw)) return `<a href="#" data-action="open-yt" data-url="${E(raw)}">${u.replace(/^https?:\/\/(www\.)?/, "")}</a>`;
      return `<a href="${E(raw)}" target="_blank" rel="noopener">${u.replace(/^https?:\/\/(www\.)?/, "")}</a>`;
    });
    s = s.replace(/(^|[\s(])((?:\d{1,2}:)?\d{1,2}:\d{2})(?=[\s).,]|$)/gm, (m, pre, t) => `${pre}<a href="#" data-action="seek" data-t="${secs(t)}">${t}</a>`);
    s = s.replace(/(^|\s)#([\p{L}\p{N}_]{2,60})/gu, (m, pre, tag) => `${pre}<a href="/results?search_query=${encodeURIComponent("#" + tag)}" data-link>#${tag}</a>`);
    return s;
  }

  // ------------------------------------------------------------------ toast + popover
  let toastT = 0;
  function toast(msg, action) {
    const t = $("#toast");
    t.innerHTML = `<span>${E(msg)}</span>${action ? `<a href="${E(action.href)}" data-link>${E(action.label)}</a>` : ""}`;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), action ? 5200 : 3200);
  }
  const pop = $("#pop");
  let popAnchor = null, popHandler = null;
  function openPop(anchor, content, onPick) {
    if (popAnchor === anchor && !pop.hidden) return closePop();
    pop.innerHTML = content; hydrate(pop);
    pop.hidden = false; popAnchor = anchor; popHandler = onPick;
    placePop(anchor);
  }
  function refreshPop(anchor, content) {        // swap the content of a pop that's still open for this anchor
    if (pop.hidden || popAnchor !== anchor) return false;
    pop.innerHTML = content; hydrate(pop); placePop(anchor);
    return true;
  }
  function placePop(anchor) {
    const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = Math.min(Math.max(8, r.right - pw), innerWidth - pw - 8);
    let top = r.bottom + 8;
    if (top + ph > innerHeight - 8) top = Math.max(8, r.top - ph - 8);
    pop.style.left = `${left}px`; pop.style.top = `${top}px`;
  }
  function closePop() { pop.hidden = true; popAnchor = null; popHandler = null; }
  pop.addEventListener("click", e => {
    const b = e.target.closest("button[data-v], a[data-v]");
    if (!b || b.disabled) return;
    e.preventDefault();
    const h = popHandler; closePop(); h && h(b.dataset.v, b);
  });
  document.addEventListener("pointerdown", e => { if (!pop.hidden && !pop.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) closePop(); }, true);
  main.addEventListener("scroll", () => { if (!pop.hidden) closePop(); }, { passive: true });

  // ------------------------------------------------------------------ cards
  function histFor(id) { return S.history.find(h => h.id === id); }
  function watchedBar(id) {
    const h = histFor(id);
    if (!h || !h.pos || !h.dur) return "";
    const p = Math.min(100, Math.round(h.pos / h.dur * 100));
    return p > 2 ? `<span class="watched"><b style="width:${p >= 95 ? 100 : p}%"></b></span>` : "";
  }
  const isSaved = id => S.saved.some(s => s.id === id);
  const thumbImg = (src, cls = "") => `<img class="${cls}" src="${E(src)}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.style.opacity=0">`;
  const chanLink = it => it.channelId ? `/channel/${it.channelId}` : `/results?search_query=${encodeURIComponent(it.channel || "")}`;
  function badgeHtml(it) {
    if (it.live) return `<span class="badge live">LIVE</span>`;
    return it.duration ? `<span class="badge">${E(it.duration)}</span>` : "";
  }
  const hoverActs = it => `<span class="hover-acts"><button type="button" data-action="save" data-vid="${E(it.id)}" class="${isSaved(it.id) ? "on" : ""}" aria-label="Save" title="Save">${svg(isSaved(it.id) ? "bookmarked" : "bookmark")}</button><button type="button" data-action="dl-menu" data-vid="${E(it.id)}" aria-label="Download" title="Download">${svg("download")}</button></span>`;
  function subLine(it) {
    const bits = [];
    if (it.views) bits.push(`<span>${E(viewsText(it.views))}</span>`);
    const when = it.published || (it.publishedAt ? ago(it.publishedAt) : "");
    if (when) bits.push(`<span class="${bits.length ? "dot" : ""}">${E(when)}</span>`);
    return bits.join("");
  }
  function videoCard(it, o = {}) {
    remember(it);
    const href = `/watch?v=${it.id}${o.list ? `&list=${o.list}` : ""}`;
    return `<div class="card video cv" data-vid="${E(it.id)}">
      <a class="thumb" href="${href}" data-link>${thumbImg(it.thumb)}${badgeHtml(it)}${watchedBar(it.id)}${hoverActs(it)}</a>
      <div class="meta">${it.avatar && !o.noAvatar ? `<a class="ava" href="${chanLink(it)}" data-link>${thumbImg(it.avatar)}</a>` : ""}
        <div class="meta-t"><a class="title" href="${href}" data-link title="${E(it.title)}">${E(it.title)}</a>
          <div class="sub">${it.channel && !o.noChannel ? `<a class="line" href="${chanLink(it)}" data-link>${E(it.channel)}</a>` : ""}${subLine(it)}</div></div></div></div>`;
  }
  function shortCard(it) {
    remember(it);
    return `<div class="card short cv" data-vid="${E(it.id)}"><a class="thumb" href="/shorts/${it.id}" data-link>${thumbImg(it.thumb || `https://i.ytimg.com/vi/${it.id}/oar2.jpg`)}${hoverActs(it)}</a>
      <a class="title" href="/shorts/${it.id}" data-link>${E(it.title)}</a><div class="sub">${E(viewsText(it.views))}</div></div>`;
  }
  function channelCard(it) {
    return `<div class="ch-card"><a class="ava" href="/channel/${it.id}" data-link>${thumbImg(it.thumb || it.avatar)}</a>
      <a class="title" href="/channel/${it.id}" data-link>${E(it.title)}</a><div class="sub">${E(it.handle || "")}${it.handle && it.subs ? " • " : ""}${E(it.subs || "")}</div>${subBtn(it)}</div>`;
  }
  function playlistCard(it) {
    const href = it.firstVideo ? `/watch?v=${it.firstVideo}&list=${it.id}` : `/playlist?list=${it.id}`;
    return `<div class="card playlist"><a class="thumb pl-thumb" href="${href}" data-link>${thumbImg(it.thumb)}<span class="badge">${svg("playlist")} ${E(it.count || "Playlist")}</span></a>
      <div class="meta"><div class="meta-t"><a class="title" href="${href}" data-link>${E(it.title)}</a>
      <div class="sub">${it.channel ? `<span class="line">${E(it.channel)}</span>` : ""}${it.mix ? "" : `<a href="/playlist?list=${it.id}" data-link>View full playlist</a>`}</div></div></div></div>`;
  }
  function rowItem(it, o = {}) {
    remember(it);
    if (it.type === "channel") {
      return `<div class="row channel cv"><a class="ch-pic" href="/channel/${it.id}" data-link>${thumbImg(it.thumb)}</a>
        <div><a class="title" href="/channel/${it.id}" data-link>${E(it.title)}</a><div class="sub">${E([it.handle, it.subs, it.videos].filter(Boolean).join(" • "))}</div>
        <div class="snip" style="margin:6px 0 12px">${E(it.desc || "")}</div>${subBtn(it)}</div></div>`;
    }
    if (it.type === "playlist") {
      const href = it.firstVideo ? `/watch?v=${it.firstVideo}&list=${it.id}` : `/playlist?list=${it.id}`;
      return `<div class="row playlist cv"><a class="thumb pl-thumb" href="${href}" data-link>${thumbImg(it.thumb)}<span class="badge">${svg("playlist")} ${E(it.count || "Playlist")}</span></a>
        <div><a class="title" href="${href}" data-link>${E(it.title)}</a><div class="sub">${E(it.channel || "")}</div>
        <div class="snip" style="margin-top:8px">${E(it.meta || "")}</div>${it.mix ? "" : `<a class="link-btn" href="/playlist?list=${it.id}" data-link style="margin-top:6px">View full playlist</a>`}</div></div>`;
    }
    const href = `/watch?v=${it.id}${o.list ? `&list=${o.list}` : ""}`;
    const compact = o.compact;
    return `<div class="row ${compact ? "compact" : ""} ${o.cur ? "cur" : ""} ${o.idx || o.cur ? "" : "cv"}" data-vid="${E(it.id)}">${o.idx ? `<span class="idx">${E(o.idx)}</span>` : ""}
      <a class="thumb" href="${href}" data-link>${thumbImg(it.thumb)}${badgeHtml(it)}${watchedBar(it.id)}${hoverActs(it)}</a>
      <div style="min-width:0"><a class="title" href="${href}" data-link title="${E(it.title)}">${E(it.title)}</a>
      ${compact ? `<div class="sub">${it.channel ? `<a class="line" href="${chanLink(it)}" data-link>${E(it.channel)}</a>` : ""}${subLine(it)}</div>`
        : `<div class="sub">${subLine(it)}</div>${it.channel ? `<a class="ch-line" href="${chanLink(it)}" data-link>${it.avatar ? thumbImg(it.avatar) : ""}<span>${E(it.channel)}</span></a>` : ""}<div class="snip">${E(it.snippet || "")}</div>`}
      </div></div>`;
  }
  // consecutive shorts in a list become one horizontal shelf
  function listHtml(items, o = {}) {
    let out = "", shorts = [];
    const flush = () => { if (shorts.length) { out += `<div class="shelf-shorts">${shorts.map(shortCard).join("")}</div>`; shorts = []; } };
    for (const it of items) {
      if (it.type === "short") { shorts.push(it); continue; }
      flush(); out += rowItem(it, o);
    }
    flush();
    return out;
  }
  function gridHtml(items, o = {}) {
    return items.map(it => it.type === "short" ? shortCard(it) : it.type === "channel" ? channelCard(it) : it.type === "playlist" ? playlistCard(it) : videoCard(it, o)).join("");
  }
  const skeletonGrid = (n = 12) => `<div class="grid">${Array.from({ length: n }, () => `<div class="card"><div class="thumb sk"></div><div class="sk sk-line" style="width:90%"></div><div class="sk sk-line" style="width:60%"></div></div>`).join("")}</div>`;
  const skeletonList = (n = 6) => `<div class="list">${Array.from({ length: n }, () => `<div class="row"><div class="thumb sk"></div><div><div class="sk sk-line" style="width:80%;height:18px"></div><div class="sk sk-line" style="width:40%"></div><div class="sk sk-line" style="width:60%"></div></div></div>`).join("")}</div>`;
  const errorBox = msg => `<div class="empty">${I("tv")}<h3>Something went wrong</h3><p>${E(msg)}</p><button class="btn" type="button" data-action="reload">${I("retry")} Try again</button></div>`;

  // subscribe button / state
  const isSub = id => S.subs.some(s => s.id === id);
  const subBtn = ch => `<button class="btn sm sub-btn ${isSub(ch.id) ? "on" : "primary"}" type="button" data-action="sub" data-cid="${E(ch.id)}" data-title="${E(ch.title || ch.channel || "")}" data-avatar="${E(ch.thumb || ch.avatar || "")}" data-handle="${E(ch.handle || "")}">${isSub(ch.id) ? `${I("check")} Subscribed` : "Subscribe"}</button>`;
  function toggleSub(ch) {
    const i = S.subs.findIndex(s => s.id === ch.id);
    if (i >= 0) { S.subs.splice(i, 1); toast(`Unsubscribed from ${ch.title}`); }
    else { S.subs.unshift({ id: ch.id, title: ch.title, avatar: ch.avatar || "", handle: ch.handle || "", added: Date.now() }); toast(`Subscribed to ${ch.title}`); }
    persist("subs");
    renderSideSubs();
    $$(`[data-action="sub"][data-cid="${CSS.escape(ch.id)}"]`).forEach(b => { const on = isSub(ch.id); b.classList.toggle("on", on); b.classList.toggle("primary", !on); b.innerHTML = on ? `${I("check")} Subscribed` : "Subscribe"; });
  }
  function updateSubMeta(ch) {           // keep names/avatars fresh when visiting a channel
    const s = S.subs.find(x => x.id === ch.id);
    if (s && ((ch.avatar && s.avatar !== ch.avatar) || (ch.title && s.title !== ch.title))) {
      s.avatar = ch.avatar || s.avatar; s.title = ch.title || s.title; s.handle = ch.handle || s.handle;
      persist("subs", 1500); renderSideSubs();
    }
  }
  function renderSideSubs() {
    const el = $("#side-subs");
    if (!S.subs.length) { el.innerHTML = `<div class="side-empty">Channels you subscribe to show up here.</div>`; return; }
    el.innerHTML = [...S.subs].sort((a, b) => a.title.localeCompare(b.title)).map(s =>
      `<a href="/channel/${s.id}" data-link data-cid="${E(s.id)}">${s.avatar ? `<img src="${E(s.avatar)}" alt="" loading="lazy">` : `<img alt="" src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><rect width='24' height='24' fill='#7a5cff'/><text x='12' y='16.5' font-family='sans-serif' font-size='12' fill='#fff' text-anchor='middle'>${E((s.title || "?")[0].toUpperCase())}</text></svg>`)}">`}<span>${E(s.title)}</span></a>`).join("");
  }

  // saved
  function toggleSave(it) {
    const i = S.saved.findIndex(s => s.id === it.id);
    if (i >= 0) { S.saved.splice(i, 1); toast("Removed from Saved"); }
    else {
      S.saved.unshift({ id: it.id, title: it.title, thumb: it.thumb, channel: it.channel, channelId: it.channelId, duration: it.duration, added: Date.now() });
      toast("Saved", { label: "View", href: "/feed/saved" });
    }
    persist("saved");
    $$(`[data-action="save"][data-vid="${CSS.escape(it.id)}"]`).forEach(b => {
      const on = isSaved(it.id); b.classList.toggle("on", on);
      if (b.classList.contains("btn")) b.innerHTML = `${I(on ? "bookmarked" : "bookmark")} ${on ? "Saved" : "Save"}`;
      else if (b.classList.contains("sv-act")) b.innerHTML = `<span class="sv-ab">${svg(on ? "bookmarked" : "bookmark")}</span><small>${on ? "Saved" : "Save"}</small>`;
      else b.innerHTML = svg(on ? "bookmarked" : "bookmark");
    });
  }

  // ------------------------------------------------------------------ downloads
  async function tools(force) {
    if (!S.tools || force) { try { const d = await api("/api/downloads"); S.tools = d.tools; updateDlIndicator(d.jobs); } catch (e) { S.tools = S.tools || { ffmpeg: false }; } }
    return S.tools;
  }
  const qLabel = q => +q >= 4320 ? "8K · 4320p" : +q >= 2160 ? "4K · 2160p" : +q >= 1440 ? "2K · 1440p" : `${q}p`;
  // dls: what /api/play says this video can be downloaded as ({video:[{q,size,fps}], audio}); undefined = still checking.
  // o.batch: a playlist / several videos, where each one gets this quality or the closest it has.
  function dlMenuHtml(t, dls, o = {}) {
    const ff = t && t.ffmpeg, da = S.settings.audioFormat || "m4a";
    const sz = n => n ? `≈ ${bytes(n)}` : "";
    let vids;
    if (dls === undefined) vids = `<div class="pop-note dl-checking">Checking which qualities ${o.batch ? "these videos have" : "this video has"}…</div>`;
    else if (!ff) vids = `<button type="button" data-v="video:best">${I("film")} MP4 <small>single file, usually 360p</small></button>`;
    else if (!dls || !dls.video || !dls.video.length) vids = `<button type="button" data-v="video:best">${I("film")} Best available <small>MP4</small></button>`;
    else {
      const pref = S.settings.videoQuality || "best", list = dls.video;
      const def = pref === "best" ? list[0].q : (list.find(x => x.q <= +pref) || list[list.length - 1]).q;
      vids = list.map(x => `<button type="button" data-v="video:${x.q}">${I("film")} ${o.batch && x === list[0] ? "Up to " : ""}${qLabel(x.q)}${x.fps >= 48 ? `<sup>${x.fps}</sup>` : ""}
        <small>${x.q === def ? "default" : ""}${x.q === def && x.size ? " · " : ""}${sz(x.size)}</small></button>`).join("");
    }
    const asz = dls && dls.audio ? sz(dls.audio) : "";
    const a = (f, label, note, need) => `<button type="button" data-v="audio:${f}" ${need && !ff ? "disabled" : ""}>${I("music")} ${label} <small>${da === f ? "default · " : ""}${note}</small></button>`;
    return `<div class="pop-h">Video${o.batch && dls && dls.video && dls.video.length ? " <small>each at this or the closest it has</small>" : ""}</div>${vids}
      <div class="pop-sep"></div><div class="pop-h">Audio</div>
      ${a("m4a", "M4A", asz || "AAC, original", false)}${a("mp3", "MP3", "converted", true)}${a("opus", "Opus", "original")}
      ${ff ? "" : `<div class="pop-sep"></div><div class="pop-note">HD video and MP3 need ffmpeg. <a href="/downloads" data-link>Install it</a> in one click.</div>`}`;
  }
  const dlInfo = id => apiGet(`/api/play?v=${encodeURIComponent(id)}`, 30 * 60e3).then(d => d.downloads || null, () => null);
  // several videos: ask about the first few and offer the qualities any of them has
  async function dlInfoMany(ids) {
    const all = (await Promise.all(ids.slice(0, 4).map(dlInfo))).filter(Boolean);
    if (!all.length) return null;
    const qs = [...new Set(all.flatMap(d => d.video.map(x => x.q)))].sort((a, b) => b - a);
    return { video: qs.map(q => ({ q, size: 0 })), audio: 0 };
  }
  async function openDlMenu(anchor, it) {
    const t = await tools();
    const pick = v => { const [kind, quality] = v.split(":"); queueDownload(it, kind, quality); };
    openPop(anchor, dlMenuHtml(t, undefined), pick);
    const dls = await dlInfo(it.id);
    refreshPop(anchor, dlMenuHtml(t, dls));
  }
  async function openBatchDlMenu(anchor, head, ids, onPick) {
    const t = await tools();
    openPop(anchor, head + dlMenuHtml(t, undefined, { batch: true }), onPick);
    const dls = await dlInfoMany(ids);
    refreshPop(anchor, head + dlMenuHtml(t, dls, { batch: true }));
  }
  async function queueDownload(it, kind, quality, quiet) {
    try {
      await api("/api/downloads", { json: { videoId: it.id, kind, quality, title: it.title || "", thumb: it.thumb || "", channel: it.channel || "" } });
      if (!quiet) toast(`Downloading ${kind === "audio" ? quality.toUpperCase() : quality === "best" ? "video" : quality + "p"}: ${it.title || it.id}`, { label: "View", href: "/downloads" });
      pollDownloads(true);
    } catch (e) { toast(e.message); }
  }
  async function downloadPlaylist(kind, quality, getAll, getCont, info) {
    let all = getAll().slice(), cont = getCont ? getCont() : null, pages = 0;
    try {
      if (cont) toast(`Getting the whole playlist…`);
      while (cont && pages++ < 50) {                 // pages the list hasn't scrolled to yet (100 videos each)
        const r = await api(`/api/playlist?list=${encodeURIComponent(info.id)}&cont=${encodeURIComponent(cont)}`);
        all = all.concat(r.items || []); cont = r.cont;
      }
      const seen = new Set();
      const items = all.filter(x => x && /^[\w-]{11}$/.test(x.id || "") && x.type !== "playlist" && x.type !== "channel" && !seen.has(x.id) && seen.add(x.id))
        .map(x => ({ id: x.id, title: x.title || "", thumb: x.thumb || "", channel: x.channel || "" }));
      if (!items.length) return toast("Nothing in this playlist can be downloaded.");
      const r = await api("/api/downloads/batch", { json: { items, kind, quality, group: info.title || "Playlist" } });
      toast(`Downloading ${plural(r.queued, kind === "audio" ? "track" : "video")} from “${info.title || "playlist"}”`, { label: "View", href: "/downloads" });
      pollDownloads(true);
    } catch (e) { toast(e.message); }
  }
  let dlPollT = 0, dlJobs = [];
  async function pollDownloads(now) {
    clearTimeout(dlPollT);
    const run = async () => {
      let d;
      try { d = await api("/api/downloads"); } catch (e) { dlPollT = setTimeout(run, 4000); return; }
      S.tools = d.tools;
      updateDlIndicator(d.jobs);
      if (route.name === "downloads") renderDownloads(d);
      const active = d.jobs.some(j => ["queued", "downloading", "processing"].includes(j.status)) || d.tools.task.status === "running";
      if (active || route.name === "downloads") dlPollT = setTimeout(run, active ? 900 : 4000);
    };
    if (now) run(); else dlPollT = setTimeout(run, 900);
  }
  function updateDlIndicator(jobs) {
    dlJobs = jobs || [];
    const active = dlJobs.filter(j => ["queued", "downloading", "processing"].includes(j.status));
    const badge = $("#dl-badge"), ind = $("#dl-ind");
    badge.hidden = !active.length; badge.textContent = active.length;
    ind.hidden = !active.length;
    if (active.length) ind.style.setProperty("--p", Math.round(active.reduce((a, j) => a + (j.progress || 0), 0) / active.length * 100));
  }

  // ------------------------------------------------------------------ player (our own: <video> + hls.js, see player.js)
  const host = $("#player-host");
  const Pl = { id: null, data: null, queue: null, list: null, related: [], shuffle: false, startAt: 0 };
  function setPlaying(on) {
    if (on) html.dataset.playing = ""; else delete html.dataset.playing;
    fxPause("playing", on);                   // background rests while a video plays
  }
  const TP = window.TubePlayer($("#tp"), {
    fsEl: host,
    desktop: html.dataset.app === "desktop",
    onState: setPlaying,
    onEnded: () => onEnded(),
    hasNext: () => !!nextItem(),
    onNext: () => goNext(),
    onTheater: () => setTheater(!html.hasAttribute("data-theater"), true),
  });
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const GLIDE = { duration: 380, easing: "cubic-bezier(.22, .8, .24, 1)" };
  function setTheater(on, animate) {
    // Animated (FLIP): measure where things are, switch the layout, then let the player glide to its new box
    // while the details and Up next slide from where they were. Nothing animates in a loop afterwards.
    const anim = animate && route.name === "watch" && !reduceMotion.matches && innerWidth > 1080 && !host.classList.contains("mini");
    const parts = anim ? [$("#w-info"), $(".w-side")].filter(Boolean) : [];
    const before = parts.map(el => el.getBoundingClientRect());
    const box = () => ({ top: host.style.top, left: host.style.left, width: host.style.width, height: host.style.height });
    const hostBefore = anim ? box() : null;
    if (on) html.dataset.theater = ""; else delete html.dataset.theater;
    try { localStorage.setItem("theater", on ? "1" : ""); } catch (e) {}
    TP.setTheater(on);
    if (!anim) { schedulePlace(); return; }
    placePlayer();
    const hostAfter = box();
    if (host._glide) host._glide.cancel();
    if (hostBefore.width && hostAfter.width && hostBefore.width + hostBefore.height !== hostAfter.width + hostAfter.height) {
      host._glide = host.animate([hostBefore, hostAfter], GLIDE);   // the real box, so the controls never stretch
      host._glide.onfinish = host._glide.oncancel = () => { host._glide = null; };
    }
    parts.forEach((el, k) => {
      const a = before[k], b = el.getBoundingClientRect();
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) < 2) return;
      if (el._glide) el._glide.cancel();
      const far = Math.abs(dx) > b.width * 0.6;      // jumping column: fade in from just above instead of flying across
      el._glide = el.animate(far
        ? [{ opacity: 0, transform: `translateY(${Math.sign(dy || 1) * -28}px)` }, { opacity: 1, transform: "none" }]
        : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], GLIDE);
    });
  }
  function playerLoad(id, start) {
    Pl.id = id;
    host.hidden = false;
    const h = histFor(id);
    TP.load(id, start || 0, h ? { title: h.title, channel: h.channel, duration: h.dur } : {});
  }
  const curTime = () => TP.time();
  function seek(t) {
    TP.seek(t, true);
    main.scrollTo({ top: 0, behavior: "smooth" });
  }
  function closePlayer() {
    saveProgress();
    TP.stop();
    Pl.id = null; Pl.data = null; setPlaying(false);
    host.hidden = true; host.classList.remove("mini"); TP.setMini(false);
  }
  function nextItem() {
    const q = Pl.queue;
    if (q && q.length) {
      const i = q.findIndex(x => x.id === Pl.id);
      if (Pl.shuffle) { const rest = q.filter(x => x.id !== Pl.id); if (rest.length) return rest[Math.floor(Math.random() * rest.length)]; }
      if (i >= 0 && i < q.length - 1) return q[i + 1];
      if (i < 0) return q[0];
      return null;
    }
    if (S.settings.autoplay === false) return null;
    const recent = new Set(S.history.slice(0, 30).map(h => h.id));
    return Pl.related.find(r => r.type === "video" && !r.live && !recent.has(r.id)) || null;
  }
  function onEnded() { saveProgress(true); goNext(); }
  async function goNext() {
    saveProgress();
    const n = nextItem();
    if (!n) return;
    const url = `/watch?v=${n.id}${Pl.list ? `&list=${Pl.list}` : ""}`;
    if (route.name === "watch") return navigate(url);
    try {                           // mini player: keep going without leaving the current page
      const d = await apiGet(U.video(n.id, Pl.list));
      openVideo(d, 0);
    } catch (e) { toast(e.message); }
  }
  function openVideo(d, start) {
    Pl.data = d; Pl.related = d.related || [];
    if (d.playlist && d.playlist.items.length) { Pl.queue = d.playlist.items; Pl.list = d.playlist.id; }
    else if (!Pl.list) Pl.queue = null;
    Pl.startAt = start || 0;
    addHistory(d);
    if (Pl.id !== d.id) playerLoad(d.id, start);
    TP.setMeta({ title: d.title, channel: d.channel, duration: d.lengthSeconds || 0 });
    $("#mini-title").textContent = d.title;
    $("#mini-title").setAttribute("href", `/watch?v=${d.id}${Pl.list ? `&list=${Pl.list}` : ""}`);
    placePlayer();
  }
  let placeKey = "";
  function placePlayer() {
    if (!Pl.id) { host.hidden = true; placeKey = ""; return; }
    host.hidden = false;
    const slot = $("#player-slot");
    let k, st;
    if (slot && slot.dataset.vid === Pl.id) {
      st = { top: `${slot.offsetTop}px`, left: `${slot.offsetLeft}px`, width: `${slot.offsetWidth}px`, height: `${slot.offsetHeight}px` };
      k = "full" + st.top + st.left + st.width + st.height;
      if (k !== placeKey) { host.classList.remove("mini"); TP.setMini(false); Object.assign(host.style, st); }
    } else {
      k = "mini";
      if (k !== placeKey) { TP.exitFs(); host.classList.add("mini"); TP.setMini(true); Object.assign(host.style, { top: "", left: "", width: "", height: "" }); }
    }
    placeKey = k;
  }
  let placeRaf = 0;
  const schedulePlace = () => { if (!placeRaf) placeRaf = requestAnimationFrame(() => { placeRaf = 0; placePlayer(); }); };
  const viewRO = new ResizeObserver(() => { if (route.name === "watch") schedulePlace(); });
  viewRO.observe(viewEl);
  try { if (localStorage.getItem("theater")) setTheater(true); } catch (e) {}
  addEventListener("resize", schedulePlace);

  // watch history + resume position
  function addHistory(d) {
    const prev = histFor(d.id);
    const entry = { id: d.id, title: d.title, thumb: `https://i.ytimg.com/vi/${d.id}/mqdefault.jpg`, channel: d.channel, channelId: d.channelId,
      duration: d.lengthSeconds ? hms(d.lengthSeconds) : "", dur: d.lengthSeconds || 0, pos: prev ? prev.pos : 0, at: Date.now() };
    S.history = [entry, ...S.history.filter(h => h.id !== d.id)].slice(0, 500);
    persist("history", 1500);
  }
  function saveProgress(ended) {
    if (!Pl.id) return;
    const h = histFor(Pl.id); if (!h) return;
    const t = curTime();
    if (ended) h.pos = h.dur || t; else if (t > 1) h.pos = Math.floor(t);
    persist("history", 4000);
  }
  setInterval(() => { if (Pl.id && TP.playing) saveProgress(); }, 10000);
  addEventListener("beforeunload", saveProgress);

  // ------------------------------------------------------------------ background effect
  const fx = { bg: null };
  const NEON = { colors: ["#a6f3fa", "#ea6fe0", "#6fd6f7", "#d351b6", "#5aaef0"], cellSize: 16, depth: 12, tilt: 25, turn: 0, perspective: 60, sway: 0.5,
    density: 0.1, speed: 0.15, trails: 0.25, glow: 0.75, scramble: 0.5, fade: 0.75, aberration: 0.5, mouseInteraction: true, burstOnClick: true, dpr: 0.4, maxFps: 30 };
  // It sits behind tinted glass, so a low internal resolution is invisible (and softens it like frosted glass would).
  const LEVELS = [{ dpr: 0.4, maxFps: 30 }, { dpr: 0.33, maxFps: 30 }, { dpr: 0.28, maxFps: 24 }];
  let qLevel = 0;
  try { qLevel = Math.min(LEVELS.length - 1, parseInt(localStorage.getItem("tube-fxq"), 10) || 0); } catch (e) {}
  // The animation stops completely (no frames, no mouse reaction) while any of these hold: a video is playing,
  // the page is scrolling, or the window isn't focused.
  const fxHold = new Set();
  function fxPause(reason, on) {
    const before = fxHold.size;
    if (on) fxHold.add(reason); else fxHold.delete(reason);
    if (fx.bg && (before === 0) !== (fxHold.size === 0)) fx.bg.set({ paused: fxHold.size > 0, mouseInteraction: fxHold.size === 0 });
  }
  addEventListener("blur", () => fxPause("blur", true));
  addEventListener("focus", () => fxPause("blur", false));
  let scrollT = 0;
  main.addEventListener("scroll", () => {
    if (!scrollT) fxPause("scroll", true);
    clearTimeout(scrollT);
    scrollT = setTimeout(() => { scrollT = 0; fxPause("scroll", false); }, 160);
  }, { passive: true });
  function mountFx() {
    if (fx.bg || html.dataset.fx === "off" || !window.NeonGlyphs) return;
    try { fx.bg = window.NeonGlyphs($("#fx-bg"), Object.assign({}, NEON, LEVELS[qLevel], { lightMode: html.dataset.theme === "light", paused: fxHold.size > 0, mouseInteraction: fxHold.size === 0 })); }
    catch (e) { fx.bg = null; }
    governor();
  }
  function unmountFx() { if (fx.bg) { fx.bg.destroy(); fx.bg = null; } }
  function governor() {                 // drop resolution / frame rate if the machine can't keep up
    let samples = [], prev = 0, good = 0;
    const tick = now => {
      if (!fx.bg || document.hidden || fxHold.size) { prev = 0; samples = []; return setTimeout(() => requestAnimationFrame(tick), 1500); }
      if (prev) samples.push(now - prev);
      prev = now;
      if (samples.length >= 120) {
        samples.sort((a, b) => a - b);
        const p75 = samples[Math.floor(samples.length * .75)]; samples = [];
        if (p75 > 22 && qLevel < LEVELS.length - 1) { qLevel++; fx.bg.set(LEVELS[qLevel]); good = 0; try { localStorage.setItem("tube-fxq", qLevel); } catch (e) {} }
        else if (++good >= 3) return;
      }
      requestAnimationFrame(tick);
    };
    setTimeout(() => requestAnimationFrame(tick), 2500);
  }

  // ------------------------------------------------------------------ router
  const route = { name: "", tok: 0, cleanups: [], el: null, key: null, url: "", done: false };
  const viewCache = new Map();          // history key -> rendered page (DOM, scroll, observers), for instant back/forward
  const CACHEABLE = new Set(["home", "search", "channel", "playlist", "subscriptions", "playables"]);
  const scrollPos = new Map();
  const ROUTES = [
    [/^\/$/, "home", viewHome],
    [/^\/results$/, "search", viewSearch],
    [/^\/watch$/, "watch", viewWatch],
    [/^\/shorts(?:\/([\w-]{11}))?$/, "shorts", viewShorts],
    [/^\/channel\/(UC[\w-]{22})(?:\/(\w+))?\/?$/, "channel", viewChannel],
    [/^\/(@[^/]+)(?:\/(\w+))?\/?$/, "channel", viewChannel],
    [/^\/playlist$/, "playlist", viewPlaylist],
    [/^\/feed\/subscriptions$/, "subscriptions", viewSubs],
    [/^\/feed\/history$/, "history", viewHistory],
    [/^\/feed\/saved$/, "saved", viewSaved],
    [/^\/downloads$/, "downloads", viewDownloads],
    [/^\/playables$/, "playables", viewPlayables],
    [/^\/playables\/(Ugkx[\w-]{20,60})$/, "game", viewGame],
    [/^\/settings$/, "settings", viewSettings],
  ];
  function navigate(url, o = {}) {
    closePop(); hideSuggest();
    const cur = location.pathname + location.search;
    scrollPos.set(history.state && history.state.k, main.scrollTop);
    if (url === cur && !o.force) { main.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const st = { k: Math.random().toString(36).slice(2) };
    if (o.replace) history.replaceState(st, "", url); else history.pushState(st, "", url);
    render(0);
  }
  addEventListener("popstate", () => { closePop(); hideSuggest(); render(scrollPos.get(history.state && history.state.k) || 0, true); });
  const runCleanups = list => list.forEach(f => { try { f(); } catch (e) {} });
  function swapView(el) {
    viewEl.removeAttribute("id");
    viewEl.replaceWith(el);
    el.id = "view";
    viewRO.unobserve(viewEl); viewRO.observe(el);
    viewEl = el;
  }
  function highlightNav(name, m) {
    $$("[data-nav]").forEach(a => a.classList.toggle("on", a.dataset.nav === (name === "game" ? "playables" : name)));
    $$("#side-subs a").forEach(a => a.classList.toggle("on", name === "channel" && (m && m[1] === a.dataset.cid)));
  }
  function render(scrollTo, fromPop) {
    // keep the page we're leaving (if it finished loading) so Back can show it again instantly
    if (route.el && route.key && route.done && CACHEABLE.has(route.name) && route.key !== (history.state && history.state.k)) {
      viewCache.delete(route.key);
      viewCache.set(route.key, { el: route.el, cleanups: route.cleanups, name: route.name, m: route.m, title: document.title, url: route.url, scroll: main.scrollTop });
      while (viewCache.size > 6) { const [k, v] = viewCache.entries().next().value; viewCache.delete(k); runCleanups(v.cleanups); }
    } else runCleanups(route.cleanups);
    route.cleanups = [];
    const tok = ++route.tok;
    const key = history.state && history.state.k;
    const url = location.pathname + location.search;
    const cached = fromPop && key ? viewCache.get(key) : null;
    if (cached && cached.url === url) {
      viewCache.delete(key);
      Object.assign(route, { name: cached.name, m: cached.m, el: cached.el, key, url, done: true, cleanups: cached.cleanups });
      swapView(cached.el);
      document.title = cached.title;
      highlightNav(cached.name, cached.m);
      if (cached.name === "search") $("#q").value = new URLSearchParams(location.search).get("search_query") || ""; else $("#q").value = "";
      main.scrollTop = cached.scroll;
      placePlayer();
      return;
    }
    const el = document.createElement("div");
    el.className = "view";
    swapView(el);
    Object.assign(route, { el, key, url, done: false });
    const path = location.pathname.replace(/\/+$/, "") || "/";
    const q = Object.fromEntries(new URLSearchParams(location.search));
    let hit = null;
    for (const [re, name, fn] of ROUTES) { const m = path.match(re); if (m) { hit = { name, fn, m }; break; } }
    if (!hit) hit = { name: "home", fn: viewHome, m: [] };
    const prevName = route.name;
    route.name = hit.name; route.m = hit.m;
    highlightNav(hit.name, hit.m);
    if (hit.name !== "search") $("#q").value = "";
    if (hit.name !== "watch" || prevName !== "watch") el.classList.add("enter");
    // a page is "live" while it's the one on screen and no newer navigation started
    const ctx = { m: hit.m, q, tok, el, live: () => tok === route.tok && el.isConnected };
    Promise.resolve(hit.fn(hit.m, q, ctx)).catch(e => { if (ctx.live()) viewEl.innerHTML = errorBox(e.message); }).finally(() => {
      if (!ctx.live()) return;
      route.done = true;
      hydrate(viewEl);
      placePlayer();
      if (scrollTo) main.scrollTop = scrollTo;   // restore after the content exists (before, it would clamp to 0)
    });
    main.scrollTop = scrollTo || 0;
    if (hit.name !== "watch") placePlayer();
    if (hit.name === "downloads") pollDownloads(true);
  }
  function setView(h) { viewEl.innerHTML = h; hydrate(viewEl); }
  function title(t) { document.title = t ? `${t} - Tube` : "Tube"; }

  // infinite scrolling: calls load(cont) when the sentinel gets near the viewport
  function infinite(container, cont, load, ctx, render) {
    if (!cont) return;
    const sentinel = document.createElement("div");
    sentinel.className = "loading-more";
    sentinel.innerHTML = `<div class="spin"></div>`;
    container.after(sentinel);
    let busy = false;
    const io = new IntersectionObserver(async en => {
      if (!en.some(x => x.isIntersecting) || busy || !cont) return;
      busy = true; sentinel.classList.add("busy");
      try {
        const d = await load(cont);
        if (container.isConnected) {
          cont = d.cont;
          container.insertAdjacentHTML("beforeend", render(d.items || [], d));
          hydrate(container);
        }
      } catch (e) { cont = null; toast(e.message); }
      busy = false; sentinel.classList.remove("busy");
      if (!cont) { io.disconnect(); sentinel.remove(); }
    }, { root: main, rootMargin: "900px 0px" });
    io.observe(sentinel);
    route.cleanups.push(() => io.disconnect());
  }

  // ------------------------------------------------------------------ views
  let homeCache = null;
  let homeTopics = null;
  async function viewHome(m, q, ctx) {
    const topic = q.topic || "";
    title("");
    if (!homeTopics) api("/api/topics").then(t => { homeTopics = t; const c = ctx.live() && viewEl.querySelector(".chips"); if (c) c.outerHTML = chipsHtml(t); }).catch(() => {});
    const chipsHtml = tps => `<div class="chips sticky">${[{ key: "", title: "All" }, ...(tps || [])].map(t => `<a class="chip ${t.key === topic ? "on" : ""}" href="/${t.key ? `?topic=${t.key}` : ""}" data-link>${E(t.title)}</a>`).join("")}</div>`;
    if (topic) {
      setView(chipsHtml(homeTopics || [{ key: topic, title: topic }]) + skeletonGrid());
      const d = await apiGet(`/api/topic?key=${encodeURIComponent(topic)}`, 600e3);
      if (!ctx.live()) return;
      setView(chipsHtml(homeTopics || [{ key: topic, title: topic }]) + `<div class="grid" id="g">${gridHtml(d.items)}</div>`);
      infinite($("#g"), d.cont, c => api(`/api/topic?key=${topic}&cont=${encodeURIComponent(c)}`), ctx, gridHtml);
      return;
    }
    // "All": one mixed feed like YouTube's home. What you watched steers it, new uploads from your
    // subscriptions are sprinkled in, and a Shorts shelf shows up every page.
    setView(chipsHtml(homeTopics) + skeletonGrid(12).replace('class="grid"', 'class="grid feed" id="feed"'));
    const seeds = [...new Set(S.history.filter(h => h.id).map(h => h.id))].slice(0, 12);
    const subsP = S.subs.length ? Promise.race([api("/api/feed", { json: { channels: S.subs.map(s => s.id) } }).catch(() => null), new Promise(r => setTimeout(() => r(null), 3500))]) : Promise.resolve(null);
    const [d, subs] = await Promise.all([api(`/api/mix?seeds=${seeds.join(",")}`), subsP]);
    if (!ctx.live()) return;
    const items = d.items.slice();
    if (subs && subs.items) {
      const have = new Set(items.map(x => x.id));
      subs.items.filter(i => i.type === "video" && !have.has(i.id) && !histFor(i.id)).slice(0, 8)
        .forEach((v, k) => items.splice(Math.min(items.length, 1 + k * 3), 0, v));
    }
    const g = $("#feed");
    if (!items.length && !(d.shorts || []).length) { g.outerHTML = `<div class="empty">${I("tv")}<h3>Nothing to show</h3><p>YouTube didn't return anything. Try again in a moment.</p></div>`; hydrate(viewEl); return; }
    g.innerHTML = feedHtml(items, d.shorts, 0, g);
    hydrate(g);
    let page = 0;
    infinite(g, d.cont, c => api(`/api/mix?cursor=${encodeURIComponent(c)}`), ctx, (its, r) => feedHtml(its, r && r.shorts, ++page, g));
  }
  // a Shorts shelf spans the whole grid row; it lands after two rows (first page) or three (later pages)
  function feedHtml(items, shorts, page, g) {
    const cols = Math.max(1, getComputedStyle(g).gridTemplateColumns.split(" ").filter(Boolean).length);
    const out = items.map(v => v.type === "short" ? "" : v.type === "playlist" ? playlistCard(v) : videoCard(v)).filter(Boolean);
    if (shorts && shorts.length) out.splice(Math.min(cols * (page ? 3 : 2), out.length), 0, shortsShelf(shorts));
    return out.join("");
  }
  function shortsShelf(shorts, cls = "") {
    return `<section class="shelf shorts-shelf ${cls}"><div class="sec-h"><h2><span class="sh-ic">${svg("shorts")}</span>Shorts</h2><div class="shelf-nav"><button class="ib sm" type="button" data-action="shelf" data-dir="-1" aria-label="Scroll left">${I("left")}</button><button class="ib sm" type="button" data-action="shelf" data-dir="1" aria-label="Scroll right">${I("right")}</button></div></div><div class="shelf-track shorts-track">${shorts.map(shortCard).join("")}</div></section>`;
  }
  function shelfHtml(name, cards, more) {
    return `<section class="shelf cv"><div class="sec-h"><h2>${E(name)}</h2><div class="shelf-nav"><button class="ib sm" type="button" data-action="shelf" data-dir="-1" aria-label="Scroll left">${I("left")}</button><button class="ib sm" type="button" data-action="shelf" data-dir="1" aria-label="Scroll right">${I("right")}</button></div>${more ? `<a class="more" href="${more}" data-link>See all</a>` : ""}</div><div class="shelf-track">${cards.join("")}</div></section>`;
  }

  const FILTERS = {
    type: [["", "All"], ["video", "Videos"], ["channel", "Channels"], ["playlist", "Playlists"], ["movie", "Movies"]],
    date: [["", "Any time"], ["hour", "Last hour"], ["today", "Today"], ["week", "This week"], ["month", "This month"], ["year", "This year"]],
    duration: [["", "Any length"], ["short", "Under 4 minutes"], ["medium", "4–20 minutes"], ["long", "Over 20 minutes"]],
    sort: [["", "Relevance"], ["date", "Upload date"], ["views", "View count"], ["rating", "Rating"]],
  };
  async function viewSearch(m, q, ctx) {
    const query = (q.search_query || q.q || "").trim();
    $("#q").value = query;
    title(query);
    if (!query) { setView(`<div class="empty">${I("search")}<h3>Search YouTube</h3><p>Type something in the box above, or paste a link to a video, channel or playlist.</p></div>`); return; }
    const params = new URLSearchParams({ q: query });
    ["type", "date", "duration", "sort"].forEach(k => q[k] && params.set(k, q[k]));
    const link = (k, v) => { const p = new URLSearchParams(location.search); if (v) p.set(k, v); else p.delete(k); return `/results?${p}`; };
    const active = ["date", "duration", "sort"].filter(k => q[k]).length;
    const chips = `<div class="chips sticky">${FILTERS.type.map(([v, l]) => `<a class="chip ${(q.type || "") === v ? "on" : ""}" href="${link("type", v)}" data-link>${l}</a>`).join("")}
      <button class="chip" type="button" data-action="filters">${I("filter")} Filters${active ? ` · ${active}` : ""}</button></div>`;
    setView(chips + skeletonList());
    const d = await apiGet(`/api/search?${params}`);
    if (!ctx.live()) return;
    const corrected = d.corrected ? `<p class="muted" style="margin:0 0 14px">Showing results for <a href="/results?search_query=${encodeURIComponent(d.corrected)}" data-link style="color:var(--cyan)">${E(d.corrected)}</a></p>` : "";
    setView(chips + corrected + (d.items.length ? `<div class="list" id="res">${listHtml(d.items)}</div>` : `<div class="empty">${I("search")}<h3>No results</h3><p>Try different words or fewer filters.</p></div>`));
    infinite($("#res"), d.cont, c => api(`/api/search?cont=${encodeURIComponent(c)}`), ctx, listHtml);
  }
  function filtersPop(anchor) {
    const q = Object.fromEntries(new URLSearchParams(location.search));
    const sec = (k, label) => `<div class="pop-h">${label}</div>` + FILTERS[k].map(([v, l]) => `<button type="button" data-v="${k}:${v}">${(q[k] || "") === v ? I("check") : `<i data-icon></i>`} ${l}</button>`).join("");
    openPop(anchor, sec("sort", "Sort by") + `<div class="pop-sep"></div>` + sec("date", "Upload date") + `<div class="pop-sep"></div>` + sec("duration", "Duration"), v => {
      const [k, val] = v.split(":"); const p = new URLSearchParams(location.search);
      if (val) p.set(k, val); else p.delete(k);
      navigate(`/results?${p}`, { replace: true });
    });
  }

  async function viewWatch(m, q, ctx) {
    const id = q.v;
    if (!/^[\w-]{11}$/.test(id || "")) { setView(errorBox("That isn't a valid video link.")); return; }
    const list = q.list || null;
    if (list !== Pl.list) { Pl.list = list; Pl.queue = null; Pl.shuffle = false; }
    const start = q.t ? (/^\d+$/.test(q.t) ? +q.t : secs(q.t.replace(/[hm]/g, ":").replace(/s$/, ""))) : null;
    const same = Pl.id === id && Pl.data;
    setView(`<div class="watch"><div class="w-primary"><div class="player-slot" id="player-slot" data-vid="${E(id)}"></div><div id="w-info">${same ? "" : `<div class="sk sk-line" style="height:24px;width:70%;margin-top:16px"></div><div class="sk sk-line" style="width:40%"></div>`}</div></div><aside class="w-side" id="w-side">${same ? "" : skeletonList(6).replace('class="list"', 'class="list compact-sk"')}</aside></div>`);
    // start playback straight away; details arrive in parallel
    if (!same) {
      const h = histFor(id);
      const resume = start ?? (h && h.pos > 15 && h.dur && h.pos < h.dur - 15 ? h.pos : 0);
      Pl.startAt = resume;
      playerLoad(id, resume);
      $("#mini-title").textContent = "";
    } else if (start != null) seek(start);
    placePlayer();
    let d;
    try { d = same ? Pl.data : await apiGet(U.video(id, list)); }
    catch (e) { if (ctx.live()) $("#w-info").innerHTML = `<div class="err" style="margin-top:16px">${E(e.message)}</div>`; return; }
    if (!ctx.live()) return;
    if (!same) openVideo(d, Pl.startAt);
    title(d.title);
    renderWatch(d, ctx);
  }
  function renderWatch(d, ctx) {
    remember({ id: d.id, title: d.title, thumb: `https://i.ytimg.com/vi/${d.id}/mqdefault.jpg`, channel: d.channel, channelId: d.channelId, duration: d.lengthSeconds ? hms(d.lengthSeconds) : "" });
    const ch = { id: d.channelId, title: d.channel, avatar: d.avatar, handle: d.handle };
    const meta = [d.views, d.date || d.relativeDate].filter(Boolean).map(E).join(" • ");
    $("#w-info").innerHTML = `<h1 class="w-title">${E(d.title)}</h1>
      <div class="w-bar"><div class="w-chan"><a class="ava ${d.avatar ? "" : "letter"}" href="/channel/${E(d.channelId)}" data-link>${d.avatar ? thumbImg(d.avatar) : E((d.channel || "?")[0].toUpperCase())}</a>
        <div style="min-width:0"><a class="n" href="/channel/${E(d.channelId)}" data-link>${E(d.channel)}${d.verified ? `<span class="verified">${svg("verified")}</span>` : ""}</a><div class="s">${E(d.subs)}</div></div>
        ${d.channelId ? subBtn(ch) : ""}</div>
        <div class="w-acts">${d.likes ? `<span class="btn" title="Likes">${I("thumb")} ${E(d.likes)}</span>` : ""}
          <button class="btn ${isSaved(d.id) ? "on" : ""}" type="button" data-action="save" data-vid="${E(d.id)}">${I(isSaved(d.id) ? "bookmarked" : "bookmark")} ${isSaved(d.id) ? "Saved" : "Save"}</button>
          <button class="btn" type="button" data-action="share" data-vid="${E(d.id)}">${I("share")} Share</button>
          <button class="btn grad" type="button" data-action="dl-menu" data-vid="${E(d.id)}">${I("download")} Download</button>
          <button class="btn" type="button" data-action="watch-more" data-vid="${E(d.id)}" aria-label="More">${I("more")}</button></div></div>
      <div class="desc" id="desc"><div class="desc-meta"><span>${meta}</span>${d.category ? `<span class="cat">${E(d.category)}</span>` : ""}</div>
        <div class="desc-body">${linkify(d.description || "No description.")}</div>
        ${d.keywords && d.keywords.length ? `<div class="desc-tags" hidden>${d.keywords.slice(0, 14).map(k => `<a href="/results?search_query=${encodeURIComponent(k)}" data-link>${E(k)}</a>`).join("")}</div>` : ""}
        <div class="desc-more">Show more</div></div>
      ${S.settings.comments !== false && d.commentsCont ? `<section class="comments" id="comments"><div class="comments-h"><h3>${d.commentCount ? `${E(d.commentCount)} comments` : "Comments"}</h3></div><div id="cmt-list"></div></section>` : ""}`;
    hydrate($("#w-info"));
    // side: playlist queue + related
    let side = "";
    if (d.playlist && d.playlist.items.length) {
      const i = d.playlist.items.findIndex(x => x.id === d.id);
      side += `<div class="queue"><div class="queue-h"><b>${E(d.playlist.title)}</b><span>${E(d.playlist.owner || "")}${d.playlist.owner ? " • " : ""}${i + 1} / ${d.playlist.items.length}</span>
        <div style="display:flex;gap:6px;margin-top:8px"><button class="btn sm ${Pl.shuffle ? "on" : ""}" type="button" data-action="shuffle">${I("shuffle")} Shuffle</button>${d.playlist.mix ? "" : `<a class="btn sm" href="/playlist?list=${E(d.playlist.id)}" data-link>${I("playlist")} Full playlist</a>`}</div></div>
        <div class="queue-list" id="queue-list">${d.playlist.items.map((x, k) => { remember(x); return `<a class="row ${x.id === d.id ? "cur" : ""}" href="/watch?v=${x.id}&list=${E(d.playlist.id)}" data-link><span class="q-i">${x.id === d.id ? "▶" : k + 1}</span><span class="thumb">${thumbImg(x.thumb)}${x.duration ? `<span class="badge">${E(x.duration)}</span>` : ""}</span><span style="min-width:0"><span class="title">${E(x.title)}</span><span class="sub line">${E(x.channel)}</span></span></a>`; }).join("")}</div></div>`;
    }
    const relVids = d.related.filter(r => r.type === "video");
    side += `<div class="w-side-h"><h3>Up next</h3><label class="toggle"><span>Autoplay</span><input type="checkbox" data-action="autoplay" ${S.settings.autoplay !== false ? "checked" : ""}><b></b></label></div>
      <div class="chips up-chips"><button class="chip on" type="button" data-action="up-chip" data-k="all">All</button>${d.channelId ? `<button class="chip" type="button" data-action="up-chip" data-k="ch" data-cid="${E(d.channelId)}">From ${E(d.channel)}</button>` : ""}<button class="chip" type="button" data-action="up-chip" data-k="shorts">Shorts</button></div>
      <div id="rel-all"><div class="list" id="related">${relVids.slice(0, 3).map(r => rowItem(r, { compact: true })).join("")}<div id="up-shorts"></div>${relVids.slice(3).map(r => rowItem(r, { compact: true })).join("")}</div></div>
      <div id="rel-ch" class="list" hidden></div><div id="rel-shorts" class="grid shorts side-shorts-grid" hidden></div>`;
    $("#w-side").innerHTML = side;
    hydrate($("#w-side"));
    const cur = $("#queue-list .row.cur");
    if (cur) cur.parentElement.scrollTop = cur.offsetTop - 60;
    upNextShorts(d, ctx);
    infinite($("#related"), d.relatedCont, c => api(`/api/related?cont=${encodeURIComponent(c)}`), ctx, items => {
      Pl.related = Pl.related.concat(items);
      return items.map(r => r.type === "video" ? rowItem(r, { compact: true }) : "").join("");
    });
    if ($("#comments")) loadComments(d.commentsCont, ctx);
    placePlayer();
  }
  // Shorts for the watch page: searched from the video's own topic, like YouTube's shelf in Up next
  function shortsQuery(d) {
    const t = (d.title || "").replace(/[\[(【{].*?[\])】}]/g, " ").replace(/\s[|#•–—-]\s.*$/, "").replace(/#\S+/g, " ")
      .replace(/\b(official|music|video|lyrics?|lyrical|full|hd|4k|audio|trailer|teaser|ft\.?|feat\.?)\b/gi, " ").replace(/\s+/g, " ").trim();
    return t.split(" ").slice(0, 6).join(" ") || d.channel || "shorts";
  }
  function upNextShorts(d, ctx) {
    apiGet(`/api/shorts?q=${encodeURIComponent(shortsQuery(d))}`, 900e3).then(r => {
      if (!ctx.live() || Pl.data !== d && route.name !== "watch") return;
      const items = (r.items || []).filter(x => x.id !== d.id);
      const slot = $("#up-shorts");
      if (slot && items.length >= 2) { slot.outerHTML = shortsShelf(items.slice(0, 12), "side"); hydrate($("#related")); }
      const grid = $("#rel-shorts");
      if (grid) { grid.innerHTML = items.length ? gridHtml(items) : `<p class="muted">No Shorts for this one.</p>`; hydrate(grid); }
    }).catch(() => {});
  }
  async function upChip(b) {
    $$(".up-chips .chip").forEach(c => c.classList.toggle("on", c === b));
    const k = b.dataset.k;
    $("#rel-all").hidden = k !== "all"; $("#rel-ch").hidden = k !== "ch"; $("#rel-shorts").hidden = k !== "shorts";
    if (k === "ch" && !$("#rel-ch").dataset.done) {
      const box = $("#rel-ch");
      box.dataset.done = "1"; box.innerHTML = skeletonList(4).replace(/^<div class="list">|<\/div>$/g, "");
      try {
        const r = await apiGet(U.channel(b.dataset.cid, "videos"), 600e3);
        if (!box.isConnected) return;
        const vids = (r.items || []).filter(x => x.type === "video" && x.id !== Pl.id);
        box.innerHTML = vids.map(x => rowItem(Object.assign({ channel: b.textContent.replace(/^From /, ""), channelId: b.dataset.cid }, x), { compact: true })).join("") || `<p class="muted">Nothing else from this channel.</p>`;
        hydrate(box);
      } catch (e) { box.dataset.done = ""; box.innerHTML = `<p class="muted">${E(e.message)}</p>`; }
    }

  }


  // ------------------------------------------------------------------ Playables (youtube.com/playables)
  // The catalog comes from YouTube; each game runs in an iframe served by Tube's games port (see games.py),
  // with a local stand-in for the Playables SDK, so saves, pause and sound work without a YouTube account.
  const GAMES = new Map();
  const GSORTS = [["az", "A to Z"], ["za", "Z to A"], ["latest", "Latest"], ["oldest", "Oldest"]];
  function gameCard(g) {
    GAMES.set(g.id, g);
    return `<a class="gcard cv" href="/playables/${E(g.id)}" data-link><span class="gthumb">${g.image ? thumbImg(g.image) : ""}${g.new ? `<b class="gnew">New</b>` : ""}</span>
      <span class="gt">${E(g.title)}</span><span class="sub">${g.plays ? `${E(g.plays)} plays` : ""}${g.plays && g.genre ? " · " : ""}${E(g.genre || "")}</span></a>`;
  }
  async function viewPlayables(m, q, ctx) {
    title("Playables");
    const sort = GSORTS.some(x => x[0] === q.sort) ? q.sort : "az", isNew = q.new === "1";
    const head = `<div class="page-h"><h1>Playables</h1><span class="muted">Games from YouTube, right here</span></div>
      <div class="chips sticky"><a class="chip ${isNew ? "" : "on"}" href="/playables${sort !== "az" ? `?sort=${sort}` : ""}" data-link>All</a><a class="chip ${isNew ? "on" : ""}" href="/playables?new=1${sort !== "az" ? `&sort=${sort}` : ""}" data-link>New</a>
      <button class="chip" type="button" data-action="game-sort" data-new="${isNew ? 1 : ""}" data-sort="${sort}">${I("sort")} ${E(GSORTS.find(x => x[0] === sort)[1])}</button></div>`;
    setView(head + `<div class="ggrid">${Array.from({ length: 18 }, () => `<div class="gcard sk"><span class="gthumb"></span><span class="gt"></span></div>`).join("")}</div>`);
    let d;
    try { d = await apiGet(`/api/playables?sort=${sort}${isNew ? "&new=1" : ""}`, 30 * 60e3); }
    catch (e) { if (ctx.live()) setView(head + errorBox(e.message)); return; }
    if (!ctx.live()) return;
    const pop = (d.popular || []).length ? `<section class="shelf gshelf"><div class="sec-h"><h2>Popular</h2><div class="shelf-nav"><button class="ib sm" type="button" data-action="shelf" data-dir="-1" aria-label="Scroll left">${I("left")}</button><button class="ib sm" type="button" data-action="shelf" data-dir="1" aria-label="Scroll right">${I("right")}</button></div></div><div class="shelf-track">${d.popular.map(gameCard).join("")}</div></section><div class="sec-h"><h2>All games</h2></div>` : "";
    setView(head + pop + `<div class="ggrid" id="gg">${d.items.map(gameCard).join("") || `<p class="muted">No games here right now.</p>`}</div>`);
    infinite($("#gg"), d.cont, cont => api(`/api/playables?cont=${encodeURIComponent(cont)}`), ctx, items => items.map(gameCard).join(""));
  }
  const gamesOrigin = port => {
    const m = location.hostname.match(/^(\d+)-(.+)$/);          // hosted previews put the port in the hostname
    return m ? `${location.protocol}//${port}-${m[2]}` : `${location.protocol}//${location.hostname}:${port}`;
  };
  const gameMuted = () => { try { return localStorage.getItem("game.muted") === "1"; } catch (e) { return false; } };
  async function viewGame(m, q, ctx) {
    const id = m[1], known = GAMES.get(id) || {};
    title(known.title || "Playables");
    if (Pl.id && TP.playing) TP.pause();
    const bar = g => `<div class="g-bar">${g.icon || g.image ? `<img class="g-icon" src="${E(g.icon || g.image)}" alt="">` : ""}<div class="g-name"><h1>${E(g.title || "")}</h1>
        <div class="muted">${[g.developer, g.genre, g.plays && `${g.plays} plays`].filter(Boolean).map(E).join(" · ")}</div></div><span class="sp"></span>
        <span class="g-best" id="g-best" hidden>${I("trophy")} <b></b></span>
        <button class="ib" type="button" data-action="game-mute" aria-label="Sound" title="Sound">${I(gameMuted() ? "mute" : "vol")}</button>
        <button class="ib" type="button" data-action="game-restart" aria-label="Restart" title="Restart">${I("retry")}</button>
        <button class="ib" type="button" data-action="game-fs" aria-label="Full screen" title="Full screen">${I("fullscreen")}</button>
        <a class="ib" href="https://www.youtube.com/playables/${E(id)}" target="_blank" rel="noopener" aria-label="Open on YouTube" title="Open on YouTube">${I("external")}</a></div>`;
    const splash = g => `<div class="g-splash">${g.splash || g.image ? `<img class="g-bg" src="${E(g.splash || g.image)}" alt="">` : ""}
        <div class="g-card">${g.icon || g.image ? `<img src="${E(g.icon || g.image)}" alt="">` : ""}<h2>${E(g.title || "")}</h2>
        <button class="btn grad g-play" type="button" data-action="game-start" ${g.host ? "" : "disabled"}>${I("playf")} Play</button></div></div>`;
    setView(`<div class="game" id="game"><div class="g-stage" id="g-stage">${splash(known)}</div>${bar(known)}<div id="g-more"></div></div>`);
    let g;
    try { g = await apiGet(`/api/playable?id=${encodeURIComponent(id)}`, 30 * 60e3); }
    catch (e) { if (ctx.live()) $("#g-stage").innerHTML = errorBox(e.message); return; }
    if (!ctx.live()) return;
    g = Object.assign({}, known, g, { image: known.image });
    title(g.title);
    const root = $("#game");
    root._g = g;
    $("#g-stage").innerHTML = splash(g);
    $(".g-bar", root).outerHTML = bar(g);
    showBest(id);
    const info = [["Developer", g.developer], ["Publisher", g.publisher], ["Published", g.date], ["Genre", g.genre]].filter(x => x[1]);
    $("#g-more").innerHTML = `${g.description ? `<p class="g-desc">${E(g.description)}</p>` : ""}${info.length ? `<dl class="g-info">${info.map(([k, v]) => `<div><dt>${k}</dt><dd>${E(v)}</dd></div>`).join("")}</dl>` : ""}`;
    hydrate(root);
    const onMsg = e => {
      const fr = $("#g-frame"), d = e.data;
      if (!fr || e.source !== fr.contentWindow || !d || !d.tubeGame) return;
      if (d.type === "sdk") gamePost("audio", { enabled: !gameMuted() });
      else if (d.type === "firstFrameReady" || d.type === "gameReady") fr.classList.add("ready");
      else if (d.type === "score" && isFinite(d.value)) {
        const k = `game.best.${id}`, best = +(localStorage.getItem(k) || 0);
        if (d.value > best) { try { localStorage.setItem(k, String(d.value)); } catch (x) {} showBest(id); }
      } else if (d.type === "open" && typeof d.id === "string") {
        if (d.contentType === 1 && /^Ugkx[\w-]+$/.test(d.id)) navigate(`/playables/${d.id}`);
        else if (/^[\w-]{11}$/.test(d.id)) navigate(`/watch?v=${d.id}`);
      }
    };
    addEventListener("message", onMsg);
    const onVis = () => gamePost(document.hidden ? "pause" : "resume");
    document.addEventListener("visibilitychange", onVis);
    route.cleanups.push(() => { removeEventListener("message", onMsg); document.removeEventListener("visibilitychange", onVis); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
    if (q.play === "1") startGame();
  }
  function showBest(id) {
    const b = $("#g-best"), v = +(localStorage.getItem(`game.best.${id}`) || 0);
    if (!b) return;
    b.hidden = !v; b.title = "Your best score"; $("b", b).textContent = v.toLocaleString();
  }
  function startGame() {
    const root = $("#game"), g = root && root._g;
    if (!g || !g.host) return;
    const src = `${gamesOrigin(g.gamesPort)}/${g.host}/${g.path}${gameMuted() ? "?tubemute=1" : ""}#flags=%7B%22enableServiceWorker%22%3Afalse%7D`;
    $("#g-stage").innerHTML = `<iframe class="g-frame" id="g-frame" src="${E(src)}" allow="autoplay; fullscreen; gamepad; clipboard-write" allowfullscreen referrerpolicy="no-referrer"></iframe>`;
    const fr = $("#g-frame");
    fr.addEventListener("load", () => setTimeout(() => fr.classList.add("ready"), 1500));   // for games that never say "ready"
    fr.focus();
  }
  function gamePost(type, extra) {
    const fr = $("#g-frame");
    if (fr && fr.contentWindow) fr.contentWindow.postMessage(Object.assign({ tubeHost: 1, type }, extra || {}), "*");
  }

  // ------------------------------------------------------------------ Shorts viewer: vertical, full height, one at a time.
  // Scroll / swipe / arrow keys move between Shorts; YouTube's own reel sequence keeps the queue going forever.
  let shortsSeed = null;            // set when a short card is clicked: the shelf it sits in becomes the start of the queue
  function seedShortsFrom(a) {
    const id = (a.getAttribute("href").match(/^\/shorts\/([\w-]{11})/) || [])[1];
    if (!id) return;
    const box = a.closest(".shelf-track, .shelf-shorts, .grid, .list") || a.parentElement;
    const ids = [...new Set($$(".card.short[data-vid]", box).map(c => c.dataset.vid))];
    const i = ids.indexOf(id);
    shortsSeed = { id, items: (i >= 0 ? ids.slice(i) : [id]).map(x => Object.assign({ type: "short" }, ITEMS.get(x) || {}, { id: x })) };
  }
  const SV = { el: null, feed: null, items: [], cur: -1, cont: null, seed: null, start: false, busy: false, video: null, hls: null, io: null, tok: 0, cmTok: 0, cmIO: null, lastWheel: 0, lastFire: 0, used: new Set(), pre: new Set(), Hls: null, info: null, cc: null, ccTok: 0, rate: 1, menu: null };
  const svMuted = () => { try { return localStorage.getItem("sv.muted") === "1"; } catch (e) { return false; } };
  const svEl = i => SV.feed && SV.feed.querySelector(`.sv-item[data-i="${i}"]`);
  const compactN = t => { const m = String(t || "").replace(/,/g, "").match(/^([\d.]+)\s*([KMB]?)/i); if (!m) return String(t || ""); let n = parseFloat(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] || 1); for (const [d, u] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) if (n >= d) { const x = n / d; return (x < 10 ? x.toFixed(1).replace(/\.0$/, "") : Math.floor(x)) + u; } return String(Math.round(n)); };
  async function viewShorts(m, q, ctx) {
    title("Shorts");
    if (Pl.id && TP.playing) TP.pause();
    html.classList.add("shorts-on");
    route.cleanups.push(svTeardown);
    const id = m[1];
    setView(`<div class="sv" id="sv"><div class="sv-feed" id="sv-feed"></div>
      <div class="sv-nav"><button class="sv-navb" type="button" data-sv="prev" aria-label="Previous Short (↑)">${svg("up")}</button><button class="sv-navb" type="button" data-sv="next" aria-label="Next Short (↓)">${svg("down")}</button></div>
      <aside class="sv-cmts" id="sv-cmts" aria-hidden="true"></aside></div>`);
    Object.assign(SV, { el: $("#sv"), feed: $("#sv-feed"), items: [], cur: -1, cont: null, busy: false, start: !id, used: new Set(), pre: new Set() });
    SV.seed = id || (S.history.find(h => h.id) || {}).id || null;
    let first = [];
    if (id && shortsSeed && shortsSeed.id === id) first = shortsSeed.items;
    else if (id) first = [Object.assign({ type: "short" }, ITEMS.get(id) || {}, { id })];
    shortsSeed = null;
    SV.io = new IntersectionObserver(en => { for (const x of en) if (x.isIntersecting) svActivate(+x.target.dataset.i); }, { root: SV.feed, threshold: 0.6 });
    SV.feed.addEventListener("wheel", svWheel, { passive: false });
    SV.el.addEventListener("click", svClick);
    document.addEventListener("keydown", svKey, true);
    if (first.length) svAppend(first);
    else SV.feed.innerHTML = `<div class="sv-load"><div class="sv-ghost"></div></div>`;
    await svMore(true);
    if (!SV.items.length && ctx.live()) SV.feed.innerHTML = errorBox("Couldn't load any Shorts right now.");
  }
  function svTeardown() {
    svMenuClose();
    svStopVideo();
    if (SV.io) SV.io.disconnect();
    if (SV.cmIO) SV.cmIO.disconnect();
    document.removeEventListener("keydown", svKey, true);
    html.classList.remove("shorts-on");
    SV.el = SV.feed = null; SV.tok++; SV.cmTok++;
  }
  async function svMore(force) {
    if (SV.busy || !SV.feed || (!force && SV.items.length - SV.cur > 5)) return;
    let url;
    if (SV.cont) url = `/api/shorts?cont=${encodeURIComponent(SV.cont)}`;
    else if (SV.start) url = SV.seed ? `/api/shorts?v=${SV.seed}` : "/api/shorts";
    else {
      const seed = SV.seed && !SV.used.has(SV.seed) ? SV.seed : [...SV.items].reverse().map(x => x.id).find(x => !SV.used.has(x));
      if (!seed) return;
      url = `/api/shorts?v=${seed}`; SV.seed = seed;
    }
    if (SV.seed) SV.used.add(SV.seed);
    SV.start = false; SV.busy = true;
    const feed = SV.feed;
    try {
      const d = await api(url);
      if (feed !== SV.feed) return;
      const ld = feed.querySelector(".sv-load"); if (ld) ld.remove();
      SV.cont = d.cont || null;
      if (!d.cont) SV.seed = null;
      svAppend(d.items || []);
    } catch (e) { if (feed === SV.feed && !SV.items.length) feed.innerHTML = errorBox(e.message); }
    SV.busy = false;
  }
  function svAppend(items) {
    const have = new Set(SV.items.map(x => x.id)), start = SV.items.length;
    const add = items.filter(x => x && x.id && !have.has(x.id) && have.add(x.id));
    SV.items.push(...add);
    SV.feed.insertAdjacentHTML("beforeend", add.map((it, k) => svItemHtml(it, start + k)).join(""));
    $$(".sv-item", SV.feed).slice(start).forEach(el => SV.io.observe(el));
  }
  function svChanHtml(it) {
    const name = it.handle ? "@" + String(it.handle).replace(/^@/, "") : it.channel || "";
    if (!name) return "";
    const ava = it.avatar ? `<img src="${E(it.avatar)}" alt="" decoding="async">` : `<span class="letter">${E(name.replace("@", "")[0] || "?").toUpperCase()}</span>`;
    return `<a class="sv-chn" href="${chanLink(it)}" data-link>${ava}<b>${E(name)}</b></a>${it.channelId ? subBtn({ id: it.channelId, title: it.channel, avatar: it.avatar, handle: it.handle }) : ""}`;
  }
  function svItemHtml(it, i) {
    remember(it);
    const id = E(it.id), saved = isSaved(it.id);
    return `<section class="sv-item" data-i="${i}" data-vid="${id}"><div class="sv-stage">
      <div class="sv-frame" data-sv="frame">
        <img class="sv-poster" src="https://i.ytimg.com/vi/${id}/oar2.jpg" alt="" ${i > 1 ? 'loading="lazy"' : ""} decoding="async" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${id}/hqdefault.jpg'">
        <div class="sv-vslot"></div><div class="sv-shade"></div>
        <div class="sv-top"><button class="sv-b" type="button" data-sv="toggle" aria-label="Play / pause (space)">${svg("pause")}</button><button class="sv-b" type="button" data-sv="mute" aria-label="Mute (m)">${svg(svMuted() ? "mute" : "vol")}</button><button class="sv-b sv-moreb" type="button" data-sv="menu" aria-label="More options" aria-haspopup="menu">${svg("kebab")}</button></div>
        <div class="sv-subs" aria-live="off"></div><div class="sv-bezel"></div><div class="sv-err" hidden></div>
        <div class="sv-info"><div class="sv-ch">${svChanHtml(it)}</div><div class="sv-title">${E(it.title || "")}</div></div>
        <div class="sv-prog" data-sv="seek"><b></b></div>
      </div>
      <div class="sv-acts">
        <div class="sv-act" title="Likes"><span class="sv-ab">${svg("thumb")}</span><small class="sv-likes">Like</small></div>
        <button class="sv-act" type="button" data-sv="comments"><span class="sv-ab">${svg("comment")}</span><small class="sv-cc">Comments</small></button>
        <button class="sv-act" type="button" data-sv="share"><span class="sv-ab">${svg("share")}</span><small>Share</small></button>
        <button class="sv-act" type="button" data-action="dl-menu" data-vid="${id}"><span class="sv-ab">${svg("download")}</span><small>Download</small></button>
        <button class="sv-act ${saved ? "on" : ""}" type="button" data-action="save" data-vid="${id}"><span class="sv-ab">${svg(saved ? "bookmarked" : "bookmark")}</span><small>${saved ? "Saved" : "Save"}</small></button>
        <a class="sv-act" href="/watch?v=${id}" data-link title="Open in the regular player"><span class="sv-ab">${svg("film")}</span><small>Video</small></a>
      </div></div></section>`;
  }
  function svMeta(i) {
    const it = SV.items[i];
    if (!it) return Promise.resolve(null);
    if (!it._p) it._p = apiGet(U.video(it.id), 900e3).then(d => { svFill(it, d); return d; }).catch(() => null);
    return it._p;
  }
  function svFill(it, d) {
    Object.assign(it, { title: d.title, channel: d.channel, channelId: d.channelId, handle: d.handle, avatar: d.avatar, likes: d.likes, commentCount: d.commentCount, commentsCont: d.commentsCont });
    remember({ id: it.id, title: d.title, channel: d.channel, channelId: d.channelId, thumb: `https://i.ytimg.com/vi/${it.id}/oar2.jpg` });
    const el = SV.feed && SV.feed.querySelector(`.sv-item[data-vid="${CSS.escape(it.id)}"]`);
    if (!el) return;
    $(".sv-title", el).textContent = d.title || "";
    $(".sv-ch", el).innerHTML = svChanHtml(it); hydrate($(".sv-ch", el));
    $(".sv-likes", el).textContent = d.likes ? compactN(d.likes) : "Like";
    $(".sv-cc", el).textContent = d.commentsCont ? (d.commentCount ? compactN(d.commentCount) : "Comments") : "Off";
    if (SV.items[SV.cur] === it && !it._h) { it._h = 1; addHistory(d); }
  }
  function svActivate(i) {
    if (i === SV.cur || !SV.items[i] || !SV.feed) return;
    SV.cur = i;
    const it = SV.items[i], el = svEl(i);
    $$(".sv-item.on", SV.feed).forEach(x => x.classList.remove("on"));
    el.classList.add("on");
    if (location.pathname !== `/shorts/${it.id}`) { history.replaceState(history.state, "", `/shorts/${it.id}`); route.url = location.pathname; }
    title(it.title || "Shorts");
    svPlay(it.id, el);
    svMeta(i).then(d => { if (d && SV.items[SV.cur] === it) { title(d.title); if (!it._h) { it._h = 1; addHistory(d); } } });
    svMeta(i + 1);
    svPrefetch(i);
    svMenuClose();
    if (SV.el && SV.el.classList.contains("cmts-open")) ($("#sv-cmts").dataset.mode === "desc" ? svDesc(i) : svComments(i));
    svMore();
  }
  // resolve the next few Shorts on the server ahead of time (and warm their poster), so swiping is instant
  function svPrefetch(i) {
    const ids = [i + 1, i + 2, i + 3, i - 1].map(k => SV.items[k]).filter(x => x && !SV.pre.has(x.id)).map(x => x.id);
    if (!ids.length) return;
    ids.forEach(id => SV.pre.add(id));
    fetch(`/api/prefetch?v=${ids.join(",")}`).catch(() => {});
  }
  function svStopVideo() {
    if (SV.hls) { try { SV.hls.destroy(); } catch (e) {} SV.hls = null; }
    const v = SV.video;
    if (v) { v.pause(); v.removeAttribute("src"); try { v.load(); } catch (e) {} v.remove(); v.querySelectorAll("track").forEach(t => t.remove()); }
    SV.ccTok++; SV.cc = null; if (SV.ccUrl) { URL.revokeObjectURL(SV.ccUrl); SV.ccUrl = null; }
    if (SV.feed) $$(".sv-subs", SV.feed).forEach(x => { x.textContent = ""; });
  }
  async function svPlay(id, el) {
    const tok = ++SV.tok;
    svStopVideo();
    const v = SV.video || (SV.video = document.createElement("video"));
    v.className = "sv-video"; v.playsInline = true; v.loop = true; v.preload = "auto"; v.muted = svMuted();
    v.setAttribute("disableremoteplayback", "");
    $(".sv-vslot", el).appendChild(v);
    el.classList.remove("ready", "paused");
    const bar = $(".sv-prog b", el);
    bar.style.transform = "scaleX(0)";
    v.playbackRate = SV.rate; v.defaultPlaybackRate = SV.rate;
    SV.info = null;
    apiGet(`/api/play?v=${encodeURIComponent(id)}`, 30 * 60e3).then(info => {
      if (tok !== SV.tok) return;
      SV.info = info;
      const pref = svStore.get("cc", "");
      if (pref) { const c = svPickCC(svCaps(), pref); if (c) svSetCC(c); }
      if (SV.menu) svMenuRender();
    }, () => {});
    v.onplaying = () => { if (tok === SV.tok) { el.classList.add("ready"); el.classList.remove("paused"); svBtn(el); } };
    v.onpause = () => { if (tok === SV.tok) { el.classList.add("paused"); svBtn(el); } };
    v.ontimeupdate = () => { if (tok === SV.tok && v.duration) bar.style.transform = `scaleX(${Math.min(1, v.currentTime / v.duration)})`; };
    // Start the stream straight away: the master playlist resolves the video itself, so there's no /api/play
    // round trip first (that's only asked when something goes wrong). Upcoming Shorts are resolved in advance.
    const Hls = SV.Hls || (SV.Hls = await window.TubePlayer.loadEngine().catch(() => null));
    if (tok !== SV.tok) return;
    const master = `/api/hls/master?v=${encodeURIComponent(id)}&codec=avc`;
    const fallback = () => api(`/api/play?v=${encodeURIComponent(id)}`).then(info => {
      if (tok !== SV.tok) return;
      if (info.hls) return svFail(el, "Couldn't play this Short");
      svStopVideo(); $(".sv-vslot", el).appendChild(v); v.src = `/api/stream?v=${encodeURIComponent(id)}`; svStart(v, el, tok);
    }, e => { if (tok === SV.tok) svFail(el, e.message); });
    if (Hls && Hls.isSupported()) {
      const retry = { maxNumRetry: 3, retryDelayMs: 250, maxRetryDelayMs: 1500 };
      const hls = SV.hls = new Hls({ enableWorker: true, startLevel: -1, abrEwmaDefaultEstimate: 4e6, testBandwidth: false, capLevelToPlayerSize: true,
        maxBufferLength: 12, maxMaxBufferLength: 30, backBufferLength: 10, startFragPrefetch: true,
        fragLoadPolicy: { default: { maxTimeToFirstByteMs: 5000, maxLoadTimeMs: 15000, timeoutRetry: { maxNumRetry: 3, retryDelayMs: 0, maxRetryDelayMs: 0 }, errorRetry: retry } },
        manifestLoadPolicy: { default: { maxTimeToFirstByteMs: 15000, maxLoadTimeMs: 20000, timeoutRetry: { maxNumRetry: 1, retryDelayMs: 0, maxRetryDelayMs: 0 }, errorRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 } } },
        enableWebVTT: false, enableIMSC1: false, enableCEA708Captions: false });
      let recovered = false;
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const q = svStore.get("q", 0);
        if (q) { const i = svLevelFor(q); if (i >= 0) hls.currentLevel = i; }
        svStart(v, el, tok);
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        const tr = hls.audioTracks || [], pref = tpStore("alang");
        if (tr.length < 2) return;
        let i = pref ? tr.findIndex(t => audioInfo(t).base === pref) : -1;
        if (i < 0) i = tr.findIndex(t => audioInfo(t).original);
        if (i >= 0 && i !== hls.audioTrack) hls.audioTrack = i;
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, () => { if (SV.menu) svMenuRender(); });
      hls.on(Hls.Events.ERROR, (e, d) => {
        if (!d.fatal || tok !== SV.tok) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) { recovered = true; hls.recoverMediaError(); return; }
        if (d.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR || d.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT) { try { hls.destroy(); } catch (x) {} SV.hls = null; return fallback(); }
        svFail(el, "Couldn't play this Short");
      });
      hls.loadSource(master);
      hls.attachMedia(v);
    } else if (v.canPlayType("application/vnd.apple.mpegurl")) {
      v.src = master; v.onerror = fallback; svStart(v, el, tok);
    } else fallback();
  }
  function svStart(v, el, tok) {
    v.play().catch(err => {
      if (tok !== SV.tok) return;
      if (err && err.name === "NotAllowedError" && !v.muted) { v.muted = true; svBtn(el); v.play().catch(() => {}); toast("Started muted. Press M or the speaker to turn sound on."); }
    });
  }
  function svFail(el, msg) { const x = $(".sv-err", el); x.hidden = false; x.textContent = msg; el.classList.add("ready"); }
  function svBtn(el) {
    const v = SV.video; if (!v || !el) return;
    const t = $("[data-sv=toggle]", el), mu = $("[data-sv=mute]", el);
    if (t) t.innerHTML = svg(v.paused ? "playf" : "pause");
    if (mu) mu.innerHTML = svg(v.muted ? "mute" : "vol");
  }
  function svBezel(el, icon) {
    const b = $(".sv-bezel", el); if (!b) return;
    b.innerHTML = svg(icon); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  }
  function svToggle() {
    const v = SV.video, el = svEl(SV.cur); if (!v || !el) return;
    if (v.paused) { v.play().catch(() => {}); svBezel(el, "playf"); } else { v.pause(); svBezel(el, "pause"); }
  }
  function svMute() {
    const v = SV.video; if (!v) return;
    v.muted = !v.muted;
    try { localStorage.setItem("sv.muted", v.muted ? "1" : ""); } catch (e) {}
    $$(".sv-item [data-sv=mute]", SV.feed).forEach(b => { b.innerHTML = svg(v.muted ? "mute" : "vol"); });
    svBezel(svEl(SV.cur), v.muted ? "mute" : "vol");
  }
  function svGo(d) {
    const i = Math.max(0, Math.min(SV.items.length - 1, SV.cur + d));
    const el = svEl(i);
    if (el && i !== SV.cur) SV.feed.scrollTo({ top: el.offsetTop, behavior: "smooth" });
    if (d > 0 && i === SV.items.length - 1) svMore(true);
  }
  function svWheel(e) {
    if (e.ctrlKey || (SV.el && $("#sv-cmts").contains(e.target))) return;
    e.preventDefault();
    if (Math.abs(e.deltaY) < 6) return;
    const now = Date.now(), fire = now - SV.lastWheel > 220 || now - SV.lastFire > 900;
    SV.lastWheel = now;
    if (!fire) return;
    SV.lastFire = now;
    svGo(e.deltaY > 0 ? 1 : -1);
  }
  function svKey(e) {
    if (route.name !== "shorts" || !SV.feed) return;
    const ae = document.activeElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    let done = true;
    if (k === "ArrowDown" || k === "j" || k === "PageDown") svGo(1);
    else if (k === "ArrowUp" || k === "k" || k === "PageUp") svGo(-1);
    else if (k === " " || k === "Enter" && ae === document.body) svToggle();
    else if (k === "m" || k === "M") svMute();
    else if (k === "c" || k === "C") svComments(SV.cur, true);
    else if (k === "Escape" && SV.menu) svMenuClose();
    else if (k === "Escape" && SV.el.classList.contains("cmts-open")) svCloseComments();
    else done = false;
    if (done) { e.preventDefault(); e.stopPropagation(); }
  }
  function svClick(e) {
    if (SV.swallow) { SV.swallow = false; e.stopPropagation(); return; }
    const mb = e.target.closest(".sv-menu button");
    if (mb || e.target.closest(".sv-menu")) { if (mb) svMenuPick(mb); e.stopPropagation(); return; }
    const b = e.target.closest("[data-sv]");
    if (!b || e.target.closest("a, [data-action]")) return;
    const k = b.dataset.sv;
    if (k === "frame") { if (b.closest(".sv-item.on")) svToggle(); else svGo(+b.closest(".sv-item").dataset.i - SV.cur); }
    else if (k === "toggle") svToggle();
    else if (k === "menu") svMenuToggle(b.closest(".sv-item"));
    else if (k === "mute") svMute();
    else if (k === "prev") svGo(-1);
    else if (k === "next") svGo(1);
    else if (k === "comments") { const i = +b.closest(".sv-item").dataset.i; if (i !== SV.cur) svGo(i - SV.cur); svComments(i, true); }
    else if (k === "close-cmts") svCloseComments();
    else if (k === "seek") { const v = SV.video, r = b.getBoundingClientRect(); if (v && v.duration) v.currentTime = (e.clientX - r.left) / r.width * v.duration; }
    else if (k === "share") {
      const id = b.closest(".sv-item").dataset.vid;
      openPop(b, `<button type="button" data-v="link">${I("link")} Copy link</button><button type="button" data-v="yt">${I("external")} Open on YouTube</button>`, v => {
        if (v === "link") copy(`https://youtube.com/shorts/${id}`, "Link copied");
        if (v === "yt") window.open(`https://www.youtube.com/shorts/${id}`, "_blank", "noopener");
      });
    }
    e.stopPropagation();
  }

  // ------------------------------------------------------------------ Shorts: ⋮ menu (description, captions, audio track, quality, speed)
  const svStore = {
    get(k, d) { try { const v = localStorage.getItem("sv." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("sv." + k, JSON.stringify(v)); } catch (e) {} },
  };
  const tpStore = k => { try { return JSON.parse(localStorage.getItem("tp." + k) || "null"); } catch (e) { return null; } };
  let svLangNames = null;
  try { svLangNames = new Intl.DisplayNames(["en"], { type: "language" }); } catch (e) {}
  function audioInfo(t) {                       // same naming as the main player's Audio track menu
    const parts = String(t.name || "").split(" - "), tag = (parts.length > 1 ? parts.pop() : "").toLowerCase();
    const native = parts.join(" - ").trim(), lang = t.lang || "";
    let en = "";
    try { en = svLangNames && lang ? svLangNames.of(lang) : ""; } catch (e) {}
    const original = tag.includes("original") || (!tag && t.default);
    const label = !native || native === lang ? (en || lang || "Default") : (en && en.toLowerCase() !== native.toLowerCase() ? `${native} · ${en}` : native);
    return { label, original, tag: original ? "original" : tag.includes("auto") ? "auto-dubbed" : tag.includes("dub") ? "dubbed" : tag, base: lang.split("-")[0] };
  }
  const svCaps = () => ((SV.info && SV.info.captions) || []).filter(c => c.kind !== "tr");   // auto-translations get rate-limited
  const ccBase = c => c.lang.replace(/-orig$/, "").split("-")[0];
  function svPickCC(caps, pref) {
    return caps.find(c => c.kind === "manual" && ccBase(c) === pref) || caps.find(c => ccBase(c) === pref) || null;
  }
  const svCueHtml = t => {
    let h = E(String(t).replace(/<(?!\/?[ibu]>)\/?[a-z][^>]*>/gi, "")).replace(/&lt;(\/?[ibu])&gt;/gi, "<$1>").replace(/\n/g, "<br>");
    const open = { i: 0, b: 0, u: 0 };
    h.replace(/<(\/?)([ibu])>/gi, (_, c, n) => { open[n.toLowerCase()] += c ? -1 : 1; });
    for (const n of "ubi") while (open[n]-- > 0) h += `</${n}>`;
    return h;
  };
  function svSetCC(c, remember) {
    const v = SV.video, el = svEl(SV.cur);
    if (!v || !el) return;
    v.querySelectorAll("track").forEach(t => t.remove());
    if (SV.ccUrl) { URL.revokeObjectURL(SV.ccUrl); SV.ccUrl = null; }
    const out = $(".sv-subs", el); out.textContent = "";
    SV.cc = c || null;
    if (remember) svStore.set("cc", c ? ccBase(c) : "");
    const tok = ++SV.ccTok, id = SV.items[SV.cur].id;
    if (!c) return;
    fetch(`/api/subs?v=${encodeURIComponent(id)}&l=${encodeURIComponent(c.lang)}&k=${c.kind}`)
      .then(async r => { const t = await r.text(); if (!r.ok) { let m = ""; try { m = JSON.parse(t).error; } catch (e) {} throw new Error(m || "Couldn't load captions"); } return t; })
      .then(text => {
        if (tok !== SV.ccTok) return;
        const tr = document.createElement("track");
        tr.kind = "subtitles"; tr.srclang = ccBase(c); tr.label = c.name;
        tr.src = SV.ccUrl = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
        v.appendChild(tr);
        tr.track.mode = "hidden";
        const draw = () => {
          const seen = new Set(), cues = tr.track.activeCues ? Array.from(tr.track.activeCues) : [];
          out.innerHTML = cues.filter(q => !seen.has(q.text) && seen.add(q.text)).map(q => `<span>${svCueHtml(q.text)}</span>`).join("");
        };
        tr.track.addEventListener("cuechange", draw);
        tr.addEventListener("load", draw);
      })
      .catch(err => { if (tok === SV.ccTok) { SV.cc = null; toast(err.message); if (SV.menu) svMenuRender(); } });
  }
  // levels by their short side, so a 1080x1920 Short reads 1080p
  const lvH = l => Math.min(l.width || l.height || 0, l.height || l.width || 0);
  function svLevels() {
    const by = new Map();
    ((SV.hls && SV.hls.levels) || []).forEach((l, i) => {
      const h = lvH(l), fps = l.frameRate || 0, cur = by.get(h);
      if (h && (!cur || fps > cur.fps || (fps === cur.fps && l.bitrate > cur.bitrate))) by.set(h, { h, fps, i, bitrate: l.bitrate });
    });
    return [...by.values()].sort((a, b) => b.h - a.h);
  }
  function svLevelFor(h) { const L = svLevels(); if (!L.length) return -1; return (L.find(x => x.h <= h) || L[L.length - 1]).i; }
  const svQName = (h, fps) => `${h}p${fps > 32 ? Math.round(fps) : ""}`;
  function svCurLevel() {
    const h = SV.hls; if (!h) return null;
    const i = h.currentLevel >= 0 ? h.currentLevel : h.loadLevel;
    return (h.levels || [])[i] || null;
  }
  const SV_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

  function svMenuToggle(el) { if (SV.menu) svMenuClose(); else svMenuOpen(el); }
  function svMenuOpen(el) {
    if (!el) return;
    const i = +el.dataset.i;
    if (i !== SV.cur) { svGo(i - SV.cur); return; }
    svMenuClose();
    const m = document.createElement("div");
    m.className = "tp-menu sv-menu"; m.setAttribute("role", "menu");
    $(".sv-frame", el).appendChild(m);
    el.classList.add("menu-open");
    SV.menu = { el: m, item: el, page: "main" };
    svMenuRender();
    setTimeout(() => document.addEventListener("pointerdown", svMenuOutside, true));
  }
  function svMenuOutside(e) {
    if (!SV.menu) return;
    if (SV.menu.el.contains(e.target) || e.target.closest("[data-sv=menu]")) return;
    if (SV.menu.item.querySelector(".sv-frame").contains(e.target)) SV.swallow = true;   // that click only closes the menu
    svMenuClose();
  }
  function svMenuClose() {
    if (!SV.menu) return;
    SV.menu.el.remove(); SV.menu.item.classList.remove("menu-open");
    SV.menu = null;
    document.removeEventListener("pointerdown", svMenuOutside, true);
  }
  function svMenuRender() {
    const M = SV.menu; if (!M) return;
    const row = (page, icon, label, value, off) => `<button type="button" class="tp-mi" data-m="${page}" ${off ? "disabled" : ""}>${svg(icon)}<span>${label}</span><small>${E(value)}</small>${page === "desc" ? "" : svg("right")}</button>`;
    const head = t => `<button type="button" class="tp-mh" data-m="main">${svg("left")}<span>${t}</span></button>`;
    const opt = (k, v, label, on, extra) => `<button type="button" class="tp-mo${on ? " on" : ""}" data-k="${k}" data-v="${E(v)}">${on ? svg("check") : "<i></i>"}<span>${label}</span>${extra ? `<small>${E(extra)}</small>` : ""}</button>`;
    const hls = SV.hls, caps = svCaps(), tr = (hls && hls.audioTracks) || [], v = SV.video;
    const curAudio = tr[hls ? hls.audioTrack : -1];
    let audioName = curAudio ? audioInfo(curAudio).label : "";
    if (!audioName) { const a = ((SV.info || {}).audio || []).find(x => x.original) || ((SV.info || {}).audio || [])[0]; try { audioName = a && a.lang ? (svLangNames && svLangNames.of(a.lang)) || a.lang : "Original"; } catch (e) { audioName = "Original"; } }
    const L = svLevels(), cl = svCurLevel(), auto = !hls || hls.autoLevelEnabled;
    const qVal = auto ? `Auto${cl ? ` (${svQName(lvH(cl), cl.frameRate)})` : ""}` : cl ? svQName(lvH(cl), cl.frameRate) : "Auto";
    let h = "";
    if (M.page === "main") {
      h += row("desc", "info", "Description", "");
      h += row("cc", "cc", "Captions", SV.cc ? SV.cc.name : !SV.info ? "…" : caps.length ? "Off" : "None", SV.info && !caps.length);
      h += row("audio", "lang", "Audio track", audioName, tr.length < 2);
      h += row("quality", "settings", "Quality", qVal, !L.length);
      h += row("speed", "gauge", "Playback speed", v && v.playbackRate !== 1 ? `${v.playbackRate}×` : "Normal");
    } else if (M.page === "cc") {
      h += head("Captions") + opt("cc", "", "Off", !SV.cc);
      caps.forEach((c, i) => { h += opt("cc", i, E(c.name), SV.cc && SV.cc.lang === c.lang && SV.cc.kind === c.kind, c.kind === "auto" ? "auto-generated" : ""); });
      if (!SV.info) h += `<div class="sv-mnote">Loading captions…</div>`;
    } else if (M.page === "audio") {
      h += head("Audio track");
      const seen = new Set();
      tr.map((t, i) => ({ i, ai: audioInfo(t) })).sort((a, b) => (b.ai.original - a.ai.original) || a.ai.label.localeCompare(b.ai.label))   // original first
        .forEach(({ i, ai }) => { const key = ai.label + ai.tag; if (seen.has(key)) return; seen.add(key); h += opt("audio", i, E(ai.label), hls.audioTrack === i, ai.tag); });
    } else if (M.page === "quality") {
      h += head("Quality") + opt("q", "auto", "Auto", auto, auto && cl ? svQName(lvH(cl), cl.frameRate) : "");
      L.forEach(x => { h += opt("q", x.i, svQName(x.h, x.fps), !auto && hls.currentLevel === x.i, x.h >= 2160 ? "4K" : x.h >= 1440 ? "QHD" : x.h >= 720 ? "HD" : ""); });
    } else if (M.page === "speed") {
      h += head("Playback speed");
      SV_SPEEDS.forEach(r => { h += opt("speed", r, r === 1 ? "Normal" : `${r}×`, v && v.playbackRate === r); });
    }
    M.el.innerHTML = h;
  }
  function svMenuPick(b) {
    const M = SV.menu; if (!M) return;
    if (b.dataset.m) {
      if (b.dataset.m === "desc") { const i = SV.cur; svMenuClose(); svDesc(i, true); return; }
      M.page = b.dataset.m; svMenuRender(); return;
    }
    const k = b.dataset.k, val = b.dataset.v, hls = SV.hls, v = SV.video;
    if (k === "cc") svSetCC(val === "" ? null : svCaps()[+val], true);
    else if (k === "audio" && hls) {
      const t = hls.audioTracks[+val]; if (!t) return;
      const ai = audioInfo(t);
      try { localStorage.setItem("tp.alang", JSON.stringify(ai.original ? "" : ai.base)); } catch (e) {}   // shared with the main player
      hls.audioTrack = +val;
    } else if (k === "q" && hls) {
      if (val === "auto") { hls.currentLevel = -1; svStore.set("q", 0); }
      else { const l = hls.levels[+val]; hls.currentLevel = +val; svStore.set("q", l ? lvH(l) : 0); }
    } else if (k === "speed" && v) { SV.rate = +val; v.playbackRate = +val; v.defaultPlaybackRate = +val; }
    M.page = "main"; svMenuRender();
  }

  // description, in the same side panel as comments
  async function svDesc(i, toggle) {
    const box = $("#sv-cmts"), it = SV.items[i];
    if (!box || !it) return;
    if (toggle && SV.el.classList.contains("cmts-open") && box.dataset.vid === it.id && box.dataset.mode === "desc") return svCloseComments();
    SV.cmTok++; if (SV.cmIO) SV.cmIO.disconnect();
    box.dataset.vid = it.id; box.dataset.mode = "desc";
    const wasOpen = SV.el.classList.contains("cmts-open");
    box.removeAttribute("aria-hidden"); SV.el.classList.add("cmts-open");
    if (!wasOpen) svHoldPlace();
    box.innerHTML = `<div class="sv-cmts-h"><b>Description</b><button class="ib sm" type="button" data-sv="close-cmts" aria-label="Close description">${I("close")}</button></div><div class="sv-cmts-l sv-desc" id="svd"><h3 class="svd-t">${E(it.title || "")}</h3></div>`;
    hydrate(box);
    const tok = SV.cmTok;
    const d = await svMeta(i);
    if (tok !== SV.cmTok || !$("#svd")) return;
    if (!d) { $("#svd").insertAdjacentHTML("beforeend", `<p class="muted">Couldn't load the description.</p>`); return; }
    const views = String(d.views || "").replace(/\s*views?$/i, ""), date = d.date || d.relativeDate || d.published || "";
    const dm = date.match(/^(.*?),?\s*(\d{4})$/);
    const stat = (big, small) => big ? `<div><b>${E(big)}</b><small>${E(small)}</small></div>` : "";
    $("#svd").innerHTML = `<h3 class="svd-t">${E(d.title || it.title || "")}</h3>
      <div class="svd-stats">${stat(d.likes, "Likes")}${stat(/^[\d,]+$/.test(views) ? compactN(views) : views, "Views")}${dm ? stat(dm[1], dm[2]) : stat(date, "")}</div>
      <div class="svd-body">${d.description ? linkify(d.description) : `<span class="muted">No description.</span>`}</div>
      ${d.channel ? `<a class="svd-ch" href="${chanLink(d)}" data-link>${d.avatar ? `<img src="${E(d.avatar)}" alt="">` : ""}<span><b>${E(d.channel)}</b><small>${E(d.subs || "")}</small></span></a>` : ""}
      ${d.keywords && d.keywords.length ? `<div class="svd-tags">${d.keywords.slice(0, 12).map(k => `<a href="/results?search_query=${encodeURIComponent(k)}" data-link>#${E(k.replace(/\s+/g, ""))}</a>`).join("")}</div>` : ""}`;
    hydrate($("#svd"));
  }

  // while the comments panel slides, keep the current Short snapped in place
  function svHoldPlace() {
    const end = performance.now() + 450;
    const step = () => { const el = svEl(SV.cur); if (el && SV.feed && Math.abs(SV.feed.scrollTop - el.offsetTop) > 1) SV.feed.scrollTop = el.offsetTop; if (performance.now() < end) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function svCloseComments() {
    SV.cmTok++; if (SV.cmIO) SV.cmIO.disconnect();
    SV.el.classList.remove("cmts-open"); $("#sv-cmts").setAttribute("aria-hidden", "true");
    svHoldPlace();
  }
  async function svComments(i, toggle) {
    const box = $("#sv-cmts"), it = SV.items[i];
    if (!box || !it) return;
    if (toggle && SV.el.classList.contains("cmts-open") && box.dataset.vid === it.id && box.dataset.mode === "cmts") return svCloseComments();
    box.dataset.vid = it.id; box.dataset.mode = "cmts";
    const wasOpen = SV.el.classList.contains("cmts-open");
    box.removeAttribute("aria-hidden"); SV.el.classList.add("cmts-open");
    if (!wasOpen) svHoldPlace();
    box.innerHTML = `<div class="sv-cmts-h"><b>Comments</b><span id="svc-n"></span><button class="ib sm" type="button" data-sv="close-cmts" aria-label="Close comments">${I("close")}</button></div><div class="sv-cmts-l" id="svc-l"><div class="loading-more busy"><div class="spin"></div></div></div>`;
    hydrate(box);
    const tok = ++SV.cmTok;
    if (SV.cmIO) SV.cmIO.disconnect();
    const d = await svMeta(i);
    if (tok !== SV.cmTok) return;
    const l = $("#svc-l");
    $("#svc-n").textContent = d && d.commentCount ? d.commentCount : "";
    if (!d || !d.commentsCont) { l.innerHTML = `<p class="muted">Comments are turned off for this Short.</p>`; return; }
    let cont = d.commentsCont, busy = false;
    const sent = l.firstElementChild; sent.classList.remove("busy");
    const load = async () => {
      if (busy || !cont) return;
      busy = true; sent.classList.add("busy");
      try {
        const r = await api(`/api/comments?cont=${encodeURIComponent(cont)}`);
        if (tok !== SV.cmTok) return;
        cont = r.cont;
        sent.insertAdjacentHTML("beforebegin", r.items.map(commentHtml).join("") || (l.querySelector(".cmt") ? "" : `<p class="muted">No comments yet.</p>`));
        hydrate(l);
      } catch (e) { cont = null; sent.insertAdjacentHTML("beforebegin", `<p class="muted">${E(e.message)}</p>`); }
      busy = false; sent.classList.remove("busy");
      if (!cont) { io.disconnect(); sent.remove(); }
    };
    const io = SV.cmIO = new IntersectionObserver(en => { if (en.some(x => x.isIntersecting)) load(); }, { root: l, rootMargin: "300px 0px" });
    io.observe(sent);
  }

  function commentHtml(c) {
    return `<div class="cmt cv"><a class="ava" href="${c.authorId ? `/channel/${E(c.authorId)}` : "#"}" data-link>${thumbImg(c.avatar)}</a><div style="min-width:0">
      ${c.pinned ? `<div class="pin">${I("pin")} Pinned</div>` : ""}
      <div class="cmt-h"><b class="${c.creator ? "creator" : ""}">${E(c.author)}</b>${c.verified ? `<span class="verified">${svg("verified")}</span>` : ""}<span>${E(c.published)}</span></div>
      <div class="cmt-t">${linkify(c.text)}</div>
      <div class="cmt-f">${c.likes ? `<span>${I("thumb")} ${E(c.likes)}</span>` : ""}${c.hearted ? `<span style="color:var(--accent)">${I("heart")}</span>` : ""}</div>
      ${c.repliesCont ? `<div class="cmt-replies"><button class="link-btn" type="button" data-action="replies" data-cont="${E(c.repliesCont)}">${I("down")} ${E(c.replyCount || "")} ${c.replyCount === "1" ? "reply" : "replies"}</button></div>` : ""}
    </div></div>`;
  }
  function loadComments(token, ctx) {
    const listEl = $("#cmt-list");
    if (!listEl) return;
    const sentinel = document.createElement("div");
    sentinel.className = "loading-more"; sentinel.innerHTML = `<div class="spin"></div>`;
    listEl.after(sentinel);
    let cont = token, busy = false, first = true;
    const io = new IntersectionObserver(async en => {
      if (!en.some(x => x.isIntersecting) || busy || !cont) return;
      busy = true; sentinel.classList.add("busy");
      try {
        const d = await api(`/api/comments?cont=${encodeURIComponent(cont)}`);
        if (!listEl.isConnected) { busy = false; sentinel.classList.remove("busy"); return; }
        if (first && d.sorts && d.sorts.length) {
          first = false;
          $(".comments-h").insertAdjacentHTML("beforeend", `<button class="btn sm" type="button" data-action="cmt-sort">${I("sort")} Sort by</button>`);
          $(".comments-h [data-action=cmt-sort]").dataset.sorts = JSON.stringify(d.sorts);
          hydrate($(".comments-h"));
        }
        cont = d.cont;
        listEl.insertAdjacentHTML("beforeend", d.items.map(commentHtml).join("") || (listEl.children.length ? "" : `<p class="muted">No comments yet.</p>`));
        hydrate(listEl);
      } catch (e) { cont = null; listEl.insertAdjacentHTML("beforeend", `<p class="muted">${E(e.message)}</p>`); }
      busy = false; sentinel.classList.remove("busy");
      if (!cont) { io.disconnect(); sentinel.remove(); }
    }, { root: main, rootMargin: "600px 0px" });
    io.observe(sentinel);
    route.cleanups.push(() => io.disconnect());
  }

  async function viewChannel(m, q, ctx) {
    const ref = m[1], tab = (m[2] || "videos").toLowerCase();
    const base = ref.startsWith("UC") ? `/channel/${ref}` : `/${ref}`;
    const sort = q.sort || "";
    setView(`<div class="ch-head"><div class="ava sk"></div><div style="flex:1"><div class="sk sk-line" style="height:30px;width:260px"></div><div class="sk sk-line" style="width:180px"></div></div></div>` + skeletonGrid(8));
    const d = await apiGet(U.channel(ref, tab, sort));
    if (!ctx.live()) return;
    const c = d.channel;
    title(c.title);
    updateSubMeta({ id: c.id, title: c.title, avatar: c.avatar, handle: c.handle });
    const known = { videos: "Videos", shorts: "Shorts", live: "Live", playlists: "Playlists" };
    const tabs = Object.entries(known).filter(([k, v]) => c.tabs.includes(v) || k === "videos");
    const items = d.items.map(it => it.type === "video" ? Object.assign(it, { channel: it.channel || c.title, channelId: it.channelId || c.id }) : it);
    const sorts = d.sorts && d.sorts.length ? `<div class="chips">${d.sorts.map(s => `<a class="chip ${s.selected ? "on" : ""}" href="${base}/${tab}?sort=${encodeURIComponent(s.title)}" data-link>${E(s.title)}</a>`).join("")}</div>` : "";
    const gridCls = tab === "shorts" ? "grid shorts" : "grid";
    setView(`${c.banner ? `<div class="ch-banner" style="background-image:url('${E(c.banner)}')"></div>` : ""}
      <div class="ch-head"><div class="ava">${c.avatar ? thumbImg(c.avatar) : ""}</div><div style="min-width:0">
        <h1>${E(c.title)}</h1><div class="sub">${E([c.handle, c.subs, c.videos].filter(Boolean).join(" • "))}</div>
        ${c.description ? `<div class="ch-desc" data-action="toggle-open">${E(c.description)}</div>` : ""}
        <div style="display:flex;gap:8px;margin-top:8px">${subBtn({ id: c.id, title: c.title, thumb: c.avatar, handle: c.handle })}
        <a class="btn sm" href="https://www.youtube.com/channel/${E(c.id)}" target="_blank" rel="noopener">${I("external")} YouTube</a></div></div></div>
      <nav class="tabs">${tabs.map(([k, v]) => `<a href="${base}/${k}" data-link class="${k === d.tab || (k === "live" && d.tab === "streams") ? "on" : ""}">${v}</a>`).join("")}</nav>
      ${sorts}${items.length ? `<div class="${gridCls}" id="g">${gridHtml(items, { noAvatar: true, noChannel: true })}</div>` : `<div class="empty">${I("tv")}<h3>Nothing here</h3><p>This channel has no ${E(known[tab] || tab).toLowerCase()} yet.</p></div>`}`);
    infinite($("#g"), d.cont, cc => api(`/api/channel?id=${c.id}&cont=${encodeURIComponent(cc)}`), ctx,
      its => gridHtml(its.map(it => it.type === "video" ? Object.assign(it, { channel: c.title, channelId: c.id }) : it), { noAvatar: true, noChannel: true }));
  }

  async function viewPlaylist(m, q, ctx) {
    const id = q.list;
    if (!id) { setView(errorBox("That isn't a valid playlist link.")); return; }
    setView(`<div class="pl"><div class="pl-card"><div class="thumb sk"></div><div class="sk sk-line" style="height:22px"></div></div>${skeletonList(8)}</div>`);
    const d = await apiGet(U.playlist(id));
    if (!ctx.live()) return;
    const p = d.playlist;
    title(p.title);
    let all = d.items.slice();
    const first = all[0];
    setView(`<div class="pl"><div class="pl-card" style="--pl-bg:url('${E(p.thumb)}')">
        <a class="thumb" href="${first ? `/watch?v=${first.id}&list=${E(id)}` : "#"}" data-link>${thumbImg(p.thumb)}</a>
        <h1>${E(p.title)}</h1>
        <div class="sub">${p.ownerId ? `<a href="/channel/${E(p.ownerId)}" data-link><b>${E(p.owner)}</b></a>` : `<b>${E(p.owner)}</b>`}</div>
        <div class="sub">${E([p.count, p.views, p.updated].filter(Boolean).join(" • "))}</div>
        <div class="acts">${first ? `<a class="btn primary" href="/watch?v=${first.id}&list=${E(id)}" data-link>${I("play")} Play all</a>
          <button class="btn" type="button" data-action="pl-shuffle">${I("shuffle")} Shuffle</button>
          <button class="btn" type="button" data-action="pl-download">${I("download")} Download</button>` : ""}
          <a class="btn" href="https://www.youtube.com/playlist?list=${E(id)}" target="_blank" rel="noopener" aria-label="Open on YouTube">${I("external")}</a></div>
        ${p.description ? `<p>${E(p.description)}</p>` : ""}</div>
      <div class="list numbered" id="pl-list">${all.map((it, i) => rowItem(it, { compact: true, list: id, idx: i + 1 })).join("")}</div></div>`);
    $("#pl-list").dataset.list = id;
    let n = all.length, plCont = d.cont;
    infinite($("#pl-list"), d.cont, c => api(`/api/playlist?list=${encodeURIComponent(id)}&cont=${encodeURIComponent(c)}`).then(r => { plCont = r.cont; return r; }), ctx, items => {
      all = all.concat(items);
      return items.map(it => rowItem(it, { compact: true, list: id, idx: ++n })).join("");
    });
    viewEl.dataset.plItems = "";
    viewEl._plAll = () => all;
    viewEl._plCont = () => plCont;
    viewEl._plInfo = { id, title: p.title, count: p.count };
  }

  async function viewSubs(m, q, ctx) {
    title("Subscriptions");
    const filter = q.show || "";
    const head = `<div class="page-h"><h1>Subscriptions</h1><span class="sp"></span>
      <button class="btn sm" type="button" data-action="import-subs">${I("upload")} Import</button>${S.subs.length ? `<button class="btn sm" type="button" data-action="export-library">${I("download")} Export</button>` : ""}</div>`;
    if (!S.subs.length) {
      setView(head + `<div class="empty">${I("subs")}<h3>No subscriptions yet</h3><p>Subscribe to channels and their newest uploads collect here. No account needed. Moving from YouTube? Import <code>subscriptions.csv</code> from Google Takeout.</p></div>`);
      return;
    }
    const chips = `<div class="chips">${[["", "All"], ["video", "Videos"], ["short", "Shorts"]].map(([v, l]) => `<a class="chip ${filter === v ? "on" : ""}" href="/feed/subscriptions${v ? `?show=${v}` : ""}" data-link>${l}</a>`).join("")}</div>`;
    setView(head + chips + skeletonGrid(8));
    const d = await api("/api/feed", { json: { channels: S.subs.map(s => s.id) } });
    if (!ctx.live()) return;
    const subMap = Object.fromEntries(S.subs.map(s => [s.id, s]));
    const items = d.items.filter(i => !filter || i.type === filter).map(i => Object.assign(i, { avatar: (subMap[i.channelId] || {}).avatar || "" }));
    const manage = `<div class="sec-h"><h2>Manage</h2><span class="muted">${plural(S.subs.length, "channel")}</span></div><div class="subs-manage">${S.subs.map(s => `<div class="it">${s.avatar ? `<img src="${E(s.avatar)}" alt="" loading="lazy">` : ""}<a href="/channel/${s.id}" data-link>${E(s.title)}</a><button class="ib sm" type="button" data-action="unsub" data-cid="${E(s.id)}" aria-label="Unsubscribe">${I("close")}</button></div>`).join("")}</div>`;
    let body;
    if (!items.length) body = `<div class="empty"><p>Nothing new.</p></div>`;
    else if (filter) body = `<div class="${filter === "short" ? "grid shorts" : "grid"}">${gridHtml(items)}</div>`;
    else {                                   // "All": shorts get their own shelf so the video grid stays even
      const shorts = items.filter(i => i.type === "short"), vids = items.filter(i => i.type !== "short");
      body = (shorts.length ? `<div class="sec-h" style="margin-top:4px"><h2>Shorts</h2><a class="more" href="/feed/subscriptions?show=short" data-link>See all</a></div><div class="shelf-shorts">${shorts.slice(0, 14).map(shortCard).join("")}</div><div class="sec-h"><h2>Videos</h2></div>` : "") +
        `<div class="grid">${gridHtml(vids)}</div>`;
    }
    setView(head + chips + body + manage);
  }

  function dayLabel(t) {
    const d = new Date(t), now = new Date();
    const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
    return days === 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? d.toLocaleDateString(undefined, { weekday: "long" }) : d.toLocaleDateString(undefined, { month: "long", day: "numeric", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  }
  function viewHistory(m, q) {
    title("History");
    const f = (q.q || "").toLowerCase();
    const items = S.history.filter(h => !f || (h.title || "").toLowerCase().includes(f) || (h.channel || "").toLowerCase().includes(f));
    let out = `<div class="page-h"><h1>History</h1><span class="sp"></span><input class="input" id="hist-filter" placeholder="Search history" value="${E(q.q || "")}" style="width:220px">
      ${S.history.length ? `<button class="btn sm danger" type="button" data-action="clear-history">${I("trash")} Clear all</button>` : ""}</div>`;
    if (!items.length) { setView(out + `<div class="empty">${I("history")}<h3>${f ? "No matches" : "Nothing watched yet"}</h3><p>Videos you watch show up here, with where you left off.</p></div>`); bindHistFilter(); return; }
    let last = "";
    out += `<div class="list" style="max-width:980px">`;
    for (const h of items.slice(0, 300)) {
      const l = dayLabel(h.at);
      if (l !== last) { out += `<div class="sec-h" style="margin:${last ? 20 : 0}px 0 2px"><h2 style="font-size:15px">${E(l)}</h2></div>`; last = l; }
      out += rowItem({ ...h, type: "video" }, { compact: true }).replace('<div style="min-width:0">', `<button class="ib sm" type="button" data-action="hist-remove" data-vid="${E(h.id)}" aria-label="Remove" style="position:absolute;right:0;top:0">${svg("close")}</button><div style="min-width:0;padding-right:36px">`);
    }
    setView(out + `</div>`);
    bindHistFilter();
  }
  function bindHistFilter() {
    const inp = $("#hist-filter"); if (!inp) return;
    let t = 0;
    inp.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { history.replaceState(history.state, "", `/feed/history${inp.value ? `?q=${encodeURIComponent(inp.value)}` : ""}`); render(main.scrollTop); setTimeout(() => { const i = $("#hist-filter"); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }); }, 220); });
  }
  function viewSaved() {
    title("Saved");
    const head = `<div class="page-h"><h1>Saved</h1><span class="muted">${plural(S.saved.length, "video")}</span><span class="sp"></span>${S.saved.length ? `<button class="btn sm" type="button" data-action="saved-download">${I("download")} Download all</button>` : ""}</div>`;
    if (!S.saved.length) { setView(head + `<div class="empty">${I("bookmark")}<h3>Nothing saved yet</h3><p>Use the bookmark on any video to keep it here for later.</p></div>`); return; }
    setView(head + `<div class="grid">${S.saved.map(s => videoCard({ ...s, type: "video" })).join("")}</div>`);
  }

  // downloads page
  function viewDownloads() {
    title("Downloads");
    setView(`<div class="page-h"><h1>Downloads</h1><span class="sp"></span><button class="btn sm" type="button" data-action="dl-clear">${I("trash")} Clear finished</button></div><div id="dl-tools"></div><div id="dl-list"><div class="loading-more busy"><div class="spin"></div></div></div>`);
  }
  function renderDownloads(d) {
    const t = d.tools, tl = $("#dl-tools"), ls = $("#dl-list");
    if (!tl || !ls) return;
    const task = t.task || {};
    const running = task.status === "running";
    const taskLine = name => task.name === name && task.status !== "idle" ? `<div class="n">${running ? `<div class="bar"><b style="width:${Math.round(task.progress * 100)}%"></b></div>` : E(task.message)}</div>` : "";
    const tsig = JSON.stringify([t, S.desktop, S.folderPicker]);   // only rebuild when something changed
    if (tl.dataset.sig !== tsig) { tl.dataset.sig = tsig;
    tl.innerHTML = `<div class="panel"><h3>Tools</h3><div class="tools">
      <div class="tool"><span class="k">Save to</span><div class="v">${I("folder")} <span class="path" title="${E(t.folder)}">${E(t.folder)}</span></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${S.desktop ? `<button class="btn sm" type="button" data-action="open-folder">${I("external")} Open</button>` : ""}${S.folderPicker ? `<button class="btn sm" type="button" data-action="pick-folder">Change</button>` : `<a class="btn sm" href="/settings" data-link>Change</a>`}</div></div>
      <div class="tool"><span class="k">ffmpeg</span><div class="v"><span class="${t.ffmpeg ? "ok-dot" : "no-dot"}"></span><span>${t.ffmpeg ? "Installed" : "Not installed"}</span></div>
        <div class="n">${t.ffmpeg ? "HD video (merge), MP3 and cover art are on." : "Needed for video above 360p and for MP3. About 100 MB."}</div>
        ${!t.ffmpeg && t.canInstallFfmpeg ? `<button class="btn sm grad" type="button" data-action="install-ffmpeg" ${running ? "disabled" : ""}>${I("download")} Install ffmpeg</button>` : ""}
        ${!t.ffmpeg && !t.canInstallFfmpeg ? `<div class="n">Install it with your system's package manager.</div>` : ""}${taskLine("ffmpeg")}</div>
      <div class="tool"><span class="k">yt-dlp</span><div class="v"><span class="ok-dot"></span><span>${E(t.ytdlp)}${t.ytdlpSource === "updated" ? " (updated)" : ""}</span></div>
        <div class="n">${t.ytdlpPending ? `Version ${E(t.ytdlpPending)} is ready: restart the app to use it.` : "If downloads start failing, YouTube probably changed something. Update this."}</div>
        <button class="btn sm" type="button" data-action="update-ytdlp" ${running ? "disabled" : ""}>${I("retry")} Check for update</button>${taskLine("yt-dlp")}</div>
      <div class="tool"><span class="k">JavaScript runtime</span><div class="v"><span class="${t.jsRuntime ? "ok-dot" : "no-dot"}"></span><span>${E(t.jsRuntime || "missing")}</span></div>
        <div class="n">${t.jsRuntime ? "Solves YouTube's player checks, so every format is available." : "Some formats may be missing."}</div></div>
    </div></div>`;
    hydrate(tl); }
    const jobs = d.jobs;
    if (!jobs.length) { ls.innerHTML = `<div class="empty">${I("download")}<h3>No downloads yet</h3><p>Use <b>Download</b> on any video, or the download icon on a thumbnail, to save it as video or audio.</p></div>`; hydrate(ls); return; }
    const sig = JSON.stringify(jobs.map(j => [j.id, j.status, Math.round(j.progress * 200), j.stage, j.exists]));
    if (ls.dataset.sig === sig) return;
    ls.dataset.sig = sig;
    ls.innerHTML = `<div class="panel" style="padding:8px">${jobs.map(j => {
      const active = ["queued", "downloading", "processing"].includes(j.status);
      const tag = j.kind === "audio" ? j.quality : (j.quality === "best" ? "best" : `${j.quality}p`);
      let st = "";
      if (j.status === "queued") st = `<span>Waiting…</span>`;
      else if (j.status === "downloading") st = `<span>${E(j.stage || "Downloading")} ${Math.round(j.progress * 100)}%</span>${j.speed ? `<span>${bytes(j.speed)}/s</span>` : ""}${j.eta ? `<span>${hms(j.eta)} left</span>` : ""}${j.size ? `<span>${bytes(j.size)}</span>` : ""}`;
      else if (j.status === "processing") st = `<span>${E(j.stage || "Processing")}…</span>`;
      else if (j.status === "done") st = `<span class="d">${I("check")} Done</span>${j.size ? `<span>${bytes(j.size)}</span>` : ""}${j.exists ? "" : `<span class="e">File moved or deleted</span>`}<span class="dim">${E(j.filename)}</span>`;
      else if (j.status === "error") st = `<span class="e">${E(j.error || "Failed")}</span>`;
      else st = `<span class="dim">Canceled</span>`;
      const acts = [];
      if (j.status === "done" && j.exists) {
        if (S.desktop) acts.push(`<button class="ib sm" type="button" data-action="dl-open" data-id="${j.id}" title="Open">${svg("play")}</button><button class="ib sm" type="button" data-action="dl-reveal" data-id="${j.id}" title="Show in folder">${svg("folder")}</button>`);
        else acts.push(`<a class="ib sm" href="/api/downloads/${j.id}/file" download title="Save file">${svg("download")}</a>`);
      }
      if (active) acts.push(`<button class="ib sm" type="button" data-action="dl-cancel" data-id="${j.id}" title="Cancel">${svg("stop")}</button>`);
      if (j.status === "error" || j.status === "canceled") acts.push(`<button class="ib sm" type="button" data-action="dl-retry" data-id="${j.id}" title="Retry">${svg("retry")}</button>`);
      if (!active) acts.push(`<button class="ib sm" type="button" data-action="dl-remove" data-id="${j.id}" title="Remove from list">${svg("close")}</button>`);
      return `<div class="dl-row"><a class="thumb" href="/watch?v=${E(j.videoId)}" data-link>${thumbImg(j.thumb)}</a>
        <div style="min-width:0"><div class="title">${E(j.title)}</div>${active ? `<div class="bar"><b style="width:${Math.max(2, Math.round(j.progress * 100))}%"></b></div>` : ""}
        <div class="dl-st"><span class="tag">${E(tag)}</span>${j.group ? `<span class="tag grp" title="Playlist">${svg("playlist")}${E(j.group)}</span>` : ""}${st}</div></div><div class="dl-acts">${acts.join("")}</div></div>`;
    }).join("")}</div>`;
    hydrate(ls);
  }

  const REGIONS = [["IN", "India"], ["US", "United States"], ["GB", "United Kingdom"], ["CA", "Canada"], ["AU", "Australia"], ["NZ", "New Zealand"], ["IE", "Ireland"], ["DE", "Germany"], ["FR", "France"], ["ES", "Spain"], ["IT", "Italy"], ["NL", "Netherlands"], ["SE", "Sweden"], ["PL", "Poland"], ["UA", "Ukraine"], ["RU", "Russia"], ["TR", "Turkey"], ["BR", "Brazil"], ["MX", "Mexico"], ["AR", "Argentina"], ["CO", "Colombia"], ["JP", "Japan"], ["KR", "South Korea"], ["TW", "Taiwan"], ["HK", "Hong Kong"], ["ID", "Indonesia"], ["PH", "Philippines"], ["VN", "Vietnam"], ["TH", "Thailand"], ["MY", "Malaysia"], ["SG", "Singapore"], ["PK", "Pakistan"], ["BD", "Bangladesh"], ["NP", "Nepal"], ["LK", "Sri Lanka"], ["AE", "United Arab Emirates"], ["SA", "Saudi Arabia"], ["EG", "Egypt"], ["NG", "Nigeria"], ["KE", "Kenya"], ["ZA", "South Africa"]];
  function viewSettings() {
    title("Settings");
    const s = S.settings;
    const sel = (key, opts) => `<select class="select" data-setting="${key}">${opts.map(([v, l]) => `<option value="${E(v)}" ${String(s[key]) === String(v) ? "selected" : ""}>${E(l)}</option>`).join("")}</select>`;
    const tog = key => `<label class="toggle"><input type="checkbox" data-setting="${key}" ${s[key] !== false ? "checked" : ""}><b></b></label>`;
    setView(`<div class="page-h"><h1>Settings</h1></div><div style="max-width:820px">
      <div class="panel"><h3>Browsing</h3>
        <div class="set-row"><div class="l"><b>Region</b><span>Popular videos and search results are tuned for this country.</span></div>${sel("gl", REGIONS)}</div>
        <div class="set-row"><div class="l"><b>Autoplay</b><span>Play the next related video when one ends.</span></div>${tog("autoplay")}</div>
        <div class="set-row"><div class="l"><b>Comments</b><span>Show comments under videos.</span></div>${tog("comments")}</div></div>
      <div class="panel"><h3>Look</h3>
        <div class="set-row"><div class="l"><b>Theme</b></div>${sel("theme", [["dark", "Dark"], ["light", "Light"]])}</div>
        <div class="set-row"><div class="l"><b>Animated background</b><span>The glowing glyph field. It pauses while a video plays, while you scroll, and when the window isn't focused.</span></div>${tog("fx")}</div>
        <div class="set-row"><div class="l"><b>Frosted glass</b><span>Real blur behind the window. Looks nicer but costs a lot of GPU time; leave it off on laptops.</span></div><label class="toggle"><input type="checkbox" data-setting="blur" ${s.blur === true ? "checked" : ""}><b></b></label></div></div>
      <div class="panel"><h3>Downloads</h3>
        <div class="set-row"><div class="l"><b>Default video quality</b><span>Marked in the download menu.</span></div>${sel("videoQuality", [["best", "Best"], ["2160", "2160p"], ["1440", "1440p"], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"]])}</div>
        <div class="set-row"><div class="l"><b>Default audio format</b></div>${sel("audioFormat", [["m4a", "M4A"], ["mp3", "MP3"], ["opus", "Opus"]])}</div>
        <div class="set-row"><div class="l"><b>Save to</b><span class="path" id="set-folder">${E((S.tools && S.tools.folder) || s.downloadDir || "")}</span></div>
          ${S.folderPicker ? `<button class="btn sm" type="button" data-action="pick-folder">Change…</button>` : `<input class="input" data-setting="downloadDir" placeholder="Default (Downloads/Tube)" value="${E(s.downloadDir || "")}" style="width:280px">`}</div></div>
      <div class="panel"><h3>Your data</h3>
        <div class="set-row"><div class="l"><b>Library</b><span>${plural(S.subs.length, "subscription")}, ${plural(S.saved.length, "saved video")}, ${S.history.length} in history. Stored only on this computer.</span></div>
          <button class="btn sm" type="button" data-action="export-library">${I("download")} Export</button><button class="btn sm" type="button" data-action="import-subs">${I("upload")} Import</button></div>
        <div class="set-row"><div class="l"><b>Search history</b><span>${S.searches.length} recent ${S.searches.length === 1 ? "search" : "searches"}</span></div><button class="btn sm danger" type="button" data-action="clear-searches">Clear</button></div>
        <div class="set-row"><div class="l"><b>Watch history</b></div><button class="btn sm danger" type="button" data-action="clear-history">Clear</button></div></div>
      <p class="dim" style="font-size:12px">Tube talks to YouTube directly from this computer. There's no account and no server in between. Downloads use yt-dlp.</p></div>`);
    tools().then(t => { const f = $("#set-folder"); if (f && t) f.textContent = t.folder; });
  }
  function setSetting(key, value) {
    S.settings[key] = value;
    persist("settings", 200);
    if (key === "theme") applyTheme();
    if (key === "fx") { html.dataset.fx = value ? "on" : "off"; value ? mountFx() : unmountFx(); }
    if (key === "blur") html.dataset.blur = value ? "on" : "off";
    if (key === "gl") homeCache = null;
    if (key === "downloadDir") setTimeout(() => tools(true), 600);
  }
  function applyTheme() {
    const t = S.settings.theme === "light" ? "light" : "dark";
    html.dataset.theme = t;
    $('[data-action="theme"]').innerHTML = I(t === "light" ? "moon" : "sun");
    if (fx.bg) fx.bg.set({ lightMode: t === "light" });
  }

  // ------------------------------------------------------------------ search box + suggestions
  const form = $("#search"), input = $("#q"), sug = $("#suggest");
  let sugItems = [], sugSel = -1, sugT = 0, sugReq = 0;
  const isUrl = v => /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\/|^@[\w.-]{3,}$/i.test(v.trim());
  function showSuggest(list, recent) {
    sugItems = list; sugSel = -1;
    if (!list.length) return hideSuggest();
    const v = input.value.trim().toLowerCase();
    sug.innerHTML = (recent ? `<div class="suggest-h">Recent</div>` : "") + list.map((s, i) => {
      const t = E(s), b = v && s.toLowerCase().startsWith(v) ? `${E(s.slice(0, v.length))}<b>${E(s.slice(v.length))}</b>` : t;
      return `<button type="button" data-i="${i}" role="option">${I(recent ? "history" : "search")}<span>${recent ? t : b}</span>${recent ? `<span class="sg-x" data-x="${i}">Remove</span>` : ""}</button>`;
    }).join("");
    hydrate(sug);
    sug.hidden = false;
  }
  function hideSuggest() { sug.hidden = true; sugSel = -1; }
  input.addEventListener("input", () => {
    clearTimeout(sugT);
    const v = input.value.trim();
    if (!v) return showSuggest(S.searches.slice(0, 8), true);
    if (isUrl(v)) return showSuggest([], false);
    const my = ++sugReq;
    sugT = setTimeout(async () => {
      try { const list = await api(`/api/suggest?q=${encodeURIComponent(v)}`); if (my === sugReq && document.activeElement === input) showSuggest(list, false); } catch (e) {}
    }, 110);
  });
  input.addEventListener("focus", () => { if (!input.value.trim()) showSuggest(S.searches.slice(0, 8), true); });
  input.addEventListener("blur", () => setTimeout(hideSuggest, 150));
  input.addEventListener("keydown", e => {
    if (sug.hidden || !sugItems.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sugSel = (sugSel + (e.key === "ArrowDown" ? 1 : -1) + sugItems.length + 1) % (sugItems.length + 1) - 0;
      if (sugSel === sugItems.length) sugSel = -1;
      $$("button", sug).forEach((b, i) => b.classList.toggle("sel", i === sugSel));
      if (sugSel >= 0) input.value = sugItems[sugSel];
    } else if (e.key === "Escape") hideSuggest();
  });
  sug.addEventListener("mousedown", e => e.preventDefault());
  sug.addEventListener("click", e => {
    const x = e.target.closest("[data-x]");
    if (x) { const s = sugItems[+x.dataset.x]; S.searches = S.searches.filter(q => q !== s); persist("searches"); showSuggest(S.searches.slice(0, 8), true); return; }
    const b = e.target.closest("button[data-i]");
    if (b) { input.value = sugItems[+b.dataset.i]; doSearch(); }
  });
  form.addEventListener("submit", e => { e.preventDefault(); doSearch(); });
  async function doSearch() {
    const v = input.value.trim();
    hideSuggest();
    if (!v) return;
    input.blur();
    if (isUrl(v)) return openYouTubeLink(v);
    S.searches = [v, ...S.searches.filter(q => q.toLowerCase() !== v.toLowerCase())].slice(0, 30);
    persist("searches", 800);
    navigate(`/results?search_query=${encodeURIComponent(v)}`);
  }
  async function openYouTubeLink(url) {
    try {
      const r = await api(`/api/resolve?url=${encodeURIComponent(url)}`);
      const t = (url.match(/[?&]t=([\dhms]+)/) || [])[1];
      if (r.kind === "video" || r.kind === "short") navigate(`/watch?v=${r.id}${r.list ? `&list=${r.list}` : ""}${t ? `&t=${t}` : ""}`);
      else if (r.kind === "channel") navigate(`/channel/${r.id}`);
      else if (r.kind === "playlist") navigate(`/playlist?list=${r.id}`);
    } catch (e) { toast(e.message); }
  }

  // ------------------------------------------------------------------ global events
  document.addEventListener("click", e => {
    const a = e.target.closest("a[data-link]");
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
      const href = a.getAttribute("href");
      if (href && href !== "#") { e.preventDefault(); if (href.startsWith("/shorts/")) seedShortsFrom(a); navigate(href); return; }
    }
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const act = b.dataset.action;
    const it = b.dataset.vid ? (ITEMS.get(b.dataset.vid) || { id: b.dataset.vid }) : null;
    switch (act) {
      case "back": history.back(); break;
      case "forward": history.forward(); break;
      case "reload": render(main.scrollTop); break;
      case "theme": setSetting("theme", S.settings.theme === "light" ? "dark" : "light"); break;
      case "save": e.preventDefault(); toggleSave(it); break;
      case "dl-menu": e.preventDefault(); e.stopPropagation(); openDlMenu(b, it); break;
      case "sub": toggleSub({ id: b.dataset.cid, title: b.dataset.title, avatar: b.dataset.avatar, handle: b.dataset.handle }); break;
      case "unsub": { const s = S.subs.find(x => x.id === b.dataset.cid); if (s) { toggleSub(s); render(main.scrollTop); } break; }
      case "share": shareVideo(b, it); break;
      case "watch-more": openPop(b, `<button type="button" data-v="yt">${I("external")} Open on YouTube</button><button type="button" data-v="time">${I("clock")} Copy link at current time</button><button type="button" data-v="thumb">${I("film")} Open thumbnail</button>`, v => {
        if (v === "yt") window.open(`https://www.youtube.com/watch?v=${it.id}&t=${Math.floor(curTime())}s`, "_blank", "noopener");
        if (v === "time") copy(`https://youtu.be/${it.id}?t=${Math.floor(curTime())}`, "Link with timestamp copied");
        if (v === "thumb") window.open(`https://i.ytimg.com/vi/${it.id}/maxresdefault.jpg`, "_blank", "noopener");
      }); break;
      case "seek": e.preventDefault(); seek(+b.dataset.t); break;
      case "open-yt": e.preventDefault(); openYouTubeLink(b.dataset.url); break;
      case "toggle-open": b.classList.toggle("open"); break;
      case "shelf": { const tr = b.closest(".shelf").querySelector(".shelf-track"); tr.scrollBy({ left: +b.dataset.dir * tr.clientWidth * 0.9, behavior: "smooth" }); break; }
      case "filters": filtersPop(b); break;
      case "mini-expand": { const h = $("#mini-title").getAttribute("href"); h && navigate(h); break; }
      case "mini-close": closePlayer(); break;
      case "shuffle": Pl.shuffle = !Pl.shuffle; b.classList.toggle("on", Pl.shuffle); toast(Pl.shuffle ? "Shuffle on" : "Shuffle off"); break;
      case "pl-download": {
        const all = viewEl._plAll ? viewEl._plAll() : [];
        if (!all.length) break;
        const info = viewEl._plInfo || {};
        openBatchDlMenu(b, `<div class="pop-note" style="padding-top:8px">Downloads every video${info.count ? ` (${E(info.count)})` : ""} into a folder named after the playlist.</div><div class="pop-sep"></div>`,
          all.map(x => x.id).filter(Boolean),
          v => { const [kind, quality] = v.split(":"); downloadPlaylist(kind, quality, viewEl._plAll, viewEl._plCont, info); });
        break;
      }
      case "up-chip": upChip(b); break;
      case "game-sort": openPop(b, GSORTS.map(([k, l]) => `<button type="button" data-v="${k}">${l}${k === b.dataset.sort ? " <small>current</small>" : ""}</button>`).join(""),
        v => navigate(`/playables?${b.dataset.new ? "new=1&" : ""}sort=${v}`)); break;
      case "game-start": startGame(); break;
      case "game-restart": { const fr = $("#g-frame"); if (fr) { fr.classList.remove("ready"); fr.src = fr.src; } else startGame(); break; }
      case "game-mute": {
        const m = !gameMuted();
        try { localStorage.setItem("game.muted", m ? "1" : ""); } catch (x) {}
        b.innerHTML = I(m ? "mute" : "vol"); gamePost("audio", { enabled: !m }); break;
      }
      case "game-fs": { const st = $("#g-stage"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else if (st) st.requestFullscreen().catch(() => {}); break; }
      case "pl-shuffle": { const all = viewEl._plAll ? viewEl._plAll() : []; if (all.length) { Pl.shuffle = true; const x = all[Math.floor(Math.random() * all.length)]; const list = new URLSearchParams(location.search).get("list"); Pl.list = list; navigate(`/watch?v=${x.id}&list=${list}`); Pl.shuffle = true; } break; }
      case "pl-download": plDownloadMenu(b); break;
      case "saved-download": bulkDownloadMenu(b, () => S.saved.slice()); break;
      case "replies": loadReplies(b); break;
      case "cmt-sort": { const sorts = JSON.parse(b.dataset.sorts || "[]"); openPop(b, sorts.map((s, i) => `<button type="button" data-v="${i}">${E(s.title)}</button>`).join(""), v => { const s = sorts[+v]; const lst = $("#cmt-list"); lst.innerHTML = ""; $(".comments-h [data-action=cmt-sort]").remove(); const ctx = { live: () => true }; loadComments(s.token, ctx); }); break; }
      case "clear-history": if (confirm("Clear your whole watch history?")) { S.history = []; persist("history", 0); render(0); } break;
      case "clear-searches": S.searches = []; persist("searches", 0); render(main.scrollTop); toast("Search history cleared"); break;
      case "hist-remove": e.preventDefault(); S.history = S.history.filter(h => h.id !== b.dataset.vid); persist("history"); b.closest(".row").remove(); break;
      case "import-subs": importLibrary(); break;
      case "export-library": exportLibrary(); break;
      case "dl-clear": api("/api/downloads/clear", { method: "POST" }).then(() => { $("#dl-list") && ($("#dl-list").dataset.sig = ""); pollDownloads(true); }); break;
      case "dl-cancel": case "dl-retry": case "dl-remove": case "dl-open": case "dl-reveal":
        api(`/api/downloads/${b.dataset.id}/${act.slice(3)}`, { method: "POST" }).then(() => pollDownloads(true)).catch(err => toast(err.message)); break;
      case "open-folder": api("/api/folder/open", { method: "POST" }).catch(err => toast(err.message)); break;
      case "pick-folder": api("/api/folder/pick", { method: "POST" }).then(r => { if (r.path) { S.settings.downloadDir = r.path; toast("Downloads will be saved to " + r.path); tools(true).then(() => { if (route.name === "settings") render(main.scrollTop); else pollDownloads(true); }); } }).catch(err => toast(err.message)); break;
      case "install-ffmpeg": api("/api/tools/ffmpeg", { method: "POST" }).then(() => pollDownloads(true)).catch(err => toast(err.message)); break;
      case "update-ytdlp": api("/api/tools/ytdlp", { method: "POST" }).then(() => pollDownloads(true)).catch(err => toast(err.message)); break;
    }
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (el.dataset.setting) setSetting(el.dataset.setting, el.type === "checkbox" ? el.checked : el.value);
    if (el.dataset.action === "autoplay") setSetting("autoplay", el.checked);
  });
  main.addEventListener("click", e => {
    const d = e.target.closest("#desc");
    if (d && !d.classList.contains("open") && !e.target.closest("a")) { d.classList.add("open"); const t = d.querySelector(".desc-tags"); t && (t.hidden = false); d.querySelector(".desc-more").textContent = "Show less"; return; }
    if (e.target.closest(".desc-more") && d) { d.classList.remove("open"); const t = d.querySelector(".desc-tags"); t && (t.hidden = true); e.target.textContent = "Show more"; e.stopPropagation(); }
  });
  document.addEventListener("keydown", e => {
    const ae = document.activeElement, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && !(ae.type === "range");
    if (!typing && Pl.id && (route.name === "watch" || host.contains(ae)) && TP.key(e)) return;
    if (e.key === "/" && !typing) { e.preventDefault(); input.focus(); input.select(); }
    else if (e.key === "Escape") { closePop(); hideSuggest(); }
    else if (e.altKey && e.key === "ArrowLeft") history.back();
    else if (e.altKey && e.key === "ArrowRight") history.forward();
  });
  let hoverT = 0, hoverA = null;
  const playPre = new Map();                 // stream info warmed on hover, so a click starts in well under a second
  function prefetchPlay(id) {
    const at = playPre.get(id);
    if (at && Date.now() - at < 30 * 60e3) return;
    if (playPre.size > 60) playPre.delete(playPre.keys().next().value);
    playPre.set(id, Date.now());
    TP.preload(id);
  }
  document.addEventListener("pointerover", e => {
    const a = e.target.closest && e.target.closest("a[data-link]");
    if (a === hoverA) return;
    hoverA = a; clearTimeout(hoverT);
    if (!a || scrollT) return;
    hoverT = setTimeout(() => {
      let u; try { u = new URL(a.href); } catch (e) { return; }
      const sp = u.searchParams, m = u.pathname.match(/^\/channel\/(UC[\w-]{22})(?:\/(\w+))?\/?$/);
      let url = null;
      if (u.pathname === "/watch" && sp.get("v") && sp.get("v") !== Pl.id) { url = U.video(sp.get("v"), sp.get("list")); prefetchPlay(sp.get("v")); }
      else if (m) url = U.channel(m[1], (m[2] || "videos").toLowerCase(), sp.get("sort") || "");
      else if (u.pathname === "/playlist" && sp.get("list")) url = U.playlist(sp.get("list"));
      if (url) apiGet(url).catch(() => {});
    }, 140);
  }, { passive: true });
  // mouse back/forward buttons
  addEventListener("mouseup", e => { if (e.button === 3) { e.preventDefault(); history.back(); } if (e.button === 4) { e.preventDefault(); history.forward(); } });
  // fade thumbnails in
  document.addEventListener("load", e => { if (e.target.tagName === "IMG") e.target.classList.remove("ld"); }, true);

  function copy(text, msg) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(msg || "Copied"), () => {
      const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); toast(msg || "Copied"); } catch (e) { toast(text); }
      t.remove();
    });
  }
  function shareVideo(anchor, it) {
    openPop(anchor, `<button type="button" data-v="link">${I("link")} Copy link</button><button type="button" data-v="time">${I("clock")} Copy link at ${hms(curTime())}</button><button type="button" data-v="yt">${I("external")} Open on YouTube</button>`, v => {
      if (v === "link") copy(`https://youtu.be/${it.id}`, "Link copied");
      if (v === "time") copy(`https://youtu.be/${it.id}?t=${Math.floor(curTime())}`, "Link with timestamp copied");
      if (v === "yt") window.open(`https://www.youtube.com/watch?v=${it.id}`, "_blank", "noopener");
    });
  }
  async function loadReplies(b) {
    const wrap = b.parentElement;
    b.disabled = true;
    try {
      const d = await api(`/api/comments?cont=${encodeURIComponent(b.dataset.cont)}`);
      const box = document.createElement("div");
      box.innerHTML = d.items.map(commentHtml).join("");
      hydrate(box);
      b.replaceWith(...box.childNodes);
      if (d.cont) wrap.insertAdjacentHTML("beforeend", `<button class="link-btn" type="button" data-action="replies" data-cont="${E(d.cont)}">${I("down")} More replies</button>`), hydrate(wrap);
    } catch (e) { toast(e.message); b.disabled = false; }
  }
  function bulkDownloadMenu(anchor, getItems) {
    const first = getItems();
    Promise.resolve(first).then(list => openBatchDlMenu(anchor, `<div class="pop-note" style="padding-top:8px">Downloads all ${plural((list || []).length, "video")}.</div><div class="pop-sep"></div>`,
      (list || []).map(x => x.id).filter(Boolean), async v => {
        const [kind, q] = v.split(":");
        const items = await getItems();
        if (!items.length) return;
        if (items.length > 25 && !confirm(`Download ${items.length} videos?`)) return;
        for (const it of items) await queueDownload(it, kind, q, true);
        toast(`Queued ${plural(items.length, "download")}`, { label: "View", href: "/downloads" });
      }));
  }
  function plDownloadMenu(anchor) {
    bulkDownloadMenu(anchor, async () => {
      let all = viewEl._plAll ? viewEl._plAll() : [];
      let cont = viewEl._plCont;
      const list = new URLSearchParams(location.search).get("list");
      let guard = 0;
      while (cont && guard++ < 40) {             // load the rest of the playlist first
        const d = await api(`/api/playlist?list=${encodeURIComponent(list)}&cont=${encodeURIComponent(cont)}`);
        all = all.concat(d.items); cont = d.cont;
      }
      const seen = new Set();
      return all.filter(x => !seen.has(x.id) && seen.add(x.id));
    });
  }
  function importLibrary() {
    const f = document.createElement("input");
    f.type = "file"; f.accept = ".csv,.json,text/csv,application/json";
    f.onchange = async () => {
      const file = f.files[0]; if (!file) return;
      const text = await file.text();
      let added = 0;
      try {
        if (file.name.endsWith(".json") || text.trim().startsWith("{")) {
          const d = JSON.parse(text);
          for (const s of d.subs || []) if (s.id && !isSub(s.id)) { S.subs.push(s); added++; }
          for (const s of d.saved || []) if (s.id && !isSaved(s.id)) S.saved.push(s);
          if (Array.isArray(d.history) && !S.history.length) S.history = d.history;
          persist("saved"); persist("history");
        } else {                                    // Google Takeout subscriptions.csv: Channel Id,Channel Url,Channel Title
          for (const line of text.split(/\r?\n/).slice(1)) {
            const m = line.match(/^(UC[\w-]{22}),([^,]*),(.*)$/);
            if (m && !isSub(m[1])) { S.subs.push({ id: m[1], title: m[3].replace(/^"|"$/g, "").replace(/""/g, '"').trim(), avatar: "", handle: "", added: Date.now() }); added++; }
          }
        }
        persist("subs"); renderSideSubs();
        toast(added ? `Imported ${plural(added, "channel")}` : "Nothing new to import");
        render(main.scrollTop);
      } catch (e) { toast("That file couldn't be read"); }
    };
    f.click();
  }
  function exportLibrary() {
    const blob = new Blob([JSON.stringify({ app: "Tube", exported: new Date().toISOString(), subs: S.subs, saved: S.saved, history: S.history }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `tube-library-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    hydrate();
    try {
      const st = await api("/api/state");
      Object.assign(S, { subs: st.subs || [], saved: st.saved || [], history: st.history || [], searches: st.searches || [], settings: st.settings || {}, desktop: st.desktop, folderPicker: st.folderPicker });
    } catch (e) { toast("Couldn't load your library: " + e.message); }
    applyTheme();
    html.dataset.fx = S.settings.fx === false ? "off" : "on";
    html.dataset.blur = S.settings.blur === true ? "on" : "off";
    renderSideSubs();
    history.replaceState({ k: "root" }, "", location.href);
    render(0);
    pollDownloads(true);
    const startFx = () => { if (window.NeonGlyphs) mountFx(); else setTimeout(startFx, 120); };
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(startFx, { timeout: 1500 }) : startFx()), 300);
  }
  boot();
})();
