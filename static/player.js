/* Tube player — a <video> element driven by hls.js with our own controls.
   Streams come from the local server (/api/play, /api/hls/*), never from YouTube's embedded player.

   const p = TubePlayer(rootEl, { fsEl, desktop, onState(playing), onEnded(), hasNext(), onNext(), onTheater(), isMini() })
   p.load(id, start, meta) · p.stop() · p.play() · p.pause() · p.toggle() · p.seek(t, play) · p.time() · p.playing
   p.setMeta({ title, channel, duration }) · p.key(event) -> handled? · p.setTheater(on) · p.setMini(on) · p.exitFs()
   p.preload(id) · p.refreshNext() */
(function () {
  "use strict";

  const P = {
    play: '<path d="M7.5 4.6v14.8c0 .8.9 1.3 1.6.9l11.4-7.4c.6-.4.6-1.4 0-1.8L9.1 3.7c-.7-.4-1.6.1-1.6.9z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="5.5" y="4.5" width="4.5" height="15" rx="1.3" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4.5" height="15" rx="1.3" fill="currentColor" stroke="none"/>',
    next: '<path d="M5 5.6v12.8c0 .7.8 1.1 1.3.7l9.4-6.4c.5-.4.5-1.1 0-1.5L6.3 4.9C5.8 4.5 5 4.9 5 5.6z" fill="currentColor" stroke="none"/><path d="M19 5v14" stroke-width="2.4"/>',
    vol: '<path d="M11 5 6.5 9H3.5v6h3L11 19z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9.5 9.5 0 0 1 0 13"/>',
    volLow: '<path d="M11 5 6.5 9H3.5v6h3L11 19z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
    mute: '<path d="M11 5 6.5 9H3.5v6h3L11 19z" fill="currentColor"/><path d="m22 9.5-5 5M17 9.5l5 5"/>',
    cc: '<rect x="2.5" y="5" width="19" height="14" rx="3.5"/><path d="M10.2 10.3a2.3 2.3 0 1 0 0 3.4M17.2 10.3a2.3 2.3 0 1 0 0 3.4"/>',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    theater: '<rect x="2" y="6" width="20" height="12" rx="2.5"/>',
    theaterOff: '<rect x="5" y="8" width="14" height="8" rx="2"/>',
    fs: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    fsExit: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
    pip: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor"/>',
    lang: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    retry: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    rew: '<path d="M11 18 4 12l7-6z" fill="currentColor"/><path d="M20 18l-7-6 7-6z" fill="currentColor"/>',
    ffw: '<path d="m13 18 7-6-7-6z" fill="currentColor"/><path d="m4 18 7-6-7-6z" fill="currentColor"/>',
  };
  const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ""}</svg>`;
  const hms = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(x).padStart(2, "0")}`; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("tp." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("tp." + k, JSON.stringify(v)); } catch (e) {} },
  };
  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const CODEC_NAME = { avc: "H.264", vp9: "VP9", av1: "AV1" };

  let hlsP = null;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (!hlsP) hlsP = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "/static/vendor/hls.min.js?v=" + (document.documentElement.dataset.v || "1");
      s.async = true;
      s.onload = () => res(window.Hls);
      s.onerror = () => { hlsP = null; rej(new Error("Couldn't load the video engine")); };
      document.head.appendChild(s);
    });
    return hlsP;
  }

  async function fetchInfo(id, fresh) {
    const r = await fetch(`/api/play?v=${encodeURIComponent(id)}${fresh ? "&fresh=1" : ""}`);
    let j = null;
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((j && j.error) || `Couldn't load this video (${r.status})`);
    return j;
  }

  function TubePlayer(root, opts) {
    const o = opts || {};
    root.classList.add("tp", "paused");
    root.tabIndex = -1;
    root.innerHTML = `
      <video class="tp-video" playsinline preload="auto" disableremoteplayback x-webkit-airplay="deny"></video>
      <img class="tp-poster" alt="" decoding="async">
      <div class="tp-subs" aria-hidden="true"></div>
      <div class="tp-spin" aria-hidden="true"></div>
      <div class="tp-bezel" aria-hidden="true"></div>
      <div class="tp-flash" aria-hidden="true"></div>
      <button class="tp-big" type="button" data-a="toggle" aria-label="Play">${svg("play")}</button>
      <div class="tp-err" hidden><p></p><button type="button" data-a="retry">${svg("retry")}<span>Try again</span></button></div>
      <div class="tp-stats" hidden></div>
      <div class="tp-shade" aria-hidden="true"></div>
      <div class="tp-bar">
        <div class="tp-seek" role="slider" aria-label="Seek" tabindex="-1">
          <div class="tp-track"><i class="tp-buf"></i><i class="tp-hov"></i><i class="tp-prog"></i></div>
          <i class="tp-knob"></i>
          <div class="tp-pv"><div class="tp-pv-img"></div><b class="tp-pv-ch"></b><span class="tp-pv-t"></span></div>
        </div>
        <div class="tp-ctl">
          <button class="tp-b tp-play" type="button" data-a="toggle" aria-label="Play (k)">${svg("play")}</button>
          <button class="tp-b tp-next" type="button" data-a="next" aria-label="Next (Shift+N)" hidden>${svg("next")}</button>
          <div class="tp-vol">
            <button class="tp-b tp-mute" type="button" data-a="mute" aria-label="Mute (m)">${svg("vol")}</button>
            <input class="tp-volr" type="range" min="0" max="1" step="0.01" aria-label="Volume">
          </div>
          <div class="tp-time"><span class="tp-cur">0:00</span><span class="tp-sep"> / </span><span class="tp-dur"></span>
            <button class="tp-live" type="button" data-a="golive" hidden><i></i>LIVE</button><span class="tp-chap"></span></div>
          <span class="tp-sp"></span>
          <button class="tp-b tp-alb" type="button" data-a="audio" aria-label="Audio language" hidden>${svg("lang")}<em class="tp-al"></em></button>
          <button class="tp-b tp-ccb" type="button" data-a="cc" aria-label="Subtitles (c)" hidden>${svg("cc")}</button>
          <button class="tp-b tp-gear" type="button" data-a="menu" aria-label="Settings">${svg("gear")}<em class="tp-hd" hidden></em></button>
          <button class="tp-b tp-pipb" type="button" data-a="pip" aria-label="Picture in picture" hidden>${svg("pip")}</button>
          <button class="tp-b tp-thb" type="button" data-a="theater" aria-label="Theater mode (t)" hidden>${svg("theater")}</button>
          <button class="tp-b tp-fsb" type="button" data-a="fs" aria-label="Full screen (f)">${svg("fs")}</button>
        </div>
      </div>
      <div class="tp-menu" hidden></div>`;
    const $ = s => root.querySelector(s);
    const v = $(".tp-video"), poster = $(".tp-poster"), subsEl = $(".tp-subs"), bezelEl = $(".tp-bezel"), flashEl = $(".tp-flash");
    const errEl = $(".tp-err"), statsEl = $(".tp-stats"), seekEl = $(".tp-seek"), trackEl = $(".tp-track");
    const bufEl = $(".tp-buf"), hovEl = $(".tp-hov"), progEl = $(".tp-prog"), knobEl = $(".tp-knob");
    const pvEl = $(".tp-pv"), pvImg = $(".tp-pv-img"), pvCh = $(".tp-pv-ch"), pvT = $(".tp-pv-t");
    const playB = $(".tp-play"), nextB = $(".tp-next"), muteB = $(".tp-mute"), volR = $(".tp-volr");
    const curEl = $(".tp-cur"), durEl = $(".tp-dur"), sepEl = $(".tp-sep"), liveB = $(".tp-live"), chapEl = $(".tp-chap");
    const alB = $(".tp-alb"), alEl = $(".tp-al");
    const ccB = $(".tp-ccb"), gearB = $(".tp-gear"), hdEl = $(".tp-hd"), pipB = $(".tp-pipb"), thB = $(".tp-thb"), fsB = $(".tp-fsb");
    const menuEl = $(".tp-menu");

    const st = {
      id: null, info: null, meta: {}, hls: null, token: 0, mode: null, codec: "avc", live: false,
      start: 0, retries: 0, raf: 0, idleT: 0, lastS: -1, trackW: 0, scrub: false, scrubT: 0, wasPlaying: false,
      menu: null, cc: null, ccEl: null, fs: false, stats: false, statsT: 0, theater: false, sbLoaded: false,
    };

    // ---------------------------------------------------------------- load / teardown
    function teardown() {
      if (st.hls) { try { st.hls.destroy(); } catch (e) {} st.hls = null; }
      if (st.ccEl) { st.ccEl.remove(); st.ccEl = null; }
      subsEl.textContent = "";
      st.mode = null;
      if (v.getAttribute("src")) { v.removeAttribute("src"); try { v.load(); } catch (e) {} }
    }

    async function load(id, start, meta) {
      const tok = ++st.token;
      teardown();
      Object.assign(st, { id, start: start || 0, info: null, live: false, retries: 0, lastS: -1, cc: null, sbLoaded: false });
      st.meta = meta || {};
      root.classList.remove("err", "started", "live", "blocked", "ended", "has-ch", "dvr");
      root.classList.add("loading", "paused");
      errEl.hidden = true;
      poster.hidden = false;
      poster.dataset.step = "0";
      poster.src = `https://i.ytimg.com/vi/${id}/hq720.jpg`;
      trackEl.style.maskImage = trackEl.style.webkitMaskImage = "";
      chapEl.textContent = ""; curEl.textContent = hms(st.start);
      durEl.textContent = st.meta.duration ? hms(st.meta.duration) : "";
      liveB.hidden = true; ccB.hidden = true; hdEl.hidden = true; alB.hidden = true; st.audioPicked = false;
      setBar(bufEl, 0); setBar(progEl, 0);
      menuClose();
      refreshNext();
      let info;
      try {
        [info] = await Promise.all([fetchInfo(id), loadHls().catch(() => null)]);
      } catch (e) {
        if (tok === st.token) fail(e.message);
        return;
      }
      if (tok !== st.token) return;
      st.info = info;
      st.live = !!info.live;
      root.classList.toggle("live", st.live);
      liveB.hidden = !st.live;
      buildChapters();
      ccB.hidden = !(info.captions && info.captions.length);
      const pref = store.get("cc", "");
      if (pref && info.captions) {
        const c = info.captions.find(c => c.kind !== "tr" && c.lang.replace(/-orig$/, "").split("-")[0] === pref && c.kind === "manual")
          || info.captions.find(c => c.kind !== "tr" && c.lang.replace(/-orig$/, "").split("-")[0] === pref);
        if (c) setCC(c, false);
      }
      attach(st.live ? -1 : st.start);
    }

    function attach(start, resumePaused) {
      const info = st.info, Hls = window.Hls;
      const codecs = info.codecs || [];
      if (info.hls && Hls && Hls.isSupported()) {
        let codec = store.get("codec", "avc");
        if (!codecs.includes(codec)) codec = codecs.includes("avc") ? "avc" : codecs[0] || "avc";
        if (codec === "vp9" && !(window.MediaSource && MediaSource.isTypeSupported('video/mp4; codecs="vp09.00.40.08"'))) codec = "avc";
        st.codec = codec;
        st.mode = "hls";
        const pref = store.get("q", "auto");
        const hls = st.hls = new Hls({
          enableWorker: true,
          startPosition: start == null ? -1 : start,
          maxBufferLength: 30, maxMaxBufferLength: 90, backBufferLength: 20,
          capLevelToPlayerSize: true,            // auto quality never fetches more pixels than the player shows
          startFragPrefetch: true,
          abrEwmaDefaultEstimate: 4e6,
          testBandwidth: pref === "auto",
          liveSyncDurationCount: 3,
          enableWebVTT: false, enableIMSC1: false, enableCEA708Captions: false,   // subtitles are ours (setCC)
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (pref !== "auto") { const i = levelFor(pref); if (i >= 0) { hls.startLevel = i; hls.loadLevel = i; } }
          if (!resumePaused) play();
          updateHd();
        });
        hls.on(Hls.Events.LEVEL_SWITCHED, () => { updateHd(); if (st.menu === "main" || st.menu === "quality") menuOpen(st.menu); });
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => { applyAudioPref(); audioUI(); if (st.menu === "main" || st.menu === "audio") menuOpen(st.menu); });
        hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, () => { audioUI(); if (st.menu === "audio" || st.menu === "main") menuOpen(st.menu); });
        hls.on(Hls.Events.ERROR, (e, d) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && st.retries < 2) {
            st.retries++;
            if (st.retries === 2) hls.swapAudioCodec();
            hls.recoverMediaError();
            return;
          }
          if (d.type === Hls.ErrorTypes.NETWORK_ERROR && st.retries < 3) { st.retries++; refresh(); return; }
          fail(`Playback stopped (${d.details || d.type})`);
        });
        hls.loadSource(`/api/hls/master?v=${encodeURIComponent(st.id)}&codec=${codec}`);
        hls.attachMedia(v);
        return;
      }
      // no MediaSource / no HLS for this video: native HLS (Safari) or the progressive fallback stream
      st.mode = info.hls && v.canPlayType("application/vnd.apple.mpegurl") ? "native" : "file";
      v.src = st.mode === "native" ? `/api/hls/master?v=${encodeURIComponent(st.id)}&codec=avc` : `/api/stream?v=${encodeURIComponent(st.id)}`;
      if (start > 0) v.addEventListener("loadedmetadata", () => { try { v.currentTime = start; } catch (e) {} }, { once: true });
      if (!resumePaused) play();
    }

    // stream URLs expire after a few hours (or the network dropped): resolve again and carry on where we were
    async function refresh() {
      const tok = st.token, t = v.currentTime || st.start, paused = v.paused && root.classList.contains("started");
      root.classList.add("loading");
      try {
        const info = await fetchInfo(st.id, true);
        if (tok !== st.token) return;
        st.info = info;
      } catch (e) { if (tok === st.token) fail(e.message); return; }
      const keepCC = st.cc;
      teardown();
      attach(st.live ? -1 : t, paused);
      if (keepCC) setCC(keepCC, false);
    }

    function reattach() {                      // codec change: same info, new manifest, same position
      const t = v.currentTime, paused = v.paused, keepCC = st.cc;
      teardown();
      attach(st.live ? -1 : t, paused);
      if (keepCC) setCC(keepCC, false);
    }

    function fail(msg) {
      root.classList.remove("loading");
      root.classList.add("err");
      errEl.querySelector("p").textContent = msg || "This video can't be played";
      errEl.hidden = false;
      o.onState && o.onState(false);
    }

    function stop() {
      st.token++;
      teardown();
      st.id = null;
      root.classList.add("paused");
      exitFs();
      if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
    }

    // ---------------------------------------------------------------- playback
    function play() {
      if (!st.id) return;
      if (root.classList.contains("ended") && !st.live) { v.currentTime = 0; root.classList.remove("ended"); }
      const p = v.play();
      if (p && p.catch) p.catch(e => { if (e && e.name === "NotAllowedError") { root.classList.add("blocked"); root.classList.remove("loading"); } });
    }
    const pause = () => v.pause();
    function toggle(withBezel) {
      if (!st.id || root.classList.contains("err")) return;
      const willPlay = v.paused || v.ended;
      willPlay ? play() : pause();
      if (withBezel) bezel(willPlay ? "play" : "pause");
    }
    function range() {
      if (st.live && v.seekable.length) return [v.seekable.start(0), v.seekable.end(v.seekable.length - 1)];
      const d = v.duration;
      return [0, isFinite(d) && d > 0 ? d : (st.info && st.info.duration) || st.meta.duration || 0];
    }
    function seek(t, andPlay) {
      if (!st.id) return;
      const [a, b] = range();
      if (b > a) t = clamp(t, a, st.live ? b : Math.max(a, b - 0.25));
      try { v.currentTime = t; } catch (e) { st.start = t; }
      root.classList.remove("ended");
      render(true);
      if (andPlay && v.paused) play();
    }
    function skip(d) {
      seek(v.currentTime + d);
      flash(d < 0 ? "rew" : "ffw", `${Math.abs(d)} seconds`, d < 0 ? "l" : "r");
    }
    function goLive() {
      if (!st.live) return;
      const h = st.hls;
      const edge = h && h.liveSyncPosition != null ? h.liveSyncPosition : range()[1] - 6;
      seek(edge, true);
    }
    const atEdge = () => { const [, b] = range(); return b - v.currentTime < 20; };

    // ---------------------------------------------------------------- rendering (transform-only, rAF while visible)
    function setBar(el, p) { el.style.transform = `scaleX(${clamp(p || 0, 0, 1)})`; }
    function render(force) {
      const [a, b] = range(), span = b - a;
      const t = st.scrub ? st.scrubT : v.currentTime;
      const p = span > 0 ? clamp((t - a) / span, 0, 1) : 0;
      setBar(progEl, p);
      knobEl.style.transform = `translateX(${(p * st.trackW).toFixed(1)}px)`;
      const s = Math.floor(t);
      if (s !== st.lastS || force) { st.lastS = s; timeText(t, a, b); }
    }
    function timeText(t, a, b) {
      if (st.live) {
        const behind = b - t, edge = behind < 20;
        liveB.classList.toggle("edge", edge);
        curEl.textContent = edge ? "" : "-" + hms(behind);
        sepEl.hidden = true; durEl.textContent = "";
      } else {
        curEl.textContent = hms(t);
        sepEl.hidden = !b;
        durEl.textContent = b ? hms(b) : "";
      }
      const ch = chapterAt(t);
      chapEl.textContent = ch ? ch.title : "";
    }
    function loop() {
      st.raf = 0;
      render();
      if (!v.paused && !root.classList.contains("idle") && !document.hidden && !root.classList.contains("mini")) st.raf = requestAnimationFrame(loop);
    }
    const kick = () => { if (!st.raf) st.raf = requestAnimationFrame(loop); };
    function renderBuffer() {
      const [a, b] = range(), span = b - a, t = v.currentTime, r = v.buffered;
      let end = 0;
      for (let i = 0; i < r.length; i++) if (r.start(i) <= t + 0.5 && r.end(i) >= t) end = r.end(i);
      setBar(bufEl, span > 0 ? (end - a) / span : 0);
    }
    new ResizeObserver(() => { st.trackW = seekEl.clientWidth; render(true); }).observe(seekEl);

    // ---------------------------------------------------------------- chapters + storyboard preview
    const chapters = () => (st.info && st.info.chapters) || [];
    function chapterAt(t) {
      const c = chapters();
      if (c.length < 2) return null;
      let hit = null;
      for (const x of c) { if (x.start <= t) hit = x; else break; }
      return hit;
    }
    function buildChapters() {
      const c = chapters(), d = (st.info && st.info.duration) || 0;
      root.classList.toggle("has-ch", c.length > 1 && d > 0);
      if (c.length < 2 || !d) return;
      const stops = ["#000 0"];
      for (const x of c.slice(1)) {
        const pc = (x.start / d * 100).toFixed(3);
        stops.push(`#000 calc(${pc}% - 1.5px)`, `transparent calc(${pc}% - 1.5px)`, `transparent calc(${pc}% + 1.5px)`, `#000 calc(${pc}% + 1.5px)`);
      }
      stops.push("#000 100%");
      trackEl.style.maskImage = trackEl.style.webkitMaskImage = `linear-gradient(90deg, ${stops.join(", ")})`;
    }
    function preloadBoards() {
      const sb = st.info && st.info.storyboard;
      if (st.sbLoaded || !sb) return;
      st.sbLoaded = true;
      sb.sheets.slice(0, 24).forEach(s => { const i = new Image(); i.decoding = "async"; i.src = s.url; });
    }
    function timeAtX(clientX) {
      const r = seekEl.getBoundingClientRect(), [a, b] = range();
      const p = clamp((clientX - r.left) / (r.width || 1), 0, 1);
      return { t: a + p * (b - a), p, x: p * r.width };
    }
    function preview(t, x) {
      const sb = st.info && st.info.storyboard;
      let w = 0;
      if (sb && sb.interval && sb.sheets.length && !st.live) {
        const sheet = sb.sheets.find(s => t < s.start + s.dur) || sb.sheets[sb.sheets.length - 1];
        const n = sb.cols * sb.rows, i = clamp(Math.floor((t - sheet.start) / sb.interval), 0, n - 1);
        const pw = 176, ph = Math.round(pw * (sb.h || 90) / (sb.w || 160));
        Object.assign(pvImg.style, {
          width: pw + "px", height: ph + "px", backgroundImage: `url("${sheet.url}")`,
          backgroundSize: `${pw * sb.cols}px ${ph * sb.rows}px`,
          backgroundPosition: `-${(i % sb.cols) * pw}px -${Math.floor(i / sb.cols) * ph}px`,
        });
        pvImg.hidden = false;
        w = pw;
      } else pvImg.hidden = true;
      const ch = chapterAt(t);
      pvCh.textContent = ch ? ch.title : "";
      pvT.textContent = st.live ? "-" + hms(range()[1] - t) : hms(t);
      if (!w) w = Math.max(56, pvEl.offsetWidth);
      pvEl.style.transform = `translateX(${clamp(x - w / 2, 0, Math.max(0, st.trackW - w)).toFixed(1)}px)`;
    }
    seekEl.addEventListener("pointerenter", () => { preloadBoards(); root.classList.add("seeking-hover"); });
    seekEl.addEventListener("pointerleave", () => { if (!st.scrub) root.classList.remove("seeking-hover"); setBar(hovEl, 0); });
    seekEl.addEventListener("pointermove", e => {
      const h = timeAtX(e.clientX);
      setBar(hovEl, h.p);
      preview(h.t, h.x);
      if (st.scrub) { st.scrubT = h.t; render(true); }
    });
    seekEl.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !st.id) return;
      e.preventDefault();
      seekEl.setPointerCapture(e.pointerId);
      st.scrub = true;
      st.wasPlaying = !v.paused;
      root.classList.add("scrubbing");
      const h = timeAtX(e.clientX);
      st.scrubT = h.t;
      preview(h.t, h.x);
      render(true);
    });
    const endScrub = e => {
      if (!st.scrub) return;
      st.scrub = false;
      root.classList.remove("scrubbing");
      if (!seekEl.matches(":hover")) root.classList.remove("seeking-hover");
      if (e.type === "pointerup") seek(st.scrubT, st.wasPlaying);
      else render(true);
    };
    seekEl.addEventListener("pointerup", endScrub);
    seekEl.addEventListener("pointercancel", endScrub);

    // ---------------------------------------------------------------- captions (our own overlay, styled like the app)
    function setCC(c, remember) {
      if (st.ccEl) { st.ccEl.remove(); st.ccEl = null; }
      if (st.ccUrl) { URL.revokeObjectURL(st.ccUrl); st.ccUrl = null; }
      subsEl.textContent = "";
      st.cc = c || null;
      const tok = st.ccTok = (st.ccTok || 0) + 1;
      if (remember && (!c || c.kind !== "tr")) store.set("cc", c ? c.lang.replace(/-orig$/, "").split("-")[0] : "");
      ccB.classList.toggle("on", !!c);
      if (!c || !st.id) return;
      ccB.classList.add("busy");
      // fetched first (not <track src>) so a failure can say why, and so nothing else can grab the track
      fetch(`/api/subs?v=${encodeURIComponent(st.id)}&l=${encodeURIComponent(c.lang)}&k=${c.kind}`)
        .then(async r => { const t = await r.text(); if (!r.ok) { let m = ""; try { m = JSON.parse(t).error; } catch (e) {} throw new Error(m || `Couldn't load subtitles (${r.status})`); } return t; })
        .then(text => {
          if (tok !== st.ccTok) return;
          ccB.classList.remove("busy");
          const tr = document.createElement("track");
          tr.kind = "subtitles";
          tr.srclang = c.lang.split("-")[0];
          tr.label = c.name;
          tr.src = st.ccUrl = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
          v.appendChild(tr);
          tr.track.mode = "hidden";
          const draw = () => {
            const cues = tr.track.activeCues ? Array.from(tr.track.activeCues) : [];
            const seen = new Set();
            subsEl.innerHTML = cues.filter(q => !seen.has(q.text) && seen.add(q.text)).map(q => `<span>${cueHtml(q.text)}</span>`).join("");
          };
          tr.track.addEventListener("cuechange", draw);
          tr.addEventListener("load", draw);
          st.ccEl = tr;
        })
        .catch(err => {
          if (tok !== st.ccTok) return;
          ccB.classList.remove("busy", "on");
          st.cc = null;
          flash(null, err.message || "Couldn't load subtitles", "", 3200);
          if (st.menu) menuOpen(st.menu);
        });
    }
    function pickCC(caps, pref) {
      const base = c => c.lang.replace(/-orig$/, "").split("-")[0];
      const own = caps.filter(c => c.kind !== "tr");
      return own.find(c => c.kind === "manual" && base(c) === pref) || own.find(c => base(c) === pref)
        || own.find(c => c.kind === "auto") || own.find(c => base(c) === "en") || own[0] || null;
    }
    function toggleCC() {
      const caps = (st.info && st.info.captions) || [];
      if (!caps.length) { flash(null, "No subtitles for this video"); return; }
      if (st.cc) { setCC(null, true); flash(null, "Subtitles off"); return; }
      const pref = store.get("cc", "") || store.get("ccLast", "") || "en";
      const c = pickCC(caps, pref) || caps[0];
      setCC(c, true);
      store.set("ccLast", c.lang.replace(/-orig$/, "").split("-")[0]);
      flash(null, c.name);
    }

    // ---------------------------------------------------------------- quality / speed / format / audio
    function heightsOf(levels) {             // one entry per resolution, the highest frame rate wins
      const by = new Map();
      levels.forEach((l, i) => {
        const h = l.height || 0, fps = l.frameRate || 0, cur = by.get(h);
        if (!cur || fps > cur.fps || (fps === cur.fps && l.bitrate > cur.bitrate)) by.set(h, { h, fps, i, bitrate: l.bitrate });
      });
      return [...by.values()].sort((x, y) => y.h - x.h);
    }
    function levelFor(h) {
      const L = st.hls ? heightsOf(st.hls.levels || []) : [];
      if (!L.length) return -1;
      const fit = L.find(x => x.h <= h);
      return (fit || L[L.length - 1]).i;
    }
    const qName = (h, fps) => `${h}p${fps > 32 ? Math.round(fps) : ""}`;
    const badge = h => h >= 2160 ? "4K" : h >= 1440 ? "QHD" : h >= 720 ? "HD" : "";
    function curLevel() {
      const h = st.hls;
      if (!h) return null;
      const i = h.currentLevel >= 0 ? h.currentLevel : h.loadLevel;
      return h.levels && h.levels[i] ? h.levels[i] : null;
    }
    function updateHd() {
      const l = curLevel(), b = l ? badge(l.height) : "";
      hdEl.hidden = !b; hdEl.textContent = b;
    }
    function qualityLabel() {
      const l = curLevel(), auto = !st.hls || st.hls.autoLevelEnabled;
      if (st.mode !== "hls") return st.mode === "file" ? "360p" : "Auto";
      return auto ? `Auto${l ? ` · ${qName(l.height, l.frameRate)}` : ""}` : (l ? qName(l.height, l.frameRate) : "");
    }
    function setQuality(val) {
      if (!st.hls) return;
      if (val === "auto") {
        store.set("q", "auto");
        st.hls.nextLevel = -1;
        flash(null, "Quality: Auto");
      } else {
        const [h, codec] = String(val).split(":");
        store.set("q", +h);
        if (codec && codec !== st.codec) { store.set("codec", codec); reattach(); flash(null, `${h}p · ${CODEC_NAME[codec] || codec}`); return; }
        const i = levelFor(+h);
        if (i >= 0) st.hls.nextLevel = i;
        flash(null, `Quality: ${h}p`);
      }
    }
    const rateName = r => r === 1 ? "Normal" : `${r}×`;
    function setRate(r) {
      v.playbackRate = r;
      try { sessionStorage.setItem("tp.rate", r); } catch (e) {}
      flash(null, rateName(r));
    }
    function stepRate(d) {
      const i = SPEEDS.indexOf(v.playbackRate);
      setRate(SPEEDS[clamp((i < 0 ? 3 : i) + d, 0, SPEEDS.length - 1)]);
    }

    // ---------------------------------------------------------------- audio language (dubbed tracks)
    let langNames = null;
    try { langNames = new Intl.DisplayNames(["en"], { type: "language" }); } catch (e) {}
    // subtitle text -> safe HTML: keeps <i>/<b>/<u> styling (what the uploader meant), drops every other tag
    function cueHtml(t) {
      let h = esc(String(t).replace(/<(?!\/?[ibu]>)\/?[a-z][^>]*>/gi, "")).replace(/&lt;(\/?[ibu])&gt;/gi, "<$1>").replace(/\n/g, "<br>");
      const open = { i: 0, b: 0, u: 0 };
      h.replace(/<(\/?)([ibu])>/gi, (_, c, n) => { open[n.toLowerCase()] += c ? -1 : 1; });
      for (const n of "ubi") while (open[n]-- > 0) h += `</${n}>`;
      return h;
    }
    function audioInfo(t) {
      const parts = String(t.name || "").split(" - "), tag = (parts.length > 1 ? parts.pop() : "").toLowerCase();
      const native = parts.join(" - ").trim(), lang = t.lang || "";
      let en = "";
      try { en = langNames && lang ? langNames.of(lang) : ""; } catch (e) {}
      const original = tag.includes("original") || (!tag && t.default);
      const label = !native || native === lang ? (en || lang) : (en && en.toLowerCase() !== native.toLowerCase() ? `${native} · ${en}` : native);
      const short = (lang.split("-")[0] || "").toUpperCase();
      return { label, short, original, tag: original ? "original" : tag.includes("auto") ? "auto-dubbed" : tag.includes("dub") ? "dubbed" : tag, base: lang.split("-")[0] };
    }
    const audioTracks = () => (st.hls && st.hls.audioTracks) || [];
    function audioLabel() {
      const tr = audioTracks();
      if (tr.length && st.hls.audioTrack >= 0 && tr[st.hls.audioTrack]) return audioInfo(tr[st.hls.audioTrack]).label;
      const a = ((st.info || {}).audio || []).find(x => x.original) || ((st.info || {}).audio || [])[0];
      if (!a || !a.lang) return "Default";
      try { return (langNames && langNames.of(a.lang)) || a.lang; } catch (e) { return a.lang; }
    }
    function audioUI() {
      const tr = audioTracks(), many = tr.length > 1 && new Set(tr.map(t => t.lang + t.name)).size > 1;
      alB.hidden = !many;
      if (!many) return;
      const cur = tr[st.hls.audioTrack];
      const ai = cur ? audioInfo(cur) : null;
      alEl.textContent = ai ? ai.short : "";
      alB.classList.toggle("on", !!ai && !ai.original);
      alB.setAttribute("aria-label", `Audio language: ${ai ? ai.label : ""}`);
    }
    function applyAudioPref() {
      if (st.audioPicked || !st.hls) return;
      const tr = audioTracks();
      if (tr.length < 2) return;
      st.audioPicked = true;
      const pref = store.get("alang", "");
      let i = -1;
      if (pref) i = tr.findIndex(t => audioInfo(t).base === pref);
      if (i < 0) i = tr.findIndex(t => audioInfo(t).original);
      if (i >= 0 && i !== st.hls.audioTrack) {
        st.hls.audioTrack = i;
        if (pref && !audioInfo(tr[i]).original) flash("lang", `Audio: ${audioInfo(tr[i]).label}`, "", 1800);
      }
    }
    function setAudio(i) {
      const tr = audioTracks()[i];
      if (!tr || !st.hls) return;
      const ai = audioInfo(tr);
      store.set("alang", ai.original ? "" : ai.base);    // "original" means: always the video's own language
      st.hls.audioTrack = i;
      flash("lang", ai.label + (ai.tag ? ` (${ai.tag})` : ""), "", 1500);
    }

    // ---------------------------------------------------------------- settings menu (inside the player, so it works in full screen)
    const row = (m, label, value, icon) => `<button type="button" class="tp-mi" data-m="${m}"><span>${label}</span><small>${esc(value)}</small>${svg("right")}</button>`;
    const head = t => `<button type="button" class="tp-mh" data-m="main">${svg("left")}<span>${t}</span></button>`;
    const opt = (k, val, label, on, extra) => `<button type="button" class="tp-mo${on ? " on" : ""}" data-k="${k}" data-v="${esc(val)}">${on ? svg("check") : "<i></i>"}<span>${label}</span>${extra ? `<small>${extra}</small>` : ""}</button>`;
    function menuOpen(which) {
      st.menu = which || "main";
      const info = st.info || {}, caps = info.captions || [], hls = st.hls;
      let h = "";
      if (st.menu === "main") {
        h += row("quality", "Quality", qualityLabel());
        h += row("audio", "Audio track", audioLabel());
        h += row("cc", "Subtitles", st.cc ? st.cc.name : caps.length ? "Off" : "None");
        h += row("speed", "Speed", rateName(v.playbackRate));
        if (st.mode === "hls" && (info.codecs || []).length > 1) h += row("format", "Format", CODEC_NAME[st.codec] || st.codec);
        h += `<button type="button" class="tp-mi" data-k="stats" data-v="1"><span>Stats for nerds</span><small>${st.stats ? "On" : "Off"}</small></button>`;
      } else if (st.menu === "quality") {
        h += head("Quality");
        if (hls) {
          const auto = hls.autoLevelEnabled, cl = curLevel(), L = heightsOf(hls.levels || []);
          const mh = info.maxHeight || {}, cur = mh[st.codec] || 0;
          const vp9ok = st.codec === "avc" && (info.codecs || []).includes("vp9") && window.MediaSource && MediaSource.isTypeSupported('video/mp4; codecs="vp09.00.40.08"');
          [2160, 1440].filter(x => vp9ok && x > cur && (mh.vp9 || 0) >= x).forEach(x => { h += opt("quality", `${x}:vp9`, `${x}p`, false, `${badge(x)} · VP9`); });
          L.forEach(x => { h += opt("quality", x.h, qName(x.h, x.fps), !auto && cl && cl.height === x.h, badge(x.h)); });
          h += opt("quality", "auto", `Auto${auto && cl ? ` <em>${qName(cl.height, cl.frameRate)}</em>` : ""}`, auto);
        } else h += `<div class="tp-mn">${st.mode === "file" ? "This video plays as a single 360p file." : "Quality is chosen automatically."}</div>`;
      } else if (st.menu === "speed") {
        h += head("Speed");
        SPEEDS.forEach(r => { h += opt("speed", r, rateName(r), v.playbackRate === r); });
      } else if (st.menu === "cc") {
        h += head("Subtitles");
        h += opt("cc", "", "Off", !st.cc);
        caps.forEach((c, i) => { h += opt("cc", i, esc(c.name), st.cc && st.cc.lang === c.lang && st.cc.kind === c.kind, c.kind === "tr" ? "may be limited" : ""); });
        if (!caps.length) h += `<div class="tp-mn">This video has no subtitles.</div>`;
      } else if (st.menu === "audio") {
        h += head("Audio track");
        const tr = audioTracks();
        if (tr.length > 1) {
          const list = tr.map((a, i) => ({ i, ai: audioInfo(a) }))
            .sort((x, y) => (y.ai.original - x.ai.original) || x.ai.label.localeCompare(y.ai.label));
          list.forEach(({ i, ai }) => { h += opt("audio", i, esc(ai.label), hls.audioTrack === i, ai.tag ? esc(ai.tag) : ""); });
        } else {
          h += `<button type="button" class="tp-mo on" data-k="noop" data-v="">${svg("check")}<span>${esc(audioLabel() || "Default")}</span><small>original</small></button>`;
          h += `<div class="tp-mn">${st.mode === "hls" ? "This video only has one audio language. Videos with dubbed audio list every language here." : "Audio language can't be changed in this playback mode."}</div>`;
        }
      } else if (st.menu === "format") {
        h += head("Format");
        const mh = info.maxHeight || {};
        (info.codecs || []).forEach(c => { h += opt("format", c, CODEC_NAME[c] || c, st.codec === c, `up to ${mh[c] || "?"}p${c === "avc" ? " · lightest" : ""}`); });
      }
      menuEl.innerHTML = h;
      menuEl.hidden = false;
      root.classList.add("menu-open");
      gearB.classList.add("on");
      poke();
    }
    function menuClose() {
      if (!st.menu) return;
      st.menu = null;
      menuEl.hidden = true;
      root.classList.remove("menu-open");
      gearB.classList.remove("on");
      poke();
    }
    menuEl.addEventListener("click", e => {
      e.stopPropagation();
      const m = e.target.closest("[data-m]");
      if (m) { menuOpen(m.dataset.m); return; }
      const b = e.target.closest("[data-k]");
      if (!b) return;
      const k = b.dataset.k, val = b.dataset.v;
      if (k === "quality") setQuality(val);
      else if (k === "speed") setRate(+val);
      else if (k === "cc") setCC(val === "" ? null : st.info.captions[+val], true);
      else if (k === "audio") setAudio(+val);
      else if (k === "format") { if (val !== st.codec) { store.set("codec", val); reattach(); flash(null, CODEC_NAME[val] || val); } }
      else if (k === "stats") { toggleStats(); menuOpen("main"); return; }
      menuClose();
    });
    document.addEventListener("pointerdown", e => { if (st.menu && !menuEl.contains(e.target) && !gearB.contains(e.target) && !alB.contains(e.target)) menuClose(); }, true);

    // ---------------------------------------------------------------- stats overlay
    function toggleStats() {
      st.stats = !st.stats;
      statsEl.hidden = !st.stats;
      clearInterval(st.statsT);
      if (st.stats) { stats(); st.statsT = setInterval(stats, 1000); }
    }
    function stats() {
      const h = st.hls, l = curLevel(), q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
      let ahead = 0;
      for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 0.5 && v.buffered.end(i) >= v.currentTime) ahead = v.buffered.end(i) - v.currentTime;
      const rows = [
        ["Video", st.id || ""],
        ["Mode", st.mode === "hls" ? `HLS · ${CODEC_NAME[st.codec] || st.codec}` : st.mode === "file" ? "Progressive file" : "Native HLS"],
        ["Viewport / frames", `${root.clientWidth}×${root.clientHeight} · ${q ? `${q.droppedVideoFrames} dropped of ${q.totalVideoFrames}` : "-"}`],
        ["Current / optimal", `${v.videoWidth}×${v.videoHeight}${l ? ` / ${l.width}×${l.height}@${Math.round(l.frameRate || 0)}` : ""}`],
        ["Codecs", l ? `${l.videoCodec || "?"} / ${l.audioCodec || "?"}` : "-"],
        ["Bitrate", l ? `${(l.bitrate / 1e6).toFixed(2)} Mbps` : "-"],
        ["Connection speed", h && h.bandwidthEstimate ? `${(h.bandwidthEstimate / 1e6).toFixed(1)} Mbps` : "-"],
        ["Buffer health", `${ahead.toFixed(1)} s`],
      ];
      if (st.live && h) rows.push(["Live latency", h.latency ? `${h.latency.toFixed(1)} s` : "-"]);
      statsEl.innerHTML = rows.map(r => `<div><b>${r[0]}</b><span>${esc(r[1])}</span></div>`).join("") + `<button type="button" data-a="stats" aria-label="Close stats">×</button>`;
    }

    // ---------------------------------------------------------------- volume
    const legacy = +(localStorage.getItem("vol") || 100) / 100;
    v.volume = clamp(+store.get("vol", legacy) || 0, 0, 1);
    v.muted = !!store.get("muted", false);
    try { const r = +sessionStorage.getItem("tp.rate"); if (SPEEDS.includes(r)) v.playbackRate = v.defaultPlaybackRate = r; } catch (e) {}
    function volUI() {
      const val = v.muted ? 0 : v.volume;
      volR.value = val;
      volR.style.setProperty("--p", (val * 100).toFixed(1) + "%");
      muteB.innerHTML = svg(val === 0 ? "mute" : val < 0.5 ? "volLow" : "vol");
    }
    function volBy(d) {
      v.muted = false;
      v.volume = clamp(Math.round((v.volume + d) * 100) / 100, 0, 1);
      flash(v.volume === 0 ? "mute" : "vol", `${Math.round(v.volume * 100)}%`);
    }
    volR.addEventListener("input", () => { v.volume = +volR.value; v.muted = +volR.value === 0; });
    $(".tp-vol").addEventListener("wheel", e => { e.preventDefault(); volBy(e.deltaY < 0 ? 0.05 : -0.05); }, { passive: false });
    v.addEventListener("volumechange", () => {
      volUI();
      store.set("vol", v.volume);
      store.set("muted", v.muted);
    });
    volUI();

    // ---------------------------------------------------------------- full screen / PiP / theater / mini
    function setFs(on) {
      const el = o.fsEl || root;
      if (o.desktop) {                        // the desktop app turns the whole window full screen instead
        st.fs = on;
        el.classList.toggle("tp-fs", on);
        document.documentElement.classList.toggle("tp-fs-on", on);
        fetch("/api/window/fullscreen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) }).catch(() => {});
        fsUI();
        return;
      }
      try {
        if (on && !document.fullscreenElement) el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
        else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      } catch (e) {}
    }
    function exitFs() { if (st.fs) setFs(false); }
    document.addEventListener("fullscreenchange", () => {
      if (o.desktop) return;
      st.fs = document.fullscreenElement === (o.fsEl || root);
      (o.fsEl || root).classList.toggle("tp-fs", st.fs);
      fsUI();
    });
    function fsUI() {
      fsB.innerHTML = svg(st.fs ? "fsExit" : "fs");
      fsB.setAttribute("aria-label", st.fs ? "Exit full screen (f)" : "Full screen (f)");
      root.classList.toggle("fs", st.fs);
      thB.hidden = !o.onTheater || st.fs || root.classList.contains("mini");
      requestAnimationFrame(() => { st.trackW = seekEl.clientWidth; render(true); });
    }
    pipB.hidden = !(document.pictureInPictureEnabled && v.requestPictureInPicture);
    function togglePip() {
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
      else if (v.requestPictureInPicture) v.requestPictureInPicture().catch(() => flash(null, "Picture in picture isn't available"));
    }
    function setTheater(on) {
      st.theater = !!on;
      thB.innerHTML = svg(on ? "theaterOff" : "theater");
      thB.setAttribute("aria-label", on ? "Default view (t)" : "Theater mode (t)");
    }
    function setMini(on) {
      root.classList.toggle("mini", !!on);
      if (on) menuClose();
      thB.hidden = !o.onTheater || st.fs || !!on;
      requestAnimationFrame(() => { st.trackW = seekEl.clientWidth; render(true); });
    }
    function refreshNext() { nextB.hidden = !(o.hasNext && o.hasNext()); }

    // ---------------------------------------------------------------- feedback: bezel (centre) and flash (pill)
    function bezel(icon) {
      bezelEl.innerHTML = svg(icon);
      bezelEl.classList.remove("show"); void bezelEl.offsetWidth; bezelEl.classList.add("show");
    }
    let flashT = 0;
    function flash(icon, text, side, ms) {
      flashEl.innerHTML = (icon ? svg(icon) : "") + (text ? `<span>${esc(text)}</span>` : "");
      flashEl.dataset.side = side || "";
      flashEl.classList.add("show");
      clearTimeout(flashT);
      flashT = setTimeout(() => flashEl.classList.remove("show"), ms || 900);
    }

    // ---------------------------------------------------------------- idle (auto-hide controls)
    function poke() {
      root.classList.remove("idle");
      kick();
      clearTimeout(st.idleT);
      st.idleT = setTimeout(() => {
        if (!v.paused && !st.menu && !st.scrub && !root.querySelector(".tp-bar:hover")) root.classList.add("idle");
      }, 2600);
    }
    root.addEventListener("pointermove", poke, { passive: true });
    root.addEventListener("pointerdown", poke, { passive: true });
    root.addEventListener("pointerleave", () => { if (!v.paused && !st.menu && !st.scrub) { clearTimeout(st.idleT); root.classList.add("idle"); } });

    // ---------------------------------------------------------------- clicks + keys
    function act(a) {
      switch (a) {
        case "toggle": toggle(false); break;
        case "next": o.onNext && o.onNext(); break;
        case "mute": v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.5; break;
        case "cc": toggleCC(); break;
        case "menu": st.menu ? menuClose() : menuOpen("main"); break;
        case "audio": st.menu === "audio" ? menuClose() : menuOpen("audio"); break;
        case "pip": togglePip(); break;
        case "theater": o.onTheater && o.onTheater(); break;
        case "fs": setFs(!st.fs); break;
        case "golive": goLive(); break;
        case "retry": if (st.id) { const id = st.id, t = v.currentTime || st.start; root.classList.remove("err"); errEl.hidden = true; fetchInfo(id, true).catch(() => {}).finally(() => load(id, t, st.meta)); } break;
        case "stats": toggleStats(); break;
      }
    }
    root.addEventListener("click", e => {
      const b = e.target.closest("[data-a]");
      if (b && root.contains(b)) { e.stopPropagation(); act(b.dataset.a); return; }
      if (e.target.closest(".tp-bar, .tp-menu, .tp-stats, .tp-err")) return;
      if (st.menu) { menuClose(); return; }
      toggle(true);
    });
    root.addEventListener("dblclick", e => {
      if (e.target.closest(".tp-bar, .tp-menu, .tp-stats, .tp-err, .tp-big") || root.classList.contains("mini")) return;
      setFs(!st.fs);
    });

    function key(e) {
      if (!st.id || e.ctrlKey || e.metaKey || e.altKey) return false;
      const k = e.key, focused = root.matches(":hover") || root.contains(document.activeElement) || st.fs;
      switch (k) {
        case " ": case "k": case "K": toggle(true); break;
        case "j": case "J": skip(-10); break;
        case "l": case "L": skip(10); break;
        case "ArrowLeft": skip(-5); break;
        case "ArrowRight": skip(5); break;
        case "ArrowUp": if (!focused) return false; volBy(0.05); break;
        case "ArrowDown": if (!focused) return false; volBy(-0.05); break;
        case "m": case "M": act("mute"); flash(v.muted ? "mute" : "vol", v.muted ? "Muted" : `${Math.round(v.volume * 100)}%`); break;
        case "f": case "F": setFs(!st.fs); break;
        case "c": case "C": toggleCC(); break;
        case "t": case "T": if (!o.onTheater || st.fs || root.classList.contains("mini")) return false; o.onTheater(); break;
        case "i": case "I": togglePip(); break;
        case ">": stepRate(1); break;
        case "<": stepRate(-1); break;
        case ".": if (!v.paused) return false; seek(v.currentTime + 1 / 30); break;
        case ",": if (!v.paused) return false; seek(v.currentTime - 1 / 30); break;
        case "N": if (!e.shiftKey || nextB.hidden) return false; o.onNext && o.onNext(); break;
        case "Home": seek(range()[0]); break;
        case "End": if (st.live) goLive(); else seek(range()[1]); break;
        case "Escape": if (st.menu) { menuClose(); break; } if (!st.fs) return false; setFs(false); break;
        default:
          if (/^[0-9]$/.test(k)) { const [a, b] = range(); seek(a + (b - a) * (+k / 10)); break; }
          return false;
      }
      e.preventDefault();
      poke();
      return true;
    }

    // ---------------------------------------------------------------- video element events
    v.addEventListener("play", () => { root.classList.remove("paused", "blocked", "ended"); playB.innerHTML = svg("pause"); playB.setAttribute("aria-label", "Pause (k)"); o.onState && o.onState(true); poke(); });
    v.addEventListener("pause", () => { root.classList.add("paused"); root.classList.remove("idle"); playB.innerHTML = svg("play"); playB.setAttribute("aria-label", "Play (k)"); o.onState && o.onState(false); render(true); });
    v.addEventListener("playing", () => { root.classList.add("started"); root.classList.remove("loading", "err"); poster.hidden = true; errEl.hidden = true; st.retries = 0; kick(); });
    v.addEventListener("waiting", () => root.classList.add("loading"));
    v.addEventListener("canplay", () => { if (!v.paused || root.classList.contains("started")) root.classList.remove("loading"); });
    v.addEventListener("seeked", () => { if (v.readyState >= 3) root.classList.remove("loading"); });
    v.addEventListener("timeupdate", () => { if (!st.raf) render(); });
    v.addEventListener("progress", renderBuffer);
    v.addEventListener("seeking", () => { renderBuffer(); render(true); });
    v.addEventListener("durationchange", () => { buildChapters(); render(true); });
    v.addEventListener("ratechange", () => { if (st.menu) menuOpen(st.menu); });
    v.addEventListener("ended", () => { root.classList.add("ended"); o.onState && o.onState(false); o.onEnded && o.onEnded(); });
    v.addEventListener("error", () => { if (st.mode && st.mode !== "hls" && v.getAttribute("src")) fail("This video couldn't be loaded"); });
    poster.addEventListener("error", () => {
      const steps = ["hqdefault", "mqdefault"], i = +poster.dataset.step || 0;
      if (st.id && i < steps.length) { poster.dataset.step = i + 1; poster.src = `https://i.ytimg.com/vi/${st.id}/${steps[i]}.jpg`; }
      else poster.hidden = true;
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });

    // ---------------------------------------------------------------- Media Session (keyboard media keys, OS overlay)
    function setMeta(m) {
      st.meta = Object.assign({}, st.meta, m || {});
      if (st.meta.duration && !durEl.textContent && !st.live) durEl.textContent = hms(st.meta.duration);
      refreshNext();
      if (!("mediaSession" in navigator) || !st.id) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: st.meta.title || "", artist: st.meta.channel || "", album: "Tube",
          artwork: [{ src: `https://i.ytimg.com/vi/${st.id}/mqdefault.jpg`, sizes: "320x180", type: "image/jpeg" },
                    { src: `https://i.ytimg.com/vi/${st.id}/hqdefault.jpg`, sizes: "480x360", type: "image/jpeg" }],
        });
      } catch (e) {}
    }
    if ("mediaSession" in navigator) {
      const ms = navigator.mediaSession, h = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
      h("play", play); h("pause", pause);
      h("seekbackward", d => skip(-((d && d.seekOffset) || 10)));
      h("seekforward", d => skip((d && d.seekOffset) || 10));
      h("seekto", d => seek(d.seekTime));
      h("nexttrack", () => { if (o.hasNext && o.hasNext()) o.onNext && o.onNext(); });
    }

    fsUI();
    setTheater(false);

    return {
      load, stop, play, pause, toggle, seek, key, setMeta, setTheater, setMini, exitFs, refreshNext,
      preload: id => fetch(`/api/play?v=${encodeURIComponent(id)}`).catch(() => {}),
      time: () => (st.mode ? v.currentTime : 0) || 0,
      get playing() { return !!st.id && !v.paused && !v.ended; },
      get id() { return st.id; },
      get video() { return v; },
    };
  }

  window.TubePlayer = TubePlayer;
  window.TubePlayer.loadEngine = loadHls;
})();
