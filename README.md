# VAEL

A small artificial world that lives 24/7. Its creatures inherit a body (eyes, legs, fins, antennae, glowing spots, a voice) and a small neural brain. They eat, sleep, breed, mutate and form species; they carry stones and twigs, build nests without meaning to, crack fruits together, flee the night Shades, share food and sing. Built for live streaming (landscape and vertical) and for research on open-ended evolution.

**It is running right now.** The world started on 14 November 2026 and has not stopped since.

- Watch it live: [YouTube](https://www.youtube.com/@VAEL_WORLD) · [Twitch](https://www.twitch.tv/vael_world) · [Kick](https://kick.com/vael-world)
- The library, rebuilt from the world's data every hour (species, fossils, calls, climate, charts, raw data): https://vael-5dv.pages.dev
- How it works, in plain words: https://vael-5dv.pages.dev/how

VAEL is an indie project by one person. It runs day and night on a second-hand HP office PC at home.

> This branch (`v2`) is the version that is on air. The first version stays on `master`. The code comments are mostly in Italian; everything the public sees is in English.

## Running it

Requires Node 20 or newer. No native dependencies.

```bash
npm install
npm run dev          # builds the client and starts the server on :8080
```

- Landscape view: `http://localhost:8080/?view=landscape`
- Vertical view (TikTok, Shorts): `http://localhost:8080/?view=portrait`
- Useful parameters: `audio=1` (start audio without a click, for capture), `hud=0`, `debug=1`, `scale=2.1`, `reload=6` (renderer reloads itself every 6 hours)

Production: `npm run build && npm start`. Environment: `PORT`, `HOST`, `VAEL_SEED`, `VAEL_DATA` (default `data/`), `VAEL_ADMIN_TOKEN` (enables interventions and the control room), `VAEL_INTERVENTIONS_PER_HOUR` (default 30), `VAEL_MAX_RSS_MB` (default 1500), `VAEL_MAX_CLIENTS` (default 16).

## Audience interventions

A light comes down from the sky somewhere in the world: `food_rain` brings food, `light` is only light (the control condition). The creatures don't know what it is: they may learn during their life that the light is worth something, or not.

```bash
curl -X POST http://localhost:8080/api/intervene -H "Authorization: Bearer $VAEL_ADMIN_TOKEN" -d '{"kind":"food_rain","by":"name","x":900,"y":600}'
```

`x`/`y` are optional (without them the light falls near a random creature). Interventions are applied between ticks and logged to `data/interventions.jsonl` with their tick: seed plus log replays the same history.

## Library and control room

- `npm run library` builds the static library site from the data (`VAEL_DATA`, output in `VAEL_LIBRARY_OUT`); `npm run library:serve` serves it on 127.0.0.1:8081. In production it rebuilds every hour (`deploy/vael-library.timer`).
- `/admin.html` on the simulation server: private control room (token `VAEL_ADMIN_TOKEN`, private networks only).
- Going live: `deploy/README.md`.

## Layout

| Path | What it does |
|---|---|
| `src/sim/` | Deterministic simulation: seeded RNG, genome, body, brain, world, species, metrics |
| `src/sim/map.ts` | Maps: painted panels side by side, water and rock outlines traced from the painting, occluders, food zones |
| `src/sim/terrain.ts` | Terrain grid (land, water, rock) rasterised from the outlines |
| `src/server/` | Fixed-tick loop, WebSocket to renderers, saves and rotating backups, rotating logs, control-room API |
| `src/client/` | Canvas2D sprite renderer, director camera, harmonic audio |
| `src/library/` | Library: incremental archive, static site generator, hardened static server |
| `src/library-web/`, `src/admin/` | Browser code for the library and the control room |
| `src/shared/` | Server → client protocol, note glyphs |
| `scripts/soak.ts` | Fast headless run: `npx tsx scripts/soak.ts <seed> <minutes> [interventions/hour]` |
| `scripts/monitor.ts` | Connects to a live server and checks physical coherence (inside rocks, water flags, jumps, stuck creatures) |
| `scripts/leak.ts` | Accelerated memory test over many simulated hours: `node --expose-gc --import tsx scripts/leak.ts <seed> <hours>` |
| `deploy/` | systemd units, streaming script, setup guide |

## Principles

- **Determinism:** same seed, same history. The simulation only uses its own RNG; metrics never consume it. Saving and resuming does not change the future (covered by tests).
- **A real body:** the brain doesn't move the creature, it pushes it. Mass, inertia, different drag on land and in water, solid rocks and hills. Legs push on land, fins in water; three whiskers, a sense of water ahead and proprioception let them learn to master it.
- **The world is the painting:** water and rocks are the painting's own outlines; rocks are redrawn in front of whoever walks behind them, like the wings of a diorama stage.
- **A moving ecology:** food zones bloom and fade in rotation and food withers: those who stay put die, those who explore thrive.
- **Nothing is free:** every gene and every action has an energy cost, so selection has something to choose.
- **Signals have no programmed meaning:** if a language emerges, we measure it (mutual information between calls and food, Shades, fruits; dialects by region).
- **Three scales of adaptation:** evolution (inherited brain weights), learning within a life (what each heard note and the sky light are worth), and culture (the favourite call is inherited and copied from neighbours).
- **What you see is true:** emotions, words, nests shown on screen are read from the real state, never invented.

## Research data

- `data/metrics.jsonl`: every 30 s of world time: population, species, mean genes, diversity, highest generation, meaning of calls (`signalMI`, `alarmMI`, `inviteMI`), calls in use and entropy, dialects (`dialectMI`), learning, nests, bites, gifts, fruits, catches, per-note lexicon
- `data/events.jsonl`: births, deaths, new species, extinctions, nests, fruits, Shade attacks, gifts
- `data/interventions.jsonl`: interventions received, with tick
- `data/world.json` and `data/backups/`: full state (automatic resume, restore from backup)

## Verified

- `npm test` (87 tests): determinism (also with interventions), save and resume (also at night with Shades and objects about), genome bounds, ecosystem, learning, objects/fruits/Shades stay bounded, nobody walks through rocks, library archive idempotent and bounded, library server never leaves its folder
- 48 simulated hours: heap flat at about 10 MB
- On an HP EliteDesk 800 G2 (i7-6700T) with about 900 creatures: 25 ms per simulation tick out of a 66 ms budget; 1080p at a locked 30 fps, rendered and encoded on the integrated GPU (headless sway, `wf-recorder`, VAAPI)
- Before any update goes live, the real world save is replayed with the old and the new code; the update is refused if the two histories differ (`scripts/hotfix-check.sh`)

## License

Business Source License 1.1, see `LICENSE`.
