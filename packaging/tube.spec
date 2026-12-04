# -*- mode: python ; coding: utf-8 -*-
# PyInstaller spec for the Tube desktop app.   Build:  pyinstaller --noconfirm --clean packaging/tube.spec
# Produces a one-folder app in dist/Tube/ (fast start-up, no temp extraction, fewer antivirus false alarms);
# packaging/tube.iss turns that folder into a single Setup.exe.
import os
import sys
from PyInstaller.utils.hooks import collect_all, collect_submodules

ROOT = os.path.abspath(os.path.join(SPECPATH, ".."))
APP = "Tube"
EXE_SUFFIX = ".exe" if sys.platform == "win32" else ""

datas, binaries, hidden = [], [], ["server", "yt", "dl", "play", "games"]

# the web UI
for dirpath, _dirs, files in os.walk(os.path.join(ROOT, "static")):
    for f in files:
        datas.append((os.path.join(dirpath, f), os.path.relpath(dirpath, ROOT)))

# yt-dlp: all extractors/postprocessors are imported lazily, so collect everything explicitly.
# yt_dlp_ejs ships the JavaScript that solves YouTube's player challenges (run by QuickJS below).
# (yt-dlp also ships its own PyInstaller hook, which adds its optional dependencies as hidden imports.)
for pkg in ("yt_dlp", "yt_dlp_ejs", "certifi"):
    try:
        d, b, h = collect_all(pkg)
        datas += d; binaries += b; hidden += h
    except Exception as e:                      # optional extras that aren't installed are fine
        print(f"[tube.spec] skipping {pkg}: {e}")

# yt-dlp's version as a plain file, so the app can show it without importing yt-dlp at start-up (that takes seconds).
import yt_dlp.version as _ytv
_vf = os.path.join(workpath, "ytdlp_version.txt")
os.makedirs(workpath, exist_ok=True)
with open(_vf, "w", encoding="utf-8") as fh:
    fh.write(_ytv.__version__)
datas.append((_vf, "."))

hidden = [h for h in hidden if "__pyinstaller" not in h]   # yt-dlp's own build hook, not a runtime module

# QuickJS-NG (about 2 MB): the JavaScript runtime yt-dlp needs for full YouTube format support.
# build.bat downloads it to bin/qjs.exe; dl.py finds it in <app>/_internal/bin/.
qjs = os.path.join(ROOT, "bin", "qjs" + EXE_SUFFIX)
if os.path.isfile(qjs):
    binaries.append((qjs, "bin"))
else:
    print("[tube.spec] WARNING: bin/qjs not found - downloads will have fewer formats (run build.bat)")

a = Analysis(
    [os.path.join(ROOT, "desktop.py")],
    pathex=[ROOT],
    binaries=binaries,
    datas=datas,
    hiddenimports=hidden,
    hookspath=[],
    runtime_hooks=[],
    excludes=["tkinter", "unittest", "pydoc_data", "lib2to3", "test", "PyQt5", "PyQt6", "PySide2", "PySide6",
              "gi", "cefpython3", "numpy", "tornado", "markupsafe", "jinja2", "PIL", "playwright", "greenlet",
              "IPython", "yt_dlp.__pyinstaller", "Cryptodome.SelfTest", "websockets.trio", "secretstorage", "xattr", "curl_cffi"],
    noarchive=False,
    optimize=0,                     # yt-dlp reads docstrings/asserts in a few places; keep them
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name=APP,
    icon=os.path.join(SPECPATH, "tube.ico"),
    version=os.path.join(SPECPATH, "version_info.txt") if sys.platform == "win32" else None,
    console=False,                  # windowed app: no black console window
    disable_windowed_traceback=False,
    debug=False,
    strip=False,
    upx=False,                      # UPX-packed exes trigger antivirus false positives
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name=APP,
)
