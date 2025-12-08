/**
 * API Route: /api/emergent
 *
 * GET: Ottiene dati sui sistemi emergenti (cultura, coscienza collettiva, arte, memi)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getRecentThoughts } from '@/lib/engine/ThoughtEngine'
import { getRecentMessages, getCommunicationStats } from '@/lib/engine/CommunicationStream'
import {
  getCultureStats,
  getActiveRituals,
  getTraditions,
  getCollectiveMemories,
} from '@/lib/engine/CultureSystem'
import {
  getActiveEvents,
  getRecentEvents,
  getAllConsciousnessFields,
  getSharedDreams,
  getCollectiveStats,
} from '@/lib/engine/CollectiveConsciousness'
import {
  getMelodies,
  getTopMelodies,
  getVisualPatterns,
  getDances,
  getArtStats,
} from '@/lib/engine/EmergentArt'
import {
  getAllMemes,
  getActiveMemes,
  getMemeStats,
  serializeAllMemes,
  serializeMemeTree,
} from '@/lib/engine/MemeticTree'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const section = searchParams.get('section')

    // Se richiesta una sezione specifica
    if (section) {
      switch (section) {
        case 'thoughts':
          return NextResponse.json({
            success: true,
            data: {
              recent: getRecentThoughts(20),
            },
          })

        case 'communication':
          return NextResponse.json({
            success: true,
            data: {
              messages: getRecentMessages(30),
              stats: getCommunicationStats(),
            },
          })

        case 'culture':
          return NextResponse.json({
            success: true,
            data: {
              stats: getCultureStats(),
              activeRituals: getActiveRituals(),
              traditions: getTraditions().slice(0, 20),
              memories: getCollectiveMemories().slice(0, 20),
            },
          })

        case 'consciousness':
          return NextResponse.json({
            success: true,
            data: {
              stats: getCollectiveStats(),
              activeEvents: getActiveEvents(),
              recentEvents: getRecentEvents(20),
              fields: getAllConsciousnessFields(),
              sharedDreams: getSharedDreams(10),
            },
          })

        case 'art':
          return NextResponse.json({
            success: true,
            data: {
              stats: getArtStats(),
              topMelodies: getTopMelodies(5),
              recentMelodies: getMelodies(10),
              patterns: getVisualPatterns(10),
              dances: getDances(10),
            },
          })

        case 'memes':
          return NextResponse.json({
            success: true,
            data: {
              stats: getMemeStats(),
              activeMemes: serializeAllMemes().filter(m => m.fitness > 0.1),
              tree: serializeMemeTree(),
            },
          })

        default:
          return NextResponse.json(
            { success: false, error: `Unknown section: ${section}` },
            { status: 400 }
          )
      }
    }

    // Ritorna overview di tutti i sistemi
    return NextResponse.json({
      success: true,
      data: {
        thoughts: {
          count: getRecentThoughts(100).length,
          recent: getRecentThoughts(5),
        },
        communication: {
          stats: getCommunicationStats(),
          recentMessages: getRecentMessages(5),
        },
        culture: {
          stats: getCultureStats(),
          activeRituals: getActiveRituals().length,
        },
        consciousness: {
          stats: getCollectiveStats(),
          activeEvents: getActiveEvents().length,
        },
        art: {
          stats: getArtStats(),
        },
        memes: {
          stats: getMemeStats(),
        },
      },
    })
  } catch (error) {
    console.error('[API] Error getting emergent data:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get emergent systems data' },
      { status: 500 }
    )
  }
}
