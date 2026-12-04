#!/usr/bin/env python3
"""
Tube: local server. Serves the single-page UI from static/ and a small JSON API that talks to YouTube (yt.py) and
runs downloads (dl.py).

    python3 server.py              http://localhost:8001   (HOST / PORT env vars to change)
    python desktop.py              the same thing in its own window (pywebview)

Data (settings, subscriptions, history, saved videos, download list) lives in $TUBE_HOME/data, default ./data.
"""
import json
import mimetypes
import os
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import dl
import games
import play
import yt

ROOT = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
STATIC = os.path.join(ROOT, "static")
HOME = os.environ.get("TUBE_HOME") or os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HOME, "data")
DESKTOP = os.environ.get("TUBE_DESKTOP") == "1"
ASSET_V = "13"
os.makedirs(DATA, exist_ok=True)

DEFAULT_SETTINGS = {"gl": "IN", "downloadDir": "", "videoQuality": "1080", "audioFormat": "m4a",
                    "autoplay": True, "fx": True, "theme": "dark", "comments": True}
STATE_KEYS = {"subs": list, "saved": list, "history": list, "settings": dict, "searches": list}
LIMITS = {"history": 500, "saved": 2000, "subs": 1000, "searches": 30}


# --------------------------------------------------------------------------- persisted state
class State:
    def __init__(self, path):
        self.path = path
        self.lock = threading.Lock()
        try:
            with open(path, encoding="utf-8") as f:
                self.data = json.load(f)
        except Exception:
            self.data = {}
        for k, t in STATE_KEYS.items():
            if not isinstance(self.data.get(k), t):
                self.data[k] = t()
        self.data["settings"] = {**DEFAULT_SETTINGS, **self.data["settings"]}

    def get(self):
        with self.lock:
            return json.loads(json.dumps(self.data))

    def settings(self):
        return self.data["settings"]

    def set(self, key, value):
        if key not in STATE_KEYS or not isinstance(value, STATE_KEYS[key]):
            raise ValueError("bad state key")
        if key == "settings":
            value = {k: value.get(k, v) for k, v in DEFAULT_SETTINGS.items()}
        elif key in LIMITS:
            value = value[:LIMITS[key]]
        with self.lock:
            self.data[key] = value
            os.makedirs(os.path.dirname(self.path), exist_ok=True)     # survives the folder being removed
            tmp = self.path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.data, f, ensure_ascii=False)
            os.replace(tmp, self.path)
        if key == "settings":
            YT.gl = value.get("gl") or "US"


STATE = State(os.path.join(DATA, "state.json"))
YT = yt.YouTube(gl=STATE.settings().get("gl") or "IN")
DL = dl.Downloads(HOME, STATE.settings)
PICK_FOLDER = None            # desktop.py installs a native folder picker here
SET_FULLSCREEN = None         # ...and a real window fullscreen toggle for the player


# --------------------------------------------------------------------------- helpers
def open_path(path, reveal=False):
    if not DESKTOP:
        raise PermissionError("only available in the desktop app")
    if not os.path.exists(path):
        raise FileNotFoundError(path)
    if sys.platform == "win32":
        if reveal:
            subprocess.Popen(["explorer", "/select,", os.path.normpath(path)])
        else:
            os.startfile(path)   # noqa  (Windows only)
    elif sys.platform == "darwin":
        subprocess.Popen(["open", "-R", path] if reveal else ["open", path])
    else:
        subprocess.Popen(["xdg-open", os.path.dirname(path) if reveal else path])


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "Tube"

    def log_message(self, fmt, *args):
        if "/api/downloads" in self.path and self.command == "GET":
            return
        sys.stdout.write(f"{time.strftime('%H:%M:%S')}  {self.command} {self.path[:120]}  {args[1] if len(args) > 1 else ''}\n")

    # ---- responses
    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_error_json(self, status, message):
        self.send_json({"error": message}, status)

    def body_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 2_000_000:
            raise ValueError("too large")
        return json.loads(self.rfile.read(n) or b"{}") if n else {}

    def send_file(self, path, cache=True, download_name=None):
        try:
            size = os.path.getsize(path)
        except OSError:
            return self.send_error_json(404, "not found")
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "image/svg+xml"):
            ctype += "; charset=utf-8"
        start, end = 0, size - 1
        rng = self.headers.get("Range")
        status = 200
        if rng:
            m = re.match(r"bytes=(\d*)-(\d*)", rng)
            if m:
                if m.group(1):
                    start = int(m.group(1))
                    end = int(m.group(2)) if m.group(2) else end
                elif m.group(2):
                    start = max(0, size - int(m.group(2)))
                end = min(end, size - 1)
                if start > end:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                status = 206
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control", "public, max-age=31536000, immutable" if cache else "no-cache")
        if download_name:
            q = urllib.parse.quote(download_name)
            self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{q}")
        self.end_headers()
        if self.command == "HEAD":
            return
        with open(path, "rb") as f:
            f.seek(start)
            left = end - start + 1
            while left > 0:
                chunk = f.read(min(1 << 16, left))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    return
                left -= len(chunk)

    def index(self):
        with open(os.path.join(STATIC, "index.html"), encoding="utf-8") as f:
            html = f.read()
        st = STATE.settings()
        html = (html.replace("{{V}}", ASSET_V)
                    .replace("{{APP}}", "desktop" if DESKTOP else "web")
                    .replace("{{THEME}}", "light" if st.get("theme") == "light" else "dark")
                    .replace("{{FX}}", "on" if st.get("fx", True) else "off"))
        body = html.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    # ---- routing
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        u = urllib.parse.urlsplit(self.path)
        path, q = u.path, {k: v[-1] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            if path.startswith("/api/"):
                return self.api_get(path[5:], q)
            if path.startswith("/static/"):
                rel = os.path.normpath(urllib.parse.unquote(path[8:])).lstrip("/\\")
                full = os.path.join(STATIC, rel)
                if not os.path.abspath(full).startswith(os.path.abspath(STATIC)) or not os.path.isfile(full):
                    return self.send_error_json(404, "not found")
                return self.send_file(full, cache="v" in q)
            if path == "/favicon.ico":
                return self.send_file(os.path.join(STATIC, "icon.svg"))
            return self.index()            # every other path is a page of the single-page app
        except yt.YTError as e:
            self.send_error_json(502, str(e))
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            print("error:", repr(e), flush=True)
            self.send_error_json(500, dl.clean_error(e))

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        try:
            if not path.startswith("/api/"):
                return self.send_error_json(404, "not found")
            return self.api_post(path[5:], self.body_json())
        except (ValueError, KeyError) as e:
            self.send_error_json(400, str(e))
        except PermissionError as e:
            self.send_error_json(403, str(e))
        except FileNotFoundError:
            self.send_error_json(404, "That file isn't there any more")
        except Exception as e:
            print("error:", repr(e), flush=True)
            self.send_error_json(500, dl.clean_error(e))

    def api_get(self, ep, q):
        gl = STATE.settings().get("gl")
        if ep == "home":
            return self.send_json(YT.home(gl=gl))
        if ep == "topics":
            return self.send_json([{"key": t[0], "title": t[1]} for t in YT.TOPICS])
        if ep == "mix":
            seeds = [x for x in q.get("seeds", "").split(",") if x][:16]
            return self.send_json(YT.mix(seeds=seeds, cursor=q.get("cursor") or None, gl=gl))
        if ep == "shorts":
            if q.get("q"):
                items = YT.shorts_search(q["q"][:120], gl=gl)
                play.prefetch(HOME, [i["id"] for i in items[:3]])
                return self.send_json({"items": items, "cont": None})
            if not q.get("v") and not q.get("cont"):        # the Shorts tab with nothing watched yet
                items = YT.shorts_search("shorts", gl=gl)
                more = YT.shorts(items[0]["id"]) if items else {"items": [], "cont": None}
                return self.send_json({"items": items + [x for x in more["items"] if x["id"] not in {i["id"] for i in items}], "cont": more["cont"]})
            res = YT.shorts(q.get("v") or None, q.get("cont") or None)
            play.prefetch(HOME, [i["id"] for i in res.get("items", [])[:3]])
            return self.send_json(res)
        if ep == "topic":
            return self.send_json(YT.topic(q.get("key", ""), cont=q.get("cont"), gl=gl))
        if ep == "search":
            if q.get("cont"):
                return self.send_json(YT.search("", cont=q["cont"], gl=gl))
            sp = yt.search_params(sort=q.get("sort"), date=q.get("date"), type_=q.get("type"),
                                  duration=q.get("duration"), features=[f for f in q.get("features", "").split(",") if f])
            return self.send_json(YT.search(q.get("q", "").strip()[:200], params=sp, gl=gl))
        if ep == "suggest":
            try:
                return self.send_json(YT.suggest(q.get("q", "")[:120]))
            except Exception:
                return self.send_json([])
        if ep == "video":
            v = q.get("v", "")
            if not re.fullmatch(r"[\w-]{11}", v):
                return self.send_error_json(400, "bad video id")
            return self.send_json(YT.video(v, q.get("list") or None))
        if ep == "related":
            return self.send_json(YT.related(q["cont"]))
        if ep == "comments":
            return self.send_json(YT.comments(q["cont"]))
        if ep == "channel":
            cid = q.get("id", "")
            if not cid.startswith("UC"):
                cid = YT.resolve(cid)["id"]
            return self.send_json(YT.channel(cid, q.get("tab", "videos"), cont=q.get("cont"), sort=q.get("sort")))
        if ep == "playlist":
            return self.send_json(YT.playlist(q.get("list", ""), cont=q.get("cont")))
        if ep == "resolve":
            return self.send_json(YT.resolve(q.get("url", "")))
        if ep == "prefetch":                         # warm the next Shorts: answers at once, works in the background
            play.prefetch(HOME, (q.get("v") or "").split(",")[:4])
            return self.send_json({"ok": True})
        if ep == "playables":
            return self.send_json(YT.playables(sort=q.get("sort") or "az", new=q.get("new") == "1",
                                               cont=q.get("cont") or None, gl=gl))
        if ep == "playable":
            return self.send_json({**YT.playable(q.get("id", ""), gl=gl), "gamesPort": GAMES_PORT[0]})
        if ep == "state":
            return self.send_json({**STATE.get(), "desktop": DESKTOP, "folderPicker": bool(PICK_FOLDER)})
        if ep == "downloads":
            return self.send_json({"jobs": DL.list(), "tools": DL.tools()})
        m = re.fullmatch(r"downloads/(\w+)/file", ep)
        if m:
            j = DL.get(m.group(1))
            if not j or not j.path or not os.path.isfile(j.path):
                return self.send_error_json(404, "That file isn't there any more")
            return self.send_file(j.path, cache=False, download_name=os.path.basename(j.path))
        if ep == "stream":
            return self.stream(q.get("v", ""))
        if ep in ("play", "hls/master", "hls/pl", "hls/seg", "subs"):
            try:
                return self.playback(ep, q)
            except play.PlayError as e:
                return self.send_error_json(502, str(e))
        return self.send_error_json(404, "unknown endpoint")

    # ---- own player: stream info, HLS proxy, captions (see play.py)
    def send_text(self, text, ctype, cache="no-store"):
        body = text.encode()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def playback(self, ep, q):
        if ep == "play":
            if q.get("fresh"):
                play.forget(q.get("v", ""))
            return self.send_json(play.public(play.resolve(HOME, q.get("v", ""))))
        if ep == "hls/master":
            return self.send_text(play.master(HOME, q.get("v", ""), q.get("codec", "avc")), "application/vnd.apple.mpegurl")
        if ep == "hls/pl":
            text, vod = play.media_playlist(q.get("u", ""))
            return self.send_text(text, "application/vnd.apple.mpegurl", "private, max-age=3600" if vod else "no-store")
        if ep == "subs":
            return self.send_text(play.captions_vtt(HOME, q.get("v", ""), q.get("l", ""), q.get("k", "manual")),
                                  "text/vtt; charset=utf-8", "private, max-age=3600")
        # hls/seg: stream the segment through, never buffering it whole
        conn, r, host = play.open_segment(play.segment_url(q), self.headers.get("Range"))
        try:
            if r.status not in (200, 206):
                r.read()
                return self.send_error_json(502, f"segment failed ({r.status})")
            self.send_response(r.status)
            for h in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
                if r.getheader(h):
                    self.send_header(h, r.getheader(h))
            chunked = not r.getheader("Content-Length")    # googlevideo answers chunked: keep that framing
            if chunked:
                self.send_header("Transfer-Encoding", "chunked")
            self.send_header("Cache-Control", "private, max-age=3600")
            self.end_headers()
            if self.command == "HEAD":
                r.close()
                return
            while True:
                chunk = r.read1(1 << 16) if hasattr(r, "read1") else r.read(1 << 16)
                if not chunk:
                    break
                self.wfile.write(b"%x\r\n%s\r\n" % (len(chunk), chunk) if chunked else chunk)
            if chunked:
                self.wfile.write(b"0\r\n\r\n")
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            r.close()
        finally:
            play.POOL.done(host, conn, r)

    def api_post(self, ep, b):
        if ep == "feed":
            ids = [c for c in b.get("channels", []) if isinstance(c, str) and c.startswith("UC")]
            return self.send_json({"items": YT.feed(ids)})
        if ep == "state":
            STATE.set(b["key"], b["value"])
            return self.send_json({"ok": True})
        if ep == "downloads":
            job = DL.add(b.get("videoId", ""), b.get("kind", "video"), b.get("quality", "best"),
                         b.get("title", ""), b.get("thumb", ""), b.get("channel", ""))
            return self.send_json(job)
        if ep == "downloads/batch":
            items = b.get("items") or []
            if not isinstance(items, list) or not items:
                return self.send_error_json(400, "nothing to download")
            n = DL.add_many(items, b.get("kind", "video"), b.get("quality", "best"), str(b.get("group", ""))[:120])
            return self.send_json({"queued": n})
        if ep == "downloads/clear":
            DL.clear_finished()
            return self.send_json({"ok": True})
        m = re.fullmatch(r"downloads/(\w+)/(cancel|retry|remove|delete|open|reveal)", ep)
        if m:
            jid, act = m.groups()
            j = DL.get(jid)
            if not j:
                return self.send_error_json(404, "unknown download")
            if act == "cancel":
                DL.cancel(jid)
            elif act == "retry":
                DL.retry(jid)
            elif act in ("remove", "delete"):
                DL.remove(jid, delete_file=act == "delete")
            elif act in ("open", "reveal"):
                open_path(j.path, reveal=act == "reveal")
            return self.send_json({"ok": True})
        if ep == "folder/open":
            path = DL.folder()
            open_path(path)
            return self.send_json({"ok": True})
        if ep == "window/fullscreen":
            if not SET_FULLSCREEN:
                raise PermissionError("only available in the desktop app")
            SET_FULLSCREEN(bool(b.get("on")))
            return self.send_json({"ok": True})
        if ep == "folder/pick":
            if not PICK_FOLDER:
                raise PermissionError("only available in the desktop app")
            path = PICK_FOLDER(DL.folder())
            if path:
                st = dict(STATE.settings())
                st["downloadDir"] = path
                STATE.set("settings", st)
            return self.send_json({"path": path or ""})
        if ep == "tools/ffmpeg":
            DL.install_ffmpeg()
            return self.send_json({"ok": True})
        if ep == "tools/ytdlp":
            DL.update_ytdlp()
            return self.send_json({"ok": True})
        return self.send_error_json(404, "unknown endpoint")

    # ---- fallback stream (videos whose owner turned off embedding)
    def stream(self, vid):
        if not re.fullmatch(r"[\w-]{11}", vid):
            return self.send_error_json(400, "bad video id")
        for attempt in range(2):
            s = dl.resolve_stream(HOME, vid)
            headers = {k: v for k, v in s["headers"].items() if k.lower() in ("user-agent", "accept-language")}
            if self.headers.get("Range"):
                headers["Range"] = self.headers["Range"]
            req = urllib.request.Request(s["url"], headers=headers)
            try:
                up = urllib.request.urlopen(req, timeout=20)
                break
            except urllib.error.HTTPError as e:
                if e.code == 416:
                    self.send_response(416)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                dl._streams.pop(vid, None)          # expired or blocked: resolve again once
                if attempt:
                    return self.send_error_json(502, f"stream failed ({e.code})")
        with up:
            self.send_response(up.status)
            for h in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
                if up.headers.get(h):
                    self.send_header(h, up.headers[h])
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if self.command == "HEAD":
                return
            try:
                while True:
                    chunk = up.read(1 << 16)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError, TimeoutError):
                pass


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        if isinstance(sys.exc_info()[1], (ConnectionResetError, BrokenPipeError, TimeoutError)):
            return                                  # the player dropped a request it no longer needs
        super().handle_error(request, client_address)


GAMES_PORT = [0]


def start_games(host, port):
    """Playables are served from their own port (= their own origin, sandboxed from the app). See games.py."""
    if GAMES_PORT[0]:
        return
    for p in ([port + 1] if port else []) + [0]:
        try:
            g = games.make_server(host, p)
        except OSError:
            continue
        GAMES_PORT[0] = g.server_address[1]
        threading.Thread(target=g.serve_forever, name="games-http", daemon=True).start()
        return


def make_server(host, port):
    httpd = Server((host, port), Handler)
    start_games(host, httpd.server_address[1])
    return httpd


if __name__ == "__main__":
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8001"))
    httpd = make_server(host, port)
    print(f"Tube running on http://localhost:{port}", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
