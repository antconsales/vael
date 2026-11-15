#!/usr/bin/env bash
# VAEL - un'uscita di stream: schermo virtuale + Chromium + ffmpeg (Quick Sync/VAAPI) verso più RTMP.
# Uso: stream.sh landscape|portrait   (chiamato da vael-stream@.service)
# Chiavi RTMP in /etc/vael/stream.env (permessi 600): YT_KEY, TWITCH_KEY, KICK_URL, KICK_KEY, TIKTOK_URL, TIKTOK_KEY
# Supervisore: Xvfb, Chromium e ffmpeg girano in parallelo; se uno muore, o se il renderer smette
# di mandare il battito al server mentre il mondo è vivo, lo script esce e systemd riavvia tutto.
set -euo pipefail

VIEW="${1:-landscape}"
# risoluzione: Chromium disegna in software, quindi 720p di default (VAEL_STREAM_SCALE=1080 per il Full HD)
if [ "${VAEL_STREAM_SCALE:-720}" = 1080 ]; then S1=1920; S2=1080; else S1=1280; S2=720; fi
if [ "$VIEW" = portrait ]; then W=$S2; H=$S1; DISP=:98; SINK=vael_portrait
else W=$S1; H=$S2; DISP=:99; SINK=vael_landscape; fi
FPS=30
URL="http://127.0.0.1:8080/?view=$VIEW&hud=1&audio=1&reload=6&beat=1${VAEL_STREAM_RES:+&res=$VAEL_STREAM_RES}"
# VAEL_STREAM_RES (14/11): risoluzione interna del disegno, per esempio 0.6 con il 1080p (a piena risoluzione 15-19 fps)
PROFILE="/var/lib/vael-stream/chrome-$VIEW"

cleanup() { kill $(jobs -p) 2>/dev/null || true; }
trap cleanup EXIT

# VAEL_STREAM_BACKEND=wayland (14/11): schermo sway senza monitor sulla GPU + wf-recorder. L'immagine resta sulla GPU
# dal disegno alla codifica. Con Xvfb ogni fotogramma tornava sulla CPU due volte (Chromium -> X -> ffmpeg -> GPU) e
# il costo cresceva con i pixel: 17-25 fps a 720p, 15-19 a 1080p. Con sway, misurati sull'HP: 56 fps a 720p, 47 a 1080p.
BACKEND="${VAEL_STREAM_BACKEND:-x11}"

# 1) schermo virtuale e uscita audio dedicata (nessun dispositivo fisico)
if [ "$BACKEND" = wayland ]; then
  export XDG_RUNTIME_DIR="/var/lib/vael-stream/xdg-$VIEW"
  rm -rf "$XDG_RUNTIME_DIR"; mkdir -p "$XDG_RUNTIME_DIR"; chmod 700 "$XDG_RUNTIME_DIR"
  export WLR_BACKENDS=headless WLR_RENDERER=gles2 WLR_LIBINPUT_NO_DEVICES=1 LIBSEAT_BACKEND=noop
  export WLR_RENDER_DRM_DEVICE=/dev/dri/renderD128
  # schermo a 30 Hz come lo stream: a 60 il renderer oscillava tra 33 e 56 e il ricampionamento a 30 dava scatti
  SWAYCONF="/var/lib/vael-stream/sway-$VIEW.conf"
  printf 'output HEADLESS-1 mode %sx%s@30Hz position 0 0\ndefault_border none\ndefault_floating_border none\nfocus_follows_mouse no\nseat * hide_cursor 1\n' "$W" "$H" > "$SWAYCONF"
  sway -c "$SWAYCONF" > "/var/lib/vael-stream/sway-$VIEW.log" 2>&1 &
  XPID=$!
  for i in $(seq 1 20); do ls "$XDG_RUNTIME_DIR"/wayland-* >/dev/null 2>&1 && break; sleep 0.5; done
  export WAYLAND_DISPLAY=$(basename "$(ls "$XDG_RUNTIME_DIR"/wayland-* | grep -v lock | head -1)")
else
  Xvfb "$DISP" -screen 0 "${W}x${H}x24" -nolisten tcp &
  XPID=$!
fi
sleep 1
# audio: un pulseaudio per istanza, senza spegnersi da solo. PrivateTmp non bastava (14/11: le due viste
# finivano sullo stesso pulseaudio e l'orizzontale non trovava il suo sink): ogni vista ha la sua cartella.
export PULSE_RUNTIME_PATH="/var/lib/vael-stream/pulse-$VIEW"
mkdir -p "$PULSE_RUNTIME_PATH" && chmod 700 "$PULSE_RUNTIME_PATH"
pulseaudio --start --exit-idle-time=-1 --disallow-exit 2>/dev/null || true
for i in 1 2 3 4 5; do pactl info >/dev/null 2>&1 && break; sleep 1; done
pactl load-module module-null-sink sink_name="$SINK" sink_properties=device.description="$SINK" >/dev/null 2>&1 || true

# 2) renderer: kiosk, niente barre, niente prompt. Disegno sulla GPU Intel via ANGLE/Vulkan (driver ANV su
#    renderD128): su Xvfb il GL passa da llvmpipe e SwiftShader è software, e lì si facevano 2-3 fps reali.
#    Con Vulkan 30-40 fps (misurati sull'HP il 9/11/2026); l'X virtuale riceve solo l'immagine finita.
if [ "$BACKEND" = wayland ]; then
  # su Wayland Chromium presenta direttamente sulla GPU (Vulkan non va con ozone wayland: si usa il GL)
  PULSE_SINK="$SINK" chromium \
    --user-data-dir="$PROFILE" --ozone-platform=wayland --kiosk --no-first-run --no-default-browser-check \
    --disable-infobars --disable-session-crashed-bubble --disable-features=Translate \
    --autoplay-policy=no-user-gesture-required \
    --enable-gpu-rasterization --ignore-gpu-blocklist \
    "$URL" > "/var/lib/vael-stream/chrome-$VIEW.log" 2>&1 &
else
  DISPLAY="$DISP" PULSE_SINK="$SINK" chromium \
    --user-data-dir="$PROFILE" --kiosk --no-first-run --no-default-browser-check \
    --disable-infobars --disable-session-crashed-bubble --disable-features=Translate \
    --autoplay-policy=no-user-gesture-required --window-position=0,0 --window-size="$W,$H" \
    --use-angle=vulkan --enable-features=Vulkan,DefaultANGLEVulkan,VulkanFromANGLE \
    --enable-gpu-rasterization --ignore-gpu-blocklist --disable-gpu-vsync \
    "$URL" &
fi
CPID=$!
sleep 8

# 3) destinazioni con onfail=abort (14/11): se una piattaforma chiude, ffmpeg esce e encoder() lo riavvia, e tutte si ricollegano.
# Interruttore di sicurezza: senza GO_LIVE=1 in stream.env le chiavi vengono ignorate (solo registrazione locale),
# così un riavvio del servizio non manda mai in onda per sbaglio prima del lancio.
OUT=()
if [ "${GO_LIVE:-0}" != 1 ]; then
  echo "GO_LIVE non è 1: chiavi ignorate, nessuna piattaforma"
  unset YT_KEY TWITCH_KEY KICK_KEY TIKTOK_KEY YT_SHORTS_KEY
fi
if [ "$VIEW" = landscape ]; then
  [ -n "${YT_KEY:-}" ] && OUT+=("[f=flv:onfail=abort]rtmp://a.rtmp.youtube.com/live2/$YT_KEY")
  [ -n "${TWITCH_KEY:-}" ] && OUT+=("[f=flv:onfail=abort]rtmp://live.twitch.tv/app/$TWITCH_KEY")
  # Kick con onfail=ignore (15/11): se Kick rifiuta o chiude, YouTube e Twitch non si interrompono; torna al prossimo riavvio
  if [ -n "${KICK_KEY:-}" ] && [ -n "${KICK_URL:-}" ]; then
    # Kick dà solo il server (rtmps://xxx.global-contribute.live-video.net): ffmpeg vuole anche l'applicazione /app
    KU="${KICK_URL%/}"
    case "$KU" in *://*/*) ;; *) KU="$KU/app" ;; esac
    OUT+=("[f=flv:onfail=ignore]$KU/$KICK_KEY")
  fi
else
  [ -n "${TIKTOK_KEY:-}" ] && OUT+=("[f=flv:onfail=abort]${TIKTOK_URL}/$TIKTOK_KEY")
  [ -n "${YT_SHORTS_KEY:-}" ] && OUT+=("[f=flv:onfail=abort]rtmp://a.rtmp.youtube.com/live2/$YT_SHORTS_KEY")
  # finché l'orizzontale non è acceso, il verticale può andare anche su YouTube e Twitch (PORTRAIT_MAIN=1)
  if [ "${PORTRAIT_MAIN:-0}" = 1 ]; then
    [ -n "${YT_KEY:-}" ] && OUT+=("[f=flv:onfail=abort]rtmp://a.rtmp.youtube.com/live2/$YT_KEY")
    [ -n "${TWITCH_KEY:-}" ] && OUT+=("[f=flv:onfail=abort]rtmp://live.twitch.tv/app/$TWITCH_KEY")
  fi
fi
# registrazione circolare del verticale (8 minuti, segmenti da 4 s): il tagliaclip ne ricava le clip
if [ "$VIEW" = portrait ]; then
  BUF=/var/lib/vael-stream/buffer
  mkdir -p "$BUF"
  OUT+=("[f=segment:segment_time=4:segment_wrap=120:reset_timestamps=1]$BUF/seg-%03d.ts")
fi
if [ ${#OUT[@]} -eq 0 ]; then echo "nessuna chiave per $VIEW: registro solo in locale"; OUT+=("[f=null]-"); fi
TEE=$(IFS='|'; echo "${OUT[*]}")

# 4) cattura + codifica hardware (Intel HD 530: h264_vaapi), audio AAC.
# Twitch chiude una trasmissione dopo 48 ore: con una chiave Twitch l'encoder si riavvia da solo ogni
# VAEL_STREAM_MAXH ore (47 di default), qualche secondo di nero e si riparte; le altre piattaforme non se ne accorgono.
MAXH=${VAEL_STREAM_MAXH:-0}
[ -n "${TWITCH_KEY:-}" ] && [ "$MAXH" = 0 ] && MAXH=47
encoder() {
  # gira in una sottoshell: senza questo, con "set -e" un ffmpeg uscito con errore chiudeva la funzione prima del riavvio
  set +e
  while :; do
    local t0=$(date +%s)
    if [ "$MAXH" != 0 ]; then TMO="timeout $((MAXH * 3600))"; else TMO=""; fi
    if [ "$BACKEND" = wayland ]; then
      # wf-recorder prende i fotogrammi dalla GPU (dmabuf) e li codifica lì; ffmpeg copia soltanto verso le piattaforme
      local K=${VAEL_STREAM_KBPS:-4500} FIFO="/var/lib/vael-stream/enc-$VIEW.fifo"
      rm -f "$FIFO"; mkfifo "$FIFO"
      wf-recorder -o HEADLESS-1 -c h264_vaapi -d /dev/dri/renderD128 -r $FPS -b 0 \
        -p b=${K}k -p maxrate=${K}k -p bufsize=$((K * 2))k -p g=$((FPS * 2)) \
        -a"$SINK.monitor" -C aac -P b=160k -m flv -y -f "$FIFO" > "/var/lib/vael-stream/rec-$VIEW.log" 2>&1 &
      local RPID=$!
      $TMO ffmpeg -hide_banner -loglevel warning -nostdin -i "$FIFO" -map 0:v -map 0:a -c copy -f tee "$TEE"
      local code=$? dt=$(( $(date +%s) - t0 ))
      # solo il proprio wf-recorder (15/11): con pkill per nome una vista chiudeva anche quello dell'altra, e si riavviavano a catena
      kill -INT "$RPID" 2>/dev/null; sleep 1; kill -KILL "$RPID" 2>/dev/null
    else
    $TMO ffmpeg -hide_banner -loglevel warning -nostdin \
      -vaapi_device /dev/dri/renderD128 \
      -f x11grab -draw_mouse 0 -framerate $FPS -video_size "${W}x${H}" -i "$DISP" \
      -f pulse -thread_queue_size 1024 -i "$SINK.monitor" \
      -vf 'hwupload,scale_vaapi=format=nv12' -c:v h264_vaapi -b:v ${VAEL_STREAM_KBPS:-4500}k -maxrate ${VAEL_STREAM_KBPS:-4500}k -bufsize $(( ${VAEL_STREAM_KBPS:-4500} * 2 ))k -g $((FPS * 2)) -bf 0 \
      -af aresample=async=1 -c:a aac -b:a 160k -ar 48000 \
      -map 0:v -map 1:a -flags +global_header \
      -f tee "$TEE"
    local code=$? dt=$(( $(date +%s) - t0 ))
    fi
    # uscita programmata (timeout = 124) dopo ore di lavoro: si riparte subito; un'uscita rapida è un guasto: esce tutto
    if [ "$code" = 124 ] && [ "$dt" -gt 3600 ]; then echo "encoder: riavvio programmato dopo $((dt / 3600)) h (limite Twitch)"; sleep 2; continue; fi
    echo "encoder: ffmpeg uscito (codice $code dopo $dt s)"
    # 14/11: una piattaforma che chiude la connessione fa uscire ffmpeg (onfail=abort): si riparte da soli e ci si ricollega.
    # Dopo ore di lavoro si riparte in 2 s; uscite rapide in fila sono un guasto vero: dopo 5 esce tutto e systemd riavvia il servizio.
    if [ "$dt" -gt 60 ]; then QUICK=0; sleep 2; continue; fi
    QUICK=$(( ${QUICK:-0} + 1 ))
    if [ "$QUICK" -lt 5 ]; then sleep 10; continue; fi
    return 1
  done
}
encoder &
FPID=$!

# 5) watchdog del renderer: il client manda un battito ogni 10 s (?beat=1) e /api/health dice da
# quanto tace. 3 controlli di fila oltre 60 s, con il mondo vivo, = renderer bloccato -> riavvio.
# Con il mondo spento o in attesa non si conta: lo stream mostra la pagina di cortesia.
watchdog() {
  local fails=0 h age
  sleep 60
  while sleep 30; do
    h=$(curl -s -m 5 http://127.0.0.1:8080/api/health) || { fails=0; continue; }
    case "$h" in *'"standby":true'*) fails=0; continue ;; esac
    age=$(printf '%s' "$h" | grep -o "\"$VIEW\":{\"ageS\":[0-9]*" | grep -o '[0-9]*$' || true)
    if [ -z "$age" ] || [ "$age" -gt 60 ]; then fails=$((fails + 1)); echo "watchdog: renderer $VIEW muto (${age:-mai} s), $fails/3"; else fails=0; fi
    if [ "$fails" -ge 3 ]; then echo "watchdog: renderer $VIEW bloccato, riavvio lo stream"; exit 1; fi
  done
}
watchdog &
WPID=$!

# 6) chi esce per primo fa uscire tutto (il trap chiude gli altri), systemd riavvia
set +e
wait -n "$XPID" "$CPID" "$FPID" "$WPID"
code=$?
echo "stream $VIEW: un processo è uscito (codice $code), riavvio"
exit 1
