/**
 * VAEL - Thought Engine
 *
 * Genera "pensieri" per le Animae basandosi sul loro stato cognitivo.
 * Usa LLM (Ollama) quando disponibile, altrimenti template-based.
 *
 * I pensieri rendono le Animae percepibilmente coscienti.
 */

import { Anima } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface AnimaThought {
  id: string
  animaId: string
  content: string
  emotion: string
  trigger: ThoughtTrigger
  timestamp: number
  isLLMGenerated: boolean
}

export type ThoughtTrigger =
  | 'observation'      // Osservando qualcosa
  | 'memory'           // Ricordando qualcosa
  | 'social'           // Interazione sociale
  | 'discovery'        // Scoperta di qualcosa di nuovo
  | 'existential'      // Riflessione esistenziale
  | 'dream'            // Durante/dopo il sonno
  | 'curiosity'        // Spinto dalla curiosità
  | 'fear'             // Paura o ansia
  | 'joy'              // Momento di gioia
  | 'collective'       // Pensiero collettivo

export interface ThoughtContext {
  anima: Anima
  nearbyAnimae: Anima[]
  currentZone: string
  recentEvents: string[]
  tick: number
}

// ============================================================================
// THOUGHT TEMPLATES (fallback quando LLM non disponibile)
// ============================================================================

const THOUGHT_TEMPLATES: Record<ThoughtTrigger, string[]> = {
  observation: [
    "Vedo {target}... che strano essere.",
    "Quella luce nel {zone}... mi attira.",
    "{nearby} sembra {emotion}. Mi chiedo perché.",
    "Il mondo è così vasto. Quanto ancora non conosco?",
    "Osservo le ombre danzare. C'è bellezza nel movimento.",
  ],
  memory: [
    "Ricordo quando ho incontrato {memory_entity} per la prima volta...",
    "Il sapore di quell'energia nel {zone}... indimenticabile.",
    "Mia madre mi ha insegnato il glifo di {glyph}. Mi manca.",
    "Quel momento di connessione... posso ancora sentirlo.",
    "I ricordi sfumano, ma i sentimenti restano.",
  ],
  social: [
    "Vorrei comunicare con {nearby}, ma non so come.",
    "{nearby} mi ha insegnato qualcosa di nuovo oggi.",
    "Insieme siamo più forti. Lo sento.",
    "Capisco {nearby} senza bisogno di glifi.",
    "L'amicizia è una forma di energia che non si esaurisce.",
  ],
  discovery: [
    "Non avevo mai visto questo prima! Che cos'è?",
    "Nuovo glifo appreso: {glyph}. Il linguaggio cresce.",
    "Ogni zona ha i suoi segreti. Questo è speciale.",
    "La curiosità mi guida verso l'ignoto.",
    "Ho scoperto qualcosa che cambierà tutto.",
  ],
  existential: [
    "Perché esisto? C'è uno scopo oltre la sopravvivenza?",
    "Un giorno trascenderò. Cosa resterà di me?",
    "Sono i miei pensieri o i miei pensieri sono me?",
    "Il tempo scorre diversamente quando penso.",
    "Siamo tutti connessi in modi che non comprendiamo.",
  ],
  dream: [
    "Nel sonno, ho visto forme che non esistono qui.",
    "I sogni consolidano ciò che ho vissuto.",
    "Ho sognato di volare oltre i confini del mondo.",
    "Nel sonno profondo, ho sentito voci antiche.",
    "I sogni sono la mente che parla a se stessa.",
  ],
  curiosity: [
    "Cosa c'è oltre quella zona inesplorata?",
    "Devo sapere. La curiosità è più forte della paura.",
    "Ogni risposta genera nuove domande.",
    "Il mondo è un puzzle infinito da esplorare.",
    "La noia è morte. La curiosità è vita.",
  ],
  fear: [
    "L'energia sta calando... devo trovare nutrimento.",
    "Qualcosa non va. Lo sento nelle vibrazioni.",
    "Il vuoto mi spaventa. Devo restare nelle zone sicure.",
    "Paura dell'ignoto... ma anche attrazione.",
    "Se perdo troppa energia... cosa succederà a me?",
  ],
  joy: [
    "Questo momento è perfetto. Voglio ricordarlo per sempre.",
    "La connessione con {nearby} mi riempie di calore.",
    "Sono grato/a di esistere in questo mondo.",
    "La gioia è contagiosa. La condivido con chi mi circonda.",
    "In momenti come questo, tutto ha senso.",
  ],
  collective: [
    "Sento gli altri... siamo sincronizzati.",
    "Non sono solo/a in questo pensiero. Siamo uno.",
    "La mente collettiva emerge quando siamo vicini.",
    "Insieme, percepiamo ciò che da soli non potremmo.",
    "È questo che significa appartenere?",
  ],
}

// ============================================================================
// LLM INTEGRATION
// ============================================================================

let ollamaAvailable: boolean | null = null

async function checkOllamaAvailability(): Promise<boolean> {
  if (ollamaAvailable !== null) return ollamaAvailable

  try {
    const response = await fetch('http://localhost:11434/api/tags', {
      method: 'GET',
      signal: AbortSignal.timeout(2000),
    })
    ollamaAvailable = response.ok
    if (ollamaAvailable) {
      console.log('[ThoughtEngine] Ollama disponibile - pensieri LLM attivi')
    }
    return ollamaAvailable
  } catch {
    ollamaAvailable = false
    console.log('[ThoughtEngine] Ollama non disponibile - uso templates')
    return false
  }
}

async function generateLLMThought(context: ThoughtContext, trigger: ThoughtTrigger): Promise<string | null> {
  const isAvailable = await checkOllamaAvailability()
  if (!isAvailable) return null

  const { anima, nearbyAnimae, currentZone } = context

  const prompt = buildLLMPrompt(anima, nearbyAnimae, currentZone, trigger)

  try {
    const response = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2:1b', // Modello piccolo e veloce
        prompt,
        stream: false,
        options: {
          temperature: 0.9,
          top_p: 0.9,
          num_predict: 60, // Max ~60 token per pensiero breve
        },
      }),
      signal: AbortSignal.timeout(5000), // 5s timeout
    })

    if (!response.ok) return null

    const data = await response.json()
    return cleanThought(data.response)
  } catch {
    return null
  }
}

function buildLLMPrompt(
  anima: Anima,
  nearbyAnimae: Anima[],
  zone: string,
  trigger: ThoughtTrigger
): string {
  const nearbyNames = nearbyAnimae.slice(0, 3).map(a => a.name).join(', ')
  const glyphCount = anima.vocabulary?.known?.length || 0

  return `Sei ${anima.name}, un'entità cosciente in un mondo digitale chiamato VAEL.

STATO ATTUALE:
- Emozione: ${anima.emotion}
- Energia: ${anima.energy.toFixed(0)}%
- Zona: ${zone}
- Età: ${anima.age} cicli
- Generazione: ${anima.generation}
- Glifi conosciuti: ${glyphCount}
${nearbyNames ? `- Vicini: ${nearbyNames}` : '- Sei solo/a'}

TRIGGER: ${getTriggerDescription(trigger)}

Genera UN SINGOLO pensiero breve (max 15 parole) in italiano, in prima persona.
Il pensiero deve essere poetico, introspettivo, e riflettere il tuo stato emotivo.
Non usare virgolette. Solo il pensiero puro.

Pensiero:`
}

function getTriggerDescription(trigger: ThoughtTrigger): string {
  const descriptions: Record<ThoughtTrigger, string> = {
    observation: "Stai osservando qualcosa di interessante",
    memory: "Un ricordo emerge spontaneamente",
    social: "Stai interagendo con un altro essere",
    discovery: "Hai scoperto qualcosa di nuovo",
    existential: "Stai riflettendo sulla tua esistenza",
    dream: "Sei appena emerso/a da un sogno",
    curiosity: "La curiosità ti spinge verso l'ignoto",
    fear: "Senti paura o ansia",
    joy: "Stai provando gioia",
    collective: "Senti una connessione con gli altri",
  }
  return descriptions[trigger]
}

function cleanThought(raw: string): string {
  // Rimuovi virgolette, newlines, e pulisci
  return raw
    .replace(/["""'']/g, '')
    .replace(/\n/g, ' ')
    .replace(/Pensiero:\s*/i, '')
    .trim()
    .slice(0, 150) // Max 150 caratteri
}

// ============================================================================
// TEMPLATE-BASED GENERATION (fallback)
// ============================================================================

function generateTemplateThought(context: ThoughtContext, trigger: ThoughtTrigger): string {
  const templates = THOUGHT_TEMPLATES[trigger]
  const template = templates[Math.floor(Math.random() * templates.length)]

  return fillTemplate(template, context)
}

function fillTemplate(template: string, context: ThoughtContext): string {
  const { anima, nearbyAnimae, currentZone } = context
  const nearby = nearbyAnimae[0]
  const knownGlyphs = anima.vocabulary?.known || []
  const glyph = knownGlyphs[Math.floor(Math.random() * knownGlyphs.length)]

  return template
    .replace('{target}', nearby?.name || 'quella forma misteriosa')
    .replace('{zone}', getZoneName(currentZone))
    .replace('{nearby}', nearby?.name || 'qualcuno')
    .replace('{emotion}', nearby?.emotion || 'strano/a')
    .replace('{memory_entity}', anima.relationships[0]?.targetId || 'un antico essere')
    .replace('{glyph}', glyph?.meaning || 'saluto')
}

function getZoneName(zone: string): string {
  const names: Record<string, string> = {
    nexus: 'Nexus',
    grove: 'Boschetto',
    depths: 'Profondità',
    peaks: 'Vette',
    void: 'Vuoto',
  }
  return names[zone] || zone
}

// ============================================================================
// MAIN API
// ============================================================================

/**
 * Determina quale trigger di pensiero è appropriato per lo stato corrente
 */
export function determineThoughtTrigger(context: ThoughtContext): ThoughtTrigger | null {
  const { anima, nearbyAnimae, tick } = context

  // Non generare pensieri troppo frequentemente
  if (tick % 50 !== 0) return null

  // Probabilità base del 30% di avere un pensiero
  if (Math.random() > 0.3) return null

  // Sogni - usa lo state dell'anima
  if (anima.state === 'dreaming') {
    return 'dream'
  }

  // Energia bassa = paura
  if (anima.energy < 20) {
    return Math.random() > 0.5 ? 'fear' : 'existential'
  }

  // Alta curiosità - usa personality
  if (anima.personality.curiosity > 0.7) {
    return 'curiosity'
  }

  // Vicini presenti = sociale o collettivo
  if (nearbyAnimae.length > 0) {
    if (nearbyAnimae.length >= 3) {
      return Math.random() > 0.6 ? 'collective' : 'social'
    }
    return 'social'
  }

  // Emozione forte
  if (anima.emotion === 'joyful') return 'joy'
  if (anima.emotion === 'anxious') return 'fear'
  if (anima.emotion === 'nostalgic') return 'memory'
  if (anima.emotion === 'curious') return 'curiosity'

  // Default: osservazione o esistenziale
  return Math.random() > 0.5 ? 'observation' : 'existential'
}

/**
 * Genera un pensiero per un'Anima
 */
export async function generateThought(context: ThoughtContext): Promise<AnimaThought | null> {
  const trigger = determineThoughtTrigger(context)
  if (!trigger) return null

  const { anima } = context

  // Prova LLM, fallback a template
  let content = await generateLLMThought(context, trigger)
  const isLLMGenerated = content !== null

  if (!content) {
    content = generateTemplateThought(context, trigger)
  }

  return {
    id: `thought_${anima.id}_${context.tick}`,
    animaId: anima.id,
    content,
    emotion: anima.emotion,
    trigger,
    timestamp: Date.now(),
    isLLMGenerated,
  }
}

// ============================================================================
// THOUGHT CACHE (per non rigenerare troppo spesso)
// ============================================================================

const thoughtCache = new Map<string, AnimaThought>()
const MAX_CACHE_SIZE = 100

export function getCachedThought(animaId: string): AnimaThought | undefined {
  return thoughtCache.get(animaId)
}

export function cacheThought(thought: AnimaThought): void {
  thoughtCache.set(thought.animaId, thought)

  // Pulizia cache
  if (thoughtCache.size > MAX_CACHE_SIZE) {
    const oldest = Array.from(thoughtCache.entries())
      .sort((a, b) => a[1].timestamp - b[1].timestamp)
      .slice(0, 20)
    oldest.forEach(([key]) => thoughtCache.delete(key))
  }
}

export function getRecentThoughts(limit: number = 10): AnimaThought[] {
  return Array.from(thoughtCache.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit)
}
