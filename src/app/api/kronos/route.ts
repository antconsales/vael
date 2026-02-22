/**
 * API Route: /api/kronos
 *
 * GET: Ottiene lo stato del Director Kronos
 * Query params:
 *   - ?view=timeline - Timeline degli eventi
 *   - ?view=metrics - Metriche dettagliate
 *   - ?view=deep-zoom&id=animaId&level=N - Deep zoom su anima
 *   - (default) - Overview completa
 *
 * POST: Invia stimoli alla simulazione
 *   - body: { type: 'stimulus_type', params: {...} }
 *
 * PURE OBSERVATION - Non modifica la simulazione (tranne POST stimuli)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getFullWorldState, getRecentWorldEvents, getAnimaDetails, getAnimaCognitiveState } from '@/lib/simulation'
import {
  createDirector,
  createMuseumOfEras,
  createAdoptionSystem,
  Director,
  MuseumOfEras,
  AdoptionSystem,
} from '@/lib/kronos'
import { getAnimaSoulInfo } from '@/lib/engine/SoulSystems'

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

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const view = searchParams.get('view')
  const animaId = searchParams.get('id')
  const level = parseInt(searchParams.get('level') || '1')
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

    // Handle specific views
    switch (view) {
      case 'timeline': {
        // Timeline view - events over time
        const startTick = parseInt(searchParams.get('start') || '0')
        const endTick = parseInt(searchParams.get('end') || String(world.time.tick))

        return NextResponse.json({
          success: true,
          data: {
            timeline: {
              currentTick: world.time.tick,
              events: directorState.events.filter(e =>
                e.tick >= startTick && e.tick <= endTick
              ).map(e => ({
                id: e.id,
                type: e.type,
                importance: e.importance,
                tick: e.tick,
                narrated: e.narrated,
              })),
              eras: museumState.eras,
              legends: museumState.legends.slice(0, 20),
            },
            timestamp: Date.now(),
          },
        })
      }

      case 'metrics': {
        // Metrics view - detailed stats
        return NextResponse.json({
          success: true,
          data: {
            metrics: {
              population: world.stats.population,
              totalBirths: world.stats.totalBirths,
              averageEnergy: world.stats.averageEnergy,
              averageAge: world.stats.averageAge,
              tick: world.time.tick,
              cycle: world.time.cycle,
            },
            museum: museumState.statistics,
            memory: {
              populationRecords: directorState.worldMemory.populationRecords,
              majorEventsCount: directorState.worldMemory.majorEvents.length,
            },
            timestamp: Date.now(),
          },
        })
      }

      case 'museum': {
        // Full museum state for Museum of Eras panel
        return NextResponse.json({
          success: true,
          data: {
            eras: museumState.eras,
            legends: museumState.legends,
            evolutionMilestones: museumState.evolutionMilestones,
            populationHistory: museumState.populationHistory,
            statistics: museumState.statistics,
            currentEra: museumState.currentEra,
            timestamp: Date.now(),
          },
        })
      }

      case 'lineage': {
        // Lineage tree for selected Anima
        if (!animaId) {
          return NextResponse.json(
            { success: false, error: 'animaId required for lineage' },
            { status: 400 }
          )
        }

        const {
          getFamilyTree,
          getLineageForAnima,
          getAncestors,
        } = await import('@/lib/engine/LineageTracker')

        const tree = getFamilyTree(animaId, 5)
        const lineage = getLineageForAnima(animaId)
        const ancestors = getAncestors(animaId, 3)

        return NextResponse.json({
          success: true,
          data: {
            tree,
            lineage: lineage ? {
              id: lineage.id,
              rootName: lineage.rootName,
              status: lineage.status,
              livingMembers: lineage.livingMembers,
              totalMembers: lineage.totalMembers,
              maxGeneration: lineage.maxGeneration,
              survivalScore: lineage.survivalScore,
            } : null,
            ancestors: ancestors.map(a => ({
              id: a.id,
              name: a.name,
              generation: a.generation,
              hue: a.hue,
              isAlive: a.deathTick === null,
            })),
            timestamp: Date.now(),
          },
        })
      }

      case 'deep-zoom': {
        // Deep zoom on specific anima
        if (!animaId) {
          return NextResponse.json(
            { success: false, error: 'animaId required for deep-zoom' },
            { status: 400 }
          )
        }

        const anima = getAnimaDetails(animaId)
        if (!anima) {
          return NextResponse.json(
            { success: false, error: 'Anima not found' },
            { status: 404 }
          )
        }

        const cognitive = getAnimaCognitiveState(animaId)
        const soul = getAnimaSoulInfo(animaId)

        // Different detail levels
        const data: Record<string, unknown> = {
          level,
          anima: {
            id: anima.id,
            name: anima.name,
            position: anima.position,
            state: anima.state,
            energy: anima.energy,
            age: anima.age,
            generation: anima.generation,
          },
        }

        if (level >= 2) {
          data.personality = anima.personality
          data.memories = anima.memories?.slice(-10)
          data.relationships = anima.relationships
          data.morphology = anima.morphology
        }

        if (level >= 3 && cognitive) {
          data.cognitive = cognitive
        }

        if (level >= 4 && soul) {
          data.soul = soul
        }

        return NextResponse.json({
          success: true,
          data: { ...data, timestamp: Date.now() },
        })
      }

      default: {
        // Default overview
        return NextResponse.json({
          success: true,
          data: {
            director: {
              mode: directorState.mode,
              lastTick: directorState.lastUpdateTick,
            },
            camera: directorState.camera,
            narrative: {
              currentText: directorState.narrative.currentText,
              queueLength: directorState.narrative.textQueue.length,
              historyLength: directorState.narrative.history.length,
            },
            events: directorState.events.slice(0, 10).map(e => ({
              id: e.id,
              type: e.type,
              importance: e.importance,
              tick: e.tick,
              narrated: e.narrated,
            })),
            protagonists: directorState.protagonists.slice(0, 5).map(p => ({
              animaId: p.animaId,
              role: p.role,
              interestScore: p.interestScore,
              reason: p.interestReason,
            })),
            museum: {
              currentEra: museumState.currentEra,
              totalEras: museumState.eras.length,
              totalLegends: museumState.legends.length,
              uniqueTraits: museumState.statistics.uniqueTraitsEvolved,
              statistics: museumState.statistics,
            },
            memory: {
              firstAnima: directorState.worldMemory.firstAnima,
              populationRecords: directorState.worldMemory.populationRecords,
              majorEventsCount: directorState.worldMemory.majorEvents.length,
            },
            timestamp: Date.now(),
          },
        })
      }
    }
  } catch (error) {
    console.error('[KRONOS API] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get Kronos state' },
      { status: 500 }
    )
  }
}

// POST handler for stimuli
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type, params } = body

    if (!type) {
      return NextResponse.json(
        { success: false, error: 'Stimulus type required' },
        { status: 400 }
      )
    }

    // Import the stimuli handler
    const { applyStimulus } = await import('@/lib/engine/Stimuli')

    // applyStimulus(type, intensity, options) returns boolean
    const applied = applyStimulus(
      type,
      params?.intensity,
      {
        position: params?.position,
        radius: params?.radius,
        duration: params?.duration,
      }
    )

    return NextResponse.json({
      success: true,
      data: {
        applied,
        type,
        timestamp: Date.now(),
      },
    })
  } catch (error) {
    console.error('[KRONOS API] Stimulus error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to apply stimulus' },
      { status: 500 }
    )
  }
}
