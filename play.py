"""
In-app playback without YouTube's embedded player.

resolve(home, vid) finds what the player needs with yt-dlp, asking only YouTube's "visionos" client. That client
returns an HLS master playlist (up to 4K, and live streams too), subtitles, chapters and seek-preview storyboards in
about a second, without the JavaScript challenge that makes a full yt-dlp extraction take ~7 s with QuickJS.

The browser can't fetch googlevideo.com itself (no CORS for our origin), so manifests, segments and captions go
through this server:
  /api/hls/master?v=ID&codec=avc|vp9   master playlist, filtered to one codec ladder, URIs rewritten to ->
  /api/hls/pl?u=...                    media playlists, every segment URI rewritten to ->
  /api/hls/seg?u=...                   segment bytes, streamed over a small pool of keep-alive HTTPS connections
  /api/subs?v=ID&l=LANG&k=manual|auto  captions as clean WebVTT
Only googlevideo.com / youtube.com URLs are ever fetched, so this can't be used as an open proxy.
"""
import base64
import hashlib
import http.client
import html
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request

import dl

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/151.0.0.0 Safari/537.36")
SEGMENT_HOSTS = (".googlevideo.com",)
CAPTION_HOSTS = ("www.youtube.com", "youtube.com")


class PlayError(Exception):
    pass


# --------------------------------------------------------------------------- url tokens
def enc(url):
    return base64.urlsafe_b64encode(url.encode()).decode().rstrip("=")


def dec(token, hosts):
    try:
        url = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4)).decode()
    except Exception:
        raise PlayError("bad url token")
    host = urllib.parse.urlsplit(url).hostname or ""
    if not url.startswith("https://") or not any(host == h.lstrip(".") or host.endswith(h) for h in hosts):
        raise PlayError("host not allowed")
    return url


# --------------------------------------------------------------------------- resolve (yt-dlp, visionos client)
_info = {}                 # vid -> (expires, record)
_info_lock = threading.Lock()
_resolving = {}            # vid -> threading.Event, so parallel requests share one extraction


def _expiry(url, default=4 * 3600):
    m = re.search(r"/expire/(\d+)", url or "") or re.search(r"[?&]expire=(\d+)", url or "")
    if m:
        return max(60, min(int(m.group(1)) - time.time() - 1800, 5 * 3600))
    return default


def _storyboard(formats):
    sbs = [f for f in formats if f.get("protocol") == "mhtml" and f.get("fragments")]
    if not sbs:
        return None
    sb = min(sbs, key=lambda f: abs((f.get("height") or 0) - 180))      # the sharpest sheet set (usually sb0)
    cols, rows = int(sb.get("columns") or 1), int(sb.get("rows") or 1)
    fps = float(sb.get("fps") or 0) or None
    sheets, t = [], 0.0
    for fr in sb["fragments"]:
        d = float(fr.get("duration") or (cols * rows / fps if fps else 0))
        sheets.append({"url": fr["url"], "start": round(t, 3), "dur": round(d, 3)})
        t += d
    return {"w": sb.get("width"), "h": sb.get("height"), "cols": cols, "rows": rows,
            "interval": round(1 / fps, 4) if fps else None, "sheets": sheets}


def _captions(info):
    out, raw = [], {}

    def add(lang, fmts, kind, name):
        j = next((f for f in fmts if f.get("ext") == "json3"), None)
        if not j:
            return
        raw[(lang, kind)] = j["url"]
        out.append({"lang": lang, "name": name, "kind": kind})

    for lang, fmts in (info.get("subtitles") or {}).items():
        if lang == "live_chat":
            continue
        add(lang, fmts, "manual", (fmts[0].get("name") or lang) if fmts else lang)
    auto = info.get("automatic_captions") or {}
    orig = [k for k in auto if k.endswith("-orig")]
    for k in orig[:1]:                              # the spoken language, auto-generated
        base = k[:-5]
        nm = (auto[k][0].get("name") or base) if auto[k] else base
        add(k, auto[k], "auto", re.sub(r"\s*\(Original\)", "", nm) + " (auto-generated)")
        if base != "en" and "en" in auto and not any(c["lang"].split("-")[0] == "en" for c in out):
            # YouTube rate-limits machine translation hard, so this is offered last and never chosen on its own
            add("en", auto["en"], "tr", "English (auto-translated)")
    order = {"manual": 0, "auto": 1, "tr": 2}
    out.sort(key=lambda c: (order[c["kind"]], c["name"].lower()))
    return out, raw


def resolve(home, vid):
    if not re.fullmatch(r"[\w-]{11}", vid or ""):
        raise PlayError("bad video id")
    while True:
        with _info_lock:
            hit = _info.get(vid)
            if hit and hit[0] > time.time():
                return hit[1]
            ev = _resolving.get(vid)
            if not ev:
                ev = _resolving[vid] = threading.Event()
                break
        ev.wait(30)
    try:
        rec = _extract(home, vid)
        with _info_lock:
            if len(_info) > 64:
                for k in sorted(_info, key=lambda k: _info[k][0])[:16]:
                    _info.pop(k, None)
            _info[vid] = (time.time() + rec["_ttl"], rec)
        return rec
    finally:
        with _info_lock:
            _resolving.pop(vid, None)
        ev.set()


def _extract(home, vid):
    y = dl.load_ytdlp(home)
    opts = {
        "quiet": True, "no_warnings": True, "skip_download": True, "noplaylist": True,
        "extractor_args": {"youtube": {"player_client": ["visionos"], "skip": ["translated_subs"]}},
        "logger": _QuietLogger(),
    }
    try:
        with y.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False)
    except Exception as e:
        raise PlayError(dl.clean_error(e))
    formats = info.get("formats") or []
    hls = [f for f in formats if f.get("protocol") in ("m3u8_native", "m3u8") and f.get("manifest_url")]
    families = sorted({_family(f.get("vcodec") or "") for f in hls if f.get("vcodec") not in (None, "none")} - {""})
    heights = {fam: max([f.get("height") or 0 for f in hls if _family(f.get("vcodec") or "") == fam] or [0])
               for fam in families}
    caps, cap_urls = _captions(info)
    audio, seen = [], set()
    for f in hls:
        if f.get("vcodec") == "none" and f.get("language") and f["language"] not in seen:
            seen.add(f["language"])
            note = (f.get("format_note") or "").lower()
            audio.append({"lang": f["language"], "original": "original" in note, "dubbed": "dubbed" in note})
    downloads = _download_options(formats, info.get("duration") or 0)
    manifest = hls[0]["manifest_url"] if hls else None
    headers = dict((hls[0].get("http_headers") if hls else None) or {})
    return {
        "id": vid, "title": info.get("title"), "duration": info.get("duration"),
        "live": bool(info.get("is_live")), "hls": bool(manifest), "codecs": families, "maxHeight": heights,
        "captions": caps, "audio": audio,
        "chapters": [{"start": c.get("start_time"), "end": c.get("end_time"), "title": c.get("title")}
                     for c in (info.get("chapters") or [])],
        "storyboard": _storyboard(formats),
        "downloads": downloads,
        "_manifest": manifest, "_ua": headers.get("User-Agent") or UA, "_captions": cap_urls,
        "_ttl": _expiry(manifest) if manifest else 600,
    }


STD_Q = (144, 240, 360, 480, 720, 1080, 1440, 2160, 4320)


def _download_options(formats, duration):
    """What this video can really be downloaded as: the resolutions YouTube has (by the short side, so a vertical
    1080x1920 Short is 1080p), each with a size estimate, plus the audio size. Mirrors dl.py's format choice:
    H.264 up to 1080p, the best of VP9/AV1 above that."""
    def size(f):
        n = f.get("filesize") or f.get("filesize_approx")
        if not n and f.get("tbr") and duration:
            n = f["tbr"] * 125 * duration
        return int(n or 0)
    vids = {}
    for f in formats:
        if f.get("vcodec") in (None, "none") or not f.get("height") or f.get("protocol") == "mhtml":
            continue
        short = min(f.get("width") or f["height"], f["height"])
        q = max([x for x in STD_Q if x <= short * 1.15] or [144])
        avc = (f.get("vcodec") or "").startswith("avc")
        rank = (1 if (avc if q <= 1080 else not avc) else 0, 1 if f.get("protocol") == "https" else 0, size(f))
        if q not in vids or rank > vids[q][0]:
            vids[q] = (rank, size(f), f.get("fps") or 0)
    auds = [f for f in formats if f.get("vcodec") == "none" and f.get("acodec") not in (None, "none")]
    m4a = [f for f in auds if (f.get("acodec") or "").startswith("mp4a")] or auds
    a = max(m4a, key=lambda f: f.get("abr") or f.get("tbr") or 0) if m4a else None
    asize = size(a) if a else 0
    return {"video": [{"q": q, "size": (v[1] + asize) if v[1] else 0, "fps": v[2]} for q, v in sorted(vids.items(), reverse=True)],
            "audio": asize}


class _QuietLogger:
    def debug(self, msg):
        pass

    def info(self, msg):
        pass

    def warning(self, msg):
        pass

    def error(self, msg):
        print("yt-dlp:", msg, flush=True)


def forget(vid):
    with _info_lock:
        _info.pop(vid, None)


_pre_lock = threading.Lock()
_pre_queue = []                                 # newest first: the Short you're about to swipe to matters most
_pre_workers = 0


def prefetch(home, vids, limit=4):
    """Resolve upcoming videos (Shorts) in the background, 3 at a time, and warm their master playlist, so that
    opening one skips the ~1 s yt-dlp resolve. Already-resolved ones cost nothing."""
    global _pre_workers
    vids = [v for v in vids if re.fullmatch(r"[\w-]{11}", v or "")][:limit]
    with _pre_lock:
        for v in reversed(vids):
            if v in _pre_queue:
                _pre_queue.remove(v)
            _pre_queue.insert(0, v)
        del _pre_queue[12:]
        spawn = max(0, min(3 - _pre_workers, len(_pre_queue)))
        _pre_workers += spawn

    def work():
        global _pre_workers
        while True:
            with _pre_lock:
                if not _pre_queue:
                    _pre_workers -= 1
                    return
                v = _pre_queue.pop(0)
            try:
                with _info_lock:
                    hit = _info.get(v)
                    fresh = hit and hit[0] > time.time() + 600
                if not fresh:
                    rec = resolve(home, v)
                    if rec.get("_manifest"):
                        _cached_text(rec["_manifest"], rec["_ua"], SEGMENT_HOSTS, 900)
            except Exception:
                pass

    for _ in range(spawn):
        threading.Thread(target=work, name="prefetch", daemon=True).start()


def public(rec):
    return {k: v for k, v in rec.items() if not k.startswith("_")}


def _family(vcodec):
    v = vcodec.lower()
    if v.startswith(("avc1", "avc3", "h264")):
        return "avc"
    if v.startswith(("vp09", "vp9")):
        return "vp9"
    if v.startswith("av01"):
        return "av1"
    return ""


# --------------------------------------------------------------------------- upstream fetching
class _Pool:
    """Keep-alive HTTPS connections per host: segment requests skip a fresh TLS handshake each time."""

    def __init__(self, per_host=6):
        self.free, self.lock, self.per_host = {}, threading.Lock(), per_host

    IDLE = 12            # googlevideo silently drops idle keep-alive sockets; reusing one then hangs until timeout

    def _get(self, host):
        with self.lock:
            lst = self.free.get(host) or []
            while lst:
                conn, t = lst.pop()
                if time.monotonic() - t < self.IDLE:
                    return conn
                conn.close()
        return http.client.HTTPSConnection(host, timeout=8)

    def put(self, host, conn):
        with self.lock:
            lst = self.free.setdefault(host, [])
            if len(lst) < self.per_host:
                lst.append((conn, time.monotonic()))
                return
        conn.close()

    def open(self, url, headers, hosts, max_redirects=3):
        """GET url -> (conn, response, host). The caller must read the body and call done().
        The response headers must arrive within 8 s or the request is retried on a fresh connection (a stuck
        socket used to stall a Short's first segment for 20 s); the body may then take up to 25 s per read."""
        for _ in range(max_redirects + 1):
            u = urllib.parse.urlsplit(url)
            host, path = u.hostname, (u.path or "/") + ("?" + u.query if u.query else "")
            for attempt in range(3):
                conn = self._get(host) if attempt == 0 else http.client.HTTPSConnection(host, timeout=8)
                try:
                    if conn.sock:
                        conn.sock.settimeout(8)
                    conn.request("GET", path, headers=headers)
                    r = conn.getresponse()
                    if conn.sock:
                        conn.sock.settimeout(25)
                    break
                except (http.client.HTTPException, OSError):
                    conn.close()
                    if attempt == 2:
                        raise
            if r.status in (301, 302, 303, 307, 308) and r.getheader("Location"):
                r.read()
                self.done(host, conn, r)
                url = urllib.parse.urljoin(url, r.getheader("Location"))
                dec(enc(url), hosts)                    # redirects must stay on allowed hosts too
                continue
            return conn, r, host
        raise PlayError("too many redirects")

    def done(self, host, conn, r):
        if r.will_close or not r.isclosed():
            conn.close()
        else:
            self.put(host, conn)


POOL = _Pool()


def _fetch_text(url, ua, hosts):
    conn, r, host = POOL.open(url, {"User-Agent": ua, "Accept": "*/*", "Accept-Encoding": "identity"}, hosts)
    try:
        body = r.read()
    finally:
        POOL.done(host, conn, r)
    if r.status != 200:
        raise PlayError(f"YouTube answered {r.status}")
    return body.decode("utf-8", "replace")


_text_cache = {}           # url -> (expires, text)
_text_lock = threading.Lock()


def _cached_text(url, ua, hosts, ttl):
    now = time.time()
    with _text_lock:
        hit = _text_cache.get(url)
        if hit and hit[0] > now:
            return hit[1]
    text = _fetch_text(url, ua, hosts)
    if ttl:
        with _text_lock:
            if len(_text_cache) > 120:
                for k in sorted(_text_cache, key=lambda k: _text_cache[k][0])[:30]:
                    _text_cache.pop(k, None)
            _text_cache[url] = (now + ttl, text)
    return text


# --------------------------------------------------------------------------- playlists
_ATTR = re.compile(r'([A-Z0-9-]+)=("[^"]*"|[^,]*)')


def _attrs(line):
    return {k: v.strip('"') for k, v in _ATTR.findall(line.split(":", 1)[1])}


def _rewrite_uri_attr(line, base, prefix):
    return re.sub(r'URI="([^"]+)"', lambda m: f'URI="{prefix}{enc(urllib.parse.urljoin(base, m.group(1)))}"', line)


def master(home, vid, codec="avc"):
    rec = resolve(home, vid)
    if not rec["_manifest"]:
        raise PlayError("No stream for this video")
    try:
        text = _cached_text(rec["_manifest"], rec["_ua"], SEGMENT_HOSTS, 900)
    except Exception:
        with _info_lock:                            # expired or rejected: resolve once more
            _info.pop(vid, None)
        rec = resolve(home, vid)
        text = _cached_text(rec["_manifest"], rec["_ua"], SEGMENT_HOSTS, 900)
    base = rec["_manifest"]
    head, media, variants, pending = [], [], [], None
    for raw in text.splitlines():
        ln = raw.strip()
        if not ln:
            continue
        if ln.startswith("#EXT-X-STREAM-INF:"):
            pending = ln
        elif ln.startswith("#EXT-X-MEDIA:"):
            media.append((ln, _attrs(ln)))
        elif ln.startswith("#"):
            if not ln.startswith("#EXT-X-I-FRAME"):
                head.append(ln)
        elif pending:
            variants.append((pending, _attrs(pending), ln))
            pending = None
    fams = {}
    for v in variants:
        fams.setdefault(_family(v[1].get("CODECS", "").split(",")[0]), []).append(v)
    pick = codec if codec in fams else ("avc" if "avc" in fams else (next(iter(fams)) if fams else None))
    chosen = {}
    for ln, a, uri in fams.get(pick, []):            # one entry per resolution/fps: the one with the better audio
        key = (a.get("RESOLUTION"), a.get("FRAME-RATE"))
        if key not in chosen or int(a.get("BANDWIDTH", 0)) > int(chosen[key][1].get("BANDWIDTH", 0)):
            chosen[key] = (ln, a, uri)
    groups = {a.get("AUDIO") for _, a, _ in chosen.values() if a.get("AUDIO")}
    out = [h for h in head if h.startswith("#EXTM3U")] or ["#EXTM3U"]
    out += [h for h in head if not h.startswith("#EXTM3U")]
    for ln, a in media:
        if a.get("TYPE") != "AUDIO" or a.get("GROUP-ID") not in groups:
            continue
        out.append(_rewrite_uri_attr(ln, base, "/api/hls/pl?u="))
    for ln, a, uri in sorted(chosen.values(), key=lambda v: int(v[1].get("BANDWIDTH", 0))):
        out.append(re.sub(r',(SUBTITLES|CLOSED-CAPTIONS)=("[^"]*"|NONE)', "", ln))
        out.append("/api/hls/pl?u=" + enc(urllib.parse.urljoin(base, uri)))
    return "\n".join(out) + "\n"


_bases = {}               # short id -> shared URL prefix of a playlist's segments (keeps live playlists small)
_bases_lock = threading.Lock()


def _base_id(prefix):
    bid = hashlib.sha1(prefix.encode()).hexdigest()[:16]
    with _bases_lock:
        if bid not in _bases:
            if len(_bases) > 512:
                for k in list(_bases)[:128]:
                    _bases.pop(k, None)
            _bases[bid] = prefix
    return bid


def _rewrite_media(url, text):
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    segs = [urllib.parse.urljoin(url, ln) for ln in lines if not ln.startswith("#")]
    prefix = os.path.commonprefix(segs) if len(segs) > 1 else ""
    prefix = prefix[:prefix.rfind("/") + 1] if "/" in prefix[8:] else ""
    bid = _base_id(prefix) if len(prefix) > 40 else None
    out, k = [], 0
    for s in lines:
        if s.startswith("#EXT-X-MAP:") or s.startswith("#EXT-X-KEY:"):
            out.append(_rewrite_uri_attr(s, url, "/api/hls/seg?u="))
        elif s.startswith("#"):
            out.append(s)
        else:
            full = segs[k]
            k += 1
            if bid:
                out.append(f"/api/hls/seg?b={bid}&p=" + urllib.parse.quote(full[len(prefix):], safe="/%=.-_~"))
            else:
                out.append("/api/hls/seg?u=" + enc(full))
    return "\n".join(out) + "\n"


def media_playlist(token, ua=UA):
    """-> (playlist text, is_vod). VOD playlists never change, so they are cached; live ones never are."""
    url = dec(token, SEGMENT_HOSTS)
    with _text_lock:
        hit = _text_cache.get(url)
    if hit and hit[0] > time.time():
        return _rewrite_media(url, hit[1]), True
    text = _fetch_text(url, ua, SEGMENT_HOSTS)
    vod = "#EXT-X-ENDLIST" in text
    if vod:
        with _text_lock:
            _text_cache[url] = (time.time() + 1800, text)
    return _rewrite_media(url, text), vod


def segment_url(q):
    if q.get("b"):
        with _bases_lock:
            prefix = _bases.get(q["b"])
        if not prefix:
            raise PlayError("stream expired, reload")
        return dec(enc(prefix + q.get("p", "")), SEGMENT_HOSTS)
    return dec(q.get("u", ""), SEGMENT_HOSTS)


def open_segment(url, range_header=None):
    headers = {"User-Agent": UA, "Accept": "*/*", "Accept-Encoding": "identity"}
    if range_header:
        headers["Range"] = range_header
    return POOL.open(url, headers, SEGMENT_HOSTS)


# --------------------------------------------------------------------------- captions
def captions_vtt(home, vid, lang, kind):
    rec = resolve(home, vid)
    url = rec["_captions"].get((lang, kind))
    if not url:
        raise PlayError("That subtitle track isn't available any more")
    raw = None
    for attempt in range(3):
        try:
            raw = _cached_text(url, rec["_ua"], CAPTION_HOSTS, 3600)
            break
        except PlayError as e:
            if "429" not in str(e) or attempt == 2:
                if "429" in str(e):
                    raise PlayError("YouTube is limiting auto-translated subtitles right now. Try the original language."
                                    if kind == "tr" else "YouTube is limiting subtitle requests right now. Try again in a minute.")
                raise PlayError(f"Couldn't load subtitles ({e})")
            time.sleep(0.8 * (attempt + 1))
    vtt = json3_to_vtt(raw, auto=(kind != "manual"))
    if "-->" not in vtt:
        raise PlayError("This subtitle track is empty")
    return vtt


def _ts(ms):
    ms = max(0, int(ms))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


_CUE_TAG = re.compile(r"<(/?)([a-zA-Z][a-zA-Z0-9]*)(?:\s[^>]*)?>")


def clean_cue_text(text):
    """Uploaders paste HTML-ish markup into captions (<i>..</i>, <font color=..>, &amp;). WebVTT understands
    <i>/<b>/<u>, so keep those (lower-cased, attributes dropped), decode entities, and drop every other tag."""
    text = html.unescape(text)
    return _CUE_TAG.sub(lambda m: f"<{m.group(1)}{m.group(2).lower()}>" if m.group(2).lower() in ("i", "b", "u") else "", text)


def json3_to_vtt(raw, auto=False):
    try:
        events = json.loads(raw).get("events") or []
    except ValueError:
        return "WEBVTT\n"
    cues = []
    for ev in events:
        segs = ev.get("segs")
        if not segs or "tStartMs" not in ev:
            continue
        text = clean_cue_text("".join(s.get("utf8", "") for s in segs))
        # zero-width spaces/BOMs padding some uploads (ZWJ/ZWNJ stay: Indic scripts need them)
        text = "\n".join(ln.strip() for ln in text.replace("\u200b", "").replace("\ufeff", "").split("\n") if ln.strip())
        if not text:
            continue
        start = ev["tStartMs"]
        end = start + (ev.get("dDurationMs") or 2000)
        if cues and cues[-1][2] == text and start <= cues[-1][1] + 100:
            cues[-1][1] = max(cues[-1][1], end)        # the same line repeated back to back: one cue
            continue
        if any(c[2] == text and c[0] <= start < c[1] for c in cues[-4:]):
            continue                                   # an identical line already on screen
        cues.append([start, end, text])
    if auto:
        # auto-generated tracks are rolling two-line windows: show the previous line above the current one and
        # never let two cues overlap (which would stack them on screen)
        rolled = []
        for i, c in enumerate(cues):
            end = min(c[1], cues[i + 1][0]) if i + 1 < len(cues) else c[1]
            if end <= c[0]:
                continue
            prev = rolled[-1][2].split("\n")[-1] if rolled and c[0] - rolled[-1][1] < 1500 else ""
            rolled.append([c[0], end, (prev + "\n" + c[2]) if prev else c[2]])
        cues = rolled
    out = ["WEBVTT", ""]
    for s, e, t in cues:
        out += [f"{_ts(s)} --> {_ts(e)}", t.replace("-->", "->"), ""]
    return "\n".join(out)
