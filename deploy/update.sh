#!/bin/sh
# Aggiornamento "a caldo" di VAEL sull'HP (B1 della roadmap): lo stream non si ferma mai.
# - installa il codice nuovo (install.sh), aggiorna la versione, le unit systemd;
# - riavvia SOLO simulazione, narratore e clip: il mondo riparte dal salvataggio (ogni 60 s), zero tick persi,
#   il renderer mostra la pagina di cortesia per qualche secondo e si ricollega da solo;
# - chiede ai renderer di ricaricare la pagina (nuovo app.js) attraverso la Regia, senza toccare Chromium né ffmpeg;
# - riavvia lo stream SOLO se stream.sh o la sua unit sono cambiati davvero (e lo dice).
# Uso: sh /root/update.sh            installa il bundle portato in /root/vael-v2.bundle
#      sh /root/update.sh indietro   torna alla versione installata prima dell'ultimo aggiornamento
#      sh /root/update.sh <commit>   torna a un commit preciso già presente in /opt/vael
# Ogni installazione è scritta in /var/lib/vael/versions.log (data, commit prima, commit dopo).
set -e
STAMP=/var/lib/vael/stream.md5
VERSIONS=/var/lib/vael/versions.log
before=$(cat /opt/vael/deploy/stream.sh /opt/vael/deploy/vael-stream@.service 2>/dev/null | md5sum | cut -c1-32)
prev=$(git -C /opt/vael rev-parse --short HEAD 2>/dev/null || echo nessuno)
t0=$(date +%s)
if [ -z "$1" ]; then
  sh /root/install.sh > /root/install.log 2>&1
else
  # ritorno indietro: nessun bundle, si usa la storia già presente nella cartella
  target="$1"
  if [ "$target" = indietro ]; then
    target=$(tail -1 "$VERSIONS" 2>/dev/null | awk '{print $2}')
    [ -n "$target" ] || { echo "nessuna versione precedente in $VERSIONS"; exit 1; }
  fi
  git -C /opt/vael rev-parse --verify -q "$target^{commit}" >/dev/null || { echo "commit $target non presente in /opt/vael"; exit 1; }
  echo "ritorno a $target (ora: $prev)"
  ( cd /opt/vael && git checkout -q -f -B v2 "$target" && npm ci --no-audit --no-fund --loglevel=error && npm run build --silent ) > /root/install.log 2>&1
  chown -R root:root /opt/vael
fi
chmod +x /opt/vael/deploy/*.sh
now=$(git -C /opt/vael rev-parse --short HEAD)
mkdir -p /var/lib/vael; echo "$(date -Iseconds) $prev $now" >> "$VERSIONS"
echo "versione: $prev -> $now"
after=$(cat /opt/vael/deploy/stream.sh /opt/vael/deploy/vael-stream@.service | md5sum | cut -c1-32)
sed -i "s/^VAEL_VERSION=.*/VAEL_VERSION=v2-$(cd /opt/vael && git rev-parse --short HEAD)/" /etc/vael/env
cp /opt/vael/deploy/*.service /opt/vael/deploy/*.timer /etc/systemd/system/
systemctl daemon-reload
tb=$(date +%s)
systemctl restart vael
# aspetta che il mondo risponda (ripresa dal salvataggio)
for i in $(seq 1 40); do curl -sf -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break; sleep 0.5; done
t1=$(date +%s)
systemctl restart vael-narrator vael-clips
# aspetta che il renderer si sia ricollegato (battito recente), poi chiedi la ricarica con il token della Regia
# (letto da /etc/vael/env, mai stampato)
for i in $(seq 1 30); do curl -s -m 2 http://127.0.0.1:8080/api/health | grep -q '"ageS":[0-9],' && break; sleep 1; done
TOKEN=$(sed -n 's/^VAEL_ADMIN_TOKEN=//p' /etc/vael/env | head -1)
if [ -n "$TOKEN" ]; then
  curl -s -m 5 -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"action":"reload_renderers"}' http://127.0.0.1:8080/api/admin/action >/dev/null && echo "renderer: ricarica richiesta" || echo "renderer: ricarica non riuscita (controlla il token)"
fi
if [ "$before" != "$after" ] || [ ! -f "$STAMP" ] || [ "$(cat $STAMP)" != "$after" ]; then
  echo "stream.sh o la sua unit sono cambiati: riavvio lo stream (pochi secondi di nero in onda)"
  # si riavviano le viste accese in quel momento (dal 14/11 in onda c'è l'orizzontale)
  for u in $(systemctl list-units 'vael-stream@*' --state=active --no-legend --plain | awk '{print $1}'); do systemctl restart "$u"; done
  mkdir -p /var/lib/vael; echo "$after" > "$STAMP"
else
  echo "stream invariato: Chromium e ffmpeg restano accesi"
fi
# ogni bundle aggiunge un pacchetto alla storia di /opt/vael: senza compattare era arrivata a 4,5 GB (14/11).
# Bassa priorità, così lo stream non se ne accorge; nessuna versione si perde (sono tutte sul ramo v2).
nice -n 19 ionice -c3 git -C /opt/vael gc --prune=now --quiet 2>/dev/null || true
sleep 20
for u in vael vael-narrator vael-clips vael-stream@landscape vael-stream@portrait vael-library-web; do echo "$u: $(systemctl is-active $u)"; done
echo "installazione $((tb - t0)) s; mondo fermo per $((t1 - tb)) s (dal riavvio alla prima risposta)"
curl -s http://127.0.0.1:8080/api/health; echo
journalctl -u vael -n 2 --no-pager -o cat
