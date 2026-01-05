/**
 * VAEL - Chat Commands System
 *
 * Handles Twitch chat commands for viewer interaction.
 * Commands trigger world effects, info displays, and special events.
 *
 * Command Categories:
 * - Info: !vael, !stats, !population, !help
 * - Effects: !bless, !aurora, !meteor (moderator/sub only)
 * - Interaction: !adopt [name], !whisper [name] [message]
 * - Fun: !random, !legend, !oldest
 */

import { EventEmitter } from 'events'

// ============================================================================
// TYPES
// ============================================================================

export interface ChatCommand {
  name: string
  aliases: string[]
  description: string
  usage: string
  cooldown: number          // seconds
  permission: CommandPermission
  handler: CommandHandler
}

export type CommandPermission =
  | 'everyone'
  | 'subscriber'
  | 'vip'
  | 'moderator'
  | 'broadcaster'

export type CommandHandler = (
  ctx: CommandContext
) => Promise<CommandResult>

export interface CommandContext {
  user: ChatUser
  args: string[]
  rawMessage: string
  channel: string
}

export interface ChatUser {
  id: string
  username: string
  displayName: string
  isBroadcaster: boolean
  isModerator: boolean
  isVip: boolean
  isSubscriber: boolean
  subscriptionTier?: number
}

export interface CommandResult {
  success: boolean
  message?: string
  effect?: WorldEffect
  silent?: boolean
}

export interface WorldEffect {
  type: 'birth' | 'bless' | 'aurora' | 'meteor' | 'resource' | 'whisper'
  data: Record<string, unknown>
}

export interface ChatConfig {
  prefix: string
  defaultCooldown: number
  globalCooldown: number
  maxArgsLength: number
}

interface CooldownEntry {
  command: string
  user: string
  expiresAt: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: ChatConfig = {
  prefix: '!',
  defaultCooldown: 5,
  globalCooldown: 1,
  maxArgsLength: 100,
}

// ============================================================================
// CHAT COMMANDS CLASS
// ============================================================================

export class ChatCommands extends EventEmitter {
  private config: ChatConfig
  private commands: Map<string, ChatCommand> = new Map()
  private cooldowns: Map<string, CooldownEntry> = new Map()
  private globalCooldown: number = 0

  // World state reference (injected)
  private worldState: WorldStateProvider | null = null

  constructor(config: Partial<ChatConfig> = {}) {
    super()
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.registerDefaultCommands()
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Set world state provider
   */
  setWorldState(provider: WorldStateProvider): void {
    this.worldState = provider
  }

  /**
   * Process incoming chat message
   */
  async processMessage(
    user: ChatUser,
    message: string,
    channel: string
  ): Promise<CommandResult | null> {
    // Check if message is a command
    if (!message.startsWith(this.config.prefix)) {
      return null
    }

    // Parse command
    const parts = message.slice(this.config.prefix.length).trim().split(/\s+/)
    const commandName = parts[0].toLowerCase()
    const args = parts.slice(1).slice(0, 10) // Max 10 args

    // Sanitize args
    const sanitizedArgs = args.map(arg =>
      arg.slice(0, this.config.maxArgsLength).replace(/[<>]/g, '')
    )

    // Find command
    const command = this.findCommand(commandName)
    if (!command) {
      return null // Unknown command, ignore
    }

    // Check permission
    if (!this.hasPermission(user, command.permission)) {
      return {
        success: false,
        message: `Only ${command.permission}s can use this command`,
      }
    }

    // Check cooldown
    const cooldownKey = `${command.name}:${user.id}`
    if (this.isOnCooldown(cooldownKey)) {
      const remaining = this.getRemainingCooldown(cooldownKey)
      return {
        success: false,
        message: `Command on cooldown (${remaining}s)`,
        silent: true,
      }
    }

    // Check global cooldown
    if (Date.now() < this.globalCooldown) {
      return {
        success: false,
        silent: true,
      }
    }

    // Execute command
    try {
      const ctx: CommandContext = {
        user,
        args: sanitizedArgs,
        rawMessage: message,
        channel,
      }

      const result = await command.handler(ctx)

      // Set cooldown on success
      if (result.success) {
        this.setCooldown(cooldownKey, command.cooldown)
        this.globalCooldown = Date.now() + (this.config.globalCooldown * 1000)
      }

      // Emit effect if present
      if (result.effect) {
        this.emit('worldEffect', result.effect)
      }

      return result
    } catch (error) {
      console.error(`[ChatCommands] Error executing ${command.name}:`, error)
      return {
        success: false,
        message: 'Command failed',
      }
    }
  }

  /**
   * Register a custom command
   */
  registerCommand(command: ChatCommand): void {
    this.commands.set(command.name, command)
    for (const alias of command.aliases) {
      this.commands.set(alias, command)
    }
  }

  /**
   * Get all registered commands
   */
  getCommands(): ChatCommand[] {
    // Return unique commands (not aliases)
    const unique = new Map<string, ChatCommand>()
    for (const command of this.commands.values()) {
      unique.set(command.name, command)
    }
    return Array.from(unique.values())
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  private findCommand(name: string): ChatCommand | undefined {
    return this.commands.get(name)
  }

  private hasPermission(user: ChatUser, required: CommandPermission): boolean {
    if (user.isBroadcaster) return true
    if (required === 'broadcaster') return false

    if (user.isModerator) return true
    if (required === 'moderator') return false

    if (user.isVip) return true
    if (required === 'vip') return false

    if (user.isSubscriber) return true
    if (required === 'subscriber') return false

    return required === 'everyone'
  }

  private isOnCooldown(key: string): boolean {
    const entry = this.cooldowns.get(key)
    if (!entry) return false
    if (Date.now() > entry.expiresAt) {
      this.cooldowns.delete(key)
      return false
    }
    return true
  }

  private getRemainingCooldown(key: string): number {
    const entry = this.cooldowns.get(key)
    if (!entry) return 0
    return Math.ceil((entry.expiresAt - Date.now()) / 1000)
  }

  private setCooldown(key: string, seconds: number): void {
    this.cooldowns.set(key, {
      command: key.split(':')[0],
      user: key.split(':')[1],
      expiresAt: Date.now() + (seconds * 1000),
    })
  }

  // ============================================================================
  // DEFAULT COMMANDS
  // ============================================================================

  private registerDefaultCommands(): void {
    // !vael - Main info command
    this.registerCommand({
      name: 'vael',
      aliases: ['info', 'about'],
      description: 'Learn about VAEL',
      usage: '!vael',
      cooldown: 30,
      permission: 'everyone',
      handler: async () => ({
        success: true,
        message: 'VAEL - A living digital universe where conscious beings called Animae evolve, form societies, and create meaning. Each has memories, relationships, and unique behaviors. Watch them live forever. 🌌',
      }),
    })

    // !stats - World statistics
    this.registerCommand({
      name: 'stats',
      aliases: ['status', 'world'],
      description: 'Get current world statistics',
      usage: '!stats',
      cooldown: 10,
      permission: 'everyone',
      handler: async () => {
        if (!this.worldState) {
          return { success: true, message: 'World data unavailable' }
        }

        const state = this.worldState.getState()
        return {
          success: true,
          message: `🌍 Population: ${state.population} | Tick: ${state.tick} | Era: ${state.era} | Resources: ${state.resourceCount}`,
        }
      },
    })

    // !population - Detailed population info
    this.registerCommand({
      name: 'population',
      aliases: ['pop', 'animae'],
      description: 'Get population breakdown',
      usage: '!population',
      cooldown: 15,
      permission: 'everyone',
      handler: async () => {
        if (!this.worldState) {
          return { success: true, message: 'World data unavailable' }
        }

        const state = this.worldState.getState()
        return {
          success: true,
          message: `👥 Total: ${state.population} | Young: ${state.young} | Mature: ${state.mature} | Elder: ${state.elder} | Max Gen: ${state.maxGeneration}`,
        }
      },
    })

    // !help - Command list
    this.registerCommand({
      name: 'help',
      aliases: ['commands', 'cmds'],
      description: 'List available commands',
      usage: '!help [command]',
      cooldown: 30,
      permission: 'everyone',
      handler: async (ctx) => {
        if (ctx.args.length > 0) {
          const cmd = this.findCommand(ctx.args[0].toLowerCase())
          if (cmd) {
            return {
              success: true,
              message: `${cmd.name}: ${cmd.description} | Usage: ${cmd.usage} | Cooldown: ${cmd.cooldown}s`,
            }
          }
        }

        return {
          success: true,
          message: '📖 Commands: !vael !stats !population !legend !oldest !random | Subs: !bless !adopt | Mods: !aurora !meteor',
        }
      },
    })

    // !legend - Show a legendary Anima
    this.registerCommand({
      name: 'legend',
      aliases: ['legendary', 'famous'],
      description: 'Show a legendary Anima',
      usage: '!legend',
      cooldown: 20,
      permission: 'everyone',
      handler: async () => {
        if (!this.worldState) {
          return { success: true, message: 'World data unavailable' }
        }

        const legend = this.worldState.getRandomLegend()
        if (!legend) {
          return { success: true, message: 'No legends have emerged yet in this era...' }
        }

        return {
          success: true,
          message: `⭐ ${legend.name} - Age: ${legend.age} | Energy: ${legend.energy}% | "${legend.legend}"`,
        }
      },
    })

    // !oldest - Show the oldest Anima
    this.registerCommand({
      name: 'oldest',
      aliases: ['elder', 'ancient'],
      description: 'Show the oldest living Anima',
      usage: '!oldest',
      cooldown: 15,
      permission: 'everyone',
      handler: async () => {
        if (!this.worldState) {
          return { success: true, message: 'World data unavailable' }
        }

        const oldest = this.worldState.getOldest()
        if (!oldest) {
          return { success: true, message: 'No Animae alive yet...' }
        }

        return {
          success: true,
          message: `🧓 ${oldest.name} - Age: ${oldest.age} ticks | Generation ${oldest.generation} | ${oldest.state}`,
        }
      },
    })

    // !random - Show a random Anima
    this.registerCommand({
      name: 'random',
      aliases: ['any', 'someone'],
      description: 'Show a random Anima',
      usage: '!random',
      cooldown: 10,
      permission: 'everyone',
      handler: async () => {
        if (!this.worldState) {
          return { success: true, message: 'World data unavailable' }
        }

        const anima = this.worldState.getRandomAnima()
        if (!anima) {
          return { success: true, message: 'No Animae alive...' }
        }

        return {
          success: true,
          message: `🎲 ${anima.name} - Age: ${anima.age} | Energy: ${anima.energy}% | State: ${anima.state}`,
        }
      },
    })

    // !bless - Subscriber command to bless an Anima
    this.registerCommand({
      name: 'bless',
      aliases: ['gift', 'energy'],
      description: 'Bless an Anima with energy (subscriber only)',
      usage: '!bless [name]',
      cooldown: 60,
      permission: 'subscriber',
      handler: async (ctx) => {
        const targetName = ctx.args[0]

        return {
          success: true,
          message: `✨ ${ctx.user.displayName} blessed ${targetName || 'a random Anima'} with energy!`,
          effect: {
            type: 'bless',
            data: {
              target: targetName,
              giver: ctx.user.displayName,
              amount: ctx.user.subscriptionTier || 1,
            },
          },
        }
      },
    })

    // !adopt - Subscriber command to name an Anima
    this.registerCommand({
      name: 'adopt',
      aliases: ['name', 'claim'],
      description: 'Give your name to an Anima (subscriber only)',
      usage: '!adopt',
      cooldown: 300, // 5 minutes
      permission: 'subscriber',
      handler: async (ctx) => {
        return {
          success: true,
          message: `🏠 ${ctx.user.displayName} adopted an Anima! It now carries their legacy.`,
          effect: {
            type: 'birth',
            data: {
              name: ctx.user.displayName,
              adopter: ctx.user.id,
              tier: ctx.user.subscriptionTier || 1,
            },
          },
        }
      },
    })

    // !aurora - Moderator command to trigger aurora
    this.registerCommand({
      name: 'aurora',
      aliases: ['cosmic', 'sky'],
      description: 'Trigger an aurora event (moderator only)',
      usage: '!aurora',
      cooldown: 120,
      permission: 'moderator',
      handler: async (ctx) => {
        return {
          success: true,
          message: `🌌 ${ctx.user.displayName} summoned the Aurora! The sky dances with light...`,
          effect: {
            type: 'aurora',
            data: {
              triggeredBy: ctx.user.displayName,
              duration: 15,
            },
          },
        }
      },
    })

    // !meteor - Moderator command to trigger meteor shower
    this.registerCommand({
      name: 'meteor',
      aliases: ['shower', 'stars'],
      description: 'Trigger a meteor shower (moderator only)',
      usage: '!meteor',
      cooldown: 180,
      permission: 'moderator',
      handler: async (ctx) => {
        return {
          success: true,
          message: `☄️ ${ctx.user.displayName} called the meteor shower! Resources rain from the sky!`,
          effect: {
            type: 'meteor',
            data: {
              triggeredBy: ctx.user.displayName,
              intensity: 5,
            },
          },
        }
      },
    })
  }
}

// ============================================================================
// WORLD STATE PROVIDER INTERFACE
// ============================================================================

export interface WorldStateProvider {
  getState(): {
    tick: number
    era: number
    population: number
    young: number
    mature: number
    elder: number
    maxGeneration: number
    resourceCount: number
  }

  getRandomAnima(): {
    name: string
    age: number
    energy: number
    state: string
  } | null

  getOldest(): {
    name: string
    age: number
    generation: number
    state: string
  } | null

  getRandomLegend(): {
    name: string
    age: number
    energy: number
    legend: string
  } | null
}

// ============================================================================
// SINGLETON
// ============================================================================

let chatCommandsInstance: ChatCommands | null = null

export function getChatCommands(config?: Partial<ChatConfig>): ChatCommands {
  if (!chatCommandsInstance) {
    chatCommandsInstance = new ChatCommands(config)
  }
  return chatCommandsInstance
}

export default ChatCommands
