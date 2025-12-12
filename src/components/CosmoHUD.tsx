'use client'

/**
 * VAEL - Cosmo HUD Overlay
 *
 * Renders Cosmo UI components over the WorldCanvas.
 * Subscribes to CosmoUIBridge state and renders updates.
 */

import { useEffect, useState, useCallback } from 'react'
import {
  HUDCard,
  ContextBadge,
  ProgressRing,
  StatusIndicator,
} from '@cosmo/renderer-web'
import type { CosmoUIState } from '@/lib/cosmo/CosmoUIBridge'
import { getCosmoUIBridge } from '@/lib/cosmo/CosmoUIBridge'

interface CosmoHUDProps {
  className?: string
}

export function CosmoHUD({ className }: CosmoHUDProps) {
  const [state, setState] = useState<CosmoUIState>({
    hudCards: [],
    badges: [],
    progressRings: [],
    statusIndicators: [],
    activityRings: [],
  })

  const bridge = getCosmoUIBridge()

  useEffect(() => {
    // Get initial state
    setState(bridge.getState())

    // Subscribe to updates
    const unsubscribe = bridge.subscribe((newState) => {
      setState(newState)
    })

    return () => {
      unsubscribe()
    }
  }, [bridge])

  const handleHudCardDismiss = useCallback((id: string) => {
    bridge.removeHudCard(id)
  }, [bridge])

  const handleHudCardAction = useCallback((cardId: string, actionId: string) => {
    console.log(`[CosmoHUD] Action: ${actionId} on card ${cardId}`)
    // Handle actions - can be extended for VAEL-specific actions
  }, [])

  const handleBadgeDismiss = useCallback((id: string) => {
    bridge.removeBadge(id)
  }, [bridge])

  return (
    <div
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: 100,
      }}
    >
      {/* HUD Cards */}
      {state.hudCards.map((card) => (
        <HUDCard
          key={card.id}
          card={card}
          onDismiss={handleHudCardDismiss}
          onAction={handleHudCardAction}
        />
      ))}

      {/* Context Badges */}
      {state.badges.map((badge) => (
        <ContextBadge
          key={badge.id}
          badge={badge}
          onDismiss={handleBadgeDismiss}
        />
      ))}

      {/* Progress Rings */}
      {state.progressRings.map((ring) => (
        <ProgressRing
          key={ring.id}
          ring={ring}
        />
      ))}

      {/* Status Indicators */}
      {state.statusIndicators.map((indicator) => (
        <StatusIndicator
          key={indicator.id}
          indicator={indicator}
        />
      ))}
    </div>
  )
}

/**
 * Hook to use CosmoUI Bridge in components
 */
export function useCosmoUI() {
  const bridge = getCosmoUIBridge()

  const notify = useCallback((
    title: string,
    content: string,
    options?: {
      variant?: 'neutral' | 'info' | 'success' | 'warning' | 'error'
      icon?: 'none' | 'info' | 'check' | 'alert' | 'error' | 'bell'
      autoHide?: number
    }
  ) => {
    bridge.addHudCard({
      title,
      content,
      variant: options?.variant || 'info',
      icon: options?.icon || 'info',
      autoHideAfterSeconds: options?.autoHide || 5,
      dismissible: true,
      position: 'bottom-right',
    })
  }, [bridge])

  const showBadge = useCallback((
    id: string,
    label: string,
    variant: 'neutral' | 'info' | 'success' | 'warning' | 'error' = 'neutral'
  ) => {
    bridge.addBadge({
      id,
      label,
      variant,
      position: 'top-right',
    })
  }, [bridge])

  const setProgress = useCallback((
    id: string,
    value: number,
    label?: string
  ) => {
    bridge.setProgressRing({
      id,
      value: Math.max(0, Math.min(100, value)),
      showValue: true,
      label,
    })
  }, [bridge])

  const clear = useCallback(() => {
    bridge.clearAll()
  }, [bridge])

  return {
    notify,
    showBadge,
    setProgress,
    clear,
    bridge,
  }
}

export default CosmoHUD
