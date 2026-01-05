/**
 * VAEL - Streaming Module
 *
 * Modulo per l'integrazione live streaming con Twitch/YouTube.
 * Contiene tutti i sistemi per l'interazione viewer-mondo.
 *
 * ARCHITETTURA:
 * - DivinePowers: Bits/donazioni → eventi nel mondo
 * - SubscriberAnimae: Sub → creature con nome utente
 * - TwitchIntegration: Connessione EventSub Twitch
 * - LLMNarrator: Narratore AI che commenta eventi
 *
 * NOTE: I moduli server-only (VideoEncoder, ServerRenderer, StreamManager,
 * AudioMixer, MemoryManager, GracefulShutdown, TwitchEventSub, ChatCommands)
 * devono essere importati direttamente dai loro file nelle API routes.
 * Non sono esportati qui per evitare errori di bundling client-side.
 */

// ============================================================================
// DIVINE POWERS
// ============================================================================

export {
  // Types
  type DivinePowerType,
  type PowerCategory,
  type DivinePower,
  type DivinePowerEffect,
  type EffectType,
  type ActivePower,
  type DivinePowerEvent,

  // Constants
  DIVINE_POWER_CONFIG,
  DIVINE_POWERS,

  // Functions
  canTriggerPower,
  triggerDivinePower,
  tickDivinePowers,
  getActivePowers,
  getDivineModifiers,
  getDivineHistory,
  getPowerCooldown,
  getGlobalCooldown,
  getSuggestedPower,
  getAvailablePowers,
  resetDivinePowers,
} from './DivinePowers'

// ============================================================================
// SUBSCRIBER ANIMAE
// ============================================================================

export {
  // Types
  type SubscriptionTier,
  type SubscriptionPlatform,
  type SubscriberInfo,
  type TierBonus,
  type SubscriberAbility,
  type SubscriberAnima,

  // Constants
  TIER_BONUSES,
  VETERAN_TIERS,

  // Functions
  createSubscriberAnima,
  onSubscriptionExpired,
  onSubscriptionRenewed,
  onSubscriptionUpgraded,
  processSubscriberAbilities,
  getSubscriberEnergyModifiers,
  handleSubscriberTranscendence,
  getActiveSubscribers,
  getSubscriber,
  getSubscriberStats,
  isSubscriber,
  hasActiveAnima,
  tickSubscriberAnimae,
  resetSubscriberState,
} from './SubscriberAnimae'

// ============================================================================
// TWITCH INTEGRATION
// ============================================================================

export {
  // Types
  type TwitchConfig,
  type TwitchSubscriptionEvent,
  type TwitchCheerEvent,
  type TwitchChannelPointEvent,
  type TwitchRaidEvent,
  type ProcessedTwitchEvents,
  type ChannelPointEffect,
  type RaidEventResult,
  type NarratorMessage,

  // Functions
  initializeTwitch,
  disconnectTwitch,
  handleSubscription,
  handleCheer,
  handleChannelPointRedemption,
  handleRaid,
  processTwitchEvents,
  getTwitchStats,
  isTwitchConnected,
  getEventQueueLength,

  // Simulation (testing)
  simulateSubscription,
  simulateCheer,
  simulateRaid,
  resetTwitchState,
} from './TwitchIntegration'

// ============================================================================
// LLM NARRATOR
// ============================================================================

export {
  // Types
  type NarratorPersonality,
  type LLMProvider,
  type TTSProvider,
  type NarratorConfig,
  type NarrationContext,
  type NarrationTrigger,
  type Narration,

  // Functions
  configureNarrator,
  shouldNarrate,
  generateNarration,
  getRecentNarrations,
  getNarratorConfig,
  getImportantMoments,
  recordImportantMoment,
  trackCharacterArc,
  resetNarratorState,
} from './LLMNarrator'

// ============================================================================
// YOUTUBE INTEGRATION
// ============================================================================

export {
  // Types
  type YouTubeConfig,
  type YouTubeSuperChatEvent,
  type YouTubeMembershipEvent,
  type YouTubeSuperStickerEvent,
  type YouTubeMessageEvent,
  type ProcessedYouTubeEvents,

  // Functions
  initializeYouTube,
  disconnectYouTube,
  handleSuperChat,
  handleMembership,
  handleSuperSticker,
  processYouTubeEvents,
  getYouTubeStats,
  isYouTubeConnected,

  // Simulation (testing)
  simulateSuperChat,
  simulateMembership,
  simulateSuperSticker,
  resetYouTubeState,
} from './YouTubeIntegration'

// ============================================================================
// UNIFIED STREAMING MANAGER
// ============================================================================

import type { Anima, WorldTime, WorldStats, WorldEvent, WorldBounds } from '../types'
import {
  tickDivinePowers,
  getDivineModifiers,
  triggerDivinePower,
  type DivinePowerType,
} from './DivinePowers'
import {
  tickSubscriberAnimae,
  processSubscriberAbilities,
  onSubscriptionExpired,
  isSubscriber,
  type SubscriberAnima,
} from './SubscriberAnimae'
import {
  processTwitchEvents,
  isTwitchConnected,
} from './TwitchIntegration'
import {
  processYouTubeEvents,
  isYouTubeConnected,
} from './YouTubeIntegration'
import {
  generateNarration,
  shouldNarrate,
  recordImportantMoment,
  trackCharacterArc,
  type NarrationContext,
  type Narration,
} from './LLMNarrator'
import { generateId } from '../engine/utils'

/**
 * Manager unificato per tutti i sistemi streaming.
 * Chiamato dal World.ts ogni tick.
 */
export interface StreamingTickResult {
  // Animae
  newAnimae: Anima[]
  expiredSubscriberAnimae: SubscriberAnima[]

  // Risorse
  newResources: { id: string; type: string; position: { x: number; y: number } }[]
  removedResourceIds: string[]

  // Weather
  newWeatherEvents: { id: string; type: string; position: { x: number; y: number }; radius: number }[]

  // Modifiers globali
  modifiers: {
    evolutionMultiplier: number
    reproductionMultiplier: number
    cognitiveMultiplier: number
    timeScale: number
    energyModifier: number
  }

  // Narrazione
  narration: Narration | null

  // Eventi per UI
  events: {
    type: string
    data: Record<string, unknown>
  }[]
}

/**
 * Processa tutti i sistemi streaming per un tick.
 */
export async function tickStreaming(
  animae: Anima[],
  resources: { id: string; type: string; position: { x: number; y: number } }[],
  worldTime: WorldTime,
  worldStats: WorldStats,
  recentEvents: WorldEvent[],
  tick: number,
  bounds: WorldBounds
): Promise<StreamingTickResult> {
  const result: StreamingTickResult = {
    newAnimae: [],
    expiredSubscriberAnimae: [],
    newResources: [],
    removedResourceIds: [],
    newWeatherEvents: [],
    modifiers: {
      evolutionMultiplier: 1.0,
      reproductionMultiplier: 1.0,
      cognitiveMultiplier: 1.0,
      timeScale: 1.0,
      energyModifier: 0,
    },
    narration: null,
    events: [],
  }

  // 1. Processa eventi Twitch (se connesso)
  if (isTwitchConnected()) {
    const twitchResult = processTwitchEvents(
      tick,
      bounds,
      () => ({
        x: bounds.minX + Math.random() * (bounds.maxX - bounds.minX),
        y: bounds.minY + Math.random() * (bounds.maxY - bounds.minY),
      })
    )

    // Aggiungi nuovi subscriber animae
    result.newAnimae.push(...twitchResult.newSubscriberAnimae)

    // Trigger divine powers da bits
    for (const powerRequest of twitchResult.divinePowers) {
      const activePower = triggerDivinePower(
        powerRequest.power,
        powerRequest.triggeredBy,
        powerRequest.bits,
        powerRequest.position,
        tick,
        bounds
      )

      if (activePower) {
        result.events.push({
          type: 'divine_power_triggered',
          data: {
            power: powerRequest.power,
            triggeredBy: powerRequest.triggeredBy,
            bits: powerRequest.bits,
          },
        })
      }
    }

    // Gestisci raid
    for (const raid of twitchResult.raidEvents) {
      result.events.push({
        type: 'raid',
        data: {
          from: raid.fromUser,
          viewers: raid.viewers,
          effect: raid.effect,
        },
      })

      // Effetto raid: boost energia a tutti
      if (raid.effect === 'energy_boost') {
        result.modifiers.energyModifier += raid.viewers * 0.1
      }
    }

    // Genera narrazione per eventi Twitch
    for (const msg of twitchResult.narratorMessages) {
      if (shouldNarrate(msg.type as any, tick, msg.importance)) {
        recordImportantMoment(tick, msg.type, msg.message)
      }
    }
  }

  // 1b. Processa eventi YouTube (se connesso)
  if (isYouTubeConnected()) {
    const youtubeResult = processYouTubeEvents(
      tick,
      bounds,
      () => ({
        x: bounds.minX + Math.random() * (bounds.maxX - bounds.minX),
        y: bounds.minY + Math.random() * (bounds.maxY - bounds.minY),
      })
    )

    // Aggiungi nuovi member animae
    result.newAnimae.push(...youtubeResult.newSubscriberAnimae)

    // Trigger divine powers da Super Chat
    for (const powerRequest of youtubeResult.divinePowers) {
      const activePower = triggerDivinePower(
        powerRequest.power,
        powerRequest.triggeredBy,
        powerRequest.amount, // converted from USD to bits equivalent
        powerRequest.position,
        tick,
        bounds
      )

      if (activePower) {
        result.events.push({
          type: 'divine_power_triggered',
          data: {
            power: powerRequest.power,
            triggeredBy: powerRequest.triggeredBy,
            source: 'youtube_superchat',
          },
        })
      }
    }

    // Genera narrazione per eventi YouTube
    for (const msg of youtubeResult.narratorMessages) {
      // Convert numeric importance to category
      const importanceLevel = msg.importance >= 0.8 ? 'critical' :
                              msg.importance >= 0.6 ? 'high' :
                              msg.importance >= 0.4 ? 'medium' : 'low'
      if (shouldNarrate(msg.type as any, tick, importanceLevel)) {
        recordImportantMoment(tick, msg.type, msg.message)
      }
    }
  }

  // 2. Tick divine powers attivi
  const divineResult = tickDivinePowers(animae, resources as any, tick, bounds)

  // Merge divine power results
  result.newResources.push(...divineResult.newResources.map(r => ({
    id: r.id,
    type: r.type,
    position: r.position,
  })))
  result.removedResourceIds.push(...divineResult.removedResourceIds)
  result.newWeatherEvents.push(...divineResult.weatherEvents.map(w => ({
    id: w.id || generateId(),
    type: w.type || 'unknown',
    position: w.position || { x: 0, y: 0 },
    radius: w.radius || 10,
  })))

  // Merge modifiers
  const divineModifiers = getDivineModifiers()
  result.modifiers.evolutionMultiplier *= divineModifiers.evolutionMultiplier
  result.modifiers.reproductionMultiplier *= divineModifiers.reproductionMultiplier
  result.modifiers.cognitiveMultiplier *= divineModifiers.cognitiveMultiplier
  result.modifiers.timeScale *= divineModifiers.timeScale
  result.modifiers.energyModifier += divineModifiers.energyModifier

  // 3. Tick subscriber animae
  const now = Date.now()
  const subResult = tickSubscriberAnimae(tick, now)

  for (const expired of subResult.expired) {
    const expireResult = onSubscriptionExpired(expired.subscriberInfo.username, tick)
    if (expireResult.anima) {
      result.expiredSubscriberAnimae.push(expireResult.anima)
      result.events.push({
        type: 'subscriber_expired',
        data: {
          username: expired.subscriberInfo.username,
          tier: expired.subscriberInfo.tier,
        },
      })
    }
  }

  // Warnings per sub che scadono presto
  for (const warning of subResult.warnings) {
    result.events.push({
      type: 'subscriber_expiring_soon',
      data: {
        username: warning.username,
        expiresInMs: warning.expiresIn,
      },
    })
  }

  // 4. Processa abilità subscriber
  for (const anima of animae) {
    if (isSubscriber(anima)) {
      const nearby = animae.filter(a =>
        a.id !== anima.id &&
        Math.abs(a.position.x - anima.position.x) < 10 &&
        Math.abs(a.position.y - anima.position.y) < 10
      )

      const abilityResult = processSubscriberAbilities(anima, nearby, tick)

      for (const effect of abilityResult.affectedAnimae) {
        result.events.push({
          type: 'subscriber_ability',
          data: {
            subscriberId: anima.id,
            targetId: effect.id,
            effect: effect.effect,
            value: effect.value,
          },
        })
      }
    }
  }

  // 5. Genera narrazione (occasionalmente)
  if (tick % 50 === 0) {  // Check ogni 50 tick
    const worldMood = determineWorldMood(worldStats, recentEvents)
    const trigger = determineTrigger(recentEvents)

    if (shouldNarrate(trigger, tick)) {
      const context: NarrationContext = {
        time: worldTime,
        stats: worldStats,
        worldMood,
        recentEvents,
        trigger,
      }

      result.narration = await generateNarration(context, tick)
    }
  }

  return result
}

function determineWorldMood(
  stats: WorldStats,
  events: WorldEvent[]
): 'peaceful' | 'chaotic' | 'tense' | 'joyful' | 'mysterious' {
  const recentDeaths = events.filter(e => e.type === 'transcendence').length
  const recentBirths = events.filter(e => e.type === 'birth').length

  if (recentDeaths > 5) return 'tense'
  if (recentBirths > 3) return 'joyful'
  if (stats.population < 20) return 'mysterious'
  if (stats.averageEnergy > 70) return 'peaceful'

  return 'peaceful'
}

function determineTrigger(events: WorldEvent[]): 'periodic' | 'mass_event' | 'transcendence' | 'birth' {
  if (events.some(e => e.type === 'era_change' || e.type === 'mass_event')) {
    return 'mass_event'
  }
  if (events.filter(e => e.type === 'transcendence').length > 2) {
    return 'transcendence'
  }
  if (events.filter(e => e.type === 'birth').length > 2) {
    return 'birth'
  }
  return 'periodic'
}

// ============================================================================
// RESET ALL
// ============================================================================

import { resetDivinePowers } from './DivinePowers'
import { resetSubscriberState } from './SubscriberAnimae'
import { resetTwitchState } from './TwitchIntegration'
import { resetNarratorState } from './LLMNarrator'

export function resetAllStreamingState(): void {
  resetDivinePowers()
  resetSubscriberState()
  resetTwitchState()
  resetNarratorState()
}
