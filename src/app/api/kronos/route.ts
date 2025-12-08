/**
 * API Route: /api/kronos
 *
 * GET: Ottiene lo stato del Director Kronos
 * - Camera state
 * - Narrative state
 * - Recent events
 * - Protagonists
 *
 * PURE OBSERVATION - Non modifica la simulazione
 */

import { NextResponse } from 'next/server'
import { getFullWorldState, getRecentWorldEvents } from '@/lib/simulation'
import {
  createDirector,
  createMuseumOfEras,
  createAdoptionSystem,
  Director,
  MuseumOfEras,
  AdoptionSystem,
} from '@/lib/kronos'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// Singleton per Kronos (persiste tra richieste)
declare global {
  // eslint-disable-next-line no-var
  var __kronos_director: Director | undefined
  // eslint-disable-next-line no-var
  var __kronos_museum: MuseumOfEras | undefined
  // eslint-disable-next-line no-var
  var __kronos_adoption: AdoptionSystem | undefined
  // eslint-disable-next-line no-var
  var __kronos_last_tick: number | undefined
}

function getKronosDirector(worldWidth: number, worldHeight: number): Director {
  if (!globalThis.__kronos_director) {
    globalThis.__kronos_director = createDirector(worldWidth, worldHeight)
  }
  return globalThis.__kronos_director
}

function getMuseum(): MuseumOfEras {
  if (!globalThis.__kronos_museum) {
    globalThis.__kronos_museum = createMuseumOfEras()
  }
  return globalThis.__kronos_museum
}

function getAdoptionSystem(): AdoptionSystem {
  if (!globalThis.__kronos_adoption) {
    globalThis.__kronos_adoption = createAdoptionSystem()
  }
  return globalThis.__kronos_adoption
}

export async function GET() {
  try {
    const world = getFullWorldState()
    const recentEvents = getRecentWorldEvents(50)

    // Get or create Kronos components
    const director = getKronosDirector(world.width, world.height)
    const museum = getMuseum()

    // Only update if tick has changed
    const lastTick = globalThis.__kronos_last_tick || 0
    if (world.time.tick > lastTick) {
      // Update director
      const directorOutput = director.update(world, recentEvents)

      // Update museum
      const memory = director.getMemory()
      museum.updateFromMemory(memory, world.time.tick, world.stats.population)

      // Process events for museum
      for (const event of directorOutput.detectedEvents) {
        museum.processEvent(event)
      }

      globalThis.__kronos_last_tick = world.time.tick
    }

    // Get current state
    const directorState = director.getState()
    const museumState = museum.getState()

    return NextResponse.json({
      success: true,
      data: {
        // Director info
        director: {
          mode: directorState.mode,
          lastTick: directorState.lastUpdateTick,
        },

        // Camera
        camera: directorState.camera,

        // Narrative
        narrative: {
          currentText: directorState.narrative.currentText,
          queueLength: directorState.narrative.textQueue.length,
          historyLength: directorState.narrative.history.length,
        },

        // Recent events detected
        events: directorState.events.slice(0, 10).map(e => ({
          id: e.id,
          type: e.type,
          importance: e.importance,
          tick: e.tick,
          narrated: e.narrated,
        })),

        // Current protagonists
        protagonists: directorState.protagonists.slice(0, 5).map(p => ({
          animaId: p.animaId,
          role: p.role,
          interestScore: p.interestScore,
          reason: p.interestReason,
        })),

        // Museum summary
        museum: {
          currentEra: museumState.currentEra,
          totalEras: museumState.eras.length,
          totalLegends: museumState.legends.length,
          uniqueTraits: museumState.statistics.uniqueTraitsEvolved,
          statistics: museumState.statistics,
        },

        // World memory
        memory: {
          firstAnima: directorState.worldMemory.firstAnima,
          populationRecords: directorState.worldMemory.populationRecords,
          majorEventsCount: directorState.worldMemory.majorEvents.length,
        },

        timestamp: Date.now(),
      },
    })
  } catch (error) {
    console.error('[KRONOS API] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get Kronos state' },
      { status: 500 }
    )
  }
}
