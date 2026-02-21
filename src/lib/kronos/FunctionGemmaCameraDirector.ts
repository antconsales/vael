/**
 * VAEL - FunctionGemma Camera Director
 *
 * Offline replacement for CameraDirectorAI (Gemini-based).
 * Uses FunctionGemma (270M) to make intelligent, story-driven camera
 * decisions entirely locally - no API keys, no network, no latency.
 *
 * HOW IT WORKS:
 * 1. Receives world context (protagonists, events, mood)
 * 2. Builds a compact prompt with function schemas
 * 3. FunctionGemma outputs: call:set_camera_shot{type:tracking, target_x:35, ...}
 * 4. Parser extracts structured CameraShot
 * 5. Validator clamps all values to safe ranges
 * 6. Fallback to rule-based if model unavailable
 *
 * PERFORMANCE:
 * - FunctionGemma: ~0.3s time-to-first-token, 125 tok/s decode
 * - Via Ollama: <200ms typical response (short outputs)
 * - Called every 5-10 seconds (not every frame)
 */

import type { CameraShot, ShotType, CameraDirectorConfig } from './CameraDirectorAI'
import type { LLMWorldContext } from './LLMBridge'
import {
  FunctionGemmaEngine,
  createFunctionGemmaEngine,
  type FunctionSchema,
  type FunctionCall,
  type FunctionGemmaConfig,
} from './FunctionGemmaEngine'

// ============================================================================
// CAMERA FUNCTION SCHEMAS
// ============================================================================

/**
 * Function schemas for camera control.
 * FunctionGemma will choose the best shot based on world context.
 */
const CAMERA_FUNCTION_SCHEMAS: FunctionSchema[] = [
  {
    type: 'function',
    function: {
      name: 'set_panoramic_shot',
      description: 'Wide establishing shot showing the entire world. Use for calm moments, transitions between scenes, or to show population spread.',
      parameters: {
        type: 'object',
        properties: {
          target_x: { type: 'number', description: 'World X position to center on (0-80)', minimum: 0, maximum: 80 },
          target_y: { type: 'number', description: 'World Y position to center on (0-60)', minimum: 0, maximum: 60 },
          tilt: { type: 'number', description: 'Vertical camera angle in degrees (20-40)', minimum: 20, maximum: 40 },
          orbit: { type: 'number', description: 'Horizontal camera angle in degrees (-25 to 25)', minimum: -25, maximum: 25 },
          duration: { type: 'number', description: 'How long to hold shot in ticks (400-700)', minimum: 400, maximum: 700 },
        },
        required: ['target_x', 'target_y'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_aerial_shot',
      description: 'Bird\'s eye view from above. Use to show spatial relationships, migrations, or the overall state of the world.',
      parameters: {
        type: 'object',
        properties: {
          target_x: { type: 'number', description: 'World X position (0-80)', minimum: 0, maximum: 80 },
          target_y: { type: 'number', description: 'World Y position (0-60)', minimum: 0, maximum: 60 },
          tilt: { type: 'number', description: 'Vertical angle (35-50)', minimum: 35, maximum: 50 },
          orbit: { type: 'number', description: 'Horizontal angle (-15 to 15)', minimum: -15, maximum: 15 },
          duration: { type: 'number', description: 'Hold duration in ticks (400-600)', minimum: 400, maximum: 600 },
        },
        required: ['target_x', 'target_y'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_tracking_shot',
      description: 'Follow a specific creature. Use when an Anima is doing something interesting: creating, bonding, dying, fighting, or has critical energy.',
      parameters: {
        type: 'object',
        properties: {
          target_x: { type: 'number', description: 'Anima X position (0-80)', minimum: 0, maximum: 80 },
          target_y: { type: 'number', description: 'Anima Y position (0-60)', minimum: 0, maximum: 60 },
          anima_name: { type: 'string', description: 'Name of the Anima to track' },
          tilt: { type: 'number', description: 'Vertical angle (5-15)', minimum: 5, maximum: 15 },
          orbit: { type: 'number', description: 'Horizontal angle (-15 to 15)', minimum: -15, maximum: 15 },
          duration: { type: 'number', description: 'Hold duration in ticks (400-700)', minimum: 400, maximum: 700 },
        },
        required: ['target_x', 'target_y'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_group_shot',
      description: 'Frame multiple creatures together. Use when a group is gathering, socializing, or a significant social event is happening.',
      parameters: {
        type: 'object',
        properties: {
          target_x: { type: 'number', description: 'Group center X (0-80)', minimum: 0, maximum: 80 },
          target_y: { type: 'number', description: 'Group center Y (0-60)', minimum: 0, maximum: 60 },
          tilt: { type: 'number', description: 'Vertical angle (10-20)', minimum: 10, maximum: 20 },
          orbit: { type: 'number', description: 'Horizontal angle (-15 to 15)', minimum: -15, maximum: 15 },
          duration: { type: 'number', description: 'Hold duration in ticks (400-600)', minimum: 400, maximum: 600 },
        },
        required: ['target_x', 'target_y'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_close_up_shot',
      description: 'Dramatic close-up on a single event or creature. Use for births, transcendence, bonding, fighting, or any high-importance event.',
      parameters: {
        type: 'object',
        properties: {
          target_x: { type: 'number', description: 'Event X position (0-80)', minimum: 0, maximum: 80 },
          target_y: { type: 'number', description: 'Event Y position (0-60)', minimum: 0, maximum: 60 },
          tilt: { type: 'number', description: 'Vertical angle (-10 to 15)', minimum: -10, maximum: 15 },
          orbit: { type: 'number', description: 'Horizontal angle (-20 to 20)', minimum: -20, maximum: 20 },
          duration: { type: 'number', description: 'Hold duration in ticks (300-500)', minimum: 300, maximum: 500 },
        },
        required: ['target_x', 'target_y'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_sweeping_shot',
      description: 'Slow cinematic sweep across the world. Use for transitions, peaceful moments, or to show the passage of time.',
      parameters: {
        type: 'object',
        properties: {
          target_x: { type: 'number', description: 'Sweep destination X (0-80)', minimum: 0, maximum: 80 },
          target_y: { type: 'number', description: 'Sweep destination Y (0-60)', minimum: 0, maximum: 60 },
          tilt: { type: 'number', description: 'Vertical angle (10-25)', minimum: 10, maximum: 25 },
          orbit: { type: 'number', description: 'Horizontal angle (-25 to 25)', minimum: -25, maximum: 25 },
          duration: { type: 'number', description: 'Hold duration in ticks (500-700)', minimum: 500, maximum: 700 },
        },
        required: ['target_x', 'target_y'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_wander_shot',
      description: 'Slow exploration pan through interesting areas. Use when the world is calm and there\'s no specific event to focus on.',
      parameters: {
        type: 'object',
        properties: {
          target_x: { type: 'number', description: 'Area to explore X (0-80)', minimum: 0, maximum: 80 },
          target_y: { type: 'number', description: 'Area to explore Y (0-60)', minimum: 0, maximum: 60 },
          tilt: { type: 'number', description: 'Vertical angle (10-25)', minimum: 10, maximum: 25 },
          orbit: { type: 'number', description: 'Horizontal angle (-20 to 20)', minimum: -20, maximum: 20 },
          duration: { type: 'number', description: 'Hold duration in ticks (400-600)', minimum: 400, maximum: 600 },
        },
        required: ['target_x', 'target_y'],
      },
    },
  },
]

/** Map function names to ShotType */
const FUNCTION_TO_SHOT_TYPE: Record<string, ShotType> = {
  set_panoramic_shot: 'panoramic',
  set_aerial_shot: 'aerial',
  set_tracking_shot: 'tracking',
  set_group_shot: 'group',
  set_close_up_shot: 'close_up',
  set_sweeping_shot: 'sweeping',
  set_wander_shot: 'wander',
}

/** Default zoom levels per shot type */
const SHOT_TYPE_ZOOM: Record<ShotType, number> = {
  panoramic: 0.4,
  aerial: 0.28,
  tracking: 0.7,
  group: 0.55,
  close_up: 1.2,
  sweeping: 0.4,
  wander: 0.5,
}

// ============================================================================
// FUNCTIONGEMMA CAMERA DIRECTOR
// ============================================================================

export interface FunctionGemmaCameraConfig {
  /** FunctionGemma engine config */
  engineConfig?: Partial<FunctionGemmaConfig>
  /** How often to request new shots (ticks). Default: 400 (~6 seconds) */
  callIntervalTicks?: number
  /** Use rule-based fallback if FunctionGemma fails. Default: true */
  fallbackMode?: boolean
  /** Enable debug logging. Default: false */
  debug?: boolean
}

export class FunctionGemmaCameraDirector {
  private engine: FunctionGemmaEngine | null = null
  private engineInitPromise: Promise<void> | null = null

  private callInterval: number
  private fallbackMode: boolean
  private debug: boolean
  private engineConfig: Partial<FunctionGemmaConfig>

  private currentShot: CameraShot | null = null
  private shotStartTick = 0
  private lastCallTick = 0
  private requestInProgress = false
  private previousShotType: ShotType | null = null

  // Stats
  private stats = {
    totalCalls: 0,
    functionGemmaCalls: 0,
    fallbackCalls: 0,
    averageLatencyMs: 0,
    errors: 0,
  }

  constructor(config: FunctionGemmaCameraConfig = {}) {
    this.callInterval = config.callIntervalTicks || 400
    this.fallbackMode = config.fallbackMode ?? true
    this.debug = config.debug ?? false
    this.engineConfig = config.engineConfig || {}

    // Start with a default panoramic shot
    this.currentShot = {
      type: 'panoramic',
      target: { x: 40, y: 30 },
      zoom: 0.4,
      tilt: 30,
      orbit: 0,
      duration: 500,
      reason: 'Initial establishing shot',
    }

    // Initialize engine asynchronously
    this.engineInitPromise = this.initEngine()
  }

  /**
   * Get the current camera shot.
   */
  getCurrentShot(): CameraShot | null {
    return this.currentShot
  }

  /**
   * Update camera director. Only calls FunctionGemma periodically.
   * Drop-in compatible with CameraDirectorAI.update()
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

    // Avoid concurrent requests
    if (this.requestInProgress) {
      return this.currentShot
    }

    // Time for a new shot
    this.requestInProgress = true
    this.stats.totalCalls++

    try {
      // Wait for engine to be ready
      if (this.engineInitPromise) {
        await this.engineInitPromise
        this.engineInitPromise = null
      }

      let newShot: CameraShot | null = null

      // Try FunctionGemma first
      if (this.engine?.isReady()) {
        newShot = await this.requestFunctionGemmaShot(context, currentTick)
        if (newShot) {
          this.stats.functionGemmaCalls++
        }
      }

      // Fallback to rule-based
      if (!newShot && this.fallbackMode) {
        newShot = this.generateFallbackShot(context, currentTick)
        this.stats.fallbackCalls++
      }

      if (newShot) {
        this.previousShotType = this.currentShot?.type || null
        this.currentShot = newShot
        this.shotStartTick = currentTick

        if (this.debug) {
          console.log(
            '[FGCameraDirector] New shot:',
            newShot.type,
            '-',
            newShot.reason,
            `(${this.engine?.isReady() ? 'FunctionGemma' : 'fallback'})`
          )
        }
      }
    } catch (error) {
      this.stats.errors++
      if (this.debug) {
        console.warn('[FGCameraDirector] Error:', error)
      }

      // Always fall back
      if (this.fallbackMode) {
        this.currentShot = this.generateFallbackShot(context, currentTick)
        this.shotStartTick = currentTick
        this.stats.fallbackCalls++
      }
    } finally {
      this.requestInProgress = false
    }

    return this.currentShot
  }

  /**
   * Get director stats.
   */
  getStats() {
    return {
      ...this.stats,
      engineStatus: this.engine?.getStatus() || null,
    }
  }

  // --------------------------------------------------------------------------
  // PRIVATE METHODS
  // --------------------------------------------------------------------------

  private async initEngine(): Promise<void> {
    try {
      this.engine = await createFunctionGemmaEngine({
        ...this.engineConfig,
        temperature: 0.3, // Low temp for consistent camera decisions
        maxTokens: 128,   // Camera calls are short
        debug: this.debug,
      })
      this.engine.registerFunctions(CAMERA_FUNCTION_SCHEMAS)
    } catch (error) {
      console.warn('[FGCameraDirector] Engine init failed, using fallback:', error)
      this.engine = null
    }
  }

  /**
   * Request a new camera shot from FunctionGemma.
   */
  private async requestFunctionGemmaShot(
    context: LLMWorldContext,
    currentTick: number
  ): Promise<CameraShot | null> {
    if (!this.engine) return null

    const systemPrompt = this.buildSystemPrompt()
    const userMessage = this.buildUserMessage(context, currentTick)

    const calls = await this.engine.call(systemPrompt, userMessage)

    if (calls.length === 0) return null

    // Prefer a call with a different shot type than previous (variety)
    if (calls.length > 1 && this.previousShotType) {
      const different = calls.find(c => FUNCTION_TO_SHOT_TYPE[c.name] !== this.previousShotType)
      if (different) return this.functionCallToShot(different, context)
    }

    // Take the first function call
    return this.functionCallToShot(calls[0], context)
  }

  /**
   * Build the system prompt for FunctionGemma.
   * Kept minimal since FunctionGemma is optimized for function calling, not chat.
   */
  private buildSystemPrompt(): string {
    return `You are a camera director. Call exactly ONE function to set the next camera shot. Pick the most dramatic or interesting subject. Do NOT repeat the previous shot type.`
  }

  /**
   * Build a compact user message with world context.
   * FunctionGemma works best with concise, structured input.
   */
  private buildUserMessage(context: LLMWorldContext, currentTick: number): string {
    const parts: string[] = []

    // World state (compact)
    parts.push(`World: ${context.population} Animae, mood=${context.currentMood.dominant}, ${context.cycle}, era="${context.eraName}"`)

    // Previous shot (for variety)
    if (this.currentShot) {
      parts.push(`Previous shot: ${this.currentShot.type} at (${Math.round(this.currentShot.target.x)},${Math.round(this.currentShot.target.y)})`)
    }

    // Notable Animae (top 3, compact)
    if (context.protagonists.length > 0) {
      const animaeInfo = context.protagonists.slice(0, 3).map(p => {
        const pos = this.estimatePositionFromZone(p.zone)
        return `${p.name}(${p.state},${p.emotion},energy=${Math.round(p.energy)}%,pos=${pos.x},${pos.y})`
      })
      parts.push(`Animae: ${animaeInfo.join('; ')}`)
    }

    // Recent events (top 3, compact)
    if (context.recentEvents.length > 0) {
      const eventsInfo = context.recentEvents.slice(0, 3).map(e =>
        `${e.type}(importance=${e.importance}): ${e.description.slice(0, 50)}`
      )
      parts.push(`Events: ${eventsInfo.join('; ')}`)
    }

    // Instruction
    parts.push('Choose the best camera shot for this moment.')

    return parts.join('\n')
  }

  /**
   * Convert a FunctionGemma function call into a CameraShot.
   */
  private functionCallToShot(call: FunctionCall, context: LLMWorldContext): CameraShot | null {
    const shotType = FUNCTION_TO_SHOT_TYPE[call.name]
    if (!shotType) {
      if (this.debug) {
        console.warn('[FGCameraDirector] Unknown function:', call.name)
      }
      return null
    }

    const args = call.arguments
    const worldWidth = 80
    const worldHeight = 60

    // Extract and validate parameters
    const targetX = clamp(Number(args.target_x) || worldWidth / 2, 0, worldWidth)
    const targetY = clamp(Number(args.target_y) || worldHeight / 2, 0, worldHeight)
    const tilt = clamp(Number(args.tilt) || 20, -30, 50)
    const orbit = clamp(Number(args.orbit) || 0, -30, 30)
    const duration = clamp(Number(args.duration) || 500, 300, 800)
    const zoom = SHOT_TYPE_ZOOM[shotType]

    // Build reason
    const animaName = args.anima_name ? ` ${args.anima_name}` : ''
    const reason = `FunctionGemma: ${shotType}${animaName}`

    return {
      type: shotType,
      target: { x: targetX, y: targetY },
      zoom,
      tilt,
      orbit,
      duration,
      reason,
    }
  }

  /**
   * Generate a fallback shot using rules (no model needed).
   * Enhanced version that considers world context.
   */
  private generateFallbackShot(context: LLMWorldContext, currentTick: number): CameraShot {
    const worldWidth = 80
    const worldHeight = 60
    const timePhase = currentTick * 0.0001

    // Pick a shot type different from the last one
    const allTypes: ShotType[] = ['panoramic', 'aerial', 'sweeping', 'wander', 'tracking', 'group', 'close_up']
    const availableTypes = allTypes.filter(t => t !== this.previousShotType)
    const shotType = this.selectFallbackShotType(context, availableTypes)

    let targetX = worldWidth / 2
    let targetY = worldHeight / 2
    let zoom = SHOT_TYPE_ZOOM[shotType]
    let tilt = 20
    let orbit = 0
    let reason = `Fallback: ${context.currentMood.dominant} mood`

    // Event-driven targeting
    const hasImportantEvent = context.recentEvents.some(e => e.importance >= 70)

    switch (shotType) {
      case 'panoramic':
        tilt = 30 + Math.sin(timePhase * 7) * 10
        orbit = Math.sin(timePhase * 5) * 20
        reason = 'Panoramic view'
        break

      case 'aerial':
        targetX = worldWidth / 2 + Math.sin(timePhase * 4) * 15
        targetY = worldHeight / 2 + Math.cos(timePhase * 3) * 10
        tilt = 45
        orbit = Math.sin(timePhase * 6) * 10
        reason = 'Bird\'s eye view'
        break

      case 'tracking':
        if (context.protagonists.length > 0) {
          // Track the most interesting protagonist
          const p = context.protagonists[0]
          const pos = this.estimatePositionFromZone(p.zone)
          targetX = pos.x
          targetY = pos.y
          tilt = 10
          orbit = Math.sin(timePhase * 4) * 12
          reason = `Following ${p.name}`
        }
        break

      case 'group':
        if (context.protagonists.length >= 2) {
          const positions = context.protagonists.slice(0, 3).map(p =>
            this.estimatePositionFromZone(p.zone)
          )
          targetX = positions.reduce((s, p) => s + p.x, 0) / positions.length
          targetY = positions.reduce((s, p) => s + p.y, 0) / positions.length
          tilt = 15
          orbit = Math.sin(timePhase * 3) * 10
          reason = 'Observing group'
        }
        break

      case 'close_up':
        if (hasImportantEvent) {
          const event = context.recentEvents.find(e => e.importance >= 70)
          if (event && context.protagonists.length > 0) {
            const pos = this.estimatePositionFromZone(context.protagonists[0].zone)
            targetX = pos.x
            targetY = pos.y
            reason = `Close-up: ${event.type}`
          }
        } else if (context.protagonists.length > 0) {
          const pos = this.estimatePositionFromZone(context.protagonists[0].zone)
          targetX = pos.x
          targetY = pos.y
          reason = `Close-up on ${context.protagonists[0].name}`
        }
        tilt = 5
        orbit = Math.sin(timePhase * 5) * 15
        break

      case 'sweeping':
        targetX = worldWidth / 2 + Math.sin(timePhase * 2) * 25
        targetY = worldHeight / 2 + Math.cos(timePhase * 1.5) * 15
        tilt = 15
        orbit = Math.sin(timePhase * 3) * 25
        reason = 'Cinematic sweep'
        break

      case 'wander':
        targetX = worldWidth / 2 + Math.sin(timePhase * 1.5) * 30
        targetY = worldHeight / 2 + Math.cos(timePhase * 2) * 20
        tilt = 20
        orbit = Math.sin(timePhase * 4) * 15
        reason = 'Exploring'
        break
    }

    return {
      type: shotType,
      target: { x: targetX, y: targetY },
      zoom,
      tilt,
      orbit,
      duration: 350 + Math.random() * 200,
      reason,
    }
  }

  /**
   * Select the best fallback shot type based on context.
   */
  private selectFallbackShotType(context: LLMWorldContext, available: ShotType[]): ShotType {
    const hasEvents = context.recentEvents.some(e => e.importance >= 70)
    const hasManyAnimae = context.protagonists.length >= 3
    const mood = context.currentMood.dominant

    // Prioritize based on what's happening
    if (hasEvents && available.includes('close_up')) return 'close_up'
    if (hasManyAnimae && available.includes('group')) return 'group'
    if (mood === 'tense' && available.includes('tracking')) return 'tracking'
    if (mood === 'peaceful' && available.includes('sweeping')) return 'sweeping'
    if (mood === 'thriving' && available.includes('aerial')) return 'aerial'

    // Random from available
    return available[Math.floor(Math.random() * available.length)]
  }

  private estimatePositionFromZone(zone: string): { x: number; y: number } {
    const w = 80, h = 60
    switch (zone) {
      case 'Nexus': return { x: w * 0.22, y: h * 0.5 }
      case 'Grove': return { x: w * 0.7, y: h * 0.42 }
      case 'Depths': return { x: w * 0.5, y: h * 0.77 }
      case 'Peaks': return { x: w * 0.5, y: h * 0.17 }
      default: return { x: w / 2, y: h / 2 }
    }
  }
}

// ============================================================================
// UTILS
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

// ============================================================================
// FACTORY
// ============================================================================

/**
 * Create a FunctionGemma Camera Director.
 * Drop-in replacement for CameraDirectorAI.
 */
export function createFunctionGemmaCameraDirector(
  config?: FunctionGemmaCameraConfig
): FunctionGemmaCameraDirector {
  return new FunctionGemmaCameraDirector(config)
}

/**
 * Create a camera director from environment variables.
 *
 * VAEL_CAMERA_DIRECTOR=functiongemma|gemini
 * VAEL_FUNCTIONGEMMA_BACKEND=ollama
 * VAEL_FUNCTIONGEMMA_OLLAMA_URL=http://localhost:11434
 */
export function createCameraDirectorFromEnv(): FunctionGemmaCameraDirector {
  return new FunctionGemmaCameraDirector({
    engineConfig: {
      backend: 'ollama',
      ollamaUrl: process.env.VAEL_FUNCTIONGEMMA_OLLAMA_URL || 'http://localhost:11434',
      ollamaModel: process.env.VAEL_FUNCTIONGEMMA_MODEL || 'functiongemma',
    },
    debug: process.env.NODE_ENV === 'development',
  })
}
