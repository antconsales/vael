'use client'

/**
 * VAEL - useLineage Hook
 *
 * Fetches lineage tree data for a selected Anima from /api/kronos?view=lineage.
 */

import { useState, useEffect, useCallback, useRef } from 'react'

// ============================================================================
// TYPES
// ============================================================================

export interface LineageTreeNode {
  id: string
  name: string
  generation: number
  hue: number
  isAlive: boolean
  children: LineageTreeNode[]
  stats: {
    fitness: number
    offspringCount: number
    mutations: string[]
  }
}

export interface LineageInfo {
  id: string
  rootName: string
  status: 'thriving' | 'stable' | 'declining' | 'extinct'
  livingMembers: number
  totalMembers: number
  maxGeneration: number
  survivalScore: number
}

export interface AncestorNode {
  id: string
  name: string
  generation: number
  hue: number
  isAlive: boolean
}

export interface UseLineageReturn {
  tree: LineageTreeNode | null
  lineageInfo: LineageInfo | null
  ancestors: AncestorNode[]
  isLoading: boolean
  error: string | null
  refresh: () => void
}

// ============================================================================
// HOOK
// ============================================================================

export function useLineage(animaId: string | null): UseLineageReturn {
  const [tree, setTree] = useState<LineageTreeNode | null>(null)
  const [lineageInfo, setLineageInfo] = useState<LineageInfo | null>(null)
  const [ancestors, setAncestors] = useState<AncestorNode[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const fetchLineage = useCallback(async () => {
    if (!animaId) {
      setTree(null)
      setLineageInfo(null)
      setAncestors([])
      return
    }

    setIsLoading(true)
    try {
      const res = await fetch(`/api/kronos?view=lineage&id=${animaId}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      if (!mountedRef.current) return

      if (json.success && json.data) {
        setTree(json.data.tree || null)
        setLineageInfo(json.data.lineage || null)
        setAncestors(json.data.ancestors || [])
        setError(null)
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to fetch lineage')
      }
    } finally {
      if (mountedRef.current) setIsLoading(false)
    }
  }, [animaId])

  useEffect(() => {
    mountedRef.current = true
    fetchLineage()
    return () => { mountedRef.current = false }
  }, [fetchLineage])

  return {
    tree,
    lineageInfo,
    ancestors,
    isLoading,
    error,
    refresh: fetchLineage,
  }
}
