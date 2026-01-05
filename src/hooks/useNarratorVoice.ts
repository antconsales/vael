'use client'

/**
 * VAEL - Narrator Voice Hook
 *
 * Uses ElevenLabs AI for cinematic narrator voice (Gandalf-style).
 * Falls back to Web Speech API if ElevenLabs unavailable.
 *
 * Features:
 * - High-quality AI voice (ElevenLabs)
 * - Deep, dramatic narrator voice
 * - Queue system for multiple narrations
 * - Automatic fallback to browser TTS
 * - Character counting for free tier management
 */

import { useCallback, useRef, useEffect, useState } from 'react'

// ElevenLabs Configuration
// Free tier: 10,000 characters/month
// Voice options for deep narrator:
// - "George" (JBFqnCBsd6RMkjVDRZzb) - warm, narrative
// - "Adam" (pNInz6obpgDQGcFmaJgB) - deep, narrative
// - "Daniel" (onwK4e9ZLuTAKqWW03F9) - British, authoritative
const ELEVENLABS_API_KEY = process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY || ''
const ELEVENLABS_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb' // "George" - warm narrator voice
const ELEVENLABS_MODEL = 'eleven_multilingual_v2' // Best quality multilingual model

// Debug: Log API key status on module load
if (typeof window !== 'undefined') {
  console.log('[NarratorVoice] API Key loaded:', ELEVENLABS_API_KEY ? `...${ELEVENLABS_API_KEY.slice(-8)}` : 'NOT FOUND')
  console.log('[NarratorVoice] Using model:', ELEVENLABS_MODEL, 'voice:', ELEVENLABS_VOICE_ID)
}

// Character tracking for free tier
const CHAR_LIMIT_MONTHLY = 10000
const STORAGE_KEY = 'vael_elevenlabs_chars'

function getCharacterUsage(): { used: number; month: number } {
  if (typeof window === 'undefined') return { used: 0, month: new Date().getMonth() }
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored) {
    const data = JSON.parse(stored)
    // Reset if new month
    if (data.month !== new Date().getMonth()) {
      return { used: 0, month: new Date().getMonth() }
    }
    return data
  }
  return { used: 0, month: new Date().getMonth() }
}

function recordCharacterUsage(chars: number) {
  if (typeof window === 'undefined') return
  const current = getCharacterUsage()
  const updated = { used: current.used + chars, month: new Date().getMonth() }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
}

export interface NarratorVoiceConfig {
  /** Voice language ('it' or 'en') */
  language: 'it' | 'en'
  /** Speaking rate (0.1 - 1.0, lower = slower/more dramatic) */
  rate: number
  /** Pitch (0 - 2, lower = deeper voice) */
  pitch: number
  /** Volume (0 - 1) */
  volume: number
  /** Enable voice (can be toggled) */
  enabled: boolean
  /** Use ElevenLabs AI voice (high quality) */
  useElevenLabs: boolean
}

const DEFAULT_CONFIG: NarratorVoiceConfig = {
  language: 'en',      // English by default
  rate: 0.75,          // Slower for dramatic effect
  pitch: 0.6,          // Deep voice
  volume: 0.95,
  enabled: true,
  useElevenLabs: true, // Use ElevenLabs by default when API key available
}

export function useNarratorVoice(config: Partial<NarratorVoiceConfig> = {}) {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config }

  const [isSupported, setIsSupported] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([])
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null)
  const [elevenLabsAvailable, setElevenLabsAvailable] = useState(false)
  const [elevenLabsBlocked, setElevenLabsBlocked] = useState(false) // Track if ElevenLabs blocked us
  const [characterUsage, setCharacterUsage] = useState(0)

  const queueRef = useRef<string[]>([])
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const isProcessingRef = useRef(false)
  const configRef = useRef(mergedConfig)

  // Update config ref when config changes
  useEffect(() => {
    configRef.current = mergedConfig
  }, [mergedConfig])

  // Check browser support and load voices
  useEffect(() => {
    if (typeof window === 'undefined') return

    const synth = window.speechSynthesis
    if (!synth) {
      console.warn('[NarratorVoice] Speech synthesis not supported')
      return
    }

    setIsSupported(true)

    const loadVoices = () => {
      const voices = synth.getVoices()
      setAvailableVoices(voices)

      // Select best ENGLISH voice for narrator effect
      // Priority: Daniel (UK), Google UK Male, Microsoft voices, any English
      const voicePriority = [
        'Daniel',           // macOS UK voice - very good
        'Google UK English Male',
        'Microsoft David',
        'Microsoft Mark',
        'Google US English',
        'Alex',             // macOS US voice
        'Samantha',
      ]

      let bestVoice: SpeechSynthesisVoice | null = null

      // Find by priority
      for (const name of voicePriority) {
        const found = voices.find(v =>
          v.name.toLowerCase().includes(name.toLowerCase()) &&
          v.lang.startsWith('en')
        )
        if (found) {
          bestVoice = found
          break
        }
      }

      // Fallback: any English voice with "premium" or network
      if (!bestVoice) {
        bestVoice = voices.find(v =>
          v.lang.startsWith('en') && (
            v.name.toLowerCase().includes('premium') ||
            v.name.toLowerCase().includes('enhanced') ||
            !v.localService
          )
        ) || voices.find(v => v.lang.startsWith('en')) || null
      }

      if (bestVoice) {
        setSelectedVoice(bestVoice)
        console.log('[NarratorVoice] Selected voice:', bestVoice.name, bestVoice.lang)
      }
    }

    // Load voices (they may be loaded async)
    loadVoices()
    synth.onvoiceschanged = loadVoices

    return () => {
      synth.onvoiceschanged = null
    }
  }, [])

  // Check ElevenLabs availability
  useEffect(() => {
    const hasKey = !!ELEVENLABS_API_KEY
    setElevenLabsAvailable(hasKey)
    const usage = getCharacterUsage()
    setCharacterUsage(usage.used)
    console.log('[NarratorVoice] ElevenLabs:', hasKey ? 'available' : 'no API key')
    console.log('[NarratorVoice] Character usage:', usage.used, '/', CHAR_LIMIT_MONTHLY)
  }, [])

  // ElevenLabs TTS function
  const speakWithElevenLabs = useCallback(async (text: string): Promise<boolean> => {
    if (!ELEVENLABS_API_KEY || elevenLabsBlocked) return false

    // Check character limit
    const usage = getCharacterUsage()
    if (usage.used + text.length > CHAR_LIMIT_MONTHLY) {
      console.warn('[NarratorVoice] ElevenLabs character limit reached, using browser TTS')
      return false
    }

    try {
      // Use the streaming endpoint with output_format for better quality
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': ELEVENLABS_API_KEY,
          },
          body: JSON.stringify({
            text,
            model_id: ELEVENLABS_MODEL, // eleven_multilingual_v2 - best quality
            voice_settings: {
              stability: 0.5,           // Balance between consistency and expressiveness
              similarity_boost: 0.75,   // Stay close to original voice
              style: 0.4,               // Some expressiveness for narration
              use_speaker_boost: true,
            },
          }),
        }
      )

      if (!response.ok) {
        // Handle 401/403 errors silently - ElevenLabs blocked us, disable for this session
        if (response.status === 401 || response.status === 403) {
          console.warn('[NarratorVoice] ElevenLabs blocked, using browser TTS')
          setElevenLabsBlocked(true)
          return false
        }
        // Other errors - just log warning and fall back
        console.warn('[NarratorVoice] ElevenLabs unavailable, using browser TTS')
        return false
      }

      // Record character usage
      recordCharacterUsage(text.length)
      setCharacterUsage(prev => prev + text.length)

      // Play audio
      const audioBlob = await response.blob()
      const audioUrl = URL.createObjectURL(audioBlob)

      return new Promise((resolve) => {
        const audio = new Audio(audioUrl)
        audioRef.current = audio
        audio.volume = configRef.current.volume

        audio.onplay = () => {
          setIsSpeaking(true)
        }

        audio.onended = () => {
          setIsSpeaking(false)
          URL.revokeObjectURL(audioUrl)
          audioRef.current = null
          resolve(true)
        }

        audio.onerror = () => {
          console.error('[NarratorVoice] Audio playback error')
          setIsSpeaking(false)
          URL.revokeObjectURL(audioUrl)
          audioRef.current = null
          resolve(false)
        }

        audio.play().catch(() => {
          resolve(false)
        })
      })
    } catch {
      // Network error or other issue - silently fall back to browser TTS
      return false
    }
  }, [elevenLabsBlocked])

  // Fallback to Web Speech API
  const speakWithWebSpeech = useCallback((text: string): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !isSupported) {
        resolve(false)
        return
      }

      const synth = window.speechSynthesis
      const utterance = new SpeechSynthesisUtterance(text)

      // Apply Gandalf-style voice settings
      if (selectedVoice) {
        utterance.voice = selectedVoice
      }
      utterance.rate = configRef.current.rate
      utterance.pitch = configRef.current.pitch
      utterance.volume = configRef.current.volume

      utterance.onstart = () => {
        setIsSpeaking(true)
        console.log('[NarratorVoice] Web Speech:', text.slice(0, 50) + '...')
      }

      utterance.onend = () => {
        setIsSpeaking(false)
        currentUtteranceRef.current = null
        resolve(true)
      }

      utterance.onerror = (event) => {
        console.error('[NarratorVoice] Speech error:', event.error)
        setIsSpeaking(false)
        currentUtteranceRef.current = null
        resolve(false)
      }

      currentUtteranceRef.current = utterance
      synth.speak(utterance)
    })
  }, [isSupported, selectedVoice])

  // Process queue - tries ElevenLabs first, falls back to Web Speech
  const processQueue = useCallback(async () => {
    if (isProcessingRef.current || queueRef.current.length === 0) return
    isProcessingRef.current = true

    while (queueRef.current.length > 0) {
      const text = queueRef.current.shift()
      if (!text) continue

      // Try ElevenLabs first if enabled and available
      let success = false
      if (configRef.current.useElevenLabs && elevenLabsAvailable) {
        success = await speakWithElevenLabs(text)
      }

      // Fallback to Web Speech
      if (!success && isSupported) {
        await speakWithWebSpeech(text)
      }

      // Small pause between narrations
      await new Promise(r => setTimeout(r, 800))
    }

    isProcessingRef.current = false
  }, [isSupported, elevenLabsAvailable, speakWithElevenLabs, speakWithWebSpeech])

  /**
   * Speak a narration text
   */
  const speak = useCallback((text: string) => {
    if (!configRef.current.enabled || !isSupported) return

    // Clean up text for better speech
    const cleanedText = text
      .replace(/[*_~`]/g, '')  // Remove markdown
      .replace(/\n+/g, '. ')   // Newlines become pauses
      .replace(/\.{2,}/g, '.')  // Multiple dots → single
      .trim()

    if (!cleanedText) return

    // Add to queue
    queueRef.current.push(cleanedText)
    processQueue()
  }, [isSupported, processQueue])

  /**
   * Stop speaking and clear queue
   */
  const stop = useCallback(() => {
    if (typeof window === 'undefined') return

    const synth = window.speechSynthesis
    synth.cancel()
    queueRef.current = []
    setIsSpeaking(false)
    currentUtteranceRef.current = null
  }, [])

  /**
   * Toggle voice enabled/disabled
   */
  const toggle = useCallback(() => {
    configRef.current.enabled = !configRef.current.enabled
    if (!configRef.current.enabled) {
      stop()
    }
    return configRef.current.enabled
  }, [stop])

  return {
    speak,
    stop,
    toggle,
    isSpeaking,
    isSupported,
    isEnabled: mergedConfig.enabled,
    availableVoices,
    selectedVoice,
    // ElevenLabs stats
    elevenLabsAvailable: elevenLabsAvailable && !elevenLabsBlocked,
    characterUsage,
    characterLimit: CHAR_LIMIT_MONTHLY,
  }
}

export default useNarratorVoice
