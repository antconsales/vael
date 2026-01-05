/**
 * VAEL - Camera Director AI
 *
 * LLM-powered camera direction system.
 * Uses Gemini to make intelligent, story-driven camera decisions
 * every few seconds instead of random decisions every frame.
 *
 * GOALS:
 * - Smooth, intentional camera movements
 * - Story-driven shot selection
 * - Hold shots for meaningful durations
 * - Create cinematic feel like a documentary
 */

import { LLMWorldContext } from './LLMBridge'

// ============================================================================
// TYPES
// ============================================================================

export interface CameraShot {
  type: ShotType
  target: {
    x: number      // World X position (0-80)
    y: number      // World Y position (0-60)
    animaId?: string  // Optional: ID of Anima to follow
  }
  zoom: number     // Zoom level (0.3 = wide, 1.5 = close)
  tilt: number     // 3D vertical angle (-30 to 45 degrees)
  orbit: number    // 3D horizontal angle (-30 to 30 degrees)
  duration: number // How many ticks to hold this shot (300-800)
  reason: string   // Why this shot was chosen
}

export type ShotType =
  | 'panoramic'      // Wide establishing shot
  | 'aerial'         // Bird's eye view
  | 'tracking'       // Following a specific Anima
  | 'group'          // Shot of multiple Animae together
  | 'close_up'       // Close on dramatic event
  | 'wander'         // Slow exploration pan
  | 'sweeping'       // Cinematic sweep across world

export interface CameraDirectorConfig {
  apiKey: string
  model?: string
  callIntervalTicks?: number  // How often to ask LLM (default: 400 = ~6 seconds)
  fallbackMode?: boolean      // Use rule-based fallback if LLM fails
}

// ============================================================================
// CAMERA DIRECTOR AI
// ============================================================================

export class CameraDirectorAI {
  private apiKey: string
  private model: string
  private callInterval: number
  private fallbackMode: boolean

  private currentShot: CameraShot | null = null
  private lastCallTick = 0
  private shotStartTick = 0
  private requestInProgress = false

  // Rate limiting - Balance between responsiveness and quota
  private lastRequestTime = 0
  private minRequestInterval = 5000 // Minimum 5 seconds between requests
  private maxConsecutiveErrors = 3 // Cap error backoff
  private consecutiveErrors = 0
  private rateLimitedUntil = 0 // Timestamp when rate limit expires

  constructor(config: CameraDirectorConfig) {
    this.apiKey = config.apiKey
    this.model = config.model || 'gemini-2.0-flash-exp'
    this.callInterval = config.callIntervalTicks || 400
    this.fallbackMode = config.fallbackMode ?? true

    // Start with a default panoramic shot
    this.currentShot = {
      type: 'panoramic',
      target: { x: 40, y: 30 },
      zoom: 0.4,
      tilt: 30,
      orbit: 0,
      duration: 500,
      reason: 'Initial establishing shot'
    }
  }

  /**
   * Get the current camera shot.
   * Called every frame for smooth transitions.
   */
  getCurrentShot(): CameraShot | null {
    return this.currentShot
  }

  /**
   * Update camera director.
   * Only calls LLM periodically, not every frame.
   */
  async update(
    context: LLMWorldContext,
    currentTick: number
  ): Promise<CameraShot | null> {
    // Check if current shot has finished
    const shotElapsed = currentTick - this.shotStartTick
    const shotDuration = this.currentShot?.duration || 0

    // Not time for a new shot yet
    if (shotElapsed < shotDuration * 0.8) {
      return this.currentShot
    }

    const now = Date.now()

    // Check if we're rate limited
    if (now < this.rateLimitedUntil) {
      // Use fallback while rate limited
      if (shotElapsed >= shotDuration * 0.9) {
        this.currentShot = this.generateFallbackShot(context, currentTick)
        this.shotStartTick = currentTick
      }
      return this.currentShot
    }

    // Rate limit: don't call too frequently
    // Increase interval after errors, but cap the backoff
    const cappedErrors = Math.min(this.consecutiveErrors, this.maxConsecutiveErrors)
    const effectiveInterval = this.minRequestInterval * (1 + cappedErrors * 0.5)
    if (now - this.lastRequestTime < effectiveInterval) {
      return this.currentShot
    }

    // Avoid concurrent requests
    if (this.requestInProgress) {
      return this.currentShot
    }

    // Time to get a new shot from LLM
    this.requestInProgress = true
    this.lastRequestTime = now

    try {
      const newShot = await this.requestNewShot(context, currentTick)
      if (newShot) {
        this.currentShot = newShot
        this.shotStartTick = currentTick
        this.consecutiveErrors = 0 // Reset on success
        console.log('[CameraDirectorAI] New shot:', newShot.type, newShot.reason)
      }
    } catch (error) {
      this.consecutiveErrors++
      console.warn('[CameraDirectorAI] Error getting shot (attempt', this.consecutiveErrors, '), using fallback:', error)
      if (this.fallbackMode) {
        this.currentShot = this.generateFallbackShot(context, currentTick)
        this.shotStartTick = currentTick
      }
    } finally {
      this.requestInProgress = false
    }

    return this.currentShot
  }

  /**
   * Request a new shot from Gemini LLM.
   */
  private async requestNewShot(
    context: LLMWorldContext,
    currentTick: number
  ): Promise<CameraShot | null> {
    const prompt = this.buildPrompt(context, currentTick)

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 300,
            },
          }),
        }
      )

      if (!response.ok) {
        const error = await response.text()

        // FIX: Quieter error logging
        if (response.status === 429) {
          const retryMatch = error.match(/retry in ([\d.]+)s/)
          const retrySeconds = retryMatch ? parseFloat(retryMatch[1]) : 30
          this.rateLimitedUntil = Date.now() + (retrySeconds * 1000) + 5000
          console.warn('[CameraDirectorAI] Rate limited - fallback for', Math.round(retrySeconds + 5), 's')
        } else if (response.status === 404) {
          console.warn('[CameraDirectorAI] Model not found')
        }

        return null
      }

      const data = await response.json()
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

      // Parse JSON from response
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        return this.validateAndNormalizeShot(parsed, context)
      }

      return null
    } catch (error) {
      console.error('[CameraDirectorAI] Request failed:', error)
      return null
    }
  }

  /**
   * Build prompt for Gemini.
   */
  private buildPrompt(context: LLMWorldContext, currentTick: number): string {
    const worldWidth = 80
    const worldHeight = 60

    // Build protagonists info
    let protagonistsInfo = ''
    if (context.protagonists.length > 0) {
      protagonistsInfo = '\nNOTABLE ANIMAE:\n'
      for (const p of context.protagonists.slice(0, 5)) {
        // Estimate position from zone
        const pos = this.estimatePositionFromZone(p.zone, worldWidth, worldHeight)
        protagonistsInfo += `- ${p.name} (${p.role}): energy ${Math.round(p.energy)}%, ${p.emotion}, at ~(${pos.x}, ${pos.y})\n`
      }
    }

    // Recent events
    let eventsInfo = ''
    if (context.recentEvents.length > 0) {
      eventsInfo = '\nRECENT EVENTS:\n'
      for (const e of context.recentEvents.slice(0, 5)) {
        eventsInfo += `- ${e.type}: ${e.description} (importance: ${e.importance})\n`
      }
    }

    return `You are a documentary camera director for VAEL, an alien world with creatures called Animae.

WORLD INFO:
- World size: ${worldWidth}x${worldHeight}
- Population: ${context.population} Animae
- Era: ${context.eraName}
- Mood: ${context.currentMood.dominant}
- Time: ${context.cycle}, ${context.season}
${protagonistsInfo}${eventsInfo}

CURRENT SHOT: ${this.currentShot?.type || 'none'} - ${this.currentShot?.reason || 'starting'}

YOUR TASK: Choose the next camera shot. Consider:
- What's interesting happening right now?
- Should we show the whole world (panoramic) or focus on something?
- If there's a dramatic event, maybe a close-up
- If peaceful, a slow sweeping shot or aerial view
- Vary shot types - don't repeat the same type twice
- Hold shots for 4-10 seconds (400-600 ticks)

Reply ONLY with valid JSON:
{
  "type": "panoramic|aerial|tracking|group|close_up|wander|sweeping",
  "target": { "x": 0-${worldWidth}, "y": 0-${worldHeight} },
  "zoom": 0.3 to 1.2,
  "tilt": -20 to 40,
  "orbit": -25 to 25,
  "duration": 400 to 700,
  "reason": "brief explanation"
}

JSON:`
  }

  /**
   * Validate and normalize a shot from LLM response.
   */
  private validateAndNormalizeShot(
    raw: Record<string, unknown>,
    context: LLMWorldContext
  ): CameraShot {
    const worldWidth = 80
    const worldHeight = 60

    // Validate and clamp values
    const type = this.validateShotType(raw.type as string)
    const target = raw.target as { x?: number; y?: number; animaId?: string } || {}
    const x = Math.max(0, Math.min(worldWidth, Number(target.x) || worldWidth / 2))
    const y = Math.max(0, Math.min(worldHeight, Number(target.y) || worldHeight / 2))

    return {
      type,
      target: { x, y, animaId: target.animaId as string | undefined },
      zoom: Math.max(0.25, Math.min(1.5, Number(raw.zoom) || 0.5)),
      tilt: Math.max(-30, Math.min(45, Number(raw.tilt) || 20)),
      orbit: Math.max(-30, Math.min(30, Number(raw.orbit) || 0)),
      duration: Math.max(300, Math.min(800, Number(raw.duration) || 500)),
      reason: String(raw.reason || 'Camera decision'),
    }
  }

  private validateShotType(type: string): ShotType {
    const validTypes: ShotType[] = ['panoramic', 'aerial', 'tracking', 'group', 'close_up', 'wander', 'sweeping']
    if (validTypes.includes(type as ShotType)) {
      return type as ShotType
    }
    return 'panoramic'
  }

  private estimatePositionFromZone(zone: string, w: number, h: number): { x: number; y: number } {
    switch (zone) {
      case 'Nexus': return { x: w * 0.22, y: h * 0.5 }
      case 'Grove': return { x: w * 0.7, y: h * 0.42 }
      case 'Depths': return { x: w * 0.5, y: h * 0.77 }
      case 'Peaks': return { x: w * 0.5, y: h * 0.17 }
      default: return { x: w / 2, y: h / 2 }
    }
  }

  /**
   * Generate a fallback shot using rules (no LLM).
   * ENHANCED: More dynamic with better variety and tracking
   */
  private generateFallbackShot(context: LLMWorldContext, currentTick: number): CameraShot {
    const worldWidth = 80
    const worldHeight = 60

    // Cycle through shot types with randomness
    const shotTypes: ShotType[] = ['panoramic', 'aerial', 'sweeping', 'wander', 'tracking', 'group']
    const currentTypeIndex = shotTypes.indexOf(this.currentShot?.type || 'panoramic')
    // Add some randomness to prevent predictable patterns
    const randomOffset = Math.random() > 0.7 ? 2 : 1
    const nextType = shotTypes[(currentTypeIndex + randomOffset) % shotTypes.length]

    // Base shot on world state
    let targetX = worldWidth / 2
    let targetY = worldHeight / 2
    let zoom = 0.5
    let tilt = 25
    let orbit = 0
    let reason = `Fallback: ${context.currentMood.dominant} mood`

    // Time-based variation for continuous movement
    const timePhase = currentTick * 0.0001

    switch (nextType) {
      case 'panoramic':
        zoom = 0.35 + Math.sin(timePhase * 3) * 0.05
        tilt = 30 + Math.sin(timePhase * 7) * 10
        orbit = Math.sin(timePhase * 5) * 20
        reason = 'Panoramic view of the world'
        break

      case 'aerial':
        targetX = worldWidth / 2 + Math.sin(timePhase * 4) * 15
        targetY = worldHeight / 2 + Math.cos(timePhase * 3) * 10
        zoom = 0.28
        tilt = 50 + Math.sin(timePhase * 2) * 5
        orbit = Math.sin(timePhase * 6) * 10
        reason = 'Bird\'s eye view'
        break

      case 'sweeping':
        targetX = worldWidth / 2 + Math.sin(timePhase * 2) * 25
        targetY = worldHeight / 2 + Math.cos(timePhase * 1.5) * 15
        zoom = 0.4
        tilt = 15 + Math.sin(timePhase * 4) * 10
        orbit = Math.sin(timePhase * 3) * 25
        reason = 'Cinematic sweep'
        break

      case 'wander':
        targetX = worldWidth / 2 + Math.sin(timePhase * 1.5) * 30
        targetY = worldHeight / 2 + Math.cos(timePhase * 2) * 20
        zoom = 0.5 + Math.sin(timePhase * 5) * 0.1
        tilt = 20 + Math.sin(timePhase * 3) * 8
        orbit = Math.sin(timePhase * 4) * 15
        reason = 'Exploring the world'
        break

      case 'tracking':
        // Track an interesting Anima if available
        if (context.protagonists.length > 0) {
          const protagonist = context.protagonists[0]
          const pos = this.estimatePositionFromZone(protagonist.zone, worldWidth, worldHeight)
          targetX = pos.x
          targetY = pos.y
          zoom = 0.7
          tilt = 10 + Math.sin(timePhase * 6) * 5
          orbit = Math.sin(timePhase * 4) * 12
          reason = `Following ${protagonist.name}`
        } else {
          // Fallback to center
          zoom = 0.5
          tilt = 20
          orbit = Math.sin(timePhase * 5) * 15
          reason = 'Searching for subjects'
        }
        break

      case 'group':
        if (context.protagonists.length > 0) {
          // Average position of protagonists
          let sumX = 0, sumY = 0
          for (const p of context.protagonists.slice(0, 3)) {
            const pos = this.estimatePositionFromZone(p.zone, worldWidth, worldHeight)
            sumX += pos.x
            sumY += pos.y
          }
          const count = Math.min(context.protagonists.length, 3)
          targetX = sumX / count
          targetY = sumY / count
          zoom = 0.55
          tilt = 15 + Math.sin(timePhase * 4) * 5
          orbit = Math.sin(timePhase * 3) * 10
          reason = 'Observing a group'
        } else {
          zoom = 0.5
          tilt = 25
          orbit = 0
          reason = 'Group overview'
        }
        break
    }

    // Shorter durations for more dynamic feel
    const baseDuration = 350 + Math.random() * 150

    return {
      type: nextType,
      target: { x: targetX, y: targetY },
      zoom,
      tilt,
      orbit,
      duration: baseDuration,
      reason
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

/**
 * Create a Camera Director AI instance.
 */
export function createCameraDirectorAI(config: CameraDirectorConfig): CameraDirectorAI {
  return new CameraDirectorAI(config)
}
