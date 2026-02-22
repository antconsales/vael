/**
 * VAEL - useLineage Hook Tests
 *
 * Tests data transformations, edge cases (empty data, missing fields),
 * and cleanup on unmount.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useLineage, LineageTreeNode, LineageInfo, AncestorNode } from '../useLineage'

// ============================================================================
// MOCK DATA
// ============================================================================

const mockTree: LineageTreeNode = {
  id: 'root',
  name: 'Alpha Prime',
  generation: 0,
  hue: 180,
  isAlive: false,
  children: [
    {
      id: 'child1',
      name: 'Beta',
      generation: 1,
      hue: 200,
      isAlive: true,
      children: [],
      stats: { fitness: 0.8, offspringCount: 2, mutations: ['speed'] },
    },
    {
      id: 'child2',
      name: 'Gamma',
      generation: 1,
      hue: 160,
      isAlive: false,
      children: [
        {
          id: 'grandchild1',
          name: 'Delta',
          generation: 2,
          hue: 170,
          isAlive: true,
          children: [],
          stats: { fitness: 0.9, offspringCount: 0, mutations: ['resilience'] },
        },
      ],
      stats: { fitness: 0.7, offspringCount: 1, mutations: [] },
    },
  ],
  stats: { fitness: 0.6, offspringCount: 2, mutations: ['photosynthesis'] },
}

const mockLineageInfo: LineageInfo = {
  id: 'root',
  rootName: 'Alpha Prime',
  status: 'thriving',
  livingMembers: 2,
  totalMembers: 4,
  maxGeneration: 2,
  survivalScore: 0.85,
}

const mockAncestors: AncestorNode[] = [
  { id: 'root', name: 'Alpha Prime', generation: 0, hue: 180, isAlive: false },
  { id: 'child2', name: 'Gamma', generation: 1, hue: 160, isAlive: false },
]

function createMockResponse(overrides: Record<string, unknown> = {}) {
  return {
    success: true,
    data: {
      tree: mockTree,
      lineage: mockLineageInfo,
      ancestors: mockAncestors,
      ...overrides,
    },
  }
}

// ============================================================================
// TESTS
// ============================================================================

describe('useLineage', () => {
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
    it('should fetch lineage data when animaId is provided', async () => {
      const { result } = renderHook(() => useLineage('anima-123'))

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })

      expect(fetch).toHaveBeenCalledWith('/api/kronos?view=lineage&id=anima-123')
      expect(result.current.tree).toEqual(mockTree)
      expect(result.current.lineageInfo).toEqual(mockLineageInfo)
      expect(result.current.ancestors).toEqual(mockAncestors)
    })

    it('should not fetch when animaId is null', async () => {
      const { result } = renderHook(() => useLineage(null))

      // Should immediately resolve without fetching
      expect(result.current.isLoading).toBe(false)
      expect(result.current.tree).toBeNull()
      expect(result.current.lineageInfo).toBeNull()
      expect(result.current.ancestors).toHaveLength(0)
      expect(fetch).not.toHaveBeenCalled()
    })

    it('should start in loading state', () => {
      const { result } = renderHook(() => useLineage('anima-1'))
      expect(result.current.isLoading).toBe(true)
    })

    it('should clear error on successful fetch', async () => {
      // First fetch fails
      vi.spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(new Error('Failed'))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => createMockResponse(),
        } as Response)

      const { result, rerender } = renderHook(
        ({ id }) => useLineage(id),
        { initialProps: { id: 'a1' as string | null } },
      )

      await waitFor(() => expect(result.current.isLoading).toBe(false))
      expect(result.current.error).toBe('Failed')

      // Change animaId to trigger re-fetch
      rerender({ id: 'a2' })

      await waitFor(() => {
        expect(result.current.error).toBeNull()
      })
    })
  })

  // --------------------------------------------------------------------------
  // Error Handling
  // --------------------------------------------------------------------------

  describe('error handling', () => {
    it('should handle network error', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

      const { result } = renderHook(() => useLineage('anima-1'))

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.error).toBe('Network error')
      expect(result.current.tree).toBeNull()
    })

    it('should handle HTTP error status', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({}),
      } as Response)

      const { result } = renderHook(() => useLineage('nonexistent'))

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.error).toBe('HTTP 404')
    })

    it('should handle non-Error rejection', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue('string error')

      const { result } = renderHook(() => useLineage('anima-1'))

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.error).toBe('Failed to fetch lineage')
    })
  })

  // --------------------------------------------------------------------------
  // Edge Cases
  // --------------------------------------------------------------------------

  describe('edge cases', () => {
    it('should handle empty data', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: {} }),
      } as Response)

      const { result } = renderHook(() => useLineage('anima-1'))

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.tree).toBeNull()
      expect(result.current.lineageInfo).toBeNull()
      expect(result.current.ancestors).toHaveLength(0)
      expect(result.current.error).toBeNull()
    })

    it('should handle missing tree field', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => createMockResponse({ tree: undefined }),
      } as Response)

      const { result } = renderHook(() => useLineage('anima-1'))

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.tree).toBeNull()
      expect(result.current.lineageInfo).toEqual(mockLineageInfo)
    })

    it('should handle missing ancestors field', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => createMockResponse({ ancestors: undefined }),
      } as Response)

      const { result } = renderHook(() => useLineage('anima-1'))

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      expect(result.current.ancestors).toHaveLength(0)
    })

    it('should handle success=false response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ success: false, error: 'Not found' }),
      } as Response)

      const { result } = renderHook(() => useLineage('anima-1'))

      await waitFor(() => expect(result.current.isLoading).toBe(false))

      // Should not update data when success is false
      expect(result.current.tree).toBeNull()
    })
  })

  // --------------------------------------------------------------------------
  // AnimaId Changes
  // --------------------------------------------------------------------------

  describe('animaId changes', () => {
    it('should refetch when animaId changes', async () => {
      const { result, rerender } = renderHook(
        ({ id }) => useLineage(id),
        { initialProps: { id: 'a1' as string | null } },
      )

      await waitFor(() => expect(result.current.isLoading).toBe(false))
      expect(fetch).toHaveBeenCalledWith('/api/kronos?view=lineage&id=a1')

      rerender({ id: 'a2' })

      await waitFor(() => {
        expect(fetch).toHaveBeenCalledWith('/api/kronos?view=lineage&id=a2')
      })
    })

    it('should clear data when animaId becomes null', async () => {
      const { result, rerender } = renderHook(
        ({ id }) => useLineage(id),
        { initialProps: { id: 'a1' as string | null } },
      )

      await waitFor(() => expect(result.current.isLoading).toBe(false))
      expect(result.current.tree).toEqual(mockTree)

      rerender({ id: null })

      expect(result.current.tree).toBeNull()
      expect(result.current.lineageInfo).toBeNull()
      expect(result.current.ancestors).toHaveLength(0)
    })
  })

  // --------------------------------------------------------------------------
  // Refresh
  // --------------------------------------------------------------------------

  describe('refresh', () => {
    it('should support manual refresh', async () => {
      const { result } = renderHook(() => useLineage('anima-1'))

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
    it('should not update state after unmount', async () => {
      let resolvePromise: (value: any) => void
      vi.spyOn(globalThis, 'fetch').mockReturnValue(
        new Promise(resolve => { resolvePromise = resolve })
      )

      const { result, unmount } = renderHook(() => useLineage('anima-1'))
      expect(result.current.isLoading).toBe(true)

      unmount()

      // Resolve after unmount — should not cause errors
      resolvePromise!({ ok: true, json: async () => createMockResponse() })
    })
  })
})
