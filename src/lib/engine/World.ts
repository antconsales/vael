/**
 * VAEL - World Class
 *
 * Il mondo è il contenitore di tutte le Animae e delle leggi che le governano.
 * Gestisce il tempo, le zone, gli eventi e l'evoluzione complessiva.
 *
 * ARCHITETTURA:
 * - Lo stato del mondo è immutabile: ogni operazione ritorna un nuovo stato
 * - Il loop di simulazione chiama `tick()` periodicamente
 * - Il database persiste lo stato per resilienza
 */

import {
  World as WorldType,
  Anima as AnimaType,
  WorldTime,
  WorldStats,
  Zone,
  ZoneType,
  WorldEvent,
  EventType,
  UserAction,
  CyclePhase,
  Season,
  Island,
  Resource,
  Waste,
  WeatherEvent,
  BiomeCell,
  Morphology,
} from '../types'
import { WORLD, TIME, ZONES, BIRTH, SEASONS, CYCLES, USER_ACTIONS, ANIMA, PHYSICS } from './constants'
import {
  generateId,
  generateEraName,
  getCyclePhase,
  getSeason,
  getZoneAt,
  randomChance,
  randomInt,
  distance,
} from './utils'
import {
  createPrimordialAnima,
  createChildAnima,
  decideAction,
  executeMove,
  executeRest,
  executeSocialize,
  executeCreate,
  ageAnima,
  shouldTranscend,
  transcend,
  updateBrain,
  addMemory,
  AnimaAction,
  processMetabolism,
  tryEat,
  canEat,
  applyLearning,
  calculateFitness,
  getCognitiveState,
  updateCognitiveState,
  cleanCognitiveCache,
} from './Anima'
import {
  processCognitiveTick,
  getCombinedCognitiveModifiers,
} from './CognitiveSystem'
import type { Glyph } from '../types'
import { getBoostModifiers } from '../chatStore'
import {
  generateInitialResources,
  tickResources,
  tickWastes,
  maybeSpawnResource,
  spawnResourceOfType,
  getTotalResourceForce,
  findResourcesNearby,
} from './Resources'
import {
  updatePhysics,
  shouldChangeDepth,
  changeDepth,
} from './Body'
import {
  tickWeather,
  maybeSpawnWeather,
  getWeatherForce,
  getWeatherResourceSpawn,
  isInDreamFog,
  getEnergyModifier,
} from './Weather'
import {
  createSoundEmission,
  playSoundEmission,
} from './SoundEngine'
import type { SoundEmission } from '../types'

// ============================================================================
// NUOVI SISTEMI EMERGENTI
// ============================================================================
import {
  generateThought,
  determineThoughtTrigger,
  getRecentThoughts,
  type ThoughtContext,
} from './ThoughtEngine'
import {
  initializeSoulSystems,
  initializeSoulForAnima,
  processSoulTick,
  handleTranscendence,
  updateSoulSystemsPeriodic,
} from './SoulSystems'
import {
  recordMessage,
  subscribeToMessages,
  getRecentMessages,
  getCommunicationStats,
} from './CommunicationStream'
import {
  checkRitualDiscovery,
  performRitual,
  createTradition,
  inheritTradition,
  tickCulture,
  getCultureStats,
  getActiveRituals,
  type Ritual,
} from './CultureSystem'
import {
  checkSynchronyEvent,
  checkHiveMindDecision,
  createSharedDream,
  triggerEmotionalWave,
  generateCollectiveInsight,
  updateConsciousnessField,
  tickCollectiveConsciousness,
  getActiveEvents as getActiveCollectiveEvents,
  getCollectiveStats,
} from './CollectiveConsciousness'
import {
  createMelody,
  startVisualPattern,
  updateVisualPattern,
  completeVisualPattern,
  startDance,
  updateDance,
  completeDance,
  getArtStats,
} from './EmergentArt'
import {
  createMeme,
  recordTransmission,
  mutateMeme,
  removeCarrier,
  tickMemeticTree,
  getMemeStats,
} from './MemeticTree'

// ============================================================================
// FACTORY
// ============================================================================

/** Crea un nuovo mondo con la popolazione iniziale */
export function createWorld(): WorldType {
  const worldId = generateId()
  const now = Date.now()
  const initialTick = 0

  // Crea l'isola principale
  const mainIsland: Island = {
    id: 'main',
    name: 'Terra Prima',
    position: { x: 0, y: 0 },
    width: WORLD.WIDTH,
    height: WORLD.HEIGHT,
    createdAtTick: 0,
    parentIslandId: null,
    bridge: null,
  }

  // Crea le zone
  const zones = createZones()

  // Crea le Animae primordiali
  const animae: AnimaType[] = []
  for (let i = 0; i < WORLD.INITIAL_POPULATION; i++) {
    animae.push(createPrimordialAnima(initialTick))
  }

  // Bounds iniziali per generare risorse
  const initialBounds = {
    minX: 0,
    minY: 0,
    maxX: WORLD.WIDTH,
    maxY: WORLD.HEIGHT,
  }

  // Genera risorse iniziali
  const resources = generateInitialResources(initialBounds, initialTick)

  return {
    width: WORLD.WIDTH,
    height: WORLD.HEIGHT,

    time: {
      tick: initialTick,
      cycle: 'dawn',
      season: 'growth',
      era: 1,
      eraName: generateEraName(),
    },

    stats: {
      population: animae.length,
      totalBirths: animae.length,  // Le Animae primordiali contano come "nascite"
      totalTranscendences: 0,
      maxGeneration: 0,
      averageEnergy: ANIMA.INITIAL_ENERGY,
      averageAge: 0,
      density: animae.length / (WORLD.WIDTH * WORLD.HEIGHT),
      availableEnergy: WORLD.TOTAL_WORLD_ENERGY,
    },
    zones,
    islands: [mainIsland],
    animae,

    // Nuovi sistemi ambiente
    biomeGrid: createBiomeGrid(WORLD.WIDTH, WORLD.HEIGHT),
    forceFields: [],
    physics: {
      gravity: 0.1,
      gravityDirection: { x: 0, y: 1 },
      baseFriction: 0.95,
      terminalVelocity: 5,
      energyMassRatio: 0.01,
    },

    // Ecosistema
    resources,
    wastes: [],
    weather: [],

    availableEnergy: WORLD.TOTAL_WORLD_ENERGY,

    bounds: {
      minX: 0,
      minY: 0,
      maxX: WORLD.WIDTH,
      maxY: WORLD.HEIGHT,
    },

    lastUpdated: now,
    worldId,
    createdAt: now,
  }
}

/** Crea le zone del mondo */
function createZones(): Zone[] {
  const w = WORLD.WIDTH
  const h = WORLD.HEIGHT

  return [
    {
      type: 'nexus',
      bounds: { x1: w * 0.1, y1: h * 0.35, x2: w * 0.35, y2: h * 0.65 },
      modifiers: ZONES.nexus.modifiers,
    },
    {
      type: 'grove',
      bounds: { x1: w * 0.55, y1: h * 0.3, x2: w * 0.85, y2: h * 0.55 },
      modifiers: ZONES.grove.modifiers,
    },
    {
      type: 'depths',
      bounds: { x1: w * 0.25, y1: h * 0.65, x2: w * 0.75, y2: h * 0.9 },
      modifiers: ZONES.depths.modifiers,
    },
    {
      type: 'peaks',
      bounds: { x1: w * 0.3, y1: h * 0.05, x2: w * 0.7, y2: h * 0.3 },
      modifiers: ZONES.peaks.modifiers,
    },
  ]
}

/** Crea la griglia di biomi iniziale */
function createBiomeGrid(width: number, height: number): BiomeCell[][] {
  const grid: BiomeCell[][] = []
  for (let y = 0; y < height; y++) {
    const row: BiomeCell[] = []
    for (let x = 0; x < width; x++) {
      // Bioma di default: shallows al centro, water ai bordi
      const distFromCenter = Math.sqrt(
        Math.pow(x - width / 2, 2) + Math.pow(y - height / 2, 2)
      )
      const maxDist = Math.sqrt(Math.pow(width / 2, 2) + Math.pow(height / 2, 2))
      const normalized = distFromCenter / maxDist

      let type: BiomeCell['type'] = 'shallows'
      if (normalized > 0.7) type = 'water'
      else if (normalized < 0.3) type = 'land'

      row.push({
        type,
        intensity: 1 - normalized,
        resources: 0.5 + Math.random() * 0.5,
        flow: { x: 0, y: 0 },
      })
    }
    grid.push(row)
  }
  return grid
}

// ============================================================================
// TICK - Il battito del mondo
// ============================================================================

/**
 * Esegue un tick del mondo.
 *
 * Ogni tick:
 * 1. Aggiorna il tempo
 * 2. Rigenera energia e calcola scarsità
 * 3. Processa ogni Anima (decisione, azione, aging)
 * 4. Gestisce nascite e trascendenze
 * 5. Controlla espansione (nuove isole)
 * 6. Genera eventi
 * 7. Aggiorna statistiche
 */
export function tick(world: WorldType): { world: WorldType; events: WorldEvent[] } {
  const events: WorldEvent[] = []
  const newTick = world.time.tick + 1

  // 0. Inizializza Soul Systems (una volta sola)
  initializeSoulSystems(newTick)

  // 1. Aggiorna tempo
  const newTime = updateTime(world.time, newTick)

  // Controlla cambio era
  if (shouldChangeEra(world, newTick)) {
    newTime.era += 1
    newTime.eraName = generateEraName()
    events.push(createEvent(newTick, 'era_change', { era: newTime.era, name: newTime.eraName }))
  }

  // 2. Rigenera energia del mondo (con boost da donazioni)
  const boostMods = getBoostModifiers()
  const energyRegen = WORLD.ENERGY_REGEN_PER_TICK * boostMods.energyMultiplier
  let availableEnergy = Math.min(
    WORLD.TOTAL_WORLD_ENERGY * boostMods.energyMultiplier, // Il boost aumenta anche il cap
    world.availableEnergy + energyRegen
  )

  // Calcola scarsità: più Animae = meno energia disponibile per ciascuna
  const livingCount = world.animae.filter(a => a.transcendedAtTick === null).length
  const scarcityModifier = livingCount > 0
    ? Math.max(0.5, 1 - (livingCount / WORLD.MAX_POPULATION) * 0.5)
    : 1

  // 3. Processa Animae
  let animae = [...world.animae]
  const transcended: AnimaType[] = []

  // Inizializza resources, weather e bounds PRIMA del loop (per uso in fisica/metabolismo)
  let resources = [...(world.resources || [])]
  let wastes = [...(world.wastes || [])]
  let weather = [...(world.weather || [])]
  let bounds = { ...world.bounds }

  for (let i = 0; i < animae.length; i++) {
    const anima = animae[i]

    // Skip se già trascesa
    if (anima.transcendedAtTick !== null) {
      transcended.push(anima)
      continue
    }

    // Trova zona corrente (considera bounds estesi)
    const zone = getZoneAt(anima.position)

    // Aging con scarsità: più Animae = più consumo energia
    let updatedAnima = ageAnimaWithScarcity(anima, newTick, zone, scarcityModifier)

    // Consuma energia dal pool mondiale
    const energyConsumed = 0.5 * (1 / scarcityModifier)
    availableEnergy = Math.max(0, availableEnergy - energyConsumed)

    // === FISICA: Applica forze da weather e risorse ===
    // Calcola forze esterne
    const weatherForce = getWeatherForce(weather, updatedAnima.position)
    const resourceForce = getTotalResourceForce(
      resources,
      updatedAnima.position,
      updatedAnima.physics.depth
    )

    // Effetti meteo speciali
    const energyMod = getEnergyModifier(weather, updatedAnima.position)
    if (energyMod !== 0) {
      updatedAnima = {
        ...updatedAnima,
        energy: Math.max(0, Math.min(ANIMA.MAX_ENERGY, updatedAnima.energy + energyMod)),
      }
    }

    // Dream fog forza stato dreaming
    if (isInDreamFog(weather, updatedAnima.position)) {
      updatedAnima = { ...updatedAnima, state: 'dreaming' }
    }

    // Aggiorna fisica (gravità, buoyancy, forze esterne)
    const newPhysics = updatePhysics(
      updatedAnima.physics,
      updatedAnima.body,
      updatedAnima.currentBiome,
      [weatherForce, resourceForce]
    )

    // Applica velocità alla posizione - MONDO TOROIDALE (wrap-around)
    // Quando escono da un lato, rientrano dall'altro!
    const worldWidth = bounds.maxX - bounds.minX
    const worldHeight = bounds.maxY - bounds.minY
    let newX = updatedAnima.position.x + newPhysics.velocity.x
    let newY = updatedAnima.position.y + newPhysics.velocity.y

    // Wrap-around orizzontale
    if (newX < bounds.minX) newX = bounds.maxX - (bounds.minX - newX) % worldWidth
    else if (newX > bounds.maxX) newX = bounds.minX + (newX - bounds.maxX) % worldWidth

    // Wrap-around verticale
    if (newY < bounds.minY) newY = bounds.maxY - (bounds.minY - newY) % worldHeight
    else if (newY > bounds.maxY) newY = bounds.minY + (newY - bounds.maxY) % worldHeight

    const newPosition = { x: newX, y: newY }

    updatedAnima = {
      ...updatedAnima,
      physics: newPhysics,
      position: newPosition,
    }
    // === FINE FISICA ===

    // === METABOLISMO: Fame, digestione, alimentazione ===
    // Processa metabolismo (fame, digestione in corso)
    const metabolismResult = processMetabolism(updatedAnima, newTick)
    updatedAnima = metabolismResult.anima

    // Raccoglie scarto prodotto
    if (metabolismResult.waste) {
      wastes.push(metabolismResult.waste)
    }

    // Se ha fame e può mangiare, cerca cibo vicino
    const hunger = updatedAnima.metabolism?.hunger || 0
    if (hunger > 0.3 && canEat(updatedAnima)) {
      // Trova risorse commestibili vicine (raggio 3)
      const nearbyResources = findResourcesNearby(
        resources,
        updatedAnima.position,
        3,
        updatedAnima.physics.depth
      )

      // Preferisci cibi preferiti
      const preferredFood = updatedAnima.metabolism?.preferredFood || []
      const sortedResources = nearbyResources.sort((a, b) => {
        const aPreferred = preferredFood.includes(a.type) ? 1 : 0
        const bPreferred = preferredFood.includes(b.type) ? 1 : 0
        return bPreferred - aPreferred
      })

      // Tenta di mangiare la prima risorsa disponibile
      if (sortedResources.length > 0) {
        const targetResource = sortedResources[0]
        const eatResult = tryEat(updatedAnima, targetResource, newTick)

        if (eatResult.success) {
          updatedAnima = eatResult.anima
          // Aggiorna la risorsa nel array
          const resourceIndex = resources.findIndex(r => r.id === targetResource.id)
          if (resourceIndex >= 0) {
            if (eatResult.resource.quantity > 0) {
              resources[resourceIndex] = eatResult.resource
            } else {
              // Rimuovi risorsa esaurita
              resources.splice(resourceIndex, 1)
            }
          }
        }
      }
    }
    // === FINE METABOLISMO ===

    // === PROFONDITÀ 2.5D: Esplorazione verticale ===
    // Verifica se l'Anima vuole esplorare altri layer
    const currentDepth = updatedAnima.physics.depth
    const hasResourcesHere = findResourcesNearby(
      resources,
      updatedAnima.position,
      5,
      currentDepth
    ).length > 0

    const depthDecision = shouldChangeDepth(
      updatedAnima.body,
      currentDepth,
      updatedAnima.personality.curiosity,
      hasResourcesHere
    )

    if (depthDecision.shouldChange) {
      const depthChange = changeDepth(
        updatedAnima.physics,
        updatedAnima.body,
        depthDecision.targetDepth
      )

      if (depthChange.success) {
        updatedAnima = {
          ...updatedAnima,
          physics: depthChange.physics,
          energy: Math.max(0, updatedAnima.energy - depthChange.energyCost),
        }
      }
    }
    // === FINE PROFONDITÀ ===

    // Controlla trascendenza
    if (shouldTranscend(updatedAnima)) {
      updatedAnima = transcend(updatedAnima, newTick)
      transcended.push(updatedAnima)
      // Restituisci energia al pool
      availableEnergy = Math.min(WORLD.TOTAL_WORLD_ENERGY, availableEnergy + updatedAnima.energy * 0.5)
      // Pulisci cache cognitiva per l'Anima trascesa
      cleanCognitiveCache(updatedAnima.id)

      // === SOUL SYSTEMS: Gestisci trascendenza (legacy, miti, etc.) ===
      handleTranscendence(updatedAnima, newTick)

      events.push(createEvent(newTick, 'transcendence', {
        animaId: updatedAnima.id,
        name: updatedAnima.name,
        age: updatedAnima.age,
        cause: updatedAnima.transcendenceCause,
      }))
      // FIX: Salva l'anima trascesa nell'array per permettere al filtro di rimuoverla
      animae[i] = updatedAnima
      continue
    }

    // Trova Animae vicine
    const nearby = findNearbyAnimae(updatedAnima, animae)

    // === COGNIZIONE AVANZATA: Processa il tick cognitivo ===
    // Ogni Anima "pensa" - aggiorna consapevolezza, curiosità, ToM, sogni
    const cognitiveState = getCognitiveState(updatedAnima, newTick)
    const updatedCognitive = processCognitiveTick(
      cognitiveState,
      updatedAnima,
      nearby,
      zone,
      newTick
    )
    updatedAnima = updateCognitiveState(updatedAnima, updatedCognitive)

    // === SOUL SYSTEMS: Processa sistemi "anima" per questa Anima ===
    // Legacy, conflitti, miti, scopo, effetto osservatore
    // OTTIMIZZAZIONE: Solo ogni 5 tick per ridurre carico CPU
    if (newTick % 5 === 0) {
      const soulResult = processSoulTick(updatedAnima, nearby, newTick)
      updatedAnima = soulResult.updatedAnima
    }

    // Ottieni modificatori cognitivi per influenzare il comportamento
    const nearbyIds = nearby.map(a => a.id)
    const cognitiveModifiers = getCombinedCognitiveModifiers(updatedCognitive, nearbyIds)

    // Salva energia PRIMA dell'azione (per calcolare reward)
    const energyBeforeAction = updatedAnima.energy

    // Decidi azione - ORA USA I COGNITIVE MODIFIERS!
    // I 5 sistemi cognitivi (Consciousness, Curiosity, Language, Dreams, ToM) influenzano le decisioni
    const decisionResult = decideAction(
      updatedAnima,
      nearby,
      zone,
      newTick,
      newTime.cycle,
      cognitiveModifiers  // COGNIZIONE AVANZATA ORA ATTIVA!
    )
    const action = decisionResult.action
    updatedAnima = decisionResult.updatedAnima // Anima con stato salvato per learning

    // Esegui azione con bounds estesi
    const result = executeAction(updatedAnima, action, animae, newTick, world.bounds)
    updatedAnima = result.anima

    // === APPLICA LEARNING DOPO AZIONE ===
    // Ora che conosciamo l'outcome (nuova energia, legame formato), applichiamo il learning!
    updatedAnima = applyLearning(
      updatedAnima,
      energyBeforeAction,
      result.bondFormed || false,
      zone,
      nearby.length,
      newTime.cycle
    )

    // === CALCOLA FITNESS (ogni 50 ticks per performance) ===
    if (newTick % 50 === 0) {
      // Calcola media offspring per la popolazione
      const avgOffspring = animae.reduce((sum, a) => sum + (a.offspringCount || 0), 0) / Math.max(1, animae.length)
      updatedAnima = calculateFitness(updatedAnima, newTick, avgOffspring)
    }

    // === SELEZIONE NATURALE: basso fitness = morte più probabile ===
    const fitness = updatedAnima.fitness?.total ?? 0.5
    // Se fitness molto basso E energia bassa, aumenta probabilità trascendenza
    if (fitness < 0.3 && updatedAnima.energy < 40) {
      // Probabilità di morte proporzionale a quanto è basso il fitness
      const deathChance = (0.3 - fitness) * 0.005 // Max 0.15% per tick
      if (randomChance(deathChance)) {
        updatedAnima = {
          ...updatedAnima,
          energy: updatedAnima.energy - 10, // Penalità energia per scarso adattamento
          state: updatedAnima.energy <= 10 ? 'dying' : updatedAnima.state,
          transcendenceCause: updatedAnima.energy <= 10 ? 'starvation' : null,
        }
      }
    }

    // Aggiorna altre Animae se necessario
    if (result.updatedOthers) {
      for (const other of result.updatedOthers) {
        const idx = animae.findIndex(a => a.id === other.id)
        if (idx >= 0) animae[idx] = other
      }
    }

    // Genera eventi
    if (result.events) {
      events.push(...result.events.map(e => createEvent(newTick, e.type, e.data)))
    }

    // Traccia glifi creati/condivisi per analytics future
    if (result.glyphCreated) {
      events.push(createEvent(newTick, 'glyph_created', {
        animaId: updatedAnima.id,
        glyphId: result.glyphCreated.id,
        glyphMeaning: result.glyphCreated.meaning,
      }))
    }

    animae[i] = updatedAnima
  }

  // 4. Rimuovi trascese
  animae = animae.filter(a => a.transcendedAtTick === null)

  // 5. Gestisci nascite (la scarsità riduce nascite, boost le aumenta)
  const birthResult = handleBirths(animae, newTick, newTime, scarcityModifier * boostMods.birthMultiplier)
  animae = birthResult.animae
  for (const birth of birthResult.births) {
    // Nascita consuma energia dal pool
    availableEnergy = Math.max(0, availableEnergy - 10)
    events.push(createEvent(newTick, 'birth', {
      animaId: birth.id,
      name: birth.name,
      parentId: birth.lineage[0],
      generation: birth.generation,
    }))
  }

  // 5.5 Risolvi collisioni tra Animae
  animae = resolveCollisions(animae)

  // 6. Controlla espansione (nuova isola)
  let islands = [...world.islands]

  const expansionResult = checkExpansion(animae, islands, newTick)
  if (expansionResult.newIsland) {
    islands = [...islands, expansionResult.newIsland]
    bounds = updateBounds(islands)
    events.push(createEvent(newTick, 'mass_event', {
      type: 'island_emerged',
      islandName: expansionResult.newIsland.name,
      islandId: expansionResult.newIsland.id,
    }))
  }

  // 7. Soft reset se popolazione troppo bassa
  if (animae.length < WORLD.MIN_POPULATION && randomChance(WORLD.SOFT_RESET_CHANCE)) {
    const newAnimae = performSoftReset(newTick)
    animae.push(...newAnimae)
    events.push(createEvent(newTick, 'mass_event', {
      type: 'soft_reset',
      count: newAnimae.length,
    }))
  }

  // 8. Tick risorse (resources e wastes già inizializzati e modificati dal loop animae)
  // Tick risorse (rigenerazione, quantum effects)
  const resourcesResult = tickResources(resources, newTick, bounds)
  resources = [...resourcesResult.resources, ...resourcesResult.spawned]

  // Tick scarti (decomposizione → fertilizer)
  const wastesResult = tickWastes(wastes, newTick, bounds)
  wastes = wastesResult.wastes
  resources = [...resources, ...wastesResult.newResources]

  // Spawn naturale di nuove risorse
  const newResource = maybeSpawnResource(resources, bounds, newTick)
  if (newResource) {
    resources.push(newResource)
  }

  // 9. Tick meteo (weather già inizializzato dal loop animae)
  // Tick meteo (durata, aggiornamenti dinamici)
  const weatherResult = tickWeather(weather, newTick)
  weather = weatherResult.weather

  // Spawn nuovi eventi meteo
  const newWeather = maybeSpawnWeather(weather, bounds, newTick)
  if (newWeather) {
    weather.push(newWeather)
    events.push(createEvent(newTick, 'mass_event', {
      type: 'weather_change',
      weatherType: newWeather.type,
    }))
  }

  // Spawn risorse da meteo (pioggia, crystal shower, etc)
  const weatherSpawn = getWeatherResourceSpawn(weather)
  if (weatherSpawn) {
    const spawnedResource = spawnResourceOfType(
      weatherSpawn.type,
      bounds,
      newTick,
      weatherSpawn.position
    )
    resources.push(spawnedResource)
  }

  // ============================================================================
  // 9.5 SISTEMI EMERGENTI: Pensieri, Cultura, Coscienza Collettiva, Arte, Memi
  // ============================================================================

  // === PENSIERI LLM ===
  // Genera pensieri per alcune Animae (non tutte per performance)
  if (newTick % 10 === 0) {  // Ogni 10 ticks
    const thinkingAnimae = animae
      .filter(a => a.transcendedAtTick === null && a.state !== 'resting')
      .slice(0, 3)  // Max 3 animae pensano per tick

    for (const anima of thinkingAnimae) {
      const nearbyThinking = findNearbyAnimae(anima, animae)
      const thoughtContext: ThoughtContext = {
        anima,
        nearbyAnimae: nearbyThinking,
        currentZone: getZoneAt(anima.position),
        recentEvents: anima.memories.slice(-3).map(m => m.type),
        tick: newTick,
      }

      // Fire and forget - non blocchiamo il tick per LLM
      // generateThought internamente chiama determineThoughtTrigger
      generateThought(thoughtContext).then(thought => {
          if (thought) {
            events.push(createEvent(newTick, 'tick', {
              type: 'anima_thought',
              animaId: anima.id,
              animaName: anima.name,
              thought: thought.content,
              emotion: thought.emotion,
            }))
          }
        }).catch(() => {
          // Ignora errori LLM
        })
    }
  }

  // === SOUL SYSTEMS: Aggiornamenti periodici globali ===
  // Mitologia, scopo esistenziale, effetto osservatore
  updateSoulSystemsPeriodic(newTick)

  // === CULTURA EMERGENTE ===
  // Tick del sistema culturale
  tickCulture(newTick)

  // Controlla se emergono rituali (ogni 20 ticks per performance)
  if (newTick % 20 === 0) {
    // Raggruppa Animae per zona
    const animaeByZone = new Map<string, AnimaType[]>()
    for (const anima of animae.filter(a => a.transcendedAtTick === null)) {
      const zone = getZoneAt(anima.position)
      if (!animaeByZone.has(zone)) {
        animaeByZone.set(zone, [])
      }
      animaeByZone.get(zone)!.push(anima)
    }

    for (const [zone, zoneAnimae] of animaeByZone) {
      if (zoneAnimae.length >= 3) {
        // Trova glifi condivisi nel gruppo
        const allGlyphs = new Set<string>()
        for (const a of zoneAnimae) {
          for (const g of a.vocabulary.known) {
            allGlyphs.add(g.id)
          }
        }
        const sharedGlyphs = Array.from(allGlyphs).filter(glyphId =>
          zoneAnimae.filter(a => a.vocabulary.known.some(g => g.id === glyphId)).length >= 2
        )

        const ritual = checkRitualDiscovery(
          zoneAnimae.map(a => a.id),
          zone,
          newTime.cycle,
          sharedGlyphs,
          newTick
        )

        if (ritual) {
          events.push(createEvent(newTick, 'mass_event', {
            type: 'ritual_discovered',
            ritualName: ritual.name,
            zone,
            participants: ritual.discoveredBy.length,
          }))

          // Crea meme per il rituale
          createMeme(
            'tradition',
            `Rituale: ${ritual.name}`,
            zoneAnimae[0].id,
            zoneAnimae[0].name,
            newTick,
            newTime.era,
            zone,
            { glyphs: sharedGlyphs }
          )
        }
      }
    }
  }

  // === COSCIENZA COLLETTIVA ===
  tickCollectiveConsciousness(newTick)

  // Controlla eventi di sincronizzazione (ogni 30 ticks)
  if (newTick % 30 === 0) {
    const animaeByZone = new Map<string, AnimaType[]>()
    for (const anima of animae.filter(a => a.transcendedAtTick === null)) {
      const zone = getZoneAt(anima.position)
      if (!animaeByZone.has(zone)) {
        animaeByZone.set(zone, [])
      }
      animaeByZone.get(zone)!.push(anima)
    }

    for (const [zone, zoneAnimae] of animaeByZone) {
      if (zoneAnimae.length >= 3) {
        const animaeData = zoneAnimae.map(a => ({
          id: a.id,
          position: a.position,
          emotion: a.emotion,
          state: a.state,
          energy: a.energy,
        }))

        // Aggiorna campo di coscienza della zona
        updateConsciousnessField(zone, animaeData)

        // Controlla synchrony event
        const syncEvent = checkSynchronyEvent(animaeData, zone, newTick, newTime.era)
        if (syncEvent) {
          events.push(createEvent(newTick, 'mass_event', {
            type: 'collective_synchrony',
            zone,
            participants: syncEvent.participants.length,
            emotion: syncEvent.emotion,
            intensity: syncEvent.intensity,
          }))
        }

        // Controlla hive mind decision
        const hiveMind = checkHiveMindDecision(
          zoneAnimae.map(a => ({
            id: a.id,
            position: a.position,
            state: a.state,
            currentAction: a.state,
          })),
          zone,
          newTick,
          newTime.era
        )

        if (hiveMind) {
          events.push(createEvent(newTick, 'mass_event', {
            type: 'hive_mind_decision',
            zone,
            participants: hiveMind.participants.length,
            insight: hiveMind.insight,
          }))
        }

        // Controlla sogni condivisi (di notte)
        if (newTime.cycle === 'night') {
          const dreamers = zoneAnimae.filter(a => a.state === 'dreaming')
          if (dreamers.length >= 2) {
            const sharedDream = createSharedDream(
              dreamers.map(d => ({
                id: d.id,
                name: d.name,
                memories: d.memories,
                vocabulary: d.vocabulary,
              })),
              newTick
            )

            if (sharedDream) {
              events.push(createEvent(newTick, 'mass_event', {
                type: 'shared_dream',
                dreamers: sharedDream.dreamers.length,
                theme: sharedDream.theme,
                tone: sharedDream.emotionalTone,
              }))
            }
          }
        }
      }
    }
  }

  // === ALBERO MEMETICO ===
  tickMemeticTree(newTick)

  // Rimuovi carrier per animae trascese
  for (const t of transcended) {
    removeCarrier(t.id)
  }

  // 10. Calcola statistiche (accumula nascite e trascendenze)
  const stats = calculateStats(
    animae,
    availableEnergy,
    world.stats,
    transcended.length,
    birthResult.births.length
  )

  return {
    world: {
      ...world,
      time: newTime,
      stats,
      animae,
      islands,
      bounds,
      resources,
      wastes,
      weather,
      availableEnergy,
      lastUpdated: Date.now(),
    },
    events,
  }
}

// ============================================================================
// TIME MANAGEMENT
// ============================================================================

function updateTime(time: WorldTime, newTick: number): WorldTime {
  return {
    ...time,
    tick: newTick,
    cycle: getCyclePhase(newTick),
    season: getSeason(newTick),
  }
}

function shouldChangeEra(world: WorldType, tick: number): boolean {
  // Cambia era ogni 10000 ticks o dopo eventi significativi
  if (tick > 0 && tick % 10000 === 0) return true

  // Cambia era se popolazione ha avuto cambiamento drammatico
  const prevPop = world.stats.population
  const currentPop = world.animae.filter(a => a.transcendedAtTick === null).length
  if (Math.abs(currentPop - prevPop) > prevPop * 0.5) return true

  return false
}

// ============================================================================
// ANIMA PROCESSING
// ============================================================================

function findNearbyAnimae(anima: AnimaType, allAnimae: AnimaType[]): AnimaType[] {
  return allAnimae.filter(other => {
    if (other.id === anima.id) return false
    if (other.transcendedAtTick !== null) return false
    return distance(anima.position, other.position) <= 5 // INTERACTION_RANGE
  })
}

/**
 * Risolve le collisioni tra Animae.
 * Le Animae si respingono quando sono troppo vicine.
 * Collisioni veloci causano danno (perdita energia).
 */
function resolveCollisions(animae: AnimaType[]): AnimaType[] {
  const collisionRadius = PHYSICS.COLLISION_RADIUS
  const elasticity = PHYSICS.COLLISION_ELASTICITY
  const minSeparation = collisionRadius * 2

  // Soglia velocità per danno (sotto questa = tocco gentile)
  const DAMAGE_VELOCITY_THRESHOLD = 1.5
  // Danno massimo per collisione
  const MAX_COLLISION_DAMAGE = 5

  // Copia per modifiche
  const result = animae.map(a => ({ ...a }))

  // Controlla ogni coppia
  for (let i = 0; i < result.length; i++) {
    const a = result[i]
    if (a.transcendedAtTick !== null) continue

    for (let j = i + 1; j < result.length; j++) {
      const b = result[j]
      if (b.transcendedAtTick !== null) continue

      // Calcola distanza
      const dx = b.position.x - a.position.x
      const dy = b.position.y - a.position.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      // Se troppo vicine, spingi via
      if (dist < minSeparation && dist > 0.01) {
        // Direzione di separazione normalizzata
        const nx = dx / dist
        const ny = dy / dist

        // Calcola velocità relativa (quanto velocemente si stanno avvicinando)
        const dvx = result[j].physics.velocity.x - result[i].physics.velocity.x
        const dvy = result[j].physics.velocity.y - result[i].physics.velocity.y
        const relativeVelocity = Math.sqrt(dvx * dvx + dvy * dvy)

        // Calcola danno basato sulla velocità (solo se supera soglia)
        let collisionDamage = 0
        if (relativeVelocity > DAMAGE_VELOCITY_THRESHOLD) {
          // Danno proporzionale alla velocità extra
          collisionDamage = Math.min(
            MAX_COLLISION_DAMAGE,
            (relativeVelocity - DAMAGE_VELOCITY_THRESHOLD) * 2
          )
        }

        // Quanto devono separarsi
        const overlap = minSeparation - dist
        const pushAmount = overlap * elasticity * 0.5

        // Spingi entrambe nella direzione opposta + applica danno
        result[i] = {
          ...result[i],
          position: {
            x: result[i].position.x - nx * pushAmount,
            y: result[i].position.y - ny * pushAmount,
          },
          physics: {
            ...result[i].physics,
            velocity: {
              x: result[i].physics.velocity.x - nx * pushAmount * 0.5,
              y: result[i].physics.velocity.y - ny * pushAmount * 0.5,
            },
          },
          energy: Math.max(0, result[i].energy - collisionDamage),
        }

        result[j] = {
          ...result[j],
          position: {
            x: result[j].position.x + nx * pushAmount,
            y: result[j].position.y + ny * pushAmount,
          },
          physics: {
            ...result[j].physics,
            velocity: {
              x: result[j].physics.velocity.x + nx * pushAmount * 0.5,
              y: result[j].physics.velocity.y + ny * pushAmount * 0.5,
            },
          },
          energy: Math.max(0, result[j].energy - collisionDamage),
        }
      }
    }
  }

  return result
}

function executeAction(
  anima: AnimaType,
  action: AnimaAction,
  allAnimae: AnimaType[],
  tick: number,
  bounds?: { minX: number; minY: number; maxX: number; maxY: number }
): {
  anima: AnimaType
  updatedOthers?: AnimaType[]
  events?: { type: EventType; data: Record<string, unknown> }[]
  bondFormed?: boolean
  glyphCreated?: Glyph | null
  glyphShared?: Glyph | null
} {
  const worldBounds = bounds || { minX: 0, minY: 0, maxX: WORLD.WIDTH, maxY: WORLD.HEIGHT }
  switch (action.type) {
    case 'move':
      return { anima: executeMove(anima, action.direction, tick) }

    case 'rest':
      return { anima: executeRest(anima, tick) }

    case 'explore': {
      // Movimento più ampio
      const dir = {
        x: (Math.random() - 0.5) * 4,
        y: (Math.random() - 0.5) * 4,
      }
      return { anima: executeMove(anima, dir, tick) }
    }

    case 'socialize': {
      const target = allAnimae.find(a => a.id === action.targetId)
      if (!target) return { anima }

      const result = executeSocialize(anima, target, tick)

      // === EMISSIONE SONORA: L'Anima "parla" durante l'interazione! ===
      // Le Animae emettono suoni quando socializzano
      const glyphMeaning = anima.vocabulary.known.length > 0
        ? anima.vocabulary.known[Math.floor(Math.random() * anima.vocabulary.known.length)].meaning
        : 'greeting' as const
      const soundEmission = createSoundEmission(
        anima.id,
        anima.voice,
        anima.generation,
        anima.position,
        tick,
        glyphMeaning
      )
      // Riproduci il suono (solo se audio inizializzato nel client)
      try {
        playSoundEmission(soundEmission, anima.voice)
      } catch {
        // Audio non disponibile lato server, ignora
      }

      const events: { type: EventType; data: Record<string, unknown> }[] = []

      // Evento emissione sonora
      events.push({
        type: 'tick', // Usa 'tick' come evento generico per sound
        data: {
          type: 'sound_emission',
          emitterId: anima.id,
          soundType: soundEmission.soundType,
          meaning: glyphMeaning,
          position: soundEmission.position,
          radius: soundEmission.radius,
        },
      })

      // === COMUNICAZIONE VISIBILE ===
      // Registra il messaggio nel CommunicationStream
      if (anima.vocabulary.known.length > 0) {
        const messageGlyphs = anima.vocabulary.known
          .slice(0, Math.min(3, anima.vocabulary.known.length))

        recordMessage(
          anima.id,
          anima.name,
          target.id,
          target.name,
          messageGlyphs,
          anima.position,
          tick,
          result.bondFormed || false
        )

        // === ARTE EMERGENTE: Crea melodia dalla comunicazione ===
        // Se abbastanza glifi, potrebbe emergere una melodia
        if (messageGlyphs.length >= 3) {
          const zone = getZoneAt(anima.position)
          createMelody(
            anima.id,
            anima.name,
            messageGlyphs.map(g => g.id),
            zone,
            tick,
            1  // era placeholder
          )
        }
      }

      // === MEMI: Traccia trasmissione ===
      if (result.glyphShared) {
        // Cerca se esiste già un meme per questo glifo
        const existingMeme = Array.from(allAnimae).find(a =>
          a.vocabulary.known.some(g => g.id === result.glyphShared?.id)
        )
        if (existingMeme) {
          // Registra la trasmissione del meme
          recordTransmission(
            `glyph_${result.glyphShared.id}`,
            anima.id,
            target.id,
            true,
            tick
          )
        } else {
          // Crea nuovo meme per il glifo
          createMeme(
            'glyph',
            result.glyphShared.id,
            anima.id,
            anima.name,
            tick,
            1,  // era placeholder
            getZoneAt(anima.position),
            { glyphs: [result.glyphShared.id] }
          )
        }
      }

      if (result.bondFormed) {
        events.push({
          type: 'bond_formed',
          data: {
            anima1: anima.id,
            anima2: target.id,
          },
        })
      }

      // Traccia scambio glifo
      if (result.glyphShared) {
        events.push({
          type: 'glyph_shared',
          data: {
            giverId: anima.id,
            receiverId: target.id,
            glyphId: result.glyphShared.id,
            glyphMeaning: result.glyphShared.meaning,
          },
        })
      }

      return {
        anima: result.anima,
        updatedOthers: [result.target],
        events,
        bondFormed: result.bondFormed,
        glyphShared: result.glyphShared,
      }
    }

    case 'create': {
      // ORA CREA GLIFI VERI!
      const createResult = executeCreate(anima, tick)
      return {
        anima: createResult.anima,
        glyphCreated: createResult.glyph,
      }
    }

    case 'flee': {
      const threat = allAnimae.find(a => a.id === action.fromId)
      if (!threat) return { anima }

      // Muovi via dalla minaccia
      const dx = anima.position.x - threat.position.x
      const dy = anima.position.y - threat.position.y
      const len = Math.sqrt(dx * dx + dy * dy) || 1
      return {
        anima: executeMove(anima, { x: (dx / len) * 2, y: (dy / len) * 2 }, tick),
      }
    }

    default:
      return { anima }
  }
}

// ============================================================================
// BIRTHS
// ============================================================================

function handleBirths(
  animae: AnimaType[],
  tick: number,
  time: WorldTime,
  scarcityModifier: number = 1
): { animae: AnimaType[]; births: AnimaType[] } {
  const births: AnimaType[] = []
  const updatedAnimae = [...animae]

  // Hard cap check
  if (animae.length >= WORLD.MAX_POPULATION) {
    return { animae: updatedAnimae, births }
  }

  // Soft cap riduce probabilità
  const softCapModifier = animae.length >= WORLD.SOFT_CAP_POPULATION
    ? 0.3
    : 1.0

  // Stagione modifica probabilità
  const seasonModifier = SEASONS[time.season].birthModifier

  // La scarsità riduce ulteriormente le nascite
  const scarcityBirthModifier = scarcityModifier

  for (let i = 0; i < animae.length; i++) {
    const anima = animae[i]

    // Condizioni per riproduzione
    if (anima.energy < BIRTH.MIN_PARENT_ENERGY) continue
    if (anima.age < 100) continue // Troppo giovane (100 ticks = ~5 min)
    if (anima.transcendedAtTick !== null) continue

    // Probabilità base
    const zone = getZoneAt(anima.position)
    const zoneModifier = ZONES[zone].modifiers.birthChance

    // === SELEZIONE NATURALE: fitness alto = più probabilità di riprodursi ===
    const fitness = anima.fitness?.total ?? 0.5
    // Fitness modifica probabilità: 0.2 fitness → 0.5x, 0.5 fitness → 1x, 0.8 fitness → 1.6x
    const fitnessModifier = 0.4 + fitness * 1.2

    const birthChance = BIRTH.BASE_BIRTH_CHANCE * softCapModifier * seasonModifier * zoneModifier * scarcityBirthModifier * fitnessModifier

    if (randomChance(birthChance)) {
      // Cerca partner nelle vicinanze (opzionale)
      const nearby = findNearbyAnimae(anima, animae)
      const partner = nearby.find(n =>
        n.energy >= BIRTH.MIN_PARENT_ENERGY &&
        n.relationships.some(r => r.targetId === anima.id)
      )

      // Crea figlio
      const child = createChildAnima(anima, tick, partner)
      births.push(child)

      // Trasferisci energia al figlio e incrementa offspringCount
      updatedAnimae[i] = {
        ...anima,
        energy: anima.energy - BIRTH.ENERGY_TRANSFER,
        offspringCount: (anima.offspringCount || 0) + 1, // INCREMENTA OFFSPRING COUNT
        memories: [
          ...anima.memories,
          {
            id: generateId(),
            tick,
            type: 'birth' as const,
            data: { childId: child.id, childName: child.name },
            intensity: 0.9,
          },
        ],
      }

      // Aggiorna partner se esiste (anche il partner ha generato un figlio!)
      if (partner) {
        const partnerIdx = updatedAnimae.findIndex(a => a.id === partner.id)
        if (partnerIdx >= 0) {
          updatedAnimae[partnerIdx] = {
            ...partner,
            energy: partner.energy - BIRTH.ENERGY_TRANSFER * 0.5,
            offspringCount: (partner.offspringCount || 0) + 1, // INCREMENTA anche partner
          }
        }
      }

      // Limita nascite per tick
      if (births.length >= 3) break
    }
  }

  return { animae: [...updatedAnimae, ...births], births }
}

// ============================================================================
// SOFT RESET
// ============================================================================

function performSoftReset(tick: number): AnimaType[] {
  // Reintroduce alcune Animae base per evitare estinzione
  const count = Math.floor(WORLD.INITIAL_POPULATION / 2)
  const newAnimae: AnimaType[] = []

  for (let i = 0; i < count; i++) {
    const anima = createPrimordialAnima(tick)
    // Marca come "rinascita" nei ricordi
    anima.memories[0] = {
      ...anima.memories[0],
      data: { ...anima.memories[0].data, rebirth: true },
    }
    newAnimae.push(anima)
  }

  return newAnimae
}

// ============================================================================
// STATISTICS
// ============================================================================

function calculateStats(
  animae: AnimaType[],
  availableEnergy: number,
  prevStats: WorldStats,
  newTranscendences: number,
  newBirths: number
): WorldStats {
  const living = animae.filter(a => a.transcendedAtTick === null)

  if (living.length === 0) {
    return {
      population: 0,
      totalBirths: prevStats.totalBirths + newBirths,
      totalTranscendences: prevStats.totalTranscendences + newTranscendences,
      maxGeneration: prevStats.maxGeneration,
      averageEnergy: 0,
      averageAge: 0,
      density: 0,
      availableEnergy,
    }
  }

  const totalEnergy = living.reduce((sum, a) => sum + a.energy, 0)
  const totalAge = living.reduce((sum, a) => sum + a.age, 0)
  const maxGen = Math.max(...living.map(a => a.generation))

  // Calcola densità (Animae per unità di area)
  const area = WORLD.WIDTH * WORLD.HEIGHT
  const density = living.length / area

  return {
    population: living.length,
    totalBirths: prevStats.totalBirths + newBirths,
    totalTranscendences: prevStats.totalTranscendences + newTranscendences,
    maxGeneration: maxGen,
    averageEnergy: totalEnergy / living.length,
    averageAge: totalAge / living.length,
    density,
    availableEnergy,
  }
}

// ============================================================================
// USER ACTIONS
// ============================================================================

/**
 * Processa un'azione utente.
 * Le azioni utente influenzano il mondo ma sono anonime.
 */
export function processUserAction(
  world: WorldType,
  action: UserAction
): { world: WorldType; event: WorldEvent } {
  const tick = world.time.tick

  switch (action.type) {
    case 'gift_energy': {
      // Dona energia a una zona
      const amount = Math.min(action.amount, USER_ACTIONS.MAX_GIFT_ENERGY)
      const zone = action.zone

      // Trova Animae nella zona e distribuisci energia
      const inZone = world.animae.filter(a =>
        getZoneAt(a.position) === zone && a.transcendedAtTick === null
      )

      if (inZone.length === 0) {
        return {
          world,
          event: createEvent(tick, 'user_gift', { zone, amount: 0, affected: 0 }),
        }
      }

      const perAnima = amount / inZone.length
      const updatedAnimae = world.animae.map(a => {
        if (getZoneAt(a.position) === zone && a.transcendedAtTick === null) {
          return addMemory(
            { ...a, energy: Math.min(100, a.energy + perAnima) },
            tick,
            'received_gift',
            { amount: perAnima },
            0.5
          )
        }
        return a
      })

      return {
        world: { ...world, animae: updatedAnimae },
        event: createEvent(tick, 'user_gift', { zone, amount, affected: inZone.length }),
      }
    }

    case 'send_stimulus': {
      // Invia uno stimolo (pattern) al mondo
      // Le Animae creative potrebbero "notarlo"
      const creative = world.animae.filter(a =>
        a.personality.creativity > 0.6 && a.transcendedAtTick === null
      )

      const updatedAnimae = world.animae.map(a => {
        if (a.personality.creativity > 0.6 && a.transcendedAtTick === null) {
          return addMemory(a, tick, 'discovery', { stimulus: action.pattern }, 0.4)
        }
        return a
      })

      return {
        world: { ...world, animae: updatedAnimae },
        event: createEvent(tick, 'user_stimulus', { pattern: action.pattern, noticed: creative.length }),
      }
    }

    case 'spawn_anima': {
      // Spawn una nuova Anima con tratti specificati
      if (world.animae.length >= WORLD.MAX_POPULATION) {
        return {
          world,
          event: createEvent(tick, 'user_spawn', { success: false, reason: 'max_population' }),
        }
      }

      const newAnima = createPrimordialAnima(tick)
      // Applica tratti custom
      if (action.traits) {
        newAnima.personality = {
          ...newAnima.personality,
          ...action.traits,
        }
      }

      return {
        world: { ...world, animae: [...world.animae, newAnima] },
        event: createEvent(tick, 'user_spawn', { success: true, animaId: newAnima.id, name: newAnima.name }),
      }
    }

    case 'observe': {
      // L'osservazione ha un effetto sottile
      const anima = world.animae.find(a => a.id === action.animaId)
      if (!anima || anima.transcendedAtTick !== null) {
        return { world, event: createEvent(tick, 'tick', { observed: null }) }
      }

      // Piccolo boost a chi viene osservato
      const updatedAnimae = world.animae.map(a => {
        if (a.id === action.animaId) {
          return {
            ...a,
            energy: Math.min(100, a.energy + USER_ACTIONS.OBSERVATION_EFFECT),
          }
        }
        return a
      })

      return {
        world: { ...world, animae: updatedAnimae },
        event: createEvent(tick, 'tick', { observed: action.animaId }),
      }
    }

    default:
      return { world, event: createEvent(tick, 'tick', {}) }
  }
}

// ============================================================================
// SCARSITÀ E AGING
// ============================================================================

/**
 * Aging con modificatore di scarsità.
 * Quando ci sono troppe Animae, l'energia si consuma più velocemente.
 */
function ageAnimaWithScarcity(
  anima: AnimaType,
  tick: number,
  zone: ZoneType,
  scarcityModifier: number
): AnimaType {
  const zoneModifier = ZONES[zone].modifiers.energyDrain
  // La scarsità aumenta il consumo energia (scarsityModifier basso = più consumo)
  const scarcityDrain = 1 + (1 - scarcityModifier) * 0.5
  const energyDrain = ANIMA.BASE_ENERGY_DRAIN * zoneModifier * scarcityDrain

  const newEnergy = Math.max(0, anima.energy - energyDrain)
  const newAge = anima.age + 1

  // Crescita
  const newSize = Math.min(
    ANIMA.MAX_SIZE,
    anima.size + ANIMA.SIZE_GROWTH_RATE
  )

  return {
    ...anima,
    energy: newEnergy,
    age: newAge,
    size: newSize,
  }
}

// ============================================================================
// ESPANSIONE - Isole emergenti
// ============================================================================

const ISLAND_NAMES = [
  'Terra Secunda', 'Isola dei Sogni', 'Arcipelago Luminoso',
  'Terra Nova', 'Isola dell\'Aurora', 'Terra Profonda',
  'Isola Cristallina', 'Terra Ancestrale', 'Isola Errante',
]

/**
 * Controlla se il mondo deve espandersi con una nuova isola.
 * Una nuova isola emerge quando:
 * - La densità supera MAX_DENSITY
 * - Non abbiamo raggiunto MAX_ISLANDS
 * - È passato abbastanza tempo dall'ultima espansione
 */
function checkExpansion(
  animae: AnimaType[],
  islands: Island[],
  tick: number
): { newIsland: Island | null } {
  // Non espandere oltre il limite
  if (islands.length >= WORLD.MAX_ISLANDS) {
    return { newIsland: null }
  }

  // Calcola l'area totale attuale
  const totalArea = islands.reduce((sum, island) => sum + island.width * island.height, 0)
  const livingCount = animae.filter(a => a.transcendedAtTick === null).length

  // Calcola densità
  const density = livingCount / totalArea

  // Se densità troppo alta, crea nuova isola
  if (density > WORLD.MAX_DENSITY) {
    // Evita espansioni troppo ravvicinate (almeno 1000 ticks dall'ultima)
    const lastIsland = islands[islands.length - 1]
    if (tick - lastIsland.createdAtTick < 1000) {
      return { newIsland: null }
    }

    // Crea nuova isola
    const newIsland = createNewIsland(islands, tick)
    return { newIsland }
  }

  return { newIsland: null }
}

/**
 * Crea una nuova isola connessa tramite ponte.
 */
function createNewIsland(existingIslands: Island[], tick: number): Island {
  const parentIsland = existingIslands[existingIslands.length - 1]

  // Dimensioni casuali entro i limiti
  const width = randomInt(WORLD.ISLAND_MIN_SIZE, WORLD.ISLAND_MAX_SIZE)
  const height = randomInt(WORLD.ISLAND_MIN_SIZE, WORLD.ISLAND_MAX_SIZE)

  // Posiziona la nuova isola a destra della precedente
  const position = {
    x: parentIsland.position.x + parentIsland.width + WORLD.BRIDGE_LENGTH,
    y: parentIsland.position.y + Math.floor((parentIsland.height - height) / 2),
  }

  // Crea il ponte
  const bridge = {
    fromX: parentIsland.position.x + parentIsland.width,
    fromY: parentIsland.position.y + Math.floor(parentIsland.height / 2),
    toX: position.x,
    toY: position.y + Math.floor(height / 2),
    width: WORLD.BRIDGE_WIDTH,
  }

  const islandIndex = existingIslands.length
  const name = ISLAND_NAMES[islandIndex - 1] || `Isola ${islandIndex}`

  return {
    id: generateId(),
    name,
    position,
    width,
    height,
    createdAtTick: tick,
    parentIslandId: parentIsland.id,
    bridge,
  }
}

/**
 * Aggiorna i bounds del mondo dopo l'aggiunta di un'isola.
 */
function updateBounds(islands: Island[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const island of islands) {
    minX = Math.min(minX, island.position.x)
    minY = Math.min(minY, island.position.y)
    maxX = Math.max(maxX, island.position.x + island.width)
    maxY = Math.max(maxY, island.position.y + island.height)

    // Considera anche il ponte
    if (island.bridge) {
      minX = Math.min(minX, island.bridge.fromX)
      maxX = Math.max(maxX, island.bridge.toX)
    }
  }

  return { minX, minY, maxX, maxY }
}

// ============================================================================
// HELPERS
// ============================================================================

function createEvent(tick: number, type: EventType, data: Record<string, unknown>): WorldEvent {
  return {
    id: generateId(),
    tick,
    type,
    data,
    timestamp: Date.now(),
  }
}

// ============================================================================
// SERIALIZATION
// ============================================================================

/** Serializza il mondo per persistenza */
export function serializeWorld(world: WorldType): string {
  return JSON.stringify(world)
}

/** Deserializza il mondo con migrazione per mondi vecchi */
export function deserializeWorld(json: string): WorldType {
  const world = JSON.parse(json) as WorldType

  // Migrazione: aggiungi risorse se mancanti (mondi pre-ecosistema)
  if (!world.resources || world.resources.length === 0) {
    console.log('[VAEL] Migration: generating resources for old world...')
    world.resources = generateInitialResources(world.bounds, world.time.tick)
  }

  // Migrazione: aggiungi wastes se mancanti
  if (!world.wastes) {
    world.wastes = []
  }

  // Migrazione: aggiungi weather se mancanti
  if (!world.weather) {
    world.weather = []
  }

  return world
}

/** Crea uno snapshot leggero per il frontend */
export function createWorldSnapshot(world: WorldType): {
  time: WorldTime
  stats: WorldStats
  islands: Island[]
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  resources: {
    id: string
    type: string
    position: { x: number; y: number }
    depth: number
    quantity: number
    maxQuantity: number
    visual: {
      hue: number
      saturation: number
      lightness: number
      shape: string
      glowing: boolean
      glowIntensity: number
      pulseRate: number
      scale: number
    }
  }[]
  weather: {
    id: string
    type: string
    position: { x: number; y: number }
    radius: number
    intensity: number
  }[]
  animae: {
    id: string
    name: string
    position: { x: number; y: number }
    depth: number
    energy: number
    size: number
    hue: number
    state: string
    emotion: string
    generation: number
    age: number
    morphology?: Morphology
    body?: {
      appendages: {
        type: string
        category: string
        development: number
        position: number
        size: number
        hueShift: number
        symmetric: boolean
        count: number
      }[]
    }
    voice?: {
      baseFrequency: number
      harmonics: [number, number][]
      frequencyModulation: number
      amplitudeModulation: number
      attackSpeed: number
      decaySpeed: number
      roughness: number
      warmth: number
    }
  }[]
} {
  return {
    time: world.time,
    stats: world.stats,
    islands: world.islands,
    bounds: world.bounds,
    resources: (world.resources || []).map(r => ({
      id: r.id,
      type: r.type,
      position: r.position,
      depth: r.depth,
      quantity: r.quantity,
      maxQuantity: r.maxQuantity,
      visual: r.visual,
    })),
    weather: (world.weather || []).map(w => ({
      id: w.id,
      type: w.type,
      position: w.position,
      radius: w.radius,
      intensity: w.intensity,
    })),
    animae: world.animae
      .filter(a => a.transcendedAtTick === null)
      .map(a => ({
        id: a.id,
        name: a.name,
        position: a.position,
        depth: a.physics?.depth ?? 0,
        energy: a.energy,
        size: a.size,
        hue: a.hue,
        state: a.state,
        emotion: a.emotion,
        generation: a.generation,
        age: a.age,
        morphology: a.morphology,
        body: a.body ? {
          appendages: a.body.appendages.map(app => ({
            type: app.type,
            category: app.category,
            development: app.development,
            position: app.position,
            size: app.size,
            hueShift: app.hueShift,
            symmetric: app.symmetric,
            count: app.count,
          })),
        } : undefined,
        voice: a.voice,
      })),
  }
}
