#!/bin/bash
# Imposta le chiavi RTMP dello stream sull'HP senza mai mostrarle: le chiedi qui, finiscono in
# /etc/vael/stream.env dentro il container (permessi 600, root). Da lanciare dal PC con accesso ssh a pve:
#   bash deploy/set-stream-keys.sh
# Lascia vuoto per non cambiare una chiave. Scrivi "-" per cancellarla.
set -euo pipefail
PVE=${PVE_HOST:-pve}
CT=${VAEL_CT:-103}
ENVF=/etc/vael/stream.env

echo "Chiavi RTMP di VAEL (invio = lascia com'è, '-' = cancella). Non vengono mostrate."
read -rsp "YouTube (chiave del flusso live, verticale o orizzontale)  YT_KEY: " YT_KEY; echo
read -rsp "Twitch (Creator Dashboard > Impostazioni > Stream)           TWITCH_KEY: " TWITCH_KEY; echo
read -rsp "Kick URL del server (Dashboard > URL e chiave stream, rtmps://...)  KICK_URL: " KICK_URL; echo
read -rsp "Kick chiave del flusso                                        KICK_KEY: " KICK_KEY; echo
read -rsp "TikTok URL del server (es. rtmp://push.tiktokcdn.com/live)   TIKTOK_URL: " TIKTOK_URL; echo
read -rsp "TikTok chiave del flusso                                      TIKTOK_KEY: " TIKTOK_KEY; echo
read -rp  "Il verticale va anche su YouTube e Twitch? [s/N]              PORTRAIT_MAIN: " PM; PM=${PM:-n}
read -rp  "ANDARE IN ONDA? Solo al lancio (P10). [s/N/-]                 GO_LIVE: " GL; GL=${GL:-}

# stato attuale, per non perdere le chiavi non toccate
CUR=$(ssh "$PVE" "pct exec $CT -- sh -c 'cat $ENVF 2>/dev/null || true'")
get() { printf '%s\n' "$CUR" | sed -n "s/^$1=//p" | tail -1; }
pick() { # nome valore_nuovo
  local cur; cur=$(get "$1")
  if [ "$2" = "-" ]; then echo ""; elif [ -n "$2" ]; then echo "$2"; else echo "$cur"; fi
}
YT=$(pick YT_KEY "$YT_KEY")
TW=$(pick TWITCH_KEY "$TWITCH_KEY")
KU=$(pick KICK_URL "$KICK_URL")
KK=$(pick KICK_KEY "$KICK_KEY")
TU=$(pick TIKTOK_URL "$TIKTOK_URL")
TK=$(pick TIKTOK_KEY "$TIKTOK_KEY")
case "$PM" in s|S|y|Y) PMV=1 ;; *) PMV=$(get PORTRAIT_MAIN) ;; esac
case "$GL" in s|S|y|Y) GLV=1 ;; -) GLV="" ;; *) GLV=$(get GO_LIVE) ;; esac
OUT=""
[ -n "$YT" ] && OUT+="YT_KEY=$YT"$'\n'
[ -n "$TW" ] && OUT+="TWITCH_KEY=$TW"$'\n'
[ -n "$TU" ] && OUT+="TIKTOK_URL=$TU"$'\n'
[ -n "$TK" ] && OUT+="TIKTOK_KEY=$TK"$'\n'
[ -n "${PMV:-}" ] && OUT+="PORTRAIT_MAIN=$PMV"$'\n'
[ -n "${GLV:-}" ] && OUT+="GO_LIVE=$GLV"$'\n'
# la chiave Kick, se c'era, resta
[ -n "$KU" ] && OUT+="KICK_URL=$KU"$'
'
[ -n "$KK" ] && OUT+="KICK_KEY=$KK"$'
'
for k in YT_SHORTS_KEY; do v=$(get $k); [ -n "$v" ] && OUT+="$k=$v"$'\n'; done

# scrittura: il contenuto passa su stdin dell'ssh, mai sulla riga di comando
printf '%s' "$OUT" | ssh "$PVE" "pct exec $CT -- sh -c 'umask 077; mkdir -p /etc/vael; cat > $ENVF.new && mv $ENVF.new $ENVF && chmod 600 $ENVF'"
echo "Scritto $ENVF sull'HP: $(printf '%s' "$OUT" | sed 's/=.*//' | paste -sd' ')"
if [ "${GLV:-}" = 1 ]; then echo "GO_LIVE=1: al prossimo riavvio dello stream si va IN ONDA."; else echo "GO_LIVE spento: le chiavi restano salvate ma ignorate (solo registrazione locale)."; fi
echo "Riavvio dello stream: ssh $PVE pct exec $CT -- systemctl restart vael-stream@portrait"
