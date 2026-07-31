'use client'

/**
 * VAEL - Lineage Tree Tab Component
 *
 * SVG tree visualization of Anima lineage for the Sidebar advanced section.
 */

import React, { useMemo } from 'react'
import { GitBranch } from 'lucide-react'
import { useLineage, type LineageTreeNode } from '@/hooks/useLineage'

// ============================================================================
// CONSTANTS
// ============================================================================

const NODE_RADIUS = 6
const NODE_RADIUS_ROOT = 8
const LEVEL_HEIGHT = 40
const NODE_SPACING = 28
const PADDING_X = 16
const PADDING_Y = 16
const MAX_DEPTH = 4

// ============================================================================
// LAYOUT
// ============================================================================

interface LayoutNode {
  id: string
  name: string
  hue: number
  isAlive: boolean
  generation: number
  fitness: number
  mutations: string[]
  x: number
  y: number
  children: LayoutNode[]
}

function layoutTree(node: LineageTreeNode, depth: number = 0): LayoutNode {
  const truncatedChildren = depth < MAX_DEPTH
    ? node.children.map(c => layoutTree(c, depth + 1))
    : []

  return {
    id: node.id,
    name: node.name,
    hue: node.hue,
    isAlive: node.isAlive,
    generation: node.generation,
    fitness: node.stats.fitness,
    mutations: node.stats.mutations,
    x: 0,
    y: depth * LEVEL_HEIGHT + PADDING_Y,
    children: truncatedChildren,
  }
}

function getLeafCount(node: LayoutNode): number {
  if (node.children.length === 0) return 1
  return node.children.reduce((sum, c) => sum + getLeafCount(c), 0)
}

function assignXPositions(node: LayoutNode, startX: number): number {
  if (node.children.length === 0) {
    node.x = startX + PADDING_X
    return startX + NODE_SPACING
  }

  let currentX = startX
  for (const child of node.children) {
    currentX = assignXPositions(child, currentX)
  }

  // Center parent above children
  const firstChild = node.children[0]
  const lastChild = node.children[node.children.length - 1]
  node.x = (firstChild.x + lastChild.x) / 2

  return currentX
}

function getMaxX(node: LayoutNode): number {
  let max = node.x
  for (const child of node.children) {
    max = Math.max(max, getMaxX(child))
  }
  return max
}

function getMaxY(node: LayoutNode): number {
  let max = node.y
  for (const child of node.children) {
    max = Math.max(max, getMaxY(child))
  }
  return max
}

// ============================================================================
// COMPONENT
// ============================================================================

interface LineageTreeTabProps {
  animaId: string | null
  animaName: string | null
}

export default function LineageTreeTab({ animaId, animaName }: LineageTreeTabProps): React.JSX.Element {
  const { tree, lineageInfo, isLoading } = useLineage(animaId)

  const layout = useMemo(() => {
    if (!tree) return null
    const root = layoutTree(tree)
    assignXPositions(root, 0)
    return root
  }, [tree])

  if (!animaId) {
    return (
      <div className="flex flex-col items-center justify-center py-4 text-center">
        <GitBranch size={20} className="text-white/20 mb-1.5" />
        <div className="text-xs text-white/40">
          Seleziona un'Anima per vederne il lignaggio
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="text-center py-4 text-xs text-white/40">
        Caricamento lignaggio...
      </div>
    )
  }

  if (!layout) {
    return (
      <div className="text-center py-4 text-xs text-white/40">
        Nessun dato di lignaggio disponibile
      </div>
    )
  }

  const svgWidth = Math.max(getMaxX(layout) + PADDING_X * 2, 200)
  const svgHeight = getMaxY(layout) + PADDING_Y + NODE_RADIUS * 2

  const STATUS_COLORS: Record<string, string> = {
    thriving: 'text-emerald-400',
    stable: 'text-blue-400',
    declining: 'text-amber-400',
    extinct: 'text-red-400',
  }

  return (
    <div className="space-y-2">
      {/* Lineage summary */}
      {lineageInfo && (
        <div className="rounded bg-white/5 px-2 py-1.5 text-[10px] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-white/60">{lineageInfo.rootName}</span>
            <span className={`font-medium capitalize ${STATUS_COLORS[lineageInfo.status] || 'text-white/40'}`}>
              {lineageInfo.status}
            </span>
          </div>
          <div className="flex gap-3 text-white/40">
            <span>{lineageInfo.livingMembers}/{lineageInfo.totalMembers} vivi</span>
            <span>Gen {lineageInfo.maxGeneration}</span>
          </div>
          {/* Survival score bar */}
          <div className="flex items-center gap-1.5">
            <span className="text-white/30">Sopravv.</span>
            <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500/70"
                style={{ width: `${lineageInfo.survivalScore * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Tree visualization */}
      <div className="overflow-x-auto">
        <svg width={svgWidth} height={svgHeight} className="block">
          <TreeEdges node={layout} />
          <TreeNodes node={layout} selectedId={animaId} />
        </svg>
      </div>
    </div>
  )
}

// ============================================================================
// SVG SUBCOMPONENTS
// ============================================================================

function TreeEdges({ node }: { node: LayoutNode }): React.JSX.Element {
  return (
    <>
      {node.children.map(child => (
        <g key={`edge-${node.id}-${child.id}`}>
          <line
            x1={node.x}
            y1={node.y + NODE_RADIUS}
            x2={child.x}
            y2={child.y - NODE_RADIUS}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth={1}
          />
          <TreeEdges node={child} />
        </g>
      ))}
    </>
  )
}

function TreeNodes({ node, selectedId }: { node: LayoutNode; selectedId: string | null }): React.JSX.Element {
  const isSelected = node.id === selectedId
  const r = isSelected ? NODE_RADIUS_ROOT : NODE_RADIUS
  const fillColor = `hsl(${node.hue}, 70%, 50%)`

  return (
    <>
      {/* Glow for selected */}
      {isSelected && (
        <circle
          cx={node.x}
          cy={node.y}
          r={r + 3}
          fill="none"
          stroke={fillColor}
          strokeWidth={1}
          opacity={0.4}
        />
      )}

      {/* Node circle */}
      <circle
        cx={node.x}
        cy={node.y}
        r={r}
        fill={fillColor}
        stroke={node.isAlive ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.15)'}
        strokeWidth={node.isAlive ? 1.5 : 1}
        strokeDasharray={node.isAlive ? undefined : '2,2'}
      />

      {/* Name label */}
      <text
        x={node.x}
        y={node.y + r + 10}
        textAnchor="middle"
        fill="rgba(255,255,255,0.5)"
        fontSize={8}
        fontFamily="monospace"
      >
        {node.name.length > 8 ? node.name.slice(0, 7) + '…' : node.name}
      </text>

      {/* Render children */}
      {node.children.map(child => (
        <TreeNodes key={child.id} node={child} selectedId={selectedId} />
      ))}
    </>
  )
}
