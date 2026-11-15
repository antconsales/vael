#!/bin/bash
# Mette il token di Cloudflare Pages sull'HP senza mai mostrarlo: lo chiedi qui, finisce in
# /etc/vael/cloudflare.env dentro il container (permessi 600, root). Poi prova una pubblicazione
# e accende la pubblicazione ogni 6 ore. Da lanciare dal PC con accesso ssh a pve:
#   bash deploy/set-cloudflare-token.sh
set -euo pipefail
PVE=${PVE_HOST:-root@pve.lan}
CT=${VAEL_CT:-103}
ENVF=/etc/vael/cloudflare.env
ACCOUNT=${CLOUDFLARE_ACCOUNT_ID:-86fd49f918a92367f411dc9061fa4ddc}
PROJECT=${VAEL_PAGES_PROJECT:-vael}

echo "Token di Cloudflare (permesso: Account > Cloudflare Pages > Edit). Non viene mostrato."
read -rsp "CLOUDFLARE_API_TOKEN: " TOKEN; echo
[ -n "$TOKEN" ] || { echo "vuoto: niente da fare"; exit 1; }

# il contenuto passa su stdin dell'ssh, mai sulla riga di comando
printf 'CLOUDFLARE_API_TOKEN=%s\nCLOUDFLARE_ACCOUNT_ID=%s\nVAEL_PAGES_PROJECT=%s\n' "$TOKEN" "$ACCOUNT" "$PROJECT" |
  ssh "$PVE" "pct exec $CT -- sh -c 'umask 077; mkdir -p /etc/vael; cat > $ENVF.new && mv $ENVF.new $ENVF && chmod 600 $ENVF'"
unset TOKEN
echo "Scritto $ENVF sull'HP (progetto $PROJECT). Prima pubblicazione, attendi un minuto..."
ssh "$PVE" "pct exec $CT -- sh -c 'systemctl start vael-publish.service; journalctl -u vael-publish -n 12 --no-pager -o cat | grep -v -i token'"
ssh "$PVE" "pct exec $CT -- systemctl enable --now vael-publish.timer" && echo "Pubblicazione ogni 6 ore: ACCESA."
