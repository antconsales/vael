/**
 * VAEL - Subscriber Animae System
 *
 * Le subscription creano Animae speciali che portano il nome del subscriber.
 * - Tier 1: Anima base potenziata
 * - Tier 2: Anima con abilità speciali
 * - Tier 3: Anima leggendaria con poteri unici
 *
 * La vita dell'Anima corrisponde alla durata della subscription.
 */

import type {
  Anima,
  Personality,
  NEATGenome,
  Morphology,
  Voice,
} from '../types'
import { ANIMA, BIRTH, EVOLUTION } from '../engine/constants'
import { generateId, randomBetween, randomChance } from '../engine/utils'
import { createMinimalGenome, mutateStructure, mutateWeights } from '../engine/NEATEvolution'
import { generatePrimordialBody, generatePhysicsState } from '../engine/Body'
import { createPrimordialVoice, mutateVoice } from '../engine/VoiceEvolution'
import { initializeSoulForAnima } from '../engine/SoulSystems'

// ============================================================================
// TIPI E COSTANTI
// ============================================================================

export type SubscriptionTier = 1 | 2 | 3
export type SubscriptionPlatform = 'twitch' | 'youtube' | 'patreon' | 'other'

export interface SubscriberInfo {
  platform: SubscriptionPlatform
  username: string
  displayName: string
  tier: SubscriptionTier
  avatarUrl?: string
  startedAt: number           // Timestamp inizio sub
  expiresAt: number           // Timestamp scadenza
  monthsSubscribed: number    // Mesi consecutivi
  totalMonthsEver: number     // Totale mesi (anche non consecutivi)
  isGifted: boolean
  giftedBy?: string
  giftedByDisplayName?: string
}

export interface TierBonus {
  // Stats base
  neuralBonus: number         // Moltiplicatore neuroni iniziali
  energyMultiplier: number    // Moltiplicatore energia
  energyDrainReduction: number // Riduzione consumo energia
  lifespanType: 'subscription' | 'extended' | 'eternal'

  // Visual
  auraColor: string
  auraIntensity: number
  crown: boolean
  nameplate: boolean
  trail: boolean

  // Abilità
  specialAbilities: SubscriberAbility[]

  // Bonus vari
  extraMemorySlots: number
  extraBondSlots: number
  canNameOffspring: boolean
  canInspireOthers: boolean
  veteranBonusEnabled: boolean
}

export type SubscriberAbility =
  | 'inspire_nearby'      // Boosta Animae vicine
  | 'faster_bonds'        // Forma legami più velocemente
  | 'prophecy'            // Può "vedere" pattern futuri
  | 'leadership'          // Altre Animae lo seguono
  | 'resilience'          // Sopravvive più facilmente
  | 'wisdom'              // Bonus cognitivo
  | 'creator_link'        // Comunicazione diretta col Creatore
  | 'legacy_boost'        // I figli ereditano bonus

export interface SubscriberAnima extends Anima {
  isSubscriber: true
  subscriberInfo: SubscriberInfo
  tierBonuses: TierBonus
  subscriberVisual: {
    aura: boolean
    auraColor: string
    auraIntensity: number
    crown: boolean
    nameplate: boolean
    trail: boolean
    specialEffects: string[]
  }
  veteranStatus?: {
    isVeteran: boolean
    veteranTier: 'bronze' | 'silver' | 'gold' | 'legendary'
    monthsRequired: number
  }
}

// ============================================================================
// CONFIGURAZIONE TIER
// ============================================================================

export const TIER_BONUSES: Record<SubscriptionTier, TierBonus> = {
  1: {
    // Tier 1 - Base ($4.99)
    neuralBonus: 1.3,           // +30% neuroni
    energyMultiplier: 1.15,     // +15% energia
    energyDrainReduction: 0.1,  // -10% consumo
    lifespanType: 'subscription',

    auraColor: '#cd7f32',       // Bronze
    auraIntensity: 0.4,
    crown: false,
    nameplate: true,
    trail: false,

    specialAbilities: ['resilience'],
    extraMemorySlots: 3,
    extraBondSlots: 2,
    canNameOffspring: false,
    canInspireOthers: false,
    veteranBonusEnabled: true,
  },

  2: {
    // Tier 2 - Mid ($9.99)
    neuralBonus: 1.6,           // +60% neuroni
    energyMultiplier: 1.30,     // +30% energia
    energyDrainReduction: 0.2,  // -20% consumo
    lifespanType: 'subscription',

    auraColor: '#c0c0c0',       // Silver
    auraIntensity: 0.6,
    crown: false,
    nameplate: true,
    trail: true,

    specialAbilities: ['resilience', 'faster_bonds', 'wisdom'],
    extraMemorySlots: 7,
    extraBondSlots: 4,
    canNameOffspring: false,
    canInspireOthers: true,
    veteranBonusEnabled: true,
  },

  3: {
    // Tier 3 - Premium ($24.99)
    neuralBonus: 2.0,           // +100% neuroni (doppi)
    energyMultiplier: 1.50,     // +50% energia
    energyDrainReduction: 0.3,  // -30% consumo
    lifespanType: 'subscription',

    auraColor: '#ffd700',       // Gold
    auraIntensity: 0.9,
    crown: true,
    nameplate: true,
    trail: true,

    specialAbilities: [
      'inspire_nearby',
      'faster_bonds',
      'prophecy',
      'leadership',
      'resilience',
      'wisdom',
      'creator_link',
      'legacy_boost',
    ],
    extraMemorySlots: 15,
    extraBondSlots: 8,
    canNameOffspring: true,
    canInspireOthers: true,
    veteranBonusEnabled: true,
  },
}

// Bonus veterano basato su mesi
export const VETERAN_TIERS = {
  bronze: { months: 3, bonus: { neuralBonus: 1.1, energyBonus: 1.05 } },
  silver: { months: 6, bonus: { neuralBonus: 1.2, energyBonus: 1.10 } },
  gold: { months: 12, bonus: { neuralBonus: 1.3, energyBonus: 1.15 } },
  legendary: { months: 24, bonus: { neuralBonus: 1.5, energyBonus: 1.25 } },
}

// ============================================================================
// STATE MANAGEMENT
// ============================================================================

interface SubscriberState {
  activeSubscribers: Map<string, SubscriberAnima>  // username → Anima
  expiredSubscribers: Map<string, {
    anima: SubscriberAnima
    expiredAt: number
    transcendedAtTick?: number
  }>
  stats: {
    totalCreated: number
    totalTranscended: number
    currentActive: number
    tier1Count: number
    tier2Count: number
    tier3Count: number
    longestSubscription: number
  }
}

let state: SubscriberState | null = null

function getState(): SubscriberState {
  if (!state) {
    state = {
      activeSubscribers: new Map(),
      expiredSubscribers: new Map(),
      stats: {
        totalCreated: 0,
        totalTranscended: 0,
        currentActive: 0,
        tier1Count: 0,
        tier2Count: 0,
        tier3Count: 0,
        longestSubscription: 0,
      },
    }
  }
  return state
}

// ============================================================================
// CREAZIONE SUBSCRIBER ANIMA
// ============================================================================

/**
 * Crea una nuova Anima Subscriber.
 */
export function createSubscriberAnima(
  subscriberInfo: SubscriberInfo,
  tick: number,
  spawnPosition?: { x: number; y: number }
): SubscriberAnima {
  const s = getState()
  const tier = subscriberInfo.tier
  const bonuses = TIER_BONUSES[tier]

  // Genera ID unico
  const id = `sub_${subscriberInfo.platform}_${subscriberInfo.username}_${generateId().slice(0, 6)}`

  // Posizione spawn speciale (centro o punto divino)
  const position = spawnPosition ? {
    x: spawnPosition.x,
    y: spawnPosition.y,
    z: 0,  // Start at surface level
  } : {
    x: 40 + randomBetween(-5, 5),  // Centro mondo
    y: 30 + randomBetween(-5, 5),
    z: 0,  // Start at surface level
  }

  // Personalità basata su tier (più carismatica)
  const personality: Personality = {
    curiosity: randomBetween(0.5, 0.9),
    sociality: randomBetween(0.6, 0.95),
    creativity: randomBetween(0.5, 0.85),
    courage: randomBetween(0.6, 0.9),  // Subscriber sono coraggiosi
  }

  // Genome potenziato
  let genome = createMinimalGenome()

  // Applica bonus neuroni tramite mutazioni
  const extraMutations = Math.floor((bonuses.neuralBonus - 1) * 10)
  for (let i = 0; i < extraMutations; i++) {
    genome = mutateStructure(genome)
    genome = mutateWeights(genome)  // Usa config di default
  }

  // Energia iniziale potenziata
  const baseEnergy = ANIMA.INITIAL_ENERGY * bonuses.energyMultiplier

  // Colore basato su avatar o random
  const hue = hashStringToHue(subscriberInfo.username)

  // Dimensione iniziale leggermente maggiore
  const size = ANIMA.INITIAL_SIZE * (1 + (tier - 1) * 0.15)

  // Morfologia speciale per subscriber
  const morphology: Morphology = {
    shapeType: 'emergent',
    vertices: tier === 3 ? 8 : tier === 2 ? 6 : 5,
    irregularity: 0.2 + tier * 0.1,
    pulseIntensity: 0.5 + tier * 0.15,
    rotationOffset: Math.random() * Math.PI * 2,
    glowRadius: 1.0 + tier * 0.3,
    coreOpacity: 0.7 + tier * 0.1,
    colorShift: tier * 15,
    fluidity: 0.4 + tier * 0.1,
    asymmetry: 0.1,
    fractalDepth: 0.3 + tier * 0.15,
  }

  // Body generato con appendici bonus per tier alti
  const body = generatePrimordialBody(tick)
  // Tier alti hanno appendici extra già dal body generato

  // Voce speciale
  const voice = createPrimordialVoice(personality, hue)
  // Muta leggermente la voce per subscriber
  const mutatedVoice = mutateVoice(voice, 0.1 + tier * 0.1)

  // Calcola veteran status
  const veteranStatus = calculateVeteranStatus(subscriberInfo.monthsSubscribed)

  // Costruisci Anima
  const anima: SubscriberAnima = {
    id,
    name: subscriberInfo.displayName,
    isSubscriber: true,
    subscriberInfo,
    tierBonuses: bonuses,

    position,
    energy: Math.min(ANIMA.MAX_ENERGY, baseEnergy),
    size,
    hue,
    generation: 0,  // Subscriber sono gen 0 speciale
    age: 0,

    personality,
    neatGenome: genome,

    morphology,
    body,
    voice: mutatedVoice,

    // Stato
    state: 'awake',
    emotion: 'joyful',
    transcendedAtTick: null,
    transcendenceCause: null,

    // Memoria potenziata
    memories: [{
      id: generateId(),
      tick,
      type: 'discovery',  // Usa tipo valido
      data: {
        subscriber: true,
        platform: subscriberInfo.platform,
        tier: tier,
        giftedBy: subscriberInfo.giftedBy,
      },
      intensity: 1.0,
    }],

    // Relazioni
    relationships: [],
    lineage: [],
    offspringCount: 0,

    // Vocabolario
    vocabulary: {
      known: [],
      created: [],
      lastUsedGlyphId: null,
      lastExchangeTick: 0,
    },

    // Metabolismo
    metabolism: {
      lastAte: 0,
      hunger: 0,
      digesting: null,
      digestionProgress: 0,
      wasteAccumulated: 0,
      preferredFood: ['dreamEssence', 'crystalEnergy', 'organic'],
    },

    // Fisica
    physics: generatePhysicsState(body, size, baseEnergy, 'shallows'),

    // Bioma corrente
    currentBiome: 'shallows',

    // Inventario
    inventory: {
      resources: [],
      capacity: 5 + tier * 3,
    },

    // Subscriber visual
    subscriberVisual: {
      aura: true,
      auraColor: bonuses.auraColor,
      auraIntensity: bonuses.auraIntensity,
      crown: bonuses.crown,
      nameplate: bonuses.nameplate,
      trail: bonuses.trail,
      specialEffects: tier === 3 ? ['divine_glow', 'particles'] : tier === 2 ? ['glow'] : [],
    },

    veteranStatus,

    // NEAT state
    emergentState: {
      internalState: [0, 0, 0] as [number, number, number],
      memory: [0, 0] as [number, number],
      signals: [0, 0, 0, 0] as [number, number, number, number],
      lastActionSuccess: false,
      lastReward: 0,
    },

    // Brain semplice per il sistema legacy
    brain: {
      actionWeights: {
        move: 0.5,
        rest: 0.5,
        explore: 0.6,
        socialize: 0.7,
        create: 0.6,
        flee: 0.3,
      },
      optimism: 0.6 + tier * 0.1,
      learningRate: 0.1,
    },

    // Sound vocabulary
    soundVocabulary: {
      knownPhonemes: [],
      knownWords: [],
      createdWordIds: [],
      lastEmission: null,
      lastReceived: null,
      totalEmissions: 0,
    },

    // Tick nascita e ultimo azione
    bornAtTick: tick,
    lastActionTick: tick,

    // Fitness
    fitness: {
      total: 0.7,
      components: {
        survival: 1.0,
        energyEfficiency: 0.7,
        socialSuccess: 0.5,
        reproductiveSuccess: 0,
        culturalContribution: 0,
        environmentalAdaptation: 0.6,
      },
      lastCalculatedTick: tick,
      history: [0.7],
    },
  }

  // Inizializza soul systems
  initializeSoulForAnima(anima, tick)

  // Aggiorna state
  s.activeSubscribers.set(subscriberInfo.username, anima)
  s.stats.totalCreated++
  s.stats.currentActive++
  s.stats[`tier${tier}Count` as keyof typeof s.stats]++

  console.log(`[SubscriberAnimae] Created ${tier === 3 ? 'LEGENDARY' : tier === 2 ? 'Enhanced' : 'Standard'} Anima for ${subscriberInfo.displayName} (${subscriberInfo.platform}, Tier ${tier})`)

  return anima
}

/**
 * Calcola veteran status basato su mesi.
 */
function calculateVeteranStatus(months: number): SubscriberAnima['veteranStatus'] {
  if (months >= VETERAN_TIERS.legendary.months) {
    return { isVeteran: true, veteranTier: 'legendary', monthsRequired: VETERAN_TIERS.legendary.months }
  }
  if (months >= VETERAN_TIERS.gold.months) {
    return { isVeteran: true, veteranTier: 'gold', monthsRequired: VETERAN_TIERS.gold.months }
  }
  if (months >= VETERAN_TIERS.silver.months) {
    return { isVeteran: true, veteranTier: 'silver', monthsRequired: VETERAN_TIERS.silver.months }
  }
  if (months >= VETERAN_TIERS.bronze.months) {
    return { isVeteran: true, veteranTier: 'bronze', monthsRequired: VETERAN_TIERS.bronze.months }
  }
  return undefined
}

/**
 * Hash username to hue for consistent color.
 */
function hashStringToHue(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash)
  }
  return Math.abs(hash) % 360
}

// ============================================================================
// LIFECYCLE
// ============================================================================

/**
 * Chiamato quando una subscription scade.
 */
export function onSubscriptionExpired(
  username: string,
  tick: number
): { anima: SubscriberAnima | null; shouldTranscend: boolean } {
  const s = getState()
  const anima = s.activeSubscribers.get(username)

  if (!anima) {
    return { anima: null, shouldTranscend: false }
  }

  console.log(`[SubscriberAnimae] Subscription expired for ${anima.name}`)

  // Rimuovi da attivi
  s.activeSubscribers.delete(username)
  s.stats.currentActive--
  s.stats[`tier${anima.subscriberInfo.tier}Count` as keyof typeof s.stats]--

  // Aggiungi a expired
  s.expiredSubscribers.set(username, {
    anima,
    expiredAt: Date.now(),
  })

  // L'Anima trascende gracefully
  return { anima, shouldTranscend: true }
}

/**
 * Chiamato quando una subscription viene rinnovata.
 */
export function onSubscriptionRenewed(
  username: string,
  newExpiresAt: number,
  newMonths: number,
  tick: number
): SubscriberAnima | null {
  const s = getState()
  const anima = s.activeSubscribers.get(username)

  if (!anima) {
    // Potrebbe essere stata expired, prova a recuperarla
    const expired = s.expiredSubscribers.get(username)
    if (expired && !expired.transcendedAtTick) {
      // Resuscita!
      const resurrected = expired.anima
      resurrected.subscriberInfo.expiresAt = newExpiresAt
      resurrected.subscriberInfo.monthsSubscribed = newMonths
      resurrected.energy = Math.min(ANIMA.MAX_ENERGY, resurrected.energy + 30)

      s.activeSubscribers.set(username, resurrected)
      s.expiredSubscribers.delete(username)
      s.stats.currentActive++
      s.stats[`tier${resurrected.subscriberInfo.tier}Count` as keyof typeof s.stats]++

      console.log(`[SubscriberAnimae] ${username} resurrected!`)
      return resurrected
    }
    return null
  }

  // Aggiorna info
  anima.subscriberInfo.expiresAt = newExpiresAt
  anima.subscriberInfo.monthsSubscribed = newMonths

  // Bonus energia per rinnovo
  anima.energy = Math.min(ANIMA.MAX_ENERGY, anima.energy + 20)

  // Aggiorna veteran status
  anima.veteranStatus = calculateVeteranStatus(newMonths)

  // Se raggiunge veteran tier, celebra
  if (anima.veteranStatus?.isVeteran) {
    anima.subscriberVisual.auraIntensity = Math.min(1, anima.subscriberVisual.auraIntensity + 0.1)

    // Veterani gold+ ottengono corona anche se non tier 3
    if (anima.veteranStatus.veteranTier === 'gold' || anima.veteranStatus.veteranTier === 'legendary') {
      anima.subscriberVisual.crown = true
    }
  }

  console.log(`[SubscriberAnimae] ${username} renewed! Now ${newMonths} months`)

  return anima
}

/**
 * Aggiorna upgrade di tier (es. da tier 1 a tier 2).
 */
export function onSubscriptionUpgraded(
  username: string,
  newTier: SubscriptionTier,
  tick: number
): SubscriberAnima | null {
  const s = getState()
  const anima = s.activeSubscribers.get(username)

  if (!anima) return null

  const oldTier = anima.subscriberInfo.tier
  if (newTier <= oldTier) return anima  // Non è un upgrade

  console.log(`[SubscriberAnimae] ${username} upgraded from Tier ${oldTier} to Tier ${newTier}!`)

  // Aggiorna tier
  anima.subscriberInfo.tier = newTier
  anima.tierBonuses = TIER_BONUSES[newTier]

  // Applica nuovi bonus visual
  anima.subscriberVisual.auraColor = anima.tierBonuses.auraColor
  anima.subscriberVisual.auraIntensity = anima.tierBonuses.auraIntensity
  anima.subscriberVisual.crown = anima.tierBonuses.crown
  anima.subscriberVisual.trail = anima.tierBonuses.trail

  // Nota: Le appendici sono generate con il body iniziale.
  // Upgrade di tier danno bonus visivi e statistiche, non nuove appendici fisiche.
  // Le appendici speciali per tier alti sono già presenti nella visualizzazione.

  // Boost energia per upgrade
  anima.energy = Math.min(ANIMA.MAX_ENERGY, anima.energy + 40)

  // Aggiorna stats
  s.stats[`tier${oldTier}Count` as keyof typeof s.stats]--
  s.stats[`tier${newTier}Count` as keyof typeof s.stats]++

  return anima
}

// ============================================================================
// ABILITA' SPECIALI
// ============================================================================

/**
 * Processa abilità speciali dei subscriber.
 */
export function processSubscriberAbilities(
  subscriber: SubscriberAnima,
  nearbyAnimae: Anima[],
  tick: number
): {
  affectedAnimae: { id: string; effect: string; value: number }[]
  events: { type: string; data: Record<string, unknown> }[]
} {
  const affected: { id: string; effect: string; value: number }[] = []
  const events: { type: string; data: Record<string, unknown> }[] = []

  const abilities = subscriber.tierBonuses.specialAbilities

  // Inspire Nearby: Boosta energia Animae vicine
  if (abilities.includes('inspire_nearby') && tick % 20 === 0) {
    for (const nearby of nearbyAnimae.slice(0, 5)) {
      if (nearby.id === subscriber.id) continue
      if ('isSubscriber' in nearby && nearby.isSubscriber) continue  // Non inspira altri subscriber

      const inspirationBoost = 3 * subscriber.subscriberVisual.auraIntensity
      affected.push({ id: nearby.id, effect: 'inspiration', value: inspirationBoost })
    }
  }

  // Leadership: Animae vicine si muovono verso il subscriber
  if (abilities.includes('leadership') && tick % 10 === 0) {
    for (const nearby of nearbyAnimae.slice(0, 3)) {
      if (nearby.id === subscriber.id) continue
      affected.push({ id: nearby.id, effect: 'follow', value: 0.3 })
    }
  }

  // Wisdom: Boost cognitivo per chi è vicino
  if (abilities.includes('wisdom') && tick % 30 === 0) {
    for (const nearby of nearbyAnimae.slice(0, 5)) {
      if (nearby.id === subscriber.id) continue
      affected.push({ id: nearby.id, effect: 'cognitive_boost', value: 0.1 })
    }
  }

  // Prophecy: Genera insight casuali
  if (abilities.includes('prophecy') && randomChance(0.01)) {
    events.push({
      type: 'prophecy',
      data: {
        subscriberId: subscriber.id,
        subscriberName: subscriber.name,
        tick,
      },
    })
  }

  // Creator Link: Può inviare messaggi al creatore
  if (abilities.includes('creator_link') && randomChance(0.005)) {
    events.push({
      type: 'creator_message',
      data: {
        fromSubscriber: subscriber.name,
        tier: subscriber.subscriberInfo.tier,
        message: 'seeking_guidance',
        tick,
      },
    })
  }

  return { affectedAnimae: affected, events }
}

/**
 * Ottiene modificatori energia per subscriber.
 */
export function getSubscriberEnergyModifiers(anima: Anima): {
  drainReduction: number
  regenBonus: number
} {
  if (!('isSubscriber' in anima) || !anima.isSubscriber) {
    return { drainReduction: 0, regenBonus: 0 }
  }

  const subscriber = anima as SubscriberAnima
  let drainReduction = subscriber.tierBonuses.energyDrainReduction
  let regenBonus = 0

  // Veteran bonus
  if (subscriber.veteranStatus?.isVeteran) {
    const veteranBonus = VETERAN_TIERS[subscriber.veteranStatus.veteranTier].bonus
    drainReduction += 0.05
    regenBonus = (veteranBonus.energyBonus - 1) * 0.5
  }

  return { drainReduction, regenBonus }
}

// ============================================================================
// TRANSCENDENCE SPECIALE
// ============================================================================

/**
 * Gestisce la trascendenza di un subscriber.
 * I subscriber trascendono in modo speciale, lasciando una legacy maggiore.
 */
export function handleSubscriberTranscendence(
  subscriber: SubscriberAnima,
  tick: number
): {
  legacy: {
    name: string
    tier: SubscriptionTier
    monthsSubscribed: number
    achievements: string[]
    descendantsInfluenced: number
  }
  memorialMessage: string
} {
  const s = getState()

  // Aggiorna stats
  s.stats.totalTranscended++

  // Aggiorna longest subscription
  const subscriptionDuration = Date.now() - subscriber.subscriberInfo.startedAt
  const durationMonths = subscriptionDuration / (1000 * 60 * 60 * 24 * 30)
  if (durationMonths > s.stats.longestSubscription) {
    s.stats.longestSubscription = durationMonths
  }

  // Calcola achievements
  const achievements: string[] = []
  if (subscriber.offspringCount > 5) achievements.push('Prolific Parent')
  if (subscriber.relationships.length > 3) achievements.push('Social Butterfly')
  if (subscriber.age > 5000) achievements.push('Elder')
  if (subscriber.subscriberInfo.tier === 3) achievements.push('Champion')
  if (subscriber.veteranStatus?.veteranTier === 'legendary') achievements.push('Legendary Veteran')
  if (subscriber.vocabulary.created.length > 10) achievements.push('Linguist')

  // Conta discendenti influenzati (bonus legacy_boost)
  const descendantsInfluenced = subscriber.tierBonuses.specialAbilities.includes('legacy_boost')
    ? subscriber.offspringCount * 2
    : subscriber.offspringCount

  // Genera memorial message
  const memorialMessage = generateMemorialMessage(subscriber, achievements)

  // Segna come expired con trascendenza
  const expired = s.expiredSubscribers.get(subscriber.subscriberInfo.username)
  if (expired) {
    expired.transcendedAtTick = tick
  }

  console.log(`[SubscriberAnimae] ${subscriber.name} transcended. Legacy: ${achievements.join(', ')}`)

  return {
    legacy: {
      name: subscriber.name,
      tier: subscriber.subscriberInfo.tier,
      monthsSubscribed: subscriber.subscriberInfo.monthsSubscribed,
      achievements,
      descendantsInfluenced,
    },
    memorialMessage,
  }
}

function generateMemorialMessage(subscriber: SubscriberAnima, achievements: string[]): string {
  const tierName = subscriber.subscriberInfo.tier === 3 ? 'Legendary'
    : subscriber.subscriberInfo.tier === 2 ? 'Noble'
    : 'Faithful'

  const achievementStr = achievements.length > 0
    ? ` Known for: ${achievements.slice(0, 3).join(', ')}.`
    : ''

  return `${tierName} ${subscriber.name} ascends beyond our realm after ${subscriber.subscriberInfo.monthsSubscribed} months of patronage.${achievementStr} Their light remains in the hearts of ${subscriber.offspringCount} descendants.`
}

// ============================================================================
// GETTERS
// ============================================================================

export function getActiveSubscribers(): SubscriberAnima[] {
  return Array.from(getState().activeSubscribers.values())
}

export function getSubscriber(username: string): SubscriberAnima | null {
  return getState().activeSubscribers.get(username) || null
}

export function getSubscriberStats() {
  return getState().stats
}

export function isSubscriber(anima: Anima): anima is SubscriberAnima {
  return 'isSubscriber' in anima && anima.isSubscriber === true
}

/**
 * Verifica se username ha già un'Anima attiva.
 */
export function hasActiveAnima(username: string): boolean {
  return getState().activeSubscribers.has(username)
}

// ============================================================================
// TICK
// ============================================================================

/**
 * Processa tick per tutti i subscriber.
 */
export function tickSubscriberAnimae(
  tick: number,
  currentTimestamp: number
): {
  expired: SubscriberAnima[]
  warnings: { username: string; expiresIn: number }[]
} {
  const s = getState()
  const expired: SubscriberAnima[] = []
  const warnings: { username: string; expiresIn: number }[] = []

  for (const [username, anima] of s.activeSubscribers.entries()) {
    // Check scadenza
    if (currentTimestamp >= anima.subscriberInfo.expiresAt) {
      expired.push(anima)
      continue
    }

    // Warning se scade presto (24h)
    const expiresIn = anima.subscriberInfo.expiresAt - currentTimestamp
    if (expiresIn < 24 * 60 * 60 * 1000) {
      warnings.push({ username, expiresIn })
    }
  }

  return { expired, warnings }
}

// ============================================================================
// RESET
// ============================================================================

export function resetSubscriberState(): void {
  state = null
}
