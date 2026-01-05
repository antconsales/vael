/**
 * VAEL - Chat Store
 *
 * In-memory store for chat messages, boosts, and commands.
 * In production could be replaced with Redis or DB.
 *
 * The boost system:
 * - Each donation/sub/bits adds "cosmic energy"
 * - Cosmic energy decays over time
 * - Used to increase world resources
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
  // How much "cosmic energy" per currency unit
  donation: 1, // 1 EUR/USD = 1 energy
  subscription: 5, // 1 sub = 5 energy
  bits: 0.01, // 100 bits = 1 energy
  superchat: 1, // 1 EUR/USD = 1 energy
  gift: 3, // 1 gift sub = 3 energy
}

// Decay: after how long (ms) the energy decays by 50%
const BOOST_HALF_LIFE_MS = 60 * 60 * 1000 // 1 ora

// ============================================================================
// STORE CLASS
// ============================================================================

class ChatStore {
  private messages: ChatMessage[] = []
  private boosts: BoostEvent[] = []
  private totalBoostEnergy: number = 0
  private lastBoostUpdate: number = Date.now()
  private decayIntervalId: NodeJS.Timeout | null = null

  // Max items to keep
  private readonly MAX_MESSAGES = 100
  private readonly MAX_BOOSTS = 50

  constructor() {
    // Evita interval duplicati in caso di hot reload
    if (!this.decayIntervalId) {
      this.decayIntervalId = setInterval(() => this.decayBoost(), 60000) // Ogni minuto
    }
  }

  // Cleanup method per testing/shutdown
  destroy() {
    if (this.decayIntervalId) {
      clearInterval(this.decayIntervalId)
      this.decayIntervalId = null
    }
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
      message: `${params.username} donated cosmic energy! +${energyAdded}`,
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

  // Consume boost for world actions (called by simulation)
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
        message: `Unknown command: !${command}. Use !help for the command list.`,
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
    message: 'Commands: !stats, !spawn (sub), !energy [zone], !observe [name]',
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
        message: `Era: ${s.eraName} | Pop: ${s.population} | Gen: ${s.maxGeneration} | Energy: ${Math.round(s.averageEnergy)}%`,
        action: 'stats',
        data: s,
      }
    }

    return {
      success: false,
      message: 'Unable to retrieve statistics',
    }
  } catch {
    return {
      success: false,
      message: 'Error connecting to the world',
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
      message: 'Only subscribers and donors can spawn!',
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
        message: `${username} created a new Anima in the world!`,
        action: 'spawn',
        data: data.anima,
      }
    }

    return {
      success: false,
      message: data.error || 'Unable to create Anima',
    }
  } catch {
    return {
      success: false,
      message: 'Error during creation',
    }
  }
}

async function handleEnergy(username: string, args: string[]): Promise<CommandResult> {
  const zone = args[0]?.toLowerCase() || 'nexus'
  const validZones = ['nexus', 'grove', 'depths', 'peaks']

  if (!validZones.includes(zone)) {
    return {
      success: false,
      message: `Invalid zone. Zones: ${validZones.join(', ')}`,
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
        message: `${username} donated energy to zone ${zone}!`,
        action: 'energy',
      }
    }

    return {
      success: false,
      message: data.error || 'Unable to donate energy',
    }
  } catch {
    return {
      success: false,
      message: 'Error during donation',
    }
  }
}

async function handleObserve(args: string[]): Promise<CommandResult> {
  const name = args.join(' ')

  if (!name) {
    return {
      success: false,
      message: 'Specify the name of an Anima to observe',
    }
  }

  try {
    // First get world data to find anima by name
    const worldResponse = await fetch('http://localhost:3000/api/world')
    const worldData = await worldResponse.json()

    if (!worldData.success) {
      return {
        success: false,
        message: 'Unable to access the world',
      }
    }

    const animae = worldData.data?.snapshot?.animae || []
    const anima = animae.find(
      (a: { name: string }) => a.name.toLowerCase().includes(name.toLowerCase())
    )

    if (!anima) {
      return {
        success: false,
        message: `No Anima found with name "${name}"`,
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
      message: 'Error during observation',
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
 * Called by simulation to apply boosts to the world.
 * Returns multipliers for various aspects of the simulation.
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
    // More energy available in the world
    energyMultiplier: 1 + boostFactor * 0.5,
    // Slightly more frequent births
    birthMultiplier: 1 + boostFactor * 0.3,
    // More interesting evolution/mutations
    evolutionMultiplier: 1 + boostFactor * 0.2,
  }
}

/**
 * Wrapper for addBoost exported for use in API routes.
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
