#!/bin/sh
# Pubblica la biblioteca (sito statico) su Cloudflare Pages, gratis, senza repo pubblico.
# Parte subito dopo ogni rigenerazione della biblioteca (OnSuccess in vael-library.service) ma pubblica
# al massimo una volta ogni 2 ore (piano gratuito: 500 pubblicazioni al mese). vael-publish.timer resta
# come riserva. Per forzare a mano: VAEL_PUBLISH_FORCE=1 oppure togliere $STATE/last-ok.
# Se Cloudflare non è configurato esce senza fare niente.
#
# Configurazione (una volta, la fa Antonio): /etc/vael/cloudflare.env, permessi 600, proprietario root:
#   CLOUDFLARE_API_TOKEN=...      token con il solo permesso "Cloudflare Pages: Edit"
#   CLOUDFLARE_ACCOUNT_ID=...
#   VAEL_PAGES_PROJECT=vael       nome del progetto Pages (crearlo una volta dal pannello, "Direct Upload")
# systemd legge il file da root e lo passa al processo: lo script non lo apre e non lo stampa mai.
#
# wrangler 4.86.0: l'ultima versione che gira su Node 20 (sull'HP c'è Node 20.19).
set -eu
SITE=${VAEL_LIBRARY_OUT:-/var/lib/vael-library/site}
STAGE=${VAEL_PUBLISH_STAGE:-/var/lib/vael-publish/stage}
STATE=${STATE_DIRECTORY:-/var/lib/vael-publish}
EVERY_MIN=${VAEL_PUBLISH_EVERY_MIN:-110}
WRANGLER=wrangler@4.86.0

if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] || [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ] || [ -z "${VAEL_PAGES_PROJECT:-}" ]; then
  echo "publish: Cloudflare non configurato (/etc/vael/cloudflare.env), niente da fare"
  exit 0
fi
if [ "${VAEL_PUBLISH_FORCE:-0}" != 1 ] && [ -n "$(find "$STATE/last-ok" -mmin -"$EVERY_MIN" 2>/dev/null)" ]; then
  echo "publish: ultima pubblicazione meno di $EVERY_MIN minuti fa, salto"
  exit 0
fi
if [ ! -f "$SITE/index.html" ]; then
  echo "publish: $SITE/index.html non c'è ancora, salto"
  exit 0
fi

# Copia di lavoro: Cloudflare Pages rifiuta file oltre 25 MiB. I video veri stanno su YouTube e
# nell'archivio; qui restano solo pagine e immagini.
rm -rf "$STAGE"
mkdir -p "$STAGE"
cp -a "$SITE"/. "$STAGE"/
find "$STAGE" -type f -size +24M -print -delete | sed 's/^/publish: troppo grande, tolto: /'

# il progetto si crea da solo la prima volta (se esiste già, l'errore si ignora)
npx --yes "$WRANGLER" pages project create "$VAEL_PAGES_PROJECT" --production-branch=main >/dev/null 2>&1 || true
# la rete di casa verso Cloudflare a volte va in timeout (visto il 12/11): tre tentativi
for try in 1 2 3; do
  if npx --yes "$WRANGLER" pages deploy "$STAGE" --project-name="$VAEL_PAGES_PROJECT" --branch=main --commit-dirty=true; then
    echo "publish: fatto ($(find "$STAGE" -type f | wc -l) file, tentativo $try)"
    touch "$STATE/last-ok"
    exit 0
  fi
  echo "publish: tentativo $try fallito"
  [ "$try" -lt 3 ] && sleep 60
done
exit 1
