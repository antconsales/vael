'use client'

/**
 * VAEL - Deep Zoom Overlay
 *
 * Full-screen overlay that renders deep zoom visualizations
 * using Canvas 2D. Shows 6 progressive levels of inner-Anima
 * visualization with smooth transitions.
 */

import React, { useRef, useEffect, useCallback } from 'react'
import {
  type DeepZoomLevel,
  type DeepZoomData,
  DEEP_ZOOM_LEVELS,
  DEEP_ZOOM_LABELS,
} from '@/hooks/useDeepZoom'

// ============================================================================
// TYPES
// ============================================================================

interface DeepZoomOverlayProps {
  level: DeepZoomLevel
  levelIndex: number
  data: DeepZoomData | null
  progress: number
  transitioning: boolean
  animaName: string
  animaHue: number
  onDeeper: () => void
  onShallower: () => void
  onExit: () => void
}

// ============================================================================
// COMPONENT
// ============================================================================

export default function DeepZoomOverlay({
  level,
  levelIndex,
  data,
  progress,
  transitioning,
  animaName,
  animaHue,
  onDeeper,
  onShallower,
  onExit,
}: DeepZoomOverlayProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animFrameRef = useRef<number | null>(null)
  const timeRef = useRef(0)

  // Handle wheel events for navigation
  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (transitioning) return

    if (e.deltaY > 0) {
      onDeeper()
    } else {
      onShallower()
    }
  }, [onDeeper, onShallower, transitioning])

  // Handle keyboard events
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onExit()
    } else if (e.key === 'ArrowDown' || e.key === '+') {
      onDeeper()
    } else if (e.key === 'ArrowUp' || e.key === '-') {
      onShallower()
    }
  }, [onExit, onDeeper, onShallower])

  // Set up event listeners
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    canvas.addEventListener('wheel', handleWheel, { passive: false })
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      canvas.removeEventListener('wheel', handleWheel)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [handleWheel, handleKeyDown])

  // Canvas rendering loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const render = () => {
      timeRef.current += 0.016 // ~60fps

      // Resize canvas to parent
      const rect = canvas.getBoundingClientRect()
      if (canvas.width !== rect.width || canvas.height !== rect.height) {
        canvas.width = rect.width
        canvas.height = rect.height
      }

      const w = canvas.width
      const h = canvas.height
      const t = timeRef.current

      // Clear
      ctx.clearRect(0, 0, w, h)

      // Background
      const levelInfo = DEEP_ZOOM_LABELS[level]
      drawBackground(ctx, w, h, level, animaHue, t)

      // Level-specific visualization
      drawLevelVisualization(ctx, w, h, level, levelIndex, data, animaHue, t, progress)

      // Transition overlay
      if (transitioning) {
        ctx.fillStyle = `rgba(0, 0, 0, ${(1 - progress) * 0.5})`
        ctx.fillRect(0, 0, w, h)
      }

      animFrameRef.current = requestAnimationFrame(render)
    }

    animFrameRef.current = requestAnimationFrame(render)

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    }
  }, [level, levelIndex, data, animaHue, progress, transitioning])

  const levelInfo = DEEP_ZOOM_LABELS[level]

  return (
    <div className="absolute inset-0 z-30">
      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full cursor-ns-resize"
      />

      {/* UI Overlay */}
      <div className="absolute inset-0 pointer-events-none">
        {/* Exit hint */}
        <div className="absolute top-4 right-4 pointer-events-auto">
          <button
            onClick={onExit}
            className="rounded-lg bg-black/50 backdrop-blur-sm px-3 py-1.5 text-xs text-white/50 hover:text-white hover:bg-black/70 transition-colors border border-white/10"
          >
            ESC per uscire
          </button>
        </div>

        {/* Level indicator strip (left edge) */}
        <div className="absolute left-4 top-1/2 -translate-y-1/2 flex flex-col gap-3 pointer-events-auto">
          {DEEP_ZOOM_LEVELS.map((lvl, i) => {
            const info = DEEP_ZOOM_LABELS[lvl]
            const isCurrent = i === levelIndex
            return (
              <button
                key={lvl}
                onClick={() => {
                  if (i < levelIndex) onShallower()
                  else if (i > levelIndex) onDeeper()
                }}
                className="group relative flex items-center"
                title={info.name}
              >
                <div
                  className={`h-3 w-3 rounded-full transition-all duration-300 ${
                    isCurrent ? 'scale-125' : 'scale-75 opacity-40'
                  }`}
                  style={{
                    backgroundColor: isCurrent ? info.color : 'rgba(255,255,255,0.3)',
                    boxShadow: isCurrent ? `0 0 8px ${info.color}80` : 'none',
                  }}
                />
                {/* Label on hover */}
                <span className="absolute left-6 text-[10px] text-white/60 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                  {info.icon} {info.name}
                </span>
              </button>
            )
          })}
        </div>

        {/* Bottom info panel */}
        <div className="absolute bottom-0 left-0 right-0 p-5">
          <div className="max-w-xl mx-auto rounded-xl bg-black/60 backdrop-blur-xl border border-white/10 px-5 py-3.5">
            <div className="flex items-center gap-3 mb-1.5">
              <span className="text-lg">{levelInfo.icon}</span>
              <div>
                <span className="text-sm font-semibold text-white">{animaName}</span>
                <span className="text-white/30 mx-2">·</span>
                <span className="text-sm" style={{ color: levelInfo.color }}>{levelInfo.name}</span>
              </div>
              <div className="ml-auto text-[10px] text-white/30">
                Livello {levelIndex + 1}/6
              </div>
            </div>
            {data?.anima && (
              <div className="text-xs text-white/40">
                Gen {data.anima.generation} · {data.anima.age} tick · Energia {data.anima.energy.toFixed(0)}%
              </div>
            )}
            {/* Scroll hint */}
            <div className="mt-2 text-[10px] text-white/20 text-center">
              {levelIndex < 5 ? '↓ Scrolla per andare più in profondità' : '⚛ Livello quantico — il più profondo'}
              {levelIndex > 0 && ' · ↑ Scrolla per tornare'}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// CANVAS RENDERING FUNCTIONS
// ============================================================================

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  level: DeepZoomLevel,
  hue: number,
  t: number,
): void {
  const bgColors: Record<DeepZoomLevel, string> = {
    physical: '#0a0a1a',
    cellular: '#0a1a0f',
    neural: '#150a1f',
    memory: '#1a140a',
    dream: '#0f0a1a',
    quantum: '#0a0a0a',
  }

  ctx.fillStyle = bgColors[level]
  ctx.fillRect(0, 0, w, h)

  // Subtle animated gradient
  const grad = ctx.createRadialGradient(
    w / 2 + Math.sin(t * 0.3) * 50,
    h / 2 + Math.cos(t * 0.2) * 30,
    0,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.6,
  )
  grad.addColorStop(0, `hsla(${hue}, 40%, 15%, 0.3)`)
  grad.addColorStop(1, 'transparent')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
}

function drawLevelVisualization(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  level: DeepZoomLevel,
  levelIndex: number,
  data: DeepZoomData | null,
  hue: number,
  t: number,
  progress: number,
): void {
  const cx = w / 2
  const cy = h / 2
  const alpha = Math.min(1, progress)

  ctx.globalAlpha = alpha
  ctx.save()

  switch (level) {
    case 'physical':
      drawPhysical(ctx, w, h, cx, cy, hue, t, data)
      break
    case 'cellular':
      drawCellular(ctx, w, h, cx, cy, hue, t, data)
      break
    case 'neural':
      drawNeural(ctx, w, h, cx, cy, hue, t, data)
      break
    case 'memory':
      drawMemory(ctx, w, h, cx, cy, hue, t, data)
      break
    case 'dream':
      drawDream(ctx, w, h, cx, cy, hue, t, data)
      break
    case 'quantum':
      drawQuantum(ctx, w, h, cx, cy, hue, t, data)
      break
  }

  ctx.restore()
  ctx.globalAlpha = 1
}

// ---- Physical Level ----
function drawPhysical(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  cx: number, cy: number,
  hue: number, t: number,
  data: DeepZoomData | null,
): void {
  // Central body - pulsing circle
  const baseR = Math.min(w, h) * 0.15
  const pulse = 1 + Math.sin(t * 2) * 0.05
  const r = baseR * pulse

  // Glow
  const glow = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.5)
  glow.addColorStop(0, `hsla(${hue}, 70%, 60%, 0.4)`)
  glow.addColorStop(1, 'transparent')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2)
  ctx.fill()

  // Body
  ctx.fillStyle = `hsl(${hue}, 70%, 50%)`
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  // Appendages (simple orbiting dots)
  const appendageCount = data?.morphology ? 4 : 3
  for (let i = 0; i < appendageCount; i++) {
    const angle = (i / appendageCount) * Math.PI * 2 + t * 0.5
    const dist = r * 1.3
    const ax = cx + Math.cos(angle) * dist
    const ay = cy + Math.sin(angle) * dist

    ctx.fillStyle = `hsla(${(hue + i * 40) % 360}, 60%, 60%, 0.8)`
    ctx.beginPath()
    ctx.arc(ax, ay, 6, 0, Math.PI * 2)
    ctx.fill()
  }

  // Energy ring
  const energy = data?.anima?.energy ?? 50
  ctx.strokeStyle = `hsla(${hue}, 50%, 50%, 0.3)`
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, r + 20, 0, Math.PI * 2)
  ctx.stroke()

  ctx.strokeStyle = `hsla(${energy > 50 ? 120 : energy > 20 ? 50 : 0}, 70%, 50%, 0.7)`
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, r + 20, -Math.PI / 2, -Math.PI / 2 + (energy / 100) * Math.PI * 2)
  ctx.stroke()
}

// ---- Cellular Level ----
function drawCellular(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  cx: number, cy: number,
  hue: number, t: number,
  data: DeepZoomData | null,
): void {
  // Energy nodes
  const nodeCount = 8
  for (let i = 0; i < nodeCount; i++) {
    const angle = (i / nodeCount) * Math.PI * 2
    const dist = Math.min(w, h) * 0.2 + Math.sin(t * 1.5 + i) * 15
    const nx = cx + Math.cos(angle) * dist
    const ny = cy + Math.sin(angle) * dist
    const nr = 8 + Math.sin(t * 2 + i * 0.7) * 3

    // Flow line to center
    ctx.strokeStyle = `hsla(${120}, 50%, 50%, ${0.15 + Math.sin(t + i) * 0.1})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(nx, ny)
    ctx.stroke()

    // Node
    const nodeGlow = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 2)
    nodeGlow.addColorStop(0, `hsla(${120 + i * 15}, 60%, 60%, 0.6)`)
    nodeGlow.addColorStop(1, 'transparent')
    ctx.fillStyle = nodeGlow
    ctx.beginPath()
    ctx.arc(nx, ny, nr * 2, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = `hsl(${120 + i * 15}, 60%, 50%)`
    ctx.beginPath()
    ctx.arc(nx, ny, nr, 0, Math.PI * 2)
    ctx.fill()
  }

  // Core
  const coreR = 15 + Math.sin(t * 3) * 2
  ctx.fillStyle = `hsla(${hue}, 70%, 60%, 0.8)`
  ctx.beginPath()
  ctx.arc(cx, cy, coreR, 0, Math.PI * 2)
  ctx.fill()

  // Flowing particles
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2 + t * 0.8
    const dist = (t * 30 + i * 20) % (Math.min(w, h) * 0.25)
    const px = cx + Math.cos(angle) * dist
    const py = cy + Math.sin(angle) * dist

    ctx.fillStyle = `hsla(${120}, 60%, 70%, ${0.6 - dist / (Math.min(w, h) * 0.25) * 0.5})`
    ctx.beginPath()
    ctx.arc(px, py, 2, 0, Math.PI * 2)
    ctx.fill()
  }
}

// ---- Neural Level ----
function drawNeural(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  cx: number, cy: number,
  hue: number, t: number,
  data: DeepZoomData | null,
): void {
  const relationships = (data?.relationships as Array<{ targetId: string; type: string; strength: number }>) || []
  const nodeCount = Math.max(4, relationships.length + 1)

  // Generate stable node positions using index
  const nodes: Array<{ x: number; y: number; r: number; color: string; label: string }> = []

  // Self node at center
  nodes.push({ x: cx, y: cy, r: 12, color: `hsl(${hue}, 70%, 60%)`, label: 'Self' })

  // Relationship nodes
  for (let i = 0; i < Math.min(nodeCount - 1, 12); i++) {
    const angle = (i / (nodeCount - 1)) * Math.PI * 2 + Math.sin(t * 0.2) * 0.1
    const dist = Math.min(w, h) * (0.15 + (i % 3) * 0.07)
    const nx = cx + Math.cos(angle) * dist
    const ny = cy + Math.sin(angle) * dist
    const rel = relationships[i]

    nodes.push({
      x: nx,
      y: ny,
      r: 6 + (rel?.strength ?? 0.5) * 4,
      color: `hsl(${(hue + (i + 1) * 50) % 360}, 50%, 55%)`,
      label: rel?.type || '',
    })
  }

  // Draw connections
  for (let i = 1; i < nodes.length; i++) {
    const strength = relationships[i - 1]?.strength ?? 0.3
    const pulse = 0.3 + Math.sin(t * 1.5 + i) * 0.15

    ctx.strokeStyle = `hsla(${hue}, 40%, 60%, ${strength * 0.4 + pulse})`
    ctx.lineWidth = strength * 2.5
    ctx.beginPath()
    ctx.moveTo(nodes[0].x, nodes[0].y)
    ctx.lineTo(nodes[i].x, nodes[i].y)
    ctx.stroke()
  }

  // Draw nodes
  for (const node of nodes) {
    const glow = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, node.r * 2.5)
    glow.addColorStop(0, node.color.replace(')', ', 0.4)').replace('hsl(', 'hsla('))
    glow.addColorStop(1, 'transparent')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(node.x, node.y, node.r * 2.5, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = node.color
    ctx.beginPath()
    ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2)
    ctx.fill()
  }
}

// ---- Memory Level ----
function drawMemory(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  cx: number, cy: number,
  hue: number, t: number,
  data: DeepZoomData | null,
): void {
  const memories = (data?.memories as Array<{ type: string; data: unknown }>) || []
  const memCount = Math.max(8, memories.length)

  // Memory orbs floating
  const memColors: Record<string, string> = {
    encounter: '#3498DB',
    discovery: '#27AE60',
    danger: '#E74C3C',
    joy: '#F39C12',
    loss: '#9B59B6',
    birth: '#FFD700',
  }

  for (let i = 0; i < memCount; i++) {
    const seed = i * 127.1 + 311.7
    const ox = Math.sin(seed) * w * 0.35 + Math.sin(t * 0.3 + i * 0.5) * 20
    const oy = Math.cos(seed * 0.7) * h * 0.25 + Math.cos(t * 0.25 + i * 0.3) * 15
    const mx = cx + ox
    const my = cy + oy
    const mr = 6 + Math.sin(t + i * 1.1) * 2

    const memType = memories[i] ? (memories[i] as { type: string }).type : ['encounter', 'joy', 'discovery'][i % 3]
    const color = memColors[memType] || '#888'
    const opacity = 0.4 + Math.sin(t * 0.8 + i) * 0.2

    // Glow
    const glow = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 3)
    glow.addColorStop(0, color + Math.round(opacity * 80).toString(16).padStart(2, '0'))
    glow.addColorStop(1, 'transparent')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(mx, my, mr * 3, 0, Math.PI * 2)
    ctx.fill()

    // Orb
    ctx.fillStyle = color + Math.round(opacity * 255).toString(16).padStart(2, '0')
    ctx.beginPath()
    ctx.arc(mx, my, mr, 0, Math.PI * 2)
    ctx.fill()
  }

  // Timeline bar at bottom
  const barY = h * 0.7
  const barW = w * 0.6
  const barX = cx - barW / 2
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(barX, barY)
  ctx.lineTo(barX + barW, barY)
  ctx.stroke()

  // Timeline dots
  for (let i = 0; i < Math.min(memCount, 15); i++) {
    const dx = barX + (i / Math.min(memCount, 15)) * barW
    ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + (i === Math.floor(t) % memCount ? 0.5 : 0)})`
    ctx.beginPath()
    ctx.arc(dx, barY, 2.5, 0, Math.PI * 2)
    ctx.fill()
  }
}

// ---- Dream Level ----
function drawDream(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  cx: number, cy: number,
  hue: number, t: number,
  data: DeepZoomData | null,
): void {
  // Dreamy flowing shapes
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + t * 0.15
    const dist = Math.min(w, h) * 0.2 + Math.sin(t * 0.3 + i * 2) * 40
    const sx = cx + Math.cos(angle) * dist
    const sy = cy + Math.sin(angle) * dist
    const sr = 30 + Math.sin(t * 0.5 + i) * 15

    const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr)
    grad.addColorStop(0, `hsla(${(hue + i * 60) % 360}, 60%, 50%, 0.25)`)
    grad.addColorStop(0.5, `hsla(${(hue + i * 60 + 30) % 360}, 40%, 40%, 0.1)`)
    grad.addColorStop(1, 'transparent')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(sx, sy, sr, 0, Math.PI * 2)
    ctx.fill()
  }

  // Floating ribbons
  ctx.strokeStyle = `hsla(${hue}, 50%, 60%, 0.15)`
  ctx.lineWidth = 2
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    for (let j = 0; j < 50; j++) {
      const x = (j / 50) * w
      const y = cy + Math.sin(j * 0.2 + t + i * 2) * 60 + Math.sin(j * 0.05 + t * 0.5) * 30
      if (j === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // Central consciousness
  const coreR = 20 + Math.sin(t) * 5
  const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 3)
  coreGrad.addColorStop(0, `hsla(${hue}, 60%, 70%, 0.5)`)
  coreGrad.addColorStop(0.5, `hsla(${hue + 30}, 40%, 50%, 0.15)`)
  coreGrad.addColorStop(1, 'transparent')
  ctx.fillStyle = coreGrad
  ctx.beginPath()
  ctx.arc(cx, cy, coreR * 3, 0, Math.PI * 2)
  ctx.fill()
}

// ---- Quantum Level ----
function drawQuantum(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  cx: number, cy: number,
  hue: number, t: number,
  data: DeepZoomData | null,
): void {
  // Wave function
  ctx.strokeStyle = `hsla(${50}, 70%, 60%, 0.5)`
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let x = 0; x < w; x += 2) {
    const freq = 0.02 + Math.sin(t * 0.3) * 0.005
    const amp = 40 + Math.sin(t * 0.5) * 10
    const y = cy + Math.sin(x * freq + t * 2) * amp * Math.exp(-Math.pow((x - cx) / (w * 0.3), 2))
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // Mirror wave
  ctx.strokeStyle = `hsla(${50}, 70%, 60%, 0.2)`
  ctx.beginPath()
  for (let x = 0; x < w; x += 2) {
    const freq = 0.02 + Math.sin(t * 0.3) * 0.005
    const amp = 40 + Math.sin(t * 0.5) * 10
    const y = cy - Math.sin(x * freq + t * 2) * amp * Math.exp(-Math.pow((x - cx) / (w * 0.3), 2))
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // Probability orbs
  const probs = ['Sopravvivenza', 'Riproduzione', 'Evoluzione', 'Trascendenza']
  const probValues = [0.8, 0.2, 0.05, 0.01]
  const probColors = ['#22c55e', '#3b82f6', '#a855f7', '#f59e0b']

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + t * 0.2
    const dist = Math.min(w, h) * 0.25
    const px = cx + Math.cos(angle) * dist
    const py = cy + Math.sin(angle) * dist
    const pr = 15 * probValues[i] + 5

    // Glow
    const glow = ctx.createRadialGradient(px, py, 0, px, py, pr * 3)
    glow.addColorStop(0, probColors[i] + '60')
    glow.addColorStop(1, 'transparent')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(px, py, pr * 3, 0, Math.PI * 2)
    ctx.fill()

    // Orb
    ctx.fillStyle = probColors[i] + '99'
    ctx.beginPath()
    ctx.arc(px, py, pr, 0, Math.PI * 2)
    ctx.fill()

    // Label
    ctx.fillStyle = 'rgba(255,255,255,0.4)'
    ctx.font = '9px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(probs[i], px, py + pr + 14)
    ctx.fillText(`${(probValues[i] * 100).toFixed(0)}%`, px, py + pr + 24)
  }

  // Entanglement lines
  ctx.strokeStyle = `hsla(${50}, 50%, 50%, 0.1)`
  ctx.lineWidth = 1
  ctx.setLineDash([4, 6])
  for (let i = 0; i < 3; i++) {
    const a1 = (i / 4) * Math.PI * 2 + t * 0.2
    const a2 = ((i + 2) / 4) * Math.PI * 2 + t * 0.2
    const dist = Math.min(w, h) * 0.25
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a1) * dist, cy + Math.sin(a1) * dist)
    ctx.lineTo(cx + Math.cos(a2) * dist, cy + Math.sin(a2) * dist)
    ctx.stroke()
  }
  ctx.setLineDash([])
}
