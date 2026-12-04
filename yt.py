"""
A small client for YouTube's own web API ("InnerTube"), the JSON API that youtube.com itself calls.

Every request is a POST to https://www.youtube.com/youtubei/v1/<endpoint> with a JSON body that names the client:
    {"context": {"client": {"clientName": "WEB", "clientVersion": "2.2025...", "hl": "en", "gl": "US"}}, ...}

    search          {"query": q, "params": <filter blob>}            search results
    browse          {"browseId": "UC..." | "VL<playlist>", "params"}  channels, channel tabs, playlists
    next            {"videoId": id} | {"continuation": token}         watch page: info, related, comments
    player          {"videoId": id}                                   duration, publish date, category
    navigation/resolve_url {"url": ...}                               @handles and other links -> ids

Every list-like answer ends with a continuation token that's sent back as {"continuation": token} for the next page.
The answers are deeply nested "renderers" / "view models"; the parsers below look for the few shapes that matter
(video, short, channel, playlist, continuation) wherever they appear, so small layout changes don't break them.
"""
import base64
import concurrent.futures as cf
import json
import re
import threading
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/142.0.0.0 Safari/537.36")
CLIENT_VERSION = "2.20251201.01.00"
API = "https://www.youtube.com/youtubei/v1/"
POOL = cf.ThreadPoolExecutor(max_workers=12)
META_POOL = cf.ThreadPoolExecutor(max_workers=10)     # leaf lookups only (never submits more work), so no deadlocks


class YTError(Exception):
    pass


# --------------------------------------------------------------------------- small helpers
def txt(o):
    """Text from any of YouTube's text shapes: {"simpleText"}, {"runs": [...]}, {"content"} or a plain string."""
    if o is None:
        return ""
    if isinstance(o, str):
        return o
    if isinstance(o, dict):
        if "simpleText" in o:
            return o["simpleText"]
        if "runs" in o:
            return "".join(r.get("text", "") for r in o["runs"])
        if "content" in o:
            return o["content"]
    return ""


def dig(o, *path, default=None):
    for p in path:
        try:
            o = o[p]
        except (KeyError, IndexError, TypeError):
            return default
    return o


def find_all(o, key, limit=10_000, skip=()):
    """Every value stored under `key` anywhere in o, in document order (doesn't descend into matches)."""
    out = []

    def walk(x):
        if len(out) >= limit:
            return
        if isinstance(x, dict):
            for k, v in x.items():
                if k == key:
                    out.append(v)
                elif k not in skip:
                    walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(o)
    return out


def find_one(o, key, default=None):
    r = find_all(o, key, limit=1)
    return r[0] if r else default


def best_thumb(sources, want=480):
    """Pick the thumbnail closest to `want` px wide (but prefer bigger over smaller)."""
    sources = [s for s in (sources or []) if isinstance(s, dict) and s.get("url")]
    if not sources:
        return ""
    sources.sort(key=lambda s: s.get("width") or 0)
    pick = next((s for s in sources if (s.get("width") or 0) >= want), sources[-1])
    url = pick["url"]
    return "https:" + url if url.startswith("//") else url


def vthumb(video_id):
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"


def endpoint_info(cmd):
    """(kind, id, extra) from a navigation command: watch / channel / playlist / shorts."""
    cmd = cmd or {}
    cmd = cmd.get("innertubeCommand", cmd)
    if "watchEndpoint" in cmd:
        w = cmd["watchEndpoint"]
        return "video", w.get("videoId"), w.get("playlistId")
    if "reelWatchEndpoint" in cmd:
        return "short", cmd["reelWatchEndpoint"].get("videoId"), None
    if "browseEndpoint" in cmd:
        b = cmd["browseEndpoint"]
        bid = b.get("browseId", "")
        if bid.startswith("VL"):
            return "playlist", bid[2:], None
        return "channel", bid, b.get("canonicalBaseUrl")
    url = dig(cmd, "commandMetadata", "webCommandMetadata", "url") or ""
    m = re.search(r"/shorts/([\w-]{11})", url)
    if m:
        return "short", m.group(1), None
    return None, None, None


def compact_count(n):
    try:
        n = int(n)
    except (TypeError, ValueError):
        return ""
    for div, suf in ((1_000_000_000, "B"), (1_000_000, "M"), (1_000, "K")):
        if n >= div:
            x = n / div
            return (f"{x:.1f}".rstrip("0").rstrip(".") if x < 10 else str(int(x))) + suf
    return str(n)


def _pb_string(field, value):
    raw = value.encode()
    return bytes([field << 3 | 2, len(raw)]) + raw


def search_params(sort=None, date=None, type_=None, duration=None, features=()):
    """Builds the base64 protobuf that YouTube's search filter menu produces (the `sp=` URL parameter)."""
    sorts = {"relevance": 0, "rating": 1, "date": 2, "views": 3}
    dates = {"hour": 1, "today": 2, "week": 3, "month": 4, "year": 5}
    types = {"video": 1, "channel": 2, "playlist": 3, "movie": 4, "shorts": 9}
    durs = {"short": 1, "long": 2, "medium": 3}
    feats = {"hd": 4, "subtitles": 5, "cc": 6, "live": 8, "4k": 14, "360": 15, "hdr": 25}

    def varint(n):
        b = bytearray()
        while True:
            x = n & 0x7F
            n >>= 7
            b.append(x | (0x80 if n else 0))
            if not n:
                return bytes(b)
    f = b""
    if date in dates:
        f += b"\x08" + varint(dates[date])
    if type_ in types:
        f += b"\x10" + varint(types[type_])
    if duration in durs:
        f += b"\x18" + varint(durs[duration])
    for ft in features:
        if ft in feats:
            f += varint(feats[ft] << 3) + b"\x01"
    out = b""
    if sort in sorts and sorts[sort]:
        out += b"\x08" + varint(sorts[sort])
    if f:
        out += b"\x12" + varint(len(f)) + f
    return base64.b64encode(out).decode() if out else None


# --------------------------------------------------------------------------- item parsers
def parse_video_renderer(v):
    vid = v.get("videoId")
    if not vid:
        return None
    owner = (v.get("ownerText") or v.get("longBylineText") or v.get("shortBylineText") or {})
    run0 = (owner.get("runs") or [{}])[0]
    kind, cid, handle = endpoint_info(run0.get("navigationEndpoint"))
    badges = json.dumps(v.get("badges") or []) + json.dumps(v.get("thumbnailOverlays") or [])
    live = "LIVE_NOW" in badges or "BADGE_STYLE_TYPE_LIVE_NOW" in badges or '"LIVE"' in badges
    duration = txt(v.get("lengthText"))
    if not duration:
        for o in v.get("thumbnailOverlays") or []:
            t = dig(o, "thumbnailOverlayTimeStatusRenderer", "text")
            if t:
                duration = txt(t)
    snippet = ""
    for s in v.get("detailedMetadataSnippets") or []:
        snippet = txt(s.get("snippetText"))
        break
    if not snippet:
        snippet = txt(v.get("descriptionSnippet"))
    avatar = best_thumb(dig(v, "channelThumbnailSupportedRenderers", "channelThumbnailWithLinkRenderer",
                            "thumbnail", "thumbnails"), 68)
    return {
        "type": "video", "id": vid, "title": txt(v.get("title")),
        "thumb": best_thumb(dig(v, "thumbnail", "thumbnails"), 480) or vthumb(vid),
        "duration": "" if live else duration,
        "views": txt(v.get("shortViewCountText")) or txt(v.get("viewCountText")),
        "published": txt(v.get("publishedTimeText")),
        "channel": run0.get("text", ""), "channelId": cid if kind == "channel" else None,
        "avatar": avatar, "live": live, "snippet": snippet,
    }


def parse_lockup(l):
    """lockupViewModel: the 2024+ card used for related videos, channel grids, playlists and more."""
    cid = l.get("contentId")
    ctype = (l.get("contentType") or "").replace("LOCKUP_CONTENT_TYPE_", "").lower()
    meta = dig(l, "metadata", "lockupMetadataViewModel") or {}
    title = txt(meta.get("title"))
    img = l.get("contentImage") or {}
    tvm = img.get("thumbnailViewModel") or dig(img, "collectionThumbnailViewModel", "primaryThumbnail",
                                              "thumbnailViewModel") or {}
    thumb = best_thumb(dig(tvm, "image", "sources"), 480)
    badges = [txt(b.get("text")) for b in find_all(tvm.get("overlays") or [], "thumbnailBadgeViewModel")]
    badge_json = json.dumps(tvm.get("overlays") or [])
    rows = dig(meta, "metadata", "contentMetadataViewModel", "metadataRows") or []
    parts = []
    channel, channel_id = "", None
    for r in rows:
        rp = []
        for p in r.get("metadataParts") or []:
            t = txt(p.get("text"))
            if not t:
                continue
            for run in dig(p, "text", "commandRuns") or []:
                k, i, _ = endpoint_info(dig(run, "onTap"))
                if k == "channel" and not channel_id:
                    channel, channel_id = t, i
            rp.append(t)
        if rp:
            parts.append(rp)
    av = dig(meta, "image", "decoratedAvatarViewModel") or {}
    k, i, _ = endpoint_info(dig(av, "rendererContext", "commandContext", "onTap"))
    if k == "channel" and not channel_id:
        channel_id = i
    avatar = best_thumb(dig(av, "avatar", "avatarViewModel", "image", "sources"), 68)
    tap_kind, tap_id, tap_list = endpoint_info(dig(l, "rendererContext", "commandContext", "onTap"))

    if ctype == "video":
        # rows look like [channel] [views, age] or, on a channel's own grid, just [views, age]
        flat = [x for r in parts for x in r]
        views = next((x for x in flat if re.search(r"\bviews?\b|watching|^\d[\d.,]*[KMB]?$", x)), "")
        published = next((x for x in flat if re.search(r"ago|Streamed|Premiere|Scheduled", x)), "")
        if not channel and parts and len(parts) > 1:
            channel = parts[0][0]
        live = "LIVE" in badge_json and "LIVE_NOW" in badge_json or any(b.upper() == "LIVE" for b in badges)
        duration = next((b for b in badges if re.fullmatch(r"\d+(:\d\d)+", b or "")), "")
        return {"type": "video", "id": cid, "title": title, "thumb": thumb or vthumb(cid), "duration": duration,
                "views": views, "published": published, "channel": channel, "channelId": channel_id,
                "avatar": avatar, "live": live and not duration}
    if ctype in ("playlist", "album", "podcast"):
        count = next((b for b in badges if re.search(r"\d", b or "")), "") or (badges[0] if badges else "")
        flat = [x for r in parts for x in r]
        first_video = tap_id if tap_kind == "video" else None
        mix = cid.startswith("RD") or "Mix" in badges
        byline = parts[0][0] if parts else ""
        return {"type": "playlist", "id": cid, "title": title, "thumb": thumb, "count": count,
                "channel": channel or byline, "channelId": channel_id, "firstVideo": first_video, "mix": mix,
                "meta": " • ".join(flat[1:3]) if len(flat) > 1 else ""}
    if ctype == "channel":
        return {"type": "channel", "id": cid, "title": title, "thumb": thumb, "subs": " • ".join(parts[0]) if parts else ""}
    return None


def parse_short(s):
    k, vid, _ = endpoint_info(s.get("onTap"))
    if not vid:
        m = re.search(r"([\w-]{11})$", s.get("entityId", ""))
        vid = m.group(1) if m else None
    if not vid:
        return None
    thumb = best_thumb(dig(s, "thumbnail", "sources"), 400) or f"https://i.ytimg.com/vi/{vid}/oar2.jpg"
    return {"type": "short", "id": vid, "title": txt(dig(s, "overlayMetadata", "primaryText")),
            "views": txt(dig(s, "overlayMetadata", "secondaryText")), "thumb": thumb}


def parse_reel_item(r):
    vid = r.get("videoId")
    if not vid:
        return None
    return {"type": "short", "id": vid, "title": txt(r.get("headline")),
            "views": txt(r.get("viewCountText")), "thumb": best_thumb(dig(r, "thumbnail", "thumbnails"), 400)}


def parse_channel_renderer(c):
    cid = c.get("channelId")
    if not cid:
        return None
    sub = txt(c.get("subscriberCountText"))
    vc = txt(c.get("videoCountText"))
    handle = sub if sub.startswith("@") else ""
    if handle:                       # YouTube now puts the @handle in subscriberCountText and subs in videoCountText
        sub, vc = vc, ""
    return {"type": "channel", "id": cid, "title": txt(c.get("title")), "handle": handle,
            "thumb": best_thumb(dig(c, "thumbnail", "thumbnails"), 176), "subs": sub, "videos": vc,
            "desc": txt(c.get("descriptionSnippet"))}


def parse_playlist_renderer(p):
    pid = p.get("playlistId")
    if not pid:
        return None
    thumbs = dig(p, "thumbnails", 0, "thumbnails") or dig(p, "thumbnail", "thumbnails")
    run0 = (dig(p, "shortBylineText", "runs") or dig(p, "longBylineText", "runs") or [{}])[0]
    k, cid, _ = endpoint_info(run0.get("navigationEndpoint"))
    first = dig(p, "navigationEndpoint", "watchEndpoint", "videoId")
    return {"type": "playlist", "id": pid, "title": txt(p.get("title")), "thumb": best_thumb(thumbs, 480),
            "count": (p.get("videoCount") or txt(p.get("videoCountText"))) + " videos" if p.get("videoCount") else txt(p.get("videoCountText")),
            "channel": run0.get("text", ""), "channelId": cid, "firstVideo": first, "mix": pid.startswith("RD")}


def parse_playlist_video(v):
    vid = v.get("videoId")
    if not vid:
        return None
    run0 = (dig(v, "shortBylineText", "runs") or [{}])[0]
    k, cid, _ = endpoint_info(run0.get("navigationEndpoint"))
    info = txt(v.get("videoInfo"))
    return {"type": "video", "id": vid, "title": txt(v.get("title")),
            "thumb": best_thumb(dig(v, "thumbnail", "thumbnails"), 480) or vthumb(vid),
            "duration": txt(v.get("lengthText")), "views": info.split("•")[0].strip() if info else "",
            "published": info.split("•")[-1].strip() if "•" in info else "",
            "channel": run0.get("text", ""), "channelId": cid, "index": txt(v.get("index"))}


PARSERS = {
    "videoRenderer": parse_video_renderer,
    "gridVideoRenderer": parse_video_renderer,
    "compactVideoRenderer": parse_video_renderer,
    "lockupViewModel": parse_lockup,
    "shortsLockupViewModel": parse_short,
    "reelItemRenderer": parse_reel_item,
    "channelRenderer": parse_channel_renderer,
    "gridChannelRenderer": parse_channel_renderer,
    "playlistRenderer": parse_playlist_renderer,
    "gridPlaylistRenderer": parse_playlist_renderer,
    "playlistVideoRenderer": parse_playlist_video,
}
SKIP_KEYS = {"frameworkUpdates", "topbar", "header", "microformat", "responseContext", "trackingParams",
             "menu", "unifiedSharePanelRenderer", "sheetViewModel", "onResponseReceivedCommands_x", "sidebar",
             "playerOverlays", "overlay", "engagementPanels", "ticketShelfRenderer", "endScreen"}


def collect(o, skip=SKIP_KEYS, first_cont=False):
    """All items (in order) + the last (or first) continuation token found in o."""
    items, conts = [], []

    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in PARSERS and isinstance(v, dict):
                    try:
                        it = PARSERS[k](v)
                    except Exception:
                        it = None
                    if it and it.get("id"):
                        items.append(it)
                elif k == "continuationItemRenderer":
                    t = (dig(v, "continuationEndpoint", "continuationCommand", "token")
                         or dig(v, "button", "buttonRenderer", "command", "continuationCommand", "token"))
                    if t:
                        conts.append(t)
                elif k == "continuationItemViewModel":
                    t = dig(v, "continuationCommand", "innertubeCommand", "continuationCommand", "token")
                    if t:
                        conts.append(t)
                elif k not in skip:
                    walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(o)
    seen, uniq = set(), []
    for it in items:
        key = (it["type"], it["id"])
        if key not in seen:
            seen.add(key)
            uniq.append(it)
    return uniq, ((conts[0] if first_cont else conts[-1]) if conts else None)


def continuation_items(d):
    """The new items of a continuation answer (they live under onResponseReceived*)."""
    out = []
    for key in ("onResponseReceivedActions", "onResponseReceivedEndpoints", "onResponseReceivedCommands"):
        for a in d.get(key) or []:
            for k in ("appendContinuationItemsAction", "reloadContinuationItemsCommand"):
                if k in a:
                    out.append(a[k].get("continuationItems") or [])
    if not out and "continuationContents" in d:
        out.append(d["continuationContents"])
    return out


# --------------------------------------------------------------------------- the client
class YouTube:
    def __init__(self, hl="en", gl="US"):
        self.hl, self.gl = hl, gl
        self._cache = {}
        self._meta = {}            # short id -> (expires, parsed metadata)
        self._mixes = {}           # home feed cursor -> state
        self._lock = threading.Lock()

    # ---- transport
    def _post(self, endpoint, body, ttl=300, gl=None, visitor=None):
        body = dict(body)
        body["context"] = {"client": {"clientName": "WEB", "clientVersion": CLIENT_VERSION,
                                      "hl": self.hl, "gl": (gl or self.gl).upper(), "utcOffsetMinutes": 0}}
        if visitor:                                  # some continuations only work for the visitor that got them
            body["context"]["client"]["visitorData"] = visitor
        raw = json.dumps(body, sort_keys=True).encode()
        key = (endpoint, raw)
        now = time.time()
        with self._lock:
            hit = self._cache.get(key)
            if hit and hit[0] > now:
                return hit[1]
        req = urllib.request.Request(API + endpoint + "?prettyPrint=false", data=raw, headers={
            "Content-Type": "application/json", "User-Agent": UA, "Accept-Language": f"{self.hl},en;q=0.8",
            "X-YouTube-Client-Name": "1", "X-YouTube-Client-Version": CLIENT_VERSION,
            "Origin": "https://www.youtube.com", "Referer": "https://www.youtube.com/",
            **({"X-Goog-Visitor-Id": visitor} if visitor else {})})
        last = None
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=20) as r:
                    data = json.loads(r.read().decode("utf-8"))
                break
            except urllib.error.HTTPError as e:
                last = e
                if e.code in (400, 404):
                    raise YTError(f"YouTube answered {e.code} for {endpoint}") from e
            except Exception as e:      # timeouts, resets
                last = e
            time.sleep(0.4 * (attempt + 1))
        else:
            raise YTError(f"Couldn't reach YouTube ({last})")
        if ttl:
            with self._lock:
                # Raw InnerTube responses are big (about 2 MB each once parsed), so keep only a few dozen:
                # drop expired entries first, then the oldest. The browser caches the small parsed results.
                if len(self._cache) >= 32:
                    for k in [k for k, v in self._cache.items() if v[0] <= now]:
                        self._cache.pop(k, None)
                    while len(self._cache) >= 32:
                        self._cache.pop(min(self._cache, key=lambda k: self._cache[k][0]), None)
                self._cache[key] = (now + ttl, data)
        return data

    # ---- suggestions
    def suggest(self, q):
        url = ("https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt"
               f"&hl={self.hl}&gl={self.gl.lower()}&q={urllib.parse.quote(q)}")
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=6) as r:
            body = r.read().decode("utf-8", "replace")
        m = re.search(r"\((.*)\)\s*$", body, re.S)
        data = json.loads(m.group(1)) if m else []
        return [s[0] for s in (data[1] if len(data) > 1 else []) if isinstance(s, list) and s][:10]

    # ---- search
    def search(self, q, params=None, cont=None, gl=None):
        if cont:
            d = self._post("search", {"continuation": cont}, gl=gl)
            items, token = collect(continuation_items(d))
            return {"items": items, "cont": token}
        body = {"query": q}
        if params:
            body["params"] = params
        d = self._post("search", body, gl=gl)
        items, token = collect(d.get("contents"))
        corrected = ""
        for sc in find_all(d.get("contents"), "showingResultsForRenderer", limit=1):
            corrected = txt(sc.get("correctedQuery"))
        return {"items": items, "cont": token, "estimated": d.get("estimatedResults"), "corrected": corrected}

    # ---- watch page
    def video(self, vid, playlist=None):
        body = {"videoId": vid}
        if playlist:
            body["playlistId"] = playlist
        f_next = POOL.submit(self._post, "next", body)
        f_player = POOL.submit(self._post, "player", {"videoId": vid}, 3600)
        d = f_next.result()
        try:
            p = f_player.result()
        except Exception:
            p = {}
        r = dig(d, "contents", "twoColumnWatchNextResults") or {}
        prim = dig(r, "results", "results", "contents") or []

        def first(key):
            return next((c[key] for c in prim if key in c), {})
        pi, si = first("videoPrimaryInfoRenderer"), first("videoSecondaryInfoRenderer")
        if not pi and not p.get("videoDetails"):
            reason = txt(dig(d, "contents", "twoColumnWatchNextResults", "results", "results", "contents", 0,
                             "itemSectionRenderer", "contents", 0, "backgroundPromoRenderer", "title"))
            raise YTError(reason or "This video isn't available")
        vd = p.get("videoDetails") or {}
        mf = dig(p, "microformat", "playerMicroformatRenderer") or {}
        owner = dig(si, "owner", "videoOwnerRenderer") or {}
        ok, cid, handle = endpoint_info(owner.get("navigationEndpoint"))
        like = ""
        lb = find_one(pi.get("videoActions"), "likeButtonViewModel")
        if lb:
            like = find_one(lb, "title") or ""
        desc = dig(si, "attributedDescription", "content") or vd.get("shortDescription") or ""
        comments_cont, comment_count = None, ""
        for c in prim:
            sec = c.get("itemSectionRenderer") or {}
            if sec.get("sectionIdentifier") == "comment-item-section":
                comments_cont = find_one(sec, "token")
        for e in find_all(d.get("engagementPanels"), "engagementPanelTitleHeaderRenderer"):
            if txt(e.get("title")).lower().startswith("comments"):
                comment_count = txt(e.get("contextualInfo"))
        sec_results = dig(r, "secondaryResults", "secondaryResults", "results") or []
        related, related_cont = collect(sec_results)
        related = [x for x in related if x["id"] != vid]
        # playlist panel when watching inside a playlist
        plist = None
        pl = dig(r, "playlist", "playlist")
        if pl:
            pitems = []
            for x in pl.get("contents") or []:
                v = x.get("playlistPanelVideoRenderer")
                if not v or not v.get("videoId"):
                    continue
                run0 = (dig(v, "shortBylineText", "runs") or [{}])[0]
                pitems.append({"type": "video", "id": v["videoId"], "title": txt(v.get("title")),
                               "thumb": best_thumb(dig(v, "thumbnail", "thumbnails"), 240) or vthumb(v["videoId"]),
                               "duration": txt(v.get("lengthText")), "channel": run0.get("text", ""),
                               "index": txt(v.get("indexText")), "selected": bool(v.get("selected"))})
            plist = {"id": pl.get("playlistId"), "title": txt(pl.get("title")) or pl.get("title", ""),
                     "owner": txt(pl.get("ownerName")), "items": pitems, "mix": bool(pl.get("isInfinite"))}
        status = dig(p, "playabilityStatus", "status")
        return {
            "id": vid,
            "title": txt(pi.get("title")) or vd.get("title", ""),
            "views": txt(dig(pi, "viewCount", "videoViewCountRenderer", "viewCount")) or
                     (f"{int(vd['viewCount']):,} views" if vd.get("viewCount", "").isdigit() else ""),
            "shortViews": txt(dig(pi, "viewCount", "videoViewCountRenderer", "shortViewCount")),
            "date": txt(pi.get("dateText")), "relativeDate": txt(pi.get("relativeDateText")),
            "published": mf.get("publishDate", ""), "category": mf.get("category", ""),
            "lengthSeconds": int(vd.get("lengthSeconds") or 0), "live": bool(vd.get("isLive")),
            "liveContent": bool(vd.get("isLiveContent")),
            "keywords": (vd.get("keywords") or [])[:20],
            "channel": txt(owner.get("title")) or vd.get("author", ""), "channelId": cid or vd.get("channelId"),
            "handle": (handle or "").lstrip("/"), "subs": txt(owner.get("subscriberCountText")),
            "avatar": best_thumb(dig(owner, "thumbnail", "thumbnails"), 88),
            "verified": "VERIFIED" in json.dumps(owner.get("badges") or []),
            "likes": like, "description": desc,
            "thumb": f"https://i.ytimg.com/vi/{vid}/maxresdefault.jpg",
            "related": related, "relatedCont": related_cont,
            "commentsCont": comments_cont, "commentCount": comment_count,
            "playlist": plist,
            "unplayableReason": "" if status in (None, "OK", "UNPLAYABLE", "LOGIN_REQUIRED") else
                                txt(dig(p, "playabilityStatus", "reason")),
        }

    def related(self, cont):
        d = self._post("next", {"continuation": cont})
        items, token = collect(continuation_items(d))
        return {"items": items, "cont": token}

    def comments(self, cont):
        d = self._post("next", {"continuation": cont}, ttl=120)
        ents = {}
        for m in dig(d, "frameworkUpdates", "entityBatchUpdate", "mutations") or []:
            pl = m.get("payload") or {}
            if "commentEntityPayload" in pl:
                ents[m.get("entityKey")] = pl["commentEntityPayload"]
        out, header, sorts = [], {}, []
        next_token = None
        for group in continuation_items(d):
            for it in group:
                if "commentsHeaderRenderer" in it:
                    h = it["commentsHeaderRenderer"]
                    header["count"] = txt(h.get("countText"))
                    for s in find_all(h.get("sortMenu"), "subMenuItems", limit=1):
                        for opt in s:
                            tok = dig(opt, "serviceEndpoint", "continuationCommand", "token")
                            if tok:
                                sorts.append({"title": opt.get("title", ""), "token": tok,
                                              "selected": bool(opt.get("selected"))})
                elif "commentThreadRenderer" in it or "commentViewModel" in it:
                    th = it.get("commentThreadRenderer") or {"commentViewModel": it}
                    cvm = dig(th, "commentViewModel", "commentViewModel") or dig(th, "commentViewModel") or {}
                    e = ents.get(cvm.get("commentKey"))
                    if not e:
                        continue
                    props, author, tb = e.get("properties") or {}, e.get("author") or {}, e.get("toolbar") or {}
                    replies = find_one(dig(th, "replies") or {}, "token")
                    out.append({
                        "id": props.get("commentId"), "text": dig(props, "content", "content") or "",
                        "published": props.get("publishedTime", ""), "author": author.get("displayName", ""),
                        "authorId": author.get("channelId"), "avatar": author.get("avatarThumbnailUrl", ""),
                        "verified": bool(author.get("isVerified")), "creator": bool(author.get("isCreator")),
                        "likes": tb.get("likeCountNotliked", "").strip(), "replyCount": tb.get("replyCount", ""),
                        "repliesCont": replies, "pinned": bool(find_one(th, "pinnedText")),
                        "hearted": "heart" in json.dumps(tb).lower() and tb.get("heartState") == "TOOLBAR_HEART_STATE_HEARTED",
                    })
                elif "continuationItemRenderer" in it:
                    c = it["continuationItemRenderer"]
                    next_token = (dig(c, "continuationEndpoint", "continuationCommand", "token") or
                                  dig(c, "button", "buttonRenderer", "command", "continuationCommand", "token"))
        return {"items": out, "cont": next_token, "count": header.get("count", ""), "sorts": sorts}

    # ---- channels
    def resolve(self, url):
        """Any youtube.com/youtu.be URL or @handle -> {"kind", "id", "list"?}."""
        url = url.strip()
        if url.startswith("@"):
            url = "https://www.youtube.com/" + url
        m = re.search(r"(?:youtu\.be/|[?&]v=|/shorts/|/live/|/embed/)([\w-]{11})", url)
        lm = re.search(r"[?&]list=([\w-]+)", url)
        if m:
            return {"kind": "video", "id": m.group(1), "list": lm.group(1) if lm else None}
        if lm:
            return {"kind": "playlist", "id": lm.group(1)}
        m = re.search(r"/channel/(UC[\w-]{22})", url)
        if m:
            return {"kind": "channel", "id": m.group(1)}
        if not re.match(r"https?://", url):
            url = "https://www.youtube.com/" + url.lstrip("/")
        d = self._post("navigation/resolve_url", {"url": url}, ttl=86400)
        k, i, extra = endpoint_info(d.get("endpoint"))
        if not k:
            raise YTError("That link doesn't point to a video, channel or playlist")
        return {"kind": k, "id": i, "list": extra if k == "video" else None}

    def _channel_root(self, cid):
        d = self._post("browse", {"browseId": cid}, ttl=900)
        tabs = []
        for t in find_all(dig(d, "contents"), "tabRenderer"):
            title = t.get("title", "")
            params = dig(t, "endpoint", "browseEndpoint", "params")
            if title and params:
                tabs.append({"title": title, "params": params})
        meta = dig(d, "metadata", "channelMetadataRenderer") or {}
        hdr = dig(d, "header", "pageHeaderRenderer", "content", "pageHeaderViewModel") or {}
        rows = dig(hdr, "metadata", "contentMetadataViewModel", "metadataRows") or []
        bits = [txt(p.get("text")) for r in rows for p in (r.get("metadataParts") or [])]
        handle = next((b for b in bits if b.startswith("@")), "")
        subs = next((b for b in bits if "subscriber" in b), "")
        vids = next((b for b in bits if re.search(r"\bvideos?\b", b)), "")
        avatar = best_thumb(dig(hdr, "image", "decoratedAvatarViewModel", "avatar", "avatarViewModel", "image",
                                "sources"), 176) or best_thumb(dig(meta, "avatar", "thumbnails"), 176)
        banner = best_thumb(dig(hdr, "banner", "imageBannerViewModel", "image", "sources"), 1707)
        if not meta and not hdr:
            alert = txt(find_one(d.get("alerts"), "text"))
            raise YTError(alert or "This channel isn't available")
        return d, {
            "id": cid, "title": meta.get("title") or txt(dig(hdr, "title", "dynamicTextViewModel", "text")),
            "handle": handle or (meta.get("vanityChannelUrl", "").rsplit("/", 1)[-1] if "@" in meta.get("vanityChannelUrl", "") else ""),
            "subs": subs, "videos": vids, "avatar": avatar, "banner": banner,
            "description": meta.get("description", ""), "tabs": [t["title"] for t in tabs],
        }, {t["title"].lower(): t["params"] for t in tabs}

    def channel(self, cid, tab="videos", cont=None, sort=None):
        if cont:
            d = self._post("browse", {"continuation": cont})
            items, token = collect(continuation_items(d))
            return {"items": items, "cont": token}
        root, header, tabs = self._channel_root(cid)
        tab = (tab or "videos").lower()
        if tab == "live":
            tab = "live" if "live" in tabs else "streams"
        params = tabs.get(tab)
        if tab != "home" and not params:
            return {"channel": header, "tab": tab, "items": [], "cont": None, "sorts": []}
        d = root if tab == "home" else self._post("browse", {"browseId": cid, "params": params})
        grid = d.get("contents")
        sorts = []
        for chip in find_all(grid, "chipViewModel"):
            tok = find_one(chip, "token")
            if tok:
                sorts.append({"title": chip.get("text", ""), "token": tok, "selected": bool(chip.get("selected"))})
        items, token = collect(grid)
        if sort is not None and sorts:
            pick = next((s for s in sorts if s["title"].lower() == sort.lower()), None)
            if pick and not pick["selected"]:
                d2 = self._post("browse", {"continuation": pick["token"]})
                items, token = collect(continuation_items(d2))
                for s in sorts:
                    s["selected"] = s is pick
        if tab in ("videos", "streams", "live"):
            for it in items:
                if it["type"] == "video" and not it.get("channel"):
                    it["channel"], it["channelId"] = header["title"], cid
        return {"channel": header, "tab": tab, "items": items, "cont": token,
                "sorts": [{"title": s["title"], "selected": s["selected"]} for s in sorts]}

    # ---- playlists
    def playlist(self, pid, cont=None):
        if cont:
            d = self._post("browse", {"continuation": cont})
            items, token = collect(continuation_items(d), first_cont=True)
            items = [i for i in items if i["type"] == "video"]
            return {"items": items, "cont": token if items else None}
        if pid.startswith("RD"):        # mixes are endless; they only exist as a watch-page queue
            d = self._post("next", {"playlistId": pid, "videoId": pid[2:] if len(pid) == 13 else None} if len(pid) == 13 else {"playlistId": pid})
            pl = dig(d, "contents", "twoColumnWatchNextResults", "playlist", "playlist") or {}
            items = []
            for x in pl.get("contents") or []:
                v = x.get("playlistPanelVideoRenderer")
                if v and v.get("videoId"):
                    run0 = (dig(v, "shortBylineText", "runs") or [{}])[0]
                    items.append({"type": "video", "id": v["videoId"], "title": txt(v.get("title")),
                                  "thumb": vthumb(v["videoId"]), "duration": txt(v.get("lengthText")),
                                  "channel": run0.get("text", "")})
            return {"playlist": {"id": pid, "title": txt(pl.get("title")) or "Mix", "owner": "YouTube",
                                 "count": f"{len(items)} videos", "views": "", "updated": "", "description": "",
                                 "thumb": items[0]["thumb"] if items else "", "mix": True},
                    "items": items, "cont": None}
        d = self._post("browse", {"browseId": "VL" + pid}, ttl=600)
        hdr = dig(d, "header", "pageHeaderRenderer", "content", "pageHeaderViewModel") or {}
        side = find_one(d.get("sidebar"), "playlistSidebarPrimaryInfoRenderer") or {}
        meta = dig(d, "metadata", "playlistMetadataRenderer") or {}
        rows = dig(hdr, "metadata", "contentMetadataViewModel", "metadataRows") or []
        bits = [txt(p.get("text") or dig(p, "avatarStack", "avatarStackViewModel", "text"))
                for r in rows for p in (r.get("metadataParts") or [])]
        owner = next((b for b in bits if b.lower().startswith("by ")), "")
        owner = owner[3:] if owner else (bits[0] if bits else "")
        owner_id = None
        for run in find_all(rows, "commandRuns"):
            for x in run:
                k, i, _ = endpoint_info(dig(x, "onTap"))
                if k == "channel":
                    owner_id = owner_id or i
        count = next((b for b in bits if re.search(r"\bvideos?\b", b)), "")
        views = next((b for b in bits if "view" in b), "")
        updated = next((b for b in bits if "pdated" in b or "ago" in b), "")
        items, token = collect(d.get("contents"), first_cont=True)
        items = [i for i in items if i["type"] == "video"]
        if not hdr and not side and not items:
            alert = txt(find_one(d.get("alerts"), "text"))
            raise YTError(alert or "This playlist isn't available")
        thumb = best_thumb(dig(hdr, "heroImage", "contentPreviewImageViewModel", "image", "sources"), 480) or \
            (items[0]["thumb"] if items else "")
        return {"playlist": {"id": pid, "title": meta.get("title") or txt(dig(hdr, "title", "dynamicTextViewModel", "text")),
                             "owner": owner, "ownerId": owner_id, "count": count, "views": views, "updated": updated,
                             "description": meta.get("description") or txt(dig(hdr, "description", "descriptionPreviewViewModel", "description")),
                             "thumb": thumb, "mix": False},
                "items": items, "cont": token}

    # ---- subscriptions feed (public RSS: no account needed)
    def channel_feed(self, cid):
        key = ("rss", cid)
        now = time.time()
        with self._lock:
            hit = self._cache.get(key)
            if hit and hit[0] > now:
                return hit[1]
        url = f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}"
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=12) as r:
            root = ET.fromstring(r.read())
        ns = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015",
              "m": "http://search.yahoo.com/mrss/"}
        out = []
        for e in root.findall("a:entry", ns):
            vid = e.findtext("yt:videoId", default="", namespaces=ns)
            link = e.find("a:link", ns)
            href = link.get("href", "") if link is not None else ""
            views = e.find("m:group/m:community/m:statistics", ns)
            out.append({"type": "short" if "/shorts/" in href else "video", "id": vid,
                        "title": e.findtext("a:title", default="", namespaces=ns),
                        "thumb": vthumb(vid), "channel": e.findtext("a:author/a:name", default="", namespaces=ns),
                        "channelId": cid, "publishedAt": e.findtext("a:published", default="", namespaces=ns),
                        "views": f"{int(views.get('views')):,} views" if views is not None and views.get("views", "").isdigit() else ""})
        with self._lock:
            self._cache[key] = (now + 900, out)
        return out

    def feed(self, channel_ids, limit=120):
        futures = [POOL.submit(self.channel_feed, c) for c in channel_ids[:200]]
        items = []
        for f in futures:
            try:
                items.extend(f.result())
            except Exception:
                pass
        items.sort(key=lambda x: x.get("publishedAt", ""), reverse=True)
        return items[:limit]

    # ---- home: popular-this-week shelves per topic (logged-out YouTube has no personal home feed)
    TOPICS = [
        ("music", "Music", "music video"),
        ("gaming", "Gaming", "gaming"),
        ("news", "News", "news today"),
        ("sports", "Sports", "sports highlights"),
        ("tech", "Tech", "tech review"),
        ("comedy", "Comedy", "comedy"),
        ("podcasts", "Podcasts", "podcast full episode"),
        ("science", "Science", "science documentary"),
        ("movies", "Trailers", "official trailer"),
        ("food", "Food", "recipe cooking"),
    ]

    def topic(self, key, cont=None, gl=None):
        t = next((t for t in self.TOPICS if t[0] == key), None)
        if not t:
            raise YTError("Unknown topic")
        if cont:
            return self.search("", cont=cont, gl=gl)
        sp = search_params(sort="views", date="week", type_="video")
        res = self.search(t[2], params=sp, gl=gl)
        res["items"] = [i for i in res["items"] if i["type"] == "video"]
        return res

    # ---- Shorts: YouTube's own "next short" sequence (what swiping up in the Shorts player loads)
    def _short_meta(self, vid):
        now = time.time()
        hit = self._meta.get(vid)
        if hit and hit[0] > now:
            return hit[1]
        try:
            vd = self._post("player", {"videoId": vid}, ttl=0).get("videoDetails") or {}
        except Exception:
            vd = {}
        if not vd.get("title"):
            return None
        it = {"type": "short", "id": vid, "title": vd["title"], "channel": vd.get("author", ""),
              "channelId": vd.get("channelId"), "views": (compact_count(vd.get("viewCount")) + " views") if vd.get("viewCount") else "",
              "thumb": f"https://i.ytimg.com/vi/{vid}/oar2.jpg", "lengthSeconds": int(vd.get("lengthSeconds") or 0)}
        if len(self._meta) > 2000:
            for k in sorted(self._meta, key=lambda k: self._meta[k][0])[:500]:
                self._meta.pop(k, None)
        self._meta[vid] = (now + 6 * 3600, it)
        return it

    def shorts(self, vid=None, cont=None):
        if not cont and not (vid and re.fullmatch(r"[\w-]{11}", vid)):
            raise YTError("bad video id")
        body = {"sequenceParams": cont or base64.urlsafe_b64encode(_pb_string(1, vid)).decode()}
        d = self._post("reel/reel_watch_sequence", body, ttl=900)
        ids = []
        for e in d.get("entries") or []:
            i = dig(e, "command", "reelWatchEndpoint", "videoId")
            if i and i != vid and i not in ids:
                ids.append(i)
        metas = list(META_POOL.map(self._short_meta, ids))
        return {"items": [m for m in metas if m], "cont": dig(d, "continuationEndpoint", "continuationCommand", "token")}

    def shorts_search(self, q, gl=None):
        res = self.search(q, params=search_params(type_="shorts"), gl=gl)
        return [i for i in res["items"] if i["type"] == "short"]

    # ---- mixed home feed: what you watched drives it, the way YouTube's own home does
    def related_for(self, vid):
        d = self._post("next", {"videoId": vid}, ttl=1800)
        res = dig(d, "contents", "twoColumnWatchNextResults", "secondaryResults", "secondaryResults", "results") or []
        items, _ = collect(res)
        return [x for x in items if x["id"] != vid]

    MIX_TOPICS = ["music", "gaming", "tech", "comedy", "sports", "science", "news", "food", "movies", "podcasts"]

    def mix(self, seeds=(), exclude=(), cursor=None, gl=None):
        """One page of a mixed feed. seeds: recently watched ids (newest first). Returns items, shorts and a cursor
        that keeps drifting: videos from this page become seeds for later pages, so scrolling never runs dry."""
        st = self._mixes.get(cursor) if cursor else None
        if not st:
            seeds = [s for s in seeds if re.fullmatch(r"[\w-]{11}", s or "")][:16]
            st = {"queue": seeds, "seen": set(seeds) | set(exclude), "page": 0, "topic": 0, "shortSeed": seeds[0] if seeds else None,
                  "shortCont": None, "personal": bool(seeds)}
        page = st["page"]
        take, st["queue"] = st["queue"][:4], st["queue"][4:]
        n_topics = 1 if len(take) >= 3 else 2 if take else 4
        topics = [self.MIX_TOPICS[(st["topic"] + k) % len(self.MIX_TOPICS)] for k in range(n_topics)]
        st["topic"] += n_topics
        f_rel = [POOL.submit(self.related_for, v) for v in take]
        f_top = [POOL.submit(self.topic, k, None, gl) for k in topics]
        if st["shortSeed"] or st["shortCont"]:
            f_short = POOL.submit(self.shorts, st["shortSeed"], st["shortCont"])
        else:
            f_short = POOL.submit(lambda: {"items": self.shorts_search(topics[0], gl), "cont": None})
        lists = []
        for f in f_rel:
            try:
                lists.append([x for x in f.result() if x["type"] == "video"][:14])
            except Exception:
                pass
        for f in f_top:
            try:
                lists.append(f.result()["items"][:10])
            except Exception:
                pass
        out, longest = [], max((len(x) for x in lists), default=0)
        for i in range(longest):                       # round-robin, so no source dominates a screen
            for lst in lists:
                if i < len(lst):
                    it = lst[i]
                    if it["id"] in st["seen"] or (it.get("live") and i >= 2):
                        continue
                    st["seen"].add(it["id"])
                    out.append(it)
        shorts = []
        try:
            r = f_short.result()
            shorts = [x for x in r["items"] if x["id"] not in st["seen"]][:12]
            st["seen"].update(x["id"] for x in shorts)
            st["shortCont"], st["shortSeed"] = r.get("cont"), None if r.get("cont") else st["shortSeed"]
            if not r.get("cont") and shorts:
                st["shortSeed"] = shorts[-1]["id"]
        except Exception:
            pass
        st["queue"] += [x["id"] for x in out[1::4]][:6]   # drift: a few of today's picks seed tomorrow's page
        st["page"] = page + 1
        token = cursor or f"m{int(time.time() * 1000):x}{id(st) & 0xffff:x}"
        with self._lock:
            if len(self._mixes) > 40:
                for k in list(self._mixes)[:10]:
                    self._mixes.pop(k, None)
            self._mixes[token] = st
        return {"items": out, "shorts": shorts, "cont": token if out or shorts else None, "personal": st["personal"],
                "topics": [{"key": t[0], "title": t[1]} for t in self.TOPICS] if page == 0 else None}

    # ---- Playables (youtube.com/playables): the games catalog and one game's details
    PLAYABLE_SORTS = {"az": 1, "za": 2, "latest": 3, "oldest": 4}

    @staticmethod
    def _game_card(c):
        url = dig(c, "onTap", "innertubeCommand", "commandMetadata", "webCommandMetadata", "url") or ""
        gid = url.rsplit("/", 1)[-1]
        if not gid.startswith("Ugkx"):
            return None
        acc = c.get("accessibilityText") or ""
        m = re.search(r" - ([\d.,]+ (?:thousand|million|billion)?\s*plays?) - ", acc)
        plays = ""
        if m:
            plays = m.group(1).replace(" thousand", "K").replace(" million", "M").replace(" billion", "B").replace(" plays", "").replace(" play", "")
        srcs = dig(c, "image", "sources") or []
        img = (srcs[-1]["url"] if srcs else "").split("=s")[0]
        return {"type": "game", "id": gid, "title": c.get("title", ""), "plays": plays, "genre": c.get("genre") or "",
                "image": (img + "=s512-rw-nd-v1") if img else "", "new": "New" in json.dumps(c.get("badge") or "")}

    def _games(self, d):
        out, seen = [], set()
        for c in find_all(d, "miniGameCardViewModel"):
            g = self._game_card(c)
            if g and g["id"] not in seen:
                seen.add(g["id"])
                out.append(g)
        return out

    def playables(self, sort="az", new=False, cont=None, gl=None):
        if cont:
            vis, _, tok = cont.partition("|")
            d = self._post("browse", {"continuation": tok}, ttl=1800, gl=gl, visitor=vis or None)
        else:
            raw = bytes([0x10, self.PLAYABLE_SORTS.get(sort, 1), 0x18, 2 if new else 0, 0x20, 0])
            params = base64.b64encode(bytes([0xea, 0x08, len(raw)]) + raw).decode()
            d = self._post("browse", {"browseId": "FEmini_app_destination", "params": params}, ttl=1800, gl=gl)
        vis = dig(d, "responseContext", "visitorData") or (cont.partition("|")[0] if cont else "")
        tok = None
        for c in find_all(d, "continuationItemRenderer"):
            tok = find_one(c, "token") or tok
        res = {"items": self._games(d), "cont": f"{vis}|{tok}" if tok else None}
        if not cont and not new and sort in ("az", None):
            try:
                h = self._post("browse", {"browseId": "FEmini_app_destination", "params": "EgRob21l"}, ttl=1800, gl=gl)
                res["popular"] = self._games(h)
            except Exception:
                res["popular"] = []
        return res

    def playable(self, gid, gl=None):
        if not re.fullmatch(r"Ugkx[\w-]{20,60}", gid or ""):
            raise YTError("bad game id")
        inner = b"\x0a" + bytes([len(gid)]) + gid.encode()
        params = base64.urlsafe_b64encode(bytes([0xaa, 0x08, len(inner)]) + inner).decode()
        d = self._post("browse", {"browseId": "FEmini_app_container", "params": params}, ttl=1800, gl=gl)
        c = find_one(d, "miniAppContainerViewModel") or {}
        url = dig(c, "url", "privateDoNotAccessOrElseTrustedResourceUrlWrappedValue") or ""
        m = re.match(r"https://(\d+)\.playables\.usercontent\.goog/(v/[^#?]*)", url)
        if not m:
            raise YTError("This game isn't available in your region")
        info = find_one(d, "miniAppGameInfoDialogViewModel") or {}
        rows = {r.get("label"): r.get("value") for r in info.get("infoRow") or []}
        srcs = dig(info, "image", "sources") or []
        splash = find_one(d, "miniAppSplashScreenViewModel") or {}
        sp = find_all(splash, "sources")
        return {"id": gid, "title": info.get("title") or "", "description": info.get("description") or "",
                "genre": info.get("primaryGenre") or "", "developer": rows.get("Developer", ""),
                "publisher": rows.get("Publisher", ""), "date": rows.get("Publish date", ""),
                "icon": srcs[-1]["url"] if srcs else "", "splash": (sp[0][-1]["url"] if sp and sp[0] else ""),
                "host": m.group(1), "path": m.group(2)}

    def home(self, gl=None):
        keys = ["music", "gaming", "news", "sports", "tech", "comedy"]
        futures = {k: POOL.submit(self.topic, k, None, gl) for k in keys}
        shelves = []
        for k in keys:
            try:
                items = futures[k].result()["items"][:16]
            except Exception:
                items = []
            if items:
                title = next(t[1] for t in self.TOPICS if t[0] == k)
                shelves.append({"key": k, "title": title, "items": items})
        return {"shelves": shelves, "topics": [{"key": t[0], "title": t[1]} for t in self.TOPICS]}
