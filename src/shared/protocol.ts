/** Messaggi server -> client (WebSocket, JSON). Condivisi tra server e browser. */

/** Un dipinto del mondo, affiancato agli altri. */
export interface PanelInfo {
  night: string
  day?: string
  x: number
  w: number
  mirror: boolean
}

export interface Patch {
  x: number
  y: number
  r: number
  water: boolean
}

/** Aspetto di una creatura: geni del corpo (0..1) nell'ordine di BODY_GENES. */
export interface Look {
  id: number
  body: number[]
  name: string
  species: number
  generation: number
  /** casata (id del fondatore) */
  house?: number
  /** tick di nascita: i piccoli si disegnano più piccoli e crescono */
  born?: number
  /** durata della vita in tick (dipende dalla taglia): da qui le rughe degli anziani */
  lifespan?: number
  /** P6c: programma di sviluppo del corpo (12 moduli × 8), solo con EXP.bodyGen */
  morph?: number[]
}

export interface HouseInfo {
  id: number
  name: string
  count: number
  gen: number
}

export interface SpeciesInfo {
  id: number
  name: string
  count: number
  bornTick: number
}

export type SimEvent =
  | { t: 'birth'; id: number; parents: [number, number] | null; species: number; generation: number }
  | { t: 'death'; id: number; cause: 'hunger' | 'age' | 'predator' | 'bitten'; age: number; x: number; y: number }
  | { t: 'signal'; id: number; x: number; y: number; degree: number; timbre: number }
  | { t: 'species'; id: number; name: string; from: number | null }
  | { t: 'extinct'; id: number; name: string; lifespan: number }
  | { t: 'immigrant'; id: number }
  | { t: 'intervention'; kind: string; by: string; x: number; y: number }
  | { t: 'bite'; id: number; target: number; x: number; y: number }
  | { t: 'give'; id: number; target: number; x: number; y: number }
  | { t: 'fruit'; by: number[]; x: number; y: number }
  | { t: 'nest'; x: number; y: number; size: number }
  | { t: 'predation'; id: number; x: number; y: number; killed: boolean; by?: 'shade' | 'prowler' }
  /** P6b: predatori che evolvono */
  | { t: 'predbirth'; kind: 'shade' | 'prowler'; x: number; y: number }
  | { t: 'preddeath'; kind: 'shade' | 'prowler'; x: number; y: number; cause: 'hunger' | 'killed'; by?: number }
  | { t: 'predhit'; id: number; kind: 'shade' | 'prowler'; x: number; y: number }
  /** ricolonizzazione di una nicchia quasi scomparsa (0 erba, 1 alghe, 2 bacche) */
  | { t: 'rescue'; niche: number; count: number }
  /** 8.3: imitazione di un canto (chi impara da chi) e leader (chi è seguito da molti) */
  | { t: 'imitate'; id: number; from: number; degree: number }
  | { t: 'leader'; id: number; phase: 'rise' | 'end'; followers: number }
  /** 8.6a: un muro di sassi (almeno 4 contigui) è comparso */
  | { t: 'wall'; x: number; y: number; stones: number }
  /** 8.6b: un luogo prende un nome (si sosta e si canta lì senza cibo, per generazioni) o lo perde */
  | { t: 'landmark'; id: number; x: number; y: number; name: string; phase: 'rise' | 'fade' }
  /** 8.6c: un culto: una casata che canta soprattutto in un luogo con nome (o smette) */
  | { t: 'cult'; place: number; placeName: string; house: number; houseName: string; share: number; phase: 'rise' | 'fade' }
  | { t: 'house'; id: number; name: string; phase: 'rise' | 'end'; count: number; generations: number }
  | { t: 'season'; season: 'spring' | 'summer' | 'autumn' | 'winter'; weather: 'mild' | 'rain' | 'dry' }
  | { t: 'fire'; x: number; y: number; cells: number }
  /** F6: un fulmine è caduto qui (può accendere un incendio, che arriva come evento a parte) */
  | { t: 'strike'; x: number; y: number }
  | { t: 'climate'; kind: 'drought' | 'superbloom' | 'longnight' | 'strangers'; phase: 'start' | 'end' }
  /** il server è rimasto spento a lungo (blackout, guasto): il mondo non è andato avanti nel frattempo */
  | { t: 'blackout'; sleptS: number }

/** P5: vegetazione, 4 byte per cella (erba, cespugli, sentiero, cenere) in base64 */
export interface VegInfo {
  cols: number
  rows: number
  cell: number
  data: string
  /** F5: se il messaggio copre solo una zona, l'angolo in alto a sinistra della sua prima cella (unità mondo); `cols` e `rows` sono quelli della zona */
  x0?: number
  y0?: number
  /** P5b: piante individuali, 8 byte ciascuna in base64: x (2), y (2), taglia, tinta, forma, flag (bit0 frutto, bit1 acqua, bit2-7 difesa) */
  plants?: string
}

/**
 * La genesi: la sequenza d'apertura del mondo, una volta sola, al tick 0.
 * 'waiting' = il mondo è fermo e aspetta il via dalla Regia; 'running' = la sequenza è in corso (t secondi su total).
 */
export interface GenesisInfo {
  phase: 'waiting' | 'running'
  t: number
  total: number
  /** solo in attesa, se c'è un orario di partenza (VAEL_GENESIS_AT): secondi che mancano al via automatico */
  startsIn?: number
  /** solo nell'hello: le prime creature nell'ordine in cui si svegliano (erba, poi acqua, poi bacche) */
  order?: number[]
}

export interface HelloMsg {
  type: 'hello'
  /** presente solo finché la genesi non è finita */
  genesis?: GenesisInfo
  width: number
  height: number
  dayTicks: number
  /** età adulta in tick */
  maturityTicks?: number
  /** se il server si è appena risvegliato da un'assenza lunga: quanti secondi è rimasto spento */
  slept?: number
  tps: number
  seed: number
  tick: number
  minY: number
  panels: PanelInfo[]
  /** contorni di acqua e massi (poligoni piatti x,y,...) per il debug visivo */
  water: number[][]
  rocks: number[][]
  /** quinte solo visive, con la y del piede */
  occluders: { poly: number[]; base: number }[]
  patches: Patch[]
  looks: Look[]
  species: SpeciesInfo[]
  lights: LightInfo[]
  /** P5: vegetazione (solo con l'ecologia viva) */
  veg?: VegInfo
  /** F5: mondo generato: campi delle regioni (valori 0..1 riga per riga) e altezza di uno schermo; il terreno si disegna da qui */
  regions?: { cols: number; rows: number; cell: number; wet: number[]; fertile: number[]; warm: number[] }
  screenH?: number
}

/** Luce dal cielo (intervento del pubblico); `food` = con pioggia di cibo, altrimenti solo luce. */
export interface LightInfo {
  x: number
  y: number
  r: number
  until: number
  food: boolean
}

/**
 * Stato compatto per frame. `c` è piatto: per ogni creatura
 * [id, x, y, angle*100, energy%, flags, paura%, affetto%] con flags bit0=dorme bit1=vuole accoppiarsi bit2=in acqua bit3=ha urtato bit4=porta un oggetto bit5=l'oggetto è un rametto bit6=nel nido bit7=dolore
 */
export interface FrameMsg {
  type: 'frame'
  /** presente solo durante la genesi (il mondo è fermo al tick 0) */
  genesis?: GenesisInfo
  tick: number
  dark: number
  c: number[]
  looks: Look[]
  events: SimEvent[]
  /** cibo: [x, y, tipo] piatto, inviato ogni secondo (tipo: 0 terra/erba, 1 acqua/alghe, 2 bacche) */
  food?: number[]
  /** P5: vegetazione, ogni 10 secondi (solo con l'ecologia viva) */
  veg?: VegInfo
  species?: SpeciesInfo[]
  /** casate più numerose: ogni secondo */
  houses?: HouseInfo[]
  /** Prowlers [x, y, angolo*100]: ogni tick */
  prowls?: number[]
  /** luci attive, inviate ogni secondo */
  lights?: LightInfo[]
  /** oggetti liberi [x, y, tipo(0 sasso, 1 rametto)], frutti [x, y, colpi], nidi [x, y, oggetti]: ogni secondo */
  items?: number[]
  fruits?: number[]
  nests?: number[]
  /** clima: ogni secondo */
  climate?: ClimateInfo
  /** F6: i contorni dell'acqua sono cambiati (laghi che crescono o si ritirano): poligoni piatti come nell'hello */
  water?: number[][]
  /** F6: cielo per regioni, ogni secondo (solo mondi generati con il clima per regioni) */
  sky?: SkyInfo
  /** frase del narratore, quando ce n'è una nuova */
  narration?: string
  /** Predatori che dormono fuori dal loro orario [x, y, taglia*100, tipo 0 Ombra 1 Vagabondo]: una volta al secondo. Solo grafica. */
  sleep?: number[]
  /** Ombre [x, y, angolo*100]: ogni tick (sono poche) */
  preds: number[]
  /** F5: presente se il fotogramma contiene solo una zona del mondo [x, y, w, h] (vedi interest.ts) */
  area?: number[]
  /** F5: riassunto di tutte le creature [id, x, y], una volta al secondo, solo nei fotogrammi di zona */
  over?: number[]
}

/**
 * F6: il cielo sopra ogni cella delle regioni. `data` è base64 di quattro strati da un byte per cella (0..255),
 * uno dopo l'altro: nuvole, umidità del suolo, pioggia, neve a terra. `wind` è [angolo in centesimi di radiante, forza in centesimi].
 */
export interface SkyInfo {
  cols: number
  rows: number
  cell: number
  data: string
  wind: [number, number]
}

export interface ClimateInfo {
  season: 'spring' | 'summer' | 'autumn' | 'winter'
  weather: 'mild' | 'rain' | 'dry'
  event: 'drought' | 'superbloom' | 'longnight' | null
  /** secondi di mondo alla prossima stagione */
  nextSeasonS: number
}

export interface ReloadMsg {
  type: 'reload'
}

/** Nessun mondo caricabile: il server aspetta un intervento umano e intanto va in onda la pagina di cortesia. */
export interface StandbyMsg {
  type: 'standby'
}

export type ServerMsg = HelloMsg | FrameMsg | ReloadMsg | StandbyMsg

export const CREATURE_STRIDE = 8
