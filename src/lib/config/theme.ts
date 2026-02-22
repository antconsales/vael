/**
 * VAEL - Centralized Theme Constants
 *
 * All reusable color constants extracted from components.
 * Reference via THEME.colors.* instead of hardcoding hex/rgba values.
 */

// ============================================================================
// CORE PALETTE
// ============================================================================

export const THEME = {
  colors: {
    /** Main dark background used throughout the app */
    background: '#0a0a0f',

    /** Energy indicator thresholds */
    energy: {
      high: '#22c55e',    // green-500 — energy > 50%
      medium: '#eab308',  // yellow-500 — energy 20-50%
      low: '#ef4444',     // red-500 — energy < 20%
    },

    /** Deep zoom level backgrounds */
    deepZoom: {
      physical: '#0a0a1a',
      cellular: '#0a1a0f',
      neural: '#150a1f',
      memory: '#1a140a',
      dream: '#0f0a1a',
      quantum: '#0a0a0a',
    },

    /** Memory event type colors (used in DeepZoomOverlay) */
    memoryEvents: {
      social: '#3498DB',
      survival: '#27AE60',
      danger: '#E74C3C',
      discovery: '#F39C12',
      emotional: '#9B59B6',
      cultural: '#FFD700',
    },

    /** Stat indicator colors */
    stats: {
      green: '#22c55e',
      blue: '#3b82f6',
      purple: '#a855f7',
      amber: '#f59e0b',
    },

    /** Canvas vignette and overlay defaults */
    canvas: {
      vignette: 'rgba(0, 0, 0, 0.6)',
      textLight: 'rgba(255, 255, 255, 0.3)',
      textSubtle: 'rgba(255, 255, 255, 0.1)',
      muted: '#888',
    },
  },
} as const

/** Helper to get energy color based on percentage */
export function getEnergyColor(energy: number): string {
  if (energy > 50) return THEME.colors.energy.high
  if (energy > 20) return THEME.colors.energy.medium
  return THEME.colors.energy.low
}
