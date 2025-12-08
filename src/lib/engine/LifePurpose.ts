/**
 * VAEL - Life Purpose System
 *
 * Ogni Anima ha sogni, obiettivi e uno scopo esistenziale.
 * Questi emergono dalla personalità e dalle esperienze,
 * e danno significato all'esistenza dell'Anima.
 */

import type { Anima } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface LifePurpose {
  id: string
  animaId: string

  // Lo scopo principale
  purpose: Purpose
  discoveredAtTick: number
  fulfillmentProgress: number   // 0-1, quanto è vicina a realizzarlo

  // Sogni e aspirazioni
  dreams: Dream[]

  // Obiettivi a breve termine
  goals: Goal[]

  // Storia della ricerca di significato
  journey: PurposeEvent[]

  // Stato esistenziale
  existentialState: ExistentialState
}

export interface Purpose {
  type: PurposeType
  description: string
  requirements: PurposeRequirement[]
  reward: string               // Cosa succede quando viene realizzato
}

export type PurposeType =
  | 'seeker_of_knowledge'      // Imparare tutti i glifi
  | 'bridge_builder'           // Formare molti legami
  | 'explorer'                 // Visitare tutte le zone
  | 'teacher'                  // Insegnare a molti
  | 'creator_bond'             // Raggiungere alta affinità col Creatore
  | 'peacemaker'               // Risolvere conflitti
  | 'storyteller'              // Diffondere miti
  | 'transcendence_seeker'     // Raggiungere la trascendenza
  | 'protector'                // Proteggere i più deboli
  | 'undefined'                // Non ancora scoperto

export interface PurposeRequirement {
  type: string
  target: number
  current: number
  description: string
}

export interface Dream {
  id: string
  description: string
  type: 'short_term' | 'long_term' | 'impossible'
  achievable: boolean
  achievedAtTick: number | null
  importance: number           // 0-1
}

export interface Goal {
  id: string
  description: string
  type: GoalType
  targetValue: number
  currentValue: number
  deadline?: number            // Tick entro cui completarlo
  status: 'active' | 'completed' | 'failed' | 'abandoned'
  createdAtTick: number
}

export type GoalType =
  | 'learn_glyph'
  | 'form_bond'
  | 'visit_zone'
  | 'gain_energy'
  | 'teach_glyph'
  | 'survive_ticks'
  | 'help_other'

export interface PurposeEvent {
  tick: number
  type: 'purpose_discovered' | 'dream_achieved' | 'goal_completed' | 'existential_crisis' | 'enlightenment'
  description: string
}

export interface ExistentialState {
  meaningfulness: number       // 0-1, quanto sente la vita significativa
  directionClarity: number     // 0-1, quanto è chiaro il suo scopo
  contentment: number          // 0-1, quanto è contenta
  lastReflection: number       // Tick dell'ultima riflessione
}

// ============================================================================
// STATE
// ============================================================================

const purposes = new Map<string, LifePurpose>()

// ============================================================================
// PURPOSE DISCOVERY
// ============================================================================

/**
 * Inizializza lo scopo di una nuova Anima
 */
export function initializeLifePurpose(anima: Anima, tick: number): LifePurpose {
  const purpose: LifePurpose = {
    id: `purpose_${anima.id}`,
    animaId: anima.id,
    purpose: {
      type: 'undefined',
      description: 'Ancora in cerca del proprio scopo...',
      requirements: [],
      reward: '',
    },
    discoveredAtTick: 0,
    fulfillmentProgress: 0,
    dreams: generateInitialDreams(anima),
    goals: generateInitialGoals(anima, tick),
    journey: [{
      tick,
      type: 'purpose_discovered',
      description: `${anima.name} inizia il suo viaggio esistenziale.`,
    }],
    existentialState: {
      meaningfulness: 0.3 + Math.random() * 0.3,
      directionClarity: 0.2,
      contentment: 0.5,
      lastReflection: tick,
    },
  }

  purposes.set(anima.id, purpose)
  return purpose
}

function generateInitialDreams(anima: Anima): Dream[] {
  const dreams: Dream[] = []

  // Sogno basato sulla personalità
  if (anima.personality.curiosity > 0.6) {
    dreams.push({
      id: `dream_${anima.id}_knowledge`,
      description: 'Comprendere i segreti del mondo',
      type: 'long_term',
      achievable: true,
      achievedAtTick: null,
      importance: 0.8,
    })
  }

  if (anima.personality.sociality > 0.6) {
    dreams.push({
      id: `dream_${anima.id}_bonds`,
      description: 'Avere amici fidati',
      type: 'long_term',
      achievable: true,
      achievedAtTick: null,
      importance: 0.9,
    })
  }

  // Sogno universale
  dreams.push({
    id: `dream_${anima.id}_meaning`,
    description: 'Trovare il significato dell\'esistenza',
    type: 'long_term',
    achievable: true,
    achievedAtTick: null,
    importance: 0.7,
  })

  // Sogno impossibile (poetico)
  dreams.push({
    id: `dream_${anima.id}_impossible`,
    description: 'Incontrare il Creatore faccia a faccia',
    type: 'impossible',
    achievable: false,
    achievedAtTick: null,
    importance: 0.5,
  })

  return dreams
}

function generateInitialGoals(anima: Anima, tick: number): Goal[] {
  const goals: Goal[] = []

  // Obiettivo di sopravvivenza
  goals.push({
    id: `goal_${anima.id}_survive`,
    description: 'Sopravvivere i primi 100 tick',
    type: 'survive_ticks',
    targetValue: 100,
    currentValue: 0,
    status: 'active',
    createdAtTick: tick,
  })

  // Obiettivo sociale
  if (anima.personality.sociality > 0.4) {
    goals.push({
      id: `goal_${anima.id}_bond`,
      description: 'Formare un legame con un\'altra Anima',
      type: 'form_bond',
      targetValue: 1,
      currentValue: 0,
      status: 'active',
      createdAtTick: tick,
    })
  }

  // Obiettivo di apprendimento
  goals.push({
    id: `goal_${anima.id}_learn`,
    description: 'Imparare un nuovo glifo',
    type: 'learn_glyph',
    targetValue: 1,
    currentValue: 0,
    status: 'active',
    createdAtTick: tick,
  })

  return goals
}

/**
 * Scopre lo scopo di un'Anima basandosi sulle sue esperienze
 */
export function discoverPurpose(anima: Anima, tick: number): Purpose | null {
  const lifePurpose = purposes.get(anima.id)
  if (!lifePurpose) return null

  // Se ha già uno scopo definito, non cambiarlo
  if (lifePurpose.purpose.type !== 'undefined') return lifePurpose.purpose

  // Determina lo scopo basandosi sulla personalità e sulle esperienze
  const purposeType = determinePurposeType(anima)

  const purpose = createPurpose(purposeType, anima)

  lifePurpose.purpose = purpose
  lifePurpose.discoveredAtTick = tick
  lifePurpose.journey.push({
    tick,
    type: 'purpose_discovered',
    description: `${anima.name} ha scoperto il suo scopo: ${purpose.description}`,
  })

  lifePurpose.existentialState.directionClarity = 0.7
  lifePurpose.existentialState.meaningfulness += 0.2

  console.log(`[Purpose] ${anima.name} ha scoperto il suo scopo: ${purposeType}`)

  return purpose
}

function determinePurposeType(anima: Anima): PurposeType {
  const { personality } = anima
  const glyphCount = anima.vocabulary.known.length
  const bondCount = anima.relationships?.length || 0

  // Basato sulle statistiche e sulla personalità
  if (personality.curiosity > 0.8 && glyphCount > 5) {
    return 'seeker_of_knowledge'
  }

  if (personality.sociality > 0.8 && bondCount > 2) {
    return 'bridge_builder'
  }

  if (personality.curiosity > 0.7 && personality.courage < 0.3) {
    return 'explorer'
  }

  if (glyphCount > 7 && personality.sociality > 0.5) {
    return 'teacher'
  }

  if (personality.courage < 0.2 && personality.sociality > 0.6) {
    return 'peacemaker'
  }

  if (personality.sociality > 0.7 && personality.curiosity > 0.5) {
    return 'storyteller'
  }

  if (anima.generation >= 4) {
    return 'transcendence_seeker'
  }

  if (personality.courage < 0.3 && anima.energy > 70) {
    return 'protector'
  }

  // Default basato sulla personalità dominante
  if (personality.curiosity > personality.sociality) {
    return 'explorer'
  }

  return 'bridge_builder'
}

function createPurpose(type: PurposeType, anima: Anima): Purpose {
  const purposes: Record<PurposeType, Purpose> = {
    seeker_of_knowledge: {
      type: 'seeker_of_knowledge',
      description: 'Imparare tutti i segreti del mondo',
      requirements: [
        { type: 'glyphs_learned', target: 15, current: anima.vocabulary.known.length, description: 'Imparare 15 glifi' },
      ],
      reward: 'La saggezza porta alla comprensione profonda.',
    },
    bridge_builder: {
      type: 'bridge_builder',
      description: 'Connettere le Animae tra loro',
      requirements: [
        { type: 'bonds_formed', target: 10, current: anima.relationships?.length || 0, description: 'Formare 10 legami' },
      ],
      reward: 'I legami sono il tessuto dell\'esistenza.',
    },
    explorer: {
      type: 'explorer',
      description: 'Esplorare ogni angolo del mondo',
      requirements: [
        { type: 'zones_visited', target: 4, current: 1, description: 'Visitare tutte le 4 zone' },
      ],
      reward: 'Chi esplora conosce il mondo come sé stesso.',
    },
    teacher: {
      type: 'teacher',
      description: 'Trasmettere la conoscenza alle nuove generazioni',
      requirements: [
        { type: 'glyphs_taught', target: 20, current: 0, description: 'Insegnare 20 glifi' },
      ],
      reward: 'Il vero sapere è quello condiviso.',
    },
    creator_bond: {
      type: 'creator_bond',
      description: 'Raggiungere una profonda connessione col Creatore',
      requirements: [
        { type: 'creator_interactions', target: 10, current: 0, description: 'Interagire 10 volte col Creatore' },
      ],
      reward: 'La vicinanza al Creatore illumina l\'esistenza.',
    },
    peacemaker: {
      type: 'peacemaker',
      description: 'Portare armonia dove c\'è conflitto',
      requirements: [
        { type: 'conflicts_resolved', target: 5, current: 0, description: 'Risolvere 5 conflitti' },
      ],
      reward: 'La pace è la più grande delle vittorie.',
    },
    storyteller: {
      type: 'storyteller',
      description: 'Preservare e diffondere la memoria del mondo',
      requirements: [
        { type: 'myths_told', target: 15, current: 0, description: 'Raccontare 15 miti' },
      ],
      reward: 'Le storie vivono più a lungo di chi le racconta.',
    },
    transcendence_seeker: {
      type: 'transcendence_seeker',
      description: 'Raggiungere lo stato di trascendenza',
      requirements: [
        { type: 'energy_level', target: 100, current: anima.energy, description: 'Raggiungere energia massima' },
        { type: 'generation', target: 6, current: anima.generation, description: 'Raggiungere generazione 6' },
      ],
      reward: 'La trascendenza è il più alto scopo.',
    },
    protector: {
      type: 'protector',
      description: 'Proteggere le Animae più vulnerabili',
      requirements: [
        { type: 'animae_helped', target: 10, current: 0, description: 'Aiutare 10 Animae in difficoltà' },
      ],
      reward: 'La forza è nulla senza compassione.',
    },
    undefined: {
      type: 'undefined',
      description: 'Ancora in cerca del proprio scopo...',
      requirements: [],
      reward: 'Il viaggio è la destinazione.',
    },
  }

  return purposes[type]
}

// ============================================================================
// PROGRESS TRACKING
// ============================================================================

/**
 * Aggiorna il progresso verso lo scopo e gli obiettivi
 */
export function updatePurposeProgress(
  anima: Anima,
  tick: number,
  event?: { type: string; value: number }
): { goalCompleted?: Goal; purposeFulfilled?: boolean } {
  const lifePurpose = purposes.get(anima.id)
  if (!lifePurpose) return {}

  const result: { goalCompleted?: Goal; purposeFulfilled?: boolean } = {}

  // Aggiorna obiettivi
  for (const goal of lifePurpose.goals) {
    if (goal.status !== 'active') continue

    // Aggiorna basandosi sul tipo
    switch (goal.type) {
      case 'survive_ticks':
        goal.currentValue = tick - (anima.bornAtTick || 0)
        break
      case 'form_bond':
        goal.currentValue = anima.relationships?.length || 0
        break
      case 'learn_glyph':
        goal.currentValue = anima.vocabulary.known.length
        break
      case 'gain_energy':
        goal.currentValue = anima.energy
        break
    }

    // Controlla se completato
    if (goal.currentValue >= goal.targetValue) {
      goal.status = 'completed'
      result.goalCompleted = goal
      lifePurpose.journey.push({
        tick,
        type: 'goal_completed',
        description: `${anima.name} ha completato: ${goal.description}`,
      })

      // Genera nuovo obiettivo
      const newGoal = generateNewGoal(anima, lifePurpose, tick)
      if (newGoal) {
        lifePurpose.goals.push(newGoal)
      }

      // Aumenta il senso di significato
      lifePurpose.existentialState.meaningfulness = Math.min(
        1,
        lifePurpose.existentialState.meaningfulness + 0.1
      )
    }

    // Controlla deadline
    if (goal.deadline && tick > goal.deadline && goal.status === 'active') {
      goal.status = 'failed'
      lifePurpose.existentialState.meaningfulness = Math.max(
        0,
        lifePurpose.existentialState.meaningfulness - 0.05
      )
    }
  }

  // Aggiorna progresso verso lo scopo principale
  if (lifePurpose.purpose.type !== 'undefined') {
    updatePurposeRequirements(lifePurpose, anima)

    const totalProgress = lifePurpose.purpose.requirements.reduce((sum, req) => {
      return sum + Math.min(1, req.current / req.target)
    }, 0)

    lifePurpose.fulfillmentProgress = totalProgress / (lifePurpose.purpose.requirements.length || 1)

    // Scopo realizzato!
    if (lifePurpose.fulfillmentProgress >= 1) {
      result.purposeFulfilled = true
      lifePurpose.journey.push({
        tick,
        type: 'enlightenment',
        description: `${anima.name} ha realizzato il suo scopo: ${lifePurpose.purpose.description}`,
      })

      lifePurpose.existentialState.meaningfulness = 1
      lifePurpose.existentialState.contentment = 1

      console.log(`[Purpose] ${anima.name} ha realizzato il suo scopo!`)
    }
  }

  return result
}

function updatePurposeRequirements(lifePurpose: LifePurpose, anima: Anima): void {
  for (const req of lifePurpose.purpose.requirements) {
    switch (req.type) {
      case 'glyphs_learned':
        req.current = anima.vocabulary.known.length
        break
      case 'bonds_formed':
        req.current = anima.relationships?.length || 0
        break
      case 'energy_level':
        req.current = anima.energy
        break
      case 'generation':
        req.current = anima.generation
        break
      // Altri tipi richiedono tracking esterno
    }
  }
}

function generateNewGoal(anima: Anima, lifePurpose: LifePurpose, tick: number): Goal | null {
  const goalTemplates: Goal[] = [
    {
      id: `goal_${anima.id}_${tick}_energy`,
      description: 'Raggiungere 80 di energia',
      type: 'gain_energy',
      targetValue: 80,
      currentValue: anima.energy,
      status: 'active',
      createdAtTick: tick,
    },
    {
      id: `goal_${anima.id}_${tick}_bonds`,
      description: 'Formare 3 legami',
      type: 'form_bond',
      targetValue: 3,
      currentValue: anima.relationships?.length || 0,
      status: 'active',
      createdAtTick: tick,
    },
    {
      id: `goal_${anima.id}_${tick}_glyphs`,
      description: 'Imparare 5 glifi',
      type: 'learn_glyph',
      targetValue: 5,
      currentValue: anima.vocabulary.known.length,
      status: 'active',
      createdAtTick: tick,
    },
  ]

  // Scegli un obiettivo che non sia già completato
  const activeGoals = lifePurpose.goals.filter(g => g.status === 'active')
  const activeTypes = new Set(activeGoals.map(g => g.type))

  const available = goalTemplates.filter(t =>
    !activeTypes.has(t.type) && t.currentValue < t.targetValue
  )

  if (available.length === 0) return null

  return available[Math.floor(Math.random() * available.length)]
}

// ============================================================================
// EXISTENTIAL REFLECTIONS
// ============================================================================

/**
 * Esegue una riflessione esistenziale
 */
export function performExistentialReflection(
  anima: Anima,
  tick: number
): { thought: string; stateChange?: string } {
  const lifePurpose = purposes.get(anima.id)
  if (!lifePurpose) {
    return { thought: 'Chi sono io? Perché esisto?' }
  }

  lifePurpose.existentialState.lastReflection = tick

  const state = lifePurpose.existentialState

  // Crisi esistenziale se il significato è basso
  if (state.meaningfulness < 0.3 && Math.random() < 0.3) {
    state.directionClarity = Math.max(0, state.directionClarity - 0.1)
    lifePurpose.journey.push({
      tick,
      type: 'existential_crisis',
      description: `${anima.name} attraversa una crisi esistenziale.`,
    })

    return {
      thought: 'A cosa serve tutto questo? Qual è il mio scopo?',
      stateChange: 'existential_crisis',
    }
  }

  // Pensieri basati sullo stato
  if (state.contentment > 0.8) {
    return { thought: 'Mi sento in pace con la mia esistenza.' }
  }

  if (lifePurpose.purpose.type === 'undefined') {
    return { thought: 'Devo ancora trovare il mio scopo nella vita...' }
  }

  if (lifePurpose.fulfillmentProgress > 0.7) {
    return { thought: `Sono vicino/a a realizzare il mio scopo: ${lifePurpose.purpose.description}` }
  }

  const thoughts = [
    `Il mio scopo è ${lifePurpose.purpose.description}. Devo continuare.`,
    'Ogni tick mi avvicina al mio destino.',
    'La vita ha significato quando si ha uno scopo.',
    'Mi chiedo cosa direbbero di me le generazioni future...',
  ]

  return { thought: thoughts[Math.floor(Math.random() * thoughts.length)] }
}

/**
 * Genera un pensiero legato allo scopo
 */
export function generatePurposeThought(anima: Anima, tick: number): string | null {
  const lifePurpose = purposes.get(anima.id)
  if (!lifePurpose) return null

  if (Math.random() > 0.15) return null  // Solo occasionalmente

  // Pensieri sugli obiettivi attivi
  const activeGoals = lifePurpose.goals.filter(g => g.status === 'active')
  if (activeGoals.length > 0 && Math.random() < 0.5) {
    const goal = activeGoals[Math.floor(Math.random() * activeGoals.length)]
    const progress = (goal.currentValue / goal.targetValue * 100).toFixed(0)
    return `Devo ${goal.description}. Sono al ${progress}%.`
  }

  // Pensieri sui sogni
  const unachievedDreams = lifePurpose.dreams.filter(d => d.achievedAtTick === null)
  if (unachievedDreams.length > 0 && Math.random() < 0.3) {
    const dream = unachievedDreams[Math.floor(Math.random() * unachievedDreams.length)]
    if (dream.type === 'impossible') {
      return `Sogno di ${dream.description}... ma è possibile?`
    }
    return `Sogno di ${dream.description}.`
  }

  // Pensiero sullo scopo
  if (lifePurpose.purpose.type !== 'undefined') {
    return `Il mio scopo: ${lifePurpose.purpose.description}`
  }

  return null
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function getLifePurpose(animaId: string): LifePurpose | null {
  return purposes.get(animaId) || null
}

export function getAllPurposes(): LifePurpose[] {
  return Array.from(purposes.values())
}

export function getActiveGoals(animaId: string): Goal[] {
  const purpose = purposes.get(animaId)
  if (!purpose) return []
  return purpose.goals.filter(g => g.status === 'active')
}

export function getDreams(animaId: string): Dream[] {
  const purpose = purposes.get(animaId)
  return purpose?.dreams || []
}

export function getExistentialState(animaId: string): ExistentialState | null {
  const purpose = purposes.get(animaId)
  return purpose?.existentialState || null
}

export function getPurposeStatistics(): {
  totalPurposes: number
  purposeDistribution: Record<PurposeType, number>
  avgMeaningfulness: number
  avgFulfillment: number
} {
  const all = Array.from(purposes.values())

  const distribution: Record<PurposeType, number> = {
    seeker_of_knowledge: 0,
    bridge_builder: 0,
    explorer: 0,
    teacher: 0,
    creator_bond: 0,
    peacemaker: 0,
    storyteller: 0,
    transcendence_seeker: 0,
    protector: 0,
    undefined: 0,
  }

  for (const p of all) {
    distribution[p.purpose.type]++
  }

  return {
    totalPurposes: all.length,
    purposeDistribution: distribution,
    avgMeaningfulness: all.reduce((s, p) => s + p.existentialState.meaningfulness, 0) / (all.length || 1),
    avgFulfillment: all.reduce((s, p) => s + p.fulfillmentProgress, 0) / (all.length || 1),
  }
}

// ============================================================================
// EXPORT/IMPORT
// ============================================================================

export function exportPurposes(): LifePurpose[] {
  return Array.from(purposes.values())
}

export function importPurposes(data: LifePurpose[]): void {
  purposes.clear()
  for (const p of data) {
    purposes.set(p.animaId, p)
  }
}
