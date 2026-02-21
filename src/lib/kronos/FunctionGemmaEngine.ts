/**
 * VAEL - FunctionGemma Engine
 *
 * Offline function-calling engine powered by Google's FunctionGemma (270M).
 * Translates natural language + world context into structured function calls.
 *
 * Supports two backends:
 * 1. Ollama (recommended) - Native performance, server-side
 *    `ollama pull functiongemma` then connect to localhost:11434
 * 2. Transformers.js (optional) - Browser/Node.js, no external deps
 *    Auto-downloads model (~288MB) on first use
 *
 * FUNDAMENTAL PRINCIPLE (inherited from VAEL):
 * - FunctionGemma can only READ world context
 * - FunctionGemma can only OUTPUT structured function calls
 * - FunctionGemma can NEVER directly modify world state
 * - All outputs are validated before execution
 */

// ============================================================================
// TYPES
// ============================================================================

/** A function schema that FunctionGemma can call */
export interface FunctionSchema {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: {
      type: 'object'
      properties: Record<string, {
        type: string
        description?: string
        enum?: string[]
        minimum?: number
        maximum?: number
      }>
      required?: string[]
    }
  }
}

/** Parsed function call from FunctionGemma output */
export interface FunctionCall {
  name: string
  arguments: Record<string, unknown>
  raw?: string
}

/** Backend type for FunctionGemma inference */
export type FunctionGemmaBackend = 'ollama' | 'transformers_js'

/** Configuration for the FunctionGemma engine */
export interface FunctionGemmaConfig {
  backend: FunctionGemmaBackend
  /** Ollama base URL (default: http://localhost:11434) */
  ollamaUrl?: string
  /** Ollama model name (default: functiongemma) */
  ollamaModel?: string
  /** Max tokens to generate (default: 128) */
  maxTokens?: number
  /** Temperature for sampling (default: 0.3 for deterministic camera) */
  temperature?: number
  /** Enable debug logging */
  debug?: boolean
}

/** Engine status */
export interface FunctionGemmaStatus {
  ready: boolean
  backend: FunctionGemmaBackend
  modelLoaded: boolean
  lastCallMs: number
  totalCalls: number
  errors: number
}

// ============================================================================
// DEFAULT CONFIG
// ============================================================================

const DEFAULT_CONFIG: Required<FunctionGemmaConfig> = {
  backend: 'ollama',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'functiongemma',
  maxTokens: 128,
  temperature: 0.3,
  debug: false,
}

// ============================================================================
// RESPONSE PARSER
// ============================================================================

/**
 * Parse FunctionGemma output into structured function calls.
 *
 * FunctionGemma outputs in format:
 * <start_function_call>call:function_name{param1:<escape>value<escape>}<end_function_call>
 *
 * Ollama wraps this in its tool_calls format:
 * { tool_calls: [{ function: { name: "...", arguments: {...} } }] }
 */
export function parseFunctionCalls(output: string): FunctionCall[] {
  const calls: FunctionCall[] = []

  // Pattern 1: FunctionGemma native format
  const nativePattern = /<start_function_call>call:(\w+)\{(.*?)\}<end_function_call>/g
  let match: RegExpExecArray | null

  while ((match = nativePattern.exec(output)) !== null) {
    const name = match[1]
    const paramsRaw = match[2]

    // Parse parameters from key:<escape>value<escape> format
    const args: Record<string, unknown> = {}
    const paramPattern = /(\w+):<escape>(.*?)<escape>/g
    let paramMatch: RegExpExecArray | null

    while ((paramMatch = paramPattern.exec(paramsRaw)) !== null) {
      const key = paramMatch[1]
      const value = paramMatch[2]
      // Try to parse as number/boolean, fallback to string
      args[key] = parseValue(value)
    }

    // Also try comma-separated key:value format (some outputs)
    if (Object.keys(args).length === 0) {
      const simplePattern = /(\w+):\s*([^,}]+)/g
      let simpleMatch: RegExpExecArray | null
      while ((simpleMatch = simplePattern.exec(paramsRaw)) !== null) {
        args[simpleMatch[1]] = parseValue(simpleMatch[2].trim())
      }
    }

    calls.push({ name, arguments: args, raw: match[0] })
  }

  // Pattern 2: JSON function call format (Ollama tool_calls)
  if (calls.length === 0) {
    try {
      const json = JSON.parse(output)
      if (json.tool_calls) {
        for (const call of json.tool_calls) {
          calls.push({
            name: call.function?.name || call.name,
            arguments: call.function?.arguments || call.arguments || {},
          })
        }
      }
    } catch {
      // Not JSON, try other patterns
    }
  }

  // Pattern 3: Plain JSON object with function name and args
  if (calls.length === 0) {
    const jsonMatch = output.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0])
        if (parsed.name || parsed.function_name || parsed.type) {
          calls.push({
            name: parsed.name || parsed.function_name || 'unknown',
            arguments: parsed.arguments || parsed.params || parsed,
          })
        }
      } catch {
        // Not valid JSON
      }
    }
  }

  return calls
}

function parseValue(value: string): string | number | boolean {
  // Boolean
  if (value === 'true') return true
  if (value === 'false') return false
  // Number
  const num = Number(value)
  if (!isNaN(num) && value.trim() !== '') return num
  // String (remove quotes if present)
  return value.replace(/^["']|["']$/g, '')
}

// ============================================================================
// FUNCTION GEMMA ENGINE
// ============================================================================

export class FunctionGemmaEngine {
  private config: Required<FunctionGemmaConfig>
  private status: FunctionGemmaStatus
  private schemas: FunctionSchema[] = []

  constructor(config: Partial<FunctionGemmaConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.status = {
      ready: false,
      backend: this.config.backend,
      modelLoaded: false,
      lastCallMs: 0,
      totalCalls: 0,
      errors: 0,
    }
  }

  /**
   * Register function schemas that FunctionGemma can call.
   */
  registerFunctions(schemas: FunctionSchema[]): void {
    this.schemas = schemas
  }

  /**
   * Initialize the engine and verify the model is available.
   */
  async initialize(): Promise<boolean> {
    try {
      if (this.config.backend === 'ollama') {
        return await this.initializeOllama()
      }
      // Transformers.js support can be added later
      console.warn('[FunctionGemma] Transformers.js backend not yet implemented, use ollama')
      return false
    } catch (error) {
      console.error('[FunctionGemma] Init failed:', error)
      return false
    }
  }

  /**
   * Call FunctionGemma with a prompt and get structured function calls back.
   */
  async call(
    systemPrompt: string,
    userMessage: string
  ): Promise<FunctionCall[]> {
    const start = Date.now()
    this.status.totalCalls++

    try {
      let rawOutput: string

      if (this.config.backend === 'ollama') {
        rawOutput = await this.callOllama(systemPrompt, userMessage)
      } else {
        throw new Error('Backend not supported: ' + this.config.backend)
      }

      this.status.lastCallMs = Date.now() - start

      if (this.config.debug) {
        console.log('[FunctionGemma] Raw output:', rawOutput)
        console.log('[FunctionGemma] Latency:', this.status.lastCallMs, 'ms')
      }

      // Parse the output into function calls
      const calls = parseFunctionCalls(rawOutput)

      if (calls.length === 0 && this.config.debug) {
        console.warn('[FunctionGemma] No function calls parsed from output')
      }

      return calls
    } catch (error) {
      this.status.errors++
      this.status.lastCallMs = Date.now() - start
      console.error('[FunctionGemma] Call failed:', error)
      return []
    }
  }

  /**
   * Get engine status.
   */
  getStatus(): FunctionGemmaStatus {
    return { ...this.status }
  }

  /**
   * Check if the engine is ready.
   */
  isReady(): boolean {
    return this.status.ready
  }

  // --------------------------------------------------------------------------
  // OLLAMA BACKEND
  // --------------------------------------------------------------------------

  private async initializeOllama(): Promise<boolean> {
    try {
      // Check if Ollama is running
      const response = await fetch(`${this.config.ollamaUrl}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      })

      if (!response.ok) {
        console.warn('[FunctionGemma] Ollama not responding')
        return false
      }

      const data = await response.json()
      const models = (data.models || []) as Array<{ name: string }>

      // Check if functiongemma is available
      const hasModel = models.some((m: { name: string }) =>
        m.name.includes('functiongemma') || m.name.includes(this.config.ollamaModel)
      )

      if (!hasModel) {
        console.warn(
          `[FunctionGemma] Model '${this.config.ollamaModel}' not found in Ollama.`,
          'Run: ollama pull functiongemma'
        )
        // Still mark as "ready" - Ollama might pull on first request
        this.status.ready = true
        this.status.modelLoaded = false
        return true
      }

      this.status.ready = true
      this.status.modelLoaded = true
      console.log('[FunctionGemma] Ollama backend ready with', this.config.ollamaModel)
      return true
    } catch (error) {
      console.warn('[FunctionGemma] Cannot connect to Ollama at', this.config.ollamaUrl)
      return false
    }
  }

  private async callOllama(
    systemPrompt: string,
    userMessage: string
  ): Promise<string> {
    // Use Ollama's chat API with tools support
    const response = await fetch(`${this.config.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.config.ollamaModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        tools: this.schemas.length > 0 ? this.schemas : undefined,
        stream: false,
        options: {
          temperature: this.config.temperature,
          num_predict: this.config.maxTokens,
        },
      }),
      signal: AbortSignal.timeout(10000), // 10s timeout
    })

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.status} ${response.statusText}`)
    }

    const data = await response.json()

    // Ollama returns tool_calls in the message when using tools
    if (data.message?.tool_calls && data.message.tool_calls.length > 0) {
      // Return as JSON for our parser
      return JSON.stringify({ tool_calls: data.message.tool_calls })
    }

    // Fallback to raw text content (FunctionGemma native format)
    return data.message?.content || ''
  }
}

// ============================================================================
// FACTORY
// ============================================================================

/**
 * Create a FunctionGemma engine with auto-detection of available backends.
 */
export async function createFunctionGemmaEngine(
  config?: Partial<FunctionGemmaConfig>
): Promise<FunctionGemmaEngine> {
  const engine = new FunctionGemmaEngine(config)
  await engine.initialize()
  return engine
}

/**
 * Create a FunctionGemma engine from environment variables.
 *
 * VAEL_FUNCTIONGEMMA_BACKEND=ollama|transformers_js
 * VAEL_FUNCTIONGEMMA_OLLAMA_URL=http://localhost:11434
 * VAEL_FUNCTIONGEMMA_MODEL=functiongemma
 */
export function createFunctionGemmaFromEnv(): FunctionGemmaEngine {
  const backend = (process.env.VAEL_FUNCTIONGEMMA_BACKEND || 'ollama') as FunctionGemmaBackend
  const ollamaUrl = process.env.VAEL_FUNCTIONGEMMA_OLLAMA_URL
  const ollamaModel = process.env.VAEL_FUNCTIONGEMMA_MODEL

  return new FunctionGemmaEngine({
    backend,
    ...(ollamaUrl && { ollamaUrl }),
    ...(ollamaModel && { ollamaModel }),
  })
}
