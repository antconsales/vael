/**
 * KRONOS - Adoption System
 *
 * Allows observers to "adopt" Animae and follow their stories.
 * This is PURE OBSERVATION - adoption does NOT affect the Anima in any way.
 *
 * Features:
 * - Follow specific Animae across their lifetime
 * - Receive notifications about important events
 * - Track lineage and descendants
 * - Build personal connections without interference
 *
 * IMPORTANT: Adopted Animae receive NO BENEFITS or CHANGES.
 * The simulation remains 100% pure for scientific research.
 */

import { AnimaId, Anima, World } from '../types'
import { KronosEvent, KronosEventType } from './types'

// ============================================================================
// TYPES
// ============================================================================

export interface AdoptedAnima {
  /** The Anima being followed */
  animaId: AnimaId
  /** Name given by adopter (doesn't change actual name) */
  nickname: string | null
  /** When adoption started */
  adoptedAt: number
  /** User who adopted (for multi-user systems) */
  adopterId: string
  /** Personal notes from adopter */
  notes: string
  /** Key moments in this Anima's life */
  keyMoments: AdoptionMoment[]
  /** Is this Anima still alive? */
  isAlive: boolean
  /** If dead, when did they transcend? */
  transcendedAt: number | null
  /** Notification preferences */
  notifications: AdoptionNotificationPrefs
  /** Statistics tracked */
  stats: AdoptedAnimaStats
}

export interface AdoptionMoment {
  /** Event type */
  type: KronosEventType
  /** Description */
  description: string
  /** When it happened */
  tick: number
  /** Timestamp */
  timestamp: number
  /** Was this a highlight (user-marked) */
  isHighlight: boolean
}

export interface AdoptionNotificationPrefs {
  /** Notify on any event */
  allEvents: boolean
  /** Notify on birth of children */
  onChildBorn: boolean
  /** Notify on near-death experiences */
  onNearDeath: boolean
  /** Notify on transcendence */
  onTranscendence: boolean
  /** Notify on new appendages */
  onEvolution: boolean
  /** Notify on new relationships */
  onRelationship: boolean
}

export interface AdoptedAnimaStats {
  /** Total events witnessed */
  eventsWitnessed: number
  /** Children born */
  childrenBorn: number
  /** Relationships formed */
  relationshipsFormed: number
  /** Biomes visited */
  biomesVisited: string[]
  /** Near-death experiences */
  nearDeathExperiences: number
  /** Longest survival streak (when energy was low) */
  longestSurvivalStreak: number
}

export interface AdoptionNotification {
  /** Notification ID */
  id: string
  /** Adopted Anima */
  animaId: AnimaId
  /** Adopter ID */
  adopterId: string
  /** Event that triggered notification */
  event: KronosEvent
  /** Human-readable message */
  message: string
  /** When notification was created */
  timestamp: number
  /** Has been read? */
  read: boolean
}

// ============================================================================
// ADOPTION SYSTEM CLASS
// ============================================================================

export class AdoptionSystem {
  private adoptions: Map<string, AdoptedAnima[]> = new Map() // adopterId -> adopted animae
  private animaToAdopters: Map<AnimaId, string[]> = new Map() // animaId -> adopterIds
  private notifications: AdoptionNotification[] = []
  private notificationIdCounter = 0

  /**
   * Adopt an Anima.
   * IMPORTANT: This does NOT affect the Anima in any way.
   */
  adopt(adopterId: string, animaId: AnimaId, nickname?: string): AdoptedAnima {
    // Create adoption record
    const adoption: AdoptedAnima = {
      animaId,
      nickname: nickname || null,
      adoptedAt: Date.now(),
      adopterId,
      notes: '',
      keyMoments: [],
      isAlive: true,
      transcendedAt: null,
      notifications: {
        allEvents: false,
        onChildBorn: true,
        onNearDeath: true,
        onTranscendence: true,
        onEvolution: true,
        onRelationship: false,
      },
      stats: {
        eventsWitnessed: 0,
        childrenBorn: 0,
        relationshipsFormed: 0,
        biomesVisited: [],
        nearDeathExperiences: 0,
        longestSurvivalStreak: 0,
      },
    }

    // Store adoption
    if (!this.adoptions.has(adopterId)) {
      this.adoptions.set(adopterId, [])
    }
    this.adoptions.get(adopterId)!.push(adoption)

    // Track reverse mapping
    if (!this.animaToAdopters.has(animaId)) {
      this.animaToAdopters.set(animaId, [])
    }
    this.animaToAdopters.get(animaId)!.push(adopterId)

    return adoption
  }

  /**
   * Remove adoption (un-adopt).
   */
  unadopt(adopterId: string, animaId: AnimaId): boolean {
    const adoptions = this.adoptions.get(adopterId)
    if (!adoptions) return false

    const index = adoptions.findIndex(a => a.animaId === animaId)
    if (index === -1) return false

    adoptions.splice(index, 1)

    // Update reverse mapping
    const adopters = this.animaToAdopters.get(animaId)
    if (adopters) {
      const adopterIndex = adopters.indexOf(adopterId)
      if (adopterIndex !== -1) {
        adopters.splice(adopterIndex, 1)
      }
    }

    return true
  }

  /**
   * Get all adoptions for a user.
   */
  getAdoptions(adopterId: string): AdoptedAnima[] {
    return this.adoptions.get(adopterId) || []
  }

  /**
   * Get adoption record for specific Anima.
   */
  getAdoption(adopterId: string, animaId: AnimaId): AdoptedAnima | null {
    const adoptions = this.adoptions.get(adopterId)
    if (!adoptions) return null
    return adoptions.find(a => a.animaId === animaId) || null
  }

  /**
   * Check if an Anima is adopted by anyone.
   */
  isAdopted(animaId: AnimaId): boolean {
    const adopters = this.animaToAdopters.get(animaId)
    return adopters !== undefined && adopters.length > 0
  }

  /**
   * Get all adopters of an Anima.
   */
  getAdopters(animaId: AnimaId): string[] {
    return this.animaToAdopters.get(animaId) || []
  }

  /**
   * Update nickname (display-only, doesn't change actual Anima).
   */
  setNickname(adopterId: string, animaId: AnimaId, nickname: string): void {
    const adoption = this.getAdoption(adopterId, animaId)
    if (adoption) {
      adoption.nickname = nickname
    }
  }

  /**
   * Update notes.
   */
  setNotes(adopterId: string, animaId: AnimaId, notes: string): void {
    const adoption = this.getAdoption(adopterId, animaId)
    if (adoption) {
      adoption.notes = notes
    }
  }

  /**
   * Update notification preferences.
   */
  setNotificationPrefs(
    adopterId: string,
    animaId: AnimaId,
    prefs: Partial<AdoptionNotificationPrefs>
  ): void {
    const adoption = this.getAdoption(adopterId, animaId)
    if (adoption) {
      adoption.notifications = { ...adoption.notifications, ...prefs }
    }
  }

  /**
   * Mark a moment as highlight.
   */
  toggleHighlight(adopterId: string, animaId: AnimaId, momentIndex: number): void {
    const adoption = this.getAdoption(adopterId, animaId)
    if (adoption && adoption.keyMoments[momentIndex]) {
      adoption.keyMoments[momentIndex].isHighlight = !adoption.keyMoments[momentIndex].isHighlight
    }
  }

  /**
   * Process a Kronos event and update adoptions.
   * Generate notifications for relevant adopters.
   */
  processEvent(event: KronosEvent, world: World): AdoptionNotification[] {
    const newNotifications: AdoptionNotification[] = []

    // Check each subject of the event
    for (const animaId of event.subjects) {
      const adopters = this.animaToAdopters.get(animaId)
      if (!adopters || adopters.length === 0) continue

      for (const adopterId of adopters) {
        const adoption = this.getAdoption(adopterId, animaId)
        if (!adoption) continue

        // Update stats
        adoption.stats.eventsWitnessed++

        // Add key moment
        adoption.keyMoments.push({
          type: event.type,
          description: this.generateMomentDescription(event),
          tick: event.tick,
          timestamp: event.timestamp,
          isHighlight: event.importance >= 70,
        })

        // Keep only last 100 moments
        if (adoption.keyMoments.length > 100) {
          adoption.keyMoments = adoption.keyMoments.slice(-100)
        }

        // Update specific stats
        this.updateAdoptionStats(adoption, event, world)

        // Check if notification should be sent
        if (this.shouldNotify(adoption, event)) {
          const notification = this.createNotification(adoption, event)
          newNotifications.push(notification)
          this.notifications.push(notification)
        }

        // Handle transcendence
        if (event.type === 'transcendence') {
          adoption.isAlive = false
          adoption.transcendedAt = event.timestamp
        }
      }
    }

    // Also check for child births
    if (event.type === 'birth' && event.data.parentId) {
      const parentId = event.data.parentId as string
      const adopters = this.animaToAdopters.get(parentId)
      if (adopters) {
        for (const adopterId of adopters) {
          const adoption = this.getAdoption(adopterId, parentId)
          if (adoption && adoption.notifications.onChildBorn) {
            adoption.stats.childrenBorn++
            const notification = this.createNotification(
              adoption,
              event,
              `Your adopted Anima's child, ${event.data.name}, has been born!`
            )
            newNotifications.push(notification)
            this.notifications.push(notification)
          }
        }
      }
    }

    return newNotifications
  }

  /**
   * Get notifications for a user.
   */
  getNotifications(adopterId: string, unreadOnly: boolean = false): AdoptionNotification[] {
    let notifications = this.notifications.filter(n => n.adopterId === adopterId)
    if (unreadOnly) {
      notifications = notifications.filter(n => !n.read)
    }
    return notifications.sort((a, b) => b.timestamp - a.timestamp)
  }

  /**
   * Mark notification as read.
   */
  markAsRead(notificationId: string): void {
    const notification = this.notifications.find(n => n.id === notificationId)
    if (notification) {
      notification.read = true
    }
  }

  /**
   * Mark all notifications as read.
   */
  markAllAsRead(adopterId: string): void {
    for (const notification of this.notifications) {
      if (notification.adopterId === adopterId) {
        notification.read = true
      }
    }
  }

  /**
   * Get lineage of adopted Anima (ancestors and descendants).
   * NOTE: This is purely observational data.
   */
  getLineage(animaId: AnimaId, world: World): {
    ancestors: Anima[]
    descendants: Anima[]
    siblings: Anima[]
  } {
    const anima = world.animae.find(a => a.id === animaId)
    if (!anima) return { ancestors: [], descendants: [], siblings: [] }

    // Find ancestors (limited to what's still alive)
    const ancestors: Anima[] = []
    const parentId = anima.lineage[0] // First element is parent
    if (parentId) {
      const parent = world.animae.find(a => a.id === parentId)
      if (parent) {
        ancestors.push(parent)
        // Grandparent
        const grandparentId = parent.lineage[0]
        if (grandparentId) {
          const grandparent = world.animae.find(a => a.id === grandparentId)
          if (grandparent) ancestors.push(grandparent)
        }
      }
    }

    // Find descendants
    const descendants = world.animae.filter(a =>
      a.lineage[0] === animaId ||
      world.animae.some(child => child.id === a.lineage[0] && child.lineage[0] === animaId)
    )

    // Find siblings
    const siblings = world.animae.filter(a =>
      a.id !== animaId &&
      a.lineage[0] === parentId &&
      parentId !== undefined
    )

    return { ancestors, descendants, siblings }
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private shouldNotify(adoption: AdoptedAnima, event: KronosEvent): boolean {
    const prefs = adoption.notifications

    if (prefs.allEvents) return true

    switch (event.type) {
      case 'birth':
        return prefs.onChildBorn
      case 'near_death':
        return prefs.onNearDeath
      case 'transcendence':
        return prefs.onTranscendence
      case 'new_appendage':
      case 'rare_mutation':
      case 'exotic_sense':
        return prefs.onEvolution
      case 'bond_formed':
        return prefs.onRelationship
      default:
        return event.importance >= 70 // Important events always notify
    }
  }

  private createNotification(
    adoption: AdoptedAnima,
    event: KronosEvent,
    customMessage?: string
  ): AdoptionNotification {
    const displayName = adoption.nickname || event.data.name || adoption.animaId

    return {
      id: `notif_${Date.now()}_${this.notificationIdCounter++}`,
      animaId: adoption.animaId,
      adopterId: adoption.adopterId,
      event,
      message: customMessage || `${displayName}: ${this.generateMomentDescription(event)}`,
      timestamp: Date.now(),
      read: false,
    }
  }

  private generateMomentDescription(event: KronosEvent): string {
    const descriptions: Record<KronosEventType, string> = {
      birth: 'Was born',
      transcendence: 'Has transcended',
      near_death: 'Nearly died',
      first_of_kind: `Was first to evolve ${event.data.appendageName || 'a new trait'}`,
      new_appendage: `Evolved ${event.data.appendageName || 'a new appendage'}`,
      rare_mutation: 'Experienced a rare mutation',
      exotic_sense: `Developed ${event.data.senseName || 'an exotic sense'}`,
      species_divergence: 'Part of species divergence',
      bond_formed: 'Formed a new bond',
      family_reunion: 'Reunited with family',
      first_contact: 'Made first contact with a new species',
      mass_gathering: 'Participated in a gathering',
      migration: 'Began a migration',
      biome_colonization: `Colonized ${event.data.biome || 'a new biome'}`,
      resource_discovery: 'Discovered resources',
      era_change: 'Witnessed an era change',
      population_milestone: 'Part of population milestone',
      generation_record: 'Set a generation record',
      extinction_threat: 'Facing extinction threat',
      viewer_gift: 'Observed by viewer',
      viewer_spawn: 'Observed by viewer',
      adopted_anima_event: 'Experienced an event',
    }

    return descriptions[event.type] || 'Something happened'
  }

  private updateAdoptionStats(adoption: AdoptedAnima, event: KronosEvent, world: World): void {
    switch (event.type) {
      case 'bond_formed':
        adoption.stats.relationshipsFormed++
        break
      case 'near_death':
        adoption.stats.nearDeathExperiences++
        break
      case 'biome_colonization':
        const biome = event.data.biome as string
        if (biome && !adoption.stats.biomesVisited.includes(biome)) {
          adoption.stats.biomesVisited.push(biome)
        }
        break
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createAdoptionSystem(): AdoptionSystem {
  return new AdoptionSystem()
}
