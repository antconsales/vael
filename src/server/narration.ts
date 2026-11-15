import { readFileSync } from 'node:fs'
/** Una riga sola, al massimo 180 caratteri, niente link né menzioni. */
export function cleanNarration(t: string): string {
  const s = t
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!s || /https?:|www\.|@|<|>/i.test(s)) return ''
  return s.length > 180 ? s.slice(0, 177).replace(/\s+\S*$/, '') + '…' : s
}

/** Parole che il narratore può usare con la maiuscola anche se non sono nei fatti. */
const PROPER_OK = new Set(['VAEL', 'Prowler', 'Prowlers', 'Shade', 'Shades', 'House', 'Spring', 'Summer', 'Autumn', 'Winter'])
/** Famiglie di parole che affermano un fatto: se la frase del modello le usa, i fatti devono contenerle. */
const CLAIMS: RegExp[] = [
  /\b(die[sd]?|dead|death|perish\w*|killed|extinct|gone|lost)\b/i,
  /\b(born|birth|hatch\w*|baby|babies|newborn)\b/i,
  /\b(species)\b/i,
  /\b(food|fruit|eat\w*|feast\w*|hungry|hunger)\b/i,
  /\b(predator|hunt\w*|prowler|shade|attack\w*)\b/i,
  // 8.6: cultura e costruzioni: il modello non può aggiungere muri, capi, luoghi, raduni o stranieri che i fatti non hanno
  /\b(wall\w*|stones?)\b/i,
  /\b(leader\w*|follow\w*|imitat\w*)\b/i,
  /\b(place|named|landmark|gather\w*|shrine|cult|ritual\w*|sing\w*|song\w*)\b/i,
  /\b(stranger\w*|newcomer\w*|border)\b/i,
  /\b(house)\b/i,
  /\b(legend\w*|remember\w*|long ago|days? ago|hours? ago)\b/i,
]

/**
 * Controllo dei fatti sulla frase del modello: vale solo se non afferma più dei fatti dati.
 * - ogni parola con la maiuscola (a parte la prima) deve comparire nei fatti: niente nomi inventati;
 * - ogni "famiglia" di affermazioni (morte, nascita, specie, cibo, predatori) deve essere nei fatti;
 * - una specie non diventa mai "una creatura" (e viceversa).
 * Restituisce un motivo di rifiuto, o null se la frase è accettabile.
 */
export function factCheck(out: string, factText: string, facts: Record<string, unknown>): string | null {
  const src = `${factText} ${JSON.stringify(facts)}`
  const words = out.match(/[A-Za-z][\w'-]*/g) ?? []
  for (let i = 1; i < words.length; i++) {
    const w = words[i]
    if (/^[A-Z]/.test(w) && !PROPER_OK.has(w) && !src.includes(w)) return `nome non nei fatti: ${w}`
  }
  for (const re of CLAIMS) if (re.test(out) && !re.test(src)) return `affermazione non nei fatti: ${re.source}`
  const aboutSpecies = /\bspecies\b/i.test(factText)
  if (aboutSpecies && /\b(creature|critter|one)\s+(called|named)\b/i.test(out)) return 'una specie presentata come creatura'
  if (!aboutSpecies && /\bspecies\b/i.test(out)) return 'parla di specie senza che sia il fatto'
  return null
}

/**
 * Parole che non vanno mai in onda come nome (insulti e volgarità comuni in inglese e italiano,
 * forme base: si confrontano anche con le lettere ripetute e i numeri al posto delle lettere).
 * Non è una moderazione completa: è il filtro minimo prima che un nome entri nello stream.
 */
/** radici lunghe: vietate ovunque compaiano */
const BLOCKED = [
  'nigg', 'retard', 'hitler', 'cunt', 'fuck', 'shit', 'bitch', 'whore', 'slut', 'pussy', 'porn',
  'cazz', 'troia', 'puttan', 'stronz', 'vaffan', 'merda', 'frocio', 'coglion', 'porcodio', 'dioporco', 'diocan', 'porcamadonna',
]
/** parole corte: vietate solo come parola intera (così "Claudio" o "Grapes" restano buoni) */
const BLOCKED_WORDS = new Set(['nazi', 'nazis', 'fag', 'fags', 'rape', 'sex', 'dick', 'cock', 'negro', 'negri', 'kkk', 'cum', 'anal'])
// D1: lista aggiuntiva da file (VAEL_BLOCKLIST_FILE, una voce per riga, # per i commenti): radici lunghe (≥5 lettere)
// ovunque, parole corte solo intere. Si aggiorna senza toccare il codice.
try {
  const f = process.env.VAEL_BLOCKLIST_FILE
  if (f) {
    for (const raw of readFileSync(f, 'utf8').split(/\r?\n/)) {
      const w = raw.trim().toLowerCase()
      if (!w || w.startsWith('#')) continue
      if (w.length >= 5) BLOCKED.push(w)
      else BLOCKED_WORDS.add(w)
    }
  }
} catch {
  /* file assente o illeggibile: resta la lista interna */
}

/** Nome da mostrare in onda: solo lettere, cifre e spazi, al massimo 20 caratteri, nessuna parola vietata. */
export function publicName(raw: unknown): string {
  const s = String(raw ?? '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20)
    .trim()
  if (s.length < 2) return 'a friend'
  // confronto senza separatori, con le sostituzioni più comuni (0->o, 1->i, 3->e, 4->a, 5->s, 7->t)
  const flat = s
    .toLowerCase()
    .replace(/[0134557]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't' })[c] ?? c)
    .replace(/[^\p{L}]/gu, '')
    .replace(/(.)\1+/g, '$1')
  if (BLOCKED.some((b) => flat.includes(b.replace(/(.)\1+/g, '$1')))) return 'a friend'
  const words = s.toLowerCase().split(/[^\p{L}\p{N}]+/u)
  if (words.some((w) => BLOCKED_WORDS.has(w))) return 'a friend'
  // niente link o handle travestiti
  if (/(www|http|\.com|\.net|\.io|\.gg)/i.test(s)) return 'a friend'
  return s
}
