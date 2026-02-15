/**
 * Circuit Breaker Pattern
 *
 * Prevents cascading failures by automatically failing fast when a service is down.
 * Essential for external APIs (ElevenLabs, Gemini) in production.
 *
 * States:
 * - CLOSED: Normal operation, requests go through
 * - OPEN: Failure threshold reached, requests fail immediately
 * - HALF_OPEN: Testing if service recovered
 */

export interface CircuitBreakerConfig {
  /** Failure threshold before opening circuit */
  failureThreshold: number
  /** Success threshold to close circuit from half-open */
  successThreshold: number
  /** Timeout before trying again (ms) */
  timeout: number
  /** Name for logging */
  name: string
}

type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN'

interface CircuitStats {
  state: CircuitState
  failures: number
  successes: number
  consecutiveFailures: number
  consecutiveSuccesses: number
  lastFailureTime: number | null
  lastSuccessTime: number | null
  totalRequests: number
  totalFailures: number
  totalSuccesses: number
}

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED'
  private failures = 0
  private successes = 0
  private consecutiveFailures = 0
  private consecutiveSuccesses = 0
  private lastFailureTime: number | null = null
  private lastSuccessTime: number | null = null
  private nextAttemptTime = 0
  private totalRequests = 0
  private totalFailures = 0
  private totalSuccesses = 0

  constructor(private config: CircuitBreakerConfig) {}

  /**
   * Execute a function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.totalRequests++

    // Check if circuit is open
    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttemptTime) {
        throw new Error(`Circuit breaker OPEN for ${this.config.name}`)
      }
      // Timeout passed, try half-open
      this.state = 'HALF_OPEN'
      this.consecutiveSuccesses = 0
    }

    try {
      const result = await fn()
      this.onSuccess()
      return result
    } catch (error) {
      this.onFailure()
      throw error
    }
  }

  /**
   * Execute with fallback function
   */
  async executeWithFallback<T>(
    fn: () => Promise<T>,
    fallback: () => T | Promise<T>
  ): Promise<T> {
    try {
      return await this.execute(fn)
    } catch (error) {
      console.warn(`[CircuitBreaker:${this.config.name}] Using fallback:`, error)
      return await fallback()
    }
  }

  private onSuccess(): void {
    this.totalSuccesses++
    this.lastSuccessTime = Date.now()
    this.failures = 0
    this.consecutiveFailures = 0
    this.consecutiveSuccesses++

    if (this.state === 'HALF_OPEN') {
      if (this.consecutiveSuccesses >= this.config.successThreshold) {
        console.log(`[CircuitBreaker:${this.config.name}] Closing circuit (recovered)`)
        this.state = 'CLOSED'
        this.consecutiveSuccesses = 0
      }
    }
  }

  private onFailure(): void {
    this.totalFailures++
    this.lastFailureTime = Date.now()
    this.successes = 0
    this.consecutiveSuccesses = 0
    this.failures++
    this.consecutiveFailures++

    if (this.state === 'HALF_OPEN') {
      console.warn(`[CircuitBreaker:${this.config.name}] Opening circuit (still failing)`)
      this.state = 'OPEN'
      this.nextAttemptTime = Date.now() + this.config.timeout
    } else if (this.consecutiveFailures >= this.config.failureThreshold) {
      console.warn(
        `[CircuitBreaker:${this.config.name}] Opening circuit (threshold reached: ${this.consecutiveFailures})`
      )
      this.state = 'OPEN'
      this.nextAttemptTime = Date.now() + this.config.timeout
    }
  }

  /**
   * Get current stats
   */
  getStats(): CircuitStats {
    return {
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      consecutiveFailures: this.consecutiveFailures,
      consecutiveSuccesses: this.consecutiveSuccesses,
      lastFailureTime: this.lastFailureTime,
      lastSuccessTime: this.lastSuccessTime,
      totalRequests: this.totalRequests,
      totalFailures: this.totalFailures,
      totalSuccesses: this.totalSuccesses,
    }
  }

  /**
   * Reset circuit breaker
   */
  reset(): void {
    this.state = 'CLOSED'
    this.failures = 0
    this.successes = 0
    this.consecutiveFailures = 0
    this.consecutiveSuccesses = 0
    this.nextAttemptTime = 0
  }

  /**
   * Force open (for testing/maintenance)
   */
  forceOpen(): void {
    this.state = 'OPEN'
    this.nextAttemptTime = Date.now() + this.config.timeout
  }

  /**
   * Force close (for testing)
   */
  forceClose(): void {
    this.state = 'CLOSED'
    this.failures = 0
    this.consecutiveFailures = 0
  }
}

// ============================================================================
// RETRY LOGIC
// ============================================================================

export interface RetryConfig {
  /** Max retry attempts */
  maxRetries: number
  /** Initial delay between retries (ms) */
  initialDelay: number
  /** Max delay between retries (ms) */
  maxDelay: number
  /** Backoff multiplier */
  backoffMultiplier: number
  /** Condition to determine if error is retryable */
  shouldRetry?: (error: Error) => boolean
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  initialDelay: 1000,
  maxDelay: 10000,
  backoffMultiplier: 2,
  shouldRetry: () => true,
}

/**
 * Retry a function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {}
): Promise<T> {
  const cfg = { ...DEFAULT_RETRY_CONFIG, ...config }
  let lastError: Error | null = null
  let delay = cfg.initialDelay

  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error as Error

      // Check if we should retry
      if (cfg.shouldRetry && !cfg.shouldRetry(lastError)) {
        throw lastError
      }

      // Check if we've exhausted retries
      if (attempt === cfg.maxRetries) {
        throw lastError
      }

      // Wait before retry
      console.warn(`Retry attempt ${attempt + 1}/${cfg.maxRetries} after ${delay}ms`, lastError.message)
      await new Promise(resolve => setTimeout(resolve, delay))

      // Exponential backoff
      delay = Math.min(delay * cfg.backoffMultiplier, cfg.maxDelay)
    }
  }

  throw lastError
}

// ============================================================================
// PRESET CIRCUIT BREAKERS
// ============================================================================

/**
 * Circuit breaker for ElevenLabs API
 */
export const elevenLabsBreaker = new CircuitBreaker({
  name: 'ElevenLabs',
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 60000, // 1 minute
})

/**
 * Circuit breaker for Gemini API
 */
export const geminiBreaker = new CircuitBreaker({
  name: 'Gemini',
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 30000, // 30 seconds
})

/**
 * Circuit breaker for database operations
 */
export const databaseBreaker = new CircuitBreaker({
  name: 'Database',
  failureThreshold: 5,
  successThreshold: 3,
  timeout: 5000, // 5 seconds
})

// ============================================================================
// UTILITIES
// ============================================================================

/**
 * Check if error is retryable (network/timeout errors)
 */
export function isRetryableError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes('timeout') ||
    message.includes('network') ||
    message.includes('econnreset') ||
    message.includes('econnrefused') ||
    message.includes('etimedout') ||
    message.includes('rate limit') ||
    message.includes('429') ||
    message.includes('503') ||
    message.includes('504')
  )
}

/**
 * Get all circuit breaker stats
 */
export function getAllCircuitBreakerStats() {
  return {
    elevenLabs: elevenLabsBreaker.getStats(),
    gemini: geminiBreaker.getStats(),
    database: databaseBreaker.getStats(),
  }
}
