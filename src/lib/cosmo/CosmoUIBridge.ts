/**
 * VAEL - Cosmo UI Bridge
 *
 * Connects VAEL world state to Cosmo UI components.
 * Enables LLM to generate validated UI elements for communication.
 *
 * Uses @cosmo packages:
 * - @cosmo/core-schema: Type definitions
 * - @cosmo/validator: Runtime validation
 * - @cosmo/ai-adapter: LLM prompts and correction
 */

import type {
  HUDCard,
  ContextBadge,
  ProgressRing,
  StatusIndicator,
  ActivityRing,
} from '@cosmo/core-schema'

import {
  HUDCardValidator,
  ContextBadgeValidator,
  ProgressRingValidator,
  StatusIndicatorValidator,
} from '@cosmo/validator'

import type { WorldEvent } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export type CosmoUIElement =
  | { type: 'hudcard'; data: HUDCard }
  | { type: 'badge'; data: ContextBadge }
  | { type: 'progress'; data: ProgressRing }
  | { type: 'status'; data: StatusIndicator }
  | { type: 'activity'; data: ActivityRing }

export interface CosmoUIState {
  hudCards: HUDCard[]
  badges: ContextBadge[]
  progressRings: ProgressRing[]
  statusIndicators: StatusIndicator[]
  activityRings: ActivityRing[]
}

export interface CosmoUIConfig {
  maxHudCards: number
  maxBadges: number
  autoHideDefaultMs: number
  showAnimaeStats: boolean
  showWorldStats: boolean
  language: 'it' | 'en'
}

// ============================================================================
// VALIDATORS
// ============================================================================

const validators = {
  hudcard: new HUDCardValidator(),
  badge: new ContextBadgeValidator(),
  progress: new ProgressRingValidator(),
  status: new StatusIndicatorValidator(),
}

// ============================================================================
// COSMO UI BRIDGE
// ============================================================================

export class CosmoUIBridge {
  private state: CosmoUIState = {
    hudCards: [],
    badges: [],
    progressRings: [],
    statusIndicators: [],
    activityRings: [],
  }

  private config: CosmoUIConfig = {
    maxHudCards: 5,
    maxBadges: 8,
    autoHideDefaultMs: 5000,
    showAnimaeStats: true,
    showWorldStats: true,
    language: 'en',  // English for international streams
  }

  private subscribers: Set<(state: CosmoUIState) => void> = new Set()
  private idCounter = 0

  constructor(config?: Partial<CosmoUIConfig>) {
    if (config) {
      this.config = { ...this.config, ...config }
    }
  }

  // ==========================================================================
  // STATE MANAGEMENT
  // ==========================================================================

  getState(): CosmoUIState {
    return { ...this.state }
  }

  subscribe(callback: (state: CosmoUIState) => void): () => void {
    this.subscribers.add(callback)
    return () => this.subscribers.delete(callback)
  }

  private notify() {
    const state = this.getState()
    this.subscribers.forEach(cb => cb(state))
  }

  private generateId(prefix: string): string {
    return `${prefix}-${Date.now()}-${++this.idCounter}`
  }

  // ==========================================================================
  // HUD CARDS
  // ==========================================================================

  /**
   * Add a HUDCard (notification/info card)
   */
  addHudCard(card: Omit<HUDCard, 'id'> & { id?: string }): HUDCard | null {
    const fullCard: HUDCard = {
      id: card.id || this.generateId('hud'),
      ...card,
    }

    const validation = validators.hudcard.validate(fullCard)
    if (!validation.valid) {
      console.warn('[CosmoUIBridge] Invalid HUDCard:', validation.errors)
      return null
    }

    // Apply constraints
    if (this.state.hudCards.length >= this.config.maxHudCards) {
      // Remove oldest non-critical card
      const idx = this.state.hudCards.findIndex(c => (c.priority || 3) < 4)
      if (idx >= 0) {
        this.state.hudCards.splice(idx, 1)
      }
    }

    this.state.hudCards.push(fullCard)
    this.notify()

    // Auto-hide
    if (fullCard.autoHideAfterSeconds) {
      setTimeout(() => {
        this.removeHudCard(fullCard.id)
      }, fullCard.autoHideAfterSeconds * 1000)
    }

    return fullCard
  }

  removeHudCard(id: string) {
    const idx = this.state.hudCards.findIndex(c => c.id === id)
    if (idx >= 0) {
      this.state.hudCards.splice(idx, 1)
      this.notify()
    }
  }

  // ==========================================================================
  // CONTEXT BADGES
  // ==========================================================================

  /**
   * Add a ContextBadge (small status pill)
   */
  addBadge(badge: Omit<ContextBadge, 'id'> & { id?: string }): ContextBadge | null {
    const fullBadge: ContextBadge = {
      id: badge.id || this.generateId('badge'),
      ...badge,
    }

    const validation = validators.badge.validate(fullBadge)
    if (!validation.valid) {
      console.warn('[CosmoUIBridge] Invalid Badge:', validation.errors)
      return null
    }

    // Update or add
    const idx = this.state.badges.findIndex(b => b.id === fullBadge.id)
    if (idx >= 0) {
      this.state.badges[idx] = fullBadge
    } else {
      if (this.state.badges.length >= this.config.maxBadges) {
        this.state.badges.shift()
      }
      this.state.badges.push(fullBadge)
    }

    this.notify()
    return fullBadge
  }

  removeBadge(id: string) {
    const idx = this.state.badges.findIndex(b => b.id === id)
    if (idx >= 0) {
      this.state.badges.splice(idx, 1)
      this.notify()
    }
  }

  // ==========================================================================
  // PROGRESS RINGS
  // ==========================================================================

  /**
   * Add or update a ProgressRing
   */
  setProgressRing(ring: Omit<ProgressRing, 'id'> & { id?: string }): ProgressRing | null {
    const fullRing: ProgressRing = {
      id: ring.id || this.generateId('ring'),
      ...ring,
    }

    const validation = validators.progress.validate(fullRing)
    if (!validation.valid) {
      console.warn('[CosmoUIBridge] Invalid ProgressRing:', validation.errors)
      return null
    }

    const idx = this.state.progressRings.findIndex(r => r.id === fullRing.id)
    if (idx >= 0) {
      this.state.progressRings[idx] = fullRing
    } else {
      this.state.progressRings.push(fullRing)
    }

    this.notify()
    return fullRing
  }

  removeProgressRing(id: string) {
    const idx = this.state.progressRings.findIndex(r => r.id === id)
    if (idx >= 0) {
      this.state.progressRings.splice(idx, 1)
      this.notify()
    }
  }

  // ==========================================================================
  // STATUS INDICATORS
  // ==========================================================================

  /**
   * Add or update a StatusIndicator
   */
  setStatusIndicator(indicator: Omit<StatusIndicator, 'id'> & { id?: string }): StatusIndicator | null {
    const fullIndicator: StatusIndicator = {
      id: indicator.id || this.generateId('status'),
      ...indicator,
    }

    const validation = validators.status.validate(fullIndicator)
    if (!validation.valid) {
      console.warn('[CosmoUIBridge] Invalid StatusIndicator:', validation.errors)
      return null
    }

    const idx = this.state.statusIndicators.findIndex(s => s.id === fullIndicator.id)
    if (idx >= 0) {
      this.state.statusIndicators[idx] = fullIndicator
    } else {
      this.state.statusIndicators.push(fullIndicator)
    }

    this.notify()
    return fullIndicator
  }

  // ==========================================================================
  // WORLD STATE → COSMO UI (Simplified - use from page.tsx instead)
  // ==========================================================================

  // Note: World state updates are handled directly in the page component
  // to avoid type mismatches. Use bridge.addBadge(), bridge.setProgressRing()
  // directly from your React components.

  // ==========================================================================
  // EVENT NOTIFICATIONS
  // ==========================================================================

  /**
   * Show notification for a world event
   */
  notifyEvent(event: WorldEvent) {
    const { type, data } = event

    const eventConfig: Record<string, {
      variant: HUDCard['variant']
      icon: HUDCard['icon']
      priority: HUDCard['priority']
    }> = {
      birth: { variant: 'success', icon: 'star', priority: 2 },
      transcendence: { variant: 'info', icon: 'bell', priority: 3 },
      bond_formed: { variant: 'success', icon: 'check', priority: 2 },
      era_change: { variant: 'info', icon: 'alert', priority: 4 },
      weather_change: { variant: 'neutral', icon: 'info', priority: 1 },
    }

    const config = eventConfig[type] || { variant: 'neutral' as const, icon: 'info' as const, priority: 2 as const }
    const isIt = this.config.language === 'it'
    const priority = config.priority || 2

    const titles: Record<string, string> = {
      birth: isIt ? 'Nuova Nascita' : 'New Birth',
      transcendence: isIt ? 'Trascendenza' : 'Transcendence',
      bond_formed: isIt ? 'Nuovo Legame' : 'Bond Formed',
      era_change: isIt ? 'Nuova Era' : 'New Era',
      weather_change: isIt ? 'Meteo' : 'Weather',
    }

    this.addHudCard({
      title: titles[type] || type,
      content: (data.description as string) || type,
      variant: config.variant,
      icon: config.icon,
      priority: priority as 1 | 2 | 3 | 4 | 5,
      position: 'bottom-right',
      autoHideAfterSeconds: priority < 3 ? 5 : null,
      dismissible: priority < 4,
    })
  }

  // ==========================================================================
  // LLM-GENERATED UI
  // ==========================================================================

  /**
   * Process LLM-generated HUDCard JSON
   * Validates and adds if valid
   */
  processLLMHudCard(json: unknown): HUDCard | null {
    if (!json || typeof json !== 'object') {
      console.warn('[CosmoUIBridge] Invalid LLM HUDCard: not an object')
      return null
    }

    // Ensure has id
    const card = json as HUDCard
    if (!card.id) {
      (card as { id: string }).id = this.generateId('llm-hud')
    }

    return this.addHudCard(card)
  }

  /**
   * Process LLM-generated Badge JSON
   */
  processLLMBadge(json: unknown): ContextBadge | null {
    if (!json || typeof json !== 'object') {
      return null
    }

    const badge = json as ContextBadge
    if (!badge.id) {
      (badge as { id: string }).id = this.generateId('llm-badge')
    }

    return this.addBadge(badge)
  }

  // ==========================================================================
  // CLEANUP
  // ==========================================================================

  /**
   * Clear all UI elements
   */
  clearAll() {
    this.state = {
      hudCards: [],
      badges: [],
      progressRings: [],
      statusIndicators: [],
      activityRings: [],
    }
    this.notify()
  }

  /**
   * Clear specific type
   */
  clear(type: keyof CosmoUIState) {
    this.state[type] = []
    this.notify()
  }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

let instance: CosmoUIBridge | null = null

export function getCosmoUIBridge(config?: Partial<CosmoUIConfig>): CosmoUIBridge {
  if (!instance) {
    instance = new CosmoUIBridge(config)
  }
  return instance
}

// ============================================================================
// SYSTEM PROMPTS FOR LLM
// ============================================================================

export const VAEL_COSMO_SYSTEM_PROMPT = `You can generate Cosmo UI components to communicate with the user.

Available components:
1. HUDCard - Notification cards for important info
2. ContextBadge - Small status pills
3. ProgressRing - Circular progress indicators

## HUDCard Schema
{
  "title": "string (max 60 chars)",
  "content": "string (max 200 chars)",
  "variant": "neutral" | "info" | "success" | "warning" | "error",
  "icon": "none" | "info" | "check" | "alert" | "error" | "bell",
  "priority": 1-5 (3 = default, 5 = critical),
  "autoHideAfterSeconds": number | null
}

## ContextBadge Schema
{
  "label": "string (max 30 chars)",
  "variant": "neutral" | "info" | "success" | "warning" | "error",
  "icon": "none" | "info" | "check" | "alert" | "user" | "clock",
  "pulse": boolean
}

When you want to show UI, output JSON wrapped in <cosmo-ui> tags:
<cosmo-ui type="hudcard">
{"title": "Hello", "content": "Welcome to VAEL", "variant": "info"}
</cosmo-ui>

Rules:
- Keep messages concise
- Use appropriate variant for meaning
- Priority 4-5 only for critical info
- Max 2 actions per card
`

export { VAEL_COSMO_SYSTEM_PROMPT as default }
