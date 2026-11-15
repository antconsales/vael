#!/usr/bin/env bash
# Aggiornamento dell'HP a diretta accesa, dal PC, in un comando (14/11).
# 1. controlli: niente modifiche non salvate in git, typecheck, test;
# 2. prova sul mondo vero (scripts/hotfix-check.sh): se il codice nuovo cambia il mondo si ferma tutto;
# 3. bundle, copia sull'HP, aggiornamento con /root/update.sh (mondo fermo pochi secondi, pagina dello stream
#    ricaricata con la dissolvenza, Chromium e ffmpeg accesi).
# Uso: bash scripts/deploy-hp.sh            aggiornamento normale
#      bash scripts/deploy-hp.sh --regole   salta la prova del mondo (SOLO prima della genesi: dopo, le regole non cambiano)
# Per tornare indietro: ssh root@pve.lan "pct exec 103 -- sh /root/update.sh indietro"
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
HP=${VAEL_HP:-root@pve.lan}
CT=103
git diff --quiet HEAD -- || { echo "ci sono modifiche non salvate in git: prima il commit"; exit 2; }
echo "== controlli"
npm run typecheck --silent
npx vitest run --reporter=dot 2>&1 | tail -4
if [ "${1:-}" = "--regole" ]; then
  echo "== prova del mondo SALTATA (--regole)"
else
  echo "== prova sul mondo vero"
  bash scripts/hotfix-check.sh v2 5
fi
echo "== installazione sull'HP"
B=$(mktemp -d)/vael-v2.bundle
git bundle create "$B" v2 2>/dev/null
scp -q "$B" $HP:/tmp/vael-v2.bundle
scp -q deploy/update.sh $HP:/tmp/vael-update.sh
rm -f "$B"
ssh $HP "pct push $CT /tmp/vael-v2.bundle /root/vael-v2.bundle && pct push $CT /tmp/vael-update.sh /root/update.sh && pct exec $CT -- sh /root/update.sh"
