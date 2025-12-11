/**
 * VAEL - NEAT Visualization Panel
 *
 * Visualizza la topologia della rete neurale NEAT in tempo reale.
 * Mostra nodi, connessioni, attivazioni e come il cervello evolve.
 */

'use client'

import { useMemo, useRef, useEffect } from 'react'
import type { NEATGenome, NEATNodeGene, NEATConnectionGene } from '@/lib/types'

interface NeatVizPanelProps {
  genome: NEATGenome | undefined
  animaName: string
  generation: number
  isExpanded?: boolean
  onToggle?: () => void
}

// Colori per tipi di nodo
const NODE_COLORS = {
  input: '#4ade80',    // Verde - input sensoriali
  hidden: '#a78bfa',   // Viola - elaborazione
  output: '#f97316',   // Arancione - azioni
  memory: '#06b6d4',   // Ciano - memoria
}

// Colori per attivazioni
const ACTIVATION_COLORS = {
  relu: '#ef4444',
  tanh: '#3b82f6',
  sigmoid: '#22c55e',
  linear: '#94a3b8',
  sin: '#ec4899',
  gaussian: '#f59e0b',
}

export default function NeatVizPanel({
  genome,
  animaName,
  generation,
  isExpanded = true,
  onToggle,
}: NeatVizPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Calcola statistiche
  const stats = useMemo(() => {
    if (!genome) return null

    const hiddenNodes = genome.nodes.filter(n => n.type === 'hidden').length
    const memoryNodes = genome.nodes.filter(n => n.type === 'memory').length
    const enabledConnections = genome.connections.filter(c => c.enabled).length
    const totalConnections = genome.connections.length
    const recurrentConnections = genome.connections.filter(c => c.isRecurrent).length

    // Calcola complessità topologica
    const complexity = hiddenNodes * 2 + memoryNodes * 3 + enabledConnections

    // Calcola media pesi
    const weights = genome.connections.filter(c => c.enabled).map(c => c.weight)
    const avgWeight = weights.length > 0
      ? weights.reduce((a, b) => a + b, 0) / weights.length
      : 0
    const weightVariance = weights.length > 0
      ? weights.reduce((sum, w) => sum + Math.pow(w - avgWeight, 2), 0) / weights.length
      : 0

    return {
      totalNodes: genome.nodes.length,
      hiddenNodes,
      memoryNodes,
      enabledConnections,
      totalConnections,
      recurrentConnections,
      complexity,
      avgWeight,
      weightStdDev: Math.sqrt(weightVariance),
      fitness: genome.fitness,
      avgReward: genome.avgReward,
    }
  }, [genome])

  // Disegna la topologia
  useEffect(() => {
    if (!canvasRef.current || !genome || !isExpanded) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Dimensioni
    const width = canvas.width
    const height = canvas.height
    const padding = 30

    // Pulisci
    ctx.fillStyle = '#0a0a0f'
    ctx.fillRect(0, 0, width, height)

    // Organizza nodi per layer
    const inputNodes = genome.nodes.filter(n => n.type === 'input')
    const hiddenNodes = genome.nodes.filter(n => n.type === 'hidden' || n.type === 'memory')
    const outputNodes = genome.nodes.filter(n => n.type === 'output')

    // Calcola posizioni
    const nodePositions = new Map<number, { x: number; y: number }>()

    // Input layer (sinistra)
    const inputSpacing = (height - padding * 2) / Math.max(inputNodes.length, 1)
    inputNodes.forEach((node, i) => {
      nodePositions.set(node.id, {
        x: padding + 20,
        y: padding + inputSpacing * (i + 0.5),
      })
    })

    // Hidden layer (centro) - distribuzione dinamica
    if (hiddenNodes.length > 0) {
      const hiddenCols = Math.ceil(Math.sqrt(hiddenNodes.length))
      const hiddenRows = Math.ceil(hiddenNodes.length / hiddenCols)
      const colWidth = (width - padding * 4 - 80) / (hiddenCols + 1)
      const rowHeight = (height - padding * 2) / (hiddenRows + 1)

      hiddenNodes.forEach((node, i) => {
        const col = i % hiddenCols
        const row = Math.floor(i / hiddenCols)
        nodePositions.set(node.id, {
          x: padding + 60 + colWidth * (col + 1),
          y: padding + rowHeight * (row + 1),
        })
      })
    }

    // Output layer (destra)
    const outputSpacing = (height - padding * 2) / Math.max(outputNodes.length, 1)
    outputNodes.forEach((node, i) => {
      nodePositions.set(node.id, {
        x: width - padding - 20,
        y: padding + outputSpacing * (i + 0.5),
      })
    })

    // Disegna connessioni
    genome.connections.forEach(conn => {
      const from = nodePositions.get(conn.inNode)
      const to = nodePositions.get(conn.outNode)
      if (!from || !to) return

      ctx.beginPath()
      ctx.moveTo(from.x, from.y)

      // Curva per connessioni ricorrenti
      if (conn.isRecurrent) {
        const midX = (from.x + to.x) / 2
        const midY = (from.y + to.y) / 2 - 30
        ctx.quadraticCurveTo(midX, midY, to.x, to.y)
      } else {
        ctx.lineTo(to.x, to.y)
      }

      // Colore basato su peso e stato
      if (!conn.enabled) {
        ctx.strokeStyle = 'rgba(100, 100, 100, 0.2)'
        ctx.lineWidth = 0.5
      } else {
        const weight = conn.weight
        const alpha = Math.min(0.8, Math.abs(weight) * 0.5 + 0.2)
        const hue = weight > 0 ? 120 : 0 // Verde positivo, rosso negativo
        ctx.strokeStyle = `hsla(${hue}, 70%, 50%, ${alpha})`
        ctx.lineWidth = Math.min(3, Math.abs(weight) * 2 + 0.5)
      }

      ctx.stroke()

      // Freccia per direzione
      if (conn.enabled) {
        const angle = Math.atan2(to.y - from.y, to.x - from.x)
        const arrowSize = 5
        const arrowX = to.x - Math.cos(angle) * 8
        const arrowY = to.y - Math.sin(angle) * 8

        ctx.beginPath()
        ctx.moveTo(arrowX, arrowY)
        ctx.lineTo(
          arrowX - arrowSize * Math.cos(angle - Math.PI / 6),
          arrowY - arrowSize * Math.sin(angle - Math.PI / 6)
        )
        ctx.lineTo(
          arrowX - arrowSize * Math.cos(angle + Math.PI / 6),
          arrowY - arrowSize * Math.sin(angle + Math.PI / 6)
        )
        ctx.closePath()
        ctx.fill()
      }
    })

    // Disegna nodi
    genome.nodes.forEach(node => {
      const pos = nodePositions.get(node.id)
      if (!pos) return

      const radius = node.type === 'input' ? 6 : node.type === 'output' ? 8 : 7
      const color = NODE_COLORS[node.type]

      // Glow per nodi attivi
      ctx.shadowColor = color
      ctx.shadowBlur = 10

      // Cerchio principale
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()

      // Bordo per attivazione
      ctx.shadowBlur = 0
      ctx.strokeStyle = ACTIVATION_COLORS[node.activation] || '#fff'
      ctx.lineWidth = 2
      ctx.stroke()

      // Indicatore memoria
      if (node.type === 'memory') {
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, radius + 4, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.5)'
        ctx.lineWidth = 1
        ctx.setLineDash([2, 2])
        ctx.stroke()
        ctx.setLineDash([])
      }
    })

    // Legenda attivazioni
    ctx.font = '8px monospace'
    ctx.fillStyle = '#666'
    let legendY = height - 10
    ctx.fillText('Attivazioni:', 5, legendY)
    let legendX = 60
    Object.entries(ACTIVATION_COLORS).forEach(([name, color]) => {
      ctx.fillStyle = color
      ctx.fillRect(legendX, legendY - 6, 8, 8)
      ctx.fillStyle = '#666'
      ctx.fillText(name, legendX + 10, legendY)
      legendX += 50
    })

  }, [genome, isExpanded])

  if (!genome) {
    return (
      <div className="bg-black/40 backdrop-blur rounded-lg p-3 border border-white/10">
        <div className="text-white/50 text-sm text-center">
          Seleziona un&apos;Anima per vedere il suo cervello NEAT
        </div>
      </div>
    )
  }

  return (
    <div className="bg-black/40 backdrop-blur rounded-lg border border-white/10 overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 py-2 border-b border-white/10 cursor-pointer hover:bg-white/5"
        onClick={onToggle}
      >
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
          <span className="text-sm font-medium text-white">
            Cervello NEAT
          </span>
          <span className="text-xs text-white/50">
            {animaName} (Gen {generation})
          </span>
        </div>
        <svg
          className={`w-4 h-4 text-white/50 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {isExpanded && (
        <>
          {/* Canvas per topologia */}
          <div className="p-2">
            <canvas
              ref={canvasRef}
              width={320}
              height={200}
              className="w-full rounded border border-white/5"
            />
          </div>

          {/* Statistiche */}
          {stats && (
            <div className="px-3 pb-3 grid grid-cols-2 gap-2 text-xs">
              <div className="flex justify-between">
                <span className="text-white/50">Nodi:</span>
                <span className="text-white">
                  {stats.totalNodes}
                  <span className="text-purple-400 ml-1">(+{stats.hiddenNodes}h)</span>
                  {stats.memoryNodes > 0 && (
                    <span className="text-cyan-400 ml-1">(+{stats.memoryNodes}m)</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Connessioni:</span>
                <span className="text-white">
                  {stats.enabledConnections}/{stats.totalConnections}
                  {stats.recurrentConnections > 0 && (
                    <span className="text-yellow-400 ml-1">({stats.recurrentConnections}r)</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Complessità:</span>
                <span className="text-white">{stats.complexity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Fitness:</span>
                <span className={stats.fitness > 0.5 ? 'text-green-400' : stats.fitness > 0 ? 'text-yellow-400' : 'text-red-400'}>
                  {stats.fitness.toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Avg Peso:</span>
                <span className="text-white">{stats.avgWeight.toFixed(3)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">StdDev:</span>
                <span className="text-white">{stats.weightStdDev.toFixed(3)}</span>
              </div>
            </div>
          )}

          {/* Legenda nodi */}
          <div className="px-3 pb-2 flex gap-3 text-[10px]">
            {Object.entries(NODE_COLORS).map(([type, color]) => (
              <div key={type} className="flex items-center gap-1">
                <div
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="text-white/40 capitalize">{type}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
