/**
 * VAEL - Tool System
 *
 * Sistema per strumenti, costruzioni e artefatti.
 * Le Animae possono:
 * - Raccogliere materiali (mining)
 * - Creare strumenti (crafting)
 * - Costruire strutture
 * - Lasciare artefatti che persistono
 *
 * Questo trasforma le Animae da "animali" a "civiltà".
 */

import type {
  Anima,
  AnimaId,
  Vector2D,
  MaterialType,
  Resource,
  BiomeType,
} from '../types'
import { generateId, randomBetween, randomChance, randomInt, clamp } from './utils'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Tipo di strumento
 */
export type ToolType =
  | 'harvester'    // Per raccogliere risorse più efficientemente
  | 'container'    // Per trasportare/conservare materiali
  | 'weapon'       // Per combattere/difendersi
  | 'instrument'   // Per comunicare/suonare
  | 'shelter'      // Rifugio portatile
  | 'beacon'       // Segnale per altri
  | 'lens'         // Per vedere meglio (percezione)
  | 'anchor'       // Per ancorarsi/riposare

/**
 * Uno strumento creato
 */
export interface Tool {
  id: string
  type: ToolType
  name: string
  /** Materiali usati per crearlo */
  materials: MaterialType[]
  /** Chi l'ha creato */
  creatorId: AnimaId
  creatorName: string
  /** Generazione del creatore */
  creatorGeneration: number
  /** Durabilità rimanente (0-100) */
  durability: number
  /** Efficacia (moltiplicatore) */
  effectiveness: number
  /** Bonus per azioni */
  bonuses: Partial<Record<string, number>>
  /** Tick di creazione */
  createdAtTick: number
  /** Descrizione emergente */
  description: string
}

/**
 * Un artefatto persistente nel mondo
 */
export interface Artifact {
  id: string
  type: ArtifactType
  name: string
  position: Vector2D
  /** Dimensione visiva */
  size: number
  /** Materiali costituenti */
  materials: MaterialType[]
  /** Chi l'ha creato */
  creatorId: AnimaId
  creatorName: string
  /** Se il creatore è ancora vivo */
  creatorAlive: boolean
  /** Durabilità (0-100, 0 = distrutto) */
  durability: number
  /** Significato culturale (0-1) */
  culturalValue: number
  /** Quante animae l'hanno visitato */
  visitCount: number
  /** Ultimo tick di visita */
  lastVisitTick: number
  /** Effetti sull'area */
  areaEffects: ArtifactEffect[]
  /** Tick di creazione */
  createdAtTick: number
  /** Stile visivo */
  visualStyle: ArtifactVisualStyle
}

export type ArtifactType =
  | 'monument'     // Memoriale per trascesi
  | 'shelter'      // Rifugio
  | 'shrine'       // Luogo sacro
  | 'storage'      // Deposito risorse
  | 'marker'       // Segnale/waypoint
  | 'nest'         // Nido per riproduzione
  | 'art'          // Opera d'arte
  | 'tool_cache'   // Deposito strumenti
  | 'wall'         // Barriera

export interface ArtifactEffect {
  type: 'rest_bonus' | 'energy_regen' | 'social_bonus' | 'protection' | 'resource_spawn' | 'cultural'
  radius: number
  intensity: number
}

export interface ArtifactVisualStyle {
  primaryHue: number
  pattern: 'solid' | 'striped' | 'dotted' | 'crystalline' | 'organic'
  glow: boolean
  height: number  // Per 2.5D
}

/**
 * Inventario di un'Anima
 */
export interface Inventory {
  /** Materiali raccolti */
  materials: Map<MaterialType, number>
  /** Strumenti posseduti */
  tools: Tool[]
  /** Capacità massima materiali */
  capacity: number
  /** Ultimo tick di raccolta */
  lastHarvestTick: number
}

/**
 * Ricetta per creare qualcosa
 */
export interface Recipe {
  id: string
  name: string
  resultType: 'tool' | 'artifact'
  result: ToolType | ArtifactType
  /** Materiali richiesti */
  requirements: Partial<Record<MaterialType, number>>
  /** Generazione minima per conoscere la ricetta */
  minGeneration: number
  /** Tempo di crafting (ticks) */
  craftTime: number
  /** Skill richiesta (0-1) */
  skillRequired: number
  /** Descrizione */
  description: string
}

// ============================================================================
// CONSTANTS
// ============================================================================

/**
 * Ricette disponibili
 */
export const RECIPES: Recipe[] = [
  // Strumenti base
  {
    id: 'simple_harvester',
    name: 'Raccoglitore Semplice',
    resultType: 'tool',
    result: 'harvester',
    requirements: { organic: 2 },
    minGeneration: 1,
    craftTime: 10,
    skillRequired: 0.2,
    description: 'Uno strumento per raccogliere risorse più velocemente',
  },
  {
    id: 'basic_container',
    name: 'Contenitore Base',
    resultType: 'tool',
    result: 'container',
    requirements: { organic: 1, mineral: 1 },
    minGeneration: 2,
    craftTime: 15,
    skillRequired: 0.3,
    description: 'Per trasportare più materiali',
  },
  {
    id: 'crystal_lens',
    name: 'Lente di Cristallo',
    resultType: 'tool',
    result: 'lens',
    requirements: { crystalEnergy: 1 },
    minGeneration: 3,
    craftTime: 20,
    skillRequired: 0.4,
    description: 'Migliora la percezione',
  },
  {
    id: 'void_anchor',
    name: 'Ancora del Vuoto',
    resultType: 'tool',
    result: 'anchor',
    requirements: { voidMatter: 1, mineral: 2 },
    minGeneration: 5,
    craftTime: 30,
    skillRequired: 0.6,
    description: 'Per riposare in sicurezza',
  },
  {
    id: 'dream_instrument',
    name: 'Strumento Onirico',
    resultType: 'tool',
    result: 'instrument',
    requirements: { dreamEssence: 1, crystalEnergy: 1 },
    minGeneration: 4,
    craftTime: 25,
    skillRequired: 0.5,
    description: 'Per comunicare con suoni unici',
  },

  // Artefatti
  {
    id: 'simple_shelter',
    name: 'Rifugio Semplice',
    resultType: 'artifact',
    result: 'shelter',
    requirements: { organic: 3, mineral: 2 },
    minGeneration: 2,
    craftTime: 30,
    skillRequired: 0.3,
    description: 'Un luogo sicuro per riposare',
  },
  {
    id: 'resource_storage',
    name: 'Deposito',
    resultType: 'artifact',
    result: 'storage',
    requirements: { mineral: 4 },
    minGeneration: 3,
    craftTime: 40,
    skillRequired: 0.4,
    description: 'Per conservare materiali',
  },
  {
    id: 'memory_shrine',
    name: 'Santuario della Memoria',
    resultType: 'artifact',
    result: 'shrine',
    requirements: { crystalEnergy: 2, dreamEssence: 1 },
    minGeneration: 5,
    craftTime: 50,
    skillRequired: 0.6,
    description: 'Luogo sacro per ricordare i trascesi',
  },
  {
    id: 'void_monument',
    name: 'Monumento del Vuoto',
    resultType: 'artifact',
    result: 'monument',
    requirements: { voidMatter: 2, mineral: 3 },
    minGeneration: 6,
    craftTime: 60,
    skillRequired: 0.7,
    description: 'Un memoriale eterno',
  },
  {
    id: 'art_piece',
    name: 'Opera d\'Arte',
    resultType: 'artifact',
    result: 'art',
    requirements: { crystalEnergy: 1, organic: 1 },
    minGeneration: 3,
    craftTime: 35,
    skillRequired: 0.5,
    description: 'Un\'espressione creativa',
  },
  {
    id: 'nesting_ground',
    name: 'Area di Nidificazione',
    resultType: 'artifact',
    result: 'nest',
    requirements: { organic: 4, dreamEssence: 1 },
    minGeneration: 4,
    craftTime: 45,
    skillRequired: 0.5,
    description: 'Luogo sicuro per le nascite',
  },
]

/**
 * Bonus dei vari tipi di strumento
 */
const TOOL_BONUSES: Record<ToolType, Partial<Record<string, number>>> = {
  harvester: { harvestSpeed: 2, harvestYield: 1.5 },
  container: { capacity: 2, carryWeight: 1.5 },
  weapon: { attackDamage: 1.5, defensePower: 1.2 },
  instrument: { communicationRange: 2, expressionIntensity: 1.5 },
  shelter: { restEfficiency: 1.5, energyRegen: 1.2 },
  beacon: { visibilityRange: 3, attractionPower: 1.5 },
  lens: { perceptionRange: 2, detailLevel: 1.5 },
  anchor: { restSafety: 2, anchorStrength: 1.5 },
}

// ============================================================================
// INVENTORY MANAGEMENT
// ============================================================================

/**
 * Crea inventario iniziale
 */
export function createInventory(): Inventory {
  return {
    materials: new Map(),
    tools: [],
    capacity: 10,
    lastHarvestTick: 0,
  }
}

/**
 * Eredita inventario (figli iniziano con poco)
 */
export function inheritInventory(parentInventory: Inventory | undefined): Inventory {
  const inv = createInventory()

  // Eredita un po' di materiali dal genitore
  if (parentInventory) {
    for (const [material, amount] of parentInventory.materials) {
      if (randomChance(0.3)) {
        inv.materials.set(material, Math.floor(amount * 0.2))
      }
    }

    // Possibilità di ereditare uno strumento
    if (parentInventory.tools.length > 0 && randomChance(0.2)) {
      const tool = parentInventory.tools[randomInt(0, parentInventory.tools.length - 1)]
      inv.tools.push({
        ...tool,
        id: generateId(),
        durability: tool.durability * 0.5, // Usato
      })
    }
  }

  return inv
}

/**
 * Aggiungi materiale all'inventario
 */
export function addMaterial(
  inventory: Inventory,
  material: MaterialType,
  amount: number
): { inventory: Inventory; added: number } {
  const currentTotal = Array.from(inventory.materials.values()).reduce((a, b) => a + b, 0)
  const spaceLeft = inventory.capacity - currentTotal

  const toAdd = Math.min(amount, spaceLeft)
  if (toAdd <= 0) {
    return { inventory, added: 0 }
  }

  const newMaterials = new Map(inventory.materials)
  const current = newMaterials.get(material) || 0
  newMaterials.set(material, current + toAdd)

  return {
    inventory: { ...inventory, materials: newMaterials },
    added: toAdd,
  }
}

/**
 * Rimuovi materiale dall'inventario
 */
export function removeMaterial(
  inventory: Inventory,
  material: MaterialType,
  amount: number
): { inventory: Inventory; removed: number } {
  const current = inventory.materials.get(material) || 0
  const toRemove = Math.min(amount, current)

  if (toRemove <= 0) {
    return { inventory, removed: 0 }
  }

  const newMaterials = new Map(inventory.materials)
  const newAmount = current - toRemove
  if (newAmount <= 0) {
    newMaterials.delete(material)
  } else {
    newMaterials.set(material, newAmount)
  }

  return {
    inventory: { ...inventory, materials: newMaterials },
    removed: toRemove,
  }
}

// ============================================================================
// HARVESTING
// ============================================================================

/**
 * Raccogli da una risorsa
 */
export function harvest(
  anima: Anima,
  inventory: Inventory,
  resource: Resource,
  tick: number
): {
  inventory: Inventory
  resource: Resource
  harvested: number
  energyCost: number
} {
  // Calcola efficienza raccolta
  let harvestMultiplier = 1

  // Bonus da strumenti
  const harvesterTool = inventory.tools.find(t => t.type === 'harvester')
  if (harvesterTool) {
    harvestMultiplier *= harvesterTool.bonuses.harvestYield || 1
  }

  // Bonus da appendici (manipolazione)
  harvestMultiplier *= 1 + (anima.body.manipulationAbility * 0.5)

  // Quantità base da raccogliere
  const baseAmount = 1
  const harvestAmount = Math.floor(baseAmount * harvestMultiplier)

  // Effettivamente raccolto (limitato da risorsa e inventario)
  const actualHarvest = Math.min(harvestAmount, resource.quantity)

  // Aggiungi all'inventario
  const { inventory: newInventory, added } = addMaterial(inventory, resource.type, actualHarvest)

  // Riduci risorsa
  const newResource = {
    ...resource,
    quantity: resource.quantity - added,
  }

  // Costo energetico
  const energyCost = 2 + (added * 0.5)

  // Usa strumento (riduce durabilità)
  let finalInventory = newInventory
  if (harvesterTool && added > 0) {
    finalInventory = useTool(newInventory, harvesterTool.id, 1)
  }

  return {
    inventory: { ...finalInventory, lastHarvestTick: tick },
    resource: newResource,
    harvested: added,
    energyCost,
  }
}

// ============================================================================
// CRAFTING
// ============================================================================

/**
 * Verifica se una ricetta può essere eseguita
 */
export function canCraft(
  anima: Anima,
  inventory: Inventory,
  recipe: Recipe
): { canCraft: boolean; reason?: string } {
  // Generazione sufficiente?
  if (anima.generation < recipe.minGeneration) {
    return { canCraft: false, reason: `Richiede generazione ${recipe.minGeneration}` }
  }

  // Skill sufficiente? (basata su manipulazione + creatività)
  const skill = (anima.body.manipulationAbility + anima.personality.creativity) / 2
  if (skill < recipe.skillRequired) {
    return { canCraft: false, reason: 'Skill insufficiente' }
  }

  // Materiali sufficienti?
  for (const [material, required] of Object.entries(recipe.requirements)) {
    const available = inventory.materials.get(material as MaterialType) || 0
    if (available < required) {
      return { canCraft: false, reason: `Manca ${material}` }
    }
  }

  return { canCraft: true }
}

/**
 * Crea uno strumento
 */
export function craftTool(
  anima: Anima,
  inventory: Inventory,
  recipe: Recipe,
  tick: number
): { inventory: Inventory; tool: Tool } | null {
  if (recipe.resultType !== 'tool') return null

  const check = canCraft(anima, inventory, recipe)
  if (!check.canCraft) return null

  // Rimuovi materiali
  let newInventory = inventory
  for (const [material, required] of Object.entries(recipe.requirements)) {
    const { inventory: updated } = removeMaterial(newInventory, material as MaterialType, required)
    newInventory = updated
  }

  // Crea strumento
  const toolType = recipe.result as ToolType
  const baseBonuses = TOOL_BONUSES[toolType]

  // Qualità basata su skill + creatività
  const quality = 0.5 + (anima.personality.creativity * 0.3) + (anima.body.manipulationAbility * 0.2)

  const tool: Tool = {
    id: generateId(),
    type: toolType,
    name: `${recipe.name} di ${anima.name}`,
    materials: Object.keys(recipe.requirements) as MaterialType[],
    creatorId: anima.id,
    creatorName: anima.name,
    creatorGeneration: anima.generation,
    durability: 80 + quality * 20,
    effectiveness: quality,
    bonuses: Object.fromEntries(
      Object.entries(baseBonuses).map(([k, v]) => [k, (v ?? 0) * quality])
    ),
    createdAtTick: tick,
    description: generateToolDescription(toolType, anima, quality),
  }

  return {
    inventory: { ...newInventory, tools: [...newInventory.tools, tool] },
    tool,
  }
}

/**
 * Crea un artefatto
 */
export function craftArtifact(
  anima: Anima,
  inventory: Inventory,
  recipe: Recipe,
  position: Vector2D,
  tick: number
): { inventory: Inventory; artifact: Artifact } | null {
  if (recipe.resultType !== 'artifact') return null

  const check = canCraft(anima, inventory, recipe)
  if (!check.canCraft) return null

  // Rimuovi materiali
  let newInventory = inventory
  for (const [material, required] of Object.entries(recipe.requirements)) {
    const { inventory: updated } = removeMaterial(newInventory, material as MaterialType, required)
    newInventory = updated
  }

  // Qualità
  const quality = 0.5 + (anima.personality.creativity * 0.3) + (anima.body.manipulationAbility * 0.2)

  const artifactType = recipe.result as ArtifactType
  const artifact: Artifact = {
    id: generateId(),
    type: artifactType,
    name: `${recipe.name} di ${anima.name}`,
    position,
    size: 1 + quality,
    materials: Object.keys(recipe.requirements) as MaterialType[],
    creatorId: anima.id,
    creatorName: anima.name,
    creatorAlive: true,
    durability: 90 + quality * 10,
    culturalValue: 0.1 + quality * 0.2,
    visitCount: 0,
    lastVisitTick: tick,
    areaEffects: generateArtifactEffects(artifactType, quality),
    createdAtTick: tick,
    visualStyle: {
      primaryHue: anima.hue,
      pattern: randomChance(0.3) ? 'crystalline' : randomChance(0.5) ? 'organic' : 'solid',
      glow: artifactType === 'shrine' || artifactType === 'monument',
      height: artifactType === 'monument' ? 2 : artifactType === 'wall' ? 1.5 : 1,
    },
  }

  return { inventory: newInventory, artifact }
}

/**
 * Genera descrizione strumento
 */
function generateToolDescription(type: ToolType, creator: Anima, quality: number): string {
  const qualityWord = quality > 0.8 ? 'Magistrale' : quality > 0.6 ? 'Buono' : 'Semplice'

  const typeDescriptions: Record<ToolType, string> = {
    harvester: 'per raccogliere risorse',
    container: 'per trasportare materiali',
    weapon: 'per protezione',
    instrument: 'per comunicare',
    shelter: 'per riposare',
    beacon: 'per segnalare',
    lens: 'per vedere lontano',
    anchor: 'per ancorarsi',
  }

  return `${qualityWord} strumento ${typeDescriptions[type]}, creato nella Gen ${creator.generation}`
}

/**
 * Genera effetti artefatto
 */
function generateArtifactEffects(type: ArtifactType, quality: number): ArtifactEffect[] {
  const effects: ArtifactEffect[] = []

  switch (type) {
    case 'shelter':
      effects.push({ type: 'rest_bonus', radius: 5, intensity: 0.3 * quality })
      effects.push({ type: 'protection', radius: 3, intensity: 0.2 * quality })
      break
    case 'shrine':
      effects.push({ type: 'cultural', radius: 10, intensity: 0.5 * quality })
      effects.push({ type: 'rest_bonus', radius: 5, intensity: 0.2 * quality })
      break
    case 'monument':
      effects.push({ type: 'cultural', radius: 15, intensity: 0.8 * quality })
      break
    case 'storage':
      effects.push({ type: 'resource_spawn', radius: 5, intensity: 0.1 * quality })
      break
    case 'nest':
      effects.push({ type: 'rest_bonus', radius: 8, intensity: 0.4 * quality })
      effects.push({ type: 'protection', radius: 5, intensity: 0.3 * quality })
      break
    case 'art':
      effects.push({ type: 'cultural', radius: 8, intensity: 0.4 * quality })
      effects.push({ type: 'social_bonus', radius: 6, intensity: 0.2 * quality })
      break
    case 'marker':
      effects.push({ type: 'social_bonus', radius: 10, intensity: 0.1 * quality })
      break
    case 'wall':
      effects.push({ type: 'protection', radius: 3, intensity: 0.5 * quality })
      break
  }

  return effects
}

// ============================================================================
// TOOL USAGE
// ============================================================================

/**
 * Usa uno strumento (riduce durabilità)
 */
export function useTool(inventory: Inventory, toolId: string, usageIntensity: number = 1): Inventory {
  const toolIndex = inventory.tools.findIndex(t => t.id === toolId)
  if (toolIndex < 0) return inventory

  const tool = inventory.tools[toolIndex]
  const durabilityLoss = usageIntensity * 2

  if (tool.durability - durabilityLoss <= 0) {
    // Strumento rotto, rimuovi
    return {
      ...inventory,
      tools: inventory.tools.filter(t => t.id !== toolId),
    }
  }

  // Riduci durabilità
  const updatedTools = [...inventory.tools]
  updatedTools[toolIndex] = {
    ...tool,
    durability: tool.durability - durabilityLoss,
  }

  return { ...inventory, tools: updatedTools }
}

/**
 * Ripara uno strumento
 */
export function repairTool(
  inventory: Inventory,
  toolId: string,
  repairAmount: number
): Inventory {
  const toolIndex = inventory.tools.findIndex(t => t.id === toolId)
  if (toolIndex < 0) return inventory

  const tool = inventory.tools[toolIndex]

  const updatedTools = [...inventory.tools]
  updatedTools[toolIndex] = {
    ...tool,
    durability: Math.min(100, tool.durability + repairAmount),
  }

  return { ...inventory, tools: updatedTools }
}

// ============================================================================
// ARTIFACT MANAGEMENT
// ============================================================================

/**
 * Aggiorna artefatti (decadimento, visite, etc)
 */
export function updateArtifact(
  artifact: Artifact,
  visitors: Anima[],
  creatorAlive: boolean,
  tick: number
): Artifact {
  let updated = { ...artifact, creatorAlive }

  // Conta visite
  const nearbyVisitors = visitors.filter(v => {
    const dx = v.position.x - artifact.position.x
    const dy = v.position.y - artifact.position.y
    return Math.sqrt(dx * dx + dy * dy) < 5
  })

  if (nearbyVisitors.length > 0) {
    updated.visitCount += nearbyVisitors.length
    updated.lastVisitTick = tick

    // Visite aumentano valore culturale
    updated.culturalValue = Math.min(1, updated.culturalValue + 0.01 * nearbyVisitors.length)
  }

  // Decadimento naturale (più lento se visitato)
  const timeSinceVisit = tick - updated.lastVisitTick
  const decayRate = timeSinceVisit > 500 ? 0.1 : 0.02

  updated.durability = Math.max(0, updated.durability - decayRate)

  return updated
}

/**
 * Verifica se un'Anima è nell'area di effetto di un artefatto
 */
export function getArtifactEffectsAt(
  position: Vector2D,
  artifacts: Artifact[]
): ArtifactEffect[] {
  const effects: ArtifactEffect[] = []

  for (const artifact of artifacts) {
    if (artifact.durability <= 0) continue

    const dx = position.x - artifact.position.x
    const dy = position.y - artifact.position.y
    const dist = Math.sqrt(dx * dx + dy * dy)

    for (const effect of artifact.areaEffects) {
      if (dist <= effect.radius) {
        // Intensità diminuisce con la distanza
        const distanceFactor = 1 - (dist / effect.radius)
        effects.push({
          ...effect,
          intensity: effect.intensity * distanceFactor * (artifact.durability / 100),
        })
      }
    }
  }

  return effects
}

// ============================================================================
// KNOWLEDGE & RECIPES
// ============================================================================

/**
 * Scopri ricette disponibili per un'Anima
 */
export function getAvailableRecipes(anima: Anima): Recipe[] {
  return RECIPES.filter(r => {
    // Generazione sufficiente
    if (anima.generation < r.minGeneration) return false

    // Skill sufficiente
    const skill = (anima.body.manipulationAbility + anima.personality.creativity) / 2
    return skill >= r.skillRequired * 0.8 // Può vedere ricette vicine al suo livello
  })
}

/**
 * Anima impara nuova ricetta (per trasmissione culturale)
 */
export function learnRecipe(
  knownRecipes: string[],
  recipeId: string,
  teacherGeneration: number,
  learnerGeneration: number
): string[] {
  if (knownRecipes.includes(recipeId)) return knownRecipes

  // Più facile imparare da generazioni vicine
  const genDiff = Math.abs(teacherGeneration - learnerGeneration)
  const learnChance = 0.8 - (genDiff * 0.1)

  if (randomChance(learnChance)) {
    return [...knownRecipes, recipeId]
  }

  return knownRecipes
}
