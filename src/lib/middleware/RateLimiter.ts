/**
 * VAEL - Rate Limiting Middleware
 *
 * Protects API endpoints from abuse and DoS attacks.
 * Essential for production security.
 */

export interface RateLimitConfig {
  /** Max requests per window */
  maxRequests: number
  /** Time window in milliseconds */
  windowMs: number
  /** Key function to identify clients */
  keyGenerator?: (request: Request) => string
  /** Custom handler for rate limit exceeded */
  handler?: (request: Request) => Response
}

interface RateLimitEntry {
  count: number
  resetAt: number
}

class RateLimitStore {
  private store = new Map<string, RateLimitEntry>()
  private cleanupInterval: NodeJS.Timeout | null = null

  constructor() {
    // Cleanup expired entries every minute
    this.cleanupInterval = setInterval(() => this.cleanup(), 60000)
  }

  increment(key: string, windowMs: number): { count: number; resetAt: number } {
    const now = Date.now()
    const entry = this.store.get(key)

    if (!entry || now >= entry.resetAt) {
      // Create new window
      const newEntry = {
        count: 1,
        resetAt: now + windowMs,
      }
      this.store.set(key, newEntry)
      return newEntry
    }

    // Increment existing window
    entry.count++
    this.store.set(key, entry)
    return entry
  }

  reset(key: string): void {
    this.store.delete(key)
  }

  cleanup(): void {
    const now = Date.now()
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.resetAt) {
        this.store.delete(key)
      }
    }
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
    }
    this.store.clear()
  }

  getStats() {
    return {
      totalKeys: this.store.size,
      entries: Array.from(this.store.entries()).map(([key, entry]) => ({
        key,
        count: entry.count,
        resetAt: new Date(entry.resetAt).toISOString(),
      })),
    }
  }
}

// Global store instance
const globalStore = new RateLimitStore()

// ============================================================================
// RATE LIMITER
// ============================================================================

export function createRateLimiter(config: RateLimitConfig) {
  const {
    maxRequests,
    windowMs,
    keyGenerator = defaultKeyGenerator,
    handler = defaultHandler,
  } = config

  return async (request: Request): Promise<Response | null> => {
    const key = keyGenerator(request)
    const { count, resetAt } = globalStore.increment(key, windowMs)

    // Set rate limit headers
    const headers = new Headers()
    headers.set('X-RateLimit-Limit', maxRequests.toString())
    headers.set('X-RateLimit-Remaining', Math.max(0, maxRequests - count).toString())
    headers.set('X-RateLimit-Reset', resetAt.toString())

    // Check if limit exceeded
    if (count > maxRequests) {
      const response = handler(request)
      // Merge headers
      for (const [key, value] of headers.entries()) {
        response.headers.set(key, value)
      }
      return response
    }

    // Return null to allow request (with headers attached elsewhere)
    return null
  }
}

// ============================================================================
// KEY GENERATORS
// ============================================================================

/**
 * Default key generator: uses IP address
 */
function defaultKeyGenerator(request: Request): string {
  // Try to get IP from various headers (behind proxies)
  const forwarded = request.headers.get('x-forwarded-for')
  const realIp = request.headers.get('x-real-ip')
  const ip = forwarded?.split(',')[0] || realIp || 'unknown'
  return `ip:${ip}`
}

/**
 * Key generator based on user ID (requires auth)
 */
export function userIdKeyGenerator(getUserId: (request: Request) => string | null) {
  return (request: Request): string => {
    const userId = getUserId(request)
    if (userId) return `user:${userId}`
    return defaultKeyGenerator(request)
  }
}

/**
 * Key generator based on API key
 */
export function apiKeyGenerator(request: Request): string {
  const apiKey = request.headers.get('x-api-key')
  if (apiKey) return `apikey:${apiKey}`
  return defaultKeyGenerator(request)
}

// ============================================================================
// HANDLERS
// ============================================================================

/**
 * Default handler: return 429 Too Many Requests
 */
function defaultHandler(request: Request): Response {
  return new Response(
    JSON.stringify({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. Please try again later.',
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '60',
      },
    }
  )
}

/**
 * Custom handler with HTML response
 */
export function htmlHandler(request: Request): Response {
  return new Response(
    `<!DOCTYPE html>
<html>
<head><title>Rate Limit Exceeded</title></head>
<body>
  <h1>Too Many Requests</h1>
  <p>You have exceeded the rate limit. Please try again later.</p>
</body>
</html>`,
    {
      status: 429,
      headers: {
        'Content-Type': 'text/html',
        'Retry-After': '60',
      },
    }
  )
}

// ============================================================================
// PRESET CONFIGURATIONS
// ============================================================================

/**
 * Standard rate limit: 60 requests per minute
 */
export const standardRateLimit = createRateLimiter({
  maxRequests: 60,
  windowMs: 60 * 1000,
})

/**
 * Write operations: 30 requests per minute
 */
export const writeRateLimit = createRateLimiter({
  maxRequests: 30,
  windowMs: 60 * 1000,
})

// ============================================================================
// UTILITIES
// ============================================================================

/**
 * Reset rate limit for a specific key
 */
export function resetRateLimit(key: string): void {
  globalStore.reset(key)
}

/**
 * Get rate limit statistics
 */
export function getRateLimitStats() {
  return globalStore.getStats()
}

/**
 * Cleanup rate limit store (for testing)
 */
export function cleanupRateLimitStore(): void {
  globalStore.cleanup()
}

// ============================================================================
// NEXT.JS MIDDLEWARE HELPER
// ============================================================================

/**
 * Create a Next.js route handler with rate limiting
 */
export function withRateLimit(
  handler: (request: Request) => Promise<Response> | Response,
  limiter: (request: Request) => Promise<Response | null>
) {
  return async (request: Request): Promise<Response> => {
    // Check rate limit
    const limitResponse = await limiter(request)
    if (limitResponse) {
      return limitResponse
    }

    // Execute handler
    return handler(request)
  }
}
