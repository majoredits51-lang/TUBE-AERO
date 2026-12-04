# Building Tube for Windows

```
build.bat              full build: app folder + installer
build.bat noinstaller  app folder only
```

What it does:

1. Creates `.venv-build\` with **pywebview**, **PyInstaller** and **yt-dlp[default]**, using pinned versions from
   `requirements-build.txt`. It needs Python 3.10–3.13 from python.org, because pythonnet doesn't support 3.14 yet.
2. Downloads **QuickJS-NG v0.18.0** (`bin\qjs.exe`, about 2 MB). yt-dlp needs a JavaScript runtime to solve YouTube's
   player challenges. Without one, most formats disappear.
3. PyInstaller builds `packaging\tube.spec` into `dist\Tube\`, and **`dist\Tube\Tube.exe`** is the app. Always run the
   exe inside that folder, because it needs `_internal\` next to it.
4. Inno Setup 6 builds `packaging\tube.iss` into **`dist\installer\Tube-Setup-1.0.0.exe`**. The installer is per-user by default
   (no admin prompt) and installs WebView2 only if it's missing.

Size: about 90 MB unpacked, about 30 MB as an installer.

## What's bundled, and what isn't

| Bundled | Not bundled |
|---|---|
| Python, pywebview, yt-dlp + yt-dlp-ejs, QuickJS-NG, the UI | **ffmpeg** (about 100 MB): installed on request from *Downloads → Tools → Install ffmpeg* into `%LOCALAPPDATA%\Tube\bin` |

Without ffmpeg, downloads still work, with these limits:
- video is a single file, usually 360p MP4;
- audio is M4A or Opus;
- MP3 and HD video need ffmpeg.

If ffmpeg is already on `PATH`, Tube uses it.

**yt-dlp updates:** *Downloads → Tools → Check for update* fetches the latest release into
`%LOCALAPPDATA%\Tube\bin\yt-dlp.zip`, and the app prefers it over the bundled copy on the next start. Use this when
downloads suddenly break after a YouTube change. You don't have to rebuild.

## Versioning

Bump the version in three places:
- `APP_VERSION` in `desktop.py`;
- `MyAppVersion` in `tube.iss`;
- `version_info.txt`.

**Never change the `AppId`** in `tube.iss`, because upgrades and the uninstaller depend on it.

## Where things live (per user)

```
%LOCALAPPDATA%\Tube\data\state.json       subscriptions, saved, history, settings, recent searches
%LOCALAPPDATA%\Tube\data\downloads.json   download list
%LOCALAPPDATA%\Tube\bin\                  ffmpeg.exe / ffprobe.exe / yt-dlp.zip once installed or updated
%LOCALAPPDATA%\Tube\logs\tube.log         log file (the .exe has no console)
%LOCALAPPDATA%\Tube\webview\              WebView2 profile
Downloads\Tube\                           downloaded files (change in Settings)
```

## Troubleshooting

- **Laggy window:** first check *Settings → Frosted glass* is off. It's off by default, because a full-window blur is
  recomputed on every frame. Turning off *Animated background* helps too. The background already runs at 30 fps and low
  resolution, and stops completely while a video plays, while you scroll, and when the window isn't focused.
  `TUBE_SAFE_GPU=1` skips the WebView2 GPU flags if a driver misbehaves (blank window).
- **A video shows "Playback stopped" or won't load:** press *Try again*, which resolves fresh stream URLs. If it keeps
  happening, update yt-dlp from Downloads → Tools, since the player uses the same yt-dlp.
- **Choppy 4K:** *Settings (gear) → Format → H.264*. It is decoded in hardware on every GPU; VP9 at 1440p and above may
  not be.
- **Downloads fail with a "Sign in to confirm" or "format not available" message:** update yt-dlp from Downloads →
  Tools first.
- `Tube.exe --server-only` runs only the local server on http://127.0.0.1:47821, so you can open it in a normal browser.
- `Tube.exe --debug` opens the WebView2 developer tools.
