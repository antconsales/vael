#!/usr/bin/env bash
# Prova di un aggiornamento DOPO il lancio, sul mondo vero, prima di installarlo sull'HP.
# Copia il salvataggio attuale dall'HP, lo fa andare avanti N minuti con il codice che gira sull'HP
# e con quello nuovo, e confronta: stessa impronta = l'aggiornamento non cambia il mondo.
# Uso (dalla cartella del repo, sul PC): bash scripts/hotfix-check.sh [commit-nuovo=v2] [minuti=5]
# Con "." al posto del commit prova i file della cartella così come sono, anche non salvati in git.
# Esce con 0 se il mondo resta identico, 1 se cambia, 2 se qualcosa non va.
set -euo pipefail
NEW=${1:-v2}
MIN=${2:-5}
HP=${VAEL_HP:-root@pve.lan}
CT=103
ROOT=$(git rev-parse --show-toplevel)
T=$(mktemp -d)
# le cartelle node_modules sono collegamenti alla cartella del repo: si staccano PRIMA di cancellare,
# altrimenti la cancellazione seguirebbe il collegamento e svuoterebbe le dipendenze vere
cleanup() {
  for d in old new; do
    if [ -e "$T/$d/node_modules" ] || [ -L "$T/$d/node_modules" ]; then
      if [ "${OS:-}" = "Windows_NT" ]; then cmd //c rmdir "$(cygpath -w "$T/$d/node_modules")" >/dev/null; else rm "$T/$d/node_modules"; fi
    fi
  done
  [ -e "$T/old/node_modules" ] || [ -e "$T/new/node_modules" ] || rm -rf "$T"
}
trap cleanup EXIT
OLD=$(ssh $HP "pct exec $CT -- git -C /opt/vael rev-parse HEAD")
if [ "$NEW" = "." ]; then NEWC=cartella; else NEWC=$(git rev-parse "$NEW"); fi
echo "sull'HP: ${OLD:0:9}   nuovo: ${NEWC:0:9}   minuti simulati: $MIN"
# salvataggio vero: si copia prima nel contenitore (il server lo riscrive ogni 5 minuti, mai a metà: rinomina atomica)
ssh $HP "pct exec $CT -- cp /var/lib/vael/world.json /tmp/hotfix-world.json && pct pull $CT /tmp/hotfix-world.json /tmp/hotfix-world.json"
scp -q $HP:/tmp/hotfix-world.json "$T/world.json"
echo "salvataggio: $(du -h "$T/world.json" | cut -f1)"
run() { # $1 = commit, $2 = cartella
  mkdir -p "$2"
  if [ "$1" = cartella ]; then cp -r "$ROOT/src" "$ROOT/scripts" "$ROOT/package.json" "$ROOT/tsconfig.json" "$2/"
  else git -C "$ROOT" archive "$1" src scripts package.json tsconfig.json | tar -x -C "$2"; fi
  cp "$ROOT/scripts/replay.ts" "$2/scripts/replay.ts"   # lo script di prova è sempre quello nuovo: usa solo World.fromJSON
  # le dipendenze sono le stesse: si collega la cartella del repo invece di reinstallarle
  if [ "${OS:-}" = "Windows_NT" ]; then cmd //c mklink //J "$(cygpath -w "$2/node_modules")" "$(cygpath -w "$ROOT/node_modules")" >/dev/null
  else ln -s "$ROOT/node_modules" "$2/node_modules"; fi
  (cd "$2" && npx tsx scripts/replay.ts "$T/world.json" "$MIN")
}
run "$OLD" "$T/old" > "$T/old.txt" 2>&1 &
P1=$!
run "$NEWC" "$T/new" > "$T/new.txt" 2>&1 &
P2=$!
wait $P1 || { echo "codice dell'HP: errore"; cat "$T/old.txt"; exit 2; }
wait $P2 || { echo "codice nuovo: errore"; cat "$T/new.txt"; exit 2; }
echo "HP:    $(tail -1 "$T/old.txt")"
echo "nuovo: $(tail -1 "$T/new.txt")"
a=$(tail -1 "$T/old.txt" | awk '{print $2}'); b=$(tail -1 "$T/new.txt" | awk '{print $2}')
sa=$(tail -1 "$T/old.txt" | awk '{print $4}'); sb=$(tail -1 "$T/new.txt" | awk '{print $4}')
if [ "$a" = "$b" ]; then
  [ "$sa" = "$sb" ] && echo "OK: mondo identico (impronta e stato completo)" || echo "OK: impronta identica; lo stato salvato differisce solo nella forma (campi del salvataggio): controllare che sia voluto"
  exit 0
fi
echo "ATTENZIONE: l'aggiornamento CAMBIA il mondo. Non installarlo dopo il lancio (regole congelate)."
exit 1
