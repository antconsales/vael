/**
 * VAEL - Chat Store
 *
 * Store in memoria per messaggi chat, boost e comandi.
 * In produzione potrebbe essere sostituito con Redis o DB.
 *
 * Il sistema di boost:
 * - Ogni donazione/sub/bits aggiunge "energia cosmica"
 * - L'energia cosmica decay nel tempo
 * - Viene usata per aumentare risorse del mondo
 */

// ============================================================================
// TYPES
// ============================================================================

export interface ChatMessage {
  id: string
  platform: 'twitch' | 'youtube' | 'tiktok' | 'system'
  username: string
  message: string
  timestamp: number
  isCommand: boolean
  commandResult?: string
}

export interface BoostEvent {
  id: string
  platform: 'twitch' | 'youtube' | 'tiktok'
  username: string
  type: 'donation' | 'subscription' | 'bits' | 'superchat' | 'gift'
  amount: number
  message?: string
  timestamp: number
  energyAdded: number
}

export interface CommandRequest {
  platform: 'twitch' | 'youtube' | 'tiktok'
  username: string
  userId?: string
  message: string
  isSubscriber?: boolean
  isModerator?: boolean
  isDonator?: boolean
}

export interface CommandResult {
  success: boolean
  message: string
  action?: string
  data?: Record<string, unknown>
}

// ============================================================================
// BOOST CONVERSION RATES
// ============================================================================

const BOOST_RATES = {
  // Quanto "energia cosmica" per unita di valuta
  donation: 1, // 1 EUR/USD = 1 energia
  subscription: 5, // 1 sub = 5 energia
  bits: 0.01, // 100 bits = 1 energia
  superchat: 1, // 1 EUR/USD = 1 energia
  gift: 3, // 1 gift sub = 3 energia
}

// Decay: dopo quanto tempo (ms) l'energia decade del 50%
const BOOST_HALF_LIFE_MS = 60 * 60 * 1000 // 1 ora

// ============================================================================
// STORE CLASS
// ============================================================================

class ChatStore {
  private messages: ChatMessage[] = []
  private boosts: BoostEvent[] = []
  private totalBoostEnergy: number = 0
  private lastBoostUpdate: number = Date.now()

  // Max items to keep
  private readonly MAX_MESSAGES = 100
  private readonly MAX_BOOSTS = 50

  constructor() {
    // Decay loop
    setInterval(() => this.decayBoost(), 60000) // Ogni minuto
  }

  // -------------------------------------------------------------------------
  // MESSAGES
  // -------------------------------------------------------------------------

  addMessage(params: {
    platform: ChatMessage['platform']
    username: string
    message: string
    isCommand: boolean
    commandResult?: string
  }) {
    const message: ChatMessage = {
      id: this.generateId(),
      timestamp: Date.now(),
      ...params,
    }

    this.messages.unshift(message)

    // Trim old messages
    if (this.messages.length > this.MAX_MESSAGES) {
      this.messages = this.messages.slice(0, this.MAX_MESSAGES)
    }

    return message
  }

  getMessages(limit: number = 20, since: number = 0): ChatMessage[] {
    return this.messages
      .filter(m => m.timestamp > since)
      .slice(0, limit)
  }

  // -------------------------------------------------------------------------
  // BOOSTS
  // -------------------------------------------------------------------------

  addBoost(params: {
    platform: BoostEvent['platform']
    username: string
    type: BoostEvent['type']
    amount: number
    message?: string
  }): BoostEvent {
    const rate = BOOST_RATES[params.type] || 1
    const energyAdded = Math.round(params.amount * rate)

    const boost: BoostEvent = {
      id: this.generateId(),
      timestamp: Date.now(),
      energyAdded,
      ...params,
    }

    this.boosts.unshift(boost)
    this.totalBoostEnergy += energyAdded

    // Trim old boosts
    if (this.boosts.length > this.MAX_BOOSTS) {
      this.boosts = this.boosts.slice(0, this.MAX_BOOSTS)
    }

    // Add system message
    this.addMessage({
      platform: 'system',
      username: 'VAEL',
      message: `${params.username} ha donato energia cosmica! +${energyAdded}`,
      isCommand: false,
    })

    return boost
  }

  getBoosts(limit: number = 10): BoostEvent[] {
    return this.boosts.slice(0, limit)
  }

  getTotalBoost(): number {
    return Math.round(this.totalBoostEnergy)
  }

  // Consumare boost per azioni mondo (chiamato dalla simulazione)
  consumeBoost(amount: number): number {
    const consumed = Math.min(amount, this.totalBoostEnergy)
    this.totalBoostEnergy -= consumed
    return consumed
  }

  private decayBoost() {
    const now = Date.now()
    const elapsed = now - this.lastBoostUpdate
    const decayFactor = Math.pow(0.5, elapsed / BOOST_HALF_LIFE_MS)

    this.totalBoostEnergy *= decayFactor
    this.lastBoostUpdate = now

    // Remove tiny amounts
    if (this.totalBoostEnergy < 0.1) {
      this.totalBoostEnergy = 0
    }
  }

  // -------------------------------------------------------------------------
  // HELPERS
  // -------------------------------------------------------------------------

  private generateId(): string {
    return Math.random().toString(36).substr(2, 9)
  }
}

// Singleton instance
export const chatStore = new ChatStore()

// ============================================================================
// COMMAND PROCESSING
// ============================================================================

export async function processCommand(request: CommandRequest): Promise<CommandResult> {
  const { platform, username, message, isSubscriber, isModerator } = request

  // Parse command
  const parts = message.slice(1).trim().split(/\s+/)
  const command = parts[0].toLowerCase()
  const args = parts.slice(1)

  // Store the command message
  const storedMessage = chatStore.addMessage({
    platform,
    username,
    message,
    isCommand: true,
  })

  let result: CommandResult

  switch (command) {
    case 'help':
      result = handleHelp()
      break

    case 'stats':
      result = await handleStats()
      break

    case 'spawn':
      result = await handleSpawn(username, args, isSubscriber || false, isModerator || false)
      break

    case 'energy':
      result = await handleEnergy(username, args)
      break

    case 'observe':
      result = await handleObserve(args)
      break

    default:
      result = {
        success: false,
        message: `Comando sconosciuto: !${command}. Usa !help per la lista comandi.`,
      }
  }

  // Update stored message with result
  storedMessage.commandResult = result.message

  return result
}

// ============================================================================
// COMMAND HANDLERS
// ============================================================================

function handleHelp(): CommandResult {
  return {
    success: true,
    message: 'Comandi: !stats, !spawn (sub), !energy [zona], !observe [nome]',
    action: 'help',
  }
}

async function handleStats(): Promise<CommandResult> {
  try {
    // Fetch from API
    const response = await fetch('http://localhost:3000/api/world')
    const data = await response.json()

    if (data.success && data.data?.stats) {
      const s = data.data.stats
      return {
        success: true,
        message: `Era: ${s.eraName} | Pop: ${s.population} | Gen: ${s.maxGeneration} | Energia: ${Math.round(s.averageEnergy)}%`,
        action: 'stats',
        data: s,
      }
    }

    return {
      success: false,
      message: 'Impossibile recuperare statistiche',
    }
  } catch {
    return {
      success: false,
      message: 'Errore connessione al mondo',
    }
  }
}

async function handleSpawn(
  username: string,
  args: string[],
  isSubscriber: boolean,
  isModerator: boolean
): Promise<CommandResult> {
  // Only subscribers, donators, or mods can spawn
  if (!isSubscriber && !isModerator) {
    return {
      success: false,
      message: 'Solo subscriber e donatori possono fare spawn!',
    }
  }

  try {
    const response = await fetch('http://localhost:3000/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'spawn_anima',
        traits: parseTraits(args),
        sponsorName: username,
      }),
    })

    const data = await response.json()

    if (data.success) {
      return {
        success: true,
        message: `${username} ha creato una nuova Anima nel mondo!`,
        action: 'spawn',
        data: data.anima,
      }
    }

    return {
      success: false,
      message: data.error || 'Impossibile creare Anima',
    }
  } catch {
    return {
      success: false,
      message: 'Errore durante la creazione',
    }
  }
}

async function handleEnergy(username: string, args: string[]): Promise<CommandResult> {
  const zone = args[0]?.toLowerCase() || 'nexus'
  const validZones = ['nexus', 'grove', 'depths', 'peaks']

  if (!validZones.includes(zone)) {
    return {
      success: false,
      message: `Zona non valida. Zone: ${validZones.join(', ')}`,
    }
  }

  try {
    const response = await fetch('http://localhost:3000/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'gift_energy',
        zone,
        amount: 10,
      }),
    })

    const data = await response.json()

    if (data.success) {
      return {
        success: true,
        message: `${username} ha donato energia alla zona ${zone}!`,
        action: 'energy',
      }
    }

    return {
      success: false,
      message: data.error || 'Impossibile donare energia',
    }
  } catch {
    return {
      success: false,
      message: 'Errore durante la donazione',
    }
  }
}

async function handleObserve(args: string[]): Promise<CommandResult> {
  const name = args.join(' ')

  if (!name) {
    return {
      success: false,
      message: 'Specifica il nome di un\'Anima da osservare',
    }
  }

  try {
    // First get world data to find anima by name
    const worldResponse = await fetch('http://localhost:3000/api/world')
    const worldData = await worldResponse.json()

    if (!worldData.success) {
      return {
        success: false,
        message: 'Impossibile accedere al mondo',
      }
    }

    const animae = worldData.data?.snapshot?.animae || []
    const anima = animae.find(
      (a: { name: string }) => a.name.toLowerCase().includes(name.toLowerCase())
    )

    if (!anima) {
      return {
        success: false,
        message: `Nessuna Anima trovata con nome "${name}"`,
      }
    }

    // Observe the anima
    await fetch('http://localhost:3000/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'observe',
        animaId: anima.id,
      }),
    })

    return {
      success: true,
      message: `Osservando ${anima.name} (Gen ${anima.generation}, ${anima.state})`,
      action: 'observe',
      data: anima,
    }
  } catch {
    return {
      success: false,
      message: 'Errore durante l\'osservazione',
    }
  }
}

// ============================================================================
// HELPERS
// ============================================================================

function parseTraits(args: string[]): Record<string, number> | undefined {
  if (args.length === 0) return undefined

  const traits: Record<string, number> = {}

  for (const arg of args) {
    const [key, value] = arg.split('=')
    if (key && value) {
      const num = parseFloat(value)
      if (!isNaN(num) && num >= 0 && num <= 1) {
        traits[key] = num
      }
    }
  }

  return Object.keys(traits).length > 0 ? traits : undefined
}

// ============================================================================
// BOOST INTEGRATION WITH WORLD
// ============================================================================

/**
 * Chiamato dalla simulazione per applicare boost al mondo.
 * Restituisce moltiplicatori per vari aspetti della simulazione.
 */
export function getBoostModifiers(): {
  energyMultiplier: number
  birthMultiplier: number
  evolutionMultiplier: number
} {
  const boost = chatStore.getTotalBoost()

  // Boost logaritmico per evitare che diventi troppo forte
  const boostFactor = Math.log10(boost + 1) / 2

  return {
    // Più energia disponibile nel mondo
    energyMultiplier: 1 + boostFactor * 0.5,
    // Nascite leggermente più frequenti
    birthMultiplier: 1 + boostFactor * 0.3,
    // Evoluzione/mutazioni più interessanti
    evolutionMultiplier: 1 + boostFactor * 0.2,
  }
}

/**
 * Wrapper per addBoost esportato per l'uso nelle route API.
 */
export async function addBoost(params: {
  platform: BoostEvent['platform']
  username: string
  type: BoostEvent['type']
  amount: number
  message?: string
}): Promise<BoostEvent> {
  return chatStore.addBoost(params)
}
