/**
 * VAEL - Core Type Definitions
 *
 * Questo file definisce tutte le strutture dati fondamentali del mondo VAEL.
 * Ogni Anima, ogni legame, ogni memoria è tipizzata qui.
 */

// ============================================================================
// IDENTITÀ E POSIZIONE
// ============================================================================

export interface Vector2D {
  x: number
  y: number
}

/**
 * 3D Vector for true spatial movement.
 * z = altitude/depth: negative = underground/underwater, 0 = surface, positive = air
 * Range typically: -10 (deep underground/water) to +20 (high sky)
 */
export interface Vector3D {
  x: number
  y: number
  z: number  // altitude: -10 to +20
}

/**
 * Altitude layer for rendering and behavior.
 * Determines visual depth and interaction rules.
 */
export type AltitudeLayer =
  | 'underground'  // z < -2: tunnels, caves, deep water
  | 'underwater'   // -2 <= z < 0: swimming depth
  | 'surface'      // z == 0: ground level
  | 'low_air'      // 0 < z <= 3: hovering, jumping
  | 'sky'          // 3 < z <= 10: flying
  | 'high_sky'     // z > 10: soaring, rare

export interface WorldBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export type AnimaId = string
export type ZoneType = 'nexus' | 'grove' | 'depths' | 'peaks' | 'void' | 'frontier'

// ============================================================================
// PERSONALITÀ - Il "DNA comportamentale" di ogni Anima
// ============================================================================

export interface Personality {
  /** Tendenza a esplorare vs restare fermi (0-1) */
  curiosity: number
  /** Tendenza a cercare altri vs stare soli (0-1) */
  sociality: number
  /** Tendenza a creare pattern vs seguire routine (0-1) */
  creativity: number
  /** Tendenza ad affrontare l'ignoto vs evitarlo (0-1) */
  courage: number
}

// ============================================================================
// MORFOLOGIA - Il "DNA visivo" che evolve di generazione in generazione
// ============================================================================

/**
 * Morphology: definisce l'aspetto visivo di un'Anima.
 *
 * Questi tratti sono ereditati (con mutazioni) dai genitori
 * e determinano come l'Anima viene disegnata sul canvas.
 */
export interface Morphology {
  /** @deprecated - Ora tutte le forme sono 'emergent' */
  shapeType: ShapeType
  /** Numero di vertici/punti (3-12) */
  vertices: number
  /** Quanto la forma è irregolare/organica (0-1) */
  irregularity: number
  /** Quanto la forma pulsa/respira (0-1) */
  pulseIntensity: number
  /** Offset rotazione base (0-2π) */
  rotationOffset: number
  /** Quanto il glow si estende (0.5-2) */
  glowRadius: number
  /** Opacità del nucleo interno (0.3-1) */
  coreOpacity: number
  /** Pattern di colore secondario (variazione hue) */
  colorShift: number

  // === NUOVI CAMPI PER FORME EMERGENTI ===

  /** Punti che definiscono la forma - evolvono nel tempo */
  shapePoints?: ShapePoint[]
  /** Fluidità - quanto la forma ondeggia (0-1) */
  fluidity?: number
  /** Asimmetria - quanto i lati differiscono (0-1) */
  asymmetry?: number
  /** Complessità frattale - dettaglio dei bordi (0-1) */
  fractalDepth?: number
}

// ============================================================================
// APPENDICI - Sistema evolutivo di arti/organi
// ============================================================================

/**
 * Categoria funzionale dell'appendice.
 * Determina il ruolo nell'ecosistema.
 */
export type AppendageCategory =
  | 'locomotion'   // Movimento
  | 'manipulation' // Presa, manipolazione
  | 'sensory'      // Percezione
  | 'feeding'      // Alimentazione
  | 'defense'      // Difesa/protezione
  | 'communication'// Comunicazione
  | 'exotic'       // Sensi/organi alieni

/**
 * Tipi di appendici che possono evolvere.
 * Include organi terrestri, acquatici, e anche alieni.
 */
export type AppendageType =
  // --- LOCOMOZIONE ---
  | 'fin'          // Pinna - per muoversi in acqua
  | 'leg'          // Zampa - per camminare su terra
  | 'wing'         // Ala - per volare nell'aria
  | 'cilia'        // Ciglia - movimento lento, filtraggio
  | 'membrane'     // Membrana - per planare o nuotare
  | 'jet'          // Propulsione a getto (come calamari)
  | 'pseudopod'    // Pseudopodo - movimento ameboide

  // --- MANIPOLAZIONE ---
  | 'tendril'      // Tentacolo - presa flessibile
  | 'claw'         // Artiglio - presa forte
  | 'sucker'       // Ventosa - adesione
  | 'proboscis'    // Proboscide - strumento preciso

  // --- SENSORI TERRESTRI ---
  | 'eye'          // Occhio - percezione visiva
  | 'antenna'      // Antenna - percezione chimica/tattile
  | 'ear'          // Orecchio - percezione sonora
  | 'nose'         // Naso/narici - olfatto
  | 'whisker'      // Vibrisse - percezione tattile fine

  // --- ALIMENTAZIONE ---
  | 'mouth'        // Bocca base - ingestione
  | 'filter'       // Filtro - alimentazione passiva
  | 'stinger'      // Pungiglione - inietta/preleva
  | 'absorber'     // Assorbimento diretto - osmosi
  | 'root'         // Radice - ancoraggio e assorbimento

  // --- DIFESA ---
  | 'spike'        // Spina - difesa passiva
  | 'shell'        // Guscio - protezione
  | 'camouflage'   // Camuffamento - mimetismo
  | 'toxin'        // Ghiandola tossica

  // --- COMUNICAZIONE ---
  | 'biolume'      // Bioluminescenza - luce
  | 'vibrator'     // Vibrazione - suoni
  | 'chromato'     // Cromatoforo - cambia colore

  // --- SENSI ALIENI (sconosciuti sulla Terra) ---
  | 'gravisen'     // Percezione gravitazionale
  | 'magnesen'     // Senso magnetico avanzato
  | 'timesen'      // Percezione del flusso temporale
  | 'echomind'     // Eco-localizzazione mentale (non sonora)
  | 'aurasen'      // Percepisce l'energia vitale altrui
  | 'voidtouch'    // Percepisce il vuoto/assenza
  | 'quantum'      // Percezione di stati quantistici (superposizione)
  | 'dreamlink'    // Connessione onirica con altri

/**
 * Una singola appendice con le sue caratteristiche.
 * Ereditate con mutazioni dai genitori.
 */
export interface Appendage {
  /** Tipo di appendice */
  type: AppendageType
  /** Categoria funzionale */
  category: AppendageCategory
  /** Quanto è sviluppata (0-1), influenza efficacia */
  development: number
  /** Posizione relativa sul corpo (angolo 0-2π) */
  position: number
  /** Dimensione relativa (0.2-2.0) */
  size: number
  /** Colore relativo al corpo (shift hue) */
  hueShift: number
  /** Simmetria: se true, appare anche sul lato opposto */
  symmetric: boolean
  /** Tick in cui è apparsa (per evoluzione) */
  evolvedAtTick: number
  /** Numero di questa appendice (es: 2 occhi, 4 zampe) */
  count: number
  /** Mutazioni uniche (variazioni visuali) */
  mutations: string[]
}

/**
 * Corpo completo con tutte le appendici.
 * Determina capacità di movimento, interazione, sopravvivenza.
 */
export interface Body {
  /** Lista di appendici */
  appendages: Appendage[]
  /** Adattamento all'acqua (0-1), calcolato dalle appendici */
  aquaticAdaptation: number
  /** Adattamento alla terra (0-1) */
  terrestrialAdaptation: number
  /** Adattamento all'aria (0-1) */
  aerialAdaptation: number
  /** Capacità di manipolazione (0-1) */
  manipulationAbility: number
  /** Capacità percettiva (0-1) */
  perceptionAbility: number
  /** Resistenza/difesa (0-1) */
  defenseAbility: number
}

// ============================================================================
// BIOMI - Ambienti diversi nell'ecosistema
// ============================================================================

/**
 * Tipi di bioma nell'ecosistema.
 * Ogni bioma richiede adattamenti specifici.
 */
export type BiomeType =
  | 'water'        // Acqua - richiede pinne/ciglia
  | 'shallows'     // Acque basse - transizione
  | 'land'         // Terra - richiede zampe
  | 'air'          // Aria - richiede ali
  | 'depths'       // Profondità oscure - richiede bioluminescenza
  | 'canopy'       // Chioma alta - tra terra e aria

/**
 * Una cella di bioma con le sue proprietà.
 */
export interface BiomeCell {
  /** Tipo di bioma */
  type: BiomeType
  /** Intensità/profondità del bioma (0-1) */
  intensity: number
  /** Risorse disponibili qui (0-1) */
  resources: number
  /** Corrente/vento (direzione e forza) */
  flow: Vector2D
}

/**
 * Proprietà di un tipo di bioma.
 */
export interface BiomeProperties {
  /** Nome visualizzato */
  name: string
  /** Colore base */
  color: string
  /** Energia richiesta per muoversi qui (moltiplicatore) */
  movementCost: number
  /** Appendici preferite per sopravvivere */
  preferredAppendages: AppendageType[]
  /** Appendici che danno bonus */
  bonusAppendages: AppendageType[]
  /** Moltiplicatore risorse */
  resourceMultiplier: number
  /** Opacità rendering */
  opacity: number
  /** Densità del medium (aria=0.1, acqua=1.0, profondità=1.5) */
  density: number
  /** Viscosità (resistenza al movimento) */
  viscosity: number
}

// ============================================================================
// FISICA - Le leggi fisiche di VAEL (diverse dalla Terra)
// ============================================================================

/**
 * Costanti fisiche del mondo VAEL.
 * Queste non sono identiche alla fisica terrestre!
 */
export interface PhysicsConstants {
  /** Gravità di VAEL (può essere diversa dalla Terra) */
  gravity: number
  /** Direzione della gravità (non sempre verso il basso!) */
  gravityDirection: Vector2D
  /** Attrito base del mondo */
  baseFriction: number
  /** Velocità massima globale */
  terminalVelocity: number
  /** Quanto l'energia influenza la massa */
  energyMassRatio: number
}

/**
 * Stato fisico di un'Anima.
 * Ogni Anima ha proprietà fisiche proprie.
 * NOW WITH TRUE 3D PHYSICS!
 */
export interface PhysicsState {
  /** Velocità attuale (3D: include movimento verticale) */
  velocity: Vector3D
  /** Accelerazione (3D: gravità, spinte verticali) */
  acceleration: Vector3D
  /** Massa (influenzata da size e body) */
  mass: number
  /** Galleggiamento (negativo = affonda, positivo = galleggia/vola) */
  buoyancy: number
  /** Attrito specifico (dipende da appendici) */
  friction: number
  /** Se è ancorato (radici, ventose) */
  anchored: boolean
  /** Capacità di volo: 0 = no, 1 = hovering, 2+ = true flight */
  flightCapability: number
  /** Capacità di nuoto/immersione: 0 = no, 1 = surface, 2+ = deep diving */
  swimCapability: number
  /** Capacità di scavare: 0 = no, 1 = shallow, 2+ = deep tunneling */
  digCapability: number
  /** Target altitude - where the Anima wants to be */
  targetAltitude: number
}

/**
 * Forza applicata a un'Anima.
 * Usato per correnti, vento, gravità, spinte.
 * NOW 3D: includes vertical forces (updrafts, gravity, buoyancy)
 */
export interface Force {
  /** Direzione e intensità (3D: z = forza verticale) */
  vector: Vector3D
  /** Tipo di forza */
  type: ForceType
  /** Durata residua (ticks) */
  duration: number
  /** Sorgente della forza (id anima, bioma, evento) */
  source: string
}

export type ForceType =
  | 'gravity'      // Gravità costante
  | 'current'      // Corrente d'acqua
  | 'wind'         // Vento
  | 'thrust'       // Spinta da movimento proprio
  | 'push'         // Spinta da altra Anima
  | 'attraction'   // Attrazione (magnetica, gravitazionale locale)
  | 'repulsion'    // Repulsione
  | 'buoyancy'     // Spinta di Archimede
  | 'drag'         // Resistenza del medium
  | 'exotic'       // Forze aliene (quantistiche, temporali)

/**
 * Campo di forza in una zona.
 * Rappresenta correnti, venti, campi gravitazionali locali.
 */
export interface ForceField {
  /** ID del campo */
  id: string
  /** Centro del campo */
  center: Vector2D
  /** Raggio di influenza */
  radius: number
  /** Forza al centro */
  strength: number
  /** Tipo di forza */
  type: ForceType
  /** Direzione (per correnti/venti) o null (per campi radiali) */
  direction: Vector2D | null
  /** Decadimento con la distanza (0-1) */
  falloff: number
  /** Variazione nel tempo (0 = costante, 1 = molto variabile) */
  turbulence: number
}

/**
 * ShapePoint: un punto che definisce la forma in coordinate polari.
 * La forma emerge dalla combinazione di questi punti.
 */
export interface ShapePoint {
  /** Angolo in radianti (0-2π) */
  angle: number
  /** Raggio relativo (0.3-1.7, dove 1 = raggio base) */
  radius: number
  /** Curvatura locale (-1 concavo, 0 lineare, 1 convesso) */
  curvature: number
}

/**
 * @deprecated Mantenuto per retrocompatibilità, non più usato
 */
export type ShapeType =
  | 'circle'
  | 'blob'
  | 'star'
  | 'polygon'
  | 'flower'
  | 'crystal'
  | 'emergent'  // Nuovo tipo: forma completamente emergente

// ============================================================================
// MEMORIA E RELAZIONI
// ============================================================================

export type MemoryType =
  | 'birth'           // Nascita
  | 'encounter'       // Incontro con altra Anima
  | 'bond_formed'     // Legame creato
  | 'bond_broken'     // Legame perso
  | 'creation'        // Ha creato qualcosa (pattern, simbolo)
  | 'discovery'       // Ha scoperto una zona nuova
  | 'near_death'      // Quasi morta (energia critica)
  | 'witnessed_death' // Ha visto un'altra Anima trascendere
  | 'received_gift'   // Ha ricevuto energia da un visitatore
  | 'dream'           // Ricordo di un sogno significativo

export interface Memory {
  id: string
  tick: number
  type: MemoryType
  /** Dati specifici del ricordo */
  data: Record<string, unknown>
  /** Intensità emotiva del ricordo (0-1) */
  intensity: number
}

export type BondType = 'friend' | 'family' | 'rival' | 'mentor' | 'stranger'

export interface Bond {
  targetId: AnimaId
  type: BondType
  /** Forza del legame (-1 a 1, negativo = ostilità) */
  strength: number
  /** Quando si sono incontrati la prima volta */
  formedAtTick: number
  /** Ultimo tick di interazione */
  lastInteractionTick: number
}

// ============================================================================
// STATI E EMOZIONI
// ============================================================================

export type AnimaState =
  | 'awake'     // Sveglia e attiva
  | 'resting'   // Si riposa (recupera energia lentamente)
  | 'dreaming'  // Sta sognando (elabora memorie)
  | 'creating'  // Sta creando un pattern/simbolo
  | 'bonding'   // Sta interagendo profondamente con un'altra Anima
  | 'wandering' // Sta esplorando senza meta
  | 'dying'     // In fase di trascendenza
  | 'fighting'  // In combattimento con un rivale
  | 'teaching'  // Sta insegnando a un'altra Anima
  | 'learning'  // Sta imparando da un mentore
  | 'nurturing' // Si prende cura di un familiare
  | 'socializing' // Interazione sociale generica
  | 'eating'    // Sta mangiando una risorsa

export type Emotion =
  | 'peaceful'    // Stato neutro positivo
  | 'curious'     // Interessata a qualcosa
  | 'joyful'      // Felice (post-interazione positiva)
  | 'lonely'      // Sola da troppo tempo
  | 'anxious'     // Energia bassa o pericolo
  | 'creative'    // In stato di flusso creativo
  | 'nostalgic'   // Ricorda il passato
  | 'angry'       // Arrabbiata (durante combattimento)
  | 'affectionate' // Affettuosa (durante tocco/cura)
  | 'hopeful'    // Aspettativa positiva

// ============================================================================
// LINGUAGGIO EMERGENTE - Sistema di glifi
// ============================================================================

/**
 * Glyph: un simbolo nel linguaggio emergente delle Animae.
 *
 * I glifi nascono quando un'Anima "crea" e possono essere
 * condivisi durante la socializzazione. Col tempo, glifi simili
 * si diffondono nella popolazione creando un linguaggio condiviso.
 */
export interface Glyph {
  /** ID univoco del glifo */
  id: string
  /** Pattern visivo (array di 9 valori 0-1 per griglia 3x3) */
  pattern: number[]
  /** Significato originale (zona, emozione, concetto) */
  meaning: GlyphMeaning
  /** Frequenza audio associata (Hz) */
  frequency: number
  /** Tick di creazione */
  createdAtTick: number
  /** ID dell'Anima creatrice */
  creatorId: AnimaId
  /** Quante volte è stato condiviso */
  shareCount: number

  // === PEDIGREE CULTURALE (per tracciare eredità) ===
  /** Generazione dell'Anima che ha creato questo glifo originalmente */
  generationOrigin?: number
  /** ID dell'Anima che ha creato questo glifo originalmente (può essere diverso da creatorId se ereditato) */
  originalCreatorId?: string
  /** Catena di IDs degli antenati che hanno trasmesso questo glifo */
  inheritanceChain?: string[]
}

export type GlyphMeaning =
  | 'self'       // "Io"
  | 'other'      // "Tu/altro"
  | 'place'      // Riferimento a una zona
  | 'energy'     // Energia/cibo
  | 'danger'     // Pericolo
  | 'friend'     // Amicizia
  | 'joy'        // Gioia
  | 'sadness'    // Tristezza
  | 'question'   // Domanda
  | 'greeting'   // Saluto
  | 'abstract'   // Concetto astratto (evoluzioni successive)

export interface Vocabulary {
  /** Glifi conosciuti */
  known: Glyph[]
  /** Glifi creati personalmente */
  created: string[] // IDs
  /** Ultimo glifo usato */
  lastUsedGlyphId: string | null
  /** Tick ultimo scambio linguistico */
  lastExchangeTick: number
}

// ============================================================================
// VOCE E SUONI - Sistema di comunicazione sonora emergente
// ============================================================================

/**
 * Voice: la "voce" unica di ogni Anima, derivata dalla sua Neural Network.
 *
 * Ogni Anima ha un timbro vocale unico basato sui pesi della sua rete neurale.
 * Questo permette comunicazione sonora e sviluppo di linguaggio emergente.
 */
export interface Voice {
  /** Frequenza base della voce (Hz, 80-800) - determina il "tono" */
  baseFrequency: number
  /** Armoniche che definiscono il timbro [ratio, amplitude][] */
  harmonics: [number, number][]
  /** Modulazione frequenza - quanto varia durante l'emissione (0-1) */
  frequencyModulation: number
  /** Modulazione ampiezza - "tremolo" della voce (0-1) */
  amplitudeModulation: number
  /** Velocità di attacco del suono (0-1, 0=lento, 1=istantaneo) */
  attackSpeed: number
  /** Velocità di decadimento (0-1) */
  decaySpeed: number
  /** "Ruvidezza" della voce - noise component (0-1) */
  roughness: number
  /** Quanto è "calda" vs "fredda" la voce (0-1) */
  warmth: number
}

/**
 * SoundType: tipo di suono che un'Anima può emettere.
 * Evolve con le generazioni.
 */
export type SoundType =
  | 'pulse'      // Gen 0: semplice pulsazione
  | 'chirp'      // Gen 1: cinguettio breve
  | 'tone'       // Gen 2: nota sostenuta
  | 'warble'     // Gen 3: nota modulata
  | 'call'       // Gen 4+: richiamo complesso
  | 'phrase'     // Gen 6+: sequenza di suoni
  | 'word'       // Gen 8+: "parola" emergente

/**
 * SoundEmission: un singolo suono emesso da un'Anima.
 */
export interface SoundEmission {
  /** ID univoco dell'emissione */
  id: string
  /** ID dell'Anima che ha emesso */
  emitterId: AnimaId
  /** Tick di emissione */
  tick: number
  /** Tipo di suono */
  soundType: SoundType
  /** Frequenza effettiva (Hz) */
  frequency: number
  /** Durata (ms) */
  duration: number
  /** Intensità/volume (0-1) */
  intensity: number
  /** Pattern ritmico (array di durate relative) */
  rhythmPattern: number[]
  /** Significato intenzionale (se presente) */
  meaning?: GlyphMeaning
  /** Posizione di emissione */
  position: Vector2D
  /** Raggio di propagazione */
  radius: number
}

/**
 * Phoneme: unità base del linguaggio sonoro emergente.
 * Come un "fonema" nel linguaggio umano.
 */
export interface Phoneme {
  /** ID univoco */
  id: string
  /** Pattern di frequenze che lo definiscono */
  frequencyPattern: number[]
  /** Durata base (ms) */
  baseDuration: number
  /** Quante volte è stato usato */
  usageCount: number
  /** ID dell'Anima che l'ha "inventato" */
  originatorId: AnimaId
  /** Tick di creazione */
  createdAtTick: number
}

/**
 * SoundWord: una "parola" nel linguaggio emergente.
 * Sequenza di fonemi con significato associato.
 */
export interface SoundWord {
  /** ID univoco */
  id: string
  /** Sequenza di phoneme IDs */
  phonemes: string[]
  /** Significato associato */
  meaning: GlyphMeaning
  /** Forza dell'associazione significato-suono (0-1) */
  meaningStrength: number
  /** Quante volte è stata usata/riconosciuta */
  usageCount: number
  /** ID dell'Anima creatrice */
  creatorId: AnimaId
  /** Tick di creazione */
  createdAtTick: number
}

/**
 * SoundVocabulary: vocabolario sonoro di un'Anima.
 * Evolve con esperienza e interazioni.
 */
export interface SoundVocabulary {
  /** Fonemi conosciuti */
  knownPhonemes: Phoneme[]
  /** Parole conosciute */
  knownWords: SoundWord[]
  /** Parole create personalmente */
  createdWordIds: string[]
  /** Ultimo suono emesso */
  lastEmission: SoundEmission | null
  /** Ultimo suono ricevuto/percepito */
  lastReceived: SoundEmission | null
  /** Contatore emissioni totali */
  totalEmissions: number
}

// ============================================================================
// CERVELLO - Sistema di apprendimento semplice
// ============================================================================

/**
 * Tipo azione per il sistema di apprendimento
 */
export type BrainAction = 'move' | 'rest' | 'explore' | 'socialize' | 'create' | 'flee'

/**
 * Struttura della rete neurale per le Animae.
 * MLP: Input (8) → Hidden (12, ReLU) → Output (6, Softmax)
 */
export interface NeuralNetwork {
  /** Pesi input→hidden [inputSize][hiddenSize] */
  weightsInputHidden: number[][]
  /** Bias hidden layer */
  biasHidden: number[]
  /** Pesi hidden→output [hiddenSize][outputSize] */
  weightsHiddenOutput: number[][]
  /** Bias output layer */
  biasOutput: number[]
  /** Dimensione input */
  inputSize: number
  /** Dimensione hidden layer */
  hiddenSize: number
  /** Dimensione output (numero azioni) */
  outputSize: number
  /** Learning rate per reinforcement */
  learningRate: number
  /** Quante inferenze ha fatto */
  totalInferences: number
  /** Generazione della rete (quante mutazioni) */
  generation: number
}

/**
 * Brain: sistema di apprendimento delle Animae.
 *
 * Include:
 * - Sistema legacy (pesi semplici) per backward compatibility
 * - Neural Network per comportamenti emergenti e imprevedibilità
 */
export interface Brain {
  /** Pesi per le azioni possibili (sistema legacy, ancora usato come fallback) */
  actionWeights: {
    move: number
    rest: number
    explore: number
    socialize: number
    create: number
    flee: number
  }
  /** Bias generale (ottimismo/pessimismo) */
  optimism: number
  /** Tasso di apprendimento individuale */
  learningRate: number

  // === NEURAL NETWORK (comportamenti emergenti) ===

  /** Rete neurale per decisioni - se presente, viene usata */
  neuralNetwork?: NeuralNetwork

  // === Q-LEARNING (apprendimento per rinforzo) ===

  /** Q-Brain per apprendimento stato-azione */
  qBrain?: QBrain

  // === LEARNING STATE (tracciamento per update) ===

  /** Ultimo stato osservato (per reward differito) */
  lastState?: {
    energy: number
    zone: string
    nearbyCount: number
    cycle: string
    hasBonds: boolean
  }
  /** Ultima azione eseguita */
  lastAction?: string
  /** Ultimo input della rete neurale (per backprop) */
  lastNeuralInput?: number[]
}

/** Tipo azione per Q-Learning */
export type QAction = 'move' | 'rest' | 'explore' | 'socialize' | 'create' | 'flee'

/**
 * Q-Brain: Sistema di apprendimento Q-Learning.
 * Impara associazioni stato-azione dall'esperienza.
 */
export interface QBrain {
  /** Q-Table: mappa stato → valori Q per ogni azione */
  qTable: Record<string, Record<string, number>>
  /** Discount factor - peso dei reward futuri (0-1) */
  gamma: number
  /** Exploration rate - probabilità di azione random (0-1) */
  epsilon: number
  /** Epsilon minimo */
  minEpsilon: number
  /** Ultimo stato visitato */
  lastState: string | null
  /** Ultima azione eseguita */
  lastAction: QAction | null
  /** Contatore aggiornamenti totali */
  totalUpdates: number
  /** Contatore esplorazioni */
  explorationCount: number
  /** Contatore sfruttamento */
  exploitationCount: number
}

// ============================================================================
// FITNESS - Metriche per la selezione naturale
// ============================================================================

/**
 * FitnessMetrics: metriche che determinano il "successo" evolutivo di un'Anima.
 *
 * Il fitness influenza:
 * - Probabilità di riproduzione (alto fitness = più figli)
 * - Probabilità di sopravvivenza (basso fitness = morte più veloce)
 * - Eredità (figli ereditano tratti da genitori con alto fitness)
 */
export interface FitnessMetrics {
  /** Fitness totale calcolato (0-1, media pesata delle componenti) */
  total: number

  /** Componenti del fitness */
  components: {
    /** Sopravvivenza: quanto a lungo è vissuta rispetto all'età massima (0-1) */
    survival: number
    /** Energia media mantenuta durante la vita (0-1) */
    energyEfficiency: number
    /** Numero di legami formati / max legami (0-1) */
    socialSuccess: number
    /** Numero di figli / media popolazione (0-1) */
    reproductiveSuccess: number
    /** Glifi creati e condivisi con successo (0-1) */
    culturalContribution: number
    /** Quanto bene le appendici si adattano all'ambiente (0-1) */
    environmentalAdaptation: number
    /** Efficienza computazionale della rete neurale - premia reti compatte (0-1) */
    computationalEfficiency?: number
  }

  /** Tick dell'ultimo calcolo */
  lastCalculatedTick: number

  /** Storico fitness (ultimi 10 valori per trend) */
  history: number[]
}

// ============================================================================
// NEAT - NeuroEvolution of Augmenting Topologies
// ============================================================================

/** Tipo di nodo nella rete NEAT */
export type NEATNodeType = 'input' | 'hidden' | 'output' | 'memory'

/** Gene per un nodo NEAT */
export interface NEATNodeGene {
  id: number
  type: NEATNodeType
  activation: 'relu' | 'tanh' | 'sigmoid' | 'linear' | 'sin' | 'gaussian'
  bias: number
  // Per nodi memoria (LSTM-like semplificato)
  memoryDecay?: number // Quanto velocemente dimentica (0-1)
  memoryValue?: number // Valore corrente memorizzato
}

/** Gene per una connessione NEAT */
export interface NEATConnectionGene {
  innovationNumber: number // ID univoco per tracking storico
  inNode: number
  outNode: number
  weight: number
  enabled: boolean
  // Per connessioni ricorrenti (memoria)
  isRecurrent?: boolean
}

/** Genoma NEAT completo - IL CERVELLO CHE EVOLVE */
export interface NEATGenome {
  id: string
  nodes: NEATNodeGene[]
  connections: NEATConnectionGene[]
  fitness: number
  adjustedFitness: number
  species: number
  generation: number
  // Statistiche runtime
  totalActivations: number
  avgReward: number
  complexity: number // Misura della complessità topologica
}

/**
 * STATO EMERGENTE - Non è definito a priori, EMERGE dalla rete neurale!
 * - internalState: "emozioni" emergenti (3 dimensioni continue)
 * - memory: cosa "ricorda" tra tick
 * - signals: proto-linguaggio (4 segnali che altri possono percepire)
 */
export interface EmergentState {
  // Stato interno (feedback loop - diventa "emozione" emergente)
  internalState: [number, number, number]

  // Memoria persistente (cosa "ricorda")
  memory: [number, number]

  // Segnali emessi (proto-linguaggio - altri Animae li percepiscono!)
  signals: [number, number, number, number]

  // Tracking per reward/fitness
  lastActionSuccess: boolean
  lastReward: number
}

// ============================================================================
// ANIMA - L'entità centrale del mondo
// ============================================================================

export interface Anima {
  // --- Identità ---
  id: AnimaId
  /** Nome generato, unico e pronunciabile */
  name: string
  /** Numero di generazioni dalla Genesi */
  generation: number
  /** ID degli antenati (fino a 3 generazioni) */
  lineage: AnimaId[]

  // --- Corpo fisico ---
  /** Posizione 3D: x, y = piano orizzontale, z = altitudine (-10 underground, 0 surface, +20 sky) */
  position: Vector3D
  /** Energia vitale (0-100). A 0 inizia la trascendenza */
  energy: number
  /** Dimensione visiva, cresce con età/esperienza */
  size: number
  /** Colore base (hue 0-360), ereditato con mutazioni */
  hue: number
  /** DNA visivo - determina forma e stile */
  morphology: Morphology
  /** Corpo con appendici - evolve nel tempo */
  body: Body
  /** Bioma attuale dove si trova */
  currentBiome: BiomeType
  /** Stato fisico (velocità, massa, forze) */
  physics: PhysicsState

  // --- Mente ---
  personality: Personality
  brain: Brain

  // --- Memoria ---
  memories: Memory[]
  relationships: Bond[]

  // --- Linguaggio ---
  vocabulary: Vocabulary

  // --- Voce e Suoni ---
  /** Voce unica dell'Anima (derivata dalla Neural Network) */
  voice: Voice
  /** Vocabolario sonoro appreso */
  soundVocabulary: SoundVocabulary

  // --- Metabolismo (opzionale per backward compatibility) ---
  /** Sistema metabolico per alimentazione e scarti */
  metabolism?: Metabolism

  // --- Fitness (selezione naturale) ---
  /** Metriche di fitness per selezione naturale */
  fitness?: FitnessMetrics
  /** Contatore figli generati */
  offspringCount: number

  // --- NEAT Brain (evoluzione topologica) ---
  /** Genoma NEAT - il cervello che evolve strutturalmente */
  neatGenome?: NEATGenome

  // --- Tool System ---
  /** Inventario di strumenti e materiali (imported separately to avoid circular deps) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inventory?: any

  // --- EMERGENT STATE (stato che emerge dalla rete, NON hardcoded!) ---
  /** Stato emergente: emozioni, memoria, segnali - tutto EMERGE dalla rete neurale */
  emergentState?: EmergentState

  // --- Tratti genetici (DNA comportamentale per NEAT) ---
  /** 4 tratti continui [-1,1] che influenzano comportamento */
  geneticTraits?: [number, number, number, number]

  // --- Animazione (espressioni e pose controllate da NEAT) ---
  /** Stato dell'animazione: espressioni, pose arti, pulsazione */
  animationState?: AnimationState

  // --- Cognizione Avanzata (opzionale per backward compatibility) ---
  /** Stato cognitivo completo: coscienza, curiosità, linguaggio, sogni, ToM */
  cognitive?: CognitiveStateRef

  // --- Stato ---
  state: AnimaState
  emotion: Emotion
  /** Ticks vissuti */
  age: number
  /** Ultimo tick in cui ha agito */
  lastActionTick: number

  // --- Meta ---
  /** Tick di nascita */
  bornAtTick: number
  /** Tick di trascendenza (null se viva) */
  transcendedAtTick: number | null
  /** Causa della trascendenza */
  transcendenceCause: 'age' | 'starvation' | 'peaceful' | null
}

// ============================================================================
// MONDO - Lo stato globale dell'universo
// ============================================================================

export type CyclePhase = 'dawn' | 'day' | 'dusk' | 'night'
export type Season = 'growth' | 'peak' | 'harvest' | 'dormant'

export interface WorldTime {
  /** Tick attuale (battito atomico del mondo) */
  tick: number
  /** Fase del ciclo giorno/notte */
  cycle: CyclePhase
  /** Stagione corrente */
  season: Season
  /** Era corrente (incrementa dopo eventi epocali) */
  era: number
  /** Nome dell'era corrente */
  eraName: string
}

export interface WorldStats {
  /** Popolazione attuale */
  population: number
  /** Totale nascite dall'inizio */
  totalBirths: number
  /** Totale trascendenze dall'inizio */
  totalTranscendences: number
  /** Generazione massima raggiunta */
  maxGeneration: number
  /** Energia media della popolazione */
  averageEnergy: number
  /** Età media della popolazione */
  averageAge: number
  /** Densità attuale (Animae / area) */
  density: number
  /** Energia disponibile nel mondo */
  availableEnergy: number
}

// ============================================================================
// ISOLE - Espansione dinamica del mondo
// ============================================================================

/**
 * Island: un'area del mondo che emerge quando la popolazione cresce.
 *
 * L'isola principale (id: 'main') esiste sempre.
 * Nuove isole emergono quando la densità supera una soglia.
 */
export interface Island {
  /** ID univoco dell'isola */
  id: string
  /** Nome dell'isola */
  name: string
  /** Posizione dell'isola nell'universo (angolo top-left) */
  position: Vector2D
  /** Dimensioni dell'isola */
  width: number
  height: number
  /** Tick di creazione */
  createdAtTick: number
  /** ID dell'isola genitore (da cui è emersa) */
  parentIslandId: string | null
  /** Ponte verso l'isola genitore */
  bridge: {
    fromX: number
    fromY: number
    toX: number
    toY: number
    width: number
  } | null
}

export interface Zone {
  type: ZoneType
  /** Bounding box della zona */
  bounds: { x1: number; y1: number; x2: number; y2: number }
  /** Modificatori della zona */
  modifiers: {
    energyDrain: number      // Moltiplicatore consumo energia
    socialBonus: number      // Bonus interazioni sociali
    creativityBonus: number  // Bonus creazione
    birthChance: number      // Probabilità nascite
  }
}

export interface World {
  /** Dimensioni attuali del mondo (cambia con espansione) */
  width: number
  height: number

  /** Tempo del mondo */
  time: WorldTime

  /** Statistiche aggregate */
  stats: WorldStats

  /** Zone del mondo (sistema precedente) */
  zones: Zone[]

  /** Isole del mondo (espansione dinamica) */
  islands: Island[]

  /** Griglia di biomi (nuovo sistema ambiente) */
  biomeGrid: BiomeCell[][]

  /** Campi di forza attivi (correnti, venti, gravità locali) */
  forceFields: ForceField[]

  /** Costanti fisiche del mondo (possono variare con le ere) */
  physics: PhysicsConstants

  /** Tutte le Animae viventi */
  animae: Anima[]

  // --- ECOSISTEMA ---

  /** Risorse fisiche nel mondo (cibo, minerali, materiali alieni) */
  resources: Resource[]

  /** Scarti prodotti dalle Animae (decomposizione) */
  wastes: Waste[]

  /** Eventi meteorologici attivi */
  weather: WeatherEvent[]

  /** Energia disponibile nel mondo (pool condiviso) */
  availableEnergy: number

  /** Timestamp ultima modifica */
  lastUpdated: number

  /** ID del mondo (per backup/restore) */
  worldId: string

  /** Data creazione mondo */
  createdAt: number

  /** Bounds totali del mondo (per zoom) */
  bounds: {
    minX: number
    minY: number
    maxX: number
    maxY: number
  }

  // --- TOOL SYSTEM ---

  /** Artefatti creati dalle Animae (persistono nel mondo) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  artifacts?: any[]
}

// ============================================================================
// RISORSE E MATERIALI - Oggetti fisici nel mondo
// ============================================================================

/**
 * Tipi di materiali nel mondo VAEL.
 * Include materiali "terrestri" e materiali alieni unici a questo universo.
 */
export type MaterialType =
  // Materiali "terrestri" (familiari)
  | 'organic'        // Materia organica - cibo base, decompone
  | 'mineral'        // Minerali/rocce - stabili, non commestibili
  | 'liquid'         // Acqua/fluidi - essenziale per vita
  // Materiali ALIENI (unici di VAEL)
  | 'crystalEnergy'  // Cristalli che emanano energia - nutrono senza consumarsi del tutto
  | 'voidMatter'     // Materia del vuoto - crea anti-gravità locale
  | 'timeSand'       // Sabbia temporale - rallenta/accelera chi è vicino
  | 'dreamEssence'   // Essenza dei sogni - nutre la mente, induce sogni
  | 'quantumFlux'    // Flusso quantistico - imprevedibile, può duplicarsi/svanire

/**
 * Proprietà fisiche di una risorsa.
 */
export interface ResourcePhysics {
  /** Massa della risorsa */
  mass: number
  /** Se può essere spostata dalle Animae */
  isMovable: boolean
  /** Se emette un campo di forza (es: voidMatter respinge) */
  emitsForce: boolean
  /** Tipo di forza emessa */
  forceType?: ForceType
  /** Intensità della forza emessa */
  forceStrength?: number
  /** Raggio del campo di forza */
  forceRadius?: number
}

/**
 * Proprietà visive di una risorsa per rendering.
 */
export interface ResourceVisual {
  /** Colore base (hue 0-360) */
  hue: number
  /** Saturazione (0-100) */
  saturation: number
  /** Luminosità (0-100) */
  lightness: number
  /** Tipo di forma */
  shape: 'circle' | 'crystal' | 'blob' | 'dust' | 'vortex'
  /** Emette luce? */
  glowing: boolean
  /** Intensità glow (0-1) */
  glowIntensity: number
  /** Pulsazione (0-1) */
  pulseRate: number
  /** Scala dimensione (0.5-3) */
  scale: number
}

/**
 * Una risorsa nel mondo - oggetto fisico che le Animae possono interagire.
 */
export interface Resource {
  /** ID univoco */
  id: string
  /** Tipo di materiale */
  type: MaterialType
  /** Posizione nel mondo */
  position: Vector2D
  /** Profondità: -1=sotterraneo, 0=superficie, 1=aria */
  depth: number
  /** Quantità rimanente (0-maxQuantity) */
  quantity: number
  /** Quantità massima */
  maxQuantity: number
  /** Quanto rigenera per tick (0 = non rigenera) */
  regenerationRate: number
  /** Tick di creazione */
  createdAtTick: number
  /** Proprietà fisiche */
  physics: ResourcePhysics
  /** Proprietà visive */
  visual: ResourceVisual
}

/**
 * Scarto prodotto dal metabolismo delle Animae.
 * Può decomporsi in fertilizer per nuove risorse.
 */
export interface Waste {
  /** ID univoco */
  id: string
  /** Posizione */
  position: Vector2D
  /** Profondità */
  depth: number
  /** Quantità */
  quantity: number
  /** Da quale materiale deriva */
  sourceMaterial: MaterialType
  /** Tick di creazione */
  createdAtTick: number
  /** Quanto manca alla decomposizione completa */
  decompositionProgress: number
}

// ============================================================================
// METEOROLOGIA ALIENA - Sistema atmosferico di VAEL
// ============================================================================

/**
 * Tipi di eventi meteorologici.
 * Include fenomeni "normali" e fenomeni alieni unici di VAEL.
 */
export type WeatherType =
  // Fenomeni normali
  | 'clear'           // Cielo sereno
  | 'wind'            // Vento - spinge le Animae
  | 'rain'            // Pioggia - aumenta risorse liquid
  // Fenomeni ALIENI
  | 'gravityStorm'    // Tempesta gravitazionale - la gravità impazzisce
  | 'timeRipple'      // Increspatura temporale - il tempo scorre diversamente
  | 'voidBreeze'      // Brezza del vuoto - solleva tutto, anti-gravità
  | 'crystalShower'   // Pioggia di cristalli - spawn crystalEnergy
  | 'dreamFog'        // Nebbia onirica - induce sogni, spawn dreamEssence
  | 'quantumFlicker'  // Sfarfallio quantistico - posizioni incerte

/**
 * Effetti di un evento meteorologico sul mondo.
 */
export interface WeatherEffects {
  /** Modifica direzione/forza gravità (vettore) */
  gravityModifier?: Vector2D
  /** Scala temporale: 0.5=metà velocità, 2=doppia */
  timeScale?: number
  /** Campo di forza generato */
  forceField?: ForceField
  /** Tipo di risorsa che spawna durante l'evento */
  resourceSpawn?: MaterialType
  /** Probabilità spawn risorsa per tick */
  spawnChance?: number
  /** Modifica visibilità (0-1, 1=normale) */
  visionModifier?: number
  /** Modifica energia Animae (+ o -) */
  energyModifier?: number
  /** Forza stato specifico nelle Animae */
  forcedState?: AnimaState
}

/**
 * Un evento meteorologico attivo nel mondo.
 */
export interface WeatherEvent {
  /** ID univoco */
  id: string
  /** Tipo di evento */
  type: WeatherType
  /** Centro dell'evento */
  position: Vector2D
  /** Raggio di influenza */
  radius: number
  /** Intensità (0-1) */
  intensity: number
  /** Ticks rimanenti (-1 = permanente) */
  duration: number
  /** Tick di inizio */
  startedAtTick: number
  /** Effetti sul mondo */
  effects: WeatherEffects
}

// ============================================================================
// METABOLISMO - Sistema di alimentazione delle Animae
// ============================================================================

/**
 * Stato metabolico di un'Anima.
 * Gestisce digestione, fame e produzione scarti.
 */
export interface Metabolism {
  /** Ultimo tick in cui ha mangiato */
  lastAte: number
  /** Materiale attualmente in digestione (null se stomaco vuoto) */
  digesting: MaterialType | null
  /** Progresso digestione (0-1, 1=completata) */
  digestionProgress: number
  /** Scarto accumulato (quando > 1, produce Waste) */
  wasteAccumulated: number
  /** Cibi preferiti (evolvono con le generazioni) */
  preferredFood: MaterialType[]
  /** Livello di fame (0-1, 1=affamato) */
  hunger: number
}

// ============================================================================
// EVENTI E AZIONI
// ============================================================================

export type EventType =
  | 'tick'              // Avanzamento tempo
  | 'birth'             // Nascita nuova Anima
  | 'transcendence'     // Trascendenza di un'Anima
  | 'bond_formed'       // Nuovo legame
  | 'glyph_created'     // Nuovo glifo creato
  | 'glyph_shared'      // Glifo condiviso tra Animae
  | 'era_change'        // Cambio era
  | 'user_gift'         // Regalo energia da visitatore
  | 'user_stimulus'     // Stimolo da visitatore
  | 'user_spawn'        // Nuova Anima da visitatore
  | 'mass_event'        // Evento che coinvolge molte Animae

export interface WorldEvent {
  id: string
  tick: number
  type: EventType
  data: Record<string, unknown>
  timestamp: number
}

/** Azioni che un visitatore può compiere (anonime) */
export type UserAction =
  | { type: 'gift_energy'; zone: ZoneType; amount: number }
  | { type: 'send_stimulus'; pattern: number[] }
  | { type: 'spawn_anima'; traits: Partial<Personality> }
  | { type: 'observe'; animaId: AnimaId }

// ============================================================================
// SNAPSHOT E PERSISTENZA
// ============================================================================

export interface Snapshot {
  id: string
  worldId: string
  tick: number
  timestamp: number
  /** Stato completo del mondo serializzato */
  worldState: string
  /** Motivo dello snapshot */
  reason: 'periodic' | 'manual' | 'era_change' | 'milestone'
}

export interface EventLog {
  id: string
  worldId: string
  tick: number
  eventType: EventType
  eventData: string
  timestamp: number
}

// ============================================================================
// ANIMAZIONE - Sistema di espressioni e pose controllate da NEAT
// ============================================================================

/**
 * ExpressionState: stato delle espressioni "facciali" di un'Anima.
 * Controllato dalla rete neurale NEAT per comportamenti emergenti.
 */
export interface ExpressionState {
  /** Apertura occhi (0=chiusi, 1=aperti, >1=spalancati) */
  eyeOpenness: number
  /** Dimensione pupille (0=contratte, 1=normali, 2=dilatate) - indica interesse/paura */
  pupilDilation: number
  /** Curvatura bocca (-1=triste, 0=neutro, 1=felice) */
  mouthCurve: number
  /** Apertura bocca (0=chiusa, 1=aperta) */
  mouthOpen: number
  /** Posizione sopracciglia (-1=aggrottate, 0=neutre, 1=alzate) */
  browPosition: number
  /** Intensità dell'espressione globale (0-1) */
  expressionIntensity: number
}

/**
 * LimbPose: stato di una singola appendice/arto.
 * L'angolo è relativo alla posizione base definita in Appendage.
 */
export interface LimbPose {
  /** Offset angolare dalla posizione base (-π to π) */
  angleOffset: number
  /** Estensione dell'arto (0=retratto, 1=normale, 2=esteso) */
  extension: number
  /** Velocità di movimento (per animazione fluida) */
  velocity: number
  /** Curvatura dell'arto (-1=piegato interno, 0=dritto, 1=piegato esterno) */
  bend: number
}

/**
 * AnimationState: stato completo dell'animazione di un'Anima.
 * Generato dalla rete NEAT ad ogni tick.
 */
export interface AnimationState {
  /** Espressioni facciali */
  expression: ExpressionState
  /** Pose delle appendici (indexato per appendage index) */
  limbPoses: LimbPose[]
  /** Pulsazione del corpo (0-1, ritmo respirazione) */
  bodyPulse: number
  /** Rotazione del corpo (offset da heading) */
  bodyRotation: number
  /** Scala dinamica (per "gonfiamento" emotivo) */
  bodyScale: number
  /** Colore emotivo (shift hue temporaneo basato su emozione) */
  emotionalHueShift: number
  /** Tick dell'ultimo aggiornamento */
  lastUpdateTick: number
}

/**
 * Crea uno stato di animazione di default (neutro).
 */
export function createDefaultAnimationState(): AnimationState {
  return {
    expression: {
      eyeOpenness: 1,
      pupilDilation: 1,
      mouthCurve: 0,
      mouthOpen: 0,
      browPosition: 0,
      expressionIntensity: 0.5,
    },
    limbPoses: [],
    bodyPulse: 0.5,
    bodyRotation: 0,
    bodyScale: 1,
    emotionalHueShift: 0,
    lastUpdateTick: 0,
  }
}

// ============================================================================
// COGNIZIONE AVANZATA - Tipi per i sistemi cognitivi
// ============================================================================

/**
 * Riferimento allo stato cognitivo di un'Anima.
 * Questo è un tipo "leggero" che permette backward compatibility.
 * Il tipo completo è definito in engine/CognitiveSystem.ts
 */
export interface CognitiveStateRef {
  /** Meta-cognizione e consapevolezza */
  consciousness: {
    awarenessLevel: number
    currentFocus: { type: string; intensity: number } | null
  }
  /** Motivazione intrinseca e curiosità */
  curiosity: {
    curiosityLevel: number
    boredom: number
    intrinsicReward: number
  }
  /** Linguaggio compositivo */
  language: {
    vocabularySize: number
    grammarComplexity: number
  }
  /** Consolidamento onirico */
  dreams: {
    sleepPhase: 'awake' | 'light' | 'deep' | 'rem'
    dreamsCount: number
    insightsGenerated: number
  }
  /** Theory of Mind */
  theoryOfMind: {
    mentalModelsCount: number
    predictionAccuracy: number
  }
  /** Statistiche aggregate */
  stats: {
    cognitiveComplexity: number
    learningRate: number
    adaptability: number
    socialIntelligence: number
    creativity: number
  }
  /** Ultimo tick di aggiornamento */
  lastTick: number
}

// ============================================================================
// TOOL SYSTEM - Tipi importati da ToolSystem.ts per evitare dipendenze circolari
// Per i tipi completi, importare direttamente da '@/lib/engine/ToolSystem'
// ============================================================================
