'use client'

/**
 * VAEL - useMuseum Hook
 *
 * Fetches Museum of Eras data from /api/kronos?view=museum.
 */

import { useState, useEffect, useCallback, useRef } from 'react'

// ============================================================================
// TYPES
// ============================================================================

export interface MuseumEra {
  number: number
  name: string
  startTick: number
  endTick: number | null
  duration: number | null
  startPopulation: number
  endPopulation: number
  maxGeneration: number
  keyEvents: Array<{
    id: string
    type: string
    tick: number
    description: string
    importance: number
    subjects: Array<{ id: string; name: string }>
  }>
  notableAnimae: Array<{
    id: string
    name: string
    reason: string
    generation: number
    category: string
    traits: string[]
    descendantsCount: number
  }>
  newTraits: string[]
  biomesColonized: string[]
}

export interface MuseumLegend {
  id: string
  name: string
  reason: string
  generation: number
  bornAt: number
  transcendedAt: number | null
  category: string
  traits: string[]
  descendantsCount: number
}

export interface EvolutionMilestone {
  trait: string
  traitName: string
  firstAppearanceTick: number
  pioneerId: string
  pioneerName: string
  category: string
}

export interface PopulationRecord {
  tick: number
  population: number
}

export interface MuseumStatistics {
  totalBirths: number
  totalTranscendences: number
  peakPopulation: number
  peakPopulationTick: number
  longestLivedAnima: { id: string; name: string; lifespan: number } | null
  uniqueTraitsEvolved: number
  averageLifespan: number
}

export interface UseMuseumReturn {
  eras: MuseumEra[]
  legends: MuseumLegend[]
  evolutionMilestones: EvolutionMilestone[]
  populationHistory: PopulationRecord[]
  statistics: MuseumStatistics | null
  currentEra: number
  isLoading: boolean
  error: string | null
  refresh: () => void
}

// ============================================================================
// HOOK
// ============================================================================

export function useMuseum(): UseMuseumReturn {
  const [eras, setEras] = useState<MuseumEra[]>([])
  const [legends, setLegends] = useState<MuseumLegend[]>([])
  const [evolutionMilestones, setEvolutionMilestones] = useState<EvolutionMilestone[]>([])
  const [populationHistory, setPopulationHistory] = useState<PopulationRecord[]>([])
  const [statistics, setStatistics] = useState<MuseumStatistics | null>(null)
  const [currentEra, setCurrentEra] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const fetchMuseum = useCallback(async () => {
    try {
      const res = await fetch('/api/kronos?view=museum')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      if (!mountedRef.current) return

      if (json.success && json.data) {
        setEras(json.data.eras || [])
        setLegends(json.data.legends || [])
        setEvolutionMilestones(json.data.evolutionMilestones || [])
        setPopulationHistory(json.data.populationHistory || [])
        setStatistics(json.data.statistics || null)
        setCurrentEra(json.data.currentEra || 0)
        setError(null)
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to fetch museum data')
      }
    } finally {
      if (mountedRef.current) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    fetchMuseum()
    return () => { mountedRef.current = false }
  }, [fetchMuseum])

  return {
    eras,
    legends,
    evolutionMilestones,
    populationHistory,
    statistics,
    currentEra,
    isLoading,
    error,
    refresh: fetchMuseum,
  }
}
