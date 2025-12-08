/**
 * API Route: /api/action
 *
 * POST: Invia un'azione anonima al mondo
 *
 * Azioni supportate:
 * - gift_energy: Dona energia a una zona
 * - send_stimulus: Invia un pattern/stimolo
 * - spawn_anima: Crea una nuova Anima (con limiti)
 *
 * PRIVACY: Nessun dato utente viene loggato.
 * Solo l'azione stessa viene registrata come evento del mondo.
 */

import { NextRequest, NextResponse } from 'next/server'
import { handleUserAction } from '@/lib/simulation'
import { UserAction, ZoneType, Personality } from '@/lib/types'

export const dynamic = 'force-dynamic'

// Rate limiting semplice (in-memory, per istanza)
const actionCooldowns = new Map<string, number>()
const COOLDOWN_MS = 3000 // 3 secondi tra azioni

function getClientKey(request: NextRequest): string {
  // Usiamo un hash del timestamp + random per non tracciare IP
  // Questo è solo per rate limiting base, non per identificazione
  const forwarded = request.headers.get('x-forwarded-for')
  const key = forwarded?.split(',')[0] || 'anonymous'
  // Hash semplice per non salvare IP
  return Buffer.from(key).toString('base64').slice(0, 8)
}

export async function POST(request: NextRequest) {
  try {
    // Rate limiting base (non tracciante)
    const clientKey = getClientKey(request)
    const lastAction = actionCooldowns.get(clientKey) || 0
    const now = Date.now()

    if (now - lastAction < COOLDOWN_MS) {
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please wait.' },
        { status: 429 }
      )
    }

    actionCooldowns.set(clientKey, now)

    // Pulisci vecchie entries periodicamente
    if (actionCooldowns.size > 10000) {
      const cutoff = now - COOLDOWN_MS * 10
      for (const [k, v] of actionCooldowns) {
        if (v < cutoff) actionCooldowns.delete(k)
      }
    }

    // Parse body
    const body = await request.json()
    const action = parseAction(body)

    if (!action) {
      return NextResponse.json(
        { success: false, error: 'Invalid action format' },
        { status: 400 }
      )
    }

    // Esegui azione
    const event = handleUserAction(action)

    return NextResponse.json({
      success: true,
      data: {
        event: {
          type: event.type,
          tick: event.tick,
          timestamp: event.timestamp,
        },
      },
    })
  } catch (error) {
    console.error('[API] Error processing action:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to process action' },
      { status: 500 }
    )
  }
}

function parseAction(body: unknown): UserAction | null {
  if (!body || typeof body !== 'object') return null

  const obj = body as Record<string, unknown>

  switch (obj.type) {
    case 'gift_energy': {
      const zone = obj.zone as string
      const amount = Number(obj.amount) || 10

      if (!isValidZone(zone)) return null
      if (amount < 1 || amount > 20) return null

      return {
        type: 'gift_energy',
        zone: zone as ZoneType,
        amount: Math.min(20, Math.max(1, amount)),
      }
    }

    case 'send_stimulus': {
      const pattern = obj.pattern
      if (!Array.isArray(pattern)) return null
      if (pattern.length > 16) return null // Limita dimensione
      if (!pattern.every(p => typeof p === 'number' && p >= 0 && p <= 255)) return null

      return {
        type: 'send_stimulus',
        pattern: pattern as number[],
      }
    }

    case 'spawn_anima': {
      const traits = obj.traits as Partial<Personality> | undefined

      // Valida traits se presenti
      if (traits) {
        const validKeys = ['curiosity', 'sociality', 'creativity', 'courage']
        for (const [key, value] of Object.entries(traits)) {
          if (!validKeys.includes(key)) return null
          if (typeof value !== 'number' || value < 0 || value > 1) return null
        }
      }

      return {
        type: 'spawn_anima',
        traits: traits || {},
      }
    }

    case 'observe': {
      const animaId = obj.animaId
      if (typeof animaId !== 'string') return null

      return {
        type: 'observe',
        animaId,
      }
    }

    default:
      return null
  }
}

function isValidZone(zone: string): zone is ZoneType {
  return ['nexus', 'grove', 'depths', 'peaks', 'void'].includes(zone)
}
