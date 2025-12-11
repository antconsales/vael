'use client'

/**
 * VAEL - Cognitive Panel Component
 *
 * Mostra lo stato cognitivo dettagliato di un'Anima.
 * I 5 sistemi cognitivi: Consciousness, Curiosity, Language, Dreams, Theory of Mind
 */

import { useEffect, useState } from 'react'
import { VocabularyDisplay } from './GlyphViewer'
import { Glyph } from '@/lib/types'

interface CognitiveData {
  consciousness: {
    awarenessLevel: number
    attentionType: string
    attentionIntensity: number
    selfEsteem: number
    metacognitionRate: number
  }
  curiosity: {
    curiosityLevel: number
    boredom: number
    intrinsicReward: number
    exploredZones: number
  }
  language: {
    vocabularySize: number
    grammarComplexity: number
    phrasesCreated: number
    communicationSuccess: number
  }
  dreams: {
    sleepPhase: string
    totalConsolidations: number
    insightsGenerated: number
    sleepQuality: number
  }
  theoryOfMind: {
    modelsCount: number
    pendingPredictions: number
    predictionAccuracy: number
    mentalizingCapacity: number
  }
}

interface CognitivePanelProps {
  animaId: string
  animaName: string
}

const SLEEP_PHASE_LABELS: Record<string, string> = {
  awake: 'Sveglia',
  drowsy: 'Assonnata',
  light: 'Sonno leggero',
  deep: 'Sonno profondo',
  rem: 'REM',
}

const ATTENTION_TYPE_LABELS: Record<string, string> = {
  entity: 'Entita',
  location: 'Luogo',
  internal: 'Introspezione',
  memory: 'Ricordo',
  concept: 'Concetto',
  none: 'Nessuno',
}

export default function CognitivePanel({ animaId, animaName }: CognitivePanelProps) {
  const [cognitive, setCognitive] = useState<CognitiveData | null>(null)
  const [glyphs, setGlyphs] = useState<Glyph[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchCognitive() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/world?anima=${animaId}&cognitive=${animaId}`)
        const data = await res.json()
        if (data.success && data.data.cognitive) {
          setCognitive(data.data.cognitive)
          setGlyphs(data.data.glyphs || [])
        } else {
          setError('Dati cognitivi non disponibili')
        }
      } catch {
        setError('Errore nel caricamento')
      }
      setLoading(false)
    }

    if (animaId) {
      fetchCognitive()
    }
  }, [animaId])

  if (loading) {
    return (
      <div className="text-center text-white/50 py-4">
        <span className="animate-pulse">Analizzando mente...</span>
      </div>
    )
  }

  if (error || !cognitive) {
    return (
      <div className="text-center text-white/30 py-2 text-sm">
        {error || 'Nessun dato cognitivo'}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold text-white/50 uppercase tracking-wider">
        Mente di {animaName}
      </div>

      {/* Consciousness */}
      <CognitiveSection
        title="Coscienza"
        icon="🧠"
        color="#60a5fa"
      >
        <ProgressBar
          label="Consapevolezza"
          value={cognitive.consciousness.awarenessLevel}
          color="#60a5fa"
        />
        <StatRow
          label="Attenzione"
          value={`${ATTENTION_TYPE_LABELS[cognitive.consciousness.attentionType] || cognitive.consciousness.attentionType} (${(cognitive.consciousness.attentionIntensity * 100).toFixed(0)}%)`}
        />
        <ProgressBar
          label="Autostima"
          value={cognitive.consciousness.selfEsteem}
          color="#60a5fa"
        />
      </CognitiveSection>

      {/* Curiosity */}
      <CognitiveSection
        title="Curiosita"
        icon="🔍"
        color="#fbbf24"
      >
        <ProgressBar
          label="Livello curiosita"
          value={cognitive.curiosity.curiosityLevel}
          color="#fbbf24"
        />
        <ProgressBar
          label="Noia"
          value={cognitive.curiosity.boredom}
          color="#6b7280"
        />
        <StatRow
          label="Zone esplorate"
          value={cognitive.curiosity.exploredZones.toString()}
        />
      </CognitiveSection>

      {/* Language */}
      <CognitiveSection
        title="Linguaggio"
        icon="💬"
        color="#a78bfa"
      >
        <StatRow
          label="Vocabolario"
          value={`${cognitive.language.vocabularySize} glifi`}
        />
        <StatRow
          label="Regole grammaticali"
          value={cognitive.language.grammarComplexity.toString()}
        />
        <StatRow
          label="Frasi create"
          value={cognitive.language.phrasesCreated.toString()}
        />
        <ProgressBar
          label="Successo comunicazione"
          value={cognitive.language.communicationSuccess}
          color="#a78bfa"
        />
        {/* Glifi conosciuti */}
        {glyphs.length > 0 && (
          <div className="mt-2 pt-2 border-t border-white/10">
            <VocabularyDisplay glyphs={glyphs} title="Glifi conosciuti" />
          </div>
        )}
      </CognitiveSection>

      {/* Dreams */}
      <CognitiveSection
        title="Sogni"
        icon="🌙"
        color="#38bdf8"
      >
        <StatRow
          label="Fase sonno"
          value={SLEEP_PHASE_LABELS[cognitive.dreams.sleepPhase] || cognitive.dreams.sleepPhase}
        />
        <StatRow
          label="Consolidamenti"
          value={cognitive.dreams.totalConsolidations.toString()}
        />
        <StatRow
          label="Insight generati"
          value={cognitive.dreams.insightsGenerated.toString()}
        />
        <ProgressBar
          label="Qualita sonno"
          value={cognitive.dreams.sleepQuality}
          color="#38bdf8"
        />
      </CognitiveSection>

      {/* Theory of Mind */}
      <CognitiveSection
        title="Teoria della Mente"
        icon="🤝"
        color="#f472b6"
      >
        <StatRow
          label="Modelli mentali"
          value={cognitive.theoryOfMind.modelsCount.toString()}
        />
        <StatRow
          label="Previsioni attive"
          value={cognitive.theoryOfMind.pendingPredictions.toString()}
        />
        <ProgressBar
          label="Accuratezza previsioni"
          value={cognitive.theoryOfMind.predictionAccuracy}
          color="#f472b6"
        />
        <ProgressBar
          label="Capacita mentalizzazione"
          value={cognitive.theoryOfMind.mentalizingCapacity}
          color="#f472b6"
        />
      </CognitiveSection>
    </div>
  )
}

// ============================================================================
// SUB-COMPONENTS
// ============================================================================

function CognitiveSection({
  title,
  icon,
  color,
  children
}: {
  title: string
  icon: string
  color: string
  children: React.ReactNode
}) {
  return (
    <div
      className="rounded-lg p-2 space-y-1"
      style={{ backgroundColor: `${color}15`, borderLeft: `2px solid ${color}` }}
    >
      <div className="flex items-center gap-1 text-xs font-medium" style={{ color }}>
        <span>{icon}</span>
        <span>{title}</span>
      </div>
      <div className="space-y-1 text-xs">
        {children}
      </div>
    </div>
  )
}

function ProgressBar({
  label,
  value,
  color
}: {
  label: string
  value: number
  color: string
}) {
  const percentage = Math.min(100, Math.max(0, value * 100))

  return (
    <div className="space-y-0.5">
      <div className="flex justify-between text-white/50">
        <span>{label}</span>
        <span>{percentage.toFixed(0)}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${percentage}%`,
            backgroundColor: color
          }}
        />
      </div>
    </div>
  )
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-white/70">
      <span className="text-white/50">{label}</span>
      <span>{value}</span>
    </div>
  )
}
