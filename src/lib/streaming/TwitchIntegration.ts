/**
 * VAEL - Twitch Integration
 *
 * Integrazione con Twitch EventSub per:
 * - Subscriptions → Spawn Animae
 * - Bits/Cheers → Divine Powers
 * - Channel Points → Effetti minori
 * - Raids → Eventi speciali
 *
 * Usa @twurple/api e @twurple/eventsub-ws
 */

import type { Vector2D } from '../types'
import {
  createSubscriberAnima,
  onSubscriptionExpired,
  onSubscriptionRenewed,
  onSubscriptionUpgraded,
  type SubscriptionTier,
  type SubscriberInfo,
} from './SubscriberAnimae'
import {
  triggerDivinePower,
  getSuggestedPower,
  canTriggerPower,
  type DivinePowerType,
} from './DivinePowers'
import { generateId } from '../engine/utils'

// ============================================================================
// TIPI TWITCH
// ============================================================================

export interface TwitchConfig {
  clientId: string
  clientSecret: string
  accessToken: string
  refreshToken: string
  channelId: string
  channelName: string
}

export interface TwitchSubscriptionEvent {
  id: string
  eventType: 'subscribe' | 'resubscribe' | 'gift' | 'gift_received'
  userId: string
  userName: string
  userDisplayName: string
  tier: '1000' | '2000' | '3000'  // Twitch tiers
  isGift: boolean
  gifterId?: string
  gifterName?: string
  gifterDisplayName?: string
  cumulativeMonths: number
  streakMonths?: number
  message?: string
  timestamp: number
}

export interface TwitchCheerEvent {
  id: string
  userId: string
  userName: string
  userDisplayName: string
  bits: number
  message?: string
  isAnonymous: boolean
  timestamp: number
}

export interface TwitchChannelPointEvent {
  id: string
  eventType: 'redemption'
  rewardId: string
  rewardTitle: string
  rewardCost: number
  userId: string
  userName: string
  userDisplayName: string
  userInput?: string
  timestamp: number
}

export interface TwitchRaidEvent {
  id: string
  fromUserId: string
  fromUserName: string
  fromUserDisplayName: string
  viewers: number
  timestamp: number
}

// ============================================================================
// STATE
// ============================================================================

interface TwitchState {
  isConnected: boolean
  config: TwitchConfig | null
  eventQueue: TwitchEvent[]
  processedEvents: Set<string>
  stats: {
    totalSubs: number
    totalBits: number
    totalRaids: number
    totalRedemptions: number
    lastEventAt: number
  }
}

type TwitchEvent =
  | { type: 'subscription'; data: TwitchSubscriptionEvent }
  | { type: 'cheer'; data: TwitchCheerEvent }
  | { type: 'channel_point'; data: TwitchChannelPointEvent }
  | { type: 'raid'; data: TwitchRaidEvent }

let state: TwitchState = {
  isConnected: false,
  config: null,
  eventQueue: [],
  processedEvents: new Set(),
  stats: {
    totalSubs: 0,
    totalBits: 0,
    totalRaids: 0,
    totalRedemptions: 0,
    lastEventAt: 0,
  },
}

// ============================================================================
// MOCK TWITCH CLIENT (per development)
// In produzione, usa @twurple/api e @twurple/eventsub-ws
// ============================================================================

/**
 * Inizializza connessione Twitch.
 * In produzione questo userà Twurple.
 */
export async function initializeTwitch(config: TwitchConfig): Promise<boolean> {
  console.log('[Twitch] Initializing connection...')

  state.config = config
  state.isConnected = true

  console.log(`[Twitch] Connected to channel: ${config.channelName}`)

  return true
}

/**
 * Disconnetti da Twitch.
 */
export async function disconnectTwitch(): Promise<void> {
  state.isConnected = false
  state.config = null
  console.log('[Twitch] Disconnected')
}

// ============================================================================
// EVENT HANDLERS - Chiamati da EventSub
// ============================================================================

/**
 * Handler per subscription.
 */
export function handleSubscription(event: TwitchSubscriptionEvent): void {
  if (state.processedEvents.has(event.id)) return
  state.processedEvents.add(event.id)

  state.eventQueue.push({ type: 'subscription', data: event })
  state.stats.totalSubs++
  state.stats.lastEventAt = Date.now()

  console.log(`[Twitch] Subscription: ${event.userDisplayName} (Tier ${event.tier})`)
}

/**
 * Handler per cheer (bits).
 */
export function handleCheer(event: TwitchCheerEvent): void {
  if (state.processedEvents.has(event.id)) return
  state.processedEvents.add(event.id)

  state.eventQueue.push({ type: 'cheer', data: event })
  state.stats.totalBits += event.bits
  state.stats.lastEventAt = Date.now()

  console.log(`[Twitch] Cheer: ${event.userDisplayName} - ${event.bits} bits`)
}

/**
 * Handler per channel points.
 */
export function handleChannelPointRedemption(event: TwitchChannelPointEvent): void {
  if (state.processedEvents.has(event.id)) return
  state.processedEvents.add(event.id)

  state.eventQueue.push({ type: 'channel_point', data: event })
  state.stats.totalRedemptions++
  state.stats.lastEventAt = Date.now()

  console.log(`[Twitch] Channel Point: ${event.userDisplayName} redeemed ${event.rewardTitle}`)
}

/**
 * Handler per raid.
 */
export function handleRaid(event: TwitchRaidEvent): void {
  if (state.processedEvents.has(event.id)) return
  state.processedEvents.add(event.id)

  state.eventQueue.push({ type: 'raid', data: event })
  state.stats.totalRaids++
  state.stats.lastEventAt = Date.now()

  console.log(`[Twitch] Raid: ${event.fromUserDisplayName} with ${event.viewers} viewers`)
}

// ============================================================================
// PROCESSING - Converte eventi Twitch in azioni VAEL
// ============================================================================

/**
 * Processa tutti gli eventi in coda.
 */
export function processTwitchEvents(
  tick: number,
  worldBounds: { minX: number; minY: number; maxX: number; maxY: number },
  getRandomPosition: () => Vector2D
): ProcessedTwitchEvents {
  const results: ProcessedTwitchEvents = {
    newSubscriberAnimae: [],
    divinePowers: [],
    channelPointEffects: [],
    raidEvents: [],
    narratorMessages: [],
  }

  while (state.eventQueue.length > 0) {
    const event = state.eventQueue.shift()!

    switch (event.type) {
      case 'subscription':
        const subResult = processSubscriptionEvent(event.data, tick, getRandomPosition)
        if (subResult.anima) {
          results.newSubscriberAnimae.push(subResult.anima)
        }
        if (subResult.narratorMessage) {
          results.narratorMessages.push(subResult.narratorMessage)
        }
        break

      case 'cheer':
        const cheerResult = processCheerEvent(event.data, tick, worldBounds, getRandomPosition)
        if (cheerResult.divinePower) {
          results.divinePowers.push(cheerResult.divinePower)
        }
        if (cheerResult.narratorMessage) {
          results.narratorMessages.push(cheerResult.narratorMessage)
        }
        break

      case 'channel_point':
        const cpResult = processChannelPointEvent(event.data, tick)
        if (cpResult.effect) {
          results.channelPointEffects.push(cpResult.effect)
        }
        break

      case 'raid':
        const raidResult = processRaidEvent(event.data, tick, worldBounds)
        results.raidEvents.push(raidResult)
        if (raidResult.narratorMessage) {
          results.narratorMessages.push(raidResult.narratorMessage)
        }
        break
    }
  }

  // Pulisci eventi processati vecchi (keep last 1000)
  if (state.processedEvents.size > 1000) {
    const arr = Array.from(state.processedEvents)
    state.processedEvents = new Set(arr.slice(-500))
  }

  return results
}

export interface ProcessedTwitchEvents {
  newSubscriberAnimae: ReturnType<typeof createSubscriberAnima>[]
  divinePowers: { power: DivinePowerType; triggeredBy: string; bits: number; position: Vector2D }[]
  channelPointEffects: ChannelPointEffect[]
  raidEvents: RaidEventResult[]
  narratorMessages: NarratorMessage[]
}

export interface ChannelPointEffect {
  type: string
  triggeredBy: string
  rewardTitle: string
  userInput?: string
}

export interface RaidEventResult {
  fromUser: string
  viewers: number
  effect: 'energy_boost' | 'population_surge' | 'celebration'
}

export interface NarratorMessage {
  type: 'subscription' | 'cheer' | 'raid' | 'milestone'
  message: string
  importance: 'low' | 'medium' | 'high' | 'critical'
  data: Record<string, unknown>
}

// ============================================================================
// INDIVIDUAL EVENT PROCESSORS
// ============================================================================

function processSubscriptionEvent(
  event: TwitchSubscriptionEvent,
  tick: number,
  getRandomPosition: () => Vector2D
): { anima: ReturnType<typeof createSubscriberAnima> | null; narratorMessage?: NarratorMessage } {
  // Converti tier Twitch in tier VAEL
  const tier: SubscriptionTier = event.tier === '3000' ? 3 : event.tier === '2000' ? 2 : 1

  // Calcola scadenza (30 giorni da ora)
  const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000

  const subscriberInfo: SubscriberInfo = {
    platform: 'twitch',
    username: event.userName,
    displayName: event.userDisplayName,
    tier,
    startedAt: Date.now(),
    expiresAt,
    monthsSubscribed: event.cumulativeMonths,
    totalMonthsEver: event.cumulativeMonths,
    isGifted: event.isGift,
    giftedBy: event.gifterName,
    giftedByDisplayName: event.gifterDisplayName,
  }

  // Posizione spawn speciale per tier alti
  let spawnPosition = getRandomPosition()
  if (tier === 3) {
    // Tier 3: spawn al centro
    spawnPosition = { x: 40, y: 30 }
  } else if (tier === 2) {
    // Tier 2: spawn vicino al centro
    spawnPosition = {
      x: 40 + (Math.random() - 0.5) * 10,
      y: 30 + (Math.random() - 0.5) * 10,
    }
  }

  const anima = createSubscriberAnima(subscriberInfo, tick, spawnPosition)

  // Genera messaggio narratore
  let narratorMessage: NarratorMessage | undefined

  if (event.eventType === 'subscribe') {
    const tierName = tier === 3 ? 'legendary' : tier === 2 ? 'noble' : 'new'
    narratorMessage = {
      type: 'subscription',
      message: `A ${tierName} soul descends from the heavens... ${event.userDisplayName} joins our world!`,
      importance: tier === 3 ? 'high' : tier === 2 ? 'medium' : 'low',
      data: {
        username: event.userDisplayName,
        tier,
        isFirst: event.cumulativeMonths === 1,
      },
    }
  } else if (event.eventType === 'resubscribe') {
    narratorMessage = {
      type: 'subscription',
      message: `${event.userDisplayName} renews their covenant for the ${event.cumulativeMonths}th moon!`,
      importance: event.cumulativeMonths >= 12 ? 'high' : 'medium',
      data: {
        username: event.userDisplayName,
        tier,
        months: event.cumulativeMonths,
      },
    }
  } else if (event.eventType === 'gift') {
    narratorMessage = {
      type: 'subscription',
      message: `${event.gifterDisplayName} bestows the gift of existence upon ${event.userDisplayName}!`,
      importance: 'medium',
      data: {
        gifter: event.gifterDisplayName,
        recipient: event.userDisplayName,
        tier,
      },
    }
  }

  return { anima, narratorMessage }
}

function processCheerEvent(
  event: TwitchCheerEvent,
  tick: number,
  worldBounds: { minX: number; minY: number; maxX: number; maxY: number },
  getRandomPosition: () => Vector2D
): { divinePower?: { power: DivinePowerType; triggeredBy: string; bits: number; position: Vector2D }; narratorMessage?: NarratorMessage } {
  // Trova potere appropriato per bits
  const suggestedPower = getSuggestedPower(event.bits)

  if (!suggestedPower) {
    // Bits troppo pochi per un potere, solo messaggio
    return {
      narratorMessage: event.bits >= 50 ? {
        type: 'cheer',
        message: `${event.isAnonymous ? 'A mysterious benefactor' : event.userDisplayName} channels ${event.bits} bits of energy into the world...`,
        importance: 'low',
        data: { bits: event.bits, user: event.userDisplayName },
      } : undefined,
    }
  }

  // Verifica cooldown
  const canTrigger = canTriggerPower(suggestedPower, event.bits, tick)
  if (!canTrigger.canTrigger) {
    return {
      narratorMessage: {
        type: 'cheer',
        message: `${event.userDisplayName}'s divine energy accumulates... (${canTrigger.reason})`,
        importance: 'low',
        data: { bits: event.bits, reason: canTrigger.reason },
      },
    }
  }

  // Posizione target (centro o random)
  const position = event.bits >= 500
    ? { x: (worldBounds.minX + worldBounds.maxX) / 2, y: (worldBounds.minY + worldBounds.maxY) / 2 }
    : getRandomPosition()

  return {
    divinePower: {
      power: suggestedPower,
      triggeredBy: event.isAnonymous ? 'Anonymous' : event.userDisplayName,
      bits: event.bits,
      position,
    },
    narratorMessage: {
      type: 'cheer',
      message: `${event.isAnonymous ? 'A mysterious force' : event.userDisplayName} unleashes divine power upon the world!`,
      importance: event.bits >= 500 ? 'high' : 'medium',
      data: { bits: event.bits, power: suggestedPower },
    },
  }
}

function processChannelPointEvent(
  event: TwitchChannelPointEvent,
  tick: number
): { effect?: ChannelPointEffect } {
  // Mappa reward a effetti
  // Questi devono essere configurati nel dashboard Twitch

  const effect: ChannelPointEffect = {
    type: mapRewardToEffect(event.rewardId, event.rewardTitle),
    triggeredBy: event.userDisplayName,
    rewardTitle: event.rewardTitle,
    userInput: event.userInput,
  }

  return { effect }
}

function mapRewardToEffect(rewardId: string, rewardTitle: string): string {
  const title = rewardTitle.toLowerCase()

  if (title.includes('zoom') || title.includes('camera')) return 'camera_focus'
  if (title.includes('name') || title.includes('rename')) return 'rename_anima'
  if (title.includes('color') || title.includes('hue')) return 'change_color'
  if (title.includes('speed') || title.includes('fast')) return 'speed_boost'
  if (title.includes('energy') || title.includes('heal')) return 'energy_boost'
  if (title.includes('spawn') || title.includes('create')) return 'spawn_resource'

  return 'generic_reward'
}

function processRaidEvent(
  event: TwitchRaidEvent,
  tick: number,
  worldBounds: { minX: number; minY: number; maxX: number; maxY: number }
): RaidEventResult & { narratorMessage?: NarratorMessage } {
  // Determina effetto basato su numero viewer
  let effect: RaidEventResult['effect'] = 'celebration'
  if (event.viewers >= 100) {
    effect = 'population_surge'
  } else if (event.viewers >= 20) {
    effect = 'energy_boost'
  }

  return {
    fromUser: event.fromUserDisplayName,
    viewers: event.viewers,
    effect,
    narratorMessage: {
      type: 'raid',
      message: `${event.fromUserDisplayName} leads ${event.viewers} souls into our realm!`,
      importance: event.viewers >= 50 ? 'high' : 'medium',
      data: {
        raider: event.fromUserDisplayName,
        viewers: event.viewers,
        effect,
      },
    },
  }
}

// ============================================================================
// UTILITY & GETTERS
// ============================================================================

export function getTwitchStats() {
  return state.stats
}

export function isTwitchConnected(): boolean {
  return state.isConnected
}

export function getEventQueueLength(): number {
  return state.eventQueue.length
}

// ============================================================================
// SIMULATION HELPERS (per testing senza Twitch reale)
// ============================================================================

/**
 * Simula una subscription (per testing).
 */
export function simulateSubscription(
  userName: string,
  tier: '1000' | '2000' | '3000' = '1000',
  months: number = 1
): void {
  handleSubscription({
    id: generateId(),
    eventType: months > 1 ? 'resubscribe' : 'subscribe',
    userId: generateId(),
    userName: userName.toLowerCase().replace(/\s/g, '_'),
    userDisplayName: userName,
    tier,
    isGift: false,
    cumulativeMonths: months,
    streakMonths: months,
    timestamp: Date.now(),
  })
}

/**
 * Simula un cheer (per testing).
 */
export function simulateCheer(
  userName: string,
  bits: number,
  message?: string
): void {
  handleCheer({
    id: generateId(),
    userId: generateId(),
    userName: userName.toLowerCase().replace(/\s/g, '_'),
    userDisplayName: userName,
    bits,
    message,
    isAnonymous: false,
    timestamp: Date.now(),
  })
}

/**
 * Simula un raid (per testing).
 */
export function simulateRaid(
  fromUserName: string,
  viewers: number
): void {
  handleRaid({
    id: generateId(),
    fromUserId: generateId(),
    fromUserName: fromUserName.toLowerCase().replace(/\s/g, '_'),
    fromUserDisplayName: fromUserName,
    viewers,
    timestamp: Date.now(),
  })
}

// ============================================================================
// RESET
// ============================================================================

export function resetTwitchState(): void {
  state = {
    isConnected: false,
    config: null,
    eventQueue: [],
    processedEvents: new Set(),
    stats: {
      totalSubs: 0,
      totalBits: 0,
      totalRaids: 0,
      totalRedemptions: 0,
      lastEventAt: 0,
    },
  }
}
