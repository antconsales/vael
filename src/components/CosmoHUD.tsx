'use client'

/**
 * VAEL - Cosmo HUD Overlay
 *
 * Renders Cosmo UI components over the WorldCanvas.
 * Subscribes to CosmoUIBridge state and renders updates.
 *
 * Phase 4 enhancements:
 * - Animated entry/exit for HUD cards (slide + fade)
 * - Stacking animations with vertical offset
 * - Auto-dismiss progress bar countdown
 */

import { useEffect, useState, useCallback, useRef } from 'react'
import {
  HUDCard,
  ContextBadge,
  ProgressRing,
  StatusIndicator,
} from '@cosmo/renderer-web'
import type { HUDCard as HUDCardType } from '@cosmo/core-schema'
import type { CosmoUIState } from '@/lib/cosmo/CosmoUIBridge'
import { getCosmoUIBridge } from '@/lib/cosmo/CosmoUIBridge'

// ============================================================================
// ANIMATION TRACKING
// ============================================================================

/** Tracks card lifecycle for entry/exit animations */
interface CardAnimState {
  createdAt: number
  autoHideMs: number | null
  exiting: boolean
}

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

  // Track animation state per card
  const cardAnimStates = useRef<Map<string, CardAnimState>>(new Map())
  // Track cards that are animating out (kept in DOM until animation completes)
  const [exitingCards, setExitingCards] = useState<HUDCardType[]>([])

  const bridge = getCosmoUIBridge()

  useEffect(() => {
    setState(bridge.getState())

    let prevCardIds = new Set(bridge.getState().hudCards.map(c => c.id))

    const unsubscribe = bridge.subscribe((newState) => {
      const newCardIds = new Set(newState.hudCards.map(c => c.id))

      // Detect new cards → track creation time
      for (const card of newState.hudCards) {
        if (!prevCardIds.has(card.id) && !cardAnimStates.current.has(card.id)) {
          cardAnimStates.current.set(card.id, {
            createdAt: Date.now(),
            autoHideMs: card.autoHideAfterSeconds ? card.autoHideAfterSeconds * 1000 : null,
            exiting: false,
          })
        }
      }

      // Detect removed cards → animate exit
      for (const prevId of prevCardIds) {
        if (!newCardIds.has(prevId)) {
          const animState = cardAnimStates.current.get(prevId)
          if (animState) {
            animState.exiting = true
          }
          // Find the card data from previous state to render during exit
          const removedCard = state.hudCards.find(c => c.id === prevId)
          if (removedCard) {
            setExitingCards(prev => [...prev, removedCard])
            // Remove from DOM after exit animation completes
            setTimeout(() => {
              setExitingCards(prev => prev.filter(c => c.id !== prevId))
              cardAnimStates.current.delete(prevId)
            }, 400)
          }
        }
      }

      prevCardIds = newCardIds
      setState(newState)
    })

    return () => {
      unsubscribe()
    }
  }, [bridge]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleHudCardDismiss = useCallback((id: string) => {
    bridge.removeHudCard(id)
  }, [bridge])

  const handleHudCardAction = useCallback((cardId: string, actionId: string) => {
    console.log(`[CosmoHUD] Action: ${actionId} on card ${cardId}`)
  }, [])

  // Announce new cards to screen readers
  const handleNewCardAnnounce = useCallback((_card: HUDCardType) => {
    // The aria-live region on the container handles this automatically
  }, [])

  const handleBadgeDismiss = useCallback((id: string) => {
    bridge.removeBadge(id)
  }, [bridge])

  // All visible cards: active + exiting
  const allCards = [
    ...state.hudCards,
    ...exitingCards.filter(ec => !state.hudCards.some(c => c.id === ec.id)),
  ]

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
      {/* Inline keyframes for card animations */}
      <style>{`
        @keyframes cosmoCardSlideIn {
          from { opacity: 0; transform: translateX(40px) scale(0.95); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        @keyframes cosmoCardSlideOut {
          from { opacity: 1; transform: translateX(0) scale(1); }
          to { opacity: 0; transform: translateX(40px) scale(0.9); }
        }
        @keyframes cosmoBadgePop {
          0% { opacity: 0; transform: scale(0.6); }
          70% { transform: scale(1.05); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes cosmoProgressShrink {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>

      {/* HUD Cards — stacked with animation */}
      <div
        aria-live="polite"
        aria-label="Notifiche"
        style={{
          position: 'absolute',
          bottom: 16,
          right: 16,
          display: 'flex',
          flexDirection: 'column-reverse',
          gap: 8,
          pointerEvents: 'auto',
        }}
      >
        {allCards.map((card, index) => {
          const animState = cardAnimStates.current.get(card.id)
          const isExiting = animState?.exiting ?? false

          return (
            <div
              key={card.id}
              role={card.dismissible ? 'alert' : undefined}
              style={{
                animation: isExiting
                  ? 'cosmoCardSlideOut 0.35s ease-in forwards'
                  : 'cosmoCardSlideIn 0.35s ease-out backwards',
                animationDelay: isExiting ? '0ms' : `${index * 60}ms`,
              }}
            >
              <HUDCard
                card={card}
                onDismiss={handleHudCardDismiss}
                onAction={handleHudCardAction}
              />
              {/* Auto-dismiss progress bar */}
              {animState?.autoHideMs && !isExiting && (
                <div
                  style={{
                    height: 2,
                    borderRadius: 1,
                    marginTop: 2,
                    overflow: 'hidden',
                    background: 'rgba(255,255,255,0.06)',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      background: 'rgba(255,255,255,0.25)',
                      animation: `cosmoProgressShrink ${animState.autoHideMs}ms linear forwards`,
                      animationDelay: '0ms',
                    }}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Context Badges — with pop animation */}
      {state.badges.map((badge, index) => (
        <div
          key={badge.id}
          style={{
            animation: 'cosmoBadgePop 0.3s ease-out backwards',
            animationDelay: `${index * 80}ms`,
          }}
        >
          <ContextBadge
            badge={badge}
            onDismiss={handleBadgeDismiss}
          />
        </div>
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
