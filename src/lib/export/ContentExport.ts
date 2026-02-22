/**
 * VAEL - Content Export System
 *
 * Export world data for analysis, highlights, and content creation.
 * Useful for creating recap videos, analyzing evolution, and storytelling.
 */

import { World, WorldEvent, Anima, Glyph } from '../types'
import { getDatabase } from '../db'
import fs from 'fs'

/**
 * Legacy snapshot data may contain world-level language/culture fields
 * that no longer exist on the current World interface.
 */
interface LegacySnapshotWorld extends World {
  language?: {
    glyphs?: Array<{ id: string; meaning: string; shareCount: number }>
    grammar?: unknown[]
    semanticNetwork?: { size: number }
  }
  culture?: {
    myths?: Array<{ title: string }>
    rituals?: Array<{ name: string }>
  }
}

export interface ExportConfig {
  outputDir: string
  format: 'json' | 'csv' | 'markdown'
}

interface EventRow {
  event_data: string
  tick: number
  event_type: string
  timestamp: number
}

interface SnapshotRow {
  tick: number
  file_path: string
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

  const params: (string | number)[] = [worldId, startTick, endTick]

  if (eventTypes && eventTypes.length > 0) {
    query += ` AND event_type IN (${eventTypes.map(() => '?').join(',')})`
    params.push(...eventTypes)
  }

  query += ` ORDER BY tick ASC`

  const rows = db.prepare(query).all(...params) as EventRow[]

  return rows.map(row => JSON.parse(row.event_data) as WorldEvent)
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
      parents: anima.lineage.length > 0 ? anima.lineage.slice(0, 2) : [],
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
    anima.relationships.length * 10 +
    anima.memories.length * 0.5 +
    anima.vocabulary.known.length * 2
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
 * Collect unique glyphs across all Animae vocabularies
 */
function collectGlyphsFromAnimae(animae: Anima[]): Glyph[] {
  const glyphMap = new Map<string, Glyph>()
  for (const anima of animae) {
    for (const glyph of anima.vocabulary.known) {
      const existing = glyphMap.get(glyph.id)
      if (!existing || glyph.shareCount > existing.shareCount) {
        glyphMap.set(glyph.id, glyph)
      }
    }
  }
  return Array.from(glyphMap.values()).sort((a, b) => b.shareCount - a.shareCount)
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
  `).all(worldId) as SnapshotRow[]

  const timeline: CultureSnapshot[] = []

  for (const snapshot of snapshots) {
    if (snapshot.tick % interval !== 0) continue

    try {
      const data = JSON.parse(fs.readFileSync(snapshot.file_path, 'utf-8'))
      const world = data.world as LegacySnapshotWorld

      // Legacy snapshots may have world.language; current ones aggregate from animae
      const glyphs = world.language?.glyphs ?? collectGlyphsFromAnimae(world.animae)

      timeline.push({
        tick: world.time.tick,
        era: world.time.era,
        eraName: world.time.eraName,
        population: world.animae.length,
        totalGlyphs: glyphs.length,
        dominantGlyphs: glyphs.slice(0, 5).map(g => g.meaning as string),
        myths: world.culture?.myths?.map(m => m.title) ?? [],
        rituals: world.culture?.rituals?.map(r => r.name) ?? [],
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
  `).all(worldId) as SnapshotRow[]

  const stats: LanguageStats[] = []

  for (const snapshot of snapshots) {
    try {
      const data = JSON.parse(fs.readFileSync(snapshot.file_path, 'utf-8'))
      const world = data.world as LegacySnapshotWorld

      // Legacy snapshots: world.language; current: aggregate from animae
      if (world.language) {
        const glyphs = world.language.glyphs ?? []
        const totalUse = glyphs.reduce((sum, g) => sum + (g.shareCount ?? 0), 0)

        stats.push({
          tick: world.time.tick,
          vocabularySize: glyphs.length,
          grammarRules: world.language.grammar?.length ?? 0,
          averageUseCount: glyphs.length > 0 ? totalUse / glyphs.length : 0,
          semanticDensity: world.language.semanticNetwork?.size ?? 0,
        })
      } else {
        const glyphs = collectGlyphsFromAnimae(world.animae)
        const totalUse = glyphs.reduce((sum, g) => sum + g.shareCount, 0)

        stats.push({
          tick: world.time.tick,
          vocabularySize: glyphs.length,
          grammarRules: 0,
          averageUseCount: glyphs.length > 0 ? totalUse / glyphs.length : 0,
          semanticDensity: 0,
        })
      }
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
    const d = event.data

    switch (event.type) {
      case 'birth': {
        const generation = typeof d.generation === 'number' ? d.generation : 0
        if (generation >= 10) {
          const name = typeof d.name === 'string' ? d.name : 'Unknown'
          const animaId = typeof d.animaId === 'string' ? d.animaId : ''
          highlight = {
            tick: event.tick,
            type: 'birth',
            significance: Math.min(generation / 50, 1),
            description: `${name} born (Generation ${generation})`,
            participants: [animaId],
          }
        }
        break
      }

      case 'transcendence': {
        const age = typeof d.age === 'number' ? d.age : 0
        if (age > 5000) {
          const name = typeof d.name === 'string' ? d.name : 'Unknown'
          const animaId = typeof d.animaId === 'string' ? d.animaId : ''
          highlight = {
            tick: event.tick,
            type: 'transcendence',
            significance: Math.min(age / 10000, 1),
            description: `${name} transcended after ${age} ticks`,
            participants: [animaId],
          }
        }
        break
      }

      case 'bond_formed': {
        const strength = typeof d.strength === 'number' ? d.strength : 0
        if (strength > 0.8) {
          const anima1 = typeof d.anima1 === 'string' ? d.anima1 : 'Unknown'
          const anima2 = typeof d.anima2 === 'string' ? d.anima2 : 'Unknown'
          const anima1Id = typeof d.anima1Id === 'string' ? d.anima1Id : ''
          const anima2Id = typeof d.anima2Id === 'string' ? d.anima2Id : ''
          highlight = {
            tick: event.tick,
            type: 'bond',
            significance: strength,
            description: `${anima1} and ${anima2} formed a strong bond`,
            participants: [anima1Id, anima2Id],
          }
        }
        break
      }

      case 'era_change': {
        const era = typeof d.era === 'number' ? d.era : 0
        const eraName = typeof d.eraName === 'string' ? d.eraName : 'Unknown'
        highlight = {
          tick: event.tick,
          type: 'milestone',
          significance: 1.0,
          description: `Era ${era}: ${eraName}`,
          participants: [],
        }
        break
      }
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
