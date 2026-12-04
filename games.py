"""YouTube Playables, played inside Tube.

Each game is a static HTML5 app on https://<number>.playables.usercontent.goog/v/... and only lets youtube.com frame
it (CSP frame-ancestors). So Tube serves the games itself, from a second local port (a different origin from the app,
so game code can never call Tube's API or read its storage):

    http://127.0.0.1:<app port + 1>/<number>/v/assets/index.html

The game's page is passed through unchanged except for one thing: the YouTube Playables SDK script is swapped for a
small stand-in (SHIM below) that implements the same `ytgame` API locally: saves go to the game's own localStorage,
pause/resume/audio follow Tube's controls, ads resolve immediately, scores and "open video" are posted to Tube.
"""
import http.client
import re
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/131.0.0.0 Safari/537.36")
PATH_RE = re.compile(r"^/(\d{5,25})/(v/.*)$")
REF_RE = re.compile(r"^https?://[^/]+/(\d{5,25})/")
SDK_TAG = re.compile(r"""<script\b[^>]*\bsrc\s*=\s*["']https://www\.youtube\.com/(?:game_api/v1|s/ytgame/[^"']*)["'][^>]*>\s*</script>""", re.I)
DROP = {"content-security-policy", "content-security-policy-report-only", "x-frame-options", "strict-transport-security",
        "set-cookie", "connection", "transfer-encoding", "keep-alive", "alt-svc", "report-to", "nel", "server",
        "cross-origin-opener-policy", "cross-origin-resource-policy", "permissions-policy", "accept-ranges", "date",
        "content-length", "x-xss-protection", "x-content-type-options", "via", "expires", "pragma", "age"}

SHIM = r"""/* Tube: stand-in for the YouTube Playables SDK (ytgame), implemented locally */
(function () {
  "use strict";
  if (window.ytgame && window.ytgame.__tube) return;
  // Some games add the SDK <script> themselves and wait for its onload: point those at this file instead.
  var SDK_RE = /^https?:\/\/(www\.)?youtube\.com\/(game_api\/|s\/ytgame\/)/;
  try {
    var d = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, "src");
    Object.defineProperty(HTMLScriptElement.prototype, "src", {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set: function (v) { d.set.call(this, SDK_RE.test(String(v)) ? "/__tube/ytgame.js" : v); }
    });
    var sa = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (n, v) {
      if (this instanceof HTMLScriptElement && String(n).toLowerCase() === "src" && SDK_RE.test(String(v))) v = "/__tube/ytgame.js";
      return sa.call(this, n, v);
    };
  } catch (e) {}
  var P = window.parent, KEY = "tube.save." + (location.pathname.split("/")[1] || "game");
  var post = function (m) { m.tubeGame = 1; try { P.postMessage(m, "*"); } catch (e) {} };
  var subs = { pause: [], resume: [], audio: [] }, audio = !/[?&]tubemute=1/.test(location.search), paused = false;
  // Sound off should be silent even for games that ignore the SDK's audio setting.
  var ctxs = [];
  ["AudioContext", "webkitAudioContext"].forEach(function (n) {
    var C = window[n];
    if (!C) return;
    var W = function () { var c = new (Function.prototype.bind.apply(C, [null].concat([].slice.call(arguments))))(); ctxs.push(c); if (!audio) c.suspend(); return c; };
    W.prototype = C.prototype;
    try { Object.setPrototypeOf(W, C); window[n] = W; } catch (e) {}
  });
  var rs = window.AudioContext && AudioContext.prototype.resume;
  if (rs) AudioContext.prototype.resume = function () { return audio ? rs.call(this) : Promise.resolve(); };
  var mp = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (!audio) this.muted = true; return mp.apply(this, arguments); };
  function applyAudio() {
    ctxs.forEach(function (c) { try { audio ? rs.call(c) : c.suspend(); } catch (e) {} });
    document.querySelectorAll("audio,video").forEach(function (m) { m.muted = !audio; });
  }
  var sub = function (list, cb) { if (typeof cb === "function") list.push(cb); return function () { var i = list.indexOf(cb); if (i >= 0) list.splice(i, 1); }; };
  var fire = function (list, v) { list.slice().forEach(function (f) { try { f(v); } catch (e) { console.error(e); } }); };
  function pause() { if (!paused) { paused = true; fire(subs.pause); } }
  function resume() { if (paused) { paused = false; fire(subs.resume); } }
  window.addEventListener("message", function (e) {
    var d = e.data;
    if (e.source !== P || !d || !d.tubeHost) return;
    if (d.type === "audio") { audio = !!d.enabled; applyAudio(); fire(subs.audio, audio); }
    else if (d.type === "pause") pause();
    else if (d.type === "resume") resume();
  });
  document.addEventListener("visibilitychange", function () { document.hidden ? pause() : resume(); });
  function SdkError(type, msg) { var e = new Error(msg || "ytgame error"); e.name = "SdkError"; e.errorType = type; Object.setPrototypeOf(e, SdkError.prototype); return e; }
  SdkError.prototype = Object.create(Error.prototype);
  var SdkErrorType = { UNKNOWN: 0, API_UNAVAILABLE: 1, INVALID_PARAMS: 2, SIZE_LIMIT_EXCEEDED: 3, 0: "UNKNOWN", 1: "API_UNAVAILABLE", 2: "INVALID_PARAMS", 3: "SIZE_LIMIT_EXCEEDED" };
  var ContentType = { VIDEO: 0, PLAYABLE: 1, 0: "VIDEO", 1: "PLAYABLE" };
  var first = false;
  window.ytgame = {
    __tube: true, IN_PLAYABLES_ENV: true, SDK_VERSION: "1.20261130.0100", SdkError: SdkError, SdkErrorType: SdkErrorType,
    game: {
      firstFrameReady: function () { if (!first) { first = true; post({ type: "firstFrameReady" }); } },
      gameReady: function () { post({ type: "gameReady" }); },
      loadData: function () { try { return Promise.resolve(localStorage.getItem(KEY) || ""); } catch (e) { return Promise.resolve(""); } },
      saveData: function (s) {
        if (typeof s !== "string") return Promise.reject(SdkError(2, "saveData expects a string"));
        if (s.length > 3 * 1024 * 1024) return Promise.reject(SdkError(3, "save data is over 3 MiB"));
        try { localStorage.setItem(KEY, s); } catch (e) { return Promise.reject(SdkError(0, String(e))); }
        return Promise.resolve();
      }
    },
    engagement: {
      ContentType: ContentType,
      sendScore: function (s) { post({ type: "score", value: s && +s.value }); return Promise.resolve(); },
      openYTContent: function (c) { post({ type: "open", id: c && c.id, contentType: c && c.contentType }); return Promise.resolve(); }
    },
    system: {
      isAudioEnabled: function () { return audio; },
      onAudioEnabledChange: function (cb) { return sub(subs.audio, cb); },
      onPause: function (cb) { return sub(subs.pause, cb); },
      onResume: function (cb) { return sub(subs.resume, cb); },
      getLanguage: function () { return Promise.resolve(navigator.language || "en"); }
    },
    ads: {
      requestInterstitialAd: function () { return Promise.resolve(); },
      requestRewardedAd: function () { return Promise.resolve(true); }
    },
    health: {
      logError: function () {}, logWarning: function () {}
    }
  };
  post({ type: "sdk" });
})();
"""


# --------------------------------------------------------------------------- upstream connections (kept alive)
class _Pool:
    def __init__(self):
        self.lock = threading.Lock()
        self.free = {}

    def get(self, host):
        with self.lock:
            lst = self.free.get(host) or []
            while lst:
                conn, t = lst.pop()
                if time.time() - t < 50:
                    return conn
                conn.close()
        return http.client.HTTPSConnection(host, timeout=30)

    def put(self, host, conn):
        with self.lock:
            lst = self.free.setdefault(host, [])
            if len(lst) < 8:
                lst.append((conn, time.time()))
                return
        conn.close()


POOL = _Pool()


def _request(host, path, headers):
    for attempt in (0, 1):
        conn = POOL.get(host)
        try:
            conn.request("GET", path, headers=headers)
            return conn, conn.getresponse()
        except (http.client.HTTPException, OSError):
            conn.close()
            if attempt:
                raise


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "TubeGames"

    def log_message(self, *a):
        pass

    def do_HEAD(self):
        self.do_GET(head=True)

    def do_GET(self, head=False):
        u = urllib.parse.urlsplit(self.path)
        path = u.path
        if path == "/__tube/ytgame.js":
            body = SHIM.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            if not head:
                self.wfile.write(body)
            return
        m = PATH_RE.match(path)
        if m:
            num, rest = m.groups()
        else:                                    # a root-absolute URL from inside a game: the Referer says which
            rm = REF_RE.match(self.headers.get("Referer", ""))
            if not rm or not path.startswith("/v/"):
                return self.fail(404, "not found")
            num, rest = rm.group(1), path[1:]
        host = f"{num}.playables.usercontent.goog"
        upath = "/" + urllib.parse.quote(urllib.parse.unquote(rest), safe="/%:@!$&'()*+,;=-._~") + (f"?{u.query}" if u.query else "")
        is_doc = rest.endswith((".html", ".htm")) or rest.endswith("/")
        hdrs = {"User-Agent": UA, "Accept": self.headers.get("Accept", "*/*"),
                "Accept-Encoding": "identity" if is_doc else (self.headers.get("Accept-Encoding") or "identity"),
                "Accept-Language": self.headers.get("Accept-Language", "en")}
        for h in ("Range", "If-None-Match", "If-Modified-Since"):
            if self.headers.get(h):
                hdrs[h] = self.headers[h]
        try:
            conn, r = _request(host, upath, hdrs)
        except Exception as e:
            return self.fail(502, f"couldn't reach the game server ({e})")
        try:
            ctype = r.getheader("Content-Type", "")
            length = r.getheader("Content-Length")
            if "text/html" in ctype and r.status == 200:
                html = r.read().decode("utf-8", "replace")
                POOL.put(host, conn)
                html, n = SDK_TAG.subn('<script src="/__tube/ytgame.js"></script>', html, count=1)
                if not n:                        # games always expect the SDK: load ours first anyway
                    html = re.sub(r"(<head[^>]*>)", r'\1<script src="/__tube/ytgame.js"></script>', html, count=1, flags=re.I) \
                        if re.search(r"<head[^>]*>", html, re.I) else '<script src="/__tube/ytgame.js"></script>' + html
                body = html.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-cache")
                self.end_headers()
                if not head:
                    self.wfile.write(body)
                return
            self.send_response(r.status)
            for k, v in r.getheaders():
                if k.lower() not in DROP:
                    self.send_header(k, v)
            if not r.getheader("Cache-Control") and r.status == 200:
                self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("Access-Control-Allow-Origin", "*")
            if r.getheader("Accept-Ranges"):
                self.send_header("Accept-Ranges", r.getheader("Accept-Ranges"))
            if length is not None:
                self.send_header("Content-Length", length)
                self.end_headers()
                if not head:
                    while True:
                        chunk = r.read(256 * 1024)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                else:
                    r.read()
                POOL.put(host, conn)
            else:                                # unknown length: buffer it (assets almost always have one)
                body = r.read()
                conn.close()
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if not head:
                    self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            conn.close()

    def fail(self, code, msg):
        body = msg.encode()
        self.send_response(code)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        pass                                     # dropped connections while a game loads are normal


def make_server(host, port):
    return Server((host, port), Handler)
