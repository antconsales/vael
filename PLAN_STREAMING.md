# Piano: Streaming Server-Side VAEL

## Obiettivo
Spostare il rendering della simulazione VAEL sul server e generare un video stream che può essere:
1. Visualizzato via web (HLS)
2. Trasmesso su Twitch/YouTube/TikTok (RTMP)

## Architettura

```
┌─────────────────────────────────────────────────────────────────┐
│                         SERVER                                   │
│                                                                  │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────────┐ │
│  │ simulation.ts│────▶│ServerRenderer│────▶│   FFmpeg         │ │
│  │ (tick loop)  │     │(node-canvas) │     │(video encoder)   │ │
│  └──────────────┘     └──────────────┘     └────────┬─────────┘ │
│                                                      │           │
│                            ┌─────────────────────────┼───────┐   │
│                            │                         │       │   │
│                            ▼                         ▼       │   │
│                     ┌──────────────┐         ┌───────────┐   │   │
│                     │ HLS Segments │         │   RTMP    │   │   │
│                     │ /live/*.ts   │         │  Output   │   │   │
│                     └──────────────┘         └───────────┘   │   │
└─────────────────────────────────────────────────────────────────┘
                            │                         │
                            ▼                         ▼
                     ┌──────────────┐         ┌───────────────┐
                     │  Web Player  │         │ Twitch/YouTube│
                     │  (hls.js)    │         │   Ingest      │
                     └──────────────┘         └───────────────┘
```

## File da Creare

### 1. `src/lib/streaming/ServerRenderer.ts`
Rendering server-side con node-canvas:
- Replica la logica di WorldCanvas.tsx
- Genera frame come Buffer PNG/raw RGBA
- Target: 30 FPS, risoluzione 1280x720 (o 1920x1080)

### 2. `src/lib/streaming/VideoEncoder.ts`
Gestione FFmpeg:
- Spawn processo FFmpeg
- Input: frame raw da stdin
- Output HLS: genera .m3u8 + .ts segments
- Output RTMP: stream a Twitch/YouTube

### 3. `src/lib/streaming/StreamManager.ts`
Orchestrazione:
- Integra ServerRenderer + VideoEncoder
- Subscribe a simulation updates
- Gestisce start/stop stream
- Configurazione qualità/bitrate

### 4. `src/app/api/live/route.ts`
API endpoint per controllo stream:
- GET: stato corrente (running, viewers, etc.)
- POST: start/stop stream

### 5. `src/app/api/live/playlist/route.ts`
Serve HLS playlist (.m3u8)

### 6. `src/app/api/live/segment/[id]/route.ts`
Serve video segments (.ts)

### 7. `src/app/live/page.tsx`
Pagina frontend con video player HLS

## Dipendenze da Installare

```bash
npm install canvas fluent-ffmpeg hls.js
npm install -D @types/fluent-ffmpeg
```

Nota: `canvas` (node-canvas) richiede build tools nativi:
- macOS: `brew install pkg-config cairo pango libpng jpeg giflib librsvg`
- Ubuntu: `apt-get install libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev`

## Configurazione FFmpeg

HLS output:
```bash
ffmpeg -f rawvideo -pix_fmt rgba -s 1280x720 -r 30 -i pipe:0 \
  -c:v libx264 -preset ultrafast -tune zerolatency \
  -f hls -hls_time 2 -hls_list_size 5 -hls_flags delete_segments \
  output/live.m3u8
```

RTMP output (Twitch):
```bash
ffmpeg -f rawvideo -pix_fmt rgba -s 1280x720 -r 30 -i pipe:0 \
  -c:v libx264 -preset veryfast -b:v 4500k \
  -f flv rtmp://live.twitch.tv/app/{STREAM_KEY}
```

## Fasi Implementazione

### Fase 1: Rendering Server-Side
1. Installare `canvas`
2. Creare `ServerRenderer.ts` con rendering base
3. Testare generazione singoli frame

### Fase 2: Video Encoding
1. Creare `VideoEncoder.ts` con FFmpeg
2. Implementare output HLS
3. Creare cartella `public/live/` per segments

### Fase 3: API & Frontend
1. Creare API routes per HLS
2. Creare pagina `/live` con hls.js player
3. Aggiungere controlli start/stop

### Fase 4: RTMP (Futuro)
1. Aggiungere configurazione stream key
2. Implementare dual output (HLS + RTMP)
3. UI per configurazione destinazione

## Considerazioni Performance

- **FPS**: 30 FPS target, può scendere a 24 se CPU è un problema
- **Risoluzione**: 720p default, 1080p opzionale
- **Bitrate HLS**: 2500-4500 kbps
- **Segment duration**: 2 secondi per bassa latenza
- **Buffer**: Mantenere 3-5 segments

## Note

Il rendering server-side NON interferisce con la simulazione:
- `simulation.ts` continua a girare normalmente
- `ServerRenderer` si iscrive agli updates come un client
- Se nessuno guarda lo stream, il rendering può essere fermato

La simulazione resta sempre attiva, lo stream è solo una "visualizzazione"
aggiuntiva che può essere accesa/spenta indipendentemente.
