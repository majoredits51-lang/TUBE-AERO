# Tube

A desktop YouTube client with the same glass look as Instants: browse, search, watch, follow channels and download, with
no account and no ads injected. Everything is stored locally.

**Personal use only.** Tube reads YouTube's public web data the way a browser does, and downloads with yt-dlp.
That's against YouTube's Terms of Service, so only download what you're allowed to: your own uploads, Creative Commons
videos, or content you have permission for. Playback uses Tube's own player on the HLS streams that yt-dlp finds,
not YouTube's embedded player, so nothing from YouTube's player runs, including the ads it would insert.

## Features

- **Home:** one mixed, endless feed like YouTube's. It is steered by what you watched (related videos), with
  popular videos across topics, new uploads from your subscriptions sprinkled in, and a Shorts shelf on every page.
  Topic chips (Music, Gaming, News…) filter it.
- **Shorts viewer** (`/shorts`, or click any Short):
  - vertical, full-height, one Short at a time;
  - scroll, swipe, `↑`/`↓` or the side arrows move to the next one, and YouTube's own Shorts sequence keeps the
    queue going;
  - side column with likes, comments panel (`c`), share, download, save, and "open as a normal video";
  - ⋮ menu (top right of the Short): Description (opens beside the Short like comments), Captions, Audio track
    (dubbed languages, original first), Quality (Auto or a fixed resolution) and Playback speed. Your choices carry
    on to the next Shorts; the audio language is shared with the main player;
  - space to pause, `m` to mute (remembered);
  - fast: the next few Shorts are resolved in the background while you watch, so a swipe starts in about half a
    second; no loading spinner, the thumbnail simply turns into the video.
- **Playables** (`/playables`): YouTube's HTML5 games catalog (Popular, All/New, A–Z / Z–A / Latest / Oldest,
  endless scrolling). Each game runs inside Tube with sound toggle, restart, full screen and your best score.
  Saves stay on your computer. See "How Playables work" below.
- **Search:**
  - live suggestions and recent searches;
  - filters for type, upload date, duration and sort order;
  - infinite scrolling;
  - paste any YouTube link (video, Short, playlist, channel, `@handle`) to open it directly.
- **Watch page:**
  - Tube's own player (`static/player.js` + hls.js): it streams HLS up to 1080p (H.264) or 4K (VP9) and lives too.
    - Controls: seek-bar thumbnails, chapters, subtitles (manual and auto-generated), quality / speed / format menu,
      stats for nerds, theater mode, full screen and picture-in-picture.
    - ⚙ menu order: Quality, **Audio track**, Subtitles, Speed, Format. Audio track is always there; for videos
      with one language it says so.
    - Audio language button for videos with dubbed tracks (original first). The language you pick is remembered, and
      later videos with that dub start in it. Picking "original" returns to each video's own language.
    - Subtitles remember your language. Auto-translated tracks are listed last and never chosen automatically,
      because YouTube rate-limits machine translation and often refuses it (HTTP 429).
    - Keyboard: `k`/space, `j`/`l`, arrows, `0`–`9`, `f`, `m`, `c`, `t`, `i`, `<` `>`, `Shift+N`.
    - Live streams can be rewound, with a "LIVE" button to jump back to the edge.
    - Resumes where you left off.
  - description with clickable timestamps and links;
  - likes, comments (Top/Newest, replies) and related videos;
  - Up next chips (All / From <channel> / Shorts) and a Shorts shelf, like YouTube;
  - subtitles keep the uploader's *italics*/bold and never show raw tags like `<i>`;
  - autoplay and a playlist/Mix queue with shuffle;
  - share links with a timestamp;
  - a mini player that keeps playing while you browse.
- **Channels:** banner, Videos/Shorts/Live/Playlists tabs, and Latest/Popular/Oldest sorting.
- **Playlists:** play all, shuffle, or **Download** the whole list (video or audio) into a folder named after the
  playlist.
- **Subscriptions without an account:**
  - a feed of the newest uploads (videos and Shorts);
  - imports Google Takeout `subscriptions.csv`;
  - library export/import as JSON.
- **History** (grouped by day, searchable) and **Saved** videos.
- **Downloads:**
  - the menu lists only the resolutions that video really has, with estimated file sizes (a vertical Short's 1080x1920
    counts as 1080p); playlists and bulk downloads offer the qualities their videos have, each video taking that or
    the closest it has. Audio as M4A, MP3 or Opus;
  - progress, speed and ETA, with cancel/retry;
  - open the file or show it in its folder;
  - bulk download a playlist or your saved videos;
  - one-click ffmpeg install and yt-dlp self-update.
- Dark and light themes, and the NeonGlyphs background (it rests while a video plays).

## Run from source

```
pip install "yt-dlp[default]" pywebview
python desktop.py          # native window
python server.py           # or just the server: http://localhost:8001
```

yt-dlp needs a JavaScript runtime for full YouTube support. Put QuickJS-NG (`qjs` / `qjs.exe`) in `bin/`, or install
Deno. `build.bat` downloads QuickJS automatically.

## Build the Windows app

Run `build.bat`. This gives you `dist\Tube\Tube.exe` and `dist\installer\Tube-Setup-1.0.0.exe`. See
[packaging/README.md](packaging/README.md).

## How it works

```
desktop.py   pywebview window → starts server.py on 127.0.0.1:47821
server.py    small stdlib HTTP server: the UI + a JSON API (/api/...)
yt.py        YouTube's InnerTube web API (the same JSON endpoints youtube.com uses): search, next (video page,
             related, comments), browse (channels, playlists), resolve_url, plus search suggestions and channel RSS
dl.py        download queue on top of yt-dlp (+ QuickJS for YouTube's JS challenges, ffmpeg for merging/MP3)
play.py      own player backend: stream resolve (+ background prefetch of upcoming Shorts), HLS proxy, captions
games.py     Playables: serves the games on their own port (app port + 1) with a local ytgame SDK
static/      single-page app (vanilla JS, no build step)
```

No API key is needed. The app talks to YouTube directly from your computer. If YouTube changes its page format, update
yt-dlp from Downloads → Tools (that fixes downloads). Browsing is handled by `yt.py`.

## How playback works

1. `GET /api/play?v=ID` runs yt-dlp with only YouTube's `visionos` client (about 1 s, no JavaScript challenge needed).
   It returns the HLS master playlist plus subtitles, chapters and storyboards, and is cached until the URLs expire.
2. `GET /api/hls/master?v=ID&codec=avc|vp9` returns that master, filtered to one codec ladder. Every URI is rewritten to
   go through the local server, because googlevideo.com doesn't send CORS headers for this origin.
3. `GET /api/hls/pl?u=…` serves the media playlists. VOD playlists are cached; live ones never are. Segment URLs are
   shortened to a shared prefix id, which takes a one-hour live DVR playlist from 1.1 MB to 75 KB.
4. `GET /api/hls/seg?…` streams segments over pooled keep-alive HTTPS connections. Only `*.googlevideo.com` is allowed.
5. `GET /api/subs?v=ID&l=LANG&k=manual|auto` serves captions converted to WebVTT.

If a stream URL expires (after a few hours paused), the player resolves it again and resumes from the same spot. Videos
with no HLS stream fall back to `/api/stream`, a single 360p file.

## How Playables work

YouTube lists the games through InnerTube (`browse FEmini_app_destination` for the catalog, `FEmini_app_container`
for one game). Each game is a static web app on `https://<n>.playables.usercontent.goog/`, but those pages only allow
youtube.com to frame them, and they wait for YouTube's Playables SDK (`ytgame`) to answer before they start.

`games.py` serves each game from a second local port (a separate origin, so game code can't reach Tube's API or
storage) and swaps the SDK script for a small local stand-in: `firstFrameReady`/`gameReady` reveal the game,
`loadData`/`saveData` use the game's own local storage, sound off really mutes (it suspends the game's audio), pause
and resume follow the window, ads finish immediately, and `sendScore` feeds the best-score badge.
