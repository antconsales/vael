/**
 * VAEL - Lineage Tracker
 *
 * Tracks family trees, evolutionary branches, and genetic heritage.
 * Perfect for research analysis and visualizing evolutionary history.
 *
 * FEATURES:
 * - Complete family tree tracking
 * - Lineage success metrics
 * - Mutation tracking across generations
 * - Dominant trait identification
 * - Extinction/thriving detection
 * - Visual genealogy export
 */

import { generateId } from './utils'

// ============================================================================
// TYPES
// ============================================================================

/** Record of a single Anima in the lineage */
export interface LineageNode {
  id: string
  name: string
  generation: number
  birthTick: number
  deathTick: number | null

  // Parentage
  parentIds: string[]           // Can have 0-2 parents
  childIds: string[]

  // Genetic info
  hue: number
  mutations: string[]
  dominantTraits: string[]

  // Life stats
  maxEnergy: number
  lifespan: number | null       // null if still alive
  offspringCount: number
  fitnessScore: number

  // Lineage info
  lineageId: string             // Root ancestor's ID
  branchId: string              // Specific branch within lineage
}

/** A complete lineage (family tree) */
export interface Lineage {
  id: string
  rootId: string                // Original ancestor
  rootName: string
  startTick: number

  // Current state
  livingMembers: number
  totalMembers: number
  currentGeneration: number
  maxGeneration: number

  // Success metrics
  survivalScore: number         // 0-1, how well the lineage survives
  expansionRate: number         // Average offspring per member
  mutationDiversity: number     // Variety of mutations
  dominantHue: number           // Most common hue

  // Status
  status: 'thriving' | 'stable' | 'declining' | 'extinct'
  extinctionTick: number | null

  // Branches
  branches: Map<string, LineageBranch>
}

/** A branch within a lineage */
export interface LineageBranch {
  id: string
  lineageId: string
  parentBranchId: string | null
  divergedAtTick: number
  divergedAtGeneration: number

  // Characteristics that define this branch
  distinctiveTraits: string[]
  averageHue: number

  members: number
  livingMembers: number
  status: 'active' | 'dormant' | 'extinct'
}

/** Statistics about a lineage */
export interface LineageStats {
  totalLineages: number
  activeLineages: number
  extinctLineages: number
  oldestLineage: { id: string; age: number } | null
  largestLineage: { id: string; members: number } | null
  mostSuccessful: { id: string; score: number } | null
  averageGenerations: number
  totalTrackedAnimae: number
}

/** For visualization */
export interface LineageTreeNode {
  id: string
  name: string
  generation: number
  hue: number
  isAlive: boolean
  children: LineageTreeNode[]
  stats: {
    fitness: number
    offspringCount: number
    mutations: string[]
  }
}

// ============================================================================
// STATE
// ============================================================================

let lineages: Map<string, Lineage> = new Map()
let nodes: Map<string, LineageNode> = new Map()
let nodeToLineage: Map<string, string> = new Map()  // Quick lookup

// ============================================================================
// NODE MANAGEMENT
// ============================================================================

/**
 * Register a new Anima in the lineage system
 */
export function registerBirth(
  id: string,
  name: string,
  generation: number,
  birthTick: number,
  parentIds: string[],
  hue: number,
  mutations: string[] = [],
  dominantTraits: string[] = []
): LineageNode {
  // Determine lineage
  let lineageId: string
  let branchId: string

  if (parentIds.length === 0) {
    // New root lineage
    lineageId = id
    branchId = id
    createLineage(id, name, birthTick, hue)
  } else {
    // Inherit from parents
    const parentNode = nodes.get(parentIds[0])
    if (parentNode) {
      lineageId = parentNode.lineageId

      // Check if this creates a new branch (significant mutation or trait change)
      if (shouldCreateBranch(parentNode, mutations, hue)) {
        branchId = createBranch(lineageId, parentNode.branchId, birthTick, generation, mutations, hue)
      } else {
        branchId = parentNode.branchId
      }
    } else {
      // Orphan - create new lineage
      lineageId = id
      branchId = id
      createLineage(id, name, birthTick, hue)
    }
  }

  const node: LineageNode = {
    id,
    name,
    generation,
    birthTick,
    deathTick: null,
    parentIds,
    childIds: [],
    hue,
    mutations,
    dominantTraits,
    maxEnergy: 0,
    lifespan: null,
    offspringCount: 0,
    fitnessScore: 0,
    lineageId,
    branchId,
  }

  nodes.set(id, node)
  nodeToLineage.set(id, lineageId)

  // Update parent's child list
  for (const parentId of parentIds) {
    const parent = nodes.get(parentId)
    if (parent) {
      parent.childIds.push(id)
      parent.offspringCount++
    }
  }

  // Update lineage stats
  updateLineageOnBirth(lineageId, generation)

  return node
}

/**
 * Register an Anima's death
 */
export function registerDeath(
  id: string,
  deathTick: number,
  finalEnergy: number,
  fitnessScore: number
): void {
  const node = nodes.get(id)
  if (!node) return

  node.deathTick = deathTick
  node.lifespan = deathTick - node.birthTick
  node.maxEnergy = Math.max(node.maxEnergy, finalEnergy)
  node.fitnessScore = fitnessScore

  // Update lineage stats
  const lineageId = nodeToLineage.get(id)
  if (lineageId) {
    updateLineageOnDeath(lineageId)
  }
}

/**
 * Update node's max energy (called during life)
 */
export function updateNodeEnergy(id: string, energy: number): void {
  const node = nodes.get(id)
  if (node) {
    node.maxEnergy = Math.max(node.maxEnergy, energy)
  }
}

// ============================================================================
// LINEAGE MANAGEMENT
// ============================================================================

function createLineage(rootId: string, rootName: string, startTick: number, hue: number): Lineage {
  const lineage: Lineage = {
    id: rootId,
    rootId,
    rootName,
    startTick,
    livingMembers: 1,
    totalMembers: 1,
    currentGeneration: 1,
    maxGeneration: 1,
    survivalScore: 1.0,
    expansionRate: 0,
    mutationDiversity: 0,
    dominantHue: hue,
    status: 'stable',
    extinctionTick: null,
    branches: new Map(),
  }

  // Create root branch
  lineage.branches.set(rootId, {
    id: rootId,
    lineageId: rootId,
    parentBranchId: null,
    divergedAtTick: startTick,
    divergedAtGeneration: 1,
    distinctiveTraits: [],
    averageHue: hue,
    members: 1,
    livingMembers: 1,
    status: 'active',
  })

  lineages.set(rootId, lineage)
  return lineage
}

function shouldCreateBranch(parent: LineageNode, mutations: string[], hue: number): boolean {
  // Create branch if:
  // 1. Has new unique mutations
  // 2. Significant hue shift (>60 degrees)

  const newMutations = mutations.filter(m => !parent.mutations.includes(m))
  if (newMutations.length >= 2) return true

  const hueDiff = Math.abs(hue - parent.hue)
  const normalizedDiff = Math.min(hueDiff, 360 - hueDiff)
  if (normalizedDiff > 60) return true

  return false
}

function createBranch(
  lineageId: string,
  parentBranchId: string,
  tick: number,
  generation: number,
  mutations: string[],
  hue: number
): string {
  const lineage = lineages.get(lineageId)
  if (!lineage) return parentBranchId

  const branchId = generateId()

  const branch: LineageBranch = {
    id: branchId,
    lineageId,
    parentBranchId,
    divergedAtTick: tick,
    divergedAtGeneration: generation,
    distinctiveTraits: mutations,
    averageHue: hue,
    members: 1,
    livingMembers: 1,
    status: 'active',
  }

  lineage.branches.set(branchId, branch)
  return branchId
}

function updateLineageOnBirth(lineageId: string, generation: number): void {
  const lineage = lineages.get(lineageId)
  if (!lineage) return

  lineage.livingMembers++
  lineage.totalMembers++
  lineage.currentGeneration = Math.max(lineage.currentGeneration, generation)
  lineage.maxGeneration = Math.max(lineage.maxGeneration, generation)

  // Update status
  if (lineage.livingMembers > 10) {
    lineage.status = 'thriving'
  } else if (lineage.livingMembers > 3) {
    lineage.status = 'stable'
  }

  // Update expansion rate
  lineage.expansionRate = lineage.totalMembers / Math.max(1, lineage.maxGeneration)

  // Recalculate survival score
  updateSurvivalScore(lineage)
}

function updateLineageOnDeath(lineageId: string): void {
  const lineage = lineages.get(lineageId)
  if (!lineage) return

  lineage.livingMembers--

  if (lineage.livingMembers === 0) {
    lineage.status = 'extinct'
    lineage.extinctionTick = Date.now()
  } else if (lineage.livingMembers < 3) {
    lineage.status = 'declining'
  }

  updateSurvivalScore(lineage)
}

function updateSurvivalScore(lineage: Lineage): void {
  // Survival score based on:
  // - Current living members
  // - Generations reached
  // - Expansion rate

  const memberScore = Math.min(1, lineage.livingMembers / 20)
  const generationScore = Math.min(1, lineage.maxGeneration / 30)
  const expansionScore = Math.min(1, lineage.expansionRate / 3)

  lineage.survivalScore = (memberScore * 0.4 + generationScore * 0.4 + expansionScore * 0.2)
}

// ============================================================================
// QUERIES
// ============================================================================

/**
 * Get a node by ID
 */
export function getNode(id: string): LineageNode | undefined {
  return nodes.get(id)
}

/**
 * Get a lineage by ID
 */
export function getLineage(id: string): Lineage | undefined {
  return lineages.get(id)
}

/**
 * Get lineage for an Anima
 */
export function getLineageForAnima(animaId: string): Lineage | undefined {
  const lineageId = nodeToLineage.get(animaId)
  if (lineageId) {
    return lineages.get(lineageId)
  }
  return undefined
}

/**
 * Get all ancestors of an Anima
 */
export function getAncestors(id: string, maxDepth = 10): LineageNode[] {
  const ancestors: LineageNode[] = []
  const visited = new Set<string>()

  function traverse(nodeId: string, depth: number): void {
    if (depth >= maxDepth || visited.has(nodeId)) return
    visited.add(nodeId)

    const node = nodes.get(nodeId)
    if (!node) return

    for (const parentId of node.parentIds) {
      const parent = nodes.get(parentId)
      if (parent) {
        ancestors.push(parent)
        traverse(parentId, depth + 1)
      }
    }
  }

  traverse(id, 0)
  return ancestors
}

/**
 * Get all descendants of an Anima
 */
export function getDescendants(id: string, maxDepth = 10): LineageNode[] {
  const descendants: LineageNode[] = []
  const visited = new Set<string>()

  function traverse(nodeId: string, depth: number): void {
    if (depth >= maxDepth || visited.has(nodeId)) return
    visited.add(nodeId)

    const node = nodes.get(nodeId)
    if (!node) return

    for (const childId of node.childIds) {
      const child = nodes.get(childId)
      if (child) {
        descendants.push(child)
        traverse(childId, depth + 1)
      }
    }
  }

  traverse(id, 0)
  return descendants
}

/**
 * Get siblings of an Anima
 */
export function getSiblings(id: string): LineageNode[] {
  const node = nodes.get(id)
  if (!node || node.parentIds.length === 0) return []

  const siblings: LineageNode[] = []
  const parentNode = nodes.get(node.parentIds[0])

  if (parentNode) {
    for (const sibId of parentNode.childIds) {
      if (sibId !== id) {
        const sib = nodes.get(sibId)
        if (sib) siblings.push(sib)
      }
    }
  }

  return siblings
}

/**
 * Get family tree for visualization
 */
export function getFamilyTree(rootId: string, maxDepth = 5): LineageTreeNode | null {
  const node = nodes.get(rootId)
  if (!node) return null

  function buildTree(nodeId: string, depth: number): LineageTreeNode | null {
    if (depth >= maxDepth) return null

    const n = nodes.get(nodeId)
    if (!n) return null

    return {
      id: n.id,
      name: n.name,
      generation: n.generation,
      hue: n.hue,
      isAlive: n.deathTick === null,
      children: n.childIds
        .map(cid => buildTree(cid, depth + 1))
        .filter((c): c is LineageTreeNode => c !== null),
      stats: {
        fitness: n.fitnessScore,
        offspringCount: n.offspringCount,
        mutations: n.mutations,
      },
    }
  }

  return buildTree(rootId, 0)
}

// ============================================================================
// STATISTICS
// ============================================================================

/**
 * Get overall lineage statistics
 */
export function getLineageStats(): LineageStats {
  const allLineages = Array.from(lineages.values())
  const active = allLineages.filter(l => l.status !== 'extinct')
  const extinct = allLineages.filter(l => l.status === 'extinct')

  let oldest: { id: string; age: number } | null = null
  let largest: { id: string; members: number } | null = null
  let mostSuccessful: { id: string; score: number } | null = null

  for (const l of allLineages) {
    const age = l.maxGeneration
    if (!oldest || age > oldest.age) {
      oldest = { id: l.id, age }
    }

    if (!largest || l.totalMembers > largest.members) {
      largest = { id: l.id, members: l.totalMembers }
    }

    if (!mostSuccessful || l.survivalScore > mostSuccessful.score) {
      mostSuccessful = { id: l.id, score: l.survivalScore }
    }
  }

  const avgGenerations = allLineages.length > 0
    ? allLineages.reduce((sum, l) => sum + l.maxGeneration, 0) / allLineages.length
    : 0

  return {
    totalLineages: allLineages.length,
    activeLineages: active.length,
    extinctLineages: extinct.length,
    oldestLineage: oldest,
    largestLineage: largest,
    mostSuccessful,
    averageGenerations: avgGenerations,
    totalTrackedAnimae: nodes.size,
  }
}

/**
 * Get top lineages by various metrics
 */
export function getTopLineages(count = 5): {
  bySize: Lineage[]
  byAge: Lineage[]
  bySurvival: Lineage[]
} {
  const all = Array.from(lineages.values())

  return {
    bySize: [...all].sort((a, b) => b.totalMembers - a.totalMembers).slice(0, count),
    byAge: [...all].sort((a, b) => b.maxGeneration - a.maxGeneration).slice(0, count),
    bySurvival: [...all].sort((a, b) => b.survivalScore - a.survivalScore).slice(0, count),
  }
}

/**
 * Find dominant mutations across all lineages
 */
export function getDominantMutations(): { mutation: string; count: number }[] {
  const counts: Map<string, number> = new Map()

  for (const node of nodes.values()) {
    for (const mutation of node.mutations) {
      counts.set(mutation, (counts.get(mutation) || 0) + 1)
    }
  }

  return Array.from(counts.entries())
    .map(([mutation, count]) => ({ mutation, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20)
}

// ============================================================================
// CLEANUP & RESET
// ============================================================================

/**
 * Prune very old extinct lineages to save memory
 */
export function pruneOldLineages(currentTick: number, maxAge = 50000): void {
  for (const [id, lineage] of lineages) {
    if (lineage.status === 'extinct' &&
        lineage.extinctionTick &&
        currentTick - lineage.extinctionTick > maxAge) {
      // Remove all nodes from this lineage
      for (const [nodeId, nodeLineageId] of nodeToLineage) {
        if (nodeLineageId === id) {
          nodes.delete(nodeId)
          nodeToLineage.delete(nodeId)
        }
      }
      lineages.delete(id)
    }
  }
}

/**
 * Reset all lineage data
 */
export function resetLineageTracker(): void {
  lineages.clear()
  nodes.clear()
  nodeToLineage.clear()
}

/**
 * Export lineage data for analysis
 */
export function exportLineageData(): {
  lineages: Lineage[]
  nodes: LineageNode[]
  stats: LineageStats
} {
  return {
    lineages: Array.from(lineages.values()),
    nodes: Array.from(nodes.values()),
    stats: getLineageStats(),
  }
}
