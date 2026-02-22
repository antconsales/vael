/**
 * VAEL - Service Configuration
 *
 * Centralizes all external service URLs, timeouts, and API configuration.
 * All values read from environment variables with sensible defaults.
 *
 * Usage:
 *   import { SERVICES } from '@/lib/config/services'
 *   fetch(`${SERVICES.ollama.baseUrl}/api/generate`, { signal: AbortSignal.timeout(SERVICES.ollama.generateTimeoutMs) })
 */

// ============================================================================
// HELPERS
// ============================================================================

function env(key: string, fallback: string): string {
  if (typeof process !== 'undefined' && process.env?.[key]) {
    return process.env[key]!
  }
  return fallback
}

function envInt(key: string, fallback: number): number {
  const v = typeof process !== 'undefined' ? process.env?.[key] : undefined
  return v ? parseInt(v, 10) : fallback
}

// ============================================================================
// SERVICE CONFIGURATION
// ============================================================================

export const SERVICES = {
  /** Ollama (local LLM - FunctionGemma, llama3, etc.) */
  ollama: {
    baseUrl: env('VAEL_FUNCTIONGEMMA_OLLAMA_URL', 'http://localhost:11434'),
    /** Timeout for health/tag checks */
    healthTimeoutMs: envInt('VAEL_OLLAMA_HEALTH_TIMEOUT', 3000),
    /** Timeout for generation requests */
    generateTimeoutMs: envInt('VAEL_OLLAMA_GENERATE_TIMEOUT', 10000),
    /** Default model for FunctionGemma camera */
    defaultModel: env('VAEL_FUNCTIONGEMMA_MODEL', 'functionary'),
    /** Default model for general narration */
    narratorModel: env('VAEL_OLLAMA_NARRATOR_MODEL', 'llama3'),
  },

  /** Google Gemini API */
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: env('GEMINI_API_KEY', ''),
    defaultModel: env('VAEL_GEMINI_MODEL', 'gemini-2.0-flash'),
    timeoutMs: envInt('VAEL_GEMINI_TIMEOUT', 10000),
  },

  /** Anthropic Claude API */
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    apiKey: env('ANTHROPIC_API_KEY', ''),
    defaultModel: env('VAEL_ANTHROPIC_MODEL', 'claude-sonnet-4-20250514'),
    timeoutMs: envInt('VAEL_ANTHROPIC_TIMEOUT', 15000),
  },

  /** ElevenLabs TTS */
  elevenLabs: {
    baseUrl: 'https://api.elevenlabs.io/v1',
    apiKey: env('ELEVENLABS_API_KEY', ''),
    modelId: env('VAEL_ELEVENLABS_MODEL', 'eleven_monolingual_v1'),
    defaultVoiceId: env('VAEL_ELEVENLABS_VOICE', ''),
  },

  /** Azure Cognitive Services Speech (TTS fallback) */
  azure: {
    speechKey: env('AZURE_SPEECH_KEY', ''),
    speechRegion: env('AZURE_SPEECH_REGION', 'eastus'),
    defaultVoice: env('VAEL_AZURE_VOICE', 'en-US-JennyNeural'),
    get ttsUrl() {
      return `https://${this.speechRegion}.tts.speech.microsoft.com/cognitiveservices/v1`
    },
  },

  /** OpenAI API (narrator fallback) */
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: env('OPENAI_API_KEY', ''),
    defaultModel: env('VAEL_OPENAI_MODEL', 'gpt-4o-mini'),
  },

  /** Circuit breaker defaults */
  circuitBreaker: {
    failureThreshold: envInt('VAEL_CB_THRESHOLD', 5),
    resetTimeoutMs: envInt('VAEL_CB_RESET_TIMEOUT', 60000),
  },

  /** Retry defaults */
  retry: {
    maxRetries: envInt('VAEL_RETRY_MAX', 3),
    baseDelayMs: envInt('VAEL_RETRY_BASE_DELAY', 1000),
    backoffMultiplier: 4,
  },
} as const
