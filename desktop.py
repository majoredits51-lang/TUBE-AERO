#!/usr/bin/env python3
"""
Tube desktop app: the YouTube client in its own native window (pywebview + Microsoft Edge WebView2).

  * starts the built-in server on 127.0.0.1 only (nothing is exposed to your network, no firewall prompt)
  * keeps your library (subscriptions, saved, history), settings, downloads list and tool updates per user:
        Windows  %LOCALAPPDATA%\\Tube
        macOS    ~/Library/Application Support/Tube
        Linux    ~/.local/share/tube
  * downloads go to  Downloads\\Tube  by default (change it in Settings with a normal folder dialog)
  * links to other sites open in your browser; only one copy runs at a time

Run from source:   pip install -r packaging/requirements-build.txt   then   python desktop.py   [--debug | --server-only]
Build the .exe:    build.bat  (see packaging/README.md)
"""
import json
import os
import socket
import sys
import threading
import time

APP_NAME = "Tube"
APP_VERSION = "1.0.0"
MUTEX_NAME = "TubeDesktopClientMutex"        # must match AppMutex in packaging/tube.iss
PREFERRED_PORT = 47821                      # fixed so the page origin (and the player's saved volume) stays the same
BG = "#04040a"                              # matches the app background, so there's no white flash on start

FROZEN = getattr(sys, "frozen", False)
DEBUG = "--debug" in sys.argv


# --------------------------------------------------------------------------- paths
def user_home():
    if sys.platform == "win32":
        base = os.environ.get("LOCALAPPDATA") or os.path.join(os.path.expanduser("~"), "AppData", "Local")
        return os.path.join(base, APP_NAME)
    if sys.platform == "darwin":
        return os.path.join(os.path.expanduser("~/Library/Application Support"), APP_NAME)
    return os.path.join(os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share"), APP_NAME.lower())


HOME = user_home()
os.makedirs(HOME, exist_ok=True)


def setup_logging():
    """A windowed .exe has no console (sys.stdout is None), so send output to a small log file instead."""
    if FROZEN or sys.stdout is None or sys.stderr is None:
        logdir = os.path.join(HOME, "logs")
        os.makedirs(logdir, exist_ok=True)
        path = os.path.join(logdir, "tube.log")
        try:
            if os.path.getsize(path) > 2 * 1024 * 1024:
                os.replace(path, path + ".old")
        except OSError:
            pass
        f = open(path, "a", encoding="utf-8", buffering=1, errors="replace")
        f.write(f"\n===== {time.strftime('%Y-%m-%d %H:%M:%S')}  {APP_NAME} {APP_VERSION} =====\n")
        sys.stdout = sys.stderr = f


# --------------------------------------------------------------------------- single instance (Windows)
_mutex = None


def already_running():
    """True if another copy is running (and bring its window forward). Only implemented on Windows."""
    global _mutex
    if sys.platform != "win32":
        return False
    import ctypes
    from ctypes import wintypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateMutexW.restype = wintypes.HANDLE
    k32.CreateMutexW.argtypes = [wintypes.LPVOID, wintypes.BOOL, wintypes.LPCWSTR]
    _mutex = k32.CreateMutexW(None, False, MUTEX_NAME)
    if ctypes.get_last_error() != 183:          # ERROR_ALREADY_EXISTS
        return False
    u32 = ctypes.WinDLL("user32")
    hwnd = u32.FindWindowW(None, APP_NAME)
    if hwnd:
        u32.ShowWindow(hwnd, 9)                 # SW_RESTORE
        u32.SetForegroundWindow(hwnd)
    return True


def message_box(text, title=APP_NAME):
    if sys.platform == "win32":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, text, title, 0x10)   # MB_ICONERROR
    else:
        print(f"{title}: {text}", file=sys.stderr)


# --------------------------------------------------------------------------- window state
STATE_FILE = os.path.join(HOME, "window.json")


def load_window_state():
    try:
        with open(STATE_FILE, encoding="utf-8") as f:
            st = json.load(f)
        return {k: int(st[k]) for k in ("width", "height", "x", "y") if k in st}
    except Exception:
        return {}


def save_window_state(window):
    try:
        st = {"width": window.width, "height": window.height, "x": window.x, "y": window.y}
        if st["width"] >= 600 and st["height"] >= 400 and st["x"] > -10000:   # skip minimised/odd values
            with open(STATE_FILE, "w", encoding="utf-8") as f:
                json.dump(st, f)
    except Exception:
        pass


# --------------------------------------------------------------------------- server
def start_server():
    # These must be set before server.py is imported: it reads them at import time.
    os.environ["TUBE_HOME"] = HOME
    os.environ["TUBE_DESKTOP"] = "1"
    import server                                # noqa: E402  (bundled next to this file)

    try:
        httpd = server.make_server("127.0.0.1", PREFERRED_PORT)
    except OSError:                              # port taken by something else: use any free one
        httpd = server.make_server("127.0.0.1", 0)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, name="tube-http", daemon=True).start()
    for _ in range(100):                         # wait until it answers (normally instant)
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                break
        except OSError:
            time.sleep(0.05)
    print(f"server on http://127.0.0.1:{port}  data in {HOME}", flush=True)
    return server, httpd, port


# --------------------------------------------------------------------------- main
def main():
    setup_logging()
    if "--server-only" in sys.argv:              # troubleshooting: run just the local server, no window
        _srv, httpd, port = start_server()
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            httpd.shutdown()
        return 0
    if already_running():
        return 0

    try:
        import webview
    except ImportError:
        message_box("pywebview is missing. Install it with:  pip install pywebview")
        return 1

    try:
        srv, httpd, port = start_server()
    except Exception as e:                       # pragma: no cover - shown to the user
        message_box(f"Couldn't start {APP_NAME}:\n\n{e}")
        raise

    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True

    # WebView2 tuning: GPU rasterisation (the UI is glass + WebGL and CPU raster is what makes it stutter), the discrete
    # GPU on hybrid laptops, and video autoplay without a click. This variable replaces pywebview's own arguments, so
    # its overscroll flag is repeated. TUBE_SAFE_GPU=1 keeps only the essentials.
    if sys.platform == "win32" and not os.environ.get("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"):
        args = ["--disable-features=ElasticOverscroll", "--autoplay-policy=no-user-gesture-required"]
        if not os.environ.get("TUBE_SAFE_GPU"):
            args += ["--enable-gpu-rasterization", "--enable-zero-copy", "--ignore-gpu-blocklist",
                     "--force_high_performance_gpu", "--enable-features=CanvasOopRasterization"]
        os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = " ".join(args)

    geo = load_window_state()
    window = webview.create_window(
        APP_NAME, f"http://127.0.0.1:{port}/",
        width=geo.get("width", 1360), height=geo.get("height", 860), x=geo.get("x"), y=geo.get("y"),
        min_size=(820, 580), background_color=BG, text_select=True,
    )
    window.events.closing += lambda: save_window_state(window)

    # Settings > "Change…" and Downloads > "Change" use a real folder dialog.
    def pick_folder(initial=""):
        try:
            dialog = getattr(webview, "FileDialog", None)
            kind = dialog.FOLDER if dialog else webview.FOLDER_DIALOG
            res = window.create_file_dialog(kind, directory=initial or "")
        except Exception as e:
            print("folder dialog failed:", e, flush=True)
            return None
        if not res:
            return None
        return res[0] if isinstance(res, (list, tuple)) else res

    srv.PICK_FOLDER = pick_folder

    # The player's fullscreen button: WebView2 only fills its own control on element fullscreen, so the player asks
    # for a real borderless fullscreen window instead.
    fs_state = {"on": False}

    def set_fullscreen(on):
        if on != fs_state["on"]:
            fs_state["on"] = on
            window.toggle_fullscreen()

    srv.SET_FULLSCREEN = set_fullscreen

    start_kwargs = dict(
        debug=DEBUG,
        private_mode=False,                                  # keep the player's cookies-free settings between runs
        storage_path=os.path.join(HOME, "webview"),
    )
    if sys.platform == "win32":
        start_kwargs["gui"] = "edgechromium"
    try:
        webview.start(**start_kwargs)
    except Exception as e:
        msg = str(e)
        if sys.platform == "win32" and ("WebView2" in msg or "edgechromium" in msg.lower()):
            message_box("Microsoft Edge WebView2 Runtime is required.\n\n"
                        "Get it from https://developer.microsoft.com/microsoft-edge/webview2/ and start Tube again.")
        else:
            message_box(f"{APP_NAME} closed unexpectedly:\n\n{msg}")
        raise
    finally:
        httpd.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main())
