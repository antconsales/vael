'use client'

/**
 * VAEL - Error Boundary
 *
 * Catches React errors and provides graceful recovery.
 * Essential for 24/7 streaming stability.
 *
 * FEATURES:
 * - Catches render errors
 * - Auto-recovery attempt
 * - Error logging
 * - Fallback UI
 * - State preservation attempt
 */

import React, { Component, ErrorInfo, ReactNode } from 'react'

// ============================================================================
// TYPES
// ============================================================================

interface Props {
  children: ReactNode
  fallback?: ReactNode
  onError?: (error: Error, errorInfo: ErrorInfo) => void
  onReset?: () => void
  maxRetries?: number
  retryDelay?: number
}

interface State {
  hasError: boolean
  error: Error | null
  errorInfo: ErrorInfo | null
  retryCount: number
  lastErrorTime: number
}

// ============================================================================
// ERROR BOUNDARY COMPONENT
// ============================================================================

export class ErrorBoundary extends Component<Props, State> {
  private retryTimeout: ReturnType<typeof setTimeout> | null = null

  constructor(props: Props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: 0,
      lastErrorTime: 0,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error,
      lastErrorTime: Date.now(),
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Log to console
    console.error('[ErrorBoundary] Caught error:', error)
    console.error('[ErrorBoundary] Component stack:', errorInfo.componentStack)

    // Update state with error info
    this.setState({ errorInfo })

    // Call custom error handler
    this.props.onError?.(error, errorInfo)

    // Log to server (could be expanded)
    this.logErrorToServer(error, errorInfo)

    // Attempt auto-recovery
    this.attemptAutoRecovery()
  }

  componentWillUnmount(): void {
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout)
    }
  }

  private logErrorToServer(error: Error, errorInfo: ErrorInfo): void {
    // In production, send to error tracking service
    try {
      const errorLog = {
        message: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
        timestamp: new Date().toISOString(),
        url: typeof window !== 'undefined' ? window.location.href : 'server',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'server',
      }

      // Store in localStorage for debugging
      if (typeof localStorage !== 'undefined') {
        const logs = JSON.parse(localStorage.getItem('vael_error_logs') || '[]')
        logs.push(errorLog)
        // Keep last 50 errors
        if (logs.length > 50) logs.shift()
        localStorage.setItem('vael_error_logs', JSON.stringify(logs))
      }
    } catch (e) {
      // Silently fail if logging fails
    }
  }

  private attemptAutoRecovery(): void {
    const { maxRetries = 3, retryDelay = 2000 } = this.props
    const { retryCount, lastErrorTime } = this.state

    // Check if we should retry
    if (retryCount >= maxRetries) {
      console.log('[ErrorBoundary] Max retries reached, not attempting recovery')
      return
    }

    // Check if errors are happening too fast (infinite loop protection)
    const timeSinceLastError = Date.now() - lastErrorTime
    if (timeSinceLastError < 1000 && retryCount > 0) {
      console.log('[ErrorBoundary] Errors happening too fast, pausing recovery')
      return
    }

    console.log(`[ErrorBoundary] Attempting auto-recovery (attempt ${retryCount + 1}/${maxRetries})`)

    // Schedule retry
    this.retryTimeout = setTimeout(() => {
      this.handleReset()
    }, retryDelay * (retryCount + 1))  // Exponential backoff
  }

  private handleReset = (): void => {
    this.setState(prev => ({
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: prev.retryCount + 1,
    }))

    this.props.onReset?.()
  }

  private handleManualReset = (): void => {
    // Reset retry count on manual reset
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: 0,
    })

    this.props.onReset?.()
  }

  render(): ReactNode {
    const { hasError, error, retryCount } = this.state
    const { children, fallback, maxRetries = 3 } = this.props

    if (hasError) {
      // Custom fallback
      if (fallback) {
        return fallback
      }

      // Default fallback UI
      return (
        <div className="min-h-screen bg-[#0a0a1a] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white/5 rounded-lg p-6 text-center">
            <div className="text-4xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold text-white mb-2">
              Something went wrong
            </h2>
            <p className="text-white/60 mb-4">
              {error?.message || 'An unexpected error occurred'}
            </p>

            {retryCount < maxRetries ? (
              <p className="text-white/40 text-sm mb-4">
                Auto-recovery in progress... (attempt {retryCount + 1}/{maxRetries})
              </p>
            ) : (
              <p className="text-white/40 text-sm mb-4">
                Auto-recovery failed after {maxRetries} attempts
              </p>
            )}

            <div className="flex gap-3 justify-center">
              <button
                onClick={this.handleManualReset}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
              >
                Try Again
              </button>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded transition-colors"
              >
                Reload Page
              </button>
            </div>

            {process.env.NODE_ENV === 'development' && error?.stack && (
              <details className="mt-4 text-left">
                <summary className="text-white/40 text-sm cursor-pointer">
                  Technical Details
                </summary>
                <pre className="mt-2 p-3 bg-black/30 rounded text-xs text-red-400 overflow-auto max-h-48">
                  {error.stack}
                </pre>
              </details>
            )}
          </div>
        </div>
      )
    }

    return children
  }
}

// ============================================================================
// SIMULATION ERROR BOUNDARY
// ============================================================================

interface SimulationErrorBoundaryProps {
  children: ReactNode
  onSimulationError?: (error: Error) => void
}

interface SimulationErrorState {
  hasError: boolean
  error: Error | null
  isRecovering: boolean
}

/**
 * Specialized error boundary for the simulation view
 * Attempts to preserve simulation state during recovery
 */
export class SimulationErrorBoundary extends Component<SimulationErrorBoundaryProps, SimulationErrorState> {
  constructor(props: SimulationErrorBoundaryProps) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      isRecovering: false,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<SimulationErrorState> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[SimulationErrorBoundary] Simulation error:', error)
    this.props.onSimulationError?.(error)

    // Attempt immediate recovery
    this.setState({ isRecovering: true })

    setTimeout(() => {
      this.setState({
        hasError: false,
        error: null,
        isRecovering: false,
      })
    }, 100)
  }

  render(): ReactNode {
    const { hasError, isRecovering, error } = this.state
    const { children } = this.props

    if (hasError && !isRecovering) {
      return (
        <div className="w-full h-full bg-[#0a0a1a] flex items-center justify-center">
          <div className="text-center">
            <div className="text-3xl mb-3">🔄</div>
            <p className="text-white/60">Recovering simulation...</p>
          </div>
        </div>
      )
    }

    return children
  }
}

// ============================================================================
// PANEL ERROR BOUNDARY (for Sidebar, DeepZoom, Timeline, etc.)
// ============================================================================

interface PanelErrorBoundaryProps {
  children: ReactNode
  panelName?: string
  onError?: (error: Error) => void
}

interface PanelErrorState {
  hasError: boolean
  error: Error | null
  retryCount: number
}

/**
 * Compact error boundary for inline panels (Sidebar tabs, DeepZoom, Timeline, etc.).
 * Shows a small fallback UI instead of crashing the entire page.
 * Auto-retries up to 3 times with exponential backoff.
 */
export class PanelErrorBoundary extends Component<PanelErrorBoundaryProps, PanelErrorState> {
  private retryTimeout: ReturnType<typeof setTimeout> | null = null

  constructor(props: PanelErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null, retryCount: 0 }
  }

  static getDerivedStateFromError(error: Error): Partial<PanelErrorState> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const label = this.props.panelName || 'Panel'
    console.error(`[PanelErrorBoundary:${label}] Caught error:`, error.message)
    this.props.onError?.(error)

    // Auto-retry with backoff (2s, 4s, 8s)
    if (this.state.retryCount < 3) {
      const delay = 2000 * Math.pow(2, this.state.retryCount)
      this.retryTimeout = setTimeout(() => {
        this.setState(prev => ({
          hasError: false,
          error: null,
          retryCount: prev.retryCount + 1,
        }))
      }, delay)
    }
  }

  componentWillUnmount(): void {
    if (this.retryTimeout) clearTimeout(this.retryTimeout)
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null, retryCount: 0 })
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children

    const label = this.props.panelName || 'Component'

    return (
      <div className="flex flex-col items-center justify-center p-4 text-center min-h-[120px]">
        <div className="text-white/40 text-sm mb-2">
          {this.state.retryCount < 3
            ? `${label} recovering...`
            : `${label} failed to load`
          }
        </div>
        {this.state.retryCount >= 3 && (
          <button
            onClick={this.handleRetry}
            className="px-3 py-1 text-xs bg-white/10 hover:bg-white/20 text-white/60 rounded transition-colors"
          >
            Retry
          </button>
        )}
      </div>
    )
  }
}

// ============================================================================
// HOOKS
// ============================================================================

/**
 * Hook to catch errors in async functions
 */
export function useErrorHandler() {
  const [error, setError] = React.useState<Error | null>(null)

  const handleError = React.useCallback((e: Error) => {
    console.error('[useErrorHandler]', e)
    setError(e)
  }, [])

  const clearError = React.useCallback(() => {
    setError(null)
  }, [])

  const catchError = React.useCallback(<T,>(promise: Promise<T>): Promise<T | null> => {
    return promise.catch((e) => {
      handleError(e)
      return null
    })
  }, [handleError])

  return { error, handleError, clearError, catchError }
}

/**
 * HOC to wrap component with error boundary
 */
export function withErrorBoundary<P extends object>(
  Component: React.ComponentType<P>,
  fallback?: ReactNode
) {
  return function WrappedComponent(props: P) {
    return (
      <ErrorBoundary fallback={fallback}>
        <Component {...props} />
      </ErrorBoundary>
    )
  }
}

export default ErrorBoundary
