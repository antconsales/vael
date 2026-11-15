/** Costanti della simulazione. Unità: tick e unità-mondo. */
export const CONFIG = {
  WORLD_W: 1600,
  WORLD_H: 900,
  TICKS_PER_SECOND: 15,
  /** Durata di un giorno completo in tick (15 tick/s * 60 s * 8 min) */
  DAY_TICKS: 15 * 60 * 8,

  INITIAL_POPULATION: 40,
  MIN_POPULATION: 12,
  MAX_POPULATION: 140,
  /** oltre questa soglia le nascite diventano via via più rare (affollamento), fino a zero al massimo */
  CROWD_START: 60,

  FOOD_PATCHES: 14,
  POND_COUNT: 3,
  MAX_FOOD: 420,
  FOOD_ENERGY: 28,
  /** resa del cibo secondo la dieta: base + guadagno * specializzazione^2 (convessa: premia gli specialisti) */
  DIET_BASE: 0.3,
  DIET_GAIN: 0.95,
  /** quanto un'Ombra preferisce prede simili alle ultime catturate (0 = nessuna preferenza) */
  SEARCH_IMAGE: 3,
  /** accoppiamento assortativo: solo partner con dieta simile (isolamento riproduttivo fra nicchie) */
  DIET_MATE: 0.3,
  // --- clima: stagioni, meteo votato dal pubblico, eventi rari
  /** giorni di mondo per stagione (4 stagioni) */
  SEASON_DAYS: 3,
  /** probabilità, ogni mattina, che inizi un evento raro */
  CLIMATE_EVENT_CHANCE: 0.1,
  STRANGERS_COUNT: 8,
  FOOD_SPAWN_PER_TICK: 0.6,
  /** il cibo appassisce dopo 3 minuti */
  FOOD_LIFE_TICKS: 15 * 60 * 3,
  /** ciclo di fioritura delle zone di cibo: 7 minuti, sfasato da zona a zona */
  BLOOM_TICKS: 15 * 60 * 7,

  /** spinta base: con attrito a terra 0.8 una creatura media corre a ~3 unità/tick (45/s) */
  BASE_POWER: 1.5,
  LAND_DRAG: 0.8,
  WATER_DRAG: 0.9,
  MATURITY_TICKS: 15 * 60, // un minuto reale
  MAX_AGE_TICKS: 15 * 60 * 30, // trenta minuti reali
  MATE_COOLDOWN_TICKS: 15 * 40,
  MUTATION_RATE: 0.08,
  MUTATION_SIGMA: 0.12,

  // --- oggetti, nidi, frutti, Ombre
  MAX_ITEMS: 260,
  ITEM_SPAWN_EVERY: 25,
  NEST_RADIUS: 28,
  NEST_MIN_ITEMS: 5,
  NEST_EVERY_TICKS: 60,
  MAX_FRUITS: 5,
  FRUIT_SPAWN_CHANCE: 1 / 400,
  FRUIT_LIFE_TICKS: 15 * 60 * 4,
  FRUIT_FOOD: 9,
  /** due morsi di creature diverse entro questa finestra aprono il frutto */
  FRUIT_TEAM_WINDOW: 25,
  MAX_PREDATORS: 3,
  PREDATOR_SPEED: 2.1,
  PREDATOR_SIGHT: 240,
  PREDATOR_DAMAGE: 40,
  PREDATOR_REST_TICKS: 15 * 12,
  // --- Prowlers: predatori di giorno, solo a terra. L'acqua e i nidi sono rifugio: la nicchia d'acqua conviene
  MAX_PROWLERS: 1,
  PROWLER_SPAWN_CHANCE: 0.0015,
  PROWLER_SPEED: 1.75,
  PROWLER_DAMAGE: 26,
  PROWLER_REST_TICKS: 15 * 35,
  // --- casate: soglie di membri vivi che fanno notizia
  HOUSE_MILESTONES: [15, 30, 60],
  /** una casata che si estingue fa notizia solo se ha avuto almeno questi membri */
  HOUSE_NOTABLE: 8,

  SPECIES_THRESHOLD: 0.32,
  SPECIES_EVERY_TICKS: 15 * 10,
  METRICS_EVERY_TICKS: 15 * 30,
  GRID_CELL: 64,
} as const

/** Scala pentatonica (indici di grado): tutte le note stanno bene insieme */
export const SCALE_DEGREES = 10 // due ottave di pentatonica
