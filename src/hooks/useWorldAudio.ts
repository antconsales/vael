/**
 * useWorldAudio - React hook for the eternal audio system
 *
 * The universe always sings. This hook allows React components
 * to interact with the audio system without ever stopping it.
 *
 * Usage:
 *   const { isPlaying, isMuted, volume, toggleMute, setVolume } = useWorldAudio()
 *
 * The audio initializes on first user interaction and never stops.
 */

'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { getWorldAudio, WorldAudio, WorldState } from '@/lib/audio/WorldAudio'

interface UseWorldAudioReturn {
  // State
  isInitialized: boolean
  isPlaying: boolean
  isMuted: boolean
  volume: number

  // Controls
  init: () => Promise<boolean>
  toggleMute: () => void
  setVolume: (volume: number) => void

  // World state updates
  updateWorld: (state: WorldState) => void

  // Events
  playBirth: (pos: { x: number; y: number }) => void
  playDeath: (pos: { x: number; y: number }) => void
  playDiscovery: (pos: { x: number; y: number }) => void
  playTranscendence: (pos: { x: number; y: number }) => void
  playAurora: (duration?: number) => void
}

export function useWorldAudio(): UseWorldAudioReturn {
  const audioRef = useRef<WorldAudio | null>(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolumeState] = useState(0.4)

  // Get singleton on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      audioRef.current = getWorldAudio()

      // Sync state from existing instance
      if (audioRef.current) {
        setIsInitialized(audioRef.current.isActive)
        setIsMuted(audioRef.current.muted)
        setVolumeState(audioRef.current.volume)
        setIsPlaying(audioRef.current.state === 'running')
      }
    }
  }, [])

  // Initialize audio - must be called after user interaction
  const init = useCallback(async () => {
    if (!audioRef.current) {
      audioRef.current = getWorldAudio()
    }

    const success = await audioRef.current.init()

    if (success) {
      setIsInitialized(true)
      setIsPlaying(true)
      console.log('[useWorldAudio] Audio initialized')
    }

    return success
  }, [])

  // Toggle mute
  const toggleMute = useCallback(() => {
    if (!audioRef.current) return

    audioRef.current.toggleMute()
    setIsMuted(audioRef.current.muted)
  }, [])

  // Set volume
  const setVolume = useCallback((newVolume: number) => {
    if (!audioRef.current) return

    audioRef.current.setVolume(newVolume)
    setVolumeState(newVolume)
  }, [])

  // Update world state
  const updateWorld = useCallback((state: WorldState) => {
    if (!audioRef.current || !isInitialized) return
    audioRef.current.update(state)
  }, [isInitialized])

  // Event sounds
  const playBirth = useCallback((pos: { x: number; y: number }) => {
    if (!audioRef.current || !isInitialized) return
    audioRef.current.playBirth(pos)
  }, [isInitialized])

  const playDeath = useCallback((pos: { x: number; y: number }) => {
    if (!audioRef.current || !isInitialized) return
    audioRef.current.playDeath(pos)
  }, [isInitialized])

  const playDiscovery = useCallback((pos: { x: number; y: number }) => {
    if (!audioRef.current || !isInitialized) return
    audioRef.current.playDiscovery(pos)
  }, [isInitialized])

  const playTranscendence = useCallback((pos: { x: number; y: number }) => {
    if (!audioRef.current || !isInitialized) return
    audioRef.current.playTranscendence(pos)
  }, [isInitialized])

  const playAurora = useCallback((duration: number = 10) => {
    if (!audioRef.current || !isInitialized) return
    audioRef.current.playAurora(duration)
  }, [isInitialized])

  // Handle tab visibility - resume context when tab becomes visible
  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible' && audioRef.current && isInitialized) {
        await audioRef.current.resume()
        setIsPlaying(audioRef.current.state === 'running')
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [isInitialized])

  return {
    isInitialized,
    isPlaying,
    isMuted,
    volume,
    init,
    toggleMute,
    setVolume,
    updateWorld,
    playBirth,
    playDeath,
    playDiscovery,
    playTranscendence,
    playAurora,
  }
}

/**
 * Auto-initializing hook - starts audio on first user interaction
 *
 * Chrome autoplay policy requires REAL user gestures:
 * - click, mousedown, pointerdown, pointerup
 * - keydown, keyup
 * - touchstart, touchend
 *
 * mousemove/mouseenter do NOT count as user gestures!
 */
export function useWorldAudioAutoStart(): UseWorldAudioReturn {
  const audio = useWorldAudio()
  const initAttempted = useRef(false)
  const listenersAdded = useRef(false)

  useEffect(() => {
    // Skip if already initialized or listeners already added
    if (audio.isInitialized || listenersAdded.current) return

    const initOnInteraction = async () => {
      if (initAttempted.current) return
      initAttempted.current = true

      console.log('[useWorldAudio] User gesture detected, initializing audio...')

      try {
        const success = await audio.init()
        console.log('[useWorldAudio] Audio init result:', success)

        if (success) {
          removeListeners()
        } else {
          initAttempted.current = false
        }
      } catch (e) {
        console.error('[useWorldAudio] Init error:', e)
        initAttempted.current = false
      }
    }

    const removeListeners = () => {
      // Real user gestures only (Chrome autoplay policy)
      document.removeEventListener('click', initOnInteraction)
      document.removeEventListener('mousedown', initOnInteraction)
      document.removeEventListener('pointerdown', initOnInteraction)
      document.removeEventListener('keydown', initOnInteraction)
      document.removeEventListener('touchstart', initOnInteraction)
      document.removeEventListener('touchend', initOnInteraction)
      listenersAdded.current = false
    }

    // Only REAL user gestures that satisfy Chrome autoplay policy
    console.log('[useWorldAudio] Waiting for user gesture to enable audio...')
    document.addEventListener('click', initOnInteraction)
    document.addEventListener('mousedown', initOnInteraction)
    document.addEventListener('pointerdown', initOnInteraction)
    document.addEventListener('keydown', initOnInteraction)
    document.addEventListener('touchstart', initOnInteraction)
    document.addEventListener('touchend', initOnInteraction)
    listenersAdded.current = true

    return removeListeners
  }, [audio.isInitialized, audio.init])

  return audio
}

export default useWorldAudio
