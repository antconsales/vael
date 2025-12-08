'use client'

/**
 * VAEL - Main Page
 *
 * La pagina principale mostra il mondo VAEL in tempo reale.
 */

import { useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useVael, AnimaSnapshot } from '@/hooks/useVael'
import useAudio from '@/hooks/useAudio'
import useAnimaVoice from '@/hooks/useAnimaVoice'
import useWorldResonance from '@/hooks/useWorldResonance'
import WorldCanvas from '@/components/WorldCanvas'
import Sidebar from '@/components/Sidebar'
import StimuliPanel from '@/components/StimuliPanel'
import MetricsPanel from '@/components/MetricsPanel'
import MapLegend, { LayerVisibility } from '@/components/MapLegend'
import { WORLD } from '@/lib/engine/constants'

// Icone SVG per volume
const VolumeOnIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
  </svg>
)

const VolumeOffIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
  </svg>
)

// Icona per voci Animae (bocca/onda)
const VoiceIcon = ({ active }: { active: boolean }) => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
      opacity={active ? 1 : 0.5}
    />
    {active && (
      <>
        <path d="M15 9.354a4 4 0 000 5.292" strokeWidth={1.5} className="animate-pulse" />
        <path d="M17.7 7.647a7 7 0 010 9.706" strokeWidth={1.5} className="animate-pulse" style={{ animationDelay: '0.3s' }} />
      </>
    )}
  </svg>
)

// Icona per risonanza (onde sonore)
const ResonanceIcon = ({ active }: { active: boolean }) => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
      opacity={active ? 1 : 0.5}
    />
    {active && (
      <>
        <circle cx="6" cy="19" r="1" fill="currentColor" className="animate-ping" />
        <circle cx="18" cy="16" r="1" fill="currentColor" className="animate-ping" style={{ animationDelay: '0.5s' }} />
      </>
    )}
  </svg>
)

type PanelType = 'info' | 'stimuli' | 'metrics'

export default function HomePage() {
  const {
    snapshot,
    stats,
    isConnected,
    isLoading,
    error,
    selectedAnima,
    selectAnima,
  } = useVael()

  const { enabled: audioEnabled, toggleAudio, playEventSound } = useAudio()
  const {
    enabled: voiceEnabled,
    toggleAudio: toggleVoice,
    playAnimaVoice,
    playInteractionSound,
  } = useAnimaVoice()
  const { enabled: resonanceEnabled, toggleResonance, updateResonance } = useWorldResonance()
  const [showSidebar, setShowSidebar] = useState(true)
  const [activePanel, setActivePanel] = useState<PanelType>('info')

  // Layer visibility state per la legenda
  const [layerVisibility, setLayerVisibility] = useState<LayerVisibility>({
    animae: true,
    resourcesOrganic: true,
    resourcesInorganic: true,
    resourcesAlien: true,
    weather: true,
  })

  // Toggle handler per i layer
  const handleLayerToggle = useCallback((layer: keyof LayerVisibility) => {
    setLayerVisibility(prev => ({
      ...prev,
      [layer]: !prev[layer],
    }))
  }, [])

  // Ref per tracciare l'ultima Anima su cui abbiamo cliccato per evitare suoni ripetuti
  const lastClickedAnimaRef = useRef<string | null>(null)

  // Aggiorna risonanza quando cambia lo stato del mondo
  useEffect(() => {
    if (resonanceEnabled && stats && snapshot) {
      updateResonance({
        cycle: snapshot.time.cycle,
        season: snapshot.time.season,
        era: stats.era,
        population: stats.population,
        maxPopulation: WORLD.MAX_POPULATION,
        averageEnergy: stats.averageEnergy,
      })
    }
  }, [resonanceEnabled, stats, snapshot, updateResonance])

  // Ref per tracciare l'ultima Anima che ha parlato autonomamente
  const lastAutonomousSpeakerRef = useRef<string | null>(null)
  const autonomousVoiceIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Sistema di voci autonome: le Animae parlano da sole!
  useEffect(() => {
    if (!voiceEnabled || !snapshot?.animae) {
      // Pulisci interval se disabilitato
      if (autonomousVoiceIntervalRef.current) {
        clearInterval(autonomousVoiceIntervalRef.current)
        autonomousVoiceIntervalRef.current = null
      }
      return
    }

    // Intervallo per voci autonome (ogni 4-8 secondi)
    const triggerAutonomousVoice = () => {
      if (!snapshot?.animae || snapshot.animae.length === 0) return

      // Probabilità base di parlare
      const baseProbability = 0.3

      // Filtra Animae "interessanti" (con voce e in stati attivi)
      const interestingAnimae = snapshot.animae.filter(anima => {
        const hasVoice = !!(anima as unknown as { voice?: unknown }).voice
        // Stati che rendono l'Anima più "vocale"
        const isActive = ['socializing', 'creating', 'exploring', 'playing'].includes(anima.state)
        // Emozioni forti aumentano la probabilità
        const hasStrongEmotion = ['joy', 'curiosity', 'love', 'excitement'].includes(anima.emotion)
        // Non ripetere la stessa Anima troppo presto
        const notRecentSpeaker = anima.id !== lastAutonomousSpeakerRef.current

        return hasVoice && notRecentSpeaker && (isActive || hasStrongEmotion || anima.energy > 70)
      })

      if (interestingAnimae.length === 0) return

      // Calcola peso per ogni Anima (più attiva = più probabile che parli)
      const weightedAnimae = interestingAnimae.map(anima => {
        let weight = 1
        // Stati attivi
        if (anima.state === 'socializing') weight += 3
        if (anima.state === 'creating') weight += 2
        if (anima.state === 'playing') weight += 2
        // Emozioni forti
        if (anima.emotion === 'joy') weight += 2
        if (anima.emotion === 'curiosity') weight += 1
        if (anima.emotion === 'love') weight += 2
        // Alta energia
        if (anima.energy > 80) weight += 1
        // Generazioni alte (più evolute, più "espressive")
        if (anima.generation > 3) weight += 1

        return { anima, weight }
      })

      // Probabilità pesata di parlare
      if (Math.random() > baseProbability) return

      // Seleziona Anima casuale pesata
      const totalWeight = weightedAnimae.reduce((sum, w) => sum + w.weight, 0)
      let random = Math.random() * totalWeight
      let selectedAnima: AnimaSnapshot | null = null

      for (const { anima, weight } of weightedAnimae) {
        random -= weight
        if (random <= 0) {
          selectedAnima = anima
          break
        }
      }

      if (!selectedAnima) return

      // Fa parlare l'Anima!
      lastAutonomousSpeakerRef.current = selectedAnima.id
      const intensity = 0.3 + Math.random() * 0.3 // Intensità variabile 0.3-0.6
      playAnimaVoice(selectedAnima as unknown as Parameters<typeof playAnimaVoice>[0], intensity)
    }

    // Intervallo casuale tra 4 e 8 secondi
    const scheduleNext = () => {
      const delay = 4000 + Math.random() * 4000
      autonomousVoiceIntervalRef.current = setTimeout(() => {
        triggerAutonomousVoice()
        scheduleNext()
      }, delay)
    }

    scheduleNext()

    return () => {
      if (autonomousVoiceIntervalRef.current) {
        clearTimeout(autonomousVoiceIntervalRef.current)
        autonomousVoiceIntervalRef.current = null
      }
    }
  }, [voiceEnabled, snapshot?.animae, playAnimaVoice])

  // Ref per tracciare le ultime interazioni (evita ripetizioni)
  const recentInteractionsRef = useRef<Set<string>>(new Set())

  // Sistema di dialoghi: quando due Animae sono vicine e socializzano, dialogano!
  useEffect(() => {
    if (!voiceEnabled || !snapshot?.animae || snapshot.animae.length < 2) return

    const checkInteractions = () => {
      const animae = snapshot.animae
      const interactionDistance = 8 // Distanza per considerarle "vicine"

      // Trova coppie di Animae vicine che stanno socializzando
      for (let i = 0; i < animae.length; i++) {
        const a1 = animae[i]
        if (a1.state !== 'socializing' || !(a1 as unknown as { voice?: unknown }).voice) continue

        for (let j = i + 1; j < animae.length; j++) {
          const a2 = animae[j]
          if (!(a2 as unknown as { voice?: unknown }).voice) continue

          // Calcola distanza
          const dx = a1.position.x - a2.position.x
          const dy = a1.position.y - a2.position.y
          const distance = Math.sqrt(dx * dx + dy * dy)

          if (distance <= interactionDistance) {
            // Crea chiave unica per questa coppia
            const pairKey = [a1.id, a2.id].sort().join('-')

            // Non ripetere interazioni recenti
            if (recentInteractionsRef.current.has(pairKey)) continue

            // Probabilità di dialogo
            if (Math.random() < 0.4) {
              // Registra interazione
              recentInteractionsRef.current.add(pairKey)

              // Dialogo!
              playInteractionSound(
                a1 as unknown as Parameters<typeof playInteractionSound>[0],
                a2 as unknown as Parameters<typeof playInteractionSound>[1],
                snapshot.time.tick
              )

              // Rimuovi dalla cache dopo 10 secondi
              setTimeout(() => {
                recentInteractionsRef.current.delete(pairKey)
              }, 10000)

              // Solo un dialogo per check
              return
            }
          }
        }
      }
    }

    // Controlla interazioni ogni 3-5 secondi
    const intervalId = setInterval(checkInteractions, 3000 + Math.random() * 2000)

    return () => clearInterval(intervalId)
  }, [voiceEnabled, snapshot?.animae, snapshot?.time.tick, playInteractionSound])

  const handleAnimaClick = useCallback(
    (anima: AnimaSnapshot) => {
      const isNewSelection = anima.id !== selectedAnima?.id

      selectAnima(isNewSelection ? anima : null)

      // Riproduci la voce dell'Anima se le voci sono attive e stiamo selezionando
      if (voiceEnabled && isNewSelection && anima.id !== lastClickedAnimaRef.current) {
        lastClickedAnimaRef.current = anima.id

        // Converti AnimaSnapshot in formato compatibile con playAnimaVoice
        // Il sistema di voci usa Voice dal tipo Anima completo, che potrebbe non essere
        // disponibile in AnimaSnapshot. Per ora usiamo una voce generata dal hue/generation
        if ((anima as unknown as { voice?: unknown }).voice) {
          playAnimaVoice(anima as unknown as Parameters<typeof playAnimaVoice>[0])
        }
      }
    },
    [selectAnima, selectedAnima, voiceEnabled, playAnimaVoice]
  )

  // Loading state
  if (isLoading && !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0f]">
        <div className="text-center">
          <div className="mb-4 text-4xl">🌌</div>
          <div className="text-lg text-white">Connessione a VAEL...</div>
          <div className="mt-2 text-sm text-white/50">
            Un mondo sta prendendo forma
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-[#0a0a0f]">
      {/* Main content */}
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-white">VAEL</h1>
            {stats && (
              <div className="hidden items-center gap-4 text-sm text-white/50 md:flex">
                <span>Era: {stats.eraName}</span>
                <span>•</span>
                <span>Pop: {stats.population}</span>
                <span>•</span>
                <span>Gen: {stats.maxGeneration}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {error && (
              <span className="text-sm text-red-400">{error}</span>
            )}

            {/* Anima Voice toggle */}
            <button
              onClick={toggleVoice}
              className={`rounded-lg p-2 transition-colors ${
                voiceEnabled
                  ? 'bg-cyan-500/20 text-cyan-400 hover:bg-cyan-500/30'
                  : 'bg-white/10 text-white/50 hover:bg-white/20 hover:text-white'
              }`}
              title={voiceEnabled ? 'Voci Animae ON - Clicca un\'Anima per sentirla' : 'Voci Animae OFF - Attiva per ascoltare le Animae'}
            >
              <VoiceIcon active={voiceEnabled} />
            </button>

            {/* World resonance toggle */}
            <button
              onClick={toggleResonance}
              className={`rounded-lg p-2 transition-colors ${
                resonanceEnabled
                  ? 'bg-purple-500/20 text-purple-400 hover:bg-purple-500/30'
                  : 'bg-white/10 text-white/50 hover:bg-white/20 hover:text-white'
              }`}
              title={resonanceEnabled ? 'Risonanza VAEL - Il respiro del mondo' : 'Attiva risonanza - Ascolta il battito di VAEL'}
            >
              <ResonanceIcon active={resonanceEnabled} />
            </button>

            {/* Volume toggle */}
            <button
              onClick={() => {
                toggleAudio()
                if (!audioEnabled) {
                  // Play a sound when enabling audio
                  setTimeout(() => playEventSound('user_action'), 100)
                }
              }}
              className={`rounded-lg p-2 transition-colors ${
                audioEnabled
                  ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                  : 'bg-white/10 text-white/50 hover:bg-white/20 hover:text-white'
              }`}
              title={audioEnabled ? 'Audio ON - Le Animae parlano' : 'Audio OFF - Clicca per attivare'}
            >
              {audioEnabled ? <VolumeOnIcon /> : <VolumeOffIcon />}
            </button>

            <button
              onClick={() => setShowSidebar(!showSidebar)}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20"
            >
              {showSidebar ? 'Nascondi' : 'Mostra'} pannello
            </button>
          </div>
        </header>

        {/* Canvas area */}
        <div className="relative flex-1 p-4">
          {snapshot && (
            <>
              <WorldCanvas
                animae={snapshot.animae}
                islands={snapshot.islands}
                bounds={snapshot.bounds}
                resources={snapshot.resources}
                weather={snapshot.weather}
                cycle={snapshot.time.cycle}
                selectedAnimaId={selectedAnima?.id || null}
                onAnimaClick={handleAnimaClick}
                layerVisibility={layerVisibility}
              />
              {/* Legenda interattiva */}
              <MapLegend
                activeWeather={snapshot.weather || []}
                layerVisibility={layerVisibility}
                onLayerToggle={handleLayerToggle}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="border-t border-white/10 px-4 py-2">
          <div className="flex items-center justify-between text-xs text-white/30">
            <div>
              {snapshot && (
                <>
                  Tick {snapshot.time.tick.toLocaleString()} •{' '}
                  {snapshot.animae.length} Animae visibili
                </>
              )}
            </div>
            <div className="flex items-center gap-4">
              <Link href="/timeline" className="hover:text-white/50">
                Timeline
              </Link>
              <Link href="/about" className="hover:text-white/50">
                Info
              </Link>
            </div>
          </div>
        </footer>
      </div>

      {/* Sidebar */}
      {showSidebar && (
        <div className="flex w-80 flex-col border-l border-white/10">
          {/* Panel Tabs */}
          <div className="flex border-b border-white/10">
            <button
              onClick={() => setActivePanel('info')}
              className={`flex-1 px-3 py-2 text-sm transition-colors ${
                activePanel === 'info'
                  ? 'bg-white/10 text-white'
                  : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              Info
            </button>
            <button
              onClick={() => setActivePanel('stimuli')}
              className={`flex-1 px-3 py-2 text-sm transition-colors ${
                activePanel === 'stimuli'
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              Stimoli
            </button>
            <button
              onClick={() => setActivePanel('metrics')}
              className={`flex-1 px-3 py-2 text-sm transition-colors ${
                activePanel === 'metrics'
                  ? 'bg-blue-500/20 text-blue-300'
                  : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              Metriche
            </button>
          </div>

          {/* Panel Content */}
          <div className="flex-1 overflow-hidden">
            {activePanel === 'info' && (
              <Sidebar
                stats={stats}
                selectedAnima={selectedAnima}
                isConnected={isConnected}
              />
            )}
            {activePanel === 'stimuli' && <StimuliPanel />}
            {activePanel === 'metrics' && <MetricsPanel />}
          </div>
        </div>
      )}
    </div>
  )
}
