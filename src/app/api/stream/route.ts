/**
 * API Route: /api/stream
 *
 * GET: Server-Sent Events stream per aggiornamenti real-time
 *
 * Questa route implementa SSE (Server-Sent Events) per permettere
 * al frontend di ricevere aggiornamenti del mondo in tempo reale
 * senza polling continuo.
 */

import { NextRequest } from 'next/server'
import { getWorldSnapshot, subscribeToUpdates, getSimulationStats } from '@/lib/simulation'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs' // SSE richiede Node.js runtime

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder()
  const lastSentRef = { value: 0 }

  const stream = new ReadableStream({
    start(controller) {
      // Invia stato iniziale
      const initialSnapshot = getWorldSnapshot()
      const initialStats = getSimulationStats()

      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({
          type: 'initial',
          snapshot: initialSnapshot,
          stats: initialStats,
          timestamp: Date.now(),
        })}\n\n`)
      )

      // Subscribe agli aggiornamenti
      const unsubscribe = subscribeToUpdates((snapshot) => {
        try {
          const now = Date.now()
          // Throttle per evitare saturazione (max 4Hz)
          if (now - lastSentRef.value < 250) return
          lastSentRef.value = now

          const stats = getSimulationStats()
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({
              type: 'update',
              snapshot,
              stats,
              timestamp: now,
            })}\n\n`)
          )
        } catch {
          // Stream potrebbe essere chiuso
        }
      })

      // Heartbeat per mantenere connessione
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`))
        } catch {
          clearInterval(heartbeat)
        }
      }, 30000) // Ogni 30 secondi

      // Cleanup quando la connessione si chiude
      request.signal.addEventListener('abort', () => {
        unsubscribe()
        clearInterval(heartbeat)
        try {
          controller.close()
        } catch {
          // Already closed
        }
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // Per nginx
    },
  })
}
