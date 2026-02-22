/**
 * VAEL - Twitch EventSub Integration
 *
 * Handles Twitch EventSub webhooks for real-time channel events.
 * Events trigger in-world effects (births, cosmic events, etc.)
 *
 * Supported Events:
 * - channel.subscribe: New subscription → Birth of special Anima
 * - channel.subscription.gift: Gift subs → Multiple births
 * - channel.cheer: Bits → Resource shower
 * - channel.raid: Incoming raid → Aurora event
 * - channel.follow: New follow → Small blessing
 * - channel.channel_points_custom_reward_redemption.add: Channel points → Custom effects
 *
 * Security:
 * - HMAC signature verification
 * - Timestamp validation (max 10 minutes old)
 * - Message ID deduplication
 */

import { createHmac, timingSafeEqual } from 'crypto'
import { EventEmitter } from 'events'

// ============================================================================
// TYPES
// ============================================================================

export interface TwitchEventSubConfig {
  clientId: string
  clientSecret: string
  webhookSecret: string
  webhookCallbackUrl: string
  broadcasterId: string
}

export interface TwitchEventSubMessage {
  metadata: {
    message_id: string
    message_type: string
    message_timestamp: string
    subscription_type?: string
    subscription_version?: string
  }
  payload: {
    subscription?: {
      id: string
      status: string
      type: string
      version: string
      condition: Record<string, string>
      transport: {
        method: string
        callback: string
      }
      created_at: string
      cost: number
    }
    event?: TwitchEvent
    challenge?: string
  }
}

export type TwitchEvent =
  | SubscribeEvent
  | SubscriptionGiftEvent
  | CheerEvent
  | RaidEvent
  | FollowEvent
  | ChannelPointsRedemptionEvent

export interface SubscribeEvent {
  user_id: string
  user_login: string
  user_name: string
  broadcaster_user_id: string
  broadcaster_user_login: string
  broadcaster_user_name: string
  tier: '1000' | '2000' | '3000'
  is_gift: boolean
}

export interface SubscriptionGiftEvent {
  user_id: string
  user_login: string
  user_name: string
  broadcaster_user_id: string
  broadcaster_user_login: string
  broadcaster_user_name: string
  total: number
  tier: '1000' | '2000' | '3000'
  cumulative_total: number | null
  is_anonymous: boolean
}

export interface CheerEvent {
  is_anonymous: boolean
  user_id: string | null
  user_login: string | null
  user_name: string | null
  broadcaster_user_id: string
  broadcaster_user_login: string
  broadcaster_user_name: string
  message: string
  bits: number
}

export interface RaidEvent {
  from_broadcaster_user_id: string
  from_broadcaster_user_login: string
  from_broadcaster_user_name: string
  to_broadcaster_user_id: string
  to_broadcaster_user_login: string
  to_broadcaster_user_name: string
  viewers: number
}

export interface FollowEvent {
  user_id: string
  user_login: string
  user_name: string
  broadcaster_user_id: string
  broadcaster_user_login: string
  broadcaster_user_name: string
  followed_at: string
}

export interface ChannelPointsRedemptionEvent {
  id: string
  broadcaster_user_id: string
  broadcaster_user_login: string
  broadcaster_user_name: string
  user_id: string
  user_login: string
  user_name: string
  user_input: string
  status: string
  reward: {
    id: string
    title: string
    cost: number
    prompt: string
  }
  redeemed_at: string
}

export interface VaelWorldEffect {
  type: 'birth' | 'multiBirth' | 'resourceShower' | 'aurora' | 'blessing' | 'custom'
  intensity: number
  data: {
    name?: string
    count?: number
    tier?: number
    message?: string
    customEffect?: string
  }
}

// ============================================================================
// CONSTANTS
// ============================================================================

const TWITCH_MESSAGE_SIGNATURE_HEADER = 'twitch-eventsub-message-signature'
const TWITCH_MESSAGE_ID_HEADER = 'twitch-eventsub-message-id'
const TWITCH_MESSAGE_TIMESTAMP_HEADER = 'twitch-eventsub-message-timestamp'
const TWITCH_MESSAGE_TYPE_HEADER = 'twitch-eventsub-message-type'

const MAX_MESSAGE_AGE_MS = 10 * 60 * 1000 // 10 minutes
const PROCESSED_MESSAGE_TTL_MS = 5 * 60 * 1000 // 5 minutes

// EventSub subscription types
const EVENTSUB_TYPES = {
  SUBSCRIBE: 'channel.subscribe',
  SUBSCRIPTION_GIFT: 'channel.subscription.gift',
  CHEER: 'channel.cheer',
  RAID: 'channel.raid',
  FOLLOW: 'channel.follow',
  CHANNEL_POINTS: 'channel.channel_points_custom_reward_redemption.add',
}

// ============================================================================
// TWITCH EVENTSUB HANDLER
// ============================================================================

export interface EventSubStats {
  totalEventsReceived: number
  totalEventsProcessed: number
  duplicatesBlocked: number
  invalidSignatures: number
  expiredMessages: number
  subscriptionRevocations: number
  lastEventAt: number
  errors: { timestamp: number; message: string }[]
  activeSubscriptions: Map<string, { id: string; type: string; status: string; createdAt: string }>
}

export class TwitchEventSub extends EventEmitter {
  private config: TwitchEventSubConfig | null = null
  private processedMessages: Map<string, number> = new Map()
  private cleanupInterval: NodeJS.Timeout | null = null
  private healthCheckInterval: NodeJS.Timeout | null = null
  private accessToken: string | null = null
  private tokenExpiry: number = 0
  private stats: EventSubStats = {
    totalEventsReceived: 0,
    totalEventsProcessed: 0,
    duplicatesBlocked: 0,
    invalidSignatures: 0,
    expiredMessages: 0,
    subscriptionRevocations: 0,
    lastEventAt: 0,
    errors: [],
    activeSubscriptions: new Map(),
  }

  constructor() {
    super()
    this.startCleanupInterval()
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Initialize with Twitch credentials
   */
  initialize(config: TwitchEventSubConfig): void {
    this.config = config
    console.log('[TwitchEventSub] Initialized')
  }

  /**
   * Verify webhook signature from Twitch
   */
  verifySignature(
    messageId: string,
    timestamp: string,
    body: string,
    signature: string
  ): boolean {
    if (!this.config) {
      console.error('[TwitchEventSub] Not initialized')
      return false
    }

    const message = messageId + timestamp + body
    const expectedSignature = 'sha256=' + createHmac('sha256', this.config.webhookSecret)
      .update(message)
      .digest('hex')

    try {
      return timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      )
    } catch {
      return false
    }
  }

  /**
   * Verify timestamp is within acceptable range
   */
  verifyTimestamp(timestamp: string): boolean {
    const messageTime = new Date(timestamp).getTime()
    const now = Date.now()
    return (now - messageTime) < MAX_MESSAGE_AGE_MS
  }

  /**
   * Check if message was already processed (deduplication)
   */
  isMessageProcessed(messageId: string): boolean {
    return this.processedMessages.has(messageId)
  }

  /**
   * Mark message as processed
   */
  markMessageProcessed(messageId: string): void {
    this.processedMessages.set(messageId, Date.now())
  }

  /**
   * Handle incoming EventSub webhook
   * Returns challenge response for verification, or null for regular events
   */
  async handleWebhook(
    headers: Record<string, string>,
    body: string
  ): Promise<{ status: number; body: string | null }> {
    const messageType = headers[TWITCH_MESSAGE_TYPE_HEADER]
    const messageId = headers[TWITCH_MESSAGE_ID_HEADER]
    const timestamp = headers[TWITCH_MESSAGE_TIMESTAMP_HEADER]
    const signature = headers[TWITCH_MESSAGE_SIGNATURE_HEADER]

    this.stats.totalEventsReceived++

    // Validate required headers
    if (!messageType || !messageId || !timestamp || !signature) {
      this.recordError('Missing required headers')
      return { status: 400, body: 'Missing required headers' }
    }

    // Verify signature
    if (!this.verifySignature(messageId, timestamp, body, signature)) {
      this.stats.invalidSignatures++
      this.recordError(`Invalid signature for message ${messageId}`)
      return { status: 403, body: 'Invalid signature' }
    }

    // Verify timestamp
    if (!this.verifyTimestamp(timestamp)) {
      this.stats.expiredMessages++
      this.recordError(`Expired message ${messageId} (timestamp: ${timestamp})`)
      return { status: 403, body: 'Message too old' }
    }

    // Check for duplicate
    if (this.isMessageProcessed(messageId)) {
      this.stats.duplicatesBlocked++
      return { status: 200, body: null }
    }

    // Mark as processed
    this.markMessageProcessed(messageId)

    // Parse payload
    let message: TwitchEventSubMessage
    try {
      message = JSON.parse(body)
    } catch {
      console.error('[TwitchEventSub] Invalid JSON body')
      return { status: 400, body: 'Invalid JSON' }
    }

    // Handle message types
    switch (messageType) {
      case 'webhook_callback_verification':
        // Twitch verification challenge
        const challenge = message.payload.challenge
        console.log('[TwitchEventSub] Verification challenge received')
        return { status: 200, body: challenge || '' }

      case 'notification':
        // Process event
        this.stats.totalEventsProcessed++
        this.stats.lastEventAt = Date.now()
        await this.processEvent(message)
        return { status: 200, body: null }

      case 'revocation':
        // Subscription was revoked — schedule re-subscription
        this.stats.subscriptionRevocations++
        const revokedType = message.payload.subscription?.type
        const revokedId = message.payload.subscription?.id
        console.warn(`[TwitchEventSub] Subscription revoked: ${revokedType} (${revokedId})`)
        this.recordError(`Subscription revoked: ${revokedType}`)
        if (revokedId) {
          this.stats.activeSubscriptions.delete(revokedId)
        }
        this.emit('revocation', message.payload.subscription)
        // Auto re-subscribe after revocation
        if (revokedType) {
          this.scheduleResubscribe(revokedType)
        }
        return { status: 200, body: null }

      default:
        console.warn('[TwitchEventSub] Unknown message type:', messageType)
        return { status: 200, body: null }
    }
  }

  /**
   * Subscribe to EventSub events (call during setup)
   */
  async subscribeToEvents(): Promise<boolean> {
    if (!this.config) {
      console.error('[TwitchEventSub] Not initialized')
      return false
    }

    const token = await this.getAccessToken()
    if (!token) {
      console.error('[TwitchEventSub] Failed to get access token')
      return false
    }

    // Clean up any stale subscriptions before creating new ones
    await this.cleanupStaleSubscriptions(token)

    const subscriptions = [
      { type: EVENTSUB_TYPES.SUBSCRIBE, version: '1' },
      { type: EVENTSUB_TYPES.SUBSCRIPTION_GIFT, version: '1' },
      { type: EVENTSUB_TYPES.CHEER, version: '1' },
      { type: EVENTSUB_TYPES.RAID, version: '1' },
      { type: EVENTSUB_TYPES.FOLLOW, version: '2' },
      { type: EVENTSUB_TYPES.CHANNEL_POINTS, version: '1' },
    ]

    let successCount = 0

    for (const sub of subscriptions) {
      const success = await this.createSubscription(sub.type, sub.version, token)
      if (success) successCount++
    }

    console.log(`[TwitchEventSub] Subscribed to ${successCount}/${subscriptions.length} events`)

    // Start periodic health check for subscriptions
    this.startHealthCheck()

    return successCount > 0
  }

  /**
   * Get telemetry stats
   */
  getStats(): EventSubStats {
    return { ...this.stats }
  }

  /**
   * List currently active subscriptions from Twitch API
   */
  async listSubscriptions(): Promise<{ id: string; type: string; status: string }[]> {
    const token = await this.getAccessToken()
    if (!token || !this.config) return []

    try {
      const response = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': this.config.clientId,
        },
      })

      if (!response.ok) return []

      const data = await response.json()
      return (data.data || []).map((s: { id: string; type: string; status: string }) => ({
        id: s.id,
        type: s.type,
        status: s.status,
      }))
    } catch (error) {
      this.recordError(`Failed to list subscriptions: ${(error as Error).message}`)
      return []
    }
  }

  /**
   * Delete a specific subscription
   */
  async deleteSubscription(subscriptionId: string): Promise<boolean> {
    const token = await this.getAccessToken()
    if (!token || !this.config) return false

    try {
      const response = await fetch(
        `https://api.twitch.tv/helix/eventsub/subscriptions?id=${subscriptionId}`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': this.config.clientId,
          },
        },
      )

      if (response.ok || response.status === 204) {
        this.stats.activeSubscriptions.delete(subscriptionId)
        console.log(`[TwitchEventSub] Deleted subscription ${subscriptionId}`)
        return true
      }
      return false
    } catch (error) {
      this.recordError(`Failed to delete subscription ${subscriptionId}: ${(error as Error).message}`)
      return false
    }
  }

  /**
   * Get OAuth access token
   */
  private async getAccessToken(): Promise<string | null> {
    if (!this.config) return null

    // Return cached token if still valid
    if (this.accessToken && Date.now() < this.tokenExpiry - 60000) {
      return this.accessToken
    }

    try {
      const response = await fetch('https://id.twitch.tv/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          grant_type: 'client_credentials',
        }),
      })

      if (!response.ok) {
        throw new Error(`Token request failed: ${response.status}`)
      }

      const data = await response.json()
      this.accessToken = data.access_token
      this.tokenExpiry = Date.now() + (data.expires_in * 1000)

      return this.accessToken
    } catch (error) {
      console.error('[TwitchEventSub] Failed to get access token:', error)
      return null
    }
  }

  /**
   * Create EventSub subscription
   */
  private async createSubscription(
    type: string,
    version: string,
    token: string
  ): Promise<boolean> {
    if (!this.config) return false

    const condition: Record<string, string> = {}

    // Set condition based on subscription type
    if (type === EVENTSUB_TYPES.RAID) {
      condition.to_broadcaster_user_id = this.config.broadcasterId
    } else {
      condition.broadcaster_user_id = this.config.broadcasterId
    }

    // Follow v2 requires moderator_user_id
    if (type === EVENTSUB_TYPES.FOLLOW) {
      condition.moderator_user_id = this.config.broadcasterId
    }

    try {
      const response = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': this.config.clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type,
          version,
          condition,
          transport: {
            method: 'webhook',
            callback: this.config.webhookCallbackUrl,
            secret: this.config.webhookSecret,
          },
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        this.recordError(`Failed to subscribe to ${type}: ${errorText}`)
        return false
      }

      const data = await response.json()
      const subData = data.data?.[0]
      if (subData) {
        this.stats.activeSubscriptions.set(subData.id, {
          id: subData.id,
          type: subData.type,
          status: subData.status,
          createdAt: subData.created_at,
        })
      }

      console.log(`[TwitchEventSub] Subscribed to ${type}`)
      return true
    } catch (error) {
      this.recordError(`Error subscribing to ${type}: ${(error as Error).message}`)
      return false
    }
  }

  // ============================================================================
  // EVENT PROCESSING
  // ============================================================================

  /**
   * Process incoming event and convert to VAEL world effect
   */
  private async processEvent(message: TwitchEventSubMessage): Promise<void> {
    const eventType = message.metadata.subscription_type
    const event = message.payload.event

    if (!eventType || !event) {
      console.warn('[TwitchEventSub] Invalid event message')
      return
    }

    let worldEffect: VaelWorldEffect | null = null

    switch (eventType) {
      case EVENTSUB_TYPES.SUBSCRIBE:
        worldEffect = this.handleSubscribe(event as SubscribeEvent)
        break

      case EVENTSUB_TYPES.SUBSCRIPTION_GIFT:
        worldEffect = this.handleSubscriptionGift(event as SubscriptionGiftEvent)
        break

      case EVENTSUB_TYPES.CHEER:
        worldEffect = this.handleCheer(event as CheerEvent)
        break

      case EVENTSUB_TYPES.RAID:
        worldEffect = this.handleRaid(event as RaidEvent)
        break

      case EVENTSUB_TYPES.FOLLOW:
        worldEffect = this.handleFollow(event as FollowEvent)
        break

      case EVENTSUB_TYPES.CHANNEL_POINTS:
        worldEffect = this.handleChannelPoints(event as ChannelPointsRedemptionEvent)
        break

      default:
        console.log(`[TwitchEventSub] Unhandled event type: ${eventType}`)
    }

    if (worldEffect) {
      this.emit('worldEffect', worldEffect)
      console.log(`[TwitchEventSub] World effect triggered:`, worldEffect.type)
    }
  }

  /**
   * Handle new subscription
   */
  private handleSubscribe(event: SubscribeEvent): VaelWorldEffect {
    const tierNum = parseInt(event.tier) / 1000

    return {
      type: 'birth',
      intensity: tierNum,
      data: {
        name: event.user_name,
        tier: tierNum,
      },
    }
  }

  /**
   * Handle gift subscriptions
   */
  private handleSubscriptionGift(event: SubscriptionGiftEvent): VaelWorldEffect {
    const tierNum = parseInt(event.tier) / 1000

    return {
      type: 'multiBirth',
      intensity: Math.min(event.total * tierNum, 10),
      data: {
        name: event.is_anonymous ? 'Anonymous' : event.user_name,
        count: event.total,
        tier: tierNum,
      },
    }
  }

  /**
   * Handle bits/cheers
   */
  private handleCheer(event: CheerEvent): VaelWorldEffect {
    const intensity = Math.min(event.bits / 100, 10)

    return {
      type: 'resourceShower',
      intensity,
      data: {
        name: event.is_anonymous ? 'Anonymous' : (event.user_name || 'Anonymous'),
        count: event.bits,
        message: event.message,
      },
    }
  }

  /**
   * Handle incoming raid
   */
  private handleRaid(event: RaidEvent): VaelWorldEffect {
    const intensity = Math.min(event.viewers / 50, 10)

    return {
      type: 'aurora',
      intensity,
      data: {
        name: event.from_broadcaster_user_name,
        count: event.viewers,
      },
    }
  }

  /**
   * Handle new follow
   */
  private handleFollow(event: FollowEvent): VaelWorldEffect {
    return {
      type: 'blessing',
      intensity: 1,
      data: {
        name: event.user_name,
      },
    }
  }

  /**
   * Handle channel point redemption
   */
  private handleChannelPoints(event: ChannelPointsRedemptionEvent): VaelWorldEffect {
    // Map different rewards to different effects
    const rewardTitle = event.reward.title.toLowerCase()
    let effectType: VaelWorldEffect['type'] = 'custom'
    let intensity = Math.min(event.reward.cost / 1000, 5)

    if (rewardTitle.includes('aurora') || rewardTitle.includes('cosmic')) {
      effectType = 'aurora'
    } else if (rewardTitle.includes('birth') || rewardTitle.includes('spawn')) {
      effectType = 'birth'
    } else if (rewardTitle.includes('resource') || rewardTitle.includes('energy')) {
      effectType = 'resourceShower'
    }

    return {
      type: effectType,
      intensity,
      data: {
        name: event.user_name,
        customEffect: event.reward.title,
        message: event.user_input,
      },
    }
  }

  // ============================================================================
  // RECONNECTION & HEALTH
  // ============================================================================

  /**
   * Schedule re-subscription after a revocation (with backoff)
   */
  private scheduleResubscribe(eventType: string): void {
    const delay = 5000 + Math.random() * 5000 // 5-10s jitter
    console.log(`[TwitchEventSub] Re-subscribing to ${eventType} in ${Math.round(delay)}ms`)

    setTimeout(async () => {
      const token = await this.getAccessToken()
      if (!token) return

      const version = eventType === EVENTSUB_TYPES.FOLLOW ? '2' : '1'
      const success = await this.createSubscription(eventType, version, token)
      if (success) {
        console.log(`[TwitchEventSub] Re-subscribed to ${eventType} successfully`)
        this.emit('resubscribed', eventType)
      } else {
        this.recordError(`Failed to re-subscribe to ${eventType}`)
        // Retry once more after longer delay
        setTimeout(() => this.scheduleResubscribe(eventType), 30000)
      }
    }, delay)
  }

  /**
   * Clean up stale/revoked subscriptions from previous sessions
   */
  private async cleanupStaleSubscriptions(token: string): Promise<void> {
    if (!this.config) return

    try {
      const response = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': this.config.clientId,
        },
      })

      if (!response.ok) return

      const data = await response.json()
      const subs = data.data || []

      for (const sub of subs) {
        // Delete revoked, failed, or duplicate subscriptions pointing to our callback
        if (
          sub.transport?.callback === this.config.webhookCallbackUrl &&
          (sub.status !== 'enabled' || sub.status === 'webhook_callback_verification_pending')
        ) {
          await this.deleteSubscription(sub.id)
        }
      }
    } catch (error) {
      console.warn('[TwitchEventSub] Could not clean stale subscriptions:', (error as Error).message)
    }
  }

  /**
   * Periodic health check: verify subscriptions are still active
   */
  private startHealthCheck(): void {
    if (this.healthCheckInterval) return

    this.healthCheckInterval = setInterval(async () => {
      const token = await this.getAccessToken()
      if (!token || !this.config) return

      try {
        const response = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': this.config.clientId,
          },
        })

        if (!response.ok) return

        const data = await response.json()
        const subs: { id: string; type: string; status: string; created_at: string }[] = data.data || []

        // Update active subscriptions map
        this.stats.activeSubscriptions.clear()
        for (const sub of subs) {
          if (sub.status === 'enabled') {
            this.stats.activeSubscriptions.set(sub.id, {
              id: sub.id,
              type: sub.type,
              status: sub.status,
              createdAt: sub.created_at,
            })
          }
        }

        // Check for missing subscriptions and re-create them
        const activeTypes = new Set(subs.filter(s => s.status === 'enabled').map(s => s.type))
        const requiredTypes = Object.values(EVENTSUB_TYPES)

        for (const required of requiredTypes) {
          if (!activeTypes.has(required)) {
            console.warn(`[TwitchEventSub] Missing subscription for ${required}, re-subscribing`)
            this.scheduleResubscribe(required)
          }
        }

        this.emit('healthCheck', { activeCount: this.stats.activeSubscriptions.size, total: requiredTypes.length })
      } catch (error) {
        this.recordError(`Health check failed: ${(error as Error).message}`)
      }
    }, 5 * 60 * 1000) // Every 5 minutes
  }

  /**
   * Record an error with timestamp (keep last 50)
   */
  private recordError(message: string): void {
    console.error(`[TwitchEventSub] ${message}`)
    this.stats.errors.push({ timestamp: Date.now(), message })
    if (this.stats.errors.length > 50) {
      this.stats.errors = this.stats.errors.slice(-50)
    }
    this.emit('error', message)
  }

  // ============================================================================
  // CLEANUP
  // ============================================================================

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      const now = Date.now()
      const expiredThreshold = now - PROCESSED_MESSAGE_TTL_MS

      for (const [messageId, timestamp] of this.processedMessages) {
        if (timestamp < expiredThreshold) {
          this.processedMessages.delete(messageId)
        }
      }
    }, 60000) // Every minute
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
      this.cleanupInterval = null
    }
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval)
      this.healthCheckInterval = null
    }
    this.processedMessages.clear()
    this.stats.activeSubscriptions.clear()
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let eventSubInstance: TwitchEventSub | null = null

export function getTwitchEventSub(): TwitchEventSub {
  if (!eventSubInstance) {
    eventSubInstance = new TwitchEventSub()
  }
  return eventSubInstance
}

export default TwitchEventSub
