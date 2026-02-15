// @ts-nocheck - TODO: Fix type mismatches with current Anima/World types
/**
 * VAEL - Content Export System
 *
 * Export world data for analysis, highlights, and content creation.
 * Useful for creating recap videos, analyzing evolution, and storytelling.
 */

import { World, WorldEvent, Anima } from '../types'
import { getDatabase } from '../db'
import fs from 'fs'
import path from 'path'

export interface ExportConfig {
  outputDir: string
  format: 'json' | 'csv' | 'markdown'
}

// ============================================================================
// EVENT EXPORT
// ============================================================================

/**
 * Export significant events from a time range
 */
export function exportEvents(
  worldId: string,
  startTick: number,
  endTick: number,
  eventTypes?: string[]
): WorldEvent[] {
  const db = getDatabase()

  let query = `
    SELECT event_data, tick, event_type, timestamp
    FROM event_log
    WHERE world_id = ? AND tick >= ? AND tick <= ?
  `

  const params: any[] = [worldId, startTick, endTick]

  if (eventTypes && eventTypes.length > 0) {
    query += ` AND event_type IN (${eventTypes.map(() => '?').join(',')})`
    params.push(...eventTypes)
  }

  query += ` ORDER BY tick ASC`

  const rows = db.prepare(query).all(...params) as any[]

  return rows.map(row => JSON.parse(row.event_data))
}

/**
 * Export events to CSV format
 */
export function exportEventsToCSV(
  worldId: string,
  startTick: number,
  endTick: number,
  outputPath: string
): void {
  const events = exportEvents(worldId, startTick, endTick)

  const header = 'tick,type,timestamp,data\n'
  const rows = events.map(event => {
    const data = JSON.stringify(event).replace(/"/g, '""')
    return `${event.tick},"${event.type}",${event.timestamp},"${data}"`
  })

  fs.writeFileSync(outputPath, header + rows.join('\n'))
  console.log(`[Export] Wrote ${events.length} events to ${outputPath}`)
}

// ============================================================================
// ANIMA GENEALOGY
// ============================================================================

export interface GenealogyNode {
  id: string
  name: string
  generation: number
  born: number
  died: number | null
  parents: string[]
  children: string[]
  fitness: number
}

/**
 * Build genealogy tree from world
 */
export function buildGenealogyTree(world: World): GenealogyNode[] {
  const nodes: GenealogyNode[] = []

  for (const anima of world.animae) {
    nodes.push({
      id: anima.id,
      name: anima.name,
      generation: anima.generation,
      born: anima.bornAtTick,
      died: anima.transcendedAtTick,
      parents: anima.parentIds || [],
      children: [], // Filled in next pass
      fitness: calculateFitness(anima, world),
    })
  }

  // Fill children
  for (const node of nodes) {
    for (const parentId of node.parents) {
      const parent = nodes.find(n => n.id === parentId)
      if (parent) {
        parent.children.push(node.id)
      }
    }
  }

  return nodes
}

/**
 * Export genealogy as DOT graph (for GraphViz)
 */
export function exportGenealogyDOT(tree: GenealogyNode[], outputPath: string): void {
  let dot = 'digraph Genealogy {\n'
  dot += '  rankdir=TB;\n'
  dot += '  node [shape=box, style=filled];\n\n'

  // Nodes
  for (const node of tree) {
    const color = node.died === null ? 'lightgreen' : 'lightgray'
    const label = `${node.name}\\nGen ${node.generation}\\nFitness: ${node.fitness.toFixed(2)}`
    dot += `  "${node.id}" [label="${label}", fillcolor="${color}"];\n`
  }

  dot += '\n'

  // Edges
  for (const node of tree) {
    for (const parentId of node.parents) {
      dot += `  "${parentId}" -> "${node.id}";\n`
    }
  }

  dot += '}\n'

  fs.writeFileSync(outputPath, dot)
  console.log(`[Export] Wrote genealogy to ${outputPath}`)
  console.log('Render with: dot -Tpng genealogy.dot -o genealogy.png')
}

function calculateFitness(anima: Anima, world: World): number {
  const age = anima.transcendedAtTick
    ? anima.transcendedAtTick - anima.bornAtTick
    : world.time.tick - anima.bornAtTick

  return (
    age * 0.3 +
    (anima.relationships?.length || 0) * 10 +
    (anima.memories?.length || 0) * 0.5 +
    (anima.vocabulary?.knownGlyphs?.length || 0) * 2
  )
}

// ============================================================================
// CULTURE TIMELINE
// ============================================================================

export interface CultureSnapshot {
  tick: number
  era: number
  eraName: string
  population: number
  totalGlyphs: number
  dominantGlyphs: string[]
  myths: string[]
  rituals: string[]
}

/**
 * Extract culture evolution over time
 */
export function exportCultureTimeline(
  worldId: string,
  interval: number = 1000
): CultureSnapshot[] {
  const db = getDatabase()

  // Get world state snapshots
  const snapshots = db.prepare(`
    SELECT tick, file_path
    FROM snapshots
    WHERE world_id = ?
    ORDER BY tick ASC
  `).all(worldId) as any[]

  const timeline: CultureSnapshot[] = []

  for (const snapshot of snapshots) {
    if (snapshot.tick % interval !== 0) continue

    try {
      const data = JSON.parse(fs.readFileSync(snapshot.file_path, 'utf-8'))
      const world = data.world as World

      timeline.push({
        tick: world.time.tick,
        era: world.time.era,
        eraName: world.time.eraName,
        population: world.animae.length,
        totalGlyphs: world.language?.glyphs?.length || 0,
        dominantGlyphs: world.language?.glyphs?.slice(0, 5).map(g => g.symbol) || [],
        myths: world.culture?.myths?.map(m => m.title) || [],
        rituals: world.culture?.rituals?.map(r => r.name) || [],
      })
    } catch {
      // Skip corrupted snapshots
    }
  }

  return timeline
}

/**
 * Export culture timeline to Markdown
 */
export function exportCultureMarkdown(timeline: CultureSnapshot[], outputPath: string): void {
  let md = '# VAEL Culture Evolution Timeline\n\n'

  for (const snapshot of timeline) {
    md += `## Era ${snapshot.era}: ${snapshot.eraName} (Tick ${snapshot.tick})\n\n`
    md += `- **Population**: ${snapshot.population}\n`
    md += `- **Total Glyphs**: ${snapshot.totalGlyphs}\n`
    md += `- **Dominant Glyphs**: ${snapshot.dominantGlyphs.join(', ')}\n`

    if (snapshot.myths.length > 0) {
      md += `- **Myths**: ${snapshot.myths.join(', ')}\n`
    }

    if (snapshot.rituals.length > 0) {
      md += `- **Rituals**: ${snapshot.rituals.join(', ')}\n`
    }

    md += '\n'
  }

  fs.writeFileSync(outputPath, md)
  console.log(`[Export] Wrote culture timeline to ${outputPath}`)
}

// ============================================================================
// LANGUAGE EVOLUTION
// ============================================================================

export interface LanguageStats {
  tick: number
  vocabularySize: number
  grammarRules: number
  averageUseCount: number
  semanticDensity: number
}

/**
 * Track language complexity over time
 */
export function exportLanguageEvolution(worldId: string): LanguageStats[] {
  const db = getDatabase()

  const snapshots = db.prepare(`
    SELECT tick, file_path
    FROM snapshots
    WHERE world_id = ?
    ORDER BY tick ASC
  `).all(worldId) as any[]

  const stats: LanguageStats[] = []

  for (const snapshot of snapshots) {
    try {
      const data = JSON.parse(fs.readFileSync(snapshot.file_path, 'utf-8'))
      const world = data.world as World

      if (!world.language) continue

      const glyphs = world.language.glyphs || []
      const totalUse = glyphs.reduce((sum, g) => sum + (g.useCount || 0), 0)

      stats.push({
        tick: world.time.tick,
        vocabularySize: glyphs.length,
        grammarRules: world.language.grammar?.length || 0,
        averageUseCount: glyphs.length > 0 ? totalUse / glyphs.length : 0,
        semanticDensity: world.language.semanticNetwork?.size || 0,
      })
    } catch {
      // Skip
    }
  }

  return stats
}

// ============================================================================
// HIGHLIGHTS EXTRACTION
// ============================================================================

export interface Highlight {
  tick: number
  type: 'birth' | 'transcendence' | 'bond' | 'discovery' | 'milestone'
  significance: number
  description: string
  participants: string[]
}

/**
 * Extract significant moments for highlight reels
 */
export function extractHighlights(
  worldId: string,
  startTick: number,
  endTick: number,
  minSignificance: number = 0.7
): Highlight[] {
  const events = exportEvents(worldId, startTick, endTick)
  const highlights: Highlight[] = []

  for (const event of events) {
    let highlight: Highlight | null = null

    switch (event.type) {
      case 'birth':
        if (event.data?.generation >= 10) {
          highlight = {
            tick: event.tick,
            type: 'birth',
            significance: Math.min(event.data.generation / 50, 1),
            description: `${event.data.name} born (Generation ${event.data.generation})`,
            participants: [event.data.animaId],
          }
        }
        break

      case 'transcendence':
        if (event.data?.age > 5000) {
          highlight = {
            tick: event.tick,
            type: 'transcendence',
            significance: Math.min(event.data.age / 10000, 1),
            description: `${event.data.name} transcended after ${event.data.age} ticks`,
            participants: [event.data.animaId],
          }
        }
        break

      case 'bond_formed':
        if (event.data?.strength > 0.8) {
          highlight = {
            tick: event.tick,
            type: 'bond',
            significance: event.data.strength,
            description: `${event.data.anima1} and ${event.data.anima2} formed a strong bond`,
            participants: [event.data.anima1Id, event.data.anima2Id],
          }
        }
        break

      case 'era_change':
        highlight = {
          tick: event.tick,
          type: 'milestone',
          significance: 1.0,
          description: `Era ${event.data.era}: ${event.data.eraName}`,
          participants: [],
        }
        break
    }

    if (highlight && highlight.significance >= minSignificance) {
      highlights.push(highlight)
    }
  }

  return highlights.sort((a, b) => b.significance - a.significance)
}

/**
 * Export highlights to JSON
 */
export function exportHighlightsJSON(highlights: Highlight[], outputPath: string): void {
  fs.writeFileSync(outputPath, JSON.stringify(highlights, null, 2))
  console.log(`[Export] Wrote ${highlights.length} highlights to ${outputPath}`)
}
