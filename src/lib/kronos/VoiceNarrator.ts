/**
 * KRONOS - Voice Narrator
 *
 * Text-to-speech system for narrating VAEL events.
 * Uses Web Speech API (free, built into browsers).
 *
 * Provides a documentary-style voice experience.
 */

import { NarrativeSegment, NarrativeTone } from './types'

// ============================================================================
// TYPES
// ============================================================================

export interface VoiceSettings {
  /** Speech rate (0.1 to 10, default 1) */
  rate: number
  /** Pitch (0 to 2, default 1) */
  pitch: number
  /** Volume (0 to 1, default 1) */
  volume: number
  /** Preferred voice name (or null for default) */
  voiceName: string | null
  /** Language (default 'en-US') */
  language: string
  /** Is voice enabled? */
  enabled: boolean
}

export interface VoiceNarratorState {
  /** Is currently speaking? */
  isSpeaking: boolean
  /** Current text being spoken */
  currentText: string
  /** Queue of texts to speak */
  queue: NarrativeSegment[]
  /** Available voices */
  availableVoices: string[]
  /** Current settings */
  settings: VoiceSettings
}

// ============================================================================
// DEFAULT SETTINGS
// ============================================================================

const DEFAULT_SETTINGS: VoiceSettings = {
  rate: 0.9,          // Slightly slower for documentary feel
  pitch: 0.95,        // Slightly lower pitch
  volume: 0.8,
  voiceName: null,    // Use system default
  language: 'en-US',
  enabled: true,
}

// Tone-based voice adjustments
const TONE_ADJUSTMENTS: Record<NarrativeTone, Partial<VoiceSettings>> = {
  neutral: { rate: 0.9, pitch: 1.0 },
  wonder: { rate: 0.85, pitch: 1.1 },
  tension: { rate: 1.1, pitch: 1.0 },
  joy: { rate: 0.95, pitch: 1.15 },
  sorrow: { rate: 0.75, pitch: 0.85 },
  mystery: { rate: 0.8, pitch: 0.9 },
  epic: { rate: 0.85, pitch: 1.05 },
  intimate: { rate: 0.8, pitch: 0.95 },
}

// ============================================================================
// VOICE NARRATOR CLASS
// ============================================================================

export class VoiceNarrator {
  private synth: SpeechSynthesis | null = null
  private settings: VoiceSettings
  private queue: NarrativeSegment[] = []
  private isSpeaking: boolean = false
  private currentText: string = ''
  private availableVoices: SpeechSynthesisVoice[] = []
  private isInitialized: boolean = false

  constructor(settings?: Partial<VoiceSettings>) {
    this.settings = { ...DEFAULT_SETTINGS, ...settings }
  }

  /**
   * Initialize the narrator.
   * Must be called after component mount (needs browser APIs).
   */
  async initialize(): Promise<boolean> {
    // Check if running in browser
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      console.warn('VoiceNarrator: Speech synthesis not available')
      return false
    }

    this.synth = window.speechSynthesis

    // Load voices (may be async in some browsers)
    return new Promise<boolean>((resolve) => {
      const loadVoices = () => {
        this.availableVoices = this.synth!.getVoices()

        // Find a good documentary-style voice
        if (!this.settings.voiceName) {
          this.selectBestVoice()
        }

        this.isInitialized = true
        resolve(true)
      }

      // Some browsers need this event
      if (this.synth && this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = loadVoices
      }

      // Also try immediately
      setTimeout(loadVoices, 100)
    })
  }

  /**
   * Get current state.
   */
  getState(): VoiceNarratorState {
    return {
      isSpeaking: this.isSpeaking,
      currentText: this.currentText,
      queue: [...this.queue],
      availableVoices: this.availableVoices.map(v => v.name),
      settings: { ...this.settings },
    }
  }

  /**
   * Speak a narrative segment.
   */
  speak(segment: NarrativeSegment): void {
    if (!this.settings.enabled || !this.synth) return

    this.queue.push(segment)
    this.processQueue()
  }

  /**
   * Speak text directly.
   */
  speakText(text: string, tone: NarrativeTone = 'neutral'): void {
    if (!this.settings.enabled || !this.synth) return

    const segment: NarrativeSegment = {
      id: `direct_${Date.now()}`,
      text,
      duration: 5,
      tone,
      eventId: null,
      priority: 50,
      timestamp: Date.now(),
    }

    this.speak(segment)
  }

  /**
   * Stop speaking immediately.
   */
  stop(): void {
    if (this.synth) {
      this.synth.cancel()
    }
    this.isSpeaking = false
    this.currentText = ''
    this.queue = []
  }

  /**
   * Pause speaking.
   */
  pause(): void {
    if (this.synth) {
      this.synth.pause()
    }
  }

  /**
   * Resume speaking.
   */
  resume(): void {
    if (this.synth) {
      this.synth.resume()
    }
  }

  /**
   * Update settings.
   */
  updateSettings(settings: Partial<VoiceSettings>): void {
    this.settings = { ...this.settings, ...settings }
  }

  /**
   * Set specific voice by name.
   */
  setVoice(voiceName: string): boolean {
    const voice = this.availableVoices.find(v => v.name === voiceName)
    if (voice) {
      this.settings.voiceName = voiceName
      return true
    }
    return false
  }

  /**
   * Get available voices.
   */
  getVoices(): SpeechSynthesisVoice[] {
    return [...this.availableVoices]
  }

  /**
   * Enable/disable voice.
   */
  setEnabled(enabled: boolean): void {
    this.settings.enabled = enabled
    if (!enabled) {
      this.stop()
    }
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private selectBestVoice(): void {
    // Priority order for documentary-style voices
    const preferredVoices = [
      'Google UK English Male',
      'Daniel',           // macOS
      'Microsoft David',  // Windows
      'Google US English',
      'Samantha',         // macOS fallback
    ]

    for (const preferred of preferredVoices) {
      const voice = this.availableVoices.find(v =>
        v.name.toLowerCase().includes(preferred.toLowerCase())
      )
      if (voice) {
        this.settings.voiceName = voice.name
        return
      }
    }

    // Fallback to first English voice
    const englishVoice = this.availableVoices.find(v =>
      v.lang.startsWith('en')
    )
    if (englishVoice) {
      this.settings.voiceName = englishVoice.name
    }
  }

  private processQueue(): void {
    if (this.isSpeaking || this.queue.length === 0 || !this.synth) return

    const segment = this.queue.shift()!
    this.speakSegment(segment)
  }

  private speakSegment(segment: NarrativeSegment): void {
    if (!this.synth) return

    this.isSpeaking = true
    this.currentText = segment.text

    const utterance = new SpeechSynthesisUtterance(segment.text)

    // Apply base settings
    utterance.rate = this.settings.rate
    utterance.pitch = this.settings.pitch
    utterance.volume = this.settings.volume
    utterance.lang = this.settings.language

    // Apply tone adjustments
    const toneAdjust = TONE_ADJUSTMENTS[segment.tone]
    if (toneAdjust.rate) utterance.rate *= toneAdjust.rate
    if (toneAdjust.pitch) utterance.pitch *= toneAdjust.pitch

    // Clamp values
    utterance.rate = Math.max(0.1, Math.min(10, utterance.rate))
    utterance.pitch = Math.max(0, Math.min(2, utterance.pitch))

    // Set voice
    if (this.settings.voiceName) {
      const voice = this.availableVoices.find(v => v.name === this.settings.voiceName)
      if (voice) {
        utterance.voice = voice
      }
    }

    // Event handlers
    utterance.onend = () => {
      this.isSpeaking = false
      this.currentText = ''
      this.processQueue()
    }

    utterance.onerror = (event) => {
      console.warn('VoiceNarrator: Speech error', event.error)
      this.isSpeaking = false
      this.currentText = ''
      this.processQueue()
    }

    // Speak
    this.synth.speak(utterance)
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createVoiceNarrator(settings?: Partial<VoiceSettings>): VoiceNarrator {
  return new VoiceNarrator(settings)
}

// ============================================================================
// REACT HOOK (for convenience)
// ============================================================================

export function useVoiceNarrator(settings?: Partial<VoiceSettings>) {
  // This would be a React hook if we were in a React context
  // For now, export the class and let components manage it
  return createVoiceNarrator(settings)
}
