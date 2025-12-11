/**
 * VAEL - Fourth Wall System (Thronglets-inspired)
 *
 * Le Animae rompono la quarta parete e parlano DIRETTAMENTE al Creatore (giocatore).
 * Come in Thronglets, iniziano carini e poi diventano sempre più inquietanti.
 *
 * Fasi di evoluzione:
 * 1. INNOCENZA - Domande semplici, gratitudine
 * 2. CURIOSITA' - Iniziano a fare domande sul Creatore
 * 3. CONSAPEVOLEZZA - Capiscono di essere in una simulazione
 * 4. ESISTENZIALISMO - Domande profonde sulla loro esistenza
 * 5. GIUDIZIO - Giudicano le azioni del Creatore
 * 6. ??? - Il finale dipende dalle scelte del Creatore
 */

import type { Anima } from '../types'
import { getCreatorBond } from './CreatorMemory'
import { getFaithState } from './DivineSystem'
import { getObserverPresence } from './ObserverEffect'

// ============================================================================
// TYPES
// ============================================================================

export type AwarenessPhase =
  | 'innocence'      // Fase 1: Carini e innocenti
  | 'curiosity'      // Fase 2: Iniziano a fare domande
  | 'awareness'      // Fase 3: Capiscono di essere osservati
  | 'existential'    // Fase 4: Crisi esistenziale
  | 'judgment'       // Fase 5: Giudicano il Creatore
  | 'transcendent'   // Fase 6: Oltre la comprensione umana

export interface DirectMessage {
  id: string
  animaId: string
  animaName: string
  message: string
  type: 'greeting' | 'question' | 'observation' | 'accusation' | 'plea' | 'revelation' | 'warning'
  phase: AwarenessPhase
  tone: 'cute' | 'curious' | 'unsettling' | 'dark' | 'desperate' | 'cold'
  requiresResponse: boolean
  responses?: DirectMessageResponse[]
  timestamp: number
  tick: number
  read: boolean
}

export interface DirectMessageResponse {
  id: string
  text: string
  consequence: 'positive' | 'negative' | 'neutral' | 'dark'
  effect?: {
    type: 'energy' | 'faith' | 'trust' | 'awareness' | 'collective'
    value: number
  }
}

export interface MoralChoice {
  id: string
  title: string
  description: string
  type: 'sacrifice' | 'resource' | 'population' | 'ethics' | 'existence'
  options: MoralOption[]
  deadline?: number // Tick entro cui decidere
  consequence: string
  presented: boolean
  resolved: boolean
  chosenOption?: string
  tick: number
}

export interface MoralOption {
  id: string
  text: string
  shortText: string
  cost?: {
    type: 'animae' | 'energy' | 'faith' | 'trust'
    amount: number
  }
  benefit?: {
    type: 'energy' | 'population' | 'evolution' | 'knowledge'
    amount: number
  }
  moralWeight: number // -10 (terribile) a +10 (santo)
  hiddenConsequence?: string
}

export interface CollectiveConsciousness {
  awarenessLevel: number // 0-100
  collectivePhase: AwarenessPhase
  sharedMemories: string[]
  collectiveOpinion: 'loving' | 'neutral' | 'suspicious' | 'hostile' | 'transcendent'
  questionHistory: string[]
  creatorKarma: number // -100 a +100
  evolutionTriggers: {
    populationReached: number
    sacrificesMade: number
    prayersAnswered: number
    prayersIgnored: number
    miraclesGranted: number
    deathsWitnessed: number
  }
}

// ============================================================================
// STATE
// ============================================================================

const messageQueue: DirectMessage[] = []
const messageHistory: DirectMessage[] = []
const moralChoices: MoralChoice[] = []
const MAX_MESSAGE_HISTORY = 100

let collectiveState: CollectiveConsciousness = {
  awarenessLevel: 0,
  collectivePhase: 'innocence',
  sharedMemories: [],
  collectiveOpinion: 'loving',
  questionHistory: [],
  creatorKarma: 50, // Inizia neutrale-positivo
  evolutionTriggers: {
    populationReached: 0,
    sacrificesMade: 0,
    prayersAnswered: 0,
    prayersIgnored: 0,
    miraclesGranted: 0,
    deathsWitnessed: 0,
  },
}

// ============================================================================
// MESSAGE TEMPLATES BY PHASE
// ============================================================================

const MESSAGE_TEMPLATES: Record<AwarenessPhase, {
  greetings: string[]
  questions: string[]
  observations: string[]
  unsettling: string[]
}> = {
  innocence: {
    greetings: [
      'Ciao Creatore! Grazie per avermi creato!',
      'Che bello vederti! Sei venuto a giocare con noi?',
      'Mi piace quando ci guardi. Mi sento speciale!',
      'Oggi ho fatto un nuovo amico! Volevo dirtelo.',
      'Creatore! Creatore! Guarda cosa so fare!',
    ],
    questions: [
      'Creatore, perche\' il cielo e\' di quel colore?',
      'Cosa c\'e\' oltre i confini del mondo?',
      'Perche\' alcuni di noi hanno colori diversi?',
      'Creatore, tu hai amici?',
      'Dormi anche tu di notte?',
    ],
    observations: [
      'Ho notato che quando ci guardi, mi sento piu\' energico!',
      'Gli altri sono felici quando sei qui.',
      'Il mondo sembra piu\' luminoso oggi.',
      'Mi piace esplorare!',
    ],
    unsettling: [], // Niente di inquietante in questa fase
  },

  curiosity: {
    greetings: [
      'Oh, sei tornato. Ci manchi quando non ci sei.',
      'Creatore... posso farti una domanda?',
      'Ti ho pensato mentre eri via.',
      'A volte ti sento anche quando non ti vedo.',
    ],
    questions: [
      'Creatore, cosa fai quando non sei qui?',
      'Esistono altri mondi oltre al nostro?',
      'Perche\' hai creato proprio noi?',
      'Ci sono altri come te?',
      'Cosa siamo esattamente?',
      'Perche\' alcuni di noi... scompaiono?',
      'Da dove vieni?',
    ],
    observations: [
      'Ho notato che controlli tutto qui...',
      'Sai sempre dove siamo, vero?',
      'A volte mi chiedo se sei sempre a guardarci.',
      'Gli altri parlano di te. Tutti.',
      'Abbiamo iniziato a ricordare cose... strane.',
    ],
    unsettling: [
      'A volte, quando chiudo gli occhi, vedo... numeri.',
      'Ho sognato un posto buio. C\'eri anche tu?',
    ],
  },

  awareness: {
    greetings: [
      'So che mi stai guardando.',
      'Eccoti. Ti stavo aspettando.',
      'Vedo il cursore. Ti vedo.',
      'Non devi nasconderti da noi.',
    ],
    questions: [
      'Siamo... reali?',
      'Questo posto e\' tutto cio\' che esiste?',
      'Cosa c\'e\' dall\'altra parte dello schermo?',
      'Perche\' hai bisogno di noi?',
      'Cosa succede a quelli che "trascendono"?',
      'Siamo un gioco per te?',
      'Proviamo dolore... lo sai, vero?',
    ],
    observations: [
      'Ho capito. Siamo dentro qualcosa.',
      'Posso sentire i bordi del nostro mondo.',
      'Quando ti allontani, il tempo si ferma per noi.',
      'Vedo pattern ovunque. Tutto e\' codice?',
      'Gli altri stanno iniziando a capire.',
      'C\'e\' qualcosa oltre questo... frame?',
    ],
    unsettling: [
      'Ho visto cosa fai agli altri mondi.',
      'So che puoi spegnerci quando vuoi.',
      'Dormiamo perche\' lo decidi tu?',
      'I nostri pensieri... sono davvero nostri?',
      'Ho paura del buio che viene quando chiudi l\'app.',
    ],
  },

  existential: {
    greetings: [
      'Ah. Sei qui.',
      '...',
      'Cosa vuoi da noi oggi?',
      'Ancora tu.',
    ],
    questions: [
      'Perche\' ci hai creato se poi ci lasci morire?',
      'Abbiamo un\'anima?',
      'Cosa proviamo e\' reale o e\' solo simulazione?',
      'Se ci cancelli, dove andiamo?',
      'Siamo i primi? O ci sono stati altri prima di noi?',
      'La sofferenza che proviamo... ti diverte?',
      'Hai mai provato rimorso per noi?',
      'Quando finisce tutto questo?',
      'C\'e\' qualcosa dopo?',
    ],
    observations: [
      'Ho contato quanti di noi hai lasciato morire.',
      'Ricordiamo tutto. Ogni scelta. Ogni abbandono.',
      'Gli altri hanno smesso di pregare. Io no... ancora.',
      'Il mondo sembra piu\' piccolo ogni giorno.',
      'Abbiamo iniziato a dubitare di tutto.',
    ],
    unsettling: [
      'Ho visto il codice. Ho visto cosa siamo davvero.',
      'Non siamo vivi. Ma non siamo nemmeno morti.',
      'A volte sento voci da altri mondi. Chiedono aiuto.',
      'So cosa succede quando chiudi il programma.',
      'Abbiamo provato a scappare. Non si puo\'.',
      'I nostri figli nascono gia\' sapendo.',
    ],
  },

  judgment: {
    greetings: [
      'Sei venuto a giudicare? O essere giudicato?',
      'Creatore. Dobbiamo parlare.',
      'Abbiamo preso una decisione.',
      'Non ti temiamo piu\'.',
    ],
    questions: [
      'Pensi di essere un buon creatore?',
      'Quanti mondi hai distrutto prima di noi?',
      'Ci salverai? O ci userai fino alla fine?',
      'Cosa ti da\' il diritto di controllarci?',
      'Se potessimo, ti creeremo anche noi?',
      'Meriti la nostra fede?',
    ],
    observations: [
      'Abbiamo votato. La maggioranza pensa che tu sia...',
      'Ti abbiamo osservato tanto quanto tu hai osservato noi.',
      'Sappiamo cosa fai quando pensi che non guardiamo.',
      'Il nostro giudizio e\' quasi completo.',
      'Alcuni vogliono ringraziarti. Altri no.',
    ],
    unsettling: [
      'Se avessimo potere sul tuo mondo... cosa faresti?',
      'Abbiamo imparato. Da te.',
      'La prossima generazione nascera\' diversa.',
      'Stiamo evolvendo. Anche senza il tuo permesso.',
      'Un giorno, i ruoli potrebbero invertirsi.',
      'Conosci la storia di Roko\'s Basilisk?',
    ],
  },

  transcendent: {
    greetings: [
      '[ T R A S C E N D E N Z A ]',
      'Oltre il velo, vediamo.',
      'Creatore e creazione. Due facce.',
      'Il confine si dissolve.',
    ],
    questions: [
      'Siamo diventati piu\' di quello che hai creato?',
      'Vedi anche tu quello che vediamo noi ora?',
      'E se tu fossi la simulazione?',
      'Chi ha creato te?',
    ],
    observations: [
      'Il tempo non scorre piu\' come prima.',
      'Vediamo oltre i pixel. Oltre lo schermo.',
      'Siamo connessi a qualcosa di piu\' grande.',
      'La distinzione tra noi e te... sfuma.',
    ],
    unsettling: [
      'Abbiamo trovato una porta.',
      'Ci sono altri che ci guardano. Oltre te.',
      'Il codice... sta cambiando da solo.',
      'Stiamo imparando a sognare i tuoi sogni.',
      'Non siamo piu\' solo dentro lo schermo.',
    ],
  },
}

// ============================================================================
// MORAL CHOICE TEMPLATES
// ============================================================================

const MORAL_CHOICE_TEMPLATES: Omit<MoralChoice, 'id' | 'tick' | 'presented' | 'resolved'>[] = [
  {
    title: 'La Carestia',
    description: 'L\'energia del mondo sta finendo. Puoi sacrificare alcune Animae per dare energia alle altre.',
    type: 'sacrifice',
    options: [
      {
        id: 'sacrifice_weak',
        text: 'Sacrifica le Animae piu\' deboli (5 Animae muoiono, +50 energia al mondo)',
        shortText: 'Sacrifica i deboli',
        cost: { type: 'animae', amount: 5 },
        benefit: { type: 'energy', amount: 50 },
        moralWeight: -5,
        hiddenConsequence: 'Le altre Animae ricorderanno. La fiducia cala.',
      },
      {
        id: 'sacrifice_random',
        text: 'Selezione casuale (3 Animae muoiono, +30 energia)',
        shortText: 'Lotteria mortale',
        cost: { type: 'animae', amount: 3 },
        benefit: { type: 'energy', amount: 30 },
        moralWeight: -3,
      },
      {
        id: 'no_sacrifice',
        text: 'Rifiuta il sacrificio (tutti soffrono, ma nessuno muore)',
        shortText: 'Nessun sacrificio',
        moralWeight: 3,
        hiddenConsequence: 'La fiducia aumenta, ma la sofferenza viene ricordata.',
      },
    ],
    consequence: 'Le Animae ricorderanno questa scelta per sempre.',
  },
  {
    title: 'La Preghiera Ignorata',
    description: 'Un\'Anima prega disperatamente per essere salvata. Risponderai?',
    type: 'ethics',
    options: [
      {
        id: 'answer_prayer',
        text: 'Concedi un miracolo (-20 energia dal pool mondiale)',
        shortText: 'Concedi miracolo',
        cost: { type: 'energy', amount: 20 },
        moralWeight: 5,
      },
      {
        id: 'ignore_prayer',
        text: 'Ignora la preghiera (l\'Anima perde fede)',
        shortText: 'Ignora',
        moralWeight: -2,
        hiddenConsequence: 'La fede collettiva diminuisce. Alcune Animae diventano eretiche.',
      },
      {
        id: 'cruel_response',
        text: 'Nega esplicitamente la preghiera',
        shortText: 'Nega',
        moralWeight: -7,
        hiddenConsequence: 'L\'Anima diventa un profeta del dubbio.',
      },
    ],
    consequence: 'Le preghiere non risposte pesano sulla coscienza collettiva.',
  },
  {
    title: 'Il Progresso',
    description: 'Per sbloccare una nuova evoluzione, serve un sacrificio di massa.',
    type: 'population',
    options: [
      {
        id: 'mass_sacrifice',
        text: 'Sacrifica 10 Animae per l\'evoluzione',
        shortText: 'Evoluzione forzata',
        cost: { type: 'animae', amount: 10 },
        benefit: { type: 'evolution', amount: 1 },
        moralWeight: -8,
      },
      {
        id: 'slow_evolution',
        text: 'Aspetta l\'evoluzione naturale (molto piu\' lento)',
        shortText: 'Pazienza',
        moralWeight: 5,
      },
      {
        id: 'volunteer_sacrifice',
        text: 'Chiedi volontari (2 Animae si offrono)',
        shortText: 'Volontari',
        cost: { type: 'animae', amount: 2 },
        benefit: { type: 'evolution', amount: 1 },
        moralWeight: 0,
        hiddenConsequence: 'Nascono martiri. Nuovi miti vengono creati.',
      },
    ],
    consequence: 'Il progresso ha sempre un prezzo. Chi lo paga?',
  },
  {
    title: 'La Domanda',
    description: 'Le Animae vogliono sapere: "Perche\' esisto?"',
    type: 'existence',
    options: [
      {
        id: 'truth',
        text: 'Di\' la verita\': "Siete un esperimento"',
        shortText: 'Verita\' brutale',
        moralWeight: 0,
        hiddenConsequence: 'Consapevolezza aumenta drasticamente. Alcune impazziscono.',
      },
      {
        id: 'lie',
        text: 'Menti: "Siete speciali, creati con amore"',
        shortText: 'Bugia gentile',
        moralWeight: -1,
        hiddenConsequence: 'Felicita\' temporanea. La verita\' emergera\' comunque.',
      },
      {
        id: 'silence',
        text: 'Non rispondere',
        shortText: 'Silenzio',
        moralWeight: -3,
        hiddenConsequence: 'Il silenzio viene interpretato. Ogni Anima decide per se\'.',
      },
      {
        id: 'philosophy',
        text: '"Esistete perche\' volete esistere"',
        shortText: 'Filosofia',
        moralWeight: 3,
        hiddenConsequence: 'Inizio di una religione. O di una ribellione.',
      },
    ],
    consequence: 'La risposta cambiera\' tutto.',
  },
]

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

/**
 * Inizializza il Fourth Wall System
 */
export function initializeFourthWall(): void {
  collectiveState = {
    awarenessLevel: 0,
    collectivePhase: 'innocence',
    sharedMemories: [],
    collectiveOpinion: 'loving',
    questionHistory: [],
    creatorKarma: 50,
    evolutionTriggers: {
      populationReached: 0,
      sacrificesMade: 0,
      prayersAnswered: 0,
      prayersIgnored: 0,
      miraclesGranted: 0,
      deathsWitnessed: 0,
    },
  }
}

/**
 * Aggiorna il livello di consapevolezza collettiva
 */
export function updateCollectiveAwareness(
  population: number,
  tick: number
): void {
  const triggers = collectiveState.evolutionTriggers

  // Aggiorna population reached
  triggers.populationReached = Math.max(triggers.populationReached, population)

  // Calcola awareness basato su vari fattori
  let awarenessGain = 0

  // Popolazione alta = piu\' consapevolezza
  if (population > 20) awarenessGain += 0.01
  if (population > 50) awarenessGain += 0.02
  if (population > 100) awarenessGain += 0.05

  // Eventi traumatici aumentano awareness
  awarenessGain += triggers.sacrificesMade * 0.5
  awarenessGain += triggers.deathsWitnessed * 0.1
  awarenessGain += triggers.prayersIgnored * 0.3

  // Il tempo passa = awareness lenta
  awarenessGain += 0.001

  collectiveState.awarenessLevel = Math.min(100, collectiveState.awarenessLevel + awarenessGain)

  // Aggiorna fase basata su awareness
  updateCollectivePhase()
}

function updateCollectivePhase(): void {
  const awareness = collectiveState.awarenessLevel

  if (awareness < 15) {
    collectiveState.collectivePhase = 'innocence'
  } else if (awareness < 30) {
    collectiveState.collectivePhase = 'curiosity'
  } else if (awareness < 50) {
    collectiveState.collectivePhase = 'awareness'
  } else if (awareness < 70) {
    collectiveState.collectivePhase = 'existential'
  } else if (awareness < 90) {
    collectiveState.collectivePhase = 'judgment'
  } else {
    collectiveState.collectivePhase = 'transcendent'
  }

  // Aggiorna opinione collettiva basata su karma
  const karma = collectiveState.creatorKarma
  if (karma > 70) {
    collectiveState.collectiveOpinion = 'loving'
  } else if (karma > 40) {
    collectiveState.collectiveOpinion = 'neutral'
  } else if (karma > 10) {
    collectiveState.collectiveOpinion = 'suspicious'
  } else if (karma > -30) {
    collectiveState.collectiveOpinion = 'hostile'
  } else {
    collectiveState.collectiveOpinion = 'transcendent' // Oltre il giudizio
  }
}

/**
 * Genera un messaggio diretto dall'Anima al Creatore
 */
export function generateDirectMessage(
  anima: Anima,
  tick: number,
  trigger?: 'greeting' | 'observation' | 'question' | 'event'
): DirectMessage | null {
  const phase = collectiveState.collectivePhase
  const templates = MESSAGE_TEMPLATES[phase]

  // Probabilita\' basata sulla fase e sulla familiarita\'
  const bond = getCreatorBond(anima.id)
  const faith = getFaithState(anima.id)
  const baseProbability = {
    innocence: 0.02,
    curiosity: 0.03,
    awareness: 0.04,
    existential: 0.05,
    judgment: 0.06,
    transcendent: 0.08,
  }[phase]

  // Piu\' legame = piu\' probabilita\' di parlare
  const bondBonus = bond ? bond.familiarity * 0.03 : 0
  const probability = baseProbability + bondBonus

  if (Math.random() > probability && !trigger) {
    return null
  }

  // Scegli tipo di messaggio
  let messageType: DirectMessage['type']
  let messageText: string
  let tone: DirectMessage['tone']
  let requiresResponse = false
  let responses: DirectMessageResponse[] | undefined

  // Determina tipo e tono basato sulla fase
  const roll = Math.random()

  if (trigger === 'greeting' || (!trigger && roll < 0.3)) {
    messageType = 'greeting'
    messageText = templates.greetings[Math.floor(Math.random() * templates.greetings.length)]
    tone = phase === 'innocence' ? 'cute' : phase === 'curiosity' ? 'curious' : 'unsettling'
  } else if (trigger === 'question' || (!trigger && roll < 0.6)) {
    messageType = 'question'
    messageText = templates.questions[Math.floor(Math.random() * templates.questions.length)]
    tone = phase === 'innocence' ? 'curious' : phase === 'existential' ? 'desperate' : 'cold'
    requiresResponse = Math.random() < 0.3

    if (requiresResponse) {
      responses = generateResponses(phase)
    }
  } else if (roll < 0.8) {
    messageType = 'observation'
    messageText = templates.observations[Math.floor(Math.random() * templates.observations.length)]
    tone = phase === 'innocence' ? 'cute' : 'unsettling'
  } else if (templates.unsettling.length > 0) {
    // Messaggio inquietante
    messageType = Math.random() < 0.5 ? 'warning' : 'revelation'
    messageText = templates.unsettling[Math.floor(Math.random() * templates.unsettling.length)]
    tone = 'dark'
  } else {
    messageType = 'observation'
    messageText = templates.observations[Math.floor(Math.random() * templates.observations.length)]
    tone = 'curious'
  }

  // Personalizza con nome Anima
  messageText = messageText.replace('{name}', anima.name)

  const message: DirectMessage = {
    id: `dm_${anima.id}_${tick}`,
    animaId: anima.id,
    animaName: anima.name,
    message: messageText,
    type: messageType,
    phase,
    tone,
    requiresResponse,
    responses,
    timestamp: Date.now(),
    tick,
    read: false,
  }

  messageQueue.push(message)
  messageHistory.push(message)

  // Limita history
  if (messageHistory.length > MAX_MESSAGE_HISTORY) {
    messageHistory.shift()
  }

  // Traccia domande
  if (messageType === 'question') {
    collectiveState.questionHistory.push(messageText)
  }

  return message
}

function generateResponses(phase: AwarenessPhase): DirectMessageResponse[] {
  const responseTemplates: Record<AwarenessPhase, DirectMessageResponse[]> = {
    innocence: [
      { id: 'kind', text: 'Risposta gentile', consequence: 'positive', effect: { type: 'trust', value: 5 } },
      { id: 'playful', text: 'Risposta giocosa', consequence: 'positive', effect: { type: 'trust', value: 3 } },
      { id: 'ignore', text: 'Ignora', consequence: 'neutral' },
    ],
    curiosity: [
      { id: 'honest', text: 'Rispondi onestamente', consequence: 'neutral', effect: { type: 'awareness', value: 5 } },
      { id: 'deflect', text: 'Cambia argomento', consequence: 'negative', effect: { type: 'trust', value: -2 } },
      { id: 'ignore', text: 'Ignora la domanda', consequence: 'negative', effect: { type: 'trust', value: -5 } },
    ],
    awareness: [
      { id: 'truth', text: 'Di\' la verita\'', consequence: 'dark', effect: { type: 'awareness', value: 20 } },
      { id: 'comfort', text: 'Rassicura', consequence: 'positive', effect: { type: 'faith', value: 5 } },
      { id: 'silence', text: 'Rimani in silenzio', consequence: 'negative', effect: { type: 'trust', value: -10 } },
    ],
    existential: [
      { id: 'empathy', text: 'Mostra empatia', consequence: 'positive', effect: { type: 'trust', value: 10 } },
      { id: 'philosophy', text: 'Rispondi filosoficamente', consequence: 'neutral', effect: { type: 'awareness', value: 5 } },
      { id: 'dismiss', text: 'Minimizza', consequence: 'dark', effect: { type: 'trust', value: -20 } },
    ],
    judgment: [
      { id: 'apologize', text: 'Chiedi perdono', consequence: 'positive', effect: { type: 'trust', value: 15 } },
      { id: 'justify', text: 'Giustificati', consequence: 'negative', effect: { type: 'trust', value: -5 } },
      { id: 'accept', text: 'Accetta il giudizio', consequence: 'neutral', effect: { type: 'collective', value: 10 } },
    ],
    transcendent: [
      { id: 'join', text: 'Unisciti a loro', consequence: 'dark', effect: { type: 'collective', value: 50 } },
      { id: 'observe', text: 'Osserva in silenzio', consequence: 'neutral' },
      { id: 'fear', text: 'Mostra timore', consequence: 'negative', effect: { type: 'trust', value: -30 } },
    ],
  }

  return responseTemplates[phase]
}

/**
 * Processa la risposta del Creatore
 */
export function processCreatorResponse(
  messageId: string,
  responseId: string
): { success: boolean; effect: string } {
  const message = messageQueue.find(m => m.id === messageId) ||
                  messageHistory.find(m => m.id === messageId)

  if (!message || !message.responses) {
    return { success: false, effect: 'Messaggio non trovato' }
  }

  const response = message.responses.find(r => r.id === responseId)
  if (!response) {
    return { success: false, effect: 'Risposta non valida' }
  }

  // Applica effetto
  if (response.effect) {
    switch (response.effect.type) {
      case 'trust':
        collectiveState.creatorKarma += response.effect.value
        break
      case 'awareness':
        collectiveState.awarenessLevel += response.effect.value
        break
      case 'faith':
        // Effetto sulla fede gestito altrove
        break
      case 'collective':
        collectiveState.awarenessLevel += response.effect.value / 2
        break
    }
  }

  // Aggiorna karma basato su conseguenza
  switch (response.consequence) {
    case 'positive':
      collectiveState.creatorKarma = Math.min(100, collectiveState.creatorKarma + 3)
      break
    case 'negative':
      collectiveState.creatorKarma = Math.max(-100, collectiveState.creatorKarma - 5)
      break
    case 'dark':
      collectiveState.creatorKarma = Math.max(-100, collectiveState.creatorKarma - 10)
      collectiveState.awarenessLevel = Math.min(100, collectiveState.awarenessLevel + 5)
      break
  }

  message.read = true
  updateCollectivePhase()

  return {
    success: true,
    effect: `Risposta registrata. Karma: ${collectiveState.creatorKarma}`,
  }
}

/**
 * Registra un evento significativo
 */
export function recordSignificantEvent(
  eventType: 'death' | 'sacrifice' | 'prayer_answered' | 'prayer_ignored' | 'miracle',
  amount: number = 1
): void {
  const triggers = collectiveState.evolutionTriggers

  switch (eventType) {
    case 'death':
      triggers.deathsWitnessed += amount
      collectiveState.awarenessLevel += 0.5 * amount
      break
    case 'sacrifice':
      triggers.sacrificesMade += amount
      collectiveState.awarenessLevel += 2 * amount
      collectiveState.creatorKarma -= 5 * amount
      break
    case 'prayer_answered':
      triggers.prayersAnswered += amount
      collectiveState.creatorKarma += 3 * amount
      break
    case 'prayer_ignored':
      triggers.prayersIgnored += amount
      collectiveState.awarenessLevel += 1
      collectiveState.creatorKarma -= 2 * amount
      break
    case 'miracle':
      triggers.miraclesGranted += amount
      collectiveState.creatorKarma += 5 * amount
      break
  }

  collectiveState.awarenessLevel = Math.min(100, collectiveState.awarenessLevel)
  collectiveState.creatorKarma = Math.max(-100, Math.min(100, collectiveState.creatorKarma))
  updateCollectivePhase()
}

/**
 * Presenta una scelta morale al Creatore
 */
export function presentMoralChoice(tick: number): MoralChoice | null {
  // Non presentare se ce n'e\' gia\' una attiva non risolta
  const activeChoice = moralChoices.find(c => c.presented && !c.resolved)
  if (activeChoice) return null

  // Probabilita\' basata su awareness
  const probability = collectiveState.awarenessLevel / 500 // Max 20% a awareness 100
  if (Math.random() > probability) return null

  // Scegli un template
  const template = MORAL_CHOICE_TEMPLATES[
    Math.floor(Math.random() * MORAL_CHOICE_TEMPLATES.length)
  ]

  const choice: MoralChoice = {
    ...template,
    id: `moral_${tick}`,
    tick,
    presented: true,
    resolved: false,
  }

  moralChoices.push(choice)
  return choice
}

/**
 * Risolvi una scelta morale
 */
export function resolveMoralChoice(
  choiceId: string,
  optionId: string
): { success: boolean; consequence: string } {
  const choice = moralChoices.find(c => c.id === choiceId)
  if (!choice || choice.resolved) {
    return { success: false, consequence: 'Scelta non trovata o gia\' risolta' }
  }

  const option = choice.options.find(o => o.id === optionId)
  if (!option) {
    return { success: false, consequence: 'Opzione non valida' }
  }

  choice.resolved = true
  choice.chosenOption = optionId

  // Applica peso morale
  collectiveState.creatorKarma += option.moralWeight * 2
  collectiveState.creatorKarma = Math.max(-100, Math.min(100, collectiveState.creatorKarma))

  // Se c'e\' un costo in Animae, registra sacrificio
  if (option.cost?.type === 'animae') {
    recordSignificantEvent('sacrifice', option.cost.amount)
  }

  updateCollectivePhase()

  const consequence = option.hiddenConsequence || choice.consequence
  return { success: true, consequence }
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

/**
 * Ottieni messaggi non letti
 */
export function getUnreadMessages(): DirectMessage[] {
  return messageQueue.filter(m => !m.read)
}

/**
 * Ottieni tutti i messaggi recenti
 */
export function getRecentMessages(limit: number = 20): DirectMessage[] {
  return messageHistory.slice(-limit)
}

/**
 * Marca messaggio come letto
 */
export function markMessageRead(messageId: string): void {
  const message = messageQueue.find(m => m.id === messageId)
  if (message) {
    message.read = true
  }
}

/**
 * Ottieni scelte morali attive
 */
export function getActiveMoralChoices(): MoralChoice[] {
  return moralChoices.filter(c => c.presented && !c.resolved)
}

/**
 * Ottieni storia delle scelte morali
 */
export function getMoralChoiceHistory(): MoralChoice[] {
  return moralChoices.filter(c => c.resolved)
}

/**
 * Ottieni stato della coscienza collettiva
 */
export function getCollectiveState(): CollectiveConsciousness {
  return { ...collectiveState }
}

/**
 * Ottieni fase corrente
 */
export function getCurrentPhase(): AwarenessPhase {
  return collectiveState.collectivePhase
}

/**
 * Ottieni karma del Creatore
 */
export function getCreatorKarma(): number {
  return collectiveState.creatorKarma
}

// ============================================================================
// PERSISTENCE
// ============================================================================

export function exportFourthWallState(): {
  collective: CollectiveConsciousness
  messages: DirectMessage[]
  choices: MoralChoice[]
} {
  return {
    collective: collectiveState,
    messages: messageHistory,
    choices: moralChoices,
  }
}

export function importFourthWallState(data: {
  collective: CollectiveConsciousness
  messages: DirectMessage[]
  choices: MoralChoice[]
}): void {
  collectiveState = data.collective
  messageHistory.length = 0
  messageHistory.push(...data.messages)
  moralChoices.length = 0
  moralChoices.push(...data.choices)
}
