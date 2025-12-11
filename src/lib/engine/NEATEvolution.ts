/**
 * VAEL - NEAT (NeuroEvolution of Augmenting Topologies)
 *
 * Sistema di evoluzione neurale dove la STRUTTURA della rete evolve!
 * - Nuovi neuroni possono nascere
 * - Nuove connessioni si formano
 * - La topologia cambia tra generazioni
 * - Speciazione per proteggere innovazioni
 *
 * Questo rende VAEL un vero esperimento di vita artificiale emergente.
 */

// ============================================================================
// TYPES
// ============================================================================

/** Tipo di nodo nella rete */
export type NodeType = 'input' | 'hidden' | 'output' | 'memory'

/** Gene per un nodo */
export interface NodeGene {
  id: number
  type: NodeType
  activation: 'relu' | 'tanh' | 'sigmoid' | 'linear' | 'sin' | 'gaussian'
  bias: number
  // Per nodi memoria (LSTM-like semplificato)
  memoryDecay?: number // Quanto velocemente dimentica (0-1)
  memoryValue?: number // Valore corrente memorizzato
}

/** Gene per una connessione */
export interface ConnectionGene {
  innovationNumber: number // ID univoco per tracking storico
  inNode: number
  outNode: number
  weight: number
  enabled: boolean
  // Per connessioni ricorrenti (memoria)
  isRecurrent?: boolean
}

/** Genoma NEAT completo */
export interface NEATGenome {
  id: string
  nodes: NodeGene[]
  connections: ConnectionGene[]
  fitness: number
  adjustedFitness: number
  species: number
  generation: number
  // Statistiche
  totalActivations: number
  avgReward: number
  complexity: number // Misura della complessità topologica
}

/** Specie per speciazione */
export interface Species {
  id: number
  representative: NEATGenome
  members: NEATGenome[]
  avgFitness: number
  maxFitness: number
  stagnation: number // Generazioni senza miglioramento
  age: number
}

/** Configurazione NEAT */
export interface NEATConfig {
  // Probabilità mutazioni strutturali
  addNodeProb: number           // Probabilità di aggiungere un nodo
  addConnectionProb: number     // Probabilità di aggiungere una connessione
  // Probabilità mutazioni pesi
  weightMutationProb: number
  weightPerturbProb: number     // vs reset completo
  weightPerturbStrength: number
  // Speciazione
  compatibilityThreshold: number
  excessCoeff: number
  disjointCoeff: number
  weightDiffCoeff: number
  // Evoluzione
  survivalThreshold: number
  interspeciesMatingProb: number
  // Memoria
  memoryNodeProb: number        // Probabilità che nuovo nodo sia memoria
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** Configurazione default ottimizzata per VAEL */
export const DEFAULT_NEAT_CONFIG: NEATConfig = {
  addNodeProb: 0.03,
  addConnectionProb: 0.05,
  weightMutationProb: 0.8,
  weightPerturbProb: 0.9,
  weightPerturbStrength: 0.5,
  compatibilityThreshold: 3.0,
  excessCoeff: 1.0,
  disjointCoeff: 1.0,
  weightDiffCoeff: 0.4,
  survivalThreshold: 0.2,
  interspeciesMatingProb: 0.001,
  memoryNodeProb: 0.15,
}

// ============================================================================
// FULLY EMERGENT INPUT/OUTPUT - NESSUN PALETTO!
// ============================================================================

// Input nodes per VAEL - ESPANSO per percezione completa
const INPUT_LABELS = [
  // === STATO INTERNO (self) ===
  'energy',              // 0: Energia [0-1]
  'hunger',              // 1: Fame [0-1]
  'age_norm',            // 2: Età normalizzata [0-1]
  'internal_state_1',    // 3: Stato interno emergente 1 (feedback loop)
  'internal_state_2',    // 4: Stato interno emergente 2
  'internal_state_3',    // 5: Stato interno emergente 3

  // === PERSONALITÀ (DNA comportamentale) ===
  'trait_1',             // 6: Tratto genetico 1
  'trait_2',             // 7: Tratto genetico 2
  'trait_3',             // 8: Tratto genetico 3
  'trait_4',             // 9: Tratto genetico 4

  // === AMBIENTE ===
  'zone_type',           // 10: Tipo zona [0-1] (encoded)
  'resource_nearby',     // 11: Risorse vicine [0-1]
  'danger_level',        // 12: Livello pericolo percepito [0-1]
  'cycle_phase',         // 13: Fase ciclo [0-1]

  // === PERCEZIONE SOCIALE (altri Animae) ===
  'nearest_distance',    // 14: Distanza più vicino [0-1]
  'nearest_energy',      // 15: Energia più vicino [0-1]
  'nearest_signal_1',    // 16: Segnale 1 ricevuto dal più vicino
  'nearest_signal_2',    // 17: Segnale 2 ricevuto
  'nearest_signal_3',    // 18: Segnale 3 ricevuto
  'nearest_signal_4',    // 19: Segnale 4 ricevuto
  'nearest_is_kin',      // 20: È parente? [0/1]
  'crowd_density',       // 21: Densità folla [0-1]
  'avg_crowd_signal',    // 22: Segnale medio dalla folla

  // === MEMORIA (feedback dal tick precedente) ===
  'last_action_success', // 23: Ultima azione riuscita? [0/1]
  'last_reward',         // 24: Ultimo reward ricevuto [-1,1]
  'memory_1',            // 25: Memoria persistente 1
  'memory_2',            // 26: Memoria persistente 2

  // === META ===
  'observer_present',    // 27: Creatore sta osservando? [0/1]
  'tick_mod',            // 28: Tick modulato [0-1] (ritmo interno)

  // === SENSI EVOLUTI: TATTO ===
  'touch_pressure',      // 29: Pressione da collisioni/contatti [0-1]
  'touch_ground_type',   // 30: Tipo terreno sotto (bioma) [0-1]
  'touch_contact_count', // 31: Quanti altri stanno toccando [0-1]
  'touch_velocity_impact', // 32: Impatto da velocità collisione [0-1]

  // === SENSI EVOLUTI: OLFATTO ===
  'smell_food_intensity',   // 33: Intensità odore cibo [0-1]
  'smell_food_direction_x', // 34: Direzione cibo X [-1,1]
  'smell_food_direction_y', // 35: Direzione cibo Y [-1,1]
  'smell_pheromone_attract', // 36: Feromone attrazione [0-1]
  'smell_pheromone_danger',  // 37: Feromone pericolo [0-1]
  'smell_kin_scent',         // 38: Odore parenti [0-1]
  'smell_trail_strength',    // 39: Forza scia chimica [0-1]
]

// Output nodes - AZIONI + SEGNALI + STATO INTERNO
const OUTPUT_LABELS = [
  // === AZIONI FISICHE ===
  'move_x',              // 0: Movimento X [-1,1]
  'move_y',              // 1: Movimento Y [-1,1]
  'rest',                // 2: Riposare [0-1]
  'eat',                 // 3: Mangiare [0-1]
  'reproduce',           // 4: Riprodursi [0-1]

  // === AZIONI SOCIALI (EMERGENTI!) ===
  'approach',            // 5: Avvicinarsi ad altri [0-1]
  'avoid',               // 6: Evitare altri [0-1]
  'share_resource',      // 7: Condividere risorse [0-1]
  'attack',              // 8: Attaccare (conflitto emergente) [0-1]

  // === SEGNALI (PROTO-LINGUAGGIO EMERGENTE!) ===
  'signal_1',            // 9: Segnale 1 emesso (altri possono percepirlo)
  'signal_2',            // 10: Segnale 2
  'signal_3',            // 11: Segnale 3
  'signal_4',            // 12: Segnale 4

  // === STATO INTERNO OUTPUT (diventa input al prossimo tick) ===
  'internal_out_1',      // 13: Stato interno 1 → feedback
  'internal_out_2',      // 14: Stato interno 2 → feedback
  'internal_out_3',      // 15: Stato interno 3 → feedback

  // === MEMORIA OUTPUT (persiste tra tick) ===
  'memory_out_1',        // 16: Memoria da preservare 1
  'memory_out_2',        // 17: Memoria da preservare 2

  // === OUTPUT SENSI EVOLUTI: FEROMONI ===
  'emit_pheromone_attract', // 18: Emetti feromone attrazione [0-1]
  'emit_pheromone_danger',  // 19: Emetti feromone pericolo [0-1]
  'emit_pheromone_trail',   // 20: Lascia scia chimica [0-1]

  // === OUTPUT SENSI EVOLUTI: RISPOSTA TATTILE ===
  'tactile_sensitivity',    // 21: Sensibilità tattile [0-1] (modula percezione)
  'tactile_retract',        // 22: Ritrarre/chiudersi [0-1]

  // === OUTPUT SENSI EVOLUTI: RISPOSTA OLFATTIVA ===
  'smell_follow',           // 23: Seguire odore [0-1]
  'smell_avoid',            // 24: Evitare odore [0-1]
]

const NUM_INPUTS = INPUT_LABELS.length
const NUM_OUTPUTS = OUTPUT_LABELS.length

// ============================================================================
// INNOVATION TRACKING
// ============================================================================

/** Tracker globale per numeri di innovazione */
let globalInnovationNumber = 0
const innovationHistory = new Map<string, number>()

function getInnovationNumber(inNode: number, outNode: number): number {
  const key = `${inNode}->${outNode}`
  if (innovationHistory.has(key)) {
    return innovationHistory.get(key)!
  }
  globalInnovationNumber++
  innovationHistory.set(key, globalInnovationNumber)
  return globalInnovationNumber
}

// ============================================================================
// GENOME CREATION
// ============================================================================

let genomeIdCounter = 0

/**
 * Crea un genoma NEAT minimal (fully connected input→output)
 */
export function createMinimalGenome(): NEATGenome {
  const nodes: NodeGene[] = []
  const connections: ConnectionGene[] = []

  // Crea nodi input
  for (let i = 0; i < NUM_INPUTS; i++) {
    nodes.push({
      id: i,
      type: 'input',
      activation: 'linear',
      bias: 0,
    })
  }

  // Crea nodi output
  for (let o = 0; o < NUM_OUTPUTS; o++) {
    const id = NUM_INPUTS + o
    nodes.push({
      id,
      type: 'output',
      activation: 'tanh',
      bias: 0,
    })
  }

  // Crea connessioni sparse (non tutte, per permettere evoluzione)
  for (let i = 0; i < NUM_INPUTS; i++) {
    for (let o = 0; o < NUM_OUTPUTS; o++) {
      // Solo 30% delle connessioni iniziali (lascia spazio all'evoluzione)
      if (Math.random() < 0.3) {
        const outNodeId = NUM_INPUTS + o
        connections.push({
          innovationNumber: getInnovationNumber(i, outNodeId),
          inNode: i,
          outNode: outNodeId,
          weight: (Math.random() * 2 - 1) * 0.5, // Pesi piccoli iniziali
          enabled: true,
        })
      }
    }
  }

  // Assicura almeno una connessione per output
  for (let o = 0; o < NUM_OUTPUTS; o++) {
    const outNodeId = NUM_INPUTS + o
    const hasConnection = connections.some(c => c.outNode === outNodeId)
    if (!hasConnection) {
      const randomInput = Math.floor(Math.random() * NUM_INPUTS)
      connections.push({
        innovationNumber: getInnovationNumber(randomInput, outNodeId),
        inNode: randomInput,
        outNode: outNodeId,
        weight: Math.random() * 2 - 1,
        enabled: true,
      })
    }
  }

  genomeIdCounter++

  return {
    id: `neat_${genomeIdCounter}`,
    nodes,
    connections,
    fitness: 0,
    adjustedFitness: 0,
    species: 0,
    generation: 0,
    totalActivations: 0,
    avgReward: 0,
    complexity: connections.length,
  }
}

// ============================================================================
// ACTIVATION FUNCTIONS
// ============================================================================

function activate(value: number, activation: NodeGene['activation']): number {
  switch (activation) {
    case 'relu':
      return Math.max(0, value)
    case 'tanh':
      return Math.tanh(value)
    case 'sigmoid':
      return 1 / (1 + Math.exp(-value))
    case 'linear':
      return value
    case 'sin':
      // Funzione periodica - crea pattern interessanti
      return Math.sin(value * Math.PI)
    case 'gaussian':
      // Funzione a campana - utile per zone di attivazione
      return Math.exp(-value * value)
    default:
      return value
  }
}

// ============================================================================
// FORWARD PASS
// ============================================================================

/**
 * Esegue forward pass del genoma NEAT
 */
export function forwardNEAT(
  genome: NEATGenome,
  inputs: number[]
): { outputs: number[]; nodeValues: Map<number, number> } {
  const nodeValues = new Map<number, number>()

  // Inizializza input nodes
  for (let i = 0; i < NUM_INPUTS; i++) {
    nodeValues.set(i, inputs[i] || 0)
  }

  // Calcola in ordine topologico (approx: più passate per reti ricorrenti)
  const maxPasses = 3 // Permette reti ricorrenti

  for (let pass = 0; pass < maxPasses; pass++) {
    // Per ogni connessione attiva
    for (const conn of genome.connections) {
      if (!conn.enabled) continue

      const inValue = nodeValues.get(conn.inNode) || 0
      const contribution = inValue * conn.weight

      const outNode = genome.nodes.find(n => n.id === conn.outNode)
      if (!outNode) continue

      // Accumula nel nodo di output
      const currentValue = nodeValues.get(conn.outNode) || 0
      nodeValues.set(conn.outNode, currentValue + contribution)
    }

    // Applica activation e bias a nodi hidden e output
    for (const node of genome.nodes) {
      if (node.type === 'input') continue

      const rawValue = (nodeValues.get(node.id) || 0) + node.bias

      // Se è nodo memoria, applica decay e memorizzazione
      if (node.type === 'memory' && node.memoryValue !== undefined) {
        const decay = node.memoryDecay || 0.9
        const newMemory = node.memoryValue * decay + rawValue * (1 - decay)
        node.memoryValue = newMemory
        nodeValues.set(node.id, activate(newMemory, node.activation))
      } else {
        nodeValues.set(node.id, activate(rawValue, node.activation))
      }
    }
  }

  // Estrai output
  const outputs: number[] = []
  for (let o = 0; o < NUM_OUTPUTS; o++) {
    const outputId = NUM_INPUTS + o
    outputs.push(nodeValues.get(outputId) || 0)
  }

  return { outputs, nodeValues }
}

/**
 * Seleziona azione da outputs con softmax sampling
 */
export function selectActionFromNEAT(outputs: number[]): {
  action: string
  actionIndex: number
  probabilities: number[]
} {
  // Softmax
  const maxOutput = Math.max(...outputs)
  const exps = outputs.map(o => Math.exp(o - maxOutput))
  const sum = exps.reduce((a, b) => a + b, 0)
  const probabilities = exps.map(e => e / sum)

  // Sample
  const r = Math.random()
  let cumulative = 0
  let actionIndex = 0

  for (let i = 0; i < probabilities.length; i++) {
    cumulative += probabilities[i]
    if (r < cumulative) {
      actionIndex = i
      break
    }
  }

  return {
    action: OUTPUT_LABELS[actionIndex],
    actionIndex,
    probabilities,
  }
}

// ============================================================================
// MUTATION
// ============================================================================

/**
 * Muta struttura del genoma (aggiunge nodi/connessioni)
 */
export function mutateStructure(
  genome: NEATGenome,
  config: NEATConfig = DEFAULT_NEAT_CONFIG
): NEATGenome {
  const mutated = cloneGenome(genome)

  // Prova ad aggiungere un nodo
  if (Math.random() < config.addNodeProb) {
    addNode(mutated, config)
  }

  // Prova ad aggiungere una connessione
  if (Math.random() < config.addConnectionProb) {
    addConnection(mutated)
  }

  return mutated
}

/**
 * Aggiunge un nuovo nodo spezzando una connessione esistente
 */
function addNode(genome: NEATGenome, config: NEATConfig): void {
  // Trova connessione attiva da spezzare
  const enabledConnections = genome.connections.filter(c => c.enabled)
  if (enabledConnections.length === 0) return

  const conn = enabledConnections[Math.floor(Math.random() * enabledConnections.length)]
  conn.enabled = false

  // Crea nuovo nodo
  const newNodeId = Math.max(...genome.nodes.map(n => n.id)) + 1

  // Decidi se nodo memoria (LSTM-like)
  const isMemoryNode = Math.random() < config.memoryNodeProb

  // Scegli activation casuale (più varietà = più emergenza)
  const activations: NodeGene['activation'][] = ['relu', 'tanh', 'sigmoid', 'sin', 'gaussian']
  const activation = activations[Math.floor(Math.random() * activations.length)]

  const newNode: NodeGene = {
    id: newNodeId,
    type: isMemoryNode ? 'memory' : 'hidden',
    activation,
    bias: 0,
    ...(isMemoryNode ? {
      memoryDecay: 0.7 + Math.random() * 0.25, // 0.7-0.95
      memoryValue: 0,
    } : {}),
  }

  genome.nodes.push(newNode)

  // Crea due nuove connessioni
  // Input → Nuovo nodo (peso = 1 per preservare funzione)
  genome.connections.push({
    innovationNumber: getInnovationNumber(conn.inNode, newNodeId),
    inNode: conn.inNode,
    outNode: newNodeId,
    weight: 1.0,
    enabled: true,
  })

  // Nuovo nodo → Output (peso originale)
  genome.connections.push({
    innovationNumber: getInnovationNumber(newNodeId, conn.outNode),
    inNode: newNodeId,
    outNode: conn.outNode,
    weight: conn.weight,
    enabled: true,
  })

  genome.complexity++
}

/**
 * Aggiunge una nuova connessione tra nodi non connessi
 */
function addConnection(genome: NEATGenome): void {
  // Trova tutti i possibili nuovi collegamenti
  const possibleConnections: { inNode: number; outNode: number }[] = []

  for (const inNode of genome.nodes) {
    for (const outNode of genome.nodes) {
      // No self-connections per nodi normali, ok per memoria
      if (inNode.id === outNode.id && inNode.type !== 'memory') continue

      // Input non possono ricevere connessioni
      if (outNode.type === 'input') continue

      // Controlla se connessione già esiste
      const exists = genome.connections.some(
        c => c.inNode === inNode.id && c.outNode === outNode.id
      )
      if (!exists) {
        possibleConnections.push({ inNode: inNode.id, outNode: outNode.id })
      }
    }
  }

  if (possibleConnections.length === 0) return

  // Scegli connessione casuale
  const { inNode, outNode } = possibleConnections[
    Math.floor(Math.random() * possibleConnections.length)
  ]

  // Determina se ricorrente (outNode → inNode già esiste)
  const isRecurrent = genome.connections.some(
    c => c.inNode === outNode && c.outNode === inNode
  )

  genome.connections.push({
    innovationNumber: getInnovationNumber(inNode, outNode),
    inNode,
    outNode,
    weight: Math.random() * 2 - 1,
    enabled: true,
    isRecurrent,
  })

  genome.complexity++
}

/**
 * Muta pesi delle connessioni
 */
export function mutateWeights(
  genome: NEATGenome,
  config: NEATConfig = DEFAULT_NEAT_CONFIG
): NEATGenome {
  const mutated = cloneGenome(genome)

  for (const conn of mutated.connections) {
    if (Math.random() < config.weightMutationProb) {
      if (Math.random() < config.weightPerturbProb) {
        // Perturba peso esistente
        conn.weight += gaussianNoise() * config.weightPerturbStrength
      } else {
        // Reset a nuovo peso casuale
        conn.weight = Math.random() * 2 - 1
      }
    }
  }

  // Muta anche bias dei nodi
  for (const node of mutated.nodes) {
    if (node.type !== 'input' && Math.random() < 0.3) {
      node.bias += gaussianNoise() * 0.2
    }
  }

  return mutated
}

// ============================================================================
// CROSSOVER
// ============================================================================

/**
 * Crossover tra due genomi (più fit è dominant)
 */
export function crossover(parent1: NEATGenome, parent2: NEATGenome): NEATGenome {
  // Parent1 dovrebbe essere il più fit
  const [fit, unfit] = parent1.fitness >= parent2.fitness
    ? [parent1, parent2]
    : [parent2, parent1]

  const child = cloneGenome(fit)
  child.id = `neat_${++genomeIdCounter}`
  child.generation = Math.max(parent1.generation, parent2.generation) + 1
  child.fitness = 0
  child.totalActivations = 0
  child.avgReward = 0

  // Per ogni connessione del fit parent
  for (const conn of child.connections) {
    // Se l'altro parent ha la stessa innovazione, 50% chance di prendere il suo peso
    const matchingConn = unfit.connections.find(
      c => c.innovationNumber === conn.innovationNumber
    )
    if (matchingConn && Math.random() < 0.5) {
      conn.weight = matchingConn.weight
    }

    // Se disabilitata in uno dei due, probabilità di disabilitare
    if (matchingConn && (!conn.enabled || !matchingConn.enabled)) {
      conn.enabled = Math.random() < 0.75 // 75% chance di riattivare
    }
  }

  // Reset memoria per nuova generazione
  for (const node of child.nodes) {
    if (node.type === 'memory') {
      node.memoryValue = 0
    }
  }

  return child
}

// ============================================================================
// SPECIATION
// ============================================================================

/**
 * Calcola distanza di compatibilità tra due genomi
 */
export function calculateCompatibilityDistance(
  g1: NEATGenome,
  g2: NEATGenome,
  config: NEATConfig = DEFAULT_NEAT_CONFIG
): number {
  const innovations1 = new Set(g1.connections.map(c => c.innovationNumber))
  const innovations2 = new Set(g2.connections.map(c => c.innovationNumber))

  let excess = 0
  let disjoint = 0
  let matchingCount = 0
  let weightDiffSum = 0

  const maxInnov1 = Math.max(...Array.from(innovations1), 0)
  const maxInnov2 = Math.max(...Array.from(innovations2), 0)
  const maxInnov = Math.max(maxInnov1, maxInnov2)

  // Conta excess e disjoint
  for (const conn of g1.connections) {
    if (!innovations2.has(conn.innovationNumber)) {
      if (conn.innovationNumber > maxInnov2) {
        excess++
      } else {
        disjoint++
      }
    }
  }

  for (const conn of g2.connections) {
    if (!innovations1.has(conn.innovationNumber)) {
      if (conn.innovationNumber > maxInnov1) {
        excess++
      } else {
        disjoint++
      }
    }
  }

  // Calcola differenza pesi per geni matching
  for (const conn1 of g1.connections) {
    const conn2 = g2.connections.find(c => c.innovationNumber === conn1.innovationNumber)
    if (conn2) {
      matchingCount++
      weightDiffSum += Math.abs(conn1.weight - conn2.weight)
    }
  }

  const avgWeightDiff = matchingCount > 0 ? weightDiffSum / matchingCount : 0
  const N = Math.max(g1.connections.length, g2.connections.length, 1)

  return (
    (config.excessCoeff * excess) / N +
    (config.disjointCoeff * disjoint) / N +
    config.weightDiffCoeff * avgWeightDiff
  )
}

/**
 * Assegna genomi a specie
 */
export function speciate(
  genomes: NEATGenome[],
  existingSpecies: Species[],
  config: NEATConfig = DEFAULT_NEAT_CONFIG
): Species[] {
  // Reset membri
  for (const species of existingSpecies) {
    species.members = []
  }

  // Assegna ogni genoma a una specie
  for (const genome of genomes) {
    let foundSpecies = false

    for (const species of existingSpecies) {
      const distance = calculateCompatibilityDistance(genome, species.representative, config)
      if (distance < config.compatibilityThreshold) {
        species.members.push(genome)
        genome.species = species.id
        foundSpecies = true
        break
      }
    }

    // Crea nuova specie se non trovata
    if (!foundSpecies) {
      const newSpecies: Species = {
        id: existingSpecies.length > 0
          ? Math.max(...existingSpecies.map(s => s.id)) + 1
          : 1,
        representative: genome,
        members: [genome],
        avgFitness: 0,
        maxFitness: 0,
        stagnation: 0,
        age: 0,
      }
      genome.species = newSpecies.id
      existingSpecies.push(newSpecies)
    }
  }

  // Rimuovi specie vuote
  const activeSpecies = existingSpecies.filter(s => s.members.length > 0)

  // Aggiorna rappresentanti e statistiche
  for (const species of activeSpecies) {
    // Nuovo rappresentante casuale
    species.representative = species.members[
      Math.floor(Math.random() * species.members.length)
    ]

    // Calcola fitness media
    const totalFitness = species.members.reduce((sum, m) => sum + m.fitness, 0)
    const newAvgFitness = totalFitness / species.members.length

    // Check stagnation
    if (newAvgFitness <= species.maxFitness) {
      species.stagnation++
    } else {
      species.stagnation = 0
      species.maxFitness = newAvgFitness
    }

    species.avgFitness = newAvgFitness
    species.age++

    // Calcola adjusted fitness per sharing
    for (const member of species.members) {
      member.adjustedFitness = member.fitness / species.members.length
    }
  }

  return activeSpecies
}

// ============================================================================
// EVOLUTION
// ============================================================================

/**
 * Evolve popolazione intera
 */
export function evolvePopulation(
  population: NEATGenome[],
  species: Species[],
  targetSize: number,
  config: NEATConfig = DEFAULT_NEAT_CONFIG
): NEATGenome[] {
  const newPopulation: NEATGenome[] = []

  // Calcola offspring per specie basato su adjusted fitness
  const totalAdjustedFitness = species.reduce(
    (sum, s) => sum + s.members.reduce((m, g) => m + g.adjustedFitness, 0),
    0
  )

  for (const spec of species) {
    // Elimina specie stagnanti (tranne la migliore)
    if (spec.stagnation > 15 && spec.id !== species[0].id) {
      continue
    }

    const speciesFitness = spec.members.reduce((sum, m) => sum + m.adjustedFitness, 0)
    const offspring = Math.floor((speciesFitness / totalAdjustedFitness) * targetSize)

    // Ordina membri per fitness
    spec.members.sort((a, b) => b.fitness - a.fitness)

    // Preserva il migliore (elitism)
    if (spec.members.length > 0) {
      newPopulation.push(cloneGenome(spec.members[0]))
    }

    // Genera offspring
    const survivors = spec.members.slice(
      0,
      Math.max(1, Math.floor(spec.members.length * config.survivalThreshold))
    )

    for (let i = 1; i < offspring && newPopulation.length < targetSize; i++) {
      let child: NEATGenome

      // Crossover o mutazione
      if (survivors.length > 1 && Math.random() < 0.75) {
        const p1 = survivors[Math.floor(Math.random() * survivors.length)]
        const p2 = survivors[Math.floor(Math.random() * survivors.length)]
        child = crossover(p1, p2)
      } else {
        child = cloneGenome(survivors[Math.floor(Math.random() * survivors.length)])
      }

      // Muta
      child = mutateStructure(child, config)
      child = mutateWeights(child, config)

      newPopulation.push(child)
    }
  }

  // Riempi se necessario con random interspecies mating
  while (newPopulation.length < targetSize) {
    const allGenomes = species.flatMap(s => s.members)
    if (allGenomes.length < 2) {
      newPopulation.push(createMinimalGenome())
    } else {
      const p1 = allGenomes[Math.floor(Math.random() * allGenomes.length)]
      const p2 = allGenomes[Math.floor(Math.random() * allGenomes.length)]
      let child = crossover(p1, p2)
      child = mutateStructure(child, config)
      child = mutateWeights(child, config)
      newPopulation.push(child)
    }
  }

  return newPopulation.slice(0, targetSize)
}

// ============================================================================
// HELPERS
// ============================================================================

function cloneGenome(genome: NEATGenome): NEATGenome {
  return {
    ...genome,
    id: genome.id,
    nodes: genome.nodes.map(n => ({ ...n })),
    connections: genome.connections.map(c => ({ ...c })),
  }
}

function gaussianNoise(): number {
  const u1 = Math.random()
  const u2 = Math.random()
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
}

// ============================================================================
// EMERGENT STATE - Stato che persiste tra tick
// ============================================================================

/**
 * Stato emergente di un'Anima - NON definito a priori, EMERGE dalla rete!
 */
export interface EmergentState {
  // Stato interno (feedback loop - diventa "emozione" emergente)
  internalState: [number, number, number]

  // Memoria persistente (cosa "ricorda")
  memory: [number, number]

  // Segnali emessi (proto-linguaggio)
  signals: [number, number, number, number]

  // Tracking
  lastActionSuccess: boolean
  lastReward: number
}

/**
 * Crea stato emergente iniziale (random per diversità)
 */
export function createEmergentState(): EmergentState {
  return {
    internalState: [Math.random() * 0.2 - 0.1, Math.random() * 0.2 - 0.1, Math.random() * 0.2 - 0.1],
    memory: [0, 0],
    signals: [0, 0, 0, 0],
    lastActionSuccess: false,
    lastReward: 0,
  }
}

// ============================================================================
// INPUT ENCODING - Percezione completa del mondo
// ============================================================================

/**
 * Informazioni su Anima vicina (per percezione sociale)
 */
export interface NearbyAnimaInfo {
  distance: number       // Distanza [0-1] normalizzata
  energy: number        // Energia [0-1]
  signals: [number, number, number, number]  // Segnali che sta emettendo
  isKin: boolean        // È parente?
}

/**
 * Sensi evoluti - Tatto e Olfatto
 * Questi valori sono calcolati dal mondo e passati alla rete NEAT
 */
export interface EvolvedSenses {
  // === TATTO ===
  touchPressure: number       // Pressione da collisioni [0-1]
  touchGroundType: number     // Tipo terreno (bioma) [0-1]
  touchContactCount: number   // Quanti altri toccano [0-1]
  touchVelocityImpact: number // Impatto velocità collisione [0-1]

  // === OLFATTO ===
  smellFoodIntensity: number    // Intensità odore cibo [0-1]
  smellFoodDirectionX: number   // Direzione cibo X [-1,1]
  smellFoodDirectionY: number   // Direzione cibo Y [-1,1]
  smellPheromoneAttract: number // Feromone attrazione [0-1]
  smellPheromoneDanger: number  // Feromone pericolo [0-1]
  smellKinScent: number         // Odore parenti [0-1]
  smellTrailStrength: number    // Forza scia chimica [0-1]
}

/** Crea sensi di default (nessuna percezione) */
export function createDefaultSenses(): EvolvedSenses {
  return {
    touchPressure: 0,
    touchGroundType: 0.5,
    touchContactCount: 0,
    touchVelocityImpact: 0,
    smellFoodIntensity: 0,
    smellFoodDirectionX: 0,
    smellFoodDirectionY: 0,
    smellPheromoneAttract: 0,
    smellPheromoneDanger: 0,
    smellKinScent: 0,
    smellTrailStrength: 0,
  }
}

/**
 * Codifica COMPLETA per sistema emergente
 */
export function encodeAnimaForNEAT(
  // Self state
  energy: number,
  hunger: number,
  age: number,
  maxAge: number,
  // Tratti genetici (personalità)
  traits: [number, number, number, number],
  // Ambiente
  zoneType: number,  // 0-1 encoded
  resourceNearby: number,
  dangerLevel: number,
  cyclePhase: number,  // 0-1
  // Social
  nearestAnima: NearbyAnimaInfo | null,
  crowdDensity: number,
  avgCrowdSignal: number,
  // Stato emergente (feedback)
  emergentState: EmergentState,
  // Meta
  observerPresent: boolean,
  tickMod: number,
  // Sensi evoluti (opzionale - usa default se non forniti)
  senses: EvolvedSenses = createDefaultSenses()
): number[] {
  const nearest = nearestAnima || {
    distance: 1,
    energy: 0,
    signals: [0, 0, 0, 0] as [number, number, number, number],
    isKin: false,
  }

  return [
    // === STATO INTERNO (self) ===
    energy / 100,                                    // 0: energy
    Math.min(1, hunger),                             // 1: hunger
    Math.min(1, age / maxAge),                       // 2: age_norm
    emergentState.internalState[0],                  // 3: internal_state_1
    emergentState.internalState[1],                  // 4: internal_state_2
    emergentState.internalState[2],                  // 5: internal_state_3

    // === PERSONALITÀ (DNA comportamentale) ===
    traits[0],                                       // 6: trait_1
    traits[1],                                       // 7: trait_2
    traits[2],                                       // 8: trait_3
    traits[3],                                       // 9: trait_4

    // === AMBIENTE ===
    zoneType,                                        // 10: zone_type
    resourceNearby,                                  // 11: resource_nearby
    dangerLevel,                                     // 12: danger_level
    cyclePhase,                                      // 13: cycle_phase

    // === PERCEZIONE SOCIALE ===
    nearest.distance,                                // 14: nearest_distance
    nearest.energy,                                  // 15: nearest_energy
    nearest.signals[0],                              // 16: nearest_signal_1
    nearest.signals[1],                              // 17: nearest_signal_2
    nearest.signals[2],                              // 18: nearest_signal_3
    nearest.signals[3],                              // 19: nearest_signal_4
    nearest.isKin ? 1 : 0,                          // 20: nearest_is_kin
    crowdDensity,                                    // 21: crowd_density
    avgCrowdSignal,                                  // 22: avg_crowd_signal

    // === MEMORIA (feedback) ===
    emergentState.lastActionSuccess ? 1 : 0,        // 23: last_action_success
    emergentState.lastReward,                        // 24: last_reward
    emergentState.memory[0],                         // 25: memory_1
    emergentState.memory[1],                         // 26: memory_2

    // === META ===
    observerPresent ? 1 : 0,                        // 27: observer_present
    tickMod,                                         // 28: tick_mod

    // === SENSI EVOLUTI: TATTO ===
    senses.touchPressure,                           // 29: touch_pressure
    senses.touchGroundType,                         // 30: touch_ground_type
    senses.touchContactCount,                       // 31: touch_contact_count
    senses.touchVelocityImpact,                     // 32: touch_velocity_impact

    // === SENSI EVOLUTI: OLFATTO ===
    senses.smellFoodIntensity,                      // 33: smell_food_intensity
    senses.smellFoodDirectionX,                     // 34: smell_food_direction_x
    senses.smellFoodDirectionY,                     // 35: smell_food_direction_y
    senses.smellPheromoneAttract,                   // 36: smell_pheromone_attract
    senses.smellPheromoneDanger,                    // 37: smell_pheromone_danger
    senses.smellKinScent,                           // 38: smell_kin_scent
    senses.smellTrailStrength,                      // 39: smell_trail_strength
  ]
}

// ============================================================================
// OUTPUT DECODING - Estrae azioni e aggiorna stato
// ============================================================================

/**
 * Risultato del forward pass decodificato
 */
export interface NEATDecision {
  // Movimento continuo (non discreto!)
  moveX: number
  moveY: number

  // Azioni (interpretate come probabilità)
  rest: number
  eat: number
  reproduce: number

  // Social
  approach: number
  avoid: number
  shareResource: number
  attack: number

  // Segnali emessi (altri li percepiranno)
  signals: [number, number, number, number]

  // Nuovo stato interno
  newInternalState: [number, number, number]
  newMemory: [number, number]

  // === OUTPUT SENSI EVOLUTI ===
  // Feromoni emessi
  emitPheromoneAttract: number  // [0-1] Emetti feromone attrazione
  emitPheromoneDanger: number   // [0-1] Emetti feromone pericolo
  emitPheromoneTrail: number    // [0-1] Lascia scia chimica

  // Risposte tattili
  tactileSensitivity: number    // [0-1] Sensibilità tattile
  tactileRetract: number        // [0-1] Ritrarre/chiudersi

  // Risposte olfattive
  smellFollow: number           // [0-1] Seguire odore
  smellAvoid: number            // [0-1] Evitare odore
}

/**
 * Decodifica outputs in decisione strutturata
 */
export function decodeNEATOutputs(outputs: number[]): NEATDecision {
  return {
    // Movimento: tanh outputs -> [-1, 1]
    moveX: Math.tanh(outputs[0] || 0),
    moveY: Math.tanh(outputs[1] || 0),

    // Azioni: sigmoid -> [0, 1] probabilità
    rest: sigmoid(outputs[2] || 0),
    eat: sigmoid(outputs[3] || 0),
    reproduce: sigmoid(outputs[4] || 0),

    // Social
    approach: sigmoid(outputs[5] || 0),
    avoid: sigmoid(outputs[6] || 0),
    shareResource: sigmoid(outputs[7] || 0),
    attack: sigmoid(outputs[8] || 0),

    // Segnali: tanh -> [-1, 1] (possono essere negativi!)
    signals: [
      Math.tanh(outputs[9] || 0),
      Math.tanh(outputs[10] || 0),
      Math.tanh(outputs[11] || 0),
      Math.tanh(outputs[12] || 0),
    ],

    // Stato interno: tanh -> [-1, 1]
    newInternalState: [
      Math.tanh(outputs[13] || 0),
      Math.tanh(outputs[14] || 0),
      Math.tanh(outputs[15] || 0),
    ],

    // Memoria: tanh -> [-1, 1]
    newMemory: [
      Math.tanh(outputs[16] || 0),
      Math.tanh(outputs[17] || 0),
    ],

    // === OUTPUT SENSI EVOLUTI ===
    // Feromoni emessi: sigmoid -> [0, 1]
    emitPheromoneAttract: sigmoid(outputs[18] || 0),
    emitPheromoneDanger: sigmoid(outputs[19] || 0),
    emitPheromoneTrail: sigmoid(outputs[20] || 0),

    // Risposte tattili: sigmoid -> [0, 1]
    tactileSensitivity: sigmoid(outputs[21] || 0),
    tactileRetract: sigmoid(outputs[22] || 0),

    // Risposte olfattive: sigmoid -> [0, 1]
    smellFollow: sigmoid(outputs[23] || 0),
    smellAvoid: sigmoid(outputs[24] || 0),
  }
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x))
}

/**
 * Interpreta la decisione NEAT in azione concreta
 * NESSUNA REGOLA FISSA - solo thresholds minimali
 */
export function interpretNEATDecision(
  decision: NEATDecision,
  emergentState: EmergentState
): {
  action: 'move' | 'rest' | 'eat' | 'reproduce' | 'approach' | 'avoid' | 'share' | 'attack' | 'idle'
  moveVector: { x: number; y: number }
  updatedState: EmergentState
} {
  // Aggiorna stato emergente
  const updatedState: EmergentState = {
    internalState: decision.newInternalState,
    memory: decision.newMemory,
    signals: decision.signals,
    lastActionSuccess: emergentState.lastActionSuccess,
    lastReward: emergentState.lastReward,
  }

  // Determina azione dominante (winner-take-all con soglia minima)
  const actions = [
    { name: 'rest' as const, value: decision.rest },
    { name: 'eat' as const, value: decision.eat },
    { name: 'reproduce' as const, value: decision.reproduce },
    { name: 'approach' as const, value: decision.approach },
    { name: 'avoid' as const, value: decision.avoid },
    { name: 'share' as const, value: decision.shareResource },
    { name: 'attack' as const, value: decision.attack },
  ]

  // Movimento come azione speciale (se vettore significativo)
  const moveStrength = Math.sqrt(decision.moveX ** 2 + decision.moveY ** 2)

  // Ordina per valore
  actions.sort((a, b) => b.value - a.value)

  // Se movimento forte E nessuna azione > 0.6, muovi
  if (moveStrength > 0.3 && actions[0].value < 0.6) {
    return {
      action: 'move',
      moveVector: { x: decision.moveX, y: decision.moveY },
      updatedState,
    }
  }

  // Altrimenti l'azione più forte (se > 0.3 threshold)
  if (actions[0].value > 0.3) {
    return {
      action: actions[0].name,
      moveVector: { x: decision.moveX * 0.3, y: decision.moveY * 0.3 }, // Movimento ridotto
      updatedState,
    }
  }

  // Default: idle (ma può comunque muoversi leggermente)
  return {
    action: 'idle',
    moveVector: { x: decision.moveX * 0.1, y: decision.moveY * 0.1 },
    updatedState,
  }
}

// ============================================================================
// STATISTICS
// ============================================================================

/**
 * Statistiche sulla popolazione NEAT
 */
export function getNEATStatistics(
  population: NEATGenome[],
  species: Species[]
): {
  totalNodes: number
  avgNodes: number
  maxNodes: number
  totalConnections: number
  avgConnections: number
  maxConnections: number
  memoryNodes: number
  activeSpecies: number
  avgFitness: number
  maxFitness: number
  avgGeneration: number
  topologyDiversity: number
} {
  if (population.length === 0) {
    return {
      totalNodes: 0,
      avgNodes: 0,
      maxNodes: 0,
      totalConnections: 0,
      avgConnections: 0,
      maxConnections: 0,
      memoryNodes: 0,
      activeSpecies: 0,
      avgFitness: 0,
      maxFitness: 0,
      avgGeneration: 0,
      topologyDiversity: 0,
    }
  }

  const totalNodes = population.reduce((sum, g) => sum + g.nodes.length, 0)
  const totalConnections = population.reduce((sum, g) => sum + g.connections.length, 0)
  const memoryNodes = population.reduce(
    (sum, g) => sum + g.nodes.filter(n => n.type === 'memory').length,
    0
  )

  const fitnesses = population.map(g => g.fitness)
  const generations = population.map(g => g.generation)

  // Calcola diversità topologica (varianza del numero di nodi)
  const avgNodeCount = totalNodes / population.length
  const variance = population.reduce(
    (sum, g) => sum + Math.pow(g.nodes.length - avgNodeCount, 2),
    0
  ) / population.length

  return {
    totalNodes,
    avgNodes: totalNodes / population.length,
    maxNodes: Math.max(...population.map(g => g.nodes.length)),
    totalConnections,
    avgConnections: totalConnections / population.length,
    maxConnections: Math.max(...population.map(g => g.connections.length)),
    memoryNodes,
    activeSpecies: species.filter(s => s.members.length > 0).length,
    avgFitness: fitnesses.reduce((a, b) => a + b, 0) / fitnesses.length,
    maxFitness: Math.max(...fitnesses),
    avgGeneration: generations.reduce((a, b) => a + b, 0) / generations.length,
    topologyDiversity: Math.sqrt(variance),
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

export const NEAT_INPUT_LABELS = INPUT_LABELS
export const NEAT_OUTPUT_LABELS = OUTPUT_LABELS
