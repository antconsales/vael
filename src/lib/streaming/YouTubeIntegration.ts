/**
 * VAEL - YouTube Live Integration
 *
 * Integrazione con YouTube Live per:
 * - Super Chat → Divine Powers (come bits Twitch)
 * - Membership → Subscriber Animae (come sub Twitch)
 * - Super Stickers → Effetti visivi speciali
 * - Premiere/Stream start → Eventi mondo
 *
 * Usa YouTube Live Streaming API v3
 */

import type { Anima, WorldBounds } from '../types'
import {
  createSubscriberAnima,
  onSubscriptionExpired,
  onSubscriptionRenewed,
  type SubscriberInfo,
  type SubscriptionTier,
} from './SubscriberAnimae'
import {
  triggerDivinePower,
  getSuggestedPower,
  type DivinePowerType,
} from './DivinePowers'

// ============================================================================
// TIPI
// ============================================================================

export interface YouTubeConfig {
  /** API Key per YouTube Data API */
  apiKey: string
  /** OAuth2 access token */
  accessToken: string
  /** Live Chat ID del live stream */
  liveChatId: string
  /** Channel ID del creatore */
  channelId: string
  /** Polling interval in ms (YouTube non ha WebSocket) */
  pollingIntervalMs: number
  /** Abilita logging verbose */
  verbose: boolean
}

export interface YouTubeSuperChatEvent {
  id: string
  authorChannelId: string
  authorDisplayName: string
  authorProfileImageUrl: string
  /** Importo in micros (1 USD = 1,000,000 micros) */
  amountMicros: number
  /** Codice valuta ISO 4217 */
  currency: string
  /** Messaggio del Super Chat */
  message: string
  /** Tier del Super Chat (1-7 basato su importo) */
  tier: number
  timestamp: number
}

export interface YouTubeMembershipEvent {
  id: string
  authorChannelId: string
  authorDisplayName: string
  authorProfileImageUrl: string
  /** Livello membership */
  membershipLevel: string
  /** Mesi totali come member */
  memberMonths: number
  /** È un nuovo member o rinnovo */
  isNew: boolean
  /** È un gift? */
  isGift: boolean
  giftedBy?: string
  timestamp: number
}

export interface YouTubeSuperStickerEvent {
  id: string
  authorChannelId: string
  authorDisplayName: string
  /** ID dello sticker */
  stickerId: string
  /** Importo in micros */
  amountMicros: number
  currency: string
  timestamp: number
}

export interface YouTubeMessageEvent {
  id: string
  authorChannelId: string
  authorDisplayName: string
  message: string
  /** È un moderatore? */
  isModerator: boolean
  /** È il proprietario del canale? */
  isOwner: boolean
  /** È uno sponsor/member? */
  isSponsor: boolean
  timestamp: number
}

export interface ProcessedYouTubeEvents {
  newSubscriberAnimae: Anima[]
  divinePowers: {
    power: DivinePowerType
    triggeredBy: string
    amount: number  // USD equivalent
    position: { x: number; y: number }
  }[]
  stickerEffects: {
    stickerId: string
    triggeredBy: string
    position: { x: number; y: number }
  }[]
  narratorMessages: {
    type: string
    message: string
    importance: number
  }[]
}

// ============================================================================
// CONVERSIONI
// ============================================================================

/** Converti membership level di YouTube a tier VAEL */
function membershipLevelToTier(level: string): SubscriptionTier {
  const lowerLevel = level.toLowerCase()

  // YouTube ha livelli custom, mappiamo in base al nome comune
  if (lowerLevel.includes('vip') || lowerLevel.includes('legend') || lowerLevel.includes('ultra')) {
    return 3
  }
  if (lowerLevel.includes('premium') || lowerLevel.includes('super') || lowerLevel.includes('gold')) {
    return 2
  }
  return 1
}

/** Converti Super Chat amount a "bits equivalent" per Divine Powers */
function superChatToBits(amountMicros: number, currency: string): number {
  // Converti a USD (semplificato - in produzione usare exchange rates)
  const usdAmount = amountMicros / 1_000_000

  // 1 USD ≈ 100 bits (approssimazione Twitch)
  return Math.round(usdAmount * 100)
}

/** Calcola tier Super Chat (1-7) basato su importo */
function calculateSuperChatTier(amountMicros: number): number {
  const usd = amountMicros / 1_000_000

  if (usd >= 500) return 7  // Rainbow
  if (usd >= 200) return 6  // Magenta
  if (usd >= 100) return 5  // Red
  if (usd >= 50) return 4   // Orange
  if (usd >= 20) return 3   // Yellow
  if (usd >= 5) return 2    // Green/Teal
  return 1                   // Blue
}

// ============================================================================
// STATO INTERNO
// ============================================================================

interface YouTubeState {
  config: YouTubeConfig | null
  isConnected: boolean
  lastPollTime: number
  nextPageToken: string | null

  // Code eventi
  pendingSuperChats: YouTubeSuperChatEvent[]
  pendingMemberships: YouTubeMembershipEvent[]
  pendingStickers: YouTubeSuperStickerEvent[]
  pendingMessages: YouTubeMessageEvent[]

  // Polling
  pollingInterval: NodeJS.Timeout | null

  // Stats
  stats: {
    totalSuperChats: number
    totalSuperChatAmount: number  // in USD
    totalMemberships: number
    totalStickers: number
    totalMessages: number
    streamStartTime: number | null
  }
}

let state: YouTubeState = {
  config: null,
  isConnected: false,
  lastPollTime: 0,
  nextPageToken: null,
  pendingSuperChats: [],
  pendingMemberships: [],
  pendingStickers: [],
  pendingMessages: [],
  pollingInterval: null,
  stats: {
    totalSuperChats: 0,
    totalSuperChatAmount: 0,
    totalMemberships: 0,
    totalStickers: 0,
    totalMessages: 0,
    streamStartTime: null,
  },
}

// ============================================================================
// INIZIALIZZAZIONE
// ============================================================================

/**
 * Inizializza connessione YouTube Live.
 */
export async function initializeYouTube(config: YouTubeConfig): Promise<boolean> {
  try {
    state.config = config

    // Verifica che le credenziali siano valide
    const isValid = await verifyCredentials(config)
    if (!isValid) {
      console.error('[YouTube] Invalid credentials')
      return false
    }

    // Avvia polling (YouTube non supporta WebSocket per Live Chat)
    startPolling()

    state.isConnected = true
    state.stats.streamStartTime = Date.now()

    console.log('[YouTube] Connected to live chat:', config.liveChatId)
    return true

  } catch (error) {
    console.error('[YouTube] Initialization failed:', error)
    return false
  }
}

/**
 * Disconnetti da YouTube.
 */
export function disconnectYouTube(): void {
  if (state.pollingInterval) {
    clearInterval(state.pollingInterval)
    state.pollingInterval = null
  }

  state.isConnected = false
  console.log('[YouTube] Disconnected')
}

/**
 * Verifica che le credenziali siano valide.
 */
async function verifyCredentials(config: YouTubeConfig): Promise<boolean> {
  // In produzione, fare una chiamata API di test
  // Per ora, verifica solo che i campi siano presenti
  return !!(config.apiKey && config.accessToken && config.liveChatId)
}

// ============================================================================
// POLLING
// ============================================================================

function startPolling(): void {
  if (!state.config) return

  // Polling iniziale
  pollLiveChat()

  // Setup interval
  state.pollingInterval = setInterval(() => {
    pollLiveChat()
  }, state.config.pollingIntervalMs)
}

async function pollLiveChat(): Promise<void> {
  if (!state.config || !state.isConnected) return

  try {
    // In produzione, chiamare YouTube Live Streaming API
    // GET https://www.googleapis.com/youtube/v3/liveChat/messages
    // ?liveChatId={liveChatId}&part=snippet,authorDetails

    // Per ora, simuliamo con eventi mock se in dev mode
    if (process.env.NODE_ENV === 'development') {
      // Mock polling - non fa nulla in dev
      return
    }

    const url = new URL('https://www.googleapis.com/youtube/v3/liveChat/messages')
    url.searchParams.set('liveChatId', state.config.liveChatId)
    url.searchParams.set('part', 'snippet,authorDetails')
    url.searchParams.set('key', state.config.apiKey)

    if (state.nextPageToken) {
      url.searchParams.set('pageToken', state.nextPageToken)
    }

    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Bearer ${state.config.accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`YouTube API error: ${response.status}`)
    }

    const data = await response.json()

    // Salva token per prossima pagina
    state.nextPageToken = data.nextPageToken || null

    // Processa messaggi
    for (const item of data.items || []) {
      processLiveChatMessage(item)
    }

    state.lastPollTime = Date.now()

  } catch (error) {
    if (state.config?.verbose) {
      console.warn('[YouTube] Poll error:', error)
    }
  }
}

function processLiveChatMessage(item: any): void {
  const snippet = item.snippet
  const authorDetails = item.authorDetails

  const baseEvent = {
    id: item.id,
    authorChannelId: authorDetails.channelId,
    authorDisplayName: authorDetails.displayName,
    authorProfileImageUrl: authorDetails.profileImageUrl,
    timestamp: new Date(snippet.publishedAt).getTime(),
  }

  switch (snippet.type) {
    case 'superChatEvent':
      state.pendingSuperChats.push({
        ...baseEvent,
        amountMicros: snippet.superChatDetails.amountMicros,
        currency: snippet.superChatDetails.currency,
        message: snippet.superChatDetails.userComment || '',
        tier: calculateSuperChatTier(snippet.superChatDetails.amountMicros),
      })
      state.stats.totalSuperChats++
      state.stats.totalSuperChatAmount += snippet.superChatDetails.amountMicros / 1_000_000
      break

    case 'superStickerEvent':
      state.pendingStickers.push({
        ...baseEvent,
        stickerId: snippet.superStickerDetails.superStickerMetadata.stickerId,
        amountMicros: snippet.superStickerDetails.amountMicros,
        currency: snippet.superStickerDetails.currency,
      })
      state.stats.totalStickers++
      break

    case 'newSponsorEvent':
      state.pendingMemberships.push({
        ...baseEvent,
        membershipLevel: snippet.newSponsorDetails?.memberLevelName || 'Member',
        memberMonths: 1,
        isNew: true,
        isGift: false,
      })
      state.stats.totalMemberships++
      break

    case 'memberMilestoneChatEvent':
      state.pendingMemberships.push({
        ...baseEvent,
        membershipLevel: snippet.memberMilestoneChatDetails?.memberLevelName || 'Member',
        memberMonths: snippet.memberMilestoneChatDetails?.memberMonth || 1,
        isNew: false,
        isGift: false,
      })
      break

    case 'giftMembershipReceivedEvent':
      state.pendingMemberships.push({
        ...baseEvent,
        membershipLevel: snippet.giftMembershipReceivedDetails?.memberLevelName || 'Member',
        memberMonths: 1,
        isNew: true,
        isGift: true,
        giftedBy: snippet.giftMembershipReceivedDetails?.gifterChannelId,
      })
      state.stats.totalMemberships++
      break

    case 'textMessageEvent':
      state.pendingMessages.push({
        ...baseEvent,
        message: snippet.textMessageDetails?.messageText || '',
        isModerator: authorDetails.isChatModerator,
        isOwner: authorDetails.isChatOwner,
        isSponsor: authorDetails.isChatSponsor,
      })
      state.stats.totalMessages++
      break
  }
}

// ============================================================================
// EVENT HANDLERS
// ============================================================================

/**
 * Gestisce un Super Chat.
 */
export function handleSuperChat(event: YouTubeSuperChatEvent): void {
  state.pendingSuperChats.push(event)
  state.stats.totalSuperChats++
  state.stats.totalSuperChatAmount += event.amountMicros / 1_000_000
}

/**
 * Gestisce una nuova membership.
 */
export function handleMembership(event: YouTubeMembershipEvent): void {
  state.pendingMemberships.push(event)
  state.stats.totalMemberships++
}

/**
 * Gestisce un Super Sticker.
 */
export function handleSuperSticker(event: YouTubeSuperStickerEvent): void {
  state.pendingStickers.push(event)
  state.stats.totalStickers++
}

// ============================================================================
// PROCESSING
// ============================================================================

/**
 * Processa tutti gli eventi YouTube pendenti.
 */
export function processYouTubeEvents(
  tick: number,
  bounds: WorldBounds,
  getRandomPosition: () => { x: number; y: number }
): ProcessedYouTubeEvents {
  const result: ProcessedYouTubeEvents = {
    newSubscriberAnimae: [],
    divinePowers: [],
    stickerEffects: [],
    narratorMessages: [],
  }

  // Processa Super Chats → Divine Powers
  while (state.pendingSuperChats.length > 0) {
    const superChat = state.pendingSuperChats.shift()!

    const bitsEquivalent = superChatToBits(superChat.amountMicros, superChat.currency)
    const suggestedPower = getSuggestedPower(bitsEquivalent)

    if (suggestedPower) {
      result.divinePowers.push({
        power: suggestedPower,
        triggeredBy: superChat.authorDisplayName,
        amount: superChat.amountMicros / 1_000_000,
        position: getRandomPosition(),
      })

      result.narratorMessages.push({
        type: 'super_chat',
        message: `${superChat.authorDisplayName} ha invocato un potere divino con $${(superChat.amountMicros / 1_000_000).toFixed(2)}!`,
        importance: Math.min(1, superChat.tier / 7),
      })
    }
  }

  // Processa Memberships → Subscriber Animae
  while (state.pendingMemberships.length > 0) {
    const membership = state.pendingMemberships.shift()!

    const tier = membershipLevelToTier(membership.membershipLevel)

    const subscriberInfo: SubscriberInfo = {
      platform: 'youtube',
      username: membership.authorChannelId,
      displayName: membership.authorDisplayName,
      tier,
      avatarUrl: membership.authorProfileImageUrl,
      startedAt: membership.timestamp,
      expiresAt: membership.timestamp + (30 * 24 * 60 * 60 * 1000), // 30 giorni
      monthsSubscribed: membership.memberMonths,
      totalMonthsEver: membership.memberMonths,
      isGifted: membership.isGift,
      giftedBy: membership.giftedBy,
    }

    if (membership.isNew) {
      const anima = createSubscriberAnima(subscriberInfo, tick, getRandomPosition())
      result.newSubscriberAnimae.push(anima)

      result.narratorMessages.push({
        type: 'new_member',
        message: membership.isGift
          ? `${membership.authorDisplayName} ha ricevuto una membership in regalo!`
          : `${membership.authorDisplayName} è diventato un Member!`,
        importance: 0.7,
      })
    } else {
      // Rinnovo - aggiungiamo 30 giorni alla scadenza
      const newExpiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000
      onSubscriptionRenewed(membership.authorChannelId, newExpiresAt, membership.memberMonths, tick)

      if (membership.memberMonths % 6 === 0) {
        result.narratorMessages.push({
          type: 'member_milestone',
          message: `${membership.authorDisplayName} festeggia ${membership.memberMonths} mesi come Member!`,
          importance: 0.5,
        })
      }
    }
  }

  // Processa Super Stickers → Effetti visivi
  while (state.pendingStickers.length > 0) {
    const sticker = state.pendingStickers.shift()!

    result.stickerEffects.push({
      stickerId: sticker.stickerId,
      triggeredBy: sticker.authorDisplayName,
      position: getRandomPosition(),
    })

    // Sticker con alto valore possono triggerare small divine powers
    const bitsEquivalent = superChatToBits(sticker.amountMicros, sticker.currency)
    if (bitsEquivalent >= 100) {
      const suggestedPower = getSuggestedPower(bitsEquivalent)
      if (suggestedPower) {
        result.divinePowers.push({
          power: suggestedPower,
          triggeredBy: sticker.authorDisplayName,
          amount: sticker.amountMicros / 1_000_000,
          position: getRandomPosition(),
        })
      }
    }
  }

  // Pulisci messaggi normali (non li processiamo per Divine Powers)
  state.pendingMessages = []

  return result
}

// ============================================================================
// SIMULAZIONE (per testing)
// ============================================================================

/**
 * Simula un Super Chat per testing.
 */
export function simulateSuperChat(
  displayName: string,
  amountUSD: number,
  message?: string
): void {
  const event: YouTubeSuperChatEvent = {
    id: `sim_sc_${Date.now()}`,
    authorChannelId: `UC_${displayName.toLowerCase().replace(/\s/g, '')}`,
    authorDisplayName: displayName,
    authorProfileImageUrl: '',
    amountMicros: amountUSD * 1_000_000,
    currency: 'USD',
    message: message || `Super Chat from ${displayName}!`,
    tier: calculateSuperChatTier(amountUSD * 1_000_000),
    timestamp: Date.now(),
  }

  handleSuperChat(event)
  console.log(`[YouTube] Simulated Super Chat: ${displayName} - $${amountUSD}`)
}

/**
 * Simula una nuova membership per testing.
 */
export function simulateMembership(
  displayName: string,
  level: string = 'Member',
  isGift: boolean = false
): void {
  const event: YouTubeMembershipEvent = {
    id: `sim_mb_${Date.now()}`,
    authorChannelId: `UC_${displayName.toLowerCase().replace(/\s/g, '')}`,
    authorDisplayName: displayName,
    authorProfileImageUrl: '',
    membershipLevel: level,
    memberMonths: 1,
    isNew: true,
    isGift,
    timestamp: Date.now(),
  }

  handleMembership(event)
  console.log(`[YouTube] Simulated Membership: ${displayName} - ${level}`)
}

/**
 * Simula un Super Sticker per testing.
 */
export function simulateSuperSticker(
  displayName: string,
  amountUSD: number
): void {
  const event: YouTubeSuperStickerEvent = {
    id: `sim_ss_${Date.now()}`,
    authorChannelId: `UC_${displayName.toLowerCase().replace(/\s/g, '')}`,
    authorDisplayName: displayName,
    stickerId: `sticker_${Math.floor(Math.random() * 100)}`,
    amountMicros: amountUSD * 1_000_000,
    currency: 'USD',
    timestamp: Date.now(),
  }

  handleSuperSticker(event)
  console.log(`[YouTube] Simulated Super Sticker: ${displayName} - $${amountUSD}`)
}

// ============================================================================
// STATS E UTILITIES
// ============================================================================

/**
 * Restituisce statistiche YouTube.
 */
export function getYouTubeStats() {
  return {
    ...state.stats,
    isConnected: state.isConnected,
    pendingEvents: {
      superChats: state.pendingSuperChats.length,
      memberships: state.pendingMemberships.length,
      stickers: state.pendingStickers.length,
      messages: state.pendingMessages.length,
    },
    uptime: state.stats.streamStartTime
      ? Date.now() - state.stats.streamStartTime
      : 0,
  }
}

/**
 * Verifica se YouTube è connesso.
 */
export function isYouTubeConnected(): boolean {
  return state.isConnected
}

/**
 * Resetta lo stato YouTube.
 */
export function resetYouTubeState(): void {
  if (state.pollingInterval) {
    clearInterval(state.pollingInterval)
  }

  state = {
    config: null,
    isConnected: false,
    lastPollTime: 0,
    nextPageToken: null,
    pendingSuperChats: [],
    pendingMemberships: [],
    pendingStickers: [],
    pendingMessages: [],
    pollingInterval: null,
    stats: {
      totalSuperChats: 0,
      totalSuperChatAmount: 0,
      totalMemberships: 0,
      totalStickers: 0,
      totalMessages: 0,
      streamStartTime: null,
    },
  }
}
