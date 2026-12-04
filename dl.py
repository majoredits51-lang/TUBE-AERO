"""
Downloads (and the fallback stream) through yt-dlp.

yt-dlp needs two helpers for YouTube today:
  * a JavaScript runtime to solve YouTube's player challenges: QuickJS-NG (qjs.exe, ~2 MB) ships with the app;
    Deno is used instead if it's installed
  * ffmpeg, only to merge separate video+audio streams (anything above 360p) and to convert to MP3. It's ~100 MB,
    so the app downloads it on request (Downloads > Tools) instead of bundling it.

yt-dlp itself can be updated from inside the app: the official single-file release (a zip of the Python package) is
saved to <home>/bin/yt-dlp.zip and preferred over the bundled copy on the next start.
"""
import json
import os
import re
import shutil
import sys
import threading
import time
import urllib.request
import uuid
import zipfile

ROOT = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
EXE = ".exe" if os.name == "nt" else ""
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"

FFMPEG_ZIP = "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip"
YTDLP_LATEST = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
YTDLP_API = "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest"

VIDEO_QUALITIES = ["best", "4320", "2160", "1440", "1080", "720", "480", "360", "240", "144"]
AUDIO_FORMATS = ["m4a", "mp3", "opus"]


# --------------------------------------------------------------------------- yt-dlp loading
_ytdlp = None
_ytdlp_source = "bundled"


def _zip_version(path):
    try:
        with zipfile.ZipFile(path) as z:
            src = z.read("yt_dlp/version.py").decode()
        m = re.search(r"__version__\s*=\s*['\"]([^'\"]+)", src)
        return m.group(1) if m else None
    except Exception:
        return None


def _vt(v):
    return tuple(int(x) for x in re.findall(r"\d+", v or "0"))


def load_ytdlp(home):
    """Import yt_dlp once, preferring <home>/bin/yt-dlp.zip when it's newer than the bundled copy."""
    global _ytdlp, _ytdlp_source
    if _ytdlp:
        return _ytdlp
    z = os.path.join(home, "bin", "yt-dlp.zip")
    zv = _zip_version(z) if os.path.isfile(z) else None
    bundled = bundled_ytdlp_version()
    if zv and (not bundled or _vt(zv) > _vt(bundled)):
        sys.path.insert(0, z)
        try:
            import yt_dlp  # noqa
            _ytdlp, _ytdlp_source = yt_dlp, "updated"
            return _ytdlp
        except Exception as e:                        # broken download: fall back to the bundled copy
            print("updated yt-dlp failed to load:", e, flush=True)
            sys.path.remove(z)
            for k in [k for k in sys.modules if k == "yt_dlp" or k.startswith(("yt_dlp.", "yt_dlp_ejs"))]:
                del sys.modules[k]
    import yt_dlp  # noqa
    _ytdlp = yt_dlp
    return _ytdlp


def bundled_ytdlp_version():
    """Version of the yt-dlp shipped with the app, read WITHOUT importing it (importing takes seconds).
    Note: find_spec("yt_dlp.version") would import the yt_dlp package as a side effect, so only the top level is used."""
    try:                                              # the PyInstaller build writes this next to the app
        with open(os.path.join(ROOT, "ytdlp_version.txt"), encoding="utf-8") as f:
            v = f.read().strip()
            if v:
                return v
    except OSError:
        pass
    try:
        import importlib.util
        spec = importlib.util.find_spec("yt_dlp")
        for loc in (spec.submodule_search_locations or []) if spec else []:
            if loc.endswith(".zip") or ".zip" + os.sep in loc:
                continue
            with open(os.path.join(loc, "version.py"), encoding="utf-8") as f:
                m = re.search(r"__version__\s*=\s*['\"]([^'\"]+)", f.read())
                if m:
                    return m.group(1)
    except Exception:
        pass
    return None


def ytdlp_status(home):
    """(version, source, pending) for the Tools panel, without importing yt-dlp."""
    z = os.path.join(home, "bin", "yt-dlp.zip")
    zv = _zip_version(z) if os.path.isfile(z) else None
    if _ytdlp:
        ver = _ytdlp.version.__version__
        pending = zv if zv and _vt(zv) > _vt(ver) else None
        return ver, _ytdlp_source, pending
    bundled = bundled_ytdlp_version()
    if zv and (not bundled or _vt(zv) > _vt(bundled)):
        return zv, "updated", None
    return bundled or "bundled", "bundled", None


# --------------------------------------------------------------------------- helper programs
def _find(name, home):
    for d in (os.path.join(home, "bin"), os.path.join(ROOT, "bin"), os.path.dirname(sys.executable)):
        p = os.path.join(d, name + EXE)
        if os.path.isfile(p):
            return p
    return shutil.which(name)


def ffmpeg_path(home):
    return _find("ffmpeg", home)


def js_runtimes(home):
    rt = {}
    deno = shutil.which("deno")
    if deno:
        rt["deno"] = {"path": deno}
    qjs = _find("qjs", home)
    if qjs:
        rt["quickjs"] = {"path": qjs}
    return rt


# --------------------------------------------------------------------------- download manager
class Job:
    FIELDS = ("id", "videoId", "title", "thumb", "channel", "kind", "quality", "status", "progress", "speed",
              "eta", "size", "path", "filename", "error", "created", "finished", "stage", "subdir", "group")

    def __init__(self, **kw):
        self.id = kw.get("id") or uuid.uuid4().hex[:10]
        self.videoId = kw.get("videoId")
        self.title = kw.get("title") or kw.get("videoId")
        self.thumb = kw.get("thumb") or (f"https://i.ytimg.com/vi/{self.videoId}/mqdefault.jpg" if self.videoId else "")
        self.channel = kw.get("channel", "")
        self.kind = kw.get("kind", "video")
        self.quality = kw.get("quality", "best")
        self.status = kw.get("status", "queued")          # queued downloading processing done error canceled
        self.progress = kw.get("progress", 0.0)
        self.speed = kw.get("speed", 0)
        self.eta = kw.get("eta", 0)
        self.size = kw.get("size", 0)
        self.path = kw.get("path", "")
        self.filename = kw.get("filename", "")
        self.error = kw.get("error", "")
        self.created = kw.get("created") or time.time()
        self.finished = kw.get("finished", 0)
        self.stage = kw.get("stage", "")
        self.subdir = kw.get("subdir", "")               # playlist downloads go into their own folder
        self.group = kw.get("group", "")                 # playlist title, shown in the downloads list
        self.cancel = False

    def to_dict(self):
        d = {k: getattr(self, k) for k in self.FIELDS}
        d["exists"] = bool(self.path and os.path.exists(self.path))
        return d


def safe_dirname(name):
    """A folder name that's valid on Windows (no reserved characters, names, or trailing dots/spaces)."""
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", name or "")
    name = re.sub(r"\s+", " ", name).strip(" .")[:80].strip(" .")
    if name.upper().split(".")[0] in {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}:
        name = "_" + name
    return name


class Cancelled(Exception):
    pass


class Downloads:
    def __init__(self, home, settings, workers=2):
        self.home = home
        self.settings = settings                # callable -> dict
        self.jobs = {}
        self.order = []
        self.lock = threading.Lock()
        self.cv = threading.Condition(self.lock)
        self.store = os.path.join(home, "data", "downloads.json")
        self.tool_task = {"name": "", "status": "idle", "progress": 0.0, "message": ""}
        self._load()
        for i in range(workers):
            threading.Thread(target=self._worker, name=f"dl-{i}", daemon=True).start()

    # ---- persistence (finished jobs survive restarts)
    def _load(self):
        try:
            with open(self.store, encoding="utf-8") as f:
                for d in json.load(f):
                    j = Job(**d)
                    if j.status not in ("done", "error", "canceled"):
                        j.status, j.error = "error", "Interrupted when the app closed"
                    self.jobs[j.id] = j
                    self.order.append(j.id)
        except Exception:
            pass

    _save_lock = threading.Lock()

    def _save(self):
        # several workers finish at once during a playlist download: one writer at a time
        with self._save_lock:
            try:
                os.makedirs(os.path.dirname(self.store), exist_ok=True)
                data = [self.jobs[i].to_dict() for i in list(self.order)[-300:] if i in self.jobs]
                tmp = self.store + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(data, f)
                os.replace(tmp, self.store)
            except Exception as e:
                print("couldn't save downloads:", e, flush=True)

    # ---- api
    def folder(self):
        d = (self.settings().get("downloadDir") or "").strip() or default_download_dir()
        os.makedirs(d, exist_ok=True)
        return d

    def add(self, video_id, kind="video", quality="best", title="", thumb="", channel="", group="", _save=True):
        if not re.fullmatch(r"[\w-]{11}", video_id or ""):
            raise ValueError("bad video id")
        if kind not in ("video", "audio"):
            raise ValueError("bad kind")
        if kind == "video" and quality not in VIDEO_QUALITIES:
            quality = "best"
        if kind == "audio" and quality not in AUDIO_FORMATS:
            quality = "m4a"
        with self.cv:
            for j in self.jobs.values():            # same thing already queued/running: don't start it twice
                if j.videoId == video_id and j.kind == kind and j.quality == quality and j.status in ("queued", "downloading", "processing"):
                    return j.to_dict()
            j = Job(videoId=video_id, kind=kind, quality=quality, title=title, thumb=thumb, channel=channel,
                    group=group[:120], subdir=safe_dirname(group))
            self.jobs[j.id] = j
            self.order.append(j.id)
            self.cv.notify()
        if _save:
            self._save()
        return j.to_dict()

    def add_many(self, items, kind="video", quality="best", group=""):
        """Queue a whole playlist. Items already queued/running are skipped by add()."""
        n = 0
        for it in items[:1000]:
            try:
                self.add(it.get("videoId") or it.get("id") or "", kind, quality, it.get("title", ""), it.get("thumb", ""),
                         it.get("channel", ""), group=group, _save=False)
                n += 1
            except ValueError:
                pass
        self._save()
        return n

    def list(self):
        with self.lock:
            return [self.jobs[i].to_dict() for i in reversed(self.order) if i in self.jobs]

    def get(self, jid):
        return self.jobs.get(jid)

    def cancel(self, jid):
        j = self.jobs.get(jid)
        if j and j.status in ("queued", "downloading", "processing"):
            j.cancel = True
            if j.status == "queued":
                j.status = "canceled"
            self._save()

    def retry(self, jid):
        j = self.jobs.get(jid)
        if j and j.status in ("error", "canceled"):
            with self.cv:
                j.status, j.error, j.progress, j.cancel = "queued", "", 0.0, False
                self.order.remove(jid)
                self.order.append(jid)
                self.cv.notify()
            self._save()

    def remove(self, jid, delete_file=False):
        with self.lock:
            j = self.jobs.get(jid)
            if not j:
                return
            if j.status in ("queued", "downloading", "processing"):
                j.cancel = True
            if delete_file and j.path and os.path.isfile(j.path):
                try:
                    os.remove(j.path)
                except OSError:
                    pass
            self.jobs.pop(jid, None)
            if jid in self.order:
                self.order.remove(jid)
        self._save()

    def clear_finished(self):
        with self.lock:
            for jid in [i for i in self.order if self.jobs.get(i) and self.jobs[i].status in ("done", "error", "canceled")]:
                self.jobs.pop(jid, None)
                self.order.remove(jid)
        self._save()

    # ---- worker
    def _worker(self):
        while True:
            with self.cv:
                while True:
                    job = next((self.jobs[i] for i in self.order if i in self.jobs and self.jobs[i].status == "queued"), None)
                    if job:
                        job.status = "downloading"
                        break
                    self.cv.wait()
            try:
                self._run(job)
            except Cancelled:
                job.status, job.stage = "canceled", ""
            except Exception as e:
                if job.cancel:
                    job.status = "canceled"
                else:
                    job.status, job.error = "error", clean_error(e)
                    print(f"download {job.videoId} failed: {e}", flush=True)
            job.finished = time.time()
            self._save()

    def options(self, job):
        ff = ffmpeg_path(self.home)
        out = self.folder()
        if job.subdir:
            out = os.path.join(out, job.subdir)
            os.makedirs(out, exist_ok=True)
        o = {
            "quiet": True, "no_warnings": True, "noprogress": True, "noplaylist": True,
            "outtmpl": os.path.join(out, "%(title).150B.%(ext)s"),
            "windowsfilenames": True, "overwrites": False, "continuedl": True, "retries": 5,
            "fragment_retries": 5, "concurrent_fragment_downloads": 4, "socket_timeout": 20,
            "logger": _Quiet(),
        }
        if ff:
            o["ffmpeg_location"] = ff
        pps = []
        if job.kind == "audio":
            if job.quality == "mp3":
                if not ff:
                    raise RuntimeError("MP3 needs ffmpeg. Install it from Downloads > Tools, or choose M4A")
                o["format"] = "ba/b"
                pps.append({"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "0"})
            elif job.quality == "opus":
                o["format"] = "ba[acodec^=opus]/ba"
                if ff:
                    pps.append({"key": "FFmpegExtractAudio", "preferredcodec": "opus"})
            else:
                o["format"] = "ba[ext=m4a]/ba[acodec^=mp4a]/ba"
        else:
            h = None if job.quality == "best" else int(job.quality)
            # "res" sorts by the short side, so 1080 means 1080x1920 for a vertical Short (a height filter would
            # pick 608x1080 there). It prefers the largest resolution not above h, else the closest one.
            if ff:
                o["format"] = "bv*+ba/b"
                o["format_sort"] = ([f"res:{h}"] if h else []) + (["vcodec:h264", "acodec:aac"] if (h or 1080) <= 1080 else [])
                o["merge_output_format"] = "mp4"
            else:
                # without ffmpeg only single-file formats work (in practice 360p)
                o["format"] = "b"
                if h:
                    o["format_sort"] = [f"res:{h}"]
        if ff:
            pps.append({"key": "FFmpegMetadata", "add_metadata": True})
            if job.kind == "audio" and job.quality in ("mp3", "m4a"):
                o["writethumbnail"] = True
                pps.append({"key": "FFmpegThumbnailsConvertor", "format": "jpg", "when": "before_dl"})
                pps.append({"key": "EmbedThumbnail", "already_have_thumbnail": False})
        o["postprocessors"] = pps
        rt = js_runtimes(self.home)
        if rt:                                  # newer yt-dlp rejects None: only pass it when we found one
            o["js_runtimes"] = rt
        return o

    def _run(self, job):
        yt_dlp = load_ytdlp(self.home)
        job.progress, job.error, job.stage = 0.0, "", "Starting"
        state = {"phase": 0, "file": None, "phases": 1}

        def hook(d):
            if job.cancel:
                raise yt_dlp.utils.DownloadCancelled("canceled")
            fn = d.get("filename")
            if fn != state["file"]:
                if state["file"] is not None:
                    state["phase"] += 1
                state["file"] = fn
            if d.get("status") == "downloading":
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                done = d.get("downloaded_bytes") or 0
                frac = done / total if total else 0
                job.status = "downloading"
                job.stage = ("Video" if state["phase"] == 0 else "Audio") if state["phases"] > 1 else "Downloading"
                job.progress = min(0.99, (min(state["phase"], state["phases"] - 1) + frac) / state["phases"])
                job.speed = d.get("speed") or 0
                job.eta = d.get("eta") or 0
                if total and state["phase"] == 0:
                    job.size = total
            elif d.get("status") == "finished":
                job.progress = min(0.99, (min(state["phase"], state["phases"] - 1) + 1) / state["phases"])

        def pp_hook(d):
            if job.cancel:
                raise yt_dlp.utils.DownloadCancelled("canceled")
            if d.get("status") == "started":
                job.status = "processing"
                name = d.get("postprocessor", "")
                job.stage = {"Merger": "Merging", "FFmpegExtractAudio": "Converting", "EmbedThumbnail": "Adding cover",
                             "FFmpegMetadata": "Adding details"}.get(name, "Processing")

        def match(info, *, incomplete=False):
            fmts = info.get("requested_formats")
            state["phases"] = len(fmts) if fmts else 1
            if not job.title or job.title == job.videoId:
                job.title = info.get("title") or job.title
            job.channel = job.channel or info.get("uploader") or ""
            return None

        o = self.options(job)
        o["progress_hooks"] = [hook]
        o["postprocessor_hooks"] = [pp_hook]
        o["match_filter"] = match
        with yt_dlp.YoutubeDL(o) as ydl:
            info = ydl.extract_info(f"https://www.youtube.com/watch?v={job.videoId}", download=True)
        if job.cancel:
            raise Cancelled()
        path = ""
        for r in (info or {}).get("requested_downloads") or []:
            path = r.get("filepath") or r.get("filename") or path
        if not path and info:
            path = ydl.prepare_filename(info)
        job.path = path
        job.filename = os.path.basename(path)
        try:
            job.size = os.path.getsize(path)
        except OSError:
            pass
        job.title = (info or {}).get("title") or job.title
        job.status, job.progress, job.stage = "done", 1.0, ""

    # ---- tools
    def tools(self):
        # Don't import yt-dlp just to show its version: that import takes seconds and holds the GIL, so doing it at
        # start-up stalled every other request. It's loaded on the first download / stream instead.
        ver, source, pending = ytdlp_status(self.home)
        rt = js_runtimes(self.home)
        return {
            "ytdlp": ver, "ytdlpSource": source, "ytdlpPending": pending,
            "ffmpeg": bool(ffmpeg_path(self.home)), "ffmpegPath": ffmpeg_path(self.home) or "",
            "jsRuntime": ", ".join(rt) or "", "canInstallFfmpeg": os.name == "nt",
            "folder": self.folder(), "task": dict(self.tool_task),
        }

    def _task(self, name, fn):
        if self.tool_task["status"] == "running":
            raise RuntimeError("Another tool task is running")
        self.tool_task.update(name=name, status="running", progress=0.0, message="")

        def run():
            try:
                msg = fn()
                self.tool_task.update(status="done", progress=1.0, message=msg or "")
            except Exception as e:
                self.tool_task.update(status="error", message=clean_error(e))
        threading.Thread(target=run, daemon=True).start()

    def _fetch(self, url, dest):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r, open(dest, "wb") as f:
            total = int(r.headers.get("Content-Length") or 0)
            done = 0
            while True:
                chunk = r.read(1 << 16)
                if not chunk:
                    break
                f.write(chunk)
                done += len(chunk)
                if total:
                    self.tool_task["progress"] = min(0.98, done / total)

    def install_ffmpeg(self):
        if os.name != "nt":
            raise RuntimeError("Install ffmpeg with your system's package manager")

        def job():
            bindir = os.path.join(self.home, "bin")
            os.makedirs(bindir, exist_ok=True)
            tmp = os.path.join(bindir, "ffmpeg-download.zip")
            self._fetch(FFMPEG_ZIP, tmp)
            got = 0
            with zipfile.ZipFile(tmp) as z:
                for n in z.namelist():
                    base = n.rsplit("/", 1)[-1]
                    if base in ("ffmpeg.exe", "ffprobe.exe") and "/bin/" in n:
                        with z.open(n) as src, open(os.path.join(bindir, base), "wb") as dst:
                            shutil.copyfileobj(src, dst)
                        got += 1
            os.remove(tmp)
            if not got:
                raise RuntimeError("ffmpeg.exe wasn't in the download")
            return "ffmpeg installed: HD video and MP3 are available now"
        self._task("ffmpeg", job)

    def update_ytdlp(self):
        def job():
            req = urllib.request.Request(YTDLP_API, headers={"User-Agent": UA, "Accept": "application/vnd.github+json"})
            with urllib.request.urlopen(req, timeout=15) as r:
                latest = json.load(r).get("tag_name", "")
            current = ytdlp_status(self.home)[0]
            if latest and _vt(latest) <= _vt(current):
                return f"yt-dlp {current} is the latest version"
            bindir = os.path.join(self.home, "bin")
            os.makedirs(bindir, exist_ok=True)
            tmp = os.path.join(bindir, "yt-dlp.zip.part")
            self._fetch(YTDLP_LATEST, tmp)
            v = _zip_version(tmp)
            if not v:
                os.remove(tmp)
                raise RuntimeError("The download wasn't a valid yt-dlp release")
            os.replace(tmp, os.path.join(bindir, "yt-dlp.zip"))
            return f"yt-dlp {v} downloaded. Restart the app to use it"
        self._task("yt-dlp", job)


# --------------------------------------------------------------------------- fallback stream
_streams = {}
_streams_lock = threading.Lock()


def resolve_stream(home, video_id):
    """A single-file (audio+video) stream URL for videos whose owner blocks embedding. Cached ~1 h."""
    now = time.time()
    with _streams_lock:
        hit = _streams.get(video_id)
        if hit and hit["expires"] > now:
            return hit
    yt_dlp = load_ytdlp(home)
    o = {"quiet": True, "no_warnings": True, "noplaylist": True, "logger": _Quiet(),
         "format": "18/b[height<=720][vcodec!=none][acodec!=none]/b",
         }
    if js_runtimes(home):                 # newer yt-dlp rejects None here: only pass it when we have one
        o["js_runtimes"] = js_runtimes(home)
    with yt_dlp.YoutubeDL(o) as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/watch?v={video_id}", download=False)
    url = info.get("url") or (info.get("requested_formats") or [{}])[0].get("url")
    if not url:
        raise RuntimeError("No playable stream")
    res = {"url": url, "headers": info.get("http_headers") or {}, "expires": now + 3600,
           "mime": "video/mp4" if info.get("ext") == "mp4" else f"video/{info.get('ext', 'mp4')}",
           "height": info.get("height")}
    with _streams_lock:
        _streams[video_id] = res
    return res


# --------------------------------------------------------------------------- misc
class _Quiet:
    def debug(self, msg):
        pass

    def info(self, msg):
        pass

    def warning(self, msg):
        if "ffmpeg not found" not in msg:
            print("yt-dlp:", msg, flush=True)

    def error(self, msg):
        print("yt-dlp:", msg, flush=True)


def clean_error(e):
    s = re.sub(r"\x1b\[[0-9;]*m", "", str(e))
    s = s.replace("ERROR: ", "").strip()
    s = re.sub(r"^\[youtube\] [\w-]+: ", "", s)
    if "Sign in to confirm" in s:
        return "YouTube wants a sign-in to confirm you're not a bot. Try again later, or update yt-dlp"
    if "Requested format is not available" in s:
        return "That quality isn't available for this video"
    return s[:300] or e.__class__.__name__


def default_download_dir():
    if os.name == "nt":
        try:
            import ctypes
            from ctypes import wintypes
            buf = ctypes.c_wchar_p()
            guid = (ctypes.c_byte * 16)(*bytes.fromhex("90e24d373f126545916439c4925e467b"))   # FOLDERID_Downloads
            if ctypes.windll.shell32.SHGetKnownFolderPath(ctypes.byref(guid), 0, None, ctypes.byref(buf)) == 0:
                path = buf.value
                ctypes.windll.ole32.CoTaskMemFree(buf)
                return os.path.join(path, "Tube")
        except Exception:
            pass
    return os.path.join(os.path.expanduser("~"), "Downloads", "Tube")
