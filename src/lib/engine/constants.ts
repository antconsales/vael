/**
 * VAEL - Universal Constants
 *
 * Queste sono le "leggi fisiche" dell'universo VAEL.
 * Modificare questi valori cambia fondamentalmente come il mondo si comporta.
 *
 * FILOSOFIA: Valori semplici, effetti emergenti complessi.
 */

// ============================================================================
// TEMPO
// ============================================================================

export const TIME = {
  /** Millisecondi tra ogni tick - bilanciato per performance */
  TICK_INTERVAL_MS: 800,

  /** Ticks per completare un ciclo giorno/notte (aumentato per compensare tick più veloci) */
  TICKS_PER_CYCLE: 600,

  /** Cicli per completare una stagione */
  CYCLES_PER_SEASON: 20,

  /** Stagioni per anno (era minore) */
  SEASONS_PER_YEAR: 4,
} as const

// ============================================================================
// MONDO
// ============================================================================

export const WORLD = {
  /** Larghezza griglia base */
  WIDTH: 80,

  /** Altezza griglia base */
  HEIGHT: 60,

  /** Popolazione iniziale alla Genesi - ridotta per performance */
  INITIAL_POPULATION: 8,

  /** Popolazione massima (hard cap) */
  MAX_POPULATION: 800,

  /** Popolazione soft cap (rallenta nascite) */
  SOFT_CAP_POPULATION: 500,

  /** Popolazione minima (sotto: possibile soft-reset) */
  MIN_POPULATION: 10,

  /** Probabilità soft-reset se popolazione < MIN */
  SOFT_RESET_CHANCE: 0.1,

  // --- ESPANSIONE DINAMICA ---

  /** Densità massima (Animae per cella) prima di espansione */
  MAX_DENSITY: 0.15,

  /** Dimensione minima isola (larghezza/altezza) */
  ISLAND_MIN_SIZE: 30,

  /** Dimensione massima isola */
  ISLAND_MAX_SIZE: 50,

  /** Distanza tra isole (ponte) */
  BRIDGE_LENGTH: 10,

  /** Larghezza ponte tra isole */
  BRIDGE_WIDTH: 5,

  /** Numero massimo di isole */
  MAX_ISLANDS: 5,

  // --- RISORSE LIMITATE ---

  /** Energia totale disponibile nel mondo */
  TOTAL_WORLD_ENERGY: 5000,

  /** Energia che rigenera per tick */
  ENERGY_REGEN_PER_TICK: 10,

  /** Energia minima per Anima (sotto questo = fame) */
  STARVATION_THRESHOLD: 20,
} as const

// ============================================================================
// ANIMAE
// ============================================================================

export const ANIMA = {
  /** Energia massima */
  MAX_ENERGY: 100,

  /** Energia iniziale alla nascita */
  INITIAL_ENERGY: 70,

  /** Energia minima per sopravvivere */
  MIN_ENERGY: 0,

  /** Energia consumata per tick base */
  BASE_ENERGY_DRAIN: 0.5,

  /** Energia consumata per movimento */
  MOVE_ENERGY_COST: 0.3,

  /** Energia recuperata durante riposo */
  REST_ENERGY_GAIN: 1.5,

  /** Dimensione iniziale */
  INITIAL_SIZE: 1.0,

  /** Dimensione massima */
  MAX_SIZE: 3.0,

  /** Crescita dimensione per era vissuta */
  SIZE_GROWTH_RATE: 0.001,

  /** Numero massimo di memorie mantenute */
  MAX_MEMORIES: 50,

  /** Numero massimo di legami */
  MAX_BONDS: 10,

  /** Distanza massima per interazione */
  INTERACTION_RANGE: 5,

  /** Età massima in ticks (dopo: probabilità crescente di trascendenza) */
  MAX_AGE: 50000,

  /** Velocità massima (celle per tick) */
  MAX_SPEED: 2,
} as const

// ============================================================================
// NASCITA E RIPRODUZIONE
// ============================================================================

export const BIRTH = {
  /** Energia minima per poter generare */
  MIN_PARENT_ENERGY: 50,

  /** Energia trasferita al figlio */
  ENERGY_TRANSFER: 25,

  /** Probabilità base di nascita per tick (se condizioni ok) */
  BASE_BIRTH_CHANCE: 0.005,

  /** Bonus nascita nella zona Grove */
  GROVE_BIRTH_BONUS: 3.0,

  /** Mutazione massima dei tratti personalità */
  PERSONALITY_MUTATION: 0.15,

  /** Mutazione massima del colore (hue) */
  HUE_MUTATION: 30,

  /** Generazioni di lineage da mantenere */
  LINEAGE_DEPTH: 3,
} as const

// ============================================================================
// APPRENDIMENTO
// ============================================================================

export const LEARNING = {
  /** Tasso di apprendimento base */
  BASE_LEARNING_RATE: 0.05,

  /** Peso iniziale per tutte le azioni */
  INITIAL_WEIGHT: 0.5,

  /** Peso minimo (non può scendere sotto) */
  MIN_WEIGHT: 0.1,

  /** Peso massimo */
  MAX_WEIGHT: 0.9,

  /** Reward per azione che aumenta energia */
  ENERGY_GAIN_REWARD: 0.1,

  /** Reward per formazione legame */
  BOND_REWARD: 0.15,

  /** Penalty per azione che causa danno */
  DAMAGE_PENALTY: -0.1,

  /**
   * FUTURO ML: Qui si possono aggiungere parametri per:
   * - Discount factor per Q-learning
   * - Epsilon per exploration/exploitation
   * - Architettura rete neurale
   */
} as const

// ============================================================================
// ZONE
// ============================================================================

export const ZONES = {
  nexus: {
    name: 'Nexus',
    description: 'Il cuore pulsante, dove le Animae si incontrano',
    color: '#4a90d9',
    modifiers: {
      energyDrain: 1.0,
      socialBonus: 2.0,
      creativityBonus: 0.5,
      birthChance: 1.0,
    },
  },
  grove: {
    name: 'Grove',
    description: 'Il giardino della vita, dove nascono nuove Animae',
    color: '#5cb85c',
    modifiers: {
      energyDrain: 0.8,
      socialBonus: 1.0,
      creativityBonus: 1.0,
      birthChance: 3.0,
    },
  },
  depths: {
    name: 'Depths',
    description: 'Le profondità misteriose, dove avvengono le mutazioni',
    color: '#9966cc',
    modifiers: {
      energyDrain: 1.5,
      socialBonus: 0.5,
      creativityBonus: 2.0,
      birthChance: 0.5,
    },
  },
  peaks: {
    name: 'Peaks',
    description: 'Le vette della visione, dove si contempla',
    color: '#f0ad4e',
    modifiers: {
      energyDrain: 1.2,
      socialBonus: 0.8,
      creativityBonus: 1.5,
      birthChance: 0.8,
    },
  },
  void: {
    name: 'Void',
    description: 'Lo spazio tra le zone, neutro e vasto',
    color: '#2a2a3a',
    modifiers: {
      energyDrain: 1.0,
      socialBonus: 1.0,
      creativityBonus: 1.0,
      birthChance: 1.0,
    },
  },
} as const

// ============================================================================
// CICLI E STAGIONI
// ============================================================================

export const CYCLES = {
  dawn: {
    name: 'Alba',
    energyModifier: 1.1,   // Leggermente più energia
    activityModifier: 0.8, // Animae più lente
  },
  day: {
    name: 'Giorno',
    energyModifier: 1.0,
    activityModifier: 1.2, // Più attive
  },
  dusk: {
    name: 'Tramonto',
    energyModifier: 0.9,
    activityModifier: 1.0,
  },
  night: {
    name: 'Notte',
    energyModifier: 0.7,
    activityModifier: 0.6, // Molte dormono
  },
} as const

export const SEASONS = {
  growth: {
    name: 'Crescita',
    birthModifier: 1.5,
    deathModifier: 0.8,
  },
  peak: {
    name: 'Apice',
    birthModifier: 1.0,
    deathModifier: 1.0,
  },
  harvest: {
    name: 'Raccolta',
    birthModifier: 0.7,
    deathModifier: 1.2,
  },
  dormant: {
    name: 'Quiete',
    birthModifier: 0.5,
    deathModifier: 1.5,
  },
} as const

// ============================================================================
// EVENTI UTENTE
// ============================================================================

export const USER_ACTIONS = {
  /** Energia massima donabile per azione */
  MAX_GIFT_ENERGY: 20,

  /** Cooldown tra azioni (lato client, non enforced server) */
  ACTION_COOLDOWN_MS: 5000,

  /** Effetto dell'osservazione sulle Animae */
  OBSERVATION_EFFECT: 3, // Boost energia a chi viene osservato
} as const

// ============================================================================
// PERSISTENZA
// ============================================================================

export const PERSISTENCE = {
  /** Intervallo snapshot automatico (in ticks) */
  SNAPSHOT_INTERVAL_TICKS: 1000,

  /** Numero massimo di snapshot da mantenere */
  MAX_SNAPSHOTS: 100,

  /** Intervallo log eventi (ogni N ticks) */
  EVENT_LOG_INTERVAL: 10,
} as const

// ============================================================================
// ERA NAMES - Per la generazione procedurale dei nomi delle ere
// ============================================================================

export const ERA_NAME_PARTS = {
  prefixes: [
    'Prima', 'Grande', 'Ultima', 'Eterna', 'Silenziosa',
    'Luminosa', 'Oscura', 'Antica', 'Nuova', 'Perduta',
  ],
  nouns: [
    'Luce', 'Ombra', 'Convergenza', 'Dispersione', 'Armonia',
    'Quiete', 'Tempesta', 'Risveglio', 'Sogno', 'Memoria',
    'Nascita', 'Trascendenza', 'Unione', 'Separazione', 'Equilibrio',
  ],
} as const

// ============================================================================
// NOMI ANIMAE - Per la generazione procedurale
// ============================================================================

export const ANIMA_NAME_PARTS = {
  prefixes: [
    'A', 'E', 'I', 'O', 'U', 'Ka', 'Ki', 'Ko', 'Ku',
    'La', 'Le', 'Li', 'Lo', 'Lu', 'Ma', 'Mi', 'Mo', 'Mu',
    'Na', 'Ne', 'Ni', 'No', 'Nu', 'Ra', 'Re', 'Ri', 'Ro',
    'Sa', 'Se', 'Si', 'So', 'Su', 'Ta', 'Te', 'Ti', 'To',
    'Va', 'Ve', 'Vi', 'Vo', 'Za', 'Ze', 'Zi', 'Zo',
  ],
  suffixes: [
    'ra', 'ri', 'ro', 'la', 'li', 'lo', 'na', 'ni', 'no',
    'ka', 'ki', 'ko', 'ta', 'ti', 'to', 'sa', 'si', 'so',
    'ma', 'mi', 'mo', 'va', 'vi', 'vo', 'xa', 'xi', 'xo',
  ],
} as const

// ============================================================================
// FISICA DI VAEL - Le leggi fisiche (diverse dalla Terra!)
// ============================================================================

export const PHYSICS = {
  /** Gravità di VAEL - ZERO! Mondo senza gravità */
  GRAVITY: 0,

  /** Direzione gravità default (può cambiare!) */
  GRAVITY_DIRECTION: { x: 0, y: 0 },

  /** Forza casuale che fa fluttuare le Animae (drift) */
  DRIFT_STRENGTH: 0.8,

  /** Attrito base */
  BASE_FRICTION: 0.12,

  /** Velocità terminale */
  TERMINAL_VELOCITY: 8,

  /** Energia influenza massa */
  ENERGY_MASS_RATIO: 0.01,

  /** Elasticità collisioni */
  COLLISION_ELASTICITY: 0.6,

  /** Raggio collisione */
  COLLISION_RADIUS: 1.5,
} as const

// ============================================================================
// BIOMI - Ambienti diversi con proprietà uniche
// ============================================================================

export const BIOMES = {
  water: {
    name: 'Acque Profonde',
    color: '#1a4f6e',
    movementCost: 1.5,
    preferredAppendages: ['fin', 'cilia', 'jet', 'membrane'],
    bonusAppendages: ['biolume', 'filter', 'antenna'],
    resourceMultiplier: 1.2,
    opacity: 0.7,
    density: 1.0,
    viscosity: 0.8,
  },
  shallows: {
    name: 'Acque Basse',
    color: '#3d8eb9',
    movementCost: 1.2,
    preferredAppendages: ['fin', 'leg', 'cilia'],
    bonusAppendages: ['filter', 'eye'],
    resourceMultiplier: 1.5,
    opacity: 0.5,
    density: 0.7,
    viscosity: 0.5,
  },
  land: {
    name: 'Terraferma',
    color: '#4a7c3f',
    movementCost: 1.0,
    preferredAppendages: ['leg', 'pseudopod', 'root'],
    bonusAppendages: ['eye', 'ear', 'nose', 'claw'],
    resourceMultiplier: 1.0,
    opacity: 0.3,
    density: 0.1,
    viscosity: 0.1,
  },
  air: {
    name: 'Cielo',
    color: '#87ceeb',
    movementCost: 0.8,
    preferredAppendages: ['wing', 'membrane', 'jet'],
    bonusAppendages: ['eye', 'antenna', 'gravisen'],
    resourceMultiplier: 0.5,
    opacity: 0.1,
    density: 0.05,
    viscosity: 0.02,
  },
  depths: {
    name: 'Abissi',
    color: '#0d1b2a',
    movementCost: 2.0,
    preferredAppendages: ['biolume', 'antenna', 'echomind'],
    bonusAppendages: ['voidtouch', 'quantum', 'magnesen'],
    resourceMultiplier: 0.8,
    opacity: 0.9,
    density: 1.5,
    viscosity: 1.0,
  },
  canopy: {
    name: 'Chioma',
    color: '#2d5a27',
    movementCost: 1.1,
    preferredAppendages: ['tendril', 'claw', 'wing'],
    bonusAppendages: ['eye', 'camouflage'],
    resourceMultiplier: 1.3,
    opacity: 0.4,
    density: 0.2,
    viscosity: 0.15,
  },
} as const

// ============================================================================
// APPENDICI - Configurazione per ogni tipo di organo/arto
// ============================================================================

export const APPENDAGES = {
  // --- LOCOMOZIONE ---
  fin: { category: 'locomotion', name: 'Pinna', aquaticBonus: 0.8, terrestrialBonus: -0.3, aerialBonus: 0.0, energyCost: 0.2, rarity: 0.3, minGeneration: 0 },
  leg: { category: 'locomotion', name: 'Zampa', aquaticBonus: -0.2, terrestrialBonus: 0.8, aerialBonus: 0.0, energyCost: 0.3, rarity: 0.3, minGeneration: 1 },
  wing: { category: 'locomotion', name: 'Ala', aquaticBonus: -0.5, terrestrialBonus: 0.2, aerialBonus: 1.0, energyCost: 0.5, rarity: 0.1, minGeneration: 3 },
  cilia: { category: 'locomotion', name: 'Ciglia', aquaticBonus: 0.5, terrestrialBonus: 0.1, aerialBonus: 0.0, energyCost: 0.1, rarity: 0.5, minGeneration: 0 },
  membrane: { category: 'locomotion', name: 'Membrana', aquaticBonus: 0.4, terrestrialBonus: 0.0, aerialBonus: 0.5, energyCost: 0.2, rarity: 0.2, minGeneration: 2 },
  jet: { category: 'locomotion', name: 'Propulsore', aquaticBonus: 0.9, terrestrialBonus: -0.5, aerialBonus: 0.3, energyCost: 0.6, rarity: 0.1, minGeneration: 4 },
  pseudopod: { category: 'locomotion', name: 'Pseudopodo', aquaticBonus: 0.3, terrestrialBonus: 0.4, aerialBonus: -0.5, energyCost: 0.2, rarity: 0.4, minGeneration: 0 },

  // --- MANIPOLAZIONE ---
  tendril: { category: 'manipulation', name: 'Tentacolo', manipulationBonus: 0.7, energyCost: 0.2, rarity: 0.3, minGeneration: 1 },
  claw: { category: 'manipulation', name: 'Artiglio', manipulationBonus: 0.5, defenseBonus: 0.3, energyCost: 0.2, rarity: 0.2, minGeneration: 2 },
  sucker: { category: 'manipulation', name: 'Ventosa', manipulationBonus: 0.4, energyCost: 0.1, rarity: 0.3, minGeneration: 1 },
  proboscis: { category: 'manipulation', name: 'Proboscide', manipulationBonus: 0.6, feedingBonus: 0.4, energyCost: 0.2, rarity: 0.15, minGeneration: 3 },

  // --- SENSORI ---
  eye: { category: 'sensory', name: 'Occhio', perceptionBonus: 0.6, energyCost: 0.1, rarity: 0.4, minGeneration: 1 },
  antenna: { category: 'sensory', name: 'Antenna', perceptionBonus: 0.4, communicationBonus: 0.3, energyCost: 0.1, rarity: 0.35, minGeneration: 0 },
  ear: { category: 'sensory', name: 'Orecchio', perceptionBonus: 0.5, energyCost: 0.1, rarity: 0.25, minGeneration: 2 },
  nose: { category: 'sensory', name: 'Naso', perceptionBonus: 0.4, feedingBonus: 0.2, energyCost: 0.05, rarity: 0.3, minGeneration: 2 },
  whisker: { category: 'sensory', name: 'Vibrisse', perceptionBonus: 0.3, energyCost: 0.02, rarity: 0.35, minGeneration: 1 },

  // --- ALIMENTAZIONE ---
  mouth: { category: 'feeding', name: 'Bocca', feedingBonus: 0.8, communicationBonus: 0.2, energyCost: 0.1, rarity: 0.5, minGeneration: 0 },
  filter: { category: 'feeding', name: 'Filtro', feedingBonus: 0.5, aquaticBonus: 0.3, energyCost: 0.05, rarity: 0.3, minGeneration: 0 },
  stinger: { category: 'feeding', name: 'Pungiglione', feedingBonus: 0.4, defenseBonus: 0.5, energyCost: 0.3, rarity: 0.15, minGeneration: 3 },
  absorber: { category: 'feeding', name: 'Assorbente', feedingBonus: 0.6, energyCost: 0.02, rarity: 0.4, minGeneration: 0 },
  root: { category: 'feeding', name: 'Radice', feedingBonus: 0.7, terrestrialBonus: 0.5, anchorBonus: 1.0, energyCost: 0.01, rarity: 0.2, minGeneration: 2 },

  // --- DIFESA ---
  spike: { category: 'defense', name: 'Spina', defenseBonus: 0.6, energyCost: 0.05, rarity: 0.25, minGeneration: 1 },
  shell: { category: 'defense', name: 'Guscio', defenseBonus: 0.9, speedPenalty: 0.3, energyCost: 0.1, rarity: 0.15, minGeneration: 2 },
  camouflage: { category: 'defense', name: 'Mimetismo', defenseBonus: 0.5, energyCost: 0.2, rarity: 0.1, minGeneration: 4 },
  toxin: { category: 'defense', name: 'Tossina', defenseBonus: 0.7, energyCost: 0.3, rarity: 0.1, minGeneration: 4 },

  // --- COMUNICAZIONE ---
  biolume: { category: 'communication', name: 'Bioluminescenza', communicationBonus: 0.6, perceptionBonus: 0.2, energyCost: 0.15, rarity: 0.2, minGeneration: 2 },
  vibrator: { category: 'communication', name: 'Vibratore', communicationBonus: 0.5, energyCost: 0.1, rarity: 0.25, minGeneration: 2 },
  chromato: { category: 'communication', name: 'Cromatoforo', communicationBonus: 0.7, camouflageBonus: 0.3, energyCost: 0.2, rarity: 0.1, minGeneration: 4 },

  // --- SENSI ALIENI (sconosciuti sulla Terra!) ---
  gravisen: { category: 'exotic', name: 'Gravisensore', exoticBonus: 0.8, aerialBonus: 0.4, energyCost: 0.3, rarity: 0.05, minGeneration: 5 },
  magnesen: { category: 'exotic', name: 'Magnetosensore', exoticBonus: 0.7, navigationBonus: 0.9, energyCost: 0.2, rarity: 0.08, minGeneration: 4 },
  timesen: { category: 'exotic', name: 'Cronosensore', exoticBonus: 1.0, predictionBonus: 0.8, energyCost: 0.5, rarity: 0.02, minGeneration: 7 },
  echomind: { category: 'exotic', name: 'Ecomente', exoticBonus: 0.9, perceptionBonus: 0.7, energyCost: 0.4, rarity: 0.03, minGeneration: 6 },
  aurasen: { category: 'exotic', name: 'Aurasensore', exoticBonus: 0.8, socialBonus: 0.6, energyCost: 0.3, rarity: 0.05, minGeneration: 5 },
  voidtouch: { category: 'exotic', name: 'Tatto del Vuoto', exoticBonus: 1.0, mysteryBonus: 1.0, energyCost: 0.6, rarity: 0.01, minGeneration: 8 },
  quantum: { category: 'exotic', name: 'Organo Quantistico', exoticBonus: 1.2, randomBonus: 0.9, energyCost: 0.7, rarity: 0.01, minGeneration: 10 },
  dreamlink: { category: 'exotic', name: 'Legame Onirico', exoticBonus: 0.9, communicationBonus: 1.0, energyCost: 0.4, rarity: 0.02, minGeneration: 6 },
} as const

// ============================================================================
// EVOLUZIONE APPENDICI
// ============================================================================

export const EVOLUTION = {
  /** Probabilità base nuova appendice per tick */
  BASE_MUTATION_CHANCE: 0.0001,

  /** Bonus mutazione in Depths */
  DEPTHS_MUTATION_BONUS: 5.0,

  /** Max appendici per Anima */
  MAX_APPENDAGES: 12,

  /** Probabilità simmetria */
  SYMMETRY_CHANCE: 0.7,

  /** Mutazione sviluppo tra generazioni */
  DEVELOPMENT_MUTATION: 0.2,

  /** Mutazione dimensione */
  SIZE_MUTATION: 0.3,

  /** Generazione minima per appendici esotiche */
  EXOTIC_MIN_GENERATION: 5,
} as const

// ============================================================================
// RISORSE - Materiali e oggetti fisici nel mondo
// ============================================================================

export const RESOURCES = {
  /** Numero iniziale di risorse nel mondo */
  INITIAL_COUNT: 100,

  /** Massimo risorse per isola */
  MAX_PER_ISLAND: 200,

  /** Distanza minima tra risorse */
  MIN_SPACING: 3,

  /** Distribuzione iniziale per tipo (probabilità) */
  SPAWN_WEIGHTS: {
    organic: 0.35,       // 35% - comune, cibo base
    mineral: 0.25,       // 25% - comune, non commestibile
    liquid: 0.15,        // 15% - medium, essenziale
    crystalEnergy: 0.08, // 8% - raro, prezioso
    voidMatter: 0.05,    // 5% - molto raro, pericoloso
    timeSand: 0.04,      // 4% - raro
    dreamEssence: 0.05,  // 5% - raro, nutre mente
    quantumFlux: 0.03,   // 3% - molto raro, imprevedibile
  },

  /** Profondità preferita per ogni tipo */
  DEPTH_PREFERENCE: {
    organic: 0,          // Superficie
    mineral: -1,         // Sotterraneo
    liquid: 0,           // Superficie
    crystalEnergy: 1,    // Aria (cristalli fluttuanti)
    voidMatter: -1,      // Sotterraneo
    timeSand: 0,         // Superficie
    dreamEssence: 1,     // Aria
    quantumFlux: 0,      // Superficie (ovunque)
  },
} as const

/**
 * Proprietà specifiche per ogni tipo di materiale.
 */
export const MATERIAL_PROPERTIES = {
  organic: {
    name: 'Materia Organica',
    energyValue: 15,           // Energia che dà quando mangiato
    regenerationRate: 0.1,     // Rigenera lentamente
    maxQuantity: 50,
    decompositionTime: 500,    // Ticks per decomporsi
    hue: 90,                   // Verde
    shape: 'blob' as const,
    glowing: false,
    mass: 1,
    isMovable: true,
    emitsForce: false,
  },
  mineral: {
    name: 'Minerale',
    energyValue: 0,            // Non commestibile
    regenerationRate: 0,       // Non rigenera
    maxQuantity: 100,
    decompositionTime: -1,     // Non decompone
    hue: 30,                   // Marrone/arancio
    shape: 'crystal' as const,
    glowing: false,
    mass: 5,
    isMovable: false,
    emitsForce: false,
  },
  liquid: {
    name: 'Fluido Vitale',
    energyValue: 5,            // Poca energia, ma essenziale
    regenerationRate: 0.2,     // Rigenera rapidamente
    maxQuantity: 30,
    decompositionTime: -1,     // Non decompone
    hue: 200,                  // Blu
    shape: 'blob' as const,
    glowing: false,
    mass: 0.5,
    isMovable: true,
    emitsForce: false,
  },
  crystalEnergy: {
    name: 'Cristallo Energetico',
    energyValue: 30,           // Alta energia!
    regenerationRate: 0.05,    // Rigenera molto lentamente
    maxQuantity: 20,
    decompositionTime: -1,     // Non decompone
    hue: 280,                  // Viola
    shape: 'crystal' as const,
    glowing: true,
    mass: 2,
    isMovable: false,
    emitsForce: true,
    forceType: 'attraction' as const,
    forceStrength: 0.5,
    forceRadius: 5,
  },
  voidMatter: {
    name: 'Materia del Vuoto',
    energyValue: -10,          // TOGLIE energia se mangiato!
    regenerationRate: 0,       // Non rigenera
    maxQuantity: 10,
    decompositionTime: -1,     // Non decompone
    hue: 260,                  // Viola scuro
    shape: 'vortex' as const,
    glowing: true,
    mass: -1,                  // Massa negativa!
    isMovable: false,
    emitsForce: true,
    forceType: 'repulsion' as const,
    forceStrength: 2,
    forceRadius: 8,
  },
  timeSand: {
    name: 'Sabbia Temporale',
    energyValue: 10,
    regenerationRate: 0.02,
    maxQuantity: 15,
    decompositionTime: 1000,
    hue: 45,                   // Oro
    shape: 'dust' as const,
    glowing: true,
    mass: 0.1,
    isMovable: true,
    emitsForce: false,
    // Effetto speciale: timeScale
    timeEffect: 0.5,           // Rallenta del 50%
  },
  dreamEssence: {
    name: 'Essenza Onirica',
    energyValue: 20,           // Buona energia
    regenerationRate: 0.03,
    maxQuantity: 25,
    decompositionTime: 300,
    hue: 180,                  // Ciano
    shape: 'blob' as const,
    glowing: true,
    mass: 0.01,                // Quasi senza peso
    isMovable: true,
    emitsForce: false,
    // Effetto speciale: induce sogni
    inducesDreaming: true,
  },
  quantumFlux: {
    name: 'Flusso Quantistico',
    energyValue: 25,           // Variabile!
    regenerationRate: 0.1,     // Può apparire/scomparire
    maxQuantity: 10,
    decompositionTime: 100,    // Instabile
    hue: 0,                    // Cambia colore
    shape: 'vortex' as const,
    glowing: true,
    mass: 0,                   // Massa zero
    isMovable: true,
    emitsForce: true,
    forceType: 'exotic' as const,
    forceStrength: 1,
    forceRadius: 3,
    // Effetto speciale: imprevedibile
    quantumChance: 0.1,        // 10% di duplicarsi/svanire per tick
  },
} as const

// ============================================================================
// METEOROLOGIA - Eventi atmosferici alieni
// ============================================================================

export const WEATHER = {
  /** Probabilità di nuovo evento meteo per tick */
  SPAWN_CHANCE: 0.001,

  /** Massimo eventi simultanei */
  MAX_EVENTS: 5,

  /** Durata minima evento (ticks) */
  MIN_DURATION: 100,

  /** Durata massima evento (ticks) */
  MAX_DURATION: 500,

  /** Raggio minimo evento */
  MIN_RADIUS: 10,

  /** Raggio massimo evento */
  MAX_RADIUS: 30,

  /** Distribuzione probabilità per tipo */
  TYPE_WEIGHTS: {
    clear: 0.40,         // 40% - tempo sereno (nessun effetto)
    wind: 0.20,          // 20% - vento normale
    rain: 0.15,          // 15% - pioggia
    gravityStorm: 0.05,  // 5% - tempesta gravitazionale
    timeRipple: 0.04,    // 4% - increspatura temporale
    voidBreeze: 0.04,    // 4% - brezza del vuoto
    crystalShower: 0.05, // 5% - pioggia di cristalli
    dreamFog: 0.04,      // 4% - nebbia onirica
    quantumFlicker: 0.03, // 3% - sfarfallio quantistico
  },
} as const

/**
 * Effetti specifici per ogni tipo di evento meteo.
 */
export const WEATHER_EFFECTS = {
  clear: {
    name: 'Sereno',
    color: 'transparent',
    // Nessun effetto
  },
  wind: {
    name: 'Vento',
    color: 'rgba(200, 200, 255, 0.1)',
    forceStrength: 1.5,
    forceDirection: { x: 1, y: 0 }, // Verso destra di default
  },
  rain: {
    name: 'Pioggia',
    color: 'rgba(100, 150, 255, 0.2)',
    resourceSpawn: 'liquid' as const,
    spawnChance: 0.05,
    energyModifier: 0.5, // Bonus energia
  },
  gravityStorm: {
    name: 'Tempesta Gravitazionale',
    color: 'rgba(150, 50, 200, 0.3)',
    // La gravità cambia direzione casualmente ogni tick!
    gravityRandomize: true,
    gravityMultiplier: 2,
  },
  timeRipple: {
    name: 'Increspatura Temporale',
    color: 'rgba(255, 200, 100, 0.2)',
    timeScale: 0.5, // Il tempo scorre al 50%
  },
  voidBreeze: {
    name: 'Brezza del Vuoto',
    color: 'rgba(50, 0, 100, 0.3)',
    gravityModifier: { x: 0, y: -1 }, // Anti-gravità!
  },
  crystalShower: {
    name: 'Pioggia di Cristalli',
    color: 'rgba(200, 100, 255, 0.2)',
    resourceSpawn: 'crystalEnergy' as const,
    spawnChance: 0.1,
    energyModifier: 1, // Bonus energia dall'aria
  },
  dreamFog: {
    name: 'Nebbia Onirica',
    color: 'rgba(100, 200, 200, 0.4)',
    resourceSpawn: 'dreamEssence' as const,
    spawnChance: 0.03,
    visionModifier: 0.3, // Visibilità ridotta
    forcedState: 'dreaming' as const,
  },
  quantumFlicker: {
    name: 'Sfarfallio Quantistico',
    color: 'rgba(255, 255, 255, 0.3)',
    positionRandomize: true, // Posizioni leggermente casuali
    positionJitter: 0.5,     // Quanto "sfarfallano"
  },
} as const

// ============================================================================
// METABOLISMO - Sistema di alimentazione
// ============================================================================

export const METABOLISM = {
  /** Ticks per digerire completamente una risorsa */
  DIGESTION_TIME: 50,

  /** Soglia scarto per produrre Waste */
  WASTE_THRESHOLD: 1.0,

  /** Quantità scarto prodotto per unità di cibo */
  WASTE_RATIO: 0.3,

  /** Ticks per decomposizione completa di Waste */
  WASTE_DECOMPOSITION_TIME: 200,

  /** Probabilità che Waste diventi fertilizer per nuova risorsa */
  FERTILIZER_CHANCE: 0.3,

  /** Fame aumenta per tick senza cibo */
  HUNGER_RATE: 0.005,

  /** Bonus energia da cibo preferito */
  PREFERRED_FOOD_BONUS: 1.5,

  /** Penalità energia da cibo non adatto */
  WRONG_FOOD_PENALTY: 0.5,
} as const
