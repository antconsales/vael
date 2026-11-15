# Deploy

What runs VAEL in production, on a single Linux machine (tested on Debian 13 in an LXC container, Intel integrated GPU).

| File | What it does |
|---|---|
| `vael.service` | The world: the simulation server on `127.0.0.1:8080` |
| `vael-stream@.service`, `stream.sh` | One stream per view (`landscape`, `portrait`): a headless sway compositor, Chromium, `wf-recorder` encoding on the GPU (VAAPI), `ffmpeg` copying to the RTMP targets |
| `vael-library.service`, `.timer` | Rebuilds the static library site from the world's data every hour |
| `vael-publish.service`, `publish-site.sh` | Publishes the library to Cloudflare Pages, at most every two hours |
| `vael-clips.service` | Cuts short vertical clips of notable moments from the stream buffer |
| `vael-narrator.service` | Optional on-screen narration of events |
| `set-stream-keys.sh` | Stores the RTMP keys on the server without ever printing them |
| `update.sh`, `install.sh` | Install an update, or go back to the previous version |

Stream keys live in `/etc/vael/stream.env` (mode 600). Nothing goes on air unless `GO_LIVE=1` is set there.

Packages needed for streaming: `chromium`, `sway`, `wf-recorder`, `ffmpeg`, `pulseaudio`.

The comments inside the scripts are in Italian.
