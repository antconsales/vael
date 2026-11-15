import { CONFIG, SCALE_DEGREES } from './config.js'
import { EXP, setExperiments } from './experiments.js'
import { Vegetation, hash01 } from './vegetation.js'
import { Rng } from './rng.js'
import { Grid } from './grid.js'
import { EXT_SENSES, IN, IN7, N_IN, N_IN7, N_OUT, N_OUT7, OUT, OUT7, activeNeurons, brainLayout, padBrain, think, thinkV7, thinkV7Hidden, thinkV7Out } from './brain.js'
import { buildExt, extLearn, extSize, extThink, type ExtState } from './brain-ext.js'
import {
  BODY_GENE_COUNT,
  GENE_INDEX as G,
  bodyDistance,
  bodyDistanceArr,
  cloneGenome,
  crossover,
  mutate,
  randomGenome,
  type Genome,
} from './genome.js'
import { deriveTraits, type Traits } from './phenotype.js'
import { creatureName, placeName, speciesName } from './names.js'
import { MAX_PLANTS, PG, Plants, mutatePlantGenes, plantLifespan, randomPlantGenes, type Plant } from './plants.js'
import { morphDistance, morphFromClassic } from './morph.js'
import type { MapDef } from './map.js'
import { mapFromName, regionSmooth, type Regions } from './worldgen.js'
import { Climate, SNOW_DEEP } from './climate.js'
import { Terrain, ellipsePoly, type Poly } from './terrain.js'
import type { Look, Patch, SimEvent, SpeciesInfo } from '../shared/protocol.js'

export interface Creature {
  id: number
  genome: Genome
  traits: Traits
  x: number
  y: number
  angle: number
  /** fisica: velocità e rotazione (inerzia) */
  vx: number
  vy: number
  spin: number
  /** ha urtato un ostacolo o un'altra creatura nell'ultimo tick */
  touched: boolean
  energy: number
  age: number
  generation: number
  parents: [number, number] | null
  species: number
  /** casata: discendenza per linea diretta dal fondatore (id del fondatore) */
  house: number
  mateCooldown: number
  signalCooldown: number
  sleeping: boolean
  wantsMate: boolean
  /** P1: tick restanti del periodo fertile (solo con EXP.mating = 'estrus') */
  estrus?: number
  /** ricolonizzazione: fino a questo tick i predatori non lo riconoscono come preda (è uno straniero) */
  newcomer?: number
  /** P1: tick passati fertile senza trovare un partner (la gemmazione 'fallback' scatta solo dopo un po') */
  lonely?: number
  /** P5: tick in cui lascia cadere il seme di una bacca mangiata (0 = nessuno) */
  seedAt?: number
  /** P5b: i geni della pianta di cui ha mangiato le bacche (zoocoria: il seme nasce dove lo lascia) */
  seedGenes?: Float64Array
  inWater: boolean
  mem0: number
  mem1: number
  /** statistiche individuali per la ricerca */
  children: number
  eaten: number

  // --- apprendimento in vita (non ereditato)
  /** valore imparato di ogni nota: quanto spesso è stata seguita da cibo (0..1) */
  assoc: Float64Array
  /** valore imparato della luce dal cielo (0..1) */
  skyValue: number
  /** 8.4: neuroni nascosti attivi (costo metabolico; v6 = 14) */
  neurons: number
  /** ultima nota sentita in attesa di esito, e quando */
  pendingNote: number
  pendingNoteAt: number
  /** tick in cui ha visto una luce ancora senza esito (-1 = nessuna) */
  pendingSkyAt: number

  // --- cultura (trasmessa per imitazione, non per geni)
  /** richiamo preferito: grado della scala da cui parte la sua voce */
  song: number
  /** 8.3: imitazioni del canto ricevute (prestigio, sbiadisce), e da chi ha imparato il canto attuale (-1 = nato così) */
  prestige: number
  songFrom: number

  // --- stati interni (come ormoni): entrano nel cervello e si vedono a schermo
  fear: number
  pain: number
  affection: number
  /** oggetto portato (id) o -1 */
  carrying: number
  actCooldown: number
  inNest: boolean
  /** ucciso da un'Ombra (per la causa di morte) */
  caught: boolean
  /** F3: ucciso dal morso di un'altra creatura; e fino a quando sta digerendo carne */
  bitten?: boolean
  digestUntil?: number
  /** F4: stato vivo dell'estensione del cervello (non si salva: si ricostruisce dal genoma), il suo costo a tick, il premio in attesa */
  xs?: ExtState
  extCost?: number
  reward?: number
  bites: number
  gifts: number
}

/** Sasso (0) o rametto (1): si possono portare e posare; dove si accumulano nascono nidi. */
export interface Item {
  id: number
  kind: number
  x: number
  y: number
  carriedBy: number
}

/** Frutto grande: si apre solo se due creature diverse lo colpiscono quasi insieme. */
export interface Fruit {
  x: number
  y: number
  born: number
  hitBy: number
  hitAt: number
  hits: number
}

/** Nido: accumulo di oggetti. Chi ci dorme consuma meno e le Ombre non lo vedono. */
export interface Nest {
  x: number
  y: number
  size: number
}

/** Casata: tutti i discendenti di un fondatore (per linea del primo genitore). */
export interface House {
  id: number
  name: string
  bornTick: number
  count: number
  total: number
  peak: number
  maxGen: number
  milestone: number
}

/** Ombra (notte) o Vagabondo (giorno). Senza EXP.predEvo è una regola fissa, il "clima" ostile. */
export interface Predator {
  id: number
  x: number
  y: number
  angle: number
  rest: number
  /** P6b (EXP.predEvo): geni [velocità, vista, morso, resistenza, audacia, socialità, immagine], 0..1 */
  genes?: number[]
  energy?: number
  age?: number
  /** stirpe (id del capostipite) */
  kin?: number
  /** fuori orario (Ombre di giorno, Vagabondi di notte): nascosti, non cacciano, non si disegnano */
  hidden?: boolean
  /** tick di fuga dopo essere stati feriti, e direzione in cui si fugge */
  fear?: number
  fleeFrom?: number
  /** Vagabondi: la tana del territorio */
  home?: { x: number; y: number }
  /** tick dell'ultima gemmazione (le nascite sono rare: un figlio ogni 10 minuti al massimo) */
  bred?: number
}

const PRED_GENES = 7
const PRED_GROW_TICKS = 15 * 60 * 20
const PRED_MAX_ENERGY = 220

/** P6b: dai geni ai tratti. Un predatore giovane è piccolo: più lento e morde meno. */
function predTraits(p: Predator, kind: 'shade' | 'prowler') {
  const g = p.genes!
  const grow = Math.min(1, 0.5 + ((p.age ?? PRED_GROW_TICKS) / PRED_GROW_TICKS) * 0.5)
  const prowler = kind === 'prowler'
  return {
    speed: (1.5 + 1.1 * g[0]) * (0.7 + 0.3 * grow) * (prowler ? 0.85 : 1),
    sight: 170 + 130 * g[1],
    bite: (22 + 34 * g[2]) * grow,
    rest: Math.round(15 * 12 * (1.5 - 0.9 * g[3]) * (prowler ? 2.5 : 1)),
    bold: g[4],
    social: g[5],
    // peso dell'immagine di ricerca: al massimo quello di sempre (con ×2 le Ombre si fissavano su una nicchia e la sterminavano)
    image: CONFIG.SEARCH_IMAGE * g[6],
    // metabolismo: ogni dote costa; i Vagabondi sono parsimoniosi
    // i giovani consumano meno (sono piccoli): così non muoiono di fame prima di imparare a cacciare
    basal: (0.025 + 0.025 * g[0] + 0.015 * g[1] + 0.02 * g[2] + 0.01 * grow) * (prowler ? 0.7 : 1) * (0.5 + 0.5 * grow),
    grow,
  }
}

/** Luce dal cielo: intervento del pubblico. Con o senza cibo (condizione di controllo). */
export interface Light {
  x: number
  y: number
  r: number
  from: number
  until: number
  food: boolean
  by: string
}

export type InterventionKind = 'food_rain' | 'light' | 'weather'
export type Weather = 'mild' | 'rain' | 'dry'
export type ClimateEventKind = 'drought' | 'superbloom' | 'longnight' | 'strangers'
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
/** quanto cibo cresce in ogni stagione */
const SEASON_FOOD = [1.25, 1.0, 0.9, 0.65]

export interface Intervention {
  kind: InterventionKind
  x: number
  y: number
  by: string
  /** solo per kind 'weather': il meteo scelto dal voto per la stagione che inizia */
  weather?: Weather
}

/** Fondatore evoluto nel laboratorio in un mondo con un solo cibo (0 erba, 1 alghe, 2 bacche). */
export interface Founder {
  body: number[]
  brain: number[]
  niche: number
  /** F4: estensione del cervello (solo fondatori di prova) */
  ext?: import('./brain-ext.js').ExtGenome
}

export interface Food {
  x: number
  y: number
  water: boolean
  /** P4: 0 erba, 1 alghe (acqua), 2 bacche. Assente = di sempre (terra/acqua) */
  kind?: number
  /** tick di nascita: il cibo appassisce. F3: kind 3 = carne (pezzo di carcassa) */
  t: number
  /** P5b: la pianta che l'ha prodotto, e quanto si difende (0..1): chi mangia la evita se può */
  plantId?: number
  def?: number
}

interface Species {
  id: number
  name: string
  rep: Float64Array
  /** P6c: programma di sviluppo rappresentativo (con EXP.bodyGen): la forma conta per la specie */
  repMorph?: Float64Array
  bornTick: number
  count: number
  parent: number | null
}

interface Signal {
  id: number
  x: number
  y: number
  degree: number
}

export interface Metrics {
  /** F3: uccisioni a morsi, pezzi di carcassa mangiati, media del gene della carne, quota di carnivori (>0.6) */
  kills: number
  scavenged: number
  meatMean: number
  carnShare: number
  /** F9: quota di erba, bacche, acqua fra le creature vive (stessa regola del laboratorio) */
  niche?: [number, number, number]
  /** F9: clima per regioni: celle che piovono, acqua media nel suolo, celle sotto la neve */
  rainShare?: number
  soilMean?: number
  snowShare?: number
  tick: number
  population: number
  species: number
  food: number
  meanGenes: Record<string, number>
  diversity: number
  maxGeneration: number
  births: number
  deaths: number
  signals: number
  /** informazione mutua (bit) tra nota emessa e "cibo vicino": misura di significato emergente */
  signalMI: number
  /** quanti richiami diversi sono in uso e quanto è varia la "lingua" (entropia, bit) */
  songsInUse: number
  songEntropy: number
  /** informazione mutua (bit) tra richiamo e zona del mondo: >0 = dialetti regionali */
  dialectMI: number
  /** apprendimento: miglior valore medio di una nota, e valore medio della luce dal cielo */
  learnedNote: number
  learnedSky: number
  /** 8.2: superstizione verso le luci dal cielo (cumulato dalla genesi) */
  superstition?: { lights: [number, number]; nearPerLight: [number, number]; singPerLight: [number, number]; index: number | null }
  /** 8.4: neuroni nascosti attivi in media (v6 = 14) */
  neuronsActive?: number
  /** 8.3: leader attuali, divergenza dei dialetti fra casate (Jensen-Shannon, bit), imitazioni nella finestra */
  leaders?: number
  /** 8.6a: sassi che fanno parte di un muro */
  wallStones?: number
  /** 8.6b: fiori dei morti e luoghi con nome */
  memorials?: number
  /** 8.6c: luoghi con un culto di casata */
  cults?: number
  /** P5b: piante, loro specie, quota da bacche, difesa media */
  plants?: number
  plantSpecies?: number
  plantFruitShare?: number
  plantDefense?: number
  plantWaterShare?: number
  /** P6c: forme distinte e la più comune */
  forms?: { n: number; top: string }
  places?: number
  prestigeMax?: number
  dialectJS?: number
  imitations?: number
  interventions: number
  // --- vita sociale e costruzione
  nests: number
  nestItems: number
  carrying: number
  bites: number
  gifts: number
  fruitsOpened: number
  predations: number
  /** P6b */
  predHits?: number
  predKills?: number
  predators?: number
  predGenes?: number[]
  /** informazione mutua (bit) tra nota e "Ombra vicina" (allarme) e "frutto vicino" (invito) */
  alarmMI: number
  inviteMI: number
  meanFear: number
  meanAffection: number
  /** per ogni nota: [usi, con cibo vicino, con Ombra vicina, con frutto vicino] nella finestra */
  lexicon: number[][]
}

/** finestra (tick) entro cui il cibo "conferma" un suono o una luce */
const LEARN_WINDOW = 45
const SKY_WINDOW = 90
const LEARN_RATE = 0.2
/** F2: piante vive nel prato a due pannelli a regime: il flusso di cibo di sempre corrisponde a queste */
const PLANTS_REF = 1650
const UNLEARN_RATE = 0.04
const IMITATION_CHANCE = 0.012
const INNOVATION_CHANCE = 0.04

const TAU = Math.PI * 2

/** Resa di un boccone secondo la dieta (0 terra .. 1 acqua): convessa, quindi i generalisti rendono meno. */
/** P4: resa per tipo di cibo. aff = quanto il corpo è adatto: alghe (dieta d'acqua), erba (terra, non golosi), bacche (terra, golosi). */
export function foodYield(diet: number, sweet: number, kind: number, meat = 0): number {
  if (EXP.meat) {
    // F3: la carne rende in proporzione al gene; le piante rendono meno a chi è fatto per la carne
    if (kind === 3) return (CONFIG.DIET_BASE + CONFIG.DIET_GAIN) * meat
    if (meat > 0) return foodYieldPlant(diet, sweet, kind) * (1 - Math.pow(meat, EXP.meatShape))
  }
  return foodYieldPlant(diet, sweet, kind)
}
function foodYieldPlant(diet: number, sweet: number, kind: number): number {
  const aff = kind === 1 ? diet : kind === 2 ? (1 - diet) * sweet : (1 - diet) * (1 - sweet)
  const base = EXP.dietBase >= 0 ? EXP.dietBase : CONFIG.DIET_BASE
  const gain = CONFIG.DIET_BASE + CONFIG.DIET_GAIN - base
  let y = base + gain * (EXP.yield === 'linear' ? aff : aff * aff)
  // bacche indigeste per chi non è goloso (EXP.berryToxic): la nicchia dei frugivori è esclusiva,
  // come in natura dove il frutto acerbo o tossico lo digerisce solo chi vi si è adattato
  if (kind === 2 && EXP.berryToxic > 0) y -= EXP.berryToxic * (1 - sweet) * (1 - sweet)
  return y
}

/** Salvataggi con meno geni del corpo (prima di 'sweet'): i geni nuovi partono neutri. */
function padBody(b: ArrayLike<number>): Float64Array {
  const out = new Float64Array(BODY_GENE_COUNT).fill(0.5)
  for (let i = 0; i < Math.min(b.length, BODY_GENE_COUNT); i++) out[i] = b[i]
  // F3: chi viene da un genoma senza il gene della carne è erbivoro
  if (EXP.meat && b.length <= G.meat) out[G.meat] = 0
  return out
}

export function dietYield(diet: number, water: boolean): number {
  const spec = water ? diet : 1 - diet
  // E3 (solo laboratorio): resa lineare, la valle tra terra e acqua diventa attraversabile
  if (EXP.yield === 'linear') return CONFIG.DIET_BASE + CONFIG.DIET_GAIN * spec
  return CONFIG.DIET_BASE + CONFIG.DIET_GAIN * spec * spec
}

export class World {
  readonly seed: number
  rng: Rng
  tick = 0
  nextId = 1
  nextSpeciesId = 1
  mapName = 'random'
  /** sopra questa y non si cammina (cielo del dipinto) */
  minY = 12
  /** dimensioni del mondo: vengono dalla mappa (un mondo può essere fatto di più pannelli) */
  width: number = CONFIG.WORLD_W
  height: number = CONFIG.WORLD_H
  /** contorni di acqua e massi (poligoni) e loro griglia */
  water: Poly[] = []
  rocks: Poly[] = []
  terrain = new Terrain(CONFIG.WORLD_W, CONFIG.WORLD_H, 4, [], [])
  patches: Patch[] = []
  creatures: Creature[] = []
  food: Food[] = []
  species = new Map<number, Species>()
  lights: Light[] = []
  items: Item[] = []
  fruits: Fruit[] = []
  nests: Nest[] = []
  predators: Predator[] = []
  /** predatori di giorno (solo a terra) */
  prowlers: Predator[] = []
  prowlerImage: number[] | null = null
  houses = new Map<number, House>()
  /** E5: pasti recenti di cibo d'acqua e di terra (media mobile, non salvata: solo laboratorio) */
  eatW = 0
  eatL = 0
  /** F1: griglia dei segnali del tick precedente (udito) */
  private sGrid!: Grid
  private sx = new Float64Array(256)
  private sy = new Float64Array(256)
  /** solo diagnosi (laboratorio): chi mangia cosa; non tocca la simulazione */
  onEat: ((c: Creature, kind: number) => void) | null = null
  /** P4: tetto della popolazione (EXP.popMax, 0 = di sempre) e cibo in proporzione */
  get popMax(): number {
    if (EXP.sun > 0) return Infinity
    return EXP.popMax || CONFIG.MAX_POPULATION
  }
  get crowdStart(): number {
    // F2: senza tetto resta solo come riferimento di densità per la partenogenesi (quanti sono rispetto al cibo)
    if (EXP.sun > 0) return Math.max(1, Math.round(CONFIG.CROWD_START * this.foodScale))
    return EXP.popMax ? Math.round(EXP.popMax * 0.45) : CONFIG.CROWD_START
  }
  get foodScale(): number {
    // F2: il flusso di cibo segue le piante vive (PLANTS_REF piante = il flusso di sempre), per la luce EXP.sun
    if (EXP.sun > 0) return (EXP.sun * (this.plants?.list.length ?? PLANTS_REF)) / PLANTS_REF
    return this.popMax / CONFIG.MAX_POPULATION
  }
  get maxFood(): number {
    return Math.round(CONFIG.MAX_FOOD * this.foodScale)
  }
  /** P5: vegetazione viva (solo con EXP.ecology) */
  veg: Vegetation | null = null
  /** P5b: piante individuali (solo con EXP.plants) */
  plants: Plants | null = null
  /** 8.5: fondatori adattati dal laboratorio; anche gli immigrati arrivano da qui (salvati con il mondo) */
  founders: Founder[] | null = null
  /** contatori di diagnosi dell'accoppiamento (solo laboratorio, non salvati) */
  mateDiag = { want: 0, fertile: 0, touch: 0, body: 0, diet: 0, crowd: 0, mated: 0, budded: 0 }
  nextItemId = 1
  nextPredId = 1
  /** F6: clima per regioni (solo mondi generati, con EXP.climate) */
  climate: Climate | null = null
  /**
   * F6: laghi che respirano (EXP.lakes). `base` è la forma di partenza di ogni lago; `level` il livello che insegue
   * piano l'acqua nel suolo (1 = forma di partenza); `applied` il gradino oggi in vigore nel terreno.
   */
  lakes: { base: Poly[]; level: number[]; applied: number[] } | null = null
  /** F6: fulmini caduti negli ultimi dieci secondi (li sente il cervello aperto; salvati: un mondo ricaricato deve sentirli uguale) */
  recentStrikes: { x: number; y: number; tick: number }[] = []
  /** cambia ogni volta che i contorni dell'acqua cambiano: chi disegna sa che deve rileggerli */
  waterVersion = 0
  /** F3: quante Ombre e quanti Vagabondi sono arrivati dal bordo finora (con predOpen arrivano solo i fondatori) */
  predArrived = [0, 0]
  /** F4: numeri di nascita dei neuroni dell'estensione */
  extIds = { next: 1 }
  private extSenses = new Float64Array(N_IN7 + EXT_SENSES)
  private extExtra = new Float64Array(N_OUT7)
  /** "immagine di ricerca" delle Ombre: media dei corpi catturati di recente. Le prede comuni
   *  vengono cercate di più, quelle rare passano inosservate (selezione apostatica). */
  shadeImage: number[] | null = null
  /** meteo della stagione in corso (deciso dal voto del pubblico, altrimenti mite) */
  weather: Weather = 'mild'
  /** evento raro in corso */
  climateEvent: { kind: ClimateEventKind; from: number; until: number } | null = null
  /** fine dell'ultimo evento climatico (per EXP.eventGapDays); non salvato: dopo una ripresa vale 0 */
  lastEventEnd = 0

  /** eventi accumulati dall'ultimo drain */
  private events: SimEvent[] = []
  private winInterventions = 0
  private newLooks: Look[] = []
  private signals: Signal[] = []
  private foodAcc = 0

  // contatori per finestra di metriche
  private winBirths = 0
  private winDeaths = 0
  private winSignals = 0
  private winBites = 0
  /** F3: uccisioni a morsi fra creature e pezzi di carcassa mangiati, nella finestra delle misure */
  private winKills = 0
  private winScavenged = 0
  /** totali dalla nascita del mondo (laboratorio) */
  totalKills = 0
  totalScavenged = 0
  private winGifts = 0
  private winFruits = 0
  private winPredations = 0
  /** ricolonizzazione: quante volte di seguito una nicchia è risultata quasi vuota (controllo ogni minuto) */
  private nicheLow = [0, 0, 0]
  /**
   * 8.2 superstizione: luci dal cielo con cibo [0] e senza [1], creature-tick passati dentro il raggio di
   * una luce e canti emessi lì. Se le creature stanno sotto le luci vuote quanto sotto quelle piene,
   * seguono il segno e non il cibo (Skinner 1948). Cumulato dalla genesi, salvato con il mondo.
   */
  /** 8.6b: fiori di chi è morto (percepibili con il cervello v7) e luoghi con nome */
  memorials: { x: number; y: number; t: number }[] = []
  places: { id: number; x: number; y: number; name: string; since: number; songs?: Record<number, number>; cult?: number }[] = []
  nextPlaceId = 1
  /** calore dei luoghi: canti lontani dal cibo, per cella di 64 px; sbiadisce */
  private placeHeat: Float32Array | null = null
  /** 8.6a: id dei sassi che fanno parte di un muro (ricalcolati ogni 20 s) e muri già raccontati */
  wallStones = new Set<number>()
  private wallsTold = new Map<string, number>()
  /** 8.3: leader attuali (seguiti da molti, misurati contro il caso) e imitazioni nella finestra */
  leaders = new Set<number>()
  private winImitations = 0
  cult = { lights: [0, 0] as [number, number], near: [0, 0] as [number, number], sing: [0, 0] as [number, number] }
  /** P6b: morsi dati dalle prede ai predatori e predatori uccisi dalle prede, per finestra */
  private winPredHits = 0
  private winPredKills = 0
  private alarmCounts = new Float64Array(SCALE_DEGREES * 2)
  private inviteCounts = new Float64Array(SCALE_DEGREES * 2)
  private miCounts = new Float64Array(SCALE_DEGREES * 2)

  private cGrid: Grid
  private fGrid: Grid
  private cx = new Float64Array(Math.max(CONFIG.MAX_POPULATION, 400) + 16)
  private cy = new Float64Array(Math.max(CONFIG.MAX_POPULATION, 400) + 16)
  private fx = new Float64Array(CONFIG.MAX_FOOD * 3 + 64)
  private fy = new Float64Array(CONFIG.MAX_FOOD * 3 + 64)
  private input = new Float64Array(N_IN)
  private output = new Float64Array(N_OUT)
  /** buffer del cervello della misura del layout corrente (v6 o v7) */
  private brainBuffers(): { inp: Float64Array; out: Float64Array } {
    const L = brainLayout()
    if (this.input.length !== L.nIn) this.input = new Float64Array(L.nIn)
    if (this.output.length !== L.nOut) this.output = new Float64Array(L.nOut)
    return { inp: this.input, out: this.output }
  }

  constructor(seed: number) {
    this.seed = seed >>> 0
    this.rng = new Rng(this.seed)
    this.cGrid = new Grid(this.width, this.height, CONFIG.GRID_CELL, Math.max(CONFIG.MAX_POPULATION, 400) + 16)
    this.fGrid = new Grid(this.width, this.height, CONFIG.GRID_CELL, CONFIG.MAX_FOOD * 3 + 64)
  }

  /** Ricostruisce griglie e terreno dopo aver fissato dimensioni e contorni. */
  private buildGeometry(): void {
    this.cGrid = new Grid(this.width, this.height, CONFIG.GRID_CELL, Math.max(CONFIG.MAX_POPULATION, 400) + 16)
    this.fGrid = new Grid(this.width, this.height, CONFIG.GRID_CELL, CONFIG.MAX_FOOD * 3 + 64)
    this.terrain = new Terrain(this.width, this.height, 4, this.water, this.rocks)
  }

  /** Crea terreno (da mappa dipinta o casuale) e prima generazione casuale. */
  genesis(map?: MapDef, founders?: Founder[]): void {
    if (founders?.length) this.founders = founders
    const r = this.rng
    if (map) {
      this.mapName = map.name
      this.width = map.width
      this.height = map.height
      this.minY = map.minY
      this.water = map.water.map((p) => [...p])
      this.rocks = map.rocks.map((p) => [...p])
      this.patches = map.patches.map((p) => ({ ...p }))
      this.buildGeometry()
    } else {
      // mondo casuale (test): stagni e massi ellittici
      const W = this.width
      const H = this.height
      const ponds: [number, number, number, number][] = []
      for (let i = 0; i < CONFIG.POND_COUNT; i++) {
        ponds.push([r.range(W * 0.15, W * 0.85), r.range(H * 0.25, H * 0.8), r.range(110, 190), r.range(55, 95)])
      }
      this.water = ponds.map(([x, y, rx, ry]) => ellipsePoly(x, y, rx, ry))
      this.buildGeometry()
      for (let i = 0; i < 6; i++) {
        const x = r.range(W * 0.1, W * 0.9)
        const y = r.range(this.minY + 60, H - 60)
        if (!this.isWater(x, y)) this.rocks.push(ellipsePoly(x, y, r.range(40, 90), r.range(18, 35)))
      }
      this.buildGeometry()
      for (const [x, y, rx, ry] of ponds) this.patches.push({ x, y, r: Math.min(rx, ry) * 0.8, water: true })
      let guard = 0
      while (this.patches.length < CONFIG.FOOD_PATCHES + ponds.length && guard++ < 500) {
        const x = r.range(60, W - 60)
        const y = r.range(this.minY + 40, H - 60)
        if (this.terrain.at(x, y) !== 0) continue
        this.patches.push({ x, y, r: r.range(40, 90), water: false })
      }
    }
    if (EXP.ecology) {
      this.veg = new Vegetation(this.width, this.height)
      this.veg.classify((x, y) => this.isWater(x, y), (x, y) => this.isRock(x, y), this.minY)
      // F5: in un mondo generato la fertilità di fondo viene dalle regioni
      const regions = (map as { regions?: Regions } | undefined)?.regions
      if (regions) this.veg.setBase((x, y) => regionSmooth(regions, 'fertile', x, y))
      if (regions && EXP.climate) this.climate = new Climate(regions, this.seed)
      if (this.climate && EXP.lakes) this.lakes = { base: this.water.map((p) => p.slice()), level: this.water.map(() => 1), applied: this.water.map(() => 1) }
      this.veg.seed(this.patches, this.seed)
      // il mondo nasce con la vegetazione già matura (arbusti all'equilibrio): altrimenti i frugivori
      // fondatori muoiono di fame nei primi minuti, prima che i cespugli crescano
      const f = this.foodFactor()
      for (let s = EXP.vegWarm * 60; s > 0; s--) this.veg.grow(-s * CONFIG.TICKS_PER_SECOND, f * this.zoneWeight(false), f * this.zoneWeight(true))
      if (EXP.plants) this.seedPlants()
    }
    for (let i = 0; i < this.maxFood * 0.6; i++) this.spawnFood()
    for (const f of this.food) f.t = -Math.floor(r.next() * CONFIG.FOOD_LIFE_TICKS * 0.7)
    if (this.founders) for (let i = 0; i < CONFIG.INITIAL_POPULATION; i++) this.spawnFounder(this.founders[i % this.founders.length], false)
    else if (EXP.islands > 0) this.spawnIslands(EXP.islands)
    else for (let i = 0; i < CONFIG.INITIAL_POPULATION; i++) this.spawnRandomCreature(false)
  }

  /** E2 (solo laboratorio): k gruppi di fondatori, ognuno nato da un solo antenato, in zone di terra lontane. */
  private spawnIslands(k: number): void {
    const r = this.rng
    const land = this.patches.filter((p) => !p.water)
    // zone scelte il più possibile lontane fra loro (punto più lontano dai già scelti)
    const centers = [land[r.int(0, land.length - 1)]]
    while (centers.length < Math.min(k, land.length)) {
      let best = land[0]
      let bestD = -1
      for (const p of land) {
        const d = Math.min(...centers.map((c) => (c.x - p.x) ** 2 + (c.y - p.y) ** 2))
        if (d > bestD) (bestD = d), (best = p)
      }
      centers.push(best)
    }
    const per = Math.ceil(CONFIG.INITIAL_POPULATION / centers.length)
    for (const p of centers) {
      const founder = randomGenome(r)
      for (let i = 0; i < per; i++) {
        let x = p.x
        let y = p.y
        for (let t = 0; t < 20; t++) {
          x = p.x + r.gauss() * 40
          y = Math.max(this.minY + 20, Math.min(this.height - 20, p.y + r.gauss() * 40))
          if (!this.isWater(x, y) && !this.blocked(x, y, 20)) break
        }
        this.makeCreature(mutate(r, cloneGenome(founder), this.extIds), x, y, null, 0, 0)
      }
    }
  }

  isWater(x: number, y: number): boolean {
    return this.terrain.isWater(x, y)
  }

  isRock(x: number, y: number): boolean {
    return this.terrain.isRock(x, y)
  }

  /** Il corpo (centro e bordo dei piedi) toccherebbe roccia, cielo o bordo del mondo? */
  blocked(x: number, y: number, r: number): boolean {
    if (x < 8 || x > this.width - 8 || y < this.minY || y > this.height - 8) return true
    const t = this.terrain
    // impronta a terra: centro, fianchi e piedi (chi sta dietro un masso viene coperto dal disegno)
    const h = r * 0.5
    return t.isRock(x, y) || t.isRock(x - h, y) || t.isRock(x + h, y) || t.isRock(x, y + r * 0.5)
  }

  /** Cosa si sente toccando un punto: bordo del mondo, cielo o masso. */
  private solid(x: number, y: number): boolean {
    return x < 6 || x > this.width - 6 || y < this.minY || y > this.height - 6 || this.terrain.isRock(x, y)
  }

  /** Baffo: vicinanza (0..1) del primo ostacolo lungo una direzione. */
  private feel(c: Creature, angle: number, len: number): number {
    const ca = Math.cos(angle)
    const sa = Math.sin(angle)
    for (let k = 1; k <= 4; k++) {
      const d = (len * k) / 4
      if (this.solid(c.x + ca * d, c.y + sa * d)) return 1 - (k - 1) / 4
    }
    return 0
  }

  /** 0 = pieno giorno, 1 = notte fonda */
  darkness(tick = this.tick): number {
    const phase = (tick % CONFIG.DAY_TICKS) / CONFIG.DAY_TICKS
    const base = 0.5 - 0.5 * Math.cos(TAU * phase)
    const e = this.climateEvent
    if (e && e.kind === 'longnight' && tick >= e.from && tick < e.until) {
      // la notte lunga scende e risale dolcemente nelle prime e ultime due ore di mondo
      const edge = CONFIG.DAY_TICKS / 12
      const k = Math.min(1, (tick - e.from) / edge, (e.until - tick) / edge)
      return Math.max(base, 0.85 * k)
    }
    return base
  }

  season(tick = this.tick): number {
    return Math.floor(tick / (CONFIG.DAY_TICKS * CONFIG.SEASON_DAYS)) % 4
  }

  /** Moltiplicatore del cibo: stagione ed eventi. */
  private foodFactor(): number {
    let f = 1 + (SEASON_FOOD[this.season()] - 1) * EXP.seasonAmp
    const e = this.climateEvent
    if (e?.kind === 'drought') f *= EXP.droughtFood >= 0 ? EXP.droughtFood : 0.45
    if (e?.kind === 'superbloom') f *= 1.9
    return f
  }

  /**
   * F6: un secondo di vita dei laghi. Il livello di ogni lago insegue piano l'acqua nel suolo attorno (un giorno circa
   * per adeguarsi); due volte al giorno, i laghi che hanno cambiato gradino cambiano forma e il terreno si ricalcola.
   */
  private stepLakes(v: Vegetation): void {
    const lk = this.lakes!
    const cl = this.climate!
    for (let k = 0; k < lk.base.length; k++) {
      const [cx, cy] = polyCenter(lk.base[k])
      // suolo secco: tre quarti della forma; suolo zuppo: un terzo in più
      const target = LAKE_MIN + (LAKE_MAX - LAKE_MIN) * cl.soilAt(cx, cy)
      lk.level[k] += (target - lk.level[k]) * LAKE_RATE
    }
    if (cl.t % LAKE_EVERY_S !== 0) return
    let changed = false
    for (let k = 0; k < lk.base.length; k++) {
      if (Math.abs(lk.level[k] - lk.applied[k]) < LAKE_STEP) continue
      lk.applied[k] = Math.round(lk.level[k] / LAKE_STEP) * LAKE_STEP
      changed = true
    }
    if (!changed) return
    this.water = lk.base.map((p, k) => scalePoly(p, lk.applied[k]))
    const before = Uint8Array.from(v.kind)
    this.terrain = new Terrain(this.width, this.height, 4, this.water, this.rocks)
    v.classify((x, y) => this.isWater(x, y), (x, y) => this.isRock(x, y), this.minY)
    // dove l'acqua si è ritirata resta fango fertile; l'erba sommersa non c'è più
    for (let i = 0; i < v.size; i++) {
      if (before[i] === 1 && v.kind[i] === 0) v.fert[i] = Math.min(1, v.fert[i] + 0.3)
      else if (before[i] === 0 && v.kind[i] === 1) {
        v.green[i] = 0
        v.shrub[i] = 0
      }
    }
    // piante e cibo rimasti dalla parte sbagliata della riva muoiono: le alghe all'asciutto, l'erba sott'acqua
    if (this.plants) {
      this.plants.list = this.plants.list.filter((p) => this.isWater(p.x, p.y) === p.water)
      this.plants.touch()
    }
    this.food = this.food.filter((f) => f.kind === 3 || this.isWater(f.x, f.y) === f.water)
    this.waterVersion++
  }

  /** F6: un secondo di clima: campi, effetto sulla crescita, fulmini. */
  private stepRegionClimate(v: Vegetation): void {
    const cl = this.climate!
    // estate al culmine dell'estate, inverno a metà inverno; mezzogiorno quando non è buio
    const summer = [0.5, 1, 0.5, 0][this.season()]
    const strikes = cl.step(summer, 1 - this.darkness())
    if (this.recentStrikes.length) this.recentStrikes = this.recentStrikes.filter((s) => this.tick - s.tick < STRIKE_MEMORY)
    // quanto suolo e temperatura favoriscono la crescita in ogni cella della vegetazione (ricalcolato a ogni passo:
    // non si salva, e un mondo ricaricato deve ritrovarlo identico)
    {
      const m = (v.moist ??= new Float32Array(v.size))
      for (let i = 0; i < v.size; i++) {
        const x = v.centerX(i)
        const y = v.centerY(i)
        const ci = Math.min(cl.rows - 1, Math.max(0, Math.floor(y / cl.cell))) * cl.cols + Math.min(cl.cols - 1, Math.max(0, Math.floor(x / cl.cell)))
        const temp = cl.tempOf(ci, summer, 1 - this.darkness())
        // suolo secco: un terzo della crescita; suolo bagnato: una volta e mezza; col gelo quasi ferma
        m[i] = (0.35 + 1.2 * cl.soil[ci]) * (temp < 0.2 ? 0.3 : 1)
        // F6 (gelo): sotto la neve l'erba quasi non cresce
        if (EXP.frost && cl.snow[ci] > SNOW_DEEP) m[i] *= 0.15
      }
    }
    for (const s of strikes) {
      const x = Math.min(this.width - 1, Math.max(0, s.x))
      const y = Math.min(this.height - 1, Math.max(this.minY, s.y))
      this.emit({ t: 'strike', x: Math.round(x), y: Math.round(y) })
      this.recentStrikes.push({ x, y, tick: this.tick })
      const i = v.cellAt(x, y)
      // il fulmine accende solo terra asciutta con qualcosa da bruciare
      if (v.kind[i] !== 0 || cl.soilAt(x, y) > 0.35 || (v.shrub[i] < 0.2 && v.green[i] < 0.5)) continue
      const fx = v.centerX(i)
      const fy = v.centerY(i)
      // il fuoco brucia attorno al fulmine e, col vento, una lingua sottovento (più lunga se il vento è forte)
      const wnd = cl.windAt(cl.t)
      const spots: [number, number, number][] = [[fx, fy, 3]]
      if (wnd.speed > 0.45) spots.push([fx + Math.cos(wnd.angle) * wnd.speed * 130, fy + Math.sin(wnd.angle) * wnd.speed * 130, 2])
      let burned = 0
      for (const [bx, by, rad] of spots) {
        if (bx < 0 || by < this.minY || bx >= this.width || by >= this.height) continue
        const bi = v.cellAt(bx, by)
        // la lingua non salta l'acqua né il suolo bagnato
        if (bi !== i && (v.kind[bi] !== 0 || cl.soilAt(bx, by) > 0.35)) continue
        burned += v.burn(bi, rad)
        const cx = v.centerX(bi)
        const cy = v.centerY(bi)
        const reach = (rad + 0.5) * 32
        this.food = this.food.filter((fd) => Math.hypot(fd.x - cx, fd.y - cy) > reach)
        if (this.plants) {
          this.plants.list = this.plants.list.filter((p) => p.water || Math.hypot(p.x - cx, p.y - cy) > reach)
          this.plants.touch()
        }
      }
      this.emit({ t: 'fire', x: Math.round(fx), y: Math.round(fy), cells: burned })
    }
  }

  /** P5: la vegetazione cresce ogni secondo; nella siccità può scoppiare un incendio. */
  private stepVegetation(): void {
    const v = this.veg!
    if (this.tick % CONFIG.TICKS_PER_SECOND === 0) {
      if (this.climate) this.stepRegionClimate(v)
      if (this.lakes) this.stepLakes(v)
      const f = this.foodFactor()
      v.grow(this.tick, f * this.zoneWeight(false), f * this.zoneWeight(true))
    }
    const day = this.tick % CONFIG.DAY_TICKS
    // F6: col clima per regioni il fuoco nasce dai fulmini (stepClimate), non più a caso nella siccità
    if (!this.climate && this.climateEvent?.kind === 'drought' && this.tick >= this.climateEvent.from && day === Math.round(CONFIG.DAY_TICKS * 0.45) && hash01(this.tick, this.seed) < EXP.fireChance) {
      // il fuoco parte dove c'è più materia secca: il cespuglio più grande fra alcuni a caso
      let best = -1
      for (let t = 0; t < 40; t++) {
        const i = Math.floor(hash01(this.tick + t, this.seed ^ 0x5f) * v.size)
        if (v.kind[i] === 0 && v.shrub[i] > 0.4 && (best < 0 || v.shrub[i] > v.shrub[best])) best = i
      }
      if (best >= 0) {
        const burned = v.burn(best, 3)
        const x = v.centerX(best)
        const y = v.centerY(best)
        // il cibo nell'area brucia, e le piante
        this.food = this.food.filter((fd) => Math.hypot(fd.x - x, fd.y - y) > 3.5 * 32)
        if (this.plants) {
          this.plants.list = this.plants.list.filter((p) => p.water || Math.hypot(p.x - x, p.y - y) > 3.5 * 32)
          this.plants.touch()
        }
        this.emit({ t: 'fire', x: Math.round(x), y: Math.round(y), cells: burned })
      }
    }
  }

  /** P4+P5: il cibo nasce dalla vegetazione e la consuma (pascolo): erba, bacche dai cespugli, alghe. */
  /** P5b: il cibo nasce dalle piante, in proporzione alla taglia; le bacche solo dalle piante da frutto e in stagione. */
  private spawnFoodPlants(): void {
    const ps = this.plants!
    const n = ps.list.length
    if (!n) return
    const r = this.rng
    let berrySeason = (EXP.berryMild ? [0.6, 1, 1.2, 0.45] : [0.3, 1, 1.2, 0.1])[this.season()] ?? 0.5
    if (EXP.berryWinter >= 0 && this.season() === 3) berrySeason = EXP.berryWinter
    // acqua o terra come sempre (l'acqua è piccola ma ricca), poi una pianta a caso di quel mondo
    const wW = 0.3 * this.zoneWeight(true)
    const wL = 0.7 * this.zoneWeight(false)
    const inWater = r.next() < wW / (wW + wL)
    for (let tries = 0; tries < 6; tries++) {
      const p = ps.list[Math.floor(r.next() * n)]
      if (p.water !== inWater) continue
      const fruit = p.genes[PG.fruit] > 0.5
      // una pianta da frutto investe nel frutto: produce di più per taglia (la quota di bacche nasce da qui)
      const prob = p.size * (fruit ? berrySeason * EXP.fruitYield : 1)
      if (r.next() >= prob) continue
      const x = p.x + (r.next() - 0.5) * 22
      const y = p.y + (r.next() - 0.5) * 22
      if (x < 10 || y < this.minY || x > this.width - 10 || y > this.height - 10) continue
      if (this.isWater(x, y) !== inWater || this.blocked(x, y, 6)) continue
      this.food.push({ x, y, water: inWater, kind: fruit ? 2 : inWater ? 1 : 0, t: this.tick, plantId: p.id, def: p.genes[PG.defense] })
      p.energy -= 1.5
      return
    }
  }

  /** limite di memoria delle piante: 3000 nel prato; nei mondi generati la stessa densità per schermo (un mondo grande non deve avere meno piante per schermo) */
  plantCap(): number {
    if (!this.mapName.startsWith('gen-')) return MAX_PLANTS
    return Math.max(MAX_PLANTS, Math.round((MAX_PLANTS * this.width * this.height) / (1600 * 900)))
  }

  /** P5b: mondo nuovo: una pianta per cella verde (erba, o bacche dove c'erano cespugli), alghe in acqua. */
  private seedPlants(): void {
    const v = this.veg!
    const r = this.rng
    this.plants = new Plants(this.width, this.height, this.plantCap())
    for (const i of v.landCells) {
      for (let k = 0; k < 2; k++) {
        // dove c'erano cespugli l'erba è in ombra: la probabilità segue il più coperto dei due
        if (r.next() > Math.max(v.green[i], v.shrub[i]) * 0.9) continue
        const x = v.centerX(i) + r.range(-14, 14)
        const y = v.centerY(i) + r.range(-14, 14)
        if (this.blocked(x, y, 6) || this.isWater(x, y)) continue
        const fruitBias = v.shrub[i] > 0.2 ? 0.8 : 0.1
        this.plants.add(x, y, false, randomPlantGenes(r, false, fruitBias), 0.3 + 0.5 * r.next(), 20)
      }
    }
    for (const i of v.waterCells) {
      if (r.next() > v.green[i] * 0.8) continue
      const x = v.centerX(i) + r.range(-12, 12)
      const y = v.centerY(i) + r.range(-12, 12)
      if (!this.isWater(x, y)) continue
      this.plants.add(x, y, true, randomPlantGenes(r, true, 0), 0.3 + 0.5 * r.next(), 20)
    }
    this.plants.rebuild()
    this.plantsToVeg()
  }

  /**
   * P5b: un secondo di vita delle piante: crescita con fertilità, clima e luce (le vicine più alte fanno ombra),
   * costi dei geni, semi, morte per età, fame, siccità. Poi la griglia (erba/cespugli) si ricava dalle piante.
   */
  private stepPlants(): void {
    const ps = this.plants!
    const v = this.veg!
    const r = this.rng
    const f = this.foodFactor()
    const kL = f * this.zoneWeight(false)
    const kW = f * this.zoneWeight(true)
    const drought = this.climateEvent?.kind === 'drought' && this.tick >= this.climateEvent.from
    ps.rebuild()
    const list = ps.list
    const n = list.length
    const born: Plant[] = []
    for (let i = 0; i < n; i++) {
      const p = list[i]
      const g = p.genes
      p.age++
      const cell = v.cellAt(p.x, p.y)
      // ombra: piante vicine più grandi
      let shade = 0
      ps.near(p.x, p.y, 20, (j) => {
        if (j === i) return
        const q = list[j]
        const hq = q.size * (0.5 + q.genes[PG.size])
        const hp = p.size * (0.5 + g[PG.size])
        if (hq > hp) shade += 0.12
      })
      const light = Math.max(0.1, 1 - shade)
      const k = p.water ? kW : kL
      const fert = p.water ? 0.6 : v.fert[cell]
      // le difese costano meno di prima (0.3 → 0.15): altrimenti spariscono sempre e la coevoluzione non parte
      const costs = 1 - 0.15 * g[PG.defense] - 0.25 * g[PG.fecundity] - 0.2 * g[PG.roots] - 0.2 * g[PG.nutrition]
      let growth = 0.012 * k * (0.3 + fert) * light * Math.max(0.15, costs) / (0.6 + g[PG.size])
      if (drought && !p.water) growth -= 0.01 * (1 - g[PG.roots])
      p.size = Math.min(1, Math.max(0, p.size + growth * (1 - p.size * 0.5)))
      p.energy = Math.min(60, p.energy + p.size * 0.4 * light - 0.08 - 0.04 * g[PG.defense])
      if (!p.water) v.wear[cell] *= 0.999
      // semi
      if (p.size > 0.45 && p.energy > 18 && list.length + born.length < this.plants!.cap && r.chance(0.015 * (0.3 + g[PG.fecundity]))) {
        const ang = r.next() * Math.PI * 2
        const d = 10 + (15 + 140 * g[PG.seedRange]) * r.next()
        // F6: il vento porta i semi sottovento (di più quelli che volano lontano); senza clima per regioni non c'è vento
        const wnd = this.climate?.windAt(this.climate.t)
        const x = p.x + Math.cos(ang) * d + (wnd ? Math.cos(wnd.angle) * wnd.speed * d * 0.6 : 0)
        const y = p.y + Math.sin(ang) * d + (wnd ? Math.sin(wnd.angle) * wnd.speed * d * 0.6 : 0)
        if (x > 10 && y > this.minY && x < this.width - 10 && y < this.height - 10 && this.isWater(x, y) === p.water && !this.blocked(x, y, 6)) {
          let crowd = 0
          ps.near(x, y, 11, () => crowd++)
          if (crowd === 0) {
            born.push({ id: 0, x, y, water: p.water, genes: mutatePlantGenes(r, g), age: 0, size: 0.06, energy: 6 })
            p.energy -= 8
          }
        }
      }
    }
    for (const b of born) {
      b.id = ps.nextId++
      list.push(b)
    }
    // morte: età, fame, taglia azzerata
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      if (p.age > plantLifespan(p) || p.energy <= 0 || p.size < 0.03) {
        if (!p.water && this.veg) this.veg.enrich(p.x, p.y, 0.02)
        list.splice(i, 1)
        ps.touch()
      }
    }
    if (this.tick % (CONFIG.TICKS_PER_SECOND * 10) === 0) this.plantsToVeg()
  }

  /** P5b: la griglia verde/cespugli si ricava dalle piante (per i renderer, il rifugio e le misure). */
  private plantsToVeg(): void {
    const v = this.veg!
    const ps = this.plants!
    v.green.fill(0)
    v.shrub.fill(0)
    for (const p of ps.list) {
      const i = v.cellAt(p.x, p.y)
      const w = p.size * (0.5 + 0.7 * p.genes[PG.size])
      if (p.genes[PG.fruit] > 0.5) v.shrub[i] = Math.min(1, v.shrub[i] + w * 1.0)
      else v.green[i] = Math.min(1, v.green[i] + w * 0.9)
    }
    let covered = 0
    for (const i of v.landCells) if (v.shrub[i] > 0.2) covered++
    v.shrubCover = v.landCells.length ? covered / v.landCells.length : 0
  }

  private spawnFoodVeg(v: Vegetation): void {
    const r = this.rng
    let berrySeason = (EXP.berryMild ? [0.6, 1, 1.2, 0.45] : [0.3, 1, 1.2, 0.1])[this.season()] ?? 0.5
    if (EXP.berryWinter >= 0 && this.season() === 3) berrySeason = EXP.berryWinter
    // prima si sceglie terra o acqua (come le zone di sempre: l'acqua è piccola ma ricca), poi una cella
    const wW = 0.3 * this.zoneWeight(true)
    const wL = 0.7 * this.zoneWeight(false)
    const inWater = EXP.foodOnly >= 0 ? EXP.foodOnly === 1 : r.next() < wW / (wW + wL)
    const pool = inWater ? v.waterCells : v.landCells
    if (!pool.length) return
    // quota garantita di bacche: una parte delle nascite sulla terra va sempre ai cespugli (se ce ne sono),
    // così la nicchia dei frugivori ha un'offerta stabile e non dipende dal caso della cella scelta
    if (EXP.berryShare > 0 && !inWater && EXP.foodOnly < 0 && r.next() < EXP.berryShare) {
      for (let tries = 0; tries < 24; tries++) {
        const i = pool[Math.floor(r.next() * pool.length)]
        if (v.shrub[i] <= 0.2) continue
        // boschetti (EXP.berryGrove): le bacche nascono soprattutto dove i cespugli sono fitti, così
        // formano gruppi densi che un frugivoro può presidiare, invece di essere sparse ovunque
        if (EXP.berryGrove && r.next() > v.shrub[i] * v.shrub[i]) continue
        if (r.next() >= berrySeason) return
        const x = v.centerX(i) + (r.next() - 0.5) * 30
        const y = v.centerY(i) + (r.next() - 0.5) * 30
        if (x < 10 || y < this.minY || x > this.width - 10 || y > this.height - 10) continue
        if (this.isWater(x, y) || this.blocked(x, y, 6)) continue
        v.shrub[i] = Math.max(0.05, v.shrub[i] - 0.0005)
        this.food.push({ x, y, water: false, kind: 2, t: this.tick })
        return
      }
      return
    }
    for (let tries = 0; tries < 8; tries++) {
      const i = pool[Math.floor(r.next() * pool.length)]
      const k = v.kind[i]
      let kind = k === 1 ? 1 : 0
      let p = v.green[i]
      if (EXP.foodOnly === 2 && v.shrub[i] <= 0.2) continue
      if (k === 0 && v.shrub[i] > 0.2 && (EXP.foodOnly === 2 || (EXP.foodOnly !== 0 && r.next() < 0.75))) {
        kind = 2
        p = v.shrub[i] * berrySeason
      }
      if (r.next() >= p) continue
      const x = v.centerX(i) + (r.next() - 0.5) * 30
      const y = v.centerY(i) + (r.next() - 0.5) * 30
      if (x < 10 || y < this.minY || x > this.width - 10 || y > this.height - 10) continue
      const water = this.isWater(x, y)
      if (water !== (kind === 1) || this.blocked(x, y, 6)) continue
      if (kind === 2) v.shrub[i] = Math.max(0.05, v.shrub[i] - 0.0005)
      else v.green[i] = Math.max(0, v.green[i] - (kind === 1 ? 0.04 : 0.06))
      this.food.push({ x, y, water, kind, t: this.tick })
      return
    }
  }

  /** Peso relativo delle zone d'acqua e di terra secondo meteo ed eventi. */
  private zoneWeight(water: boolean): number {
    let k = 1
    if (this.weather === 'rain') k *= water ? 1.6 : 0.9
    if (this.weather === 'dry') k *= water ? 0.45 : 1.1
    if (this.climateEvent?.kind === 'drought' && water) k *= 0.5
    return k
  }

  /** Clima: cambio di stagione e, ogni mattina, la possibilità di un evento raro. */
  private stepClimate(): void {
    const t = this.tick
    const seasonTicks = CONFIG.DAY_TICKS * CONFIG.SEASON_DAYS
    if (t % seasonTicks === 0) {
      // il meteo votato vale una stagione; senza voto torna mite (il server lo imposta appena dopo)
      this.weather = 'mild'
      this.emit({ t: 'season', season: SEASONS[this.season()], weather: this.weather })
    }
    const e = this.climateEvent
    if (e && t >= e.until) {
      this.emit({ t: 'climate', kind: e.kind, phase: 'end' })
      this.climateEvent = null
      this.lastEventEnd = t
    }
    // EXP.eventGapDays: dopo un evento il clima riposa qualche giorno (niente siccità una dietro l'altra)
    const rested = EXP.eventGapDays <= 0 || t - this.lastEventEnd >= EXP.eventGapDays * CONFIG.DAY_TICKS
    if (!this.climateEvent && rested && t % CONFIG.DAY_TICKS === Math.round(CONFIG.DAY_TICKS * 0.05) && this.rng.chance(CONFIG.CLIMATE_EVENT_CHANCE)) {
      const r = this.rng.next()
      const D = CONFIG.DAY_TICKS
      const kind: ClimateEventKind = r < 0.3 ? 'drought' : r < 0.6 ? 'superbloom' : r < 0.82 ? 'strangers' : 'longnight'
      if (kind === 'strangers') {
        // stranieri da un bordo del mondo: genomi nuovi, diversità che entra da fuori
        const left = this.rng.chance(0.5)
        for (let i = 0; i < CONFIG.STRANGERS_COUNT && this.creatures.length < this.popMax; i++) {
          const c = this.spawnRandomCreature(true)
          const x = left ? this.rng.range(20, 160) : this.rng.range(this.width - 160, this.width - 20)
          if (!this.blocked(x, c.y, c.traits.radius) && !this.isWater(x, c.y)) (c.x = x), (c.inWater = false)
        }
        this.emit({ t: 'climate', kind, phase: 'start' })
        this.emit({ t: 'climate', kind, phase: 'end' })
      } else {
        // la notte lunga comincia al tramonto del giorno stesso
        const from = kind === 'longnight' ? t + Math.round(D * 0.15) : t
        const len = kind === 'drought' ? D * 1.5 : D * 0.5
        this.climateEvent = { kind, from, until: from + Math.round(len) }
        this.emit({ t: 'climate', kind, phase: 'start' })
      }
    }
  }

  /**
   * Fioritura: ogni zona di cibo ha il suo ciclo (fase dal seed), così le zone ricche
   * si accendono e si spengono a rotazione e le creature devono migrare.
   */
  bloom(i: number, tick = this.tick): number {
    const phase = ((i * 0.618034 + (this.seed % 997) / 997) % 1) * TAU
    const v = Math.sin((TAU * tick) / CONFIG.BLOOM_TICKS + phase)
    return 0.08 + 0.92 * Math.max(0, v) ** 1.5
  }

  private spawnFood(): void {
    if (this.food.length >= this.maxFood) return
    if (this.plants) return this.spawnFoodPlants()
    if (this.veg) return this.spawnFoodVeg(this.veg)
    const r = this.rng
    let total = 0
    const wW = this.zoneWeight(true)
    const wL = this.zoneWeight(false)
    // E5 (solo laboratorio): il tipo di cibo più mangiato di recente rinasce più lento
    let fW = 1
    let fL = 1
    if (EXP.freqDep > 0) {
      const tot = this.eatW + this.eatL
      if (tot > 1) {
        const shareW = this.eatW / tot
        fW = Math.max(0.1, 1 - EXP.freqDep * (shareW - 0.5))
        fL = Math.max(0.1, 1 - EXP.freqDep * (0.5 - shareW))
      }
    }
    const weight = (i: number) => this.bloom(i) * (this.patches[i].water ? wW * fW : wL * fL)
    for (let i = 0; i < this.patches.length; i++) total += weight(i)
    let pickAt = r.next() * total
    let pi = 0
    for (; pi < this.patches.length - 1; pi++) {
      pickAt -= weight(pi)
      if (pickAt <= 0) break
    }
    const p = this.patches[pi]
    for (let tries = 0; tries < 6; tries++) {
      const x = p.x + r.gauss() * p.r * 0.6
      const y = p.y + r.gauss() * p.r * 0.6
      if (x < 10 || y < this.minY || x > this.width - 10 || y > this.height - 10) continue
      const water = this.isWater(x, y)
      if (water !== p.water || this.blocked(x, y, 6)) continue
      this.food.push({ x, y, water, t: this.tick })
      return
    }
  }

  private makeCreature(genome: Genome, x: number, y: number, parents: [number, number] | null, generation: number, species: number, house = -1): Creature {
    const traits = deriveTraits(genome.body, genome.morph)
    // un piccolo non nasce dentro un masso: si cerca il punto libero più vicino (senza RNG)
    if (this.blocked(x, y, traits.radius)) {
      for (let k = 1; k <= 24; k++) {
        const ang = k * 2.39996
        const d = 6 * Math.sqrt(k) * 3
        const tx = x + Math.cos(ang) * d
        const ty = y + Math.sin(ang) * d
        if (!this.blocked(tx, ty, traits.radius)) {
          x = tx
          y = ty
          break
        }
      }
    }
    const c: Creature = {
      id: this.nextId++,
      genome,
      traits,
      x,
      y,
      angle: this.rng.range(0, TAU),
      vx: 0,
      vy: 0,
      spin: 0,
      touched: false,
      energy: traits.maxEnergy * 0.6,
      age: 0,
      generation,
      parents,
      species,
      house,
      mateCooldown: CONFIG.MATURITY_TICKS,
      signalCooldown: 0,
      sleeping: false,
      wantsMate: false,
      inWater: this.isWater(x, y),
      mem0: 0,
      mem1: 0,
      children: 0,
      eaten: 0,
      assoc: new Float64Array(SCALE_DEGREES).fill(0.3),
      skyValue: 0.3,
      neurons: activeNeurons(genome.brain),
      ...this.extOf(genome),
      pendingNote: -1,
      pendingNoteAt: 0,
      pendingSkyAt: -1,
      // prima generazione: il richiamo nasce dalla voce genetica; poi si eredita e si imita
      song: Math.floor(genome.body[G.voice] * SCALE_DEGREES) % SCALE_DEGREES,
      prestige: 0,
      songFrom: -1,
      fear: 0,
      pain: 0,
      affection: 0,
      carrying: -1,
      actCooldown: 0,
      inNest: false,
      caught: false,
      bites: 0,
      gifts: 0,
    }
    if (c.species === 0) c.species = this.classify(c.genome.body, null)
    this.houseJoin(c)
    this.creatures.push(c)
    this.newLooks.push(this.lookOf(c))
    this.emit({ t: 'birth', id: c.id, parents, species: c.species, generation })
    return c
  }

  /**
   * 8.5: una creatura da un fondatore (mutato), nel suo habitat: chi viene dal mondo delle alghe nasce
   * vicino all'acqua, chi viene da quello delle bacche vicino ai cespugli, gli erbivori nei prati.
   */
  private spawnFounder(f: Founder, immigrant: boolean): Creature {
    const r = this.rng
    const v = this.veg
    let x = r.range(40, this.width - 40)
    let y = r.range(this.minY + 30, this.height - 40)
    if (v) {
      for (let t = 0; t < 30; t++) {
        const pool = f.niche === 1 ? v.waterCells : v.landCells
        const i = pool[Math.floor(r.next() * pool.length)]
        if (f.niche === 2 && v.shrub[i] < 0.2 && t < 25) continue
        if (f.niche === 0 && v.shrub[i] > 0.2 && t < 25) continue
        x = v.centerX(i) + r.range(-10, 10)
        y = v.centerY(i) + r.range(-10, 10)
        if (!this.blocked(x, y, 14)) break
      }
    }
    const genome = mutate(r, { body: padBody(f.body), brain: padBrain(f.brain), ext: EXP.brainExt && f.ext ? JSON.parse(JSON.stringify(f.ext)) : undefined }, this.extIds)  // P6c: il morph nasce in mutate() dal corpo classico
    const c = this.makeCreature(genome, x, y, null, 0, 0)
    if (immigrant) this.emit({ t: 'immigrant', id: c.id })
    return c
  }

  private spawnRandomCreature(immigrant: boolean): Creature {
    if (this.founders) return this.spawnFounder(this.founders[Math.floor(this.rng.next() * this.founders.length)], immigrant)
    const r = this.rng
    let x = 0
    let y = 0
    for (let i = 0; i < 20; i++) {
      x = r.range(40, this.width - 40)
      y = r.range(this.minY + 30, this.height - 40)
      if (!this.isWater(x, y) && !this.blocked(x, y, 20)) break
    }
    const c = this.makeCreature(randomGenome(r), x, y, null, 0, 0)
    if (immigrant) this.emit({ t: 'immigrant', id: c.id })
    return c
  }

  lookOf(c: Creature): Look {
    return { id: c.id, body: Array.from(c.genome.body, (v) => Math.round(v * 1000) / 1000), name: creatureName(c.id, this.seed), species: c.species, generation: c.generation, house: c.house, born: this.tick - c.age, lifespan: Math.round(this.lifespanOf(c)), morph: c.genome.morph ? Array.from(c.genome.morph, (v) => Math.round(v * 1000) / 1000) : undefined }
  }

  /** F4: lo stato vivo dell'estensione e il suo costo metabolico, dal genoma (alla nascita e al caricamento). */
  private extOf(genome: Genome): { xs?: ExtState; extCost?: number } {
    if (!EXP.brainExt || !genome.ext?.length) return {}
    const z = extSize(genome.ext)
    return { xs: buildExt(genome.ext), extCost: z.neurons * EXP.extCostN + z.conns * EXP.extCostC }
  }

  /** F4: i canali che legge solo l'estensione, scritti in `sn` da `at` in poi (EXT_SENSES valori in [-1,1]). */
  private fillExtSenses(c: Creature, sn: Float64Array, at: number, nBest: number, range: number): void {
    // 0-1: carne più vicina (direzione, vicinanza); 2: sto digerendo
    let mSin = 0
    let mNear = 0
    if (EXP.meat) {
      let bd = range * range
      let bx = 0
      let by = 0
      this.fGrid.query(c.x, c.y, range, (j) => {
        if (this.food[j]?.kind !== 3) return
        const dx = this.fx[j] - c.x
        const dy = this.fy[j] - c.y
        const d2 = dx * dx + dy * dy
        if (d2 < bd) {
          bd = d2
          bx = dx
          by = dy
        }
      })
      if (bd < range * range) {
        mSin = Math.sin(Math.atan2(by, bx) - c.angle)
        mNear = 1 - Math.sqrt(bd) / range
      }
    }
    sn[at] = mSin
    sn[at + 1] = mNear
    sn[at + 2] = (c.digestUntil ?? 0) > this.tick ? 1 : 0
    // 3-5: il vicino più prossimo: quanto mi somiglia, quanto è più grosso di me, quanto è allo stremo
    const o = nBest >= 0 ? this.creatures[nBest] : undefined
    sn[at + 3] = o ? 1 - 2 * Math.min(1, bodyDistance(c.genome.body, o.genome.body)) : 0
    sn[at + 4] = o ? o.genome.body[G.size] - c.genome.body[G.size] : 0
    sn[at + 5] = o ? 1 - o.energy / o.traits.maxEnergy : 0
    // 6: la mia età; 7: la stagione
    sn[at + 6] = Math.min(1, c.age / this.lifespanOf(c)) * 2 - 1
    sn[at + 7] = (this.season() / 3) * 2 - 1
    // F6: il clima del posto (senza clima per regioni restano a zero). 8: acqua nel suolo; 9: temperatura;
    // 10: da che parte tira il vento rispetto a dove guardo, per la sua forza; 11: un fulmine caduto vicino da poco
    const cl = this.climate
    if (cl) {
      sn[at + 8] = cl.soilAt(c.x, c.y) * 2 - 1
      const summer = [0.5, 1, 0.5, 0][this.season()]
      const ci = Math.min(cl.rows - 1, Math.max(0, Math.floor(c.y / cl.cell))) * cl.cols + Math.min(cl.cols - 1, Math.max(0, Math.floor(c.x / cl.cell)))
      sn[at + 9] = cl.tempOf(ci, summer, 1 - this.darkness()) * 2 - 1
      const w = cl.windAt(cl.t)
      sn[at + 10] = Math.sin(w.angle - c.angle) * w.speed
      let flash = 0
      for (const s of this.recentStrikes) {
        const d = Math.hypot(s.x - c.x, s.y - c.y)
        // si sente fino a 700 unità e per dieci secondi, sempre più debole
        const f = (1 - d / 700) * (1 - (this.tick - s.tick) / STRIKE_MEMORY)
        if (f > flash) flash = f
      }
      sn[at + 11] = flash
    } else sn[at + 8] = sn[at + 9] = sn[at + 10] = sn[at + 11] = 0
  }

  /** Vita massima: i corpi grandi vivono più a lungo. */
  private lifespanOf(c: Creature): number {
    return CONFIG.MAX_AGE_TICKS * (0.75 + 0.5 * c.genome.body[G.size])
  }

  private emit(e: SimEvent): void {
    // se nessuno drena gli eventi (test, strumenti) non devono crescere senza limite
    if (this.events.length >= 50000) this.events.splice(0, 10000)
    this.events.push(e)
  }

  // ------------------------------------------------------------------ tick

  step(): void {
    this.tick++
    const dark = this.darkness()
    if (this.lights.length) this.lights = this.lights.filter((l) => l.until > this.tick)

    this.stepClimate()
    if (this.veg) this.stepVegetation()
    if (this.plants && this.tick % CONFIG.TICKS_PER_SECOND === 0) this.stepPlants()
    this.stepNicheRescue()
    this.stepCulture()
    if (EXP.walls || EXP.itemWear > 0) this.stepWalls()
    if (EXP.memory) this.stepPlaces()
    // cibo: cresce di più di giorno, di più in primavera, quasi niente nella siccità
    this.foodAcc += CONFIG.FOOD_SPAWN_PER_TICK * this.foodScale * (1.15 - dark * 0.5) * this.foodFactor()
    while (this.foodAcc >= 1) {
      this.foodAcc -= 1
      this.spawnFood()
    }

    // il cibo vecchio appassisce (controllato a rotazione per non pesare)
    if (this.tick % 15 === 0) {
      const life = CONFIG.FOOD_LIFE_TICKS
      // le bacche durano di più dell'erba (EXP.berryLife): una scorta sui cespugli per l'inverno
      const lifeOf = (f: Food) => (f.kind === 3 ? EXP.carcassLife : f.kind === 2 ? life * EXP.berryLife : life)
      if (this.food.some((f) => this.tick - f.t > lifeOf(f))) this.food = this.food.filter((f) => this.tick - f.t <= lifeOf(f))
    }

    this.stepItems()
    this.stepFruits()
    this.stepPredators(dark)
    this.stepProwlers(dark)
    if (this.tick % CONFIG.NEST_EVERY_TICKS === 0) this.updateNests()

    const cs = this.creatures
    const n = cs.length
    for (let i = 0; i < n; i++) {
      this.cx[i] = cs[i].x
      this.cy[i] = cs[i].y
    }
    this.cGrid.rebuild(n, this.cx, this.cy)
    const fs = this.food
    for (let i = 0; i < fs.length; i++) {
      this.fx[i] = fs[i].x
      this.fy[i] = fs[i].y
    }
    this.fGrid.rebuild(fs.length, this.fx, this.fy)

    const eaten = new Uint8Array(fs.length)
    const prevSignals = this.signals
    this.signals = []
    if (prevSignals.length) {
      if (!this.sGrid || this.sGrid.width !== this.width) this.sGrid = new Grid(this.width, this.height, CONFIG.GRID_CELL, 256)
      if (this.sx.length < prevSignals.length) {
        this.sx = new Float64Array(prevSignals.length * 2)
        this.sy = new Float64Array(prevSignals.length * 2)
      }
      for (let i = 0; i < prevSignals.length; i++) {
        this.sx[i] = prevSignals[i].x
        this.sy[i] = prevSignals[i].y
      }
      this.sGrid.rebuild(prevSignals.length, this.sx, this.sy)
    }

    for (let i = 0; i < n; i++) this.live(cs[i], i, dark, eaten, prevSignals)

    if (eaten.some((v) => v)) this.food = fs.filter((_, i) => !eaten[i])

    this.reproduce()
    this.cull()

    while (this.creatures.length < CONFIG.MIN_POPULATION) this.spawnRandomCreature(true)

    if (this.tick % CONFIG.SPECIES_EVERY_TICKS === 0) this.updateSpecies()
  }

  private live(c: Creature, idx: number, dark: number, eaten: Uint8Array, heard: Signal[]): void {
    const t = c.traits
    const L = brainLayout()
    const { inp, out } = this.brainBuffers()
    const sight = t.vision * (1 - 0.45 * dark)
    const smell = t.antennae ? t.hearing * 0.6 : 0
    const foodRange = Math.max(sight, smell)

    // --- sensi: cibo più vicino non ancora mangiato
    let fBest = -1
    let fD2 = foodRange * foodRange
    if (this.veg && EXP.taste) {
      // P4, gusto: si punta il cibo che rende di più per il proprio corpo (vicino e adatto), si ignora
      // quello che nutre poco. Senza questo un goloso non può cercare le bacche e le nicchie non si separano.
      const b = c.genome.body
      const mt = EXP.meat ? b[G.meat] : 0
      // F3: chi sta digerendo non cerca altra carne
      const ys = [foodYield(b[G.diet], b[G.sweet], 0, mt), foodYield(b[G.diet], b[G.sweet], 1, mt), foodYield(b[G.diet], b[G.sweet], 2, mt) * EXP.berryEnergy, EXP.meat && (c.digestUntil ?? 0) <= this.tick ? foodYield(0, 0, 3, mt) : 0]
      const top = Math.max(ys[0], ys[1], ys[2], ys[3])
      // fame: sotto metà energia la schizzinosità cala fino a zero, così uno specialista sopravvive
      // all'inverno con cibo di ripiego invece di morire accanto all'erba (EXP.hungerTaste)
      const tm = EXP.hungerTaste ? EXP.tasteMin * Math.min(1, c.energy / (0.5 * t.maxEnergy)) : EXP.tasteMin
      let bestScore = Infinity
      this.fGrid.query(c.x, c.y, foodRange, (j) => {
        if (eaten[j]) return
        const y0 = ys[this.food[j]?.kind ?? 0]
        if (y0 < top * tm || y0 <= 0) return
        // P5b: una pianta difesa vale meno nella scelta (ma non viene scartata: è una preferenza, non un divieto)
        const df = this.food[j]?.def
        const y = df ? y0 * (1 - 0.6 * df * (1 - 0.5 * t.armor)) : y0
        const dx = this.fx[j] - c.x
        const dy = this.fy[j] - c.y
        const d2 = dx * dx + dy * dy
        if (d2 > foodRange * foodRange) return
        const score = d2 / (y * y)
        if (score < bestScore) {
          bestScore = score
          fD2 = d2
          fBest = j
        }
      })
    } else
      this.fGrid.query(c.x, c.y, foodRange, (j) => {
        if (eaten[j]) return
        const dx = this.fx[j] - c.x
        const dy = this.fy[j] - c.y
        const d2 = dx * dx + dy * dy
        if (d2 < fD2) {
          fD2 = d2
          fBest = j
        }
      })

    // --- partner pronto (simile), e vicino qualsiasi
    let mBest = -1
    let mScore = Infinity
    let nBest = -1
    let nD2 = sight * sight
    const scan = sight + 160 * dark
    this.cGrid.query(c.x, c.y, scan, (j) => {
      if (j === idx) return
      const o = this.creatures[j]
      const dx = o.x - c.x
      const dy = o.y - c.y
      const d2 = dx * dx + dy * dy
      if (d2 < nD2) {
        nD2 = d2
        nBest = j
      }
      // di notte le macchie luminose rendono visibili da più lontano
      const visible = sight + o.traits.glow * (1 - o.traits.camo) * dark * 160
      if (o.wantsMate && o.age > CONFIG.MATURITY_TICKS && d2 < visible * visible && d2 < mScore) {
        if (bodyDistance(c.genome.body, o.genome.body) < 0.45 && Math.abs(c.genome.body[G.diet] - o.genome.body[G.diet]) < (EXP.dietMate || CONFIG.DIET_MATE) && this.sameTaste(c, o)) {
          mScore = d2
          mBest = j
        }
      }
    })

    // --- udito: segnale più forte del tick precedente
    let hLoud = 0
    let hPitch = 0
    let hSin = 0
    let hDeg = -1
    let hFrom = -1
    // F1: i segnali stanno in una griglia (prima si scorrevano tutti per ogni creatura: costo quadratico nei mondi grandi).
    // Stesso risultato di prima: vince il più forte e, a parità esatta, quello emesso per primo.
    let hIdx = -1
    if (heard.length)
      this.sGrid.query(c.x, c.y, t.hearing, (j) => {
        const s = heard[j]
        if (s.id === c.id) return
        const dx = s.x - c.x
        const dy = s.y - c.y
        const d = Math.sqrt(dx * dx + dy * dy)
        if (d > t.hearing) return
        const loud = 1 - d / t.hearing
        if (loud > hLoud || (loud === hLoud && hIdx >= 0 && j < hIdx)) {
          hIdx = j
          hLoud = loud
          hDeg = s.degree
          hFrom = s.id
          hPitch = (s.degree / (SCALE_DEGREES - 1)) * 2 - 1
          hSin = Math.sin(Math.atan2(dy, dx) - c.angle)
        }
      })

    // --- luce dal cielo (intervento umano) più vicina
    let sky: Light | null = null
    let skyD = Infinity
    for (const l of this.lights) {
      const d = Math.hypot(l.x - c.x, l.y - c.y)
      const range = l.r + sight
      if (d < range && d < skyD) {
        skyD = d
        sky = l
      }
    }

    const rel = (tx: number, ty: number, range: number, base: number) => {
      const dx = tx - c.x
      const dy = ty - c.y
      const a = Math.atan2(dy, dx) - c.angle
      inp[base] = Math.sin(a)
      inp[base + 1] = Math.cos(a)
      inp[base + 2] = 1 - Math.sqrt(dx * dx + dy * dy) / range
    }

    inp[IN.bias] = 1
    inp[IN.energy] = c.energy / t.maxEnergy
    if (fBest >= 0) rel(this.fx[fBest], this.fy[fBest], foodRange, IN.foodSin)
    else inp[IN.foodSin] = inp[IN.foodCos] = inp[IN.foodNear] = 0
    if (mBest >= 0) rel(this.creatures[mBest].x, this.creatures[mBest].y, scan, IN.mateSin)
    else inp[IN.mateSin] = inp[IN.mateCos] = inp[IN.mateNear] = 0
    if (nBest >= 0) rel(this.creatures[nBest].x, this.creatures[nBest].y, sight, IN.crowdSin)
    else inp[IN.crowdSin] = inp[IN.crowdCos] = inp[IN.crowdNear] = 0
    inp[IN.inWater] = c.inWater ? 1 : 0
    inp[IN.darkness] = dark
    inp[IN.heardLoud] = hLoud
    inp[IN.heardPitch] = hPitch
    inp[IN.heardSin] = hSin
    inp[IN.heardValue] = hDeg >= 0 ? c.assoc[hDeg] * 2 - 1 : 0
    if (sky) {
      inp[IN.skySin] = Math.sin(Math.atan2(sky.y - c.y, sky.x - c.x) - c.angle)
      inp[IN.skyNear] = Math.max(0, 1 - skyD / (sky.r + sight))
      if (skyD < sky.r) this.cult.near[sky.food ? 0 : 1]++
    } else inp[IN.skySin] = inp[IN.skyNear] = 0
    inp[IN.skyValue] = c.skyValue * 2 - 1
    // tatto: tre baffi a ventaglio, lunghi quanto il corpo permette di "sentire" in anticipo
    const reach = 18 + t.radius * 2 + (t.antennae ? 16 : 0)
    inp[IN.feelL] = this.feel(c, c.angle - 0.65, reach)
    inp[IN.feelC] = this.feel(c, c.angle, reach)
    inp[IN.feelR] = this.feel(c, c.angle + 0.65, reach)
    inp[IN.waterAhead] = this.isWater(c.x + Math.cos(c.angle) * reach, c.y + Math.sin(c.angle) * reach) ? 1 : -1
    inp[IN.touch] = c.touched ? 1 : 0
    inp[IN.speedNow] = Math.min(1, Math.hypot(c.vx, c.vy) / 4)
    inp[IN.spinNow] = Math.max(-1, Math.min(1, c.spin * 4))
    // --- emozioni: decadono; la paura sale con le Ombre vicine, l'affetto con i propri simili accanto
    const pred = this.nearestPredator(c, sight + (t.antennae ? 60 : 0))
    c.fear = Math.max(c.fear * 0.97, pred.near)
    c.pain *= 0.94
    if (nBest >= 0 && nD2 < 900 && this.creatures[nBest].species === c.species) c.affection = Math.min(1, c.affection + 0.004)
    else c.affection *= 0.997
    c.inNest = this.nestAt(c.x, c.y)
    const item = c.carrying < 0 ? this.nearestItem(c, sight * 0.8) : this.nearestItem(c, 40)
    const fruit = this.nearestFruit(c, sight * 1.4)
    inp[IN.fear] = c.fear
    inp[IN.pain] = c.pain
    inp[IN.affection] = c.affection
    inp[IN.carrying] = c.carrying >= 0 ? 1 : 0
    inp[IN.itemSin] = item.sin
    inp[IN.itemNear] = item.near
    inp[IN.fruitSin] = fruit.sin
    inp[IN.fruitNear] = fruit.near
    inp[IN.predSin] = pred.sin
    inp[IN.predNear] = pred.near
    inp[IN.inNest] = c.inNest ? 1 : 0
    inp[IN.mem0] = c.mem0
    inp[IN.mem1] = c.mem1

    if (L.v7) {
      // 8.4: sensi nuovi (seguire e luoghi arrivano con 8.3 e 8.6; la fertilità del suolo è già qui)
      const v = this.veg
      inp[IN7.fertility] = v ? v.fert[v.cellAt(c.x, c.y)] * 2 - 1 : 0
      // seguire: il leader più vicino a portata d'udito (8.3); memoriali e luoghi arrivano con 8.6
      inp[IN7.followSin] = inp[IN7.followNear] = 0
      if (this.leaders.size) {
        let bd = t.hearing * t.hearing
        let bl: Creature | null = null
        for (const id of this.leaders) {
          if (id === c.id) continue
          const l = this.creatures.find((o) => o.id === id)
          if (!l) continue
          const d2 = (l.x - c.x) ** 2 + (l.y - c.y) ** 2
          if (d2 < bd) (bd = d2), (bl = l)
        }
        if (bl) {
          inp[IN7.followSin] = Math.sin(Math.atan2(bl.y - c.y, bl.x - c.x) - c.angle)
          inp[IN7.followNear] = 1 - Math.sqrt(bd) / t.hearing
        }
      }
      inp[IN7.memorialNear] = inp[IN7.landmarkNear] = 0
      if (EXP.memory) {
        let bm = sight * sight
        for (const m of this.memorials) {
          // i lontani si scartano subito (stesso risultato, meno conti: nei mondi grandi sono quasi tutti lontani)
          const dx = m.x - c.x
          if (dx > sight || dx < -sight) continue
          const d2 = dx ** 2 + (m.y - c.y) ** 2
          if (d2 < bm) bm = d2
        }
        if (bm < sight * sight) inp[IN7.memorialNear] = 1 - Math.sqrt(bm) / sight
        let bp = sight * sight
        for (const p of this.places) {
          const d2 = (p.x - c.x) ** 2 + (p.y - c.y) ** 2
          if (d2 < bp) bp = d2
        }
        if (bp < sight * sight) inp[IN7.landmarkNear] = 1 - Math.sqrt(bp) / sight
      }
      if (c.xs && c.xs.n > 0) {
        // F4: nucleo, poi estensione (che legge sensi, nucleo e sé stessa al tick prima), poi le uscite sommate
        const core = thinkV7Hidden(c.genome.brain, inp)
        const sn = this.extSenses
        sn.set(inp)
        this.fillExtSenses(c, sn, N_IN7, nBest, foodRange)
        const extra = this.extExtra
        extra.fill(0)
        extThink(c.xs, sn, core, extra)
        thinkV7Out(c.genome.brain, out, extra)
        // apprendimento in vita: il premio del boccone appena mangiato, la pena di un morso appena preso
        const rew = (c.reward ?? 0) - (c.pain > 0.9 ? 1 : 0)
        if (rew !== 0) extLearn(c.xs, rew)
        c.reward = 0
      } else thinkV7(c.genome.brain, inp, out)
    } else think(c.genome.brain, inp, out)
    // P1: istinto di corteggiamento. Nel periodo fertile, con un partner compatibile in vista, la creatura
    // tende a girarsi e andargli incontro; il cervello resta libero (si mescola, non si sostituisce).
    if (EXP.mating === 'estrus' && EXP.courtDrive > 0 && (c.estrus ?? 0) > 0 && mBest >= 0 && pred.near < 0.2) {
      const k = EXP.courtDrive
      out[OUT.turn] = out[OUT.turn] * (1 - k) + k * Math.max(-1, Math.min(1, inp[IN.mateSin] * 3))
      out[OUT.speed] = Math.max(out[OUT.speed], k * 0.6)
    }

    c.mem0 = out[OUT.mem0]
    c.mem1 = out[OUT.mem1]

    // --- apprendimento: un suono o una luce non seguiti da cibo perdono valore
    if (c.pendingNote >= 0 && this.tick - c.pendingNoteAt > LEARN_WINDOW) {
      c.assoc[c.pendingNote] -= UNLEARN_RATE * c.assoc[c.pendingNote]
      c.pendingNote = -1
    }
    if (c.pendingSkyAt >= 0 && this.tick - c.pendingSkyAt > SKY_WINDOW) {
      c.skyValue -= UNLEARN_RATE * c.skyValue
      c.pendingSkyAt = -1
    }
    if (hDeg >= 0) {
      c.pendingNote = hDeg
      c.pendingNoteAt = this.tick
      // --- cultura: chi sente spesso un richiamo "che funziona" finisce per adottarlo
      if (c.assoc[hDeg] > 0.55 && c.song !== hDeg && this.rng.chance(IMITATION_CHANCE)) {
        c.song = hDeg
        // 8.3: chi viene imitato guadagna prestigio; si ricorda da chi si è imparato (genealogia dei canti)
        c.songFrom = hFrom
        const teacher = this.creatures.find((o) => o.id === hFrom)
        if (teacher) teacher.prestige += 1
        this.winImitations++
        this.emit({ t: 'imitate', id: c.id, from: hFrom, degree: hDeg })
      }
    }
    if (sky && c.pendingSkyAt < 0) c.pendingSkyAt = this.tick
    c.age++
    if (c.mateCooldown > 0) c.mateCooldown--
    if (c.signalCooldown > 0) c.signalCooldown--
    if (c.actCooldown > 0) c.actCooldown--

    // --- azioni
    c.sleeping = out[OUT.sleep] > 0.35
    // 8.4: ogni neurone attivo oltre i 14 di base costa energia
    let cost = t.basalCost + (L.v7 ? (c.neurons - 14) * 0.0015 : 0) + (c.extCost ?? 0)
    if (c.sleeping) {
      cost *= c.inNest ? 0.3 : 0.45
      c.wantsMate = false
      // chi si addormenta in corsa si ferma piano
      c.vx *= 0.6
      c.vy *= 0.6
      c.spin = 0
      this.move(c, nBest)
    } else {
      // --- corpo: il cervello non sposta la creatura, la SPINGE.
      // Massa, inerzia e attrito (diverso a terra e in acqua) fanno il resto.
      const water = c.inWater
      const steer = water ? t.waterTurn : t.landTurn
      c.spin = c.spin * 0.55 + (out[OUT.turn] * steer) / t.mass
      c.angle += c.spin
      if (c.angle > Math.PI) c.angle -= TAU
      else if (c.angle < -Math.PI) c.angle += TAU
      const throttle = Math.max(0, out[OUT.speed]) // indietro non si va: si frena e si gira
      const power = throttle * (water ? t.waterPower : t.landPower)
      c.vx += (Math.cos(c.angle) * power) / t.mass
      c.vy += (Math.sin(c.angle) * power) / t.mass
      const drag = water ? CONFIG.WATER_DRAG : CONFIG.LAND_DRAG
      c.vx *= drag
      c.vy *= drag
      this.move(c, nBest)
      // costo: lavoro muscolare (spinta) + sforzo di sterzare; i grossi pagano di più
      cost += power * 0.013 * t.mass + Math.abs(c.spin) * 0.02
      if (c.touched) cost += 0.04

      // mangia se tocca il cibo
      if (fBest >= 0 && !eaten[fBest]) {
        const dx = this.fx[fBest] - c.x
        const dy = this.fy[fBest] - c.y
        const reach = t.radius + 5
        if (dx * dx + dy * dy < reach * reach) {
          eaten[fBest] = 1
          const fw = this.food[fBest]?.water ?? false
          const fk = this.food[fBest]?.kind
          if (this.veg && fk !== undefined) {
            this.onEat?.(c, fk)
            // P5b: la pianta decide quanto nutre e quanto si difende; mangiarla la consuma
            let plantMul = 1
            const pid = this.food[fBest]?.plantId
            const plant = pid !== undefined && this.plants ? this.plants.byId(pid) : undefined
            if (plant) {
              const pg = plant.genes
              plantMul = 0.6 + 0.8 * pg[PG.nutrition]
              if (fk === 2) plantMul *= 0.6 + 0.8 * pg[PG.sweet]
              c.energy -= 6 * pg[PG.defense] * (1 - 0.5 * c.traits.armor)
              // cogliere un frutto non ferisce la pianta (anzi, ne sparge i semi); brucare l'erba sì
              if (fk === 2) plant.energy -= 1.5
              else {
                plant.energy -= 4
                plant.size = Math.max(0.02, plant.size - 0.04)
              }
            }
            const gainE = CONFIG.FOOD_ENERGY * (fk === 2 ? EXP.berryEnergy : 1) * plantMul * foodYield(c.genome.body[G.diet], c.genome.body[G.sweet], fk, EXP.meat ? c.genome.body[G.meat] : 0)
            c.energy = Math.min(t.maxEnergy, c.energy + gainE)
            if (c.xs) c.reward = (c.reward ?? 0) + gainE / CONFIG.FOOD_ENERGY
            if (fk === 3) {
              c.digestUntil = Math.max(c.digestUntil ?? 0, this.tick) + Math.round(gainE * EXP.digest)
              this.winScavenged++
              this.totalScavenged++
            }
            this.veg.enrich(c.x, c.y, 0.004)
            if (fk === 2) {
              c.seedAt = this.tick + 450
              if (plant) c.seedGenes = plant.genes
            }
          } else c.energy = Math.min(t.maxEnergy, c.energy + CONFIG.FOOD_ENERGY * dietYield(c.genome.body[G.diet], fw))
          if (EXP.freqDep > 0) {
            this.eatW = this.eatW * 0.999 + (fw ? 1 : 0)
            this.eatL = this.eatL * 0.999 + (fw ? 0 : 1)
          }
          c.eaten++
          // ricompensa: il suono sentito poco prima e la luce vista poco prima "portano cibo"
          if (c.pendingNote >= 0) {
            c.assoc[c.pendingNote] += LEARN_RATE * (1 - c.assoc[c.pendingNote])
            c.pendingNote = -1
          }
          if (c.pendingSkyAt >= 0) {
            c.skyValue += LEARN_RATE * (1 - c.skyValue)
            c.pendingSkyAt = -1
          }
        }
      }

      const wants = out[OUT.mate] > 0 && c.age > CONFIG.MATURITY_TICKS
      if (EXP.mating === 'estrus') {
        // P1: la voglia dura qualche secondo (periodo fertile), così due creature hanno il tempo di incontrarsi
        if (wants) c.estrus = EXP.estrusTicks
        else if ((c.estrus ?? 0) > 0) c.estrus!--
        c.wantsMate = (c.estrus ?? 0) > 0
      } else c.wantsMate = wants
      if (c.wantsMate) this.mateDiag.want++

      cost += this.act(c, out, item.idx, fruit.idx, nBest, nD2)

      // voce
      if (out[OUT.signal] > 0.55 && c.signalCooldown === 0) {
        const brainNote = Math.round(((out[OUT.pitch] + 1) / 2) * 4)
        const degree = (c.song + brainNote) % SCALE_DEGREES
        this.signals.push({ id: c.id, x: c.x, y: c.y, degree })
        if (sky && skyD < sky.r) this.cult.sing[sky.food ? 0 : 1]++
        if (EXP.memory && fD2 > 60 * 60) {
          this.placeHeatAdd(c.x, c.y, 1)
          // 8.6c: chi canta vicino a un luogo con nome lo fa per la sua casata
          for (const p of this.places) if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 < 48 * 48) { (p.songs ??= {})[c.house] = (p.songs[c.house] ?? 0) + 1; break }
        }
        this.emit({ t: 'signal', id: c.id, x: Math.round(c.x), y: Math.round(c.y), degree, timbre: Math.round(c.genome.body[G.timbre] * 100) / 100 })
        c.signalCooldown = 45
        cost += 1.2
        this.winSignals++
        // contesto: c'era cibo vicino quando ha "parlato"?
        const ctx = fBest >= 0 && inp[IN.foodNear] > 0.5 ? 1 : 0
        this.miCounts[degree * 2 + ctx]++
        this.alarmCounts[degree * 2 + (pred.near > 0.2 ? 1 : 0)]++
        this.inviteCounts[degree * 2 + (fruit.near > 0.2 ? 1 : 0)]++
      }
    }
    if (c.carrying >= 0) {
      const it = this.items.find((i) => i.id === c.carrying)
      if (it) {
        it.x = c.x
        it.y = c.y
        cost += 0.008 * (it.kind === 0 ? 1.5 : 1)
      } else c.carrying = -1
    }
    // E4 (solo laboratorio): restare in acqua costa
    if (EXP.waterCost > 0 && c.inWater) cost += EXP.waterCost
    // F6 (gelo): nella neve alta camminare costa un quarto in più (chi nuota non la sente)
    if (EXP.frost && this.climate && !c.inWater && this.climate.snowAt(c.x, c.y) > SNOW_DEEP) cost *= 1.25
    c.energy -= cost
  }

  // ------------------------------------------------------------------ verbi

  /** Afferrare/posare, mordere, donare. Restituisce il costo energetico. */
  private act(c: Creature, out: Float64Array, itemIdx: number, fruitIdx: number, nBest: number, nD2: number): number {
    const t = c.traits
    let cost = 0
    // afferra o posa
    if (out[OUT.grab] > 0.5 && c.carrying < 0 && itemIdx >= 0) {
      const it = this.items[itemIdx]
      if (it.carriedBy < 0 && Math.hypot(it.x - c.x, it.y - c.y) < t.radius + 10) {
        it.carriedBy = c.id
        c.carrying = it.id
        cost += 0.05
      }
    } else if (out[OUT.grab] < -0.5 && c.carrying >= 0) {
      const it = this.items.find((i) => i.id === c.carrying)
      if (it) {
        // posa davanti a sé, se non è dentro un masso o in acqua
        let px = c.x + Math.cos(c.angle) * (t.radius + 4)
        let py = c.y + Math.sin(c.angle) * (t.radius + 4)
        // 8.6a: "costruire" (v7): il sasso va accanto al sasso libero più vicino, così nascono file e muri
        if (EXP.walls && brainLayout().v7 && out[OUT7.build] > 0.5 && it.kind === 0) {
          let best: Item | null = null
          let bd = 40 * 40
          for (const o of this.items) {
            if (o === it || o.kind !== 0 || o.carriedBy >= 0) continue
            const d2 = (o.x - c.x) ** 2 + (o.y - c.y) ** 2
            if (d2 < bd) (bd = d2), (best = o)
          }
          if (best) {
            const ang = Math.atan2(c.y - best.y, c.x - best.x)
            px = best.x + Math.cos(ang) * 13
            py = best.y + Math.sin(ang) * 13
          }
        }
        const ok = !this.isRock(px, py) && !this.isWater(px, py) && py > this.minY
        it.x = ok ? px : c.x
        it.y = ok ? py : c.y
        it.carriedBy = -1
        this.itemGridDirty = true
      }
      c.carrying = -1
    }
    if (c.actCooldown > 0) return cost
    // morso: prima i frutti (si aprono in due), poi gli altri
    if (out[OUT.bite] > 0.6) {
      c.actCooldown = 30
      cost += 1.1 * t.mass
      if (fruitIdx >= 0) {
        const f = this.fruits[fruitIdx]
        if (Math.hypot(f.x - c.x, f.y - c.y) < t.radius + 16) {
          f.hits++
          if (f.hitBy >= 0 && f.hitBy !== c.id && this.tick - f.hitAt <= CONFIG.FRUIT_TEAM_WINDOW) {
            this.openFruit(fruitIdx, [f.hitBy, c.id])
          } else {
            f.hitBy = c.id
            f.hitAt = this.tick
          }
          return cost
        }
      }
      // P6b: se un predatore è a portata, il morso va a lui
      if (EXP.predEvo && this.preyBitesPredator(c)) return cost
      if (nBest >= 0) {
        const o = this.creatures[nBest]
        const reach = t.radius + o.traits.radius + 4
        if (EXP.meat) {
          // F3: il morso fa danno secondo taglia e gene della carne; la corazza lo attutisce, gli aculei feriscono chi morde.
          // Rende in proporzione al gene (un erbivoro che morde disturba, non si nutre). Chi sta digerendo non morde.
          if (nD2 < reach * reach && !o.inNest && (c.digestUntil ?? 0) <= this.tick) {
            const m = c.genome.body[G.meat]
            const take = Math.min(o.energy, (4 + 5 * c.genome.body[G.size]) * (1 + 2 * m) * (1 - 0.6 * o.traits.armor))
            o.energy -= take
            const gainE = take * (0.1 + 0.6 * m)
            c.energy = Math.min(t.maxEnergy, c.energy + gainE) - 8 * o.traits.spines
            c.digestUntil = this.tick + Math.round(gainE * EXP.digest)
            if (o.energy <= 0) {
              o.bitten = true
              this.winKills++
              this.totalKills++
            }
            o.pain = 1
            o.fear = Math.min(1, o.fear + 0.4)
            c.bites++
            this.winBites++
            this.emit({ t: 'bite', id: c.id, target: o.id, x: Math.round(o.x), y: Math.round(o.y) })
          }
        } else if (nD2 < reach * reach && !o.inNest) {
          // il morso ruba energia: i grossi mordono più forte
          // rubare è possibile ma rende poco: metà dell'energia va persa nella lotta
          const take = Math.min(o.energy, 4 + 5 * c.genome.body[G.size])
          o.energy -= take
          c.energy = Math.min(t.maxEnergy, c.energy + take * 0.45)
          o.pain = 1
          o.fear = Math.min(1, o.fear + 0.4)
          c.bites++
          this.winBites++
          this.emit({ t: 'bite', id: c.id, target: o.id, x: Math.round(o.x), y: Math.round(o.y) })
        }
      }
      return cost
    }
    // dono: passa energia a chi ti è accanto (parenti o no: lo decide l'evoluzione)
    if (out[OUT.give] > 0.6 && nBest >= 0 && c.energy > t.maxEnergy * 0.5) {
      const o = this.creatures[nBest]
      const reach = t.radius + o.traits.radius + 6
      if (nD2 < reach * reach && o.energy < o.traits.maxEnergy * 0.9) {
        c.actCooldown = 30
        const gift = 10
        c.energy -= gift
        o.energy = Math.min(o.traits.maxEnergy, o.energy + gift * 0.9)
        c.affection = Math.min(1, c.affection + 0.2)
        o.affection = Math.min(1, o.affection + 0.25)
        c.gifts++
        this.winGifts++
        this.emit({ t: 'give', id: c.id, target: o.id, x: Math.round(o.x), y: Math.round(o.y) })
      }
    }
    return cost
  }

  private openFruit(idx: number, by: number[]): void {
    const f = this.fruits[idx]
    for (let i = 0; i < CONFIG.FRUIT_FOOD; i++) {
      const a = (i / CONFIG.FRUIT_FOOD) * TAU
      const x = f.x + Math.cos(a) * 14
      const y = f.y + Math.sin(a) * 9
      if (!this.isRock(x, y)) this.food.push({ x, y, water: this.isWater(x, y), t: this.tick })
    }
    this.fruits.splice(idx, 1)
    this.winFruits++
    this.emit({ t: 'fruit', by, x: Math.round(f.x), y: Math.round(f.y) })
  }

  // ------------------------------------------------------------------ oggetti, frutti, nidi, Ombre

  /** griglia degli oggetti liberi: si ricostruisce solo quando un oggetto viene posato o creato */
  private itemCells: number[][] = []
  private itemCols = 0
  private itemGridDirty = true
  private itemUsed: number[] = []
  private buildItemGrid(): void {
    const cs = 64
    this.itemCols = Math.ceil(this.width / cs)
    const n = this.itemCols * Math.ceil(this.height / cs)
    if (this.itemCells.length !== n) this.itemCells = Array.from({ length: n }, () => [])
    else for (const k of this.itemUsed) this.itemCells[k].length = 0 // si svuotano solo le celle usate: il mondo grande è quasi tutto vuoto
    this.itemUsed.length = 0
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]
      if (it.carriedBy >= 0) continue
      const cx = Math.min(this.itemCols - 1, Math.max(0, Math.floor(it.x / cs)))
      const cy = Math.min(n / this.itemCols - 1, Math.max(0, Math.floor(it.y / cs)))
      const cell = this.itemCells[cy * this.itemCols + cx]
      if (cell.length === 0) this.itemUsed.push(cy * this.itemCols + cx)
      cell.push(i)
    }
    this.itemGridDirty = false
  }

  private nearestItem(c: Creature, range: number): { idx: number; sin: number; near: number } {
    if (this.itemGridDirty) this.buildItemGrid()
    let best = -1
    let bd = range * range
    const its = this.items
    const cs = 64
    const rows = this.itemCells.length / this.itemCols
    const x0 = Math.max(0, Math.floor((c.x - range) / cs))
    const x1 = Math.min(this.itemCols - 1, Math.floor((c.x + range) / cs))
    const y0 = Math.max(0, Math.floor((c.y - range) / cs))
    const y1 = Math.min(rows - 1, Math.floor((c.y + range) / cs))
    // stesso risultato della scansione completa: distanza minima, a parità vince l'indice più basso
    for (let gy = y0; gy <= y1; gy++)
      for (let gx = x0; gx <= x1; gx++) {
        const cell = this.itemCells[gy * this.itemCols + gx]
        for (let k = 0; k < cell.length; k++) {
          const i = cell[k]
          const it = its[i]
          if (it.carriedBy >= 0) continue
          const dx = it.x - c.x
          const dy = it.y - c.y
          const d2 = dx * dx + dy * dy
          if (d2 < bd || (d2 === bd && best >= 0 && i < best)) {
            bd = d2
            best = i
          }
        }
      }
    if (best < 0) return { idx: -1, sin: 0, near: 0 }
    const it = its[best]
    return { idx: best, sin: Math.sin(Math.atan2(it.y - c.y, it.x - c.x) - c.angle), near: 1 - Math.sqrt(bd) / range }
  }

  private nearestFruit(c: Creature, range: number): { idx: number; sin: number; near: number } {
    let best = -1
    let bd = range * range
    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i]
      const d2 = (f.x - c.x) ** 2 + (f.y - c.y) ** 2
      if (d2 < bd) {
        bd = d2
        best = i
      }
    }
    if (best < 0) return { idx: -1, sin: 0, near: 0 }
    const f = this.fruits[best]
    return { idx: best, sin: Math.sin(Math.atan2(f.y - c.y, f.x - c.x) - c.angle), near: 1 - Math.sqrt(bd) / range }
  }

  private nearestPredator(c: Creature, range: number): { sin: number; near: number } {
    let bd = range * range
    let bp: Predator | null = null
    for (const p of this.prowlers.length ? [...this.predators, ...this.prowlers] : this.predators) {
      if (p.hidden) continue
      const d2 = (p.x - c.x) ** 2 + (p.y - c.y) ** 2
      if (d2 < bd) {
        bd = d2
        bp = p
      }
    }
    if (!bp) return { sin: 0, near: 0 }
    return { sin: Math.sin(Math.atan2(bp.y - c.y, bp.x - c.x) - c.angle), near: 1 - Math.sqrt(bd) / range }
  }

  nestAt(x: number, y: number): boolean {
    const r2 = CONFIG.NEST_RADIUS * CONFIG.NEST_RADIUS
    for (const n of this.nests) if ((n.x - x) ** 2 + (n.y - y) ** 2 < r2) return true
    return false
  }

  /** Sassi vicino ai massi, rametti vicino alle piante: la materia prima compare piano. */
  private stepItems(): void {
    if (this.tick % CONFIG.ITEM_SPAWN_EVERY !== 0 || this.items.length >= CONFIG.MAX_ITEMS) return
    const r = this.rng
    const land = this.patches.filter((p) => !p.water)
    if (!land.length) return
    const p = r.pick(land)
    const x = p.x + r.gauss() * p.r * 1.2
    const y = p.y + r.gauss() * p.r * 0.8
    if (x < 10 || x > this.width - 10 || y < this.minY + 4 || y > this.height - 10) return
    if (this.isRock(x, y) || this.isWater(x, y)) return
    this.items.push({ id: this.nextItemId++, kind: r.chance(0.5) ? 0 : 1, x, y, carriedBy: -1 })
    this.itemGridDirty = true
  }

  private stepFruits(): void {
    if (this.fruits.length && this.tick % 15 === 0) {
      this.fruits = this.fruits.filter((f) => this.tick - f.born < CONFIG.FRUIT_LIFE_TICKS)
    }
    if (this.fruits.length >= CONFIG.MAX_FRUITS || !this.rng.chance(CONFIG.FRUIT_SPAWN_CHANCE)) return
    // nasce in una zona di terra in piena fioritura
    let best = -1
    let bv = 0.5
    for (let i = 0; i < this.patches.length; i++) {
      if (this.patches[i].water) continue
      const v = this.bloom(i) + this.rng.next() * 0.3
      if (v > bv) {
        bv = v
        best = i
      }
    }
    if (best < 0) return
    const p = this.patches[best]
    const x = p.x + this.rng.gauss() * p.r * 0.5
    const y = p.y + this.rng.gauss() * p.r * 0.4
    if (this.blocked(x, y, 10) || this.isWater(x, y)) return
    this.fruits.push({ x, y, born: this.tick, hitBy: -1, hitAt: 0, hits: 0 })
  }

  /** Le Ombre escono quando fa buio, cacciano chi è fuori dai nidi, se ne vanno all'alba. */
  private stepPredators(dark: number): void {
    if (EXP.predEvo) return this.stepPredEvo(dark, 'shade')
    const r = this.rng
    const maxPred = this.climateEvent?.kind === 'longnight' && this.tick >= this.climateEvent.from ? CONFIG.MAX_PREDATORS * 2 : CONFIG.MAX_PREDATORS
    if (dark > 0.62 && this.predators.length < maxPred && r.chance(0.004)) {
      const left = r.chance(0.5)
      const x = left ? 12 : this.width - 12
      const y = r.range(this.minY + 30, this.height - 30)
      if (!this.blocked(x, y, 10)) this.predators.push({ id: this.nextPredId++, x, y, angle: left ? 0 : Math.PI, rest: 0 })
    }
    if (dark < 0.35 && this.predators.length) {
      // all'alba si dissolvono
      this.predators = this.predators.filter(() => !r.chance(0.01))
    }
    for (const p of this.predators) this.hunt(p, 'shade')
  }

  /** Le Prowlers girano di giorno, a terra: chi sta in acqua o nei nidi è al sicuro. */
  private stepProwlers(dark: number): void {
    if (EXP.predEvo) return this.stepPredEvo(dark, 'prowler')
    const r = this.rng
    if (dark < 0.3 && this.prowlers.length < CONFIG.MAX_PROWLERS && r.chance(CONFIG.PROWLER_SPAWN_CHANCE)) {
      const top = r.chance(0.5)
      const x = r.range(60, this.width - 60)
      const y = top ? this.minY + 14 : this.height - 14
      if (!this.blocked(x, y, 10) && !this.isWater(x, y)) this.prowlers.push({ id: this.nextPredId++, x, y, angle: top ? Math.PI / 2 : -Math.PI / 2, rest: 0 })
    }
    if (dark > 0.55 && this.prowlers.length) this.prowlers = this.prowlers.filter(() => !r.chance(0.01))
    for (const p of this.prowlers) this.hunt(p, 'prowler')
  }

  private hunt(p: Predator, kind: 'shade' | 'prowler'): void {
    const r = this.rng
    {
      if (p.rest > 0) {
        p.rest--
        return
      }
      const shade = kind === 'shade'
      const tr = p.genes ? predTraits(p, kind) : null
      // bersaglio: la creatura più vicina, sveglia o addormentata, fuori dai nidi e fuori dall'acqua
      let target: Creature | null = null
      const sightV = tr ? tr.sight : CONFIG.PREDATOR_SIGHT
      const sight2 = sightV * sightV
      let bd = sight2
      let bs = Infinity
      const img = shade ? this.shadeImage : this.prowlerImage
      for (const c of this.creatures) {
        if (c.inNest || c.inWater) continue
        // P6b: dentro un cespuglio fitto non si è visti (rifugio dei frugivori, come l'acqua per gli acquatici)
        if (EXP.shrubRefuge && this.veg && this.veg.shrub[this.veg.cellAt(c.x, c.y)] > EXP.refugeMin) continue
        // stranieri appena arrivati: non rientrano nell'immagine di ricerca, per qualche minuto non vengono cacciati
        if (c.newcomer !== undefined && c.newcomer > this.tick) continue
        const d2 = (c.x - p.x) ** 2 + (c.y - p.y) ** 2
        // P6: chi si mimetizza si vede da più vicino
        if (d2 >= sight2 * (1 - 0.6 * c.traits.camo) ** 2) continue
        // chi somiglia alle ultime prede "sembra più vicino": le Ombre cercano ciò che conoscono
        const f = img ? 1 + (tr ? tr.image : CONFIG.SEARCH_IMAGE) * bodyDistanceArr(c.genome.body, img) : 1
        let score = d2 * f * f
        // P6b: i timidi evitano chi è armato (aculei, corazza); gli audaci no
        if (tr && c.traits.spines + c.traits.armor > 0.3) score *= 1 + 3 * (1 - tr.bold)
        if (score < bs) {
          bs = score
          bd = d2
          target = c
        }
      }
      let want = p.angle + r.gauss() * 0.15
      if (target) want = Math.atan2(target.y - p.y, target.x - p.x)
      else if (tr) {
        // P6b: senza preda, i sociali cercano il branco (il parente più vicino), i Vagabondi tornano alla tana
        if (p.home) {
          const dh = Math.hypot(p.home.x - p.x, p.home.y - p.y)
          if (dh > 120 + 200 * tr.social) want = Math.atan2(p.home.y - p.y, p.home.x - p.x)
        } else if (tr.social > 0.6) {
          let bk: Predator | null = null
          let bkd = 220 * 220
          for (const q of this.predators) {
            if (q === p || q.kin !== p.kin || q.hidden) continue
            const d2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2
            if (d2 < bkd && d2 > 40 * 40) (bkd = d2), (bk = q)
          }
          if (bk) want = Math.atan2(bk.y - p.y, bk.x - p.x)
        }
      }
      let da = want - p.angle
      while (da > Math.PI) da -= TAU
      while (da < -Math.PI) da += TAU
      p.angle += Math.max(-0.12, Math.min(0.12, da))
      const speed = tr ? tr.speed : shade ? CONFIG.PREDATOR_SPEED : CONFIG.PROWLER_SPEED
      const v = target ? speed : speed * 0.5
      const nx = p.x + Math.cos(p.angle) * v
      const ny = p.y + Math.sin(p.angle) * v
      if (this.blocked(nx, ny, 10) || this.isWater(nx, ny) || (EXP.walls && this.wallAt(nx, ny))) p.angle += 0.9 + r.next()
      else {
        p.x = nx
        p.y = ny
      }
      if (target && bd < 15 * 15) {
        // P6: la corazza assorbe parte del morso
        const dmg = (tr ? tr.bite : shade ? CONFIG.PREDATOR_DAMAGE : CONFIG.PROWLER_DAMAGE) * (1 - 0.6 * target.traits.armor)
        target.energy -= dmg
        if (tr) {
          // P6b: il morso nutre; il branco vicino spartisce; gli aculei della preda feriscono chi morde
          p.energy = Math.min(PRED_MAX_ENERGY, (p.energy ?? 0) + dmg * 0.75)
          if (tr.social > 0.6) for (const q of this.predators) if (q !== p && q.kin === p.kin && !q.hidden && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 90 * 90) q.energy = Math.min(PRED_MAX_ENERGY, (q.energy ?? 0) + dmg * 0.3)
          if (target.traits.spines > 0) {
            p.energy -= 10 * target.traits.spines
            this.winPredHits++
          }
        }
        const body = target.genome.body
        const im = shade ? this.shadeImage : this.prowlerImage
        if (!im) {
          if (shade) this.shadeImage = Array.from(body)
          else this.prowlerImage = Array.from(body)
        } else for (let k = 0; k < body.length; k++) im[k] = im[k] * 0.85 + body[k] * 0.15
        target.pain = 1
        target.fear = 1
        const killed = target.energy <= 0
        if (killed) target.caught = true
        p.rest = tr ? tr.rest : shade ? CONFIG.PREDATOR_REST_TICKS : CONFIG.PROWLER_REST_TICKS
        this.winPredations++
        this.emit({ t: 'predation', id: target.id, x: Math.round(target.x), y: Math.round(target.y), killed, by: kind })
      }
    }
  }

  /**
   * 8.6a: muri. Un sasso posato con almeno 2 altri sassi entro 16 px è "muro"; un muro di 4+ sassi viene
   * raccontato la prima volta. I predatori non attraversano i muri (vedi hunt), le prede sì. Gli oggetti
   * posati fuori da nidi e muri si consumano (EXP.itemWear), così il tetto degli oggetti non decide tutto.
   */
  private stepWalls(): void {
    if (this.tick % 300 !== 0) return
    const stones = this.items.filter((it) => it.kind === 0 && it.carriedBy < 0)
    const next = new Set<number>()
    const clusters: { x: number; y: number; n: number }[] = []
    if (EXP.walls) {
      for (const a of stones) {
        let n = 0
        for (const b of stones) if (b !== a && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < 16 * 16) n++
        if (n >= 2) next.add(a.id)
      }
      // gruppi: unione dei sassi-muro a distanza 16
      const seen = new Set<number>()
      for (const a of stones) {
        if (!next.has(a.id) || seen.has(a.id)) continue
        const q = [a]
        seen.add(a.id)
        let sx = 0, sy = 0, n = 0
        while (q.length) {
          const s = q.pop()!
          sx += s.x; sy += s.y; n++
          for (const b of stones) if (next.has(b.id) && !seen.has(b.id) && (s.x - b.x) ** 2 + (s.y - b.y) ** 2 < 16 * 16) seen.add(b.id), q.push(b)
        }
        clusters.push({ x: sx / n, y: sy / n, n })
      }
      for (const cl of clusters) {
        if (cl.n < 4) continue
        const key = `${Math.round(cl.x / 40)}:${Math.round(cl.y / 40)}`
        const last = this.wallsTold.get(key) ?? -1e9
        if (this.tick - last > 15 * 600) {
          this.wallsTold.set(key, this.tick)
          this.emit({ t: 'wall', x: Math.round(cl.x), y: Math.round(cl.y), stones: cl.n })
        }
      }
    }
    this.wallStones = next
    if (EXP.itemWear > 0 && this.tick % 900 === 0) {
      const before = this.items.length
      this.items = this.items.filter((it) => it.carriedBy >= 0 || next.has(it.id) || this.nestAt(it.x, it.y) || !this.rng.chance(EXP.itemWear))
      if (this.items.length !== before) this.itemGridDirty = true
    }
  }

  private placeCols(): number {
    return Math.ceil(this.width / 64)
  }
  private placeHeatAdd(x: number, y: number, v: number): void {
    const cols = this.placeCols()
    const rows = Math.ceil(this.height / 64)
    if (!this.placeHeat) this.placeHeat = new Float32Array(cols * rows)
    const i = Math.min(rows - 1, Math.floor(y / 64)) * cols + Math.min(cols - 1, Math.floor(x / 64))
    this.placeHeat[i] += v
  }

  /**
   * 8.6b: luoghi. Dove si canta spesso lontano dal cibo il "calore" sale; sopra una soglia il luogo prende un
   * nome (evento landmark rise); se nessuno ci torna il calore sbiadisce e il nome si perde (fade). I fiori
   * dei morti durano due ore. Nessuna regola della vita: solo memoria del mondo e sensi (v7).
   */
  private stepPlaces(): void {
    if (this.tick % 900 !== 0) return
    this.memorials = this.memorials.filter((m) => this.tick - m.t < 15 * 3600 * 2)
    const h = this.placeHeat
    if (!h) return
    const cols = this.placeCols()
    for (let i = 0; i < h.length; i++) h[i] *= 0.97
    // nascita: cella calda senza un luogo entro 96 px
    for (let i = 0; i < h.length; i++) {
      if (h[i] < 120 || this.places.length >= 8) continue
      const x = (i % cols) * 64 + 32
      const y = Math.floor(i / cols) * 64 + 32
      if (this.places.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 96 * 96)) continue
      const id = this.nextPlaceId++
      const p = { id, x, y, name: placeName(id, this.seed), since: this.tick }
      this.places.push(p)
      this.emit({ t: 'landmark', id, x: Math.round(x), y: Math.round(y), name: p.name, phase: 'rise' })
    }
    // 8.6c: culti: una casata con almeno il 60% dei canti di un luogo (su almeno 30) ha lì il suo culto
    for (const p of this.places) {
      const songs = p.songs
      let top = -1
      let topN = 0
      let tot = 0
      if (songs) for (const k in songs) { const v = songs[k]; tot += v; if (v > topN) (topN = v), (top = Number(k)) }
      const share = tot ? topN / tot : 0
      const has = tot >= 30 && share >= 0.6
      if (has && p.cult !== top) {
        p.cult = top
        this.emit({ t: 'cult', place: p.id, placeName: p.name, house: top, houseName: this.houses.get(top)?.name ?? `house ${top}`, share: Math.round(share * 100) / 100, phase: 'rise' })
      } else if (!has && p.cult !== undefined) {
        this.emit({ t: 'cult', place: p.id, placeName: p.name, house: p.cult, houseName: this.houses.get(p.cult)?.name ?? `house ${p.cult}`, share: Math.round(share * 100) / 100, phase: 'fade' })
        p.cult = undefined
      }
      // i canti sbiadiscono: un culto va mantenuto
      if (songs) for (const k in songs) songs[k] = Math.floor(songs[k] * 0.97)
    }
    // oblio: il luogo la cui cella è fredda da tempo perde il nome
    for (let k = this.places.length - 1; k >= 0; k--) {
      const p = this.places[k]
      const i = Math.floor(p.y / 64) * cols + Math.floor(p.x / 64)
      if (h[i] < 25 && this.tick - p.since > 15 * 1800) {
        this.emit({ t: 'landmark', id: p.id, x: Math.round(p.x), y: Math.round(p.y), name: p.name, phase: 'fade' })
        this.places.splice(k, 1)
      }
    }
  }

  /** 8.6a: c'è un sasso di muro entro 11 px? (per i predatori) */
  wallAt(x: number, y: number): boolean {
    if (!this.wallStones.size) return false
    for (const it of this.items) if (this.wallStones.has(it.id) && (it.x - x) ** 2 + (it.y - y) ** 2 < 11 * 11) return true
    return false
  }

  /**
   * 8.3: ogni minuto il prestigio sbiadisce e si eleggono i leader per prestigio (imitazioni ricevute di recente):
   * i seguaci "vivi" erano troppo instabili (chi impara poi reimpara da altri, e i maestri vivono 25 minuti).
   * Nessuna regola della vita: il senso "seguire" (v7) lo rende utilizzabile, l'evoluzione decide se seguirli.
   */
  private stepCulture(): void {
    if (this.tick % 900 !== 0) return
    const cs = this.creatures
    // il prestigio (imitazioni ricevute) sbiadisce del 3% al minuto (emivita ~23 min, quanto una vita);
    // leader = chi ne ha almeno 3 e almeno tre volte la media: un seguito che il caso non spiega
    let sum = 0
    for (const c of cs) {
      c.prestige *= 0.97
      sum += c.prestige
    }
    const mean = cs.length ? sum / cs.length : 0
    const next = new Set<number>()
    const score = new Map<number, number>()
    for (const c of cs) if (c.prestige >= 3 && c.prestige >= 3 * mean) next.add(c.id), score.set(c.id, Math.round(c.prestige))
    for (const id of next) if (!this.leaders.has(id)) this.emit({ t: 'leader', id, phase: 'rise', followers: score.get(id) ?? 0 })
    for (const id of this.leaders) if (!next.has(id)) this.emit({ t: 'leader', id, phase: 'end', followers: 0 })
    this.leaders = next
  }

  /** 8.3: divergenza media di Jensen-Shannon fra le distribuzioni dei canti delle casate con almeno 5 membri (0 = stessa lingua, 1 = lingue diverse). */
  private dialectDivergence(): number {
    const byHouse = new Map<number, number[]>()
    for (const c of this.creatures) {
      let d = byHouse.get(c.house)
      if (!d) byHouse.set(c.house, (d = new Array(SCALE_DEGREES).fill(0)))
      d[c.song]++
    }
    const dists = [...byHouse.values()].filter((d) => d.reduce((a, b) => a + b, 0) >= 5).map((d) => { const s = d.reduce((a, b) => a + b, 0); return d.map((v) => v / s) })
    if (dists.length < 2) return 0
    const H = (p: number[]) => -p.reduce((a, v) => (v > 0 ? a + v * Math.log2(v) : a), 0)
    let sum = 0
    let pairs = 0
    for (let i = 0; i < dists.length; i++)
      for (let j = i + 1; j < dists.length; j++) {
        const m = dists[i].map((v, k) => (v + dists[j][k]) / 2)
        sum += H(m) - (H(dists[i]) + H(dists[j])) / 2
        pairs++
      }
    return sum / pairs
  }

  /**
   * Ricolonizzazione (EXP.nicheRescue): il mondo non è chiuso. Se una nicchia è quasi sparita da mezz'ora,
   * dal bordo arrivano fondatori di quella nicchia, come individui che migrano da terre vicine.
   */
  private stepNicheRescue(): void {
    if (!EXP.nicheRescue || !this.founders || this.tick % 900 !== 0) return
    const n = this.creatures.length
    if (n < 20) return
    const count = [0, 0, 0]
    for (const c of this.creatures) {
      const b = c.genome.body
      if (b[G.diet] > 0.6) count[1]++
      else if (b[G.sweet] > 0.6) count[2]++
      else count[0]++
    }
    for (let k = 0; k < 3; k++) {
      if (count[k] / n < 0.05) this.nicheLow[k]++
      else this.nicheLow[k] = 0
      if (this.nicheLow[k] < 30) continue
      this.nicheLow[k] = 0
      const pool = this.founders.filter((f) => f.niche === k)
      if (!pool.length) continue
      // arrivano in gruppo nello stesso posto (il primo sceglie l'habitat, gli altri gli stanno accanto),
      // sazi e con qualche minuto in cui i predatori non li riconoscono: così possono trovarsi e riprodursi
      let arrived = 0
      let anchor: Creature | null = null
      for (let i = 0; i < EXP.nicheRescue && this.creatures.length < this.popMax; i++) {
        const c = this.spawnFounder(pool[Math.floor(this.rng.next() * pool.length)], true)
        if (anchor) {
          const ax = anchor.x + this.rng.range(-28, 28)
          const ay = anchor.y + this.rng.range(-28, 28)
          if (!this.blocked(ax, ay, c.traits.radius) && this.isWater(ax, ay) === (k === 1)) (c.x = ax), (c.y = ay)
        } else anchor = c
        c.energy = c.traits.maxEnergy * 0.95
        c.newcomer = this.tick + 15 * 60 * 5
        arrived++
      }
      if (arrived) this.emit({ t: 'rescue', niche: k, count: arrived })
    }
  }

  /** P6c: forme distinte (firma dei moduli) con almeno il 3% della popolazione, e la più comune */
  formCount(): { n: number; top: string } {
    const counts = new Map<string, number>()
    for (const c of this.creatures) {
      const f = c.traits.form ?? '?'
      counts.set(f, (counts.get(f) ?? 0) + 1)
    }
    const n = this.creatures.length || 1
    let top = ''
    let best = 0
    let k = 0
    for (const [f, v] of counts) {
      if (v / n >= 0.03) k++
      if (v > best) (best = v), (top = f)
    }
    return { n: k, top }
  }

  /** P6b: geni medi delle Ombre vive [velocità, vista, morso, resistenza, audacia, socialità, immagine] */
  predGeneMeans(): number[] | undefined {
    const ps = this.predators.filter((p) => p.genes)
    if (!ps.length) return undefined
    const m = new Array(PRED_GENES).fill(0)
    for (const p of ps) for (let k = 0; k < PRED_GENES; k++) m[k] += p.genes![k] / ps.length
    return m.map((v) => Math.round(v * 100) / 100)
  }

  /** P6b: un predatore nuovo, con geni casuali (immigrato dal bordo) o mutati dal genitore. */
  private newPredator(kind: 'shade' | 'prowler', x: number, y: number, angle: number, parent?: Predator): Predator {
    const r = this.rng
    const genes = parent ? parent.genes!.map((v) => Math.min(1, Math.max(0, v + r.gauss() * 0.08))) : Array.from({ length: PRED_GENES }, () => r.next())
    const id = this.nextPredId++
    const p: Predator = { id, x, y, angle, rest: 0, genes, energy: 90, age: parent ? 0 : PRED_GROW_TICKS, kin: parent?.kin ?? id }
    if (kind === 'prowler') p.home = { x, y }
    return p
  }

  /**
   * P6b: Ombre e Vagabondi come popolazioni vive. Fuori orario si nascondono (consumano poco, non cacciano);
   * in orario cacciano, mangiano, crescono, si riproducono per gemmazione quando sono sazi, muoiono di fame
   * o uccisi dalle prede. Quando non ce ne sono quasi più, ne arriva uno dal bordo: la pressione non sparisce mai.
   */
  private stepPredEvo(dark: number, kind: 'shade' | 'prowler'): void {
    const r = this.rng
    const shade = kind === 'shade'
    const list = shade ? this.predators : this.prowlers
    const longnight = this.climateEvent?.kind === 'longnight' && this.tick >= this.climateEvent.from
    const cap = EXP.predOpen ? Infinity : shade ? Math.round(EXP.predCap * (longnight ? 1.5 : 1)) : Math.max(1, Math.round(EXP.predCap / 2))
    const active = shade ? dark > 0.45 || longnight : dark < 0.5
    // immigrazione dal bordo quando la popolazione è quasi sparita
    // F3 (predOpen): arrivano dal bordo solo i fondatori, tanti quanti il vecchio tetto; poi mai più, e li limita il cibo
    const founders = EXP.predCap <= 0 ? 0 : shade ? EXP.predCap : Math.max(1, Math.round(EXP.predCap / 2)) // predCap 0 con predOpen: nessun predatore esterno
    const wanted = EXP.predOpen ? this.predArrived[shade ? 0 : 1] < founders : list.length < 2
    if (wanted && active && r.chance(shade ? 0.004 : CONFIG.PROWLER_SPAWN_CHANCE * 2)) {
      const before = list.length
      if (shade) {
        const left = r.chance(0.5)
        const x = left ? 12 : this.width - 12
        const y = r.range(this.minY + 30, this.height - 30)
        if (!this.blocked(x, y, 10)) list.push(this.newPredator(kind, x, y, left ? 0 : Math.PI))
      } else {
        const top = r.chance(0.5)
        const x = r.range(60, this.width - 60)
        const y = top ? this.minY + 14 : this.height - 14
        if (!this.blocked(x, y, 10) && !this.isWater(x, y)) list.push(this.newPredator(kind, x, y, top ? Math.PI / 2 : -Math.PI / 2))
      }
      if (list.length > before) this.predArrived[shade ? 0 : 1]++
    }
    // la memoria delle prede sbiadisce: ogni minuto l'immagine di ricerca torna un po' verso il neutro,
    // così un'Ombra non resta fissata per ore su una sola nicchia
    if (this.tick % 900 === 0) {
      const im = shade ? this.shadeImage : this.prowlerImage
      if (im) for (let k = 0; k < im.length; k++) im[k] = im[k] * 0.9 + 0.5 * 0.1
    }
    const born: Predator[] = []
    for (const p of list) {
      if (!p.genes) {
        const fresh = this.newPredator(kind, p.x, p.y, p.angle)
        p.genes = fresh.genes
        p.energy = fresh.energy
        p.age = fresh.age
        p.kin = p.id
        p.home = fresh.home
      }
      const tr = predTraits(p, kind)
      p.age = (p.age ?? 0) + 1
      p.hidden = !active
      p.energy = (p.energy ?? 90) - tr.basal * (active ? 1 : 0.3)
      if (!active) continue
      if (p.fear && p.fear > 0) {
        // ferito: scappa dalla parte opposta a chi l'ha colpito
        p.fear--
        p.angle = p.fleeFrom ?? p.angle
        const nx = p.x + Math.cos(p.angle) * tr.speed * 1.2
        const ny = p.y + Math.sin(p.angle) * tr.speed * 1.2
        if (!this.blocked(nx, ny, 10) && !this.isWater(nx, ny)) (p.x = nx), (p.y = ny)
        else p.angle += 0.9
        continue
      }
      this.hunt(p, kind)
      // gemmazione: solo quasi pieni, adulti, non più di un figlio ogni 10 minuti, sotto il tetto
      if (p.energy > 190 && tr.grow >= 1 && this.tick - (p.bred ?? -1e9) > 15 * 600 && list.length + born.length < cap && r.chance(0.002)) {
        p.energy -= 90
        p.bred = this.tick
        const c = this.newPredator(kind, p.x + r.range(-14, 14), p.y + r.range(-14, 14), p.angle, p)
        born.push(c)
        this.emit({ t: 'predbirth', kind, x: Math.round(c.x), y: Math.round(c.y) })
      }
    }
    for (const c of born) list.push(c)
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      if ((p.energy ?? 1) <= 0) {
        this.emit({ t: 'preddeath', kind, x: Math.round(p.x), y: Math.round(p.y), cause: 'hunger' })
        list.splice(i, 1)
      }
    }
  }

  /** P6b: il morso di una preda a un predatore vicino. Più prede intorno al predatore = più danno (branco). */
  private preyBitesPredator(c: Creature): boolean {
    const t = c.traits
    const reach = t.radius + 16
    for (const kind of ['shade', 'prowler'] as const) {
      const list = kind === 'shade' ? this.predators : this.prowlers
      for (let i = 0; i < list.length; i++) {
        const p = list[i]
        if (p.hidden || !p.genes) continue
        if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 > reach * reach) continue
        let mob = 0
        for (const o of this.creatures) if (o !== c && !o.sleeping && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < 44 * 44) mob++
        const dmg = (4 + 8 * c.genome.body[G.size] + 16 * t.spines + 5 * t.armor) * (1 + 0.35 * Math.min(4, mob))
        const tr = predTraits(p, kind)
        p.energy = (p.energy ?? 90) - dmg
        p.fear = Math.round(45 + 60 * (1 - tr.bold) * (1 + 0.3 * Math.min(4, mob)))
        p.fleeFrom = Math.atan2(p.y - c.y, p.x - c.x)
        p.rest = 0
        c.bites++
        this.winPredHits++
        this.emit({ t: 'predhit', id: c.id, kind, x: Math.round(p.x), y: Math.round(p.y) })
        if (p.energy <= 0) {
          this.winPredKills++
          this.emit({ t: 'preddeath', kind, x: Math.round(p.x), y: Math.round(p.y), cause: 'killed', by: c.id })
          list.splice(i, 1)
        }
        return true
      }
    }
    return false
  }

  /** Nidi per stigmergia: dove ci sono abbastanza oggetti posati vicini. */
  private updateNests(): void {
    const free = this.items.filter((i) => i.carriedBy < 0)
    const r2 = CONFIG.NEST_RADIUS * CONFIG.NEST_RADIUS
    const counts = free.map((a) => free.reduce((k, b) => k + ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r2 ? 1 : 0), 0))
    const order = free.map((_, i) => i).sort((a, b) => counts[b] - counts[a] || free[a].id - free[b].id)
    const used = new Uint8Array(free.length)
    const nests: Nest[] = []
    for (const i of order) {
      if (used[i] || counts[i] < CONFIG.NEST_MIN_ITEMS) continue
      let sx = 0
      let sy = 0
      let k = 0
      for (let j = 0; j < free.length; j++) {
        if (used[j] || (free[i].x - free[j].x) ** 2 + (free[i].y - free[j].y) ** 2 >= r2) continue
        used[j] = 1
        sx += free[j].x
        sy += free[j].y
        k++
      }
      nests.push({ x: sx / k, y: sy / k, size: k })
    }
    // annuncia i nidi nuovi (lontani da quelli che c'erano)
    for (const n of nests) {
      if (!this.nests.some((o) => (o.x - n.x) ** 2 + (o.y - n.y) ** 2 < r2 * 4)) {
        this.emit({ t: 'nest', x: Math.round(n.x), y: Math.round(n.y), size: n.size })
      }
    }
    this.nests = nests
  }

  /** Integra la velocità e risolve gli urti: bordi, cielo, massi, altri corpi. */
  private move(c: Creature, nBest: number): void {
    const r = c.traits.radius
    let nx = c.x + c.vx
    let ny = c.y + c.vy
    c.touched = false
    // chi si trova già incastrato (nascita, spinta) può sempre uscirne
    const stuck = this.blocked(c.x, c.y, r)
    if (!stuck && this.blocked(nx, ny, r)) {
      c.touched = true
      // si scivola lungo l'ostacolo: si tiene l'asse libero, l'altro rimbalza appena
      if (!this.blocked(nx, c.y, r)) {
        ny = c.y
        c.vy *= -0.2
      } else if (!this.blocked(c.x, ny, r)) {
        nx = c.x
        c.vx *= -0.2
      } else {
        nx = c.x
        ny = c.y
        c.vx *= -0.3
        c.vy *= -0.3
      }
    }
    // corpi morbidi: chi si sovrappone al vicino più prossimo si scosta (se c'è spazio)
    if (nBest >= 0) {
      const o = this.creatures[nBest]
      const dx = nx - o.x
      const dy = ny - o.y
      const minD = (r + o.traits.radius) * 0.8
      const d2 = dx * dx + dy * dy
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2)
        const push = (minD - d) * 0.5
        const px = nx + (dx / d) * push
        const py = ny + (dy / d) * push
        if (!this.blocked(px, py, r)) {
          nx = px
          ny = py
        }
        c.touched = true
      }
    }
    c.x = Math.min(this.width - 8, Math.max(8, nx))
    c.y = Math.min(this.height - 8, Math.max(this.minY, ny))
    c.inWater = this.isWater(c.x, c.y)
    if (this.veg) {
      if (!c.inWater && !c.sleeping) this.veg.trample(c.x, c.y, 0.0012 * (0.5 + c.traits.mass))
      if (c.seedAt && this.tick >= c.seedAt) {
        c.seedAt = 0
        if (this.plants && c.seedGenes) {
          // zoocoria: la pianta da bacche si sparge dove va chi la mangia (se c'è posto a terra)
          if (!c.inWater && this.plants.list.length < this.plants.cap && !this.blocked(c.x, c.y, 6)) {
            let crowd = 0
            this.plants.near(c.x, c.y, 11, () => crowd++)
            if (crowd === 0) this.plants.add(c.x, c.y, false, mutatePlantGenes(this.rng, c.seedGenes), 0.06, 6)
          }
        } else this.veg.plant(c.x, c.y)
      }
    }
  }

  /** Affollamento: oltre CROWD_START ogni nascita riesce con probabilità decrescente. */
  private crowded(a?: Creature): boolean {
    if (EXP.sun > 0) {
      if (EXP.crowdK <= 1 || !a) return false
      // F2: stress da affollamento locale (la griglia è quella dell'inizio del tick: basta per contare i vicini)
      let local = -1
      const r2 = EXP.crowdR * EXP.crowdR
      this.cGrid.query(a.x, a.y, EXP.crowdR, (j) => {
        if ((this.cx[j] - a.x) ** 2 + (this.cy[j] - a.y) ** 2 < r2) local++
      })
      if (local <= 1) return false
      return this.rng.chance(Math.min(1, (local - 1) / (EXP.crowdK - 1)))
    }
    const p = this.creatures.length
    if (p <= this.crowdStart) return false
    return this.rng.chance((p - this.crowdStart) / (this.popMax - this.crowdStart))
  }

  private reproduce(): void {
    const cs = this.creatures
    if (cs.length >= this.popMax) return
    const n = cs.length
    const busy = new Uint8Array(n)
    for (let i = 0; i < n; i++) {
      const a = cs[i]
      if (busy[i] || !this.fertile(a)) continue
      let partner = -1
      const reach = a.traits.radius + 26 + (EXP.mating === 'estrus' ? EXP.courtReach : 0)
      const D = this.mateDiag
      D.fertile++
      let touched = false
      let bodyNo = false
      let dietNo = false
      this.cGrid.query(a.x, a.y, reach, (j) => {
        if (partner !== -1 || j === i || j >= n || busy[j]) return
        const b = cs[j]
        if (!this.fertile(b)) return
        const dx = b.x - a.x
        const dy = b.y - a.y
        const r = a.traits.radius + b.traits.radius + (EXP.mating === 'estrus' ? EXP.courtReach : 6)
        if (dx * dx + dy * dy > r * r) return
        touched = true
        if (bodyDistance(a.genome.body, b.genome.body) >= 0.45) return void (bodyNo = true)
        if (Math.abs(a.genome.body[G.diet] - b.genome.body[G.diet]) >= (EXP.dietMate || CONFIG.DIET_MATE) || !this.sameTaste(a, b)) return void (dietNo = true)
        partner = j
      })
      if (touched) D.touch++
      if (partner === -1) {
        a.lonely = (a.lonely ?? 0) + 1
        if (bodyNo) D.body++
        else if (dietNo) D.diet++
        continue
      }
      if (this.crowded(a)) {
        D.crowd++
        continue
      }
      D.mated++
      const b = cs[partner]
      busy[i] = busy[partner] = 1
      this.mate(a, b)
      if (this.creatures.length >= this.popMax) return
    }
    // gemmazione: chi è molto sazio e non ha trovato partner si riproduce da solo
    // (E1, solo laboratorio: 'off' la toglie, 'costly' la rende più rara e più cara)
    if (EXP.budding === 'off') return
    const costly = EXP.budding === 'costly' || EXP.budding === 'fallback'
    const fallback = EXP.budding === 'fallback'
    for (let i = 0; i < n; i++) {
      const a = cs[i]
      if (busy[i] || a.sleeping || a.mateCooldown > 0 || a.age <= CONFIG.MATURITY_TICKS) continue
      if (a.energy < a.traits.maxEnergy * (costly ? 0.95 : 0.85)) continue
      // 'fallback': ci si clona solo dopo aver cercato a lungo un partner senza trovarlo (partenogenesi facoltativa)
      // partenogenesi che dipende dalla densità (come afidi e dafnie): in pochi ci si clona presto,
      // in tanti prevale il sesso. Evita il collo di bottiglia della genesi, che cancella la diversità.
      if (fallback) {
        const dense = Math.min(1, n / Math.max(1, this.crowdStart))
        const wait = EXP.densityBud ? EXP.lonelyTicks * dense * dense : EXP.lonelyTicks
        if ((a.lonely ?? 0) < wait) continue
      }
      if (this.crowded(a)) continue
      busy[i] = 1
      this.mateDiag.budded++
      a.lonely = 0
      const childGenome = mutate(this.rng, mutate(this.rng, cloneGenome(a.genome), this.extIds), this.extIds)
      const pay = a.traits.maxEnergy * (costly ? 0.6 : 0.4)
      a.energy -= pay
      a.mateCooldown = CONFIG.MATE_COOLDOWN_TICKS
      a.children++
      const child = this.makeCreature(childGenome, a.x + this.rng.range(-8, 8), a.y + this.rng.range(-8, 8), [a.id, a.id], a.generation + 1, a.species, a.house)
      child.song = this.inheritSong(a)
      child.energy = Math.min(child.traits.maxEnergy, pay * (costly ? 0.5 : 0.8))
      this.winBirths++
      if (this.creatures.length >= this.popMax) return
    }
  }

  private mate(a: Creature, b: Creature): void {
    const childGenome = crossover(this.rng, a.genome, b.genome, this.extIds)
    const payA = a.traits.maxEnergy * (EXP.mateCost || 0.28)
    const payB = b.traits.maxEnergy * (EXP.mateCost || 0.28)
    a.energy -= payA
    b.energy -= payB
    a.mateCooldown = b.mateCooldown = CONFIG.MATE_COOLDOWN_TICKS
    a.estrus = b.estrus = 0
    a.lonely = b.lonely = 0
    a.children++
    b.children++
    const child = this.makeCreature(childGenome, (a.x + b.x) / 2, (a.y + b.y) / 2, [a.id, b.id], Math.max(a.generation, b.generation) + 1, a.species, a.house)
    child.song = this.inheritSong(this.rng.chance(0.5) ? a : b)
    child.energy = Math.min(child.traits.maxEnergy, (payA + payB) * 0.8)
    this.winBirths++
  }

  /** Il piccolo impara il richiamo di un genitore; ogni tanto ne inventa uno nuovo. */
  private inheritSong(parent: Creature): number {
    return this.rng.chance(INNOVATION_CHANCE) ? this.rng.int(0, SCALE_DEGREES - 1) : parent.song
  }

  /**
   * Intervento del pubblico (donazioni): una luce dal cielo, con o senza cibo.
   * Va applicato tra un tick e l'altro; registrandolo (tick + parametri) la storia resta riproducibile.
   */
  intervene(iv: Intervention): void {
    if (iv.kind === 'weather') {
      const w = iv.weather === 'rain' || iv.weather === 'dry' ? iv.weather : 'mild'
      this.weather = w
      this.winInterventions++
      this.emit({ t: 'season', season: SEASONS[this.season()], weather: w })
      return
    }
    const x = Math.min(this.width - 20, Math.max(20, iv.x))
    const y = Math.min(this.height - 20, Math.max(this.minY + 10, iv.y))
    const food = iv.kind === 'food_rain'
    this.cult.lights[food ? 0 : 1]++
    this.lights.push({ x, y, r: 130, from: this.tick, until: this.tick + CONFIG.TICKS_PER_SECOND * 20, food, by: iv.by })
    if (food) {
      for (let i = 0; i < 24 && this.food.length < this.maxFood + 40; i++) {
        const fx = x + this.rng.gauss() * 45
        const fy = y + this.rng.gauss() * 30
        if (fx < 10 || fx > this.width - 10 || fy < this.minY || fy > this.height - 10 || this.isRock(fx, fy)) continue
        this.food.push({ x: fx, y: fy, water: this.isWater(fx, fy), t: this.tick })
      }
    }
    this.winInterventions++
    this.emit({ t: 'intervention', kind: iv.kind, by: iv.by, x: Math.round(x), y: Math.round(y) })
  }

  /**
   * Accoppiamento tra simili anche sulla golosità (EXP.assortEco): senza, golosi ed erbivori si incrociano
   * e la ricombinazione cancella la differenza (Dieckmann & Doebeli: servono competizione dipendente
   * dalla frequenza E accoppiamento selettivo sul tratto ecologico).
   */
  private sameTaste(a: Creature, b: Creature): boolean {
    return !EXP.assortEco || Math.abs(a.genome.body[G.sweet] - b.genome.body[G.sweet]) < (EXP.dietMate || CONFIG.DIET_MATE)
  }

  private fertile(c: Creature): boolean {
    return c.wantsMate && !c.sleeping && c.mateCooldown === 0 && c.age > CONFIG.MATURITY_TICKS && c.energy > c.traits.maxEnergy * 0.5
  }

  private cull(): void {
    const survivors: Creature[] = []
    for (const c of this.creatures) {
      const lifespan = this.lifespanOf(c)
      const cause = c.energy <= 0 ? (c.caught ? 'predator' : c.bitten ? 'bitten' : 'hunger') : c.age > lifespan ? 'age' : null
      if (!cause) {
        survivors.push(c)
        continue
      }
      this.emit({ t: 'death', id: c.id, cause, age: c.age, x: Math.round(c.x), y: Math.round(c.y) })
      if (EXP.memory) {
        this.memorials.push({ x: c.x, y: c.y, t: this.tick })
        if (this.memorials.length > 60) this.memorials.shift()
      }
      this.veg?.enrich(c.x, c.y, 0.25)
      this.winDeaths++
      this.houseLeave(c)
      // chi muore lascia cadere quello che portava
      if (c.carrying >= 0) {
        const it = this.items.find((i) => i.id === c.carrying)
        if (it) it.carriedBy = -1
        this.itemGridDirty = true
      }
      // ciclo dei nutrienti: chi muore torna cibo
      if (EXP.meat) {
        // F3: la carcassa. Una quota (efficienza trofica) del valore del corpo resta come pezzi di carne;
        // chi è stato preso da un'Ombra ne lascia meno (l'ha già mangiato lei).
        const value = (0.6 * c.traits.maxEnergy + Math.max(0, c.energy)) * EXP.meatEff * (c.caught ? 0.4 : 1)
        const pieces = Math.max(1, Math.round(value / CONFIG.FOOD_ENERGY))
        for (let k = 0; k < pieces; k++) {
          const x = c.x + (k ? this.rng.range(-9, 9) : 0)
          const y = c.y + (k ? this.rng.range(-9, 9) : 0)
          this.food.push({ x, y, water: this.isWater(x, y), kind: 3, t: this.tick })
        }
      } else if (this.food.length < this.maxFood) this.food.push({ x: c.x, y: c.y, water: c.inWater, t: this.tick })
    }
    this.creatures = survivors
  }

  // ------------------------------------------------------------------ specie

  /** distanza fra un individuo e una specie: geni del corpo, più la forma (moduli) con il corpo generativo */
  private speciesDist(body: Float64Array, morph: Float64Array | undefined, s: Species): number {
    const bd = bodyDistance(body, s.rep)
    if (!EXP.bodyGen || !morph || !s.repMorph) return bd
    const md = 0.7 * morphDistance(morph, s.repMorph)
    return Math.sqrt(bd * bd + md * md)
  }

  private classify(body: Float64Array, hint: number | null, morph?: Float64Array): number {
    if (hint !== null) {
      const s = this.species.get(hint)
      if (s && this.speciesDist(body, morph, s) < CONFIG.SPECIES_THRESHOLD) return s.id
    }
    let best: Species | null = null
    let bestD: number = CONFIG.SPECIES_THRESHOLD
    for (const s of this.species.values()) {
      const d = this.speciesDist(body, morph, s)
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    if (best) return best.id
    const id = this.nextSpeciesId++
    const name = speciesName(id, this.seed)
    this.species.set(id, { id, name, rep: new Float64Array(body), repMorph: EXP.bodyGen && morph ? new Float64Array(morph) : undefined, bornTick: this.tick, count: 0, parent: hint })
    this.emit({ t: 'species', id, name, from: hint })
    return id
  }

  private updateSpecies(): void {
    for (const s of this.species.values()) s.count = 0
    for (const c of this.creatures) {
      c.species = this.classify(c.genome.body, c.species, c.genome.morph)
      this.species.get(c.species)!.count++
    }
    for (const s of [...this.species.values()]) {
      if (s.count > 0) continue
      this.species.delete(s.id)
      this.emit({ t: 'extinct', id: s.id, name: s.name, lifespan: this.tick - s.bornTick })
    }
    // il rappresentante segue la media della specie (deriva lenta)
    const sums = new Map<number, Float64Array>()
    for (const c of this.creatures) {
      let acc = sums.get(c.species)
      if (!acc) sums.set(c.species, (acc = new Float64Array(BODY_GENE_COUNT)))
      for (let i = 0; i < BODY_GENE_COUNT; i++) acc[i] += c.genome.body[i]
    }
    for (const [id, acc] of sums) {
      const s = this.species.get(id)!
      for (let i = 0; i < BODY_GENE_COUNT; i++) s.rep[i] = s.rep[i] * 0.7 + (acc[i] / s.count) * 0.3
    }
  }

  // ------------------------------------------------------------------ casate

  private houseJoin(c: Creature): void {
    if (c.house < 0) c.house = c.id
    let h = this.houses.get(c.house)
    if (!h) {
      h = { id: c.house, name: creatureName(c.house, this.seed), bornTick: this.tick, count: 0, total: 0, peak: 0, maxGen: c.generation, milestone: 0 }
      this.houses.set(c.house, h)
    }
    h.count++
    h.total++
    if (c.generation > h.maxGen) h.maxGen = c.generation
    if (h.count > h.peak) h.peak = h.count
    const next = CONFIG.HOUSE_MILESTONES[h.milestone]
    if (next !== undefined && h.count >= next) {
      h.milestone++
      this.emit({ t: 'house', id: h.id, name: h.name, phase: 'rise', count: h.count, generations: h.maxGen })
    }
  }

  private houseLeave(c: Creature): void {
    const h = this.houses.get(c.house)
    if (!h) return
    h.count--
    if (h.count > 0) return
    this.houses.delete(h.id)
    if (h.total >= CONFIG.HOUSE_NOTABLE) this.emit({ t: 'house', id: h.id, name: h.name, phase: 'end', count: h.total, generations: h.maxGen })
  }

  /** Le casate più numerose, per lo schermo e la biblioteca. */
  topHouses(n = 5): { id: number; name: string; count: number; gen: number; peak: number; total: number; bornTick: number }[] {
    return [...this.houses.values()]
      .filter((h) => h.count > 1)
      .sort((a, b) => b.count - a.count || a.id - b.id)
      .slice(0, n)
      .map((h) => ({ id: h.id, name: h.name, count: h.count, gen: h.maxGen, peak: h.peak, total: h.total, bornTick: h.bornTick }))
  }

  speciesList(): SpeciesInfo[] {
    return [...this.species.values()].map((s) => ({ id: s.id, name: s.name, count: s.count, bornTick: s.bornTick }))
  }

  // ------------------------------------------------------------------ uscita

  drainEvents(): { events: SimEvent[]; looks: Look[] } {
    const out = { events: this.events, looks: this.newLooks }
    this.events = []
    this.newLooks = []
    return out
  }

  /** Metriche di ricerca. Non usa l'RNG della simulazione: osservare non altera la storia. */
  collectMetrics(): Metrics {
    const cs = this.creatures
    const n = cs.length
    const meanGenes: Record<string, number> = {}
    const sums = new Float64Array(BODY_GENE_COUNT)
    let maxGen = 0
    for (const c of cs) {
      for (let i = 0; i < BODY_GENE_COUNT; i++) sums[i] += c.genome.body[i]
      if (c.generation > maxGen) maxGen = c.generation
    }
    for (const [name, i] of Object.entries(G)) meanGenes[name] = n ? Math.round((sums[i] / n) * 1000) / 1000 : 0

    // diversità: distanza media su coppie campionate a passo fisso
    let dSum = 0
    let pairs = 0
    const stride = Math.max(1, Math.floor(n / 40))
    for (let i = 0; i < n; i += stride) {
      for (let j = i + stride; j < n; j += stride) {
        dSum += bodyDistance(cs[i].genome.body, cs[j].genome.body)
        pairs++
      }
    }

    const m: Metrics = {
      tick: this.tick,
      population: n,
      species: this.species.size,
      food: this.food.length,
      meanGenes,
      diversity: pairs ? Math.round((dSum / pairs) * 1000) / 1000 : 0,
      maxGeneration: maxGen,
      births: this.winBirths,
      deaths: this.winDeaths,
      signals: this.winSignals,
      signalMI: Math.round(mutualInformation(this.miCounts) * 1000) / 1000,
      ...this.cultureMetrics(),
      interventions: this.winInterventions,
      nests: this.nests.length,
      nestItems: this.nests.reduce((k, x) => k + x.size, 0),
      carrying: cs.filter((c) => c.carrying >= 0).length,
      bites: this.winBites,
      kills: this.winKills,
      scavenged: this.winScavenged,
      meatMean: EXP.meat && n ? Math.round((cs.reduce((k, c) => k + c.genome.body[G.meat], 0) / n) * 1000) / 1000 : 0,
      carnShare: EXP.meat && n ? Math.round((cs.filter((c) => c.genome.body[G.meat] > 0.6).length / n) * 1000) / 1000 : 0,
      gifts: this.winGifts,
      fruitsOpened: this.winFruits,
      predations: this.winPredations,
      predHits: this.winPredHits,
      predKills: this.winPredKills,
      predators: this.predators.filter((p) => !p.hidden).length + this.prowlers.filter((p) => !p.hidden).length,
      predGenes: this.predGeneMeans(),
      alarmMI: Math.round(mutualInformation(this.alarmCounts) * 1000) / 1000,
      inviteMI: Math.round(mutualInformation(this.inviteCounts) * 1000) / 1000,
      meanFear: n ? Math.round((cs.reduce((k, c) => k + c.fear, 0) / n) * 1000) / 1000 : 0,
      meanAffection: n ? Math.round((cs.reduce((k, c) => k + c.affection, 0) / n) * 1000) / 1000 : 0,
      ...this.ecologyMetrics(),
      lexicon: Array.from({ length: SCALE_DEGREES }, (_, d) => [
        this.miCounts[d * 2] + this.miCounts[d * 2 + 1],
        this.miCounts[d * 2 + 1],
        this.alarmCounts[d * 2 + 1],
        this.inviteCounts[d * 2 + 1],
      ]),
    }
    this.winBirths = this.winDeaths = this.winSignals = this.winInterventions = 0
    this.winKills = this.winScavenged = 0
    this.winBites = this.winGifts = this.winFruits = this.winPredations = this.winPredHits = this.winPredKills = this.winImitations = 0
    this.miCounts.fill(0)
    this.alarmCounts.fill(0)
    this.inviteCounts.fill(0)
    return m
  }

  /**
   * F9 (12/11): per le pagine Food web e Climate della biblioteca. Solo lettura: niente numeri casuali, nessuno stato.
   * Modi di vivere con la stessa regola del laboratorio (scripts/lab.ts): dieta < 0,35 terra (golosi ≥ 0,5 bacche,
   * altrimenti erba), dieta > 0,65 acqua. Clima: quota di celle che piovono, acqua media nel suolo, quota sotto la neve.
   */
  private ecologyMetrics(): { niche: [number, number, number]; rainShare?: number; soilMean?: number; snowShare?: number } {
    const cs = this.creatures
    const n = cs.length
    let grazer = 0
    let fruit = 0
    let water = 0
    for (const c of cs) {
      const d = c.genome.body[G.diet]
      if (d < 0.35) {
        if (c.genome.body[G.sweet] >= 0.5) fruit++
        else grazer++
      } else if (d > 0.65) water++
    }
    const r3 = (v: number) => Math.round(v * 1000) / 1000
    const out: { niche: [number, number, number]; rainShare?: number; soilMean?: number; snowShare?: number } = {
      niche: n ? [r3(grazer / n), r3(fruit / n), r3(water / n)] : [0, 0, 0],
    }
    const cl = this.climate
    if (cl) {
      const k = cl.clouds.length
      let rain = 0
      let soil = 0
      let snow = 0
      for (let i = 0; i < k; i++) {
        if (cl.clouds[i] > 0.55) rain++
        soil += cl.soil[i]
        if (cl.snow[i] > 0.3) snow++
      }
      out.rainShare = r3(rain / k)
      out.soilMean = r3(soil / k)
      out.snowShare = r3(snow / k)
    }
    return out
  }

  /** Lingua e apprendimento: richiami in uso, dialetti per zona, cosa hanno imparato. */
  private cultureMetrics() {
    const cs = this.creatures
    const n = cs.length
    const songs = new Float64Array(SCALE_DEGREES)
    // zone: griglia 4x3 sul mondo -> conteggi (richiamo, zona)
    const ZX = 4
    const ZY = 3
    const joint = new Float64Array(SCALE_DEGREES * ZX * ZY)
    let bestNote = 0
    let sky = 0
    for (const c of cs) {
      songs[c.song]++
      const zx = Math.min(ZX - 1, Math.floor((c.x / this.width) * ZX))
      const zy = Math.min(ZY - 1, Math.floor((c.y / this.height) * ZY))
      joint[c.song * ZX * ZY + zy * ZX + zx]++
      let m = 0
      for (let i = 0; i < SCALE_DEGREES; i++) if (c.assoc[i] > m) m = c.assoc[i]
      bestNote += m
      sky += c.skyValue
    }
    let entropy = 0
    let inUse = 0
    for (const s of songs) {
      if (!s) continue
      inUse++
      const p = s / n
      entropy -= p * Math.log2(p)
    }
    const r3 = (v: number) => Math.round(v * 1000) / 1000
    return {
      songsInUse: inUse,
      songEntropy: r3(entropy),
      dialectMI: r3(jointMI(joint, SCALE_DEGREES, ZX * ZY)),
      learnedNote: r3(n ? bestNote / n : 0),
      learnedSky: r3(n ? sky / n : 0),
      superstition: this.superstition(),
      neuronsActive: n ? r3(cs.reduce((k, c) => k + c.neurons, 0) / n) : 14,
      leaders: this.leaders.size,
      wallStones: this.wallStones.size,
      memorials: this.memorials.length,
      plants: this.plants ? this.plants.list.length : 0,
      forms: EXP.bodyGen ? this.formCount() : undefined,
      plantSpecies: this.plants ? this.plants.speciesCount() : 0,
      plantFruitShare: this.plants && this.plants.list.length ? r3(this.plants.list.filter((p) => p.genes[PG.fruit] > 0.5).length / this.plants.list.length) : 0,
      plantDefense: this.plants && this.plants.list.length ? r3(this.plants.list.reduce((k, p) => k + p.genes[PG.defense], 0) / this.plants.list.length) : 0,
      plantWaterShare: this.plants && this.plants.list.length ? r3(this.plants.list.filter((p) => p.water).length / this.plants.list.length) : 0,
      places: this.places.length,
      cults: this.places.filter((p) => p.cult !== undefined).length,
      prestigeMax: r3(cs.reduce((k, c) => Math.max(k, c.prestige), 0)),
      dialectJS: r3(this.dialectDivergence()),
      imitations: this.winImitations,
    }
  }

  /** 8.2: indice = presenza media sotto una luce vuota / presenza media sotto una luce con cibo (1 = superstizione piena, 0 = hanno imparato). */
  superstition(): NonNullable<Metrics['superstition']> {
    const [lf, ln] = this.cult.lights
    const nearPerLight: [number, number] = [lf ? this.cult.near[0] / lf : 0, ln ? this.cult.near[1] / ln : 0]
    const singPerLight: [number, number] = [lf ? this.cult.sing[0] / lf : 0, ln ? this.cult.sing[1] / ln : 0]
    const index = lf >= 3 && ln >= 3 && nearPerLight[0] > 0 ? Math.round((nearPerLight[1] / nearPerLight[0]) * 1000) / 1000 : null
    return { lights: [lf, ln], nearPerLight: [Math.round(nearPerLight[0]), Math.round(nearPerLight[1])], singPerLight: [Math.round(singPerLight[0] * 10) / 10, Math.round(singPerLight[1] * 10) / 10], index }
  }

  // ------------------------------------------------------------------ persistenza

  /**
   * `compact`: i cervelli si scrivono come blocchi binari in base64 invece che come liste di numeri: stessi bit
   * esatti, file più piccolo e scrittura molto più rapida. Serve ai mondi grandi; fromJSON legge entrambe le forme.
   */
  toJSON(compact = false): object {
    return {
      v: EXP.plants || EXP.predEvo || EXP.brainV7 || EXP.bodyGen ? 7 : 6,
      items: this.items,
      fruits: this.fruits,
      nests: this.nests,
      predators: this.predators,
      prowlers: this.prowlers,
      prowlerImage: this.prowlerImage,
      houses: [...this.houses.values()],
      nextItemId: this.nextItemId,
      nextPredId: this.nextPredId,
      nextExtId: this.extIds.next,
      predArrived: this.predArrived,
      // F8: i leader si rieleggono solo una volta al minuto: senza salvarli, un mondo ricaricato resta fino a un minuto
      // senza leader e chi li sente si muove diverso
      leaders: Array.from(this.leaders),
      // stesso motivo: i sassi di muro si ricontano ogni 20 secondi, e i predatori nel frattempo li devono rispettare
      wallSet: Array.from(this.wallStones),
      climate: this.climate ? this.climate.toJSON() : undefined,
      lakes: this.lakes ?? undefined,
      recentStrikes: this.recentStrikes.length ? this.recentStrikes : undefined,
      shadeImage: this.shadeImage,
      weather: this.weather,
      climateEvent: this.climateEvent,
      width: this.width,
      height: this.height,
      lights: this.lights,
      seed: this.seed,
      mapName: this.mapName,
      minY: this.minY,
      rng: this.rng.getState(),
      tick: this.tick,
      nextId: this.nextId,
      nextSpeciesId: this.nextSpeciesId,
      foodAcc: this.foodAcc,
      water: this.water,
      rocks: this.rocks,
      patches: this.patches,
      food: this.food,
      species: [...this.species.values()].map((s) => ({ ...s, rep: Array.from(s.rep), repMorph: s.repMorph ? Array.from(s.repMorph) : undefined })),
      creatures: this.creatures.map((c) => ({
        ...c,
        traits: undefined,
        assoc: Array.from(c.assoc),
        prestige: c.prestige,
        songFrom: c.songFrom,
        // F4: dell'estensione si salva ciò che è cambiato in vita (pesi imparati, attività, tracce); il resto è nel genoma
        // i geni del seme che la creatura porta: un array vero (un Float64Array in JSON diventerebbe un oggetto)
        seedGenes: c.seedGenes ? Array.from(c.seedGenes) : undefined,
        xs: c.xs ? { w: Array.from(c.xs.w), act: Array.from(c.xs.act), trace: Array.from(c.xs.trace) } : undefined,
        genome: { body: Array.from(c.genome.body), brain: compact ? packF64(c.genome.brain) : Array.from(c.genome.brain), morph: c.genome.morph ? Array.from(c.genome.morph) : undefined, ext: c.genome.ext },
      })),
      signals: this.signals,
      veg: this.veg ? this.veg.toJSON() : undefined,
      // le regole viaggiano con il mondo: un mondo nato con certe regole le tiene per sempre
      exp: { ...EXP },
      founders: this.founders ?? undefined,
      cult: this.cult,
      memorials: this.memorials,
      plants: this.plants ? this.plants.toJSON(compact) : undefined,
      places: this.places,
      nextPlaceId: this.nextPlaceId,
    }
  }

  static fromJSON(data: any): World {
    // v6 = mondo di sempre; v7 = genesi con le regole nuove (piante, predatori, cultura, corpo generativo): stessi campi, opzionali
    if (data.v !== 6 && data.v !== 7) throw new Error(`formato di salvataggio v${data.v} non compatibile (serve v6 o v7)`)
    if (data.exp) setExperiments(data.exp)
    const w = new World(data.seed)
    w.lights = data.lights ?? []
    w.rng = new Rng(data.rng)
    w.tick = data.tick
    w.mapName = data.mapName ?? 'random'
    w.minY = data.minY ?? 12
    w.nextId = data.nextId
    w.nextSpeciesId = data.nextSpeciesId
    w.foodAcc = data.foodAcc
    w.items = data.items
    w.fruits = data.fruits
    w.nests = data.nests
    w.predators = data.predators
    w.prowlers = data.prowlers ?? []
    w.prowlerImage = data.prowlerImage ?? null
    w.nextItemId = data.nextItemId
    w.nextPredId = data.nextPredId
    w.extIds.next = data.nextExtId ?? 1
    w.predArrived = data.predArrived ?? [0, 0]
    w.leaders = new Set<number>(data.leaders ?? [])
    w.wallStones = new Set<number>(data.wallSet ?? [])
    w.shadeImage = data.shadeImage ?? null
    w.weather = data.weather ?? 'mild'
    w.climateEvent = data.climateEvent ?? null
    w.width = data.width
    w.height = data.height
    w.water = data.water
    w.rocks = data.rocks
    w.buildGeometry()
    w.patches = data.patches
    w.food = data.food
    w.signals = data.signals ?? []
    w.founders = data.founders ?? null
    if (data.cult) w.cult = data.cult
    w.memorials = data.memorials ?? []
    if (data.plants) w.plants = Plants.fromJSON(data.plants, w.width, w.height, w.plantCap())
    w.places = data.places ?? []
    w.nextPlaceId = data.nextPlaceId ?? 1
    if (data.veg) {
      w.veg = Vegetation.fromJSON(data.veg, w.width, w.height)
      const regions = mapFromName(w.mapName)?.regions
      if (regions) w.veg.setBase((x, y) => regionSmooth(regions, 'fertile', x, y))
      if (regions && data.climate) w.climate = Climate.fromJSON(data.climate, regions, w.seed)
      if (w.climate && data.lakes) w.lakes = data.lakes
      if (data.recentStrikes) w.recentStrikes = data.recentStrikes
      w.veg.classify((x, y) => w.isWater(x, y), (x, y) => w.isRock(x, y), w.minY)
    }
    for (const s of data.species) w.species.set(s.id, { ...s, rep: padBody(s.rep), repMorph: s.repMorph ? Float64Array.from(s.repMorph) : undefined })
    w.creatures = data.creatures.map((c: any) => {
      const genome: Genome = { body: padBody(c.genome.body), brain: padBrain(unpackF64(c.genome.brain)) }
      if (c.genome.morph) genome.morph = Float64Array.from(c.genome.morph)
      else if (EXP.bodyGen) genome.morph = morphFromClassic(genome.body)
      if (EXP.brainExt && c.genome.ext) genome.ext = c.genome.ext
      const ext = w.extOf(genome)
      if (ext.xs && c.xs) {
        ext.xs.w.set(c.xs.w)
        ext.xs.act.set(c.xs.act)
        ext.xs.trace.set(c.xs.trace)
      }
      return { ...c, house: c.house ?? c.id, genome, assoc: Float64Array.from(c.assoc), traits: deriveTraits(genome.body, genome.morph), prestige: c.prestige ?? 0, songFrom: c.songFrom ?? -1, neurons: activeNeurons(genome.brain), seedGenes: c.seedGenes ? Float64Array.from(Array.isArray(c.seedGenes) ? c.seedGenes : Object.values(c.seedGenes as Record<string, number>)) : undefined, xs: undefined, ...ext }
    })
    if (data.houses) for (const h of data.houses) w.houses.set(h.id, { ...h })
    else
      // salvataggi precedenti alle casate: ogni creatura fonda la propria
      for (const c of w.creatures) {
        const h = w.houses.get(c.house) ?? { id: c.house, name: creatureName(c.house, w.seed), bornTick: w.tick, count: 0, total: 0, peak: 0, maxGen: c.generation, milestone: 0 }
        h.count++
        h.total++
        h.peak = Math.max(h.peak, h.count)
        w.houses.set(h.id, h)
      }
    return w
  }

  /** Impronta dello stato, per verificare il determinismo. */
  fingerprint(): string {
    let h = 2166136261
    const mix = (v: number) => {
      h ^= Math.round(v * 1e6) | 0
      h = Math.imul(h, 16777619) >>> 0
    }
    mix(this.tick)
    for (const c of this.creatures) {
      mix(c.id)
      mix(c.x)
      mix(c.y)
      mix(c.energy)
    }
    mix(this.food.length)
    return h.toString(16)
  }
}

/** Informazione mutua (bit) da una tabella di conteggi rows x cols piatta. */
function jointMI(counts: Float64Array, rows: number, cols: number): number {
  let total = 0
  for (const v of counts) total += v
  if (total < 20) return 0
  const pr = new Float64Array(rows)
  const pc = new Float64Array(cols)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const p = counts[r * cols + c] / total
      pr[r] += p
      pc[c] += p
    }
  let mi = 0
  let kxy = 0
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const p = counts[r * cols + c] / total
      if (p > 0) {
        mi += p * Math.log2(p / (pr[r] * pc[c]))
        kxy++
      }
    }
  // correzione di Miller-Madow: con pochi campioni l'MI "grezza" è positiva anche senza dipendenza
  let kr = 0
  let kc = 0
  for (const v of pr) if (v > 0) kr++
  for (const v of pc) if (v > 0) kc++
  return Math.max(0, mi - (kxy - kr - kc + 1) / (2 * total * Math.LN2))
}

function mutualInformation(counts: Float64Array): number {
  let total = 0
  for (const v of counts) total += v
  if (total < 20) return 0
  const pCtx = [0, 0]
  const pSig = new Float64Array(SCALE_DEGREES)
  for (let s = 0; s < SCALE_DEGREES; s++) {
    for (let k = 0; k < 2; k++) {
      pSig[s] += counts[s * 2 + k] / total
      pCtx[k] += counts[s * 2 + k] / total
    }
  }
  let mi = 0
  for (let s = 0; s < SCALE_DEGREES; s++) {
    for (let k = 0; k < 2; k++) {
      const p = counts[s * 2 + k] / total
      if (p > 0) mi += p * Math.log2(p / (pSig[s] * pCtx[k]))
    }
  }
  return mi
}

/** F6: per quanti tick un fulmine resta nella memoria del mondo (dieci secondi) */
const STRIKE_MEMORY = 150

/** F6: quanto può restringersi e allargarsi un lago rispetto alla forma di partenza, e di quanto cambia a ogni gradino */
export const LAKE_MIN = 0.75
export const LAKE_MAX = 1.3
export const LAKE_STEP = 0.05
/** ogni quanti secondi di mondo si controlla se un lago ha cambiato gradino (mezza giornata): ricalcolare il terreno costa */
export const LAKE_EVERY_S = 480
/** quanto in fretta il livello insegue il suolo, per secondo di mondo: circa quattro giorni per adeguarsi. I laghi seguono le stagioni, non il tempo di giornata (a 0,002 cambiavano due volte al giorno e le alghe di riva morivano di continuo) */
export const LAKE_RATE = 0.0005

/** centro di un poligono piatto (media dei vertici) */
function polyCenter(p: Poly): [number, number] {
  let x = 0
  let y = 0
  for (let i = 0; i < p.length; i += 2) {
    x += p[i]
    y += p[i + 1]
  }
  return [x / (p.length / 2), y / (p.length / 2)]
}

/** il poligono allargato o ristretto attorno al suo centro */
function scalePoly(p: Poly, k: number): Poly {
  const [cx, cy] = polyCenter(p)
  const out: Poly = new Array(p.length)
  for (let i = 0; i < p.length; i += 2) {
    out[i] = cx + (p[i] - cx) * k
    out[i + 1] = cy + (p[i + 1] - cy) * k
  }
  return out
}

/** F8: un Float64Array come blocco binario in base64 (bit esatti), con un prefisso che lo distingue da una lista */
export function packF64(a: Float64Array): string {
  return 'f64:' + Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
}
/** l'inverso: accetta la lista di numeri dei salvataggi di sempre oppure il blocco binario */
export function unpackF64(v: ArrayLike<number> | string): ArrayLike<number> {
  if (typeof v !== 'string') return v
  const b = Buffer.from(v.slice(4), 'base64')
  return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
