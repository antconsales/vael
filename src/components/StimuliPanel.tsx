'use client'

/**
 * VAEL - Stimuli Panel
 *
 * Pannello avanzato per applicare stimoli al mondo.
 * Usa il sistema Stimuli creato in lib/engine/Stimuli.ts
 */

import { useState, useCallback } from 'react'
import { StimulusType, STIMULUS_DEFINITIONS } from '@/lib/engine/Stimuli'

// ============================================================================
// CONSTANTS
// ============================================================================

const STIMULUS_ICONS: Record<StimulusType, string> = {
  harmony: '🎵',
  chaos: '🌀',
  warmth: '🔥',
  silence: '🤫',
  light: '☀️',
  gravity: '🌑',
  wind: '💨',
  pulse: '💓',
  memory: '🧠',
  growth: '🌱',
}

const STIMULUS_COLORS: Record<StimulusType, string> = {
  harmony: 'from-blue-500 to-purple-500',
  chaos: 'from-red-500 to-orange-500',
  warmth: 'from-orange-500 to-yellow-500',
  silence: 'from-gray-500 to-slate-500',
  light: 'from-yellow-500 to-amber-500',
  gravity: 'from-purple-500 to-indigo-500',
  wind: 'from-cyan-500 to-blue-500',
  pulse: 'from-pink-500 to-red-500',
  memory: 'from-violet-500 to-purple-500',
  growth: 'from-green-500 to-emerald-500',
}

// ============================================================================
// COMPONENT
// ============================================================================

interface StimuliPanelProps {
  onClose?: () => void
}

export default function StimuliPanel({ onClose }: StimuliPanelProps) {
  const [selectedStimulus, setSelectedStimulus] = useState<StimulusType | null>(null)
  const [intensity, setIntensity] = useState(0.5)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const [isApplying, setIsApplying] = useState(false)
  const [lastResult, setLastResult] = useState<{ success: boolean; message: string } | null>(null)
  const [activeStimuli, setActiveStimuli] = useState<StimulusType[]>([])

  const applyStimulus = useCallback(async () => {
    if (!selectedStimulus) return

    setIsApplying(true)
    setLastResult(null)

    try {
      const response = await fetch('/api/kronos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: selectedStimulus,
          params: {
            intensity,
            position: position || { x: 40, y: 30 }, // Centro mondo se non specificato
            radius: 20 + intensity * 30, // Raggio basato su intensità
          }
        }),
      })

      const data = await response.json()

      if (data.success) {
        setLastResult({ success: true, message: `${STIMULUS_ICONS[selectedStimulus]} Stimolo applicato!` })
        if (!activeStimuli.includes(selectedStimulus)) {
          setActiveStimuli([...activeStimuli, selectedStimulus])
        }
      } else {
        setLastResult({ success: false, message: data.error || 'Errore sconosciuto' })
      }
    } catch (error) {
      setLastResult({ success: false, message: 'Errore di connessione' })
    } finally {
      setIsApplying(false)
    }
  }, [selectedStimulus, intensity, position, activeStimuli])

  const clearStimulus = useCallback(async (type: StimulusType) => {
    try {
      await fetch('/api/kronos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'clear_stimulus', params: { stimulusType: type } }),
      })
      setActiveStimuli(activeStimuli.filter(s => s !== type))
    } catch (error) {
      console.error('Failed to clear stimulus:', error)
    }
  }, [activeStimuli])

  const stimulusTypes = Object.keys(STIMULUS_DEFINITIONS) as StimulusType[]

  return (
    <div className="flex h-full flex-col bg-black/90 backdrop-blur-sm text-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 p-4">
        <h2 className="text-lg font-semibold">Stimoli Ambientali</h2>
        {onClose && (
          <button
            onClick={onClose}
            className="text-white/50 hover:text-white"
          >
            ✕
          </button>
        )}
      </div>

      {/* Stimulus Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3">
          {stimulusTypes.map((type) => {
            const def = STIMULUS_DEFINITIONS[type]
            const isSelected = selectedStimulus === type
            const isActive = activeStimuli.includes(type)

            return (
              <button
                key={type}
                onClick={() => setSelectedStimulus(type)}
                className={`relative rounded-xl p-4 text-left transition-all ${
                  isSelected
                    ? `bg-gradient-to-br ${STIMULUS_COLORS[type]} shadow-lg scale-105`
                    : isActive
                    ? 'bg-white/20 ring-2 ring-white/50'
                    : 'bg-white/5 hover:bg-white/10'
                }`}
              >
                {/* Active indicator */}
                {isActive && (
                  <div className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-green-400 animate-pulse" />
                )}

                <div className="flex items-center gap-2">
                  <span className="text-2xl">{STIMULUS_ICONS[type]}</span>
                  <div>
                    <div className="font-medium capitalize">{type}</div>
                    <div className="text-xs text-white/70">{def.description}</div>
                  </div>
                </div>

                {/* Effects preview */}
                <div className="mt-2 flex flex-wrap gap-1">
                  {Object.entries(def.effects).slice(0, 3).map(([effect, value]) => (
                    <span
                      key={effect}
                      className={`text-xs px-1.5 py-0.5 rounded ${
                        value > 0 ? 'bg-green-500/30' : 'bg-red-500/30'
                      }`}
                    >
                      {effect}: {value > 0 ? '+' : ''}{(value * 100).toFixed(0)}%
                    </span>
                  ))}
                </div>
              </button>
            )
          })}
        </div>

        {/* Selected Stimulus Details */}
        {selectedStimulus && (
          <div className="mt-6 rounded-xl bg-white/5 p-4">
            <div className="flex items-center gap-3 mb-4">
              <span className="text-3xl">{STIMULUS_ICONS[selectedStimulus]}</span>
              <div>
                <h3 className="font-bold text-lg capitalize">{selectedStimulus}</h3>
                <p className="text-sm text-white/70">
                  {STIMULUS_DEFINITIONS[selectedStimulus].description}
                </p>
              </div>
            </div>

            {/* Intensity Slider */}
            <div className="mb-4">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-white/70">Intensità</span>
                <span className="font-mono">{(intensity * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={intensity}
                onChange={(e) => setIntensity(parseFloat(e.target.value))}
                className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-white"
              />
              <div className="flex justify-between text-xs text-white/50 mt-1">
                <span>Debole</span>
                <span>Forte</span>
              </div>
            </div>

            {/* Effects Details */}
            <div className="mb-4">
              <div className="text-sm text-white/70 mb-2">Effetti:</div>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(STIMULUS_DEFINITIONS[selectedStimulus].effects).map(([effect, value]) => (
                  <div
                    key={effect}
                    className={`text-sm px-2 py-1 rounded ${
                      value > 0 ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'
                    }`}
                  >
                    <span className="capitalize">{effect}</span>
                    <span className="float-right font-mono">
                      {value > 0 ? '+' : ''}{(value * intensity * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Duration */}
            <div className="text-sm text-white/50 mb-4">
              Durata: {STIMULUS_DEFINITIONS[selectedStimulus].duration} tick
            </div>

            {/* Apply Button */}
            <button
              onClick={applyStimulus}
              disabled={isApplying}
              className={`w-full py-3 rounded-lg font-medium transition-all bg-gradient-to-r ${STIMULUS_COLORS[selectedStimulus]} hover:opacity-90 disabled:opacity-50`}
            >
              {isApplying ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="animate-spin">⟳</span> Applicando...
                </span>
              ) : (
                <span>
                  {STIMULUS_ICONS[selectedStimulus]} Applica {selectedStimulus}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Active Stimuli */}
        {activeStimuli.length > 0 && (
          <div className="mt-6">
            <div className="text-sm text-white/70 mb-2">Stimoli Attivi:</div>
            <div className="flex flex-wrap gap-2">
              {activeStimuli.map((type) => (
                <button
                  key={type}
                  onClick={() => clearStimulus(type)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
                >
                  <span>{STIMULUS_ICONS[type]}</span>
                  <span className="text-sm capitalize">{type}</span>
                  <span className="text-white/50 text-xs ml-1">✕</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Result Feedback */}
        {lastResult && (
          <div
            className={`mt-4 p-3 rounded-lg text-sm ${
              lastResult.success
                ? 'bg-green-500/20 text-green-300'
                : 'bg-red-500/20 text-red-300'
            }`}
          >
            {lastResult.message}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-white/10 p-4 text-xs text-white/30 text-center">
        Gli stimoli influenzano temporaneamente il comportamento delle Animae
      </div>
    </div>
  )
}
