/**
 * VAEL - useTimeline Hook Tests
 *
 * Tests data transformations, filtering, edge cases,
 * and cleanup on unmount.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useTimeline, TimelineEvent, TimelineEra, TimelineLegend } from '../useTimeline'

// ============================================================================
// MOCK DATA
// ============================================================================

const mockEvents: TimelineEvent[] = [
  { id: 'e1', type: 'birth', importance: 3, tick: 100, narrated: false },
  { id: 'e2', type: 'era_change', importance: 5, tick: 200, narrated: true },
  { id: 'e3', type: 'bond_formed', importance: 4, tick: 300, narrated: false },
  { id: 'e4', type: 'mutation', importance: 3, tick: 400, narrated: false },
  { id: 'e5', type: 'transcendence', importance: 5, tick: 500, narrated: true },
  { id: 'e6', type: 'migration', importance: 3, tick: 600, narrated: false },
]

const mockEras: TimelineEra[] = [
  {
    number: 1, name: 'Genesis', startTick: 0, endTick: 10000,
    duration: 10000, startPopulation: 10, endPopulation: 25,
    maxGeneration: 5, keyEvents: [], notableAnimae: [],
    newTraits: ['photosynthesis'], biomesColonized: ['forest'],
  },
]

const mockLegends: TimelineLegend[] = [
  {
    id: 'l1', name: 'Elder Alpha', reason: 'First to reach gen 10',
    generation: 10, bornAt: 50, transcendedAt: 5000, category: 'elder',
    traits: ['wisdom', 'resilience'], descendantsCount: 42,
  },
]

function createMockResponse(overrides: Record<string, unknown> = {}) {
  return {
    success: true,
    data: {
      timeline: {
        events: mockEvents,
        eras: mockEras,
        legends: mockLegends,
        ...overrides,
      },
    },
  }
}

// ============================================================================
// TESTS
// ============================================================================

describe('useTimeline', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => createMockResponse(),
    } as Response)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // --------------------------------------------------------------------------
  // Data Fetching
  // --------------------------------------------------------------------------

  describe('data fetching', () => {
    it('should fetch timeline data on mount', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })

      expect(fetch).toHaveBeenCalledWith('/api/kronos?view=timeline')
      expect(result.current.events).toHaveLength(6)
      expect(result.current.eras).toHaveLength(1)
      expect(result.current.legends).toHaveLength(1)
    })

    it('should start in loading state', () => {
      const { result } = renderHook(() => useTimeline())
      expect(result.current.isLoading).toBe(true)
    })

    it('should handle fetch error', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

      const { result } = renderHook(() => useTimeline())

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })

      expect(result.current.error).toBe('Network error')
      expect(result.current.events).toHaveLength(0)
    })

    it('should handle HTTP error status', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({}),
      } as Response)

      const { result } = renderHook(() => useTimeline())

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })

      expect(result.current.error).toBe('HTTP 500')
    })
  })

  // --------------------------------------------------------------------------
  // Filtering
  // --------------------------------------------------------------------------

  describe('filtering', () => {
    it('should default to all filter', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.filter).toBe('all')
      expect(result.current.events).toHaveLength(6)
    })

    it('should filter births events', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      act(() => { result.current.setFilter('births') })

      // births filter includes: birth, transcendence, first_of_kind
      const types = result.current.events.map(e => e.type)
      expect(types).toContain('birth')
      expect(types).toContain('transcendence')
      expect(types).not.toContain('era_change')
      expect(types).not.toContain('mutation')
    })

    it('should filter eras events', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      act(() => { result.current.setFilter('eras') })

      const types = result.current.events.map(e => e.type)
      expect(types).toContain('era_change')
      expect(types).not.toContain('birth')
    })

    it('should filter bonds events', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      act(() => { result.current.setFilter('bonds') })

      const types = result.current.events.map(e => e.type)
      expect(types).toContain('bond_formed')
      expect(types).not.toContain('mutation')
    })

    it('should filter evolution events', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      act(() => { result.current.setFilter('evolution') })

      const types = result.current.events.map(e => e.type)
      expect(types).toContain('mutation')
      expect(types).toContain('migration')
      expect(types).not.toContain('birth')
    })

    it('should reset to all', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      act(() => { result.current.setFilter('births') })
      expect(result.current.events.length).toBeLessThan(6)

      act(() => { result.current.setFilter('all') })
      expect(result.current.events).toHaveLength(6)
    })
  })

  // --------------------------------------------------------------------------
  // Edge Cases
  // --------------------------------------------------------------------------

  describe('edge cases', () => {
    it('should handle empty data', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => createMockResponse({ events: [], eras: [], legends: [] }),
      } as Response)

      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.events).toHaveLength(0)
      expect(result.current.eras).toHaveLength(0)
      expect(result.current.legends).toHaveLength(0)
      expect(result.current.error).toBeNull()
    })

    it('should handle missing fields gracefully', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { timeline: {} } }),
      } as Response)

      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.events).toHaveLength(0)
      expect(result.current.eras).toHaveLength(0)
      expect(result.current.legends).toHaveLength(0)
    })

    it('should handle response with success=false', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ success: false }),
      } as Response)

      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      // Should keep empty defaults since success is false
      expect(result.current.events).toHaveLength(0)
    })
  })

  // --------------------------------------------------------------------------
  // Polling & Refresh
  // --------------------------------------------------------------------------

  describe('polling and refresh', () => {
    it('should set up polling interval', () => {
      const setIntervalSpy = vi.spyOn(globalThis, 'setInterval')

      renderHook(() => useTimeline())

      // Should set up a 15s polling interval
      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 15000)
      setIntervalSpy.mockRestore()
    })

    it('should support manual refresh', async () => {
      const { result } = renderHook(() => useTimeline())

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      const callsBefore = (fetch as any).mock.calls.length

      await act(async () => { result.current.refresh() })

      expect((fetch as any).mock.calls.length).toBeGreaterThan(callsBefore)
    })
  })

  // --------------------------------------------------------------------------
  // Cleanup
  // --------------------------------------------------------------------------

  describe('cleanup', () => {
    it('should clear interval on unmount', () => {
      const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval')

      const { unmount } = renderHook(() => useTimeline())

      unmount()

      expect(clearIntervalSpy).toHaveBeenCalled()
      clearIntervalSpy.mockRestore()
    })

    it('should not update state after unmount', async () => {
      let resolvePromise: (value: any) => void
      vi.spyOn(globalThis, 'fetch').mockReturnValue(
        new Promise(resolve => { resolvePromise = resolve })
      )

      const { unmount } = renderHook(() => useTimeline())

      unmount()

      // Resolve after unmount — should not cause errors
      resolvePromise!({ ok: true, json: async () => createMockResponse() })
    })
  })
})
