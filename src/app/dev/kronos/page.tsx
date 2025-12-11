'use client'

/**
 * DEV PAGE: Kronos Test Dashboard
 *
 * Test all Kronos features:
 * - Director state (camera, narrative, events)
 * - Deep Zoom (6 levels)
 * - Voice narration with voice selection
 * - Museum of Eras
 *
 * Access at: http://localhost:3000/dev/kronos
 */

import { useState, useEffect, useCallback, useRef } from 'react'

type DeepZoomLevel = 'physical' | 'cellular' | 'neural' | 'memory' | 'dream' | 'quantum'

interface KronosData {
  director: { mode: string; lastTick: number }
  camera: { position: { x: number; y: number }; zoom: number; mode: string }
  narrative: { currentText: string; queueLength: number }
  events: Array<{ id: string; type: string; importance: number; tick: number }>
  protagonists: Array<{ animaId: string; role: string; interestScore: number }>
  museum: { currentEra: number; totalLegends: number; statistics: Record<string, unknown> }
}

interface AnimaInfo {
  id: string
  name: string
  generation: number
  energy: number
}

interface DeepZoomData {
  animaName: string
  level: string
  narrative: string
  visualization: Record<string, unknown>
  anima: Record<string, unknown>
}

interface VoiceSettings {
  voice: SpeechSynthesisVoice | null
  rate: number
  pitch: number
}

export default function KronosDevPage() {
  const [kronosData, setKronosData] = useState<KronosData | null>(null)
  const [animae, setAnimae] = useState<AnimaInfo[]>([])
  const [selectedAnima, setSelectedAnima] = useState<string | null>(null)
  const [deepZoomLevel, setDeepZoomLevel] = useState<DeepZoomLevel>('physical')
  const [deepZoomData, setDeepZoomData] = useState<DeepZoomData | null>(null)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)

  // Voice settings
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>({
    voice: null,
    rate: 0.85,
    pitch: 1.0,
  })
  const [showVoiceSettings, setShowVoiceSettings] = useState(false)
  const voicesLoadedRef = useRef(false)

  // Fetch Kronos data
  const fetchKronos = useCallback(async () => {
    try {
      const res = await fetch('/api/kronos')
      const data = await res.json()
      if (data.success) {
        setKronosData(data.data)
        setError(null)
      }
    } catch (e) {
      setError('Failed to fetch Kronos data')
    }
  }, [])

  // Fetch world/animae
  const fetchAnimae = useCallback(async () => {
    try {
      const res = await fetch('/api/world')
      const data = await res.json()
      if (data.success) {
        const list = data.data.snapshot.animae.slice(0, 20).map((a: Record<string, unknown>) => ({
          id: a.id,
          name: a.name,
          generation: a.generation,
          energy: a.energy,
        }))
        setAnimae(list)
        if (!selectedAnima && list.length > 0) {
          setSelectedAnima(list[0].id)
        }
      }
    } catch (e) {
      console.error('Failed to fetch animae')
    }
  }, [selectedAnima])

  // Fetch Deep Zoom
  const fetchDeepZoom = useCallback(async () => {
    if (!selectedAnima) return
    try {
      const res = await fetch(`/api/kronos?view=deep-zoom&id=${selectedAnima}&level=${deepZoomLevel}`)
      const data = await res.json()
      if (data.success) {
        setDeepZoomData(data.data)
      }
    } catch (e) {
      console.error('Failed to fetch deep zoom')
    }
  }, [selectedAnima, deepZoomLevel])

  // Load available voices
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return

    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices()
      if (voices.length > 0 && !voicesLoadedRef.current) {
        voicesLoadedRef.current = true
        setAvailableVoices(voices)

        // Try to find a good default voice (prefer premium/enhanced voices)
        const preferredVoices = [
          'Samantha', // macOS premium
          'Alex', // macOS
          'Daniel', // macOS British
          'Karen', // macOS Australian
          'Google US English', // Chrome
          'Microsoft Zira', // Windows
          'Microsoft David', // Windows
        ]

        let selectedVoice = voices[0]
        for (const preferred of preferredVoices) {
          const found = voices.find(v =>
            v.name.includes(preferred) ||
            (v.name.includes('Premium') || v.name.includes('Enhanced'))
          )
          if (found) {
            selectedVoice = found
            break
          }
        }

        setVoiceSettings(prev => ({ ...prev, voice: selectedVoice }))
      }
    }

    // Voices may load asynchronously
    loadVoices()
    window.speechSynthesis.onvoiceschanged = loadVoices
  }, [])

  // Voice narration with settings
  const speak = (text: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return

    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)

    if (voiceSettings.voice) {
      utterance.voice = voiceSettings.voice
    }
    utterance.rate = voiceSettings.rate
    utterance.pitch = voiceSettings.pitch

    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => setIsSpeaking(false)

    window.speechSynthesis.speak(utterance)
  }

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
      setIsSpeaking(false)
    }
  }

  const testVoice = () => {
    speak('Benvenuti nel mondo di VAEL. Qui osserviamo le Animae mentre evolvono e creano legami.')
  }

  // Initial fetch
  useEffect(() => {
    fetchKronos()
    fetchAnimae()
  }, [fetchKronos, fetchAnimae])

  // Auto refresh
  useEffect(() => {
    if (!autoRefresh) return
    const interval = setInterval(() => {
      fetchKronos()
      fetchAnimae()
    }, 2000)
    return () => clearInterval(interval)
  }, [autoRefresh, fetchKronos, fetchAnimae])

  // Fetch deep zoom when selection changes
  useEffect(() => {
    fetchDeepZoom()
  }, [fetchDeepZoom])

  const levels: DeepZoomLevel[] = ['physical', 'cellular', 'neural', 'memory', 'dream', 'quantum']

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#0a0a0f',
      color: '#e0e0e0',
      fontFamily: 'monospace',
      padding: '20px',
    }}>
      <h1 style={{ color: '#7B68EE', marginBottom: '10px' }}>
        KRONOS Dev Dashboard
      </h1>

      <div style={{ marginBottom: '20px', display: 'flex', gap: '10px', alignItems: 'center' }}>
        <label>
          <input
            type="checkbox"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.target.checked)}
          />
          {' '}Auto-refresh (2s)
        </label>
        <button
          onClick={fetchKronos}
          style={{
            padding: '5px 15px',
            backgroundColor: '#333',
            color: '#fff',
            border: '1px solid #555',
            cursor: 'pointer',
          }}
        >
          Refresh Now
        </button>
      </div>

      {error && (
        <div style={{ color: '#ff6b6b', marginBottom: '20px' }}>
          Error: {error}
        </div>
      )}

      {/* Voice Settings Panel */}
      <div style={{
        marginBottom: '20px',
        backgroundColor: '#0f0f1a',
        borderRadius: '8px',
        padding: '15px',
        border: '1px solid #222',
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: showVoiceSettings ? '15px' : '0',
        }}>
          <h3 style={{
            color: '#9370DB',
            fontSize: '14px',
            textTransform: 'uppercase',
            letterSpacing: '1px',
            margin: 0,
          }}>
            Voice Settings
          </h3>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <span style={{ color: '#666', fontSize: '12px' }}>
              {voiceSettings.voice?.name || 'No voice selected'}
            </span>
            <button
              onClick={() => setShowVoiceSettings(!showVoiceSettings)}
              style={{
                padding: '5px 10px',
                backgroundColor: showVoiceSettings ? '#7B68EE' : '#333',
                color: '#fff',
                border: 'none',
                borderRadius: '5px',
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              {showVoiceSettings ? 'Hide' : 'Configure'}
            </button>
            <button
              onClick={testVoice}
              disabled={isSpeaking}
              style={{
                padding: '5px 10px',
                backgroundColor: '#27AE60',
                color: '#fff',
                border: 'none',
                borderRadius: '5px',
                cursor: isSpeaking ? 'not-allowed' : 'pointer',
                fontSize: '12px',
              }}
            >
              Test Voice
            </button>
          </div>
        </div>

        {showVoiceSettings && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px' }}>
            {/* Voice Selection */}
            <div>
              <label style={{ display: 'block', marginBottom: '5px', color: '#888', fontSize: '12px' }}>
                Voice ({availableVoices.length} available)
              </label>
              <select
                value={voiceSettings.voice?.name || ''}
                onChange={(e) => {
                  const voice = availableVoices.find(v => v.name === e.target.value)
                  setVoiceSettings(prev => ({ ...prev, voice: voice || null }))
                }}
                style={{
                  width: '100%',
                  padding: '8px',
                  backgroundColor: '#1a1a2e',
                  color: '#e0e0e0',
                  border: '1px solid #333',
                  borderRadius: '5px',
                  fontSize: '12px',
                }}
              >
                {availableVoices.map((voice, idx) => (
                  <option key={`${voice.name}-${voice.lang}-${idx}`} value={voice.name}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
            </div>

            {/* Rate Control */}
            <div>
              <label style={{ display: 'block', marginBottom: '5px', color: '#888', fontSize: '12px' }}>
                Speed: {voiceSettings.rate.toFixed(2)}
              </label>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={voiceSettings.rate}
                onChange={(e) => setVoiceSettings(prev => ({ ...prev, rate: parseFloat(e.target.value) }))}
                style={{ width: '100%' }}
              />
            </div>

            {/* Pitch Control */}
            <div>
              <label style={{ display: 'block', marginBottom: '5px', color: '#888', fontSize: '12px' }}>
                Pitch: {voiceSettings.pitch.toFixed(2)}
              </label>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={voiceSettings.pitch}
                onChange={(e) => setVoiceSettings(prev => ({ ...prev, pitch: parseFloat(e.target.value) }))}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        {/* Left Column - Director State */}
        <div>
          <Section title="Director State">
            {kronosData && (
              <div>
                <InfoRow label="Mode" value={kronosData.director.mode} />
                <InfoRow label="Last Tick" value={kronosData.director.lastTick} />
                <InfoRow label="Camera Mode" value={kronosData.camera.mode} />
                <InfoRow label="Camera Zoom" value={kronosData.camera.zoom.toFixed(2)} />
                <InfoRow
                  label="Camera Position"
                  value={`(${kronosData.camera.position.x.toFixed(1)}, ${kronosData.camera.position.y.toFixed(1)})`}
                />
              </div>
            )}
          </Section>

          <Section title="Current Narrative">
            {kronosData && (
              <div>
                <div style={{
                  padding: '15px',
                  backgroundColor: '#1a1a2e',
                  borderRadius: '5px',
                  fontStyle: 'italic',
                  marginBottom: '10px',
                  minHeight: '60px',
                }}>
                  "{kronosData.narrative.currentText || 'No narration yet...'}"
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    onClick={() => kronosData.narrative.currentText && speak(kronosData.narrative.currentText)}
                    disabled={isSpeaking || !kronosData.narrative.currentText}
                    style={{
                      padding: '8px 15px',
                      backgroundColor: isSpeaking ? '#444' : '#4A9FF5',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '5px',
                      cursor: isSpeaking ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {isSpeaking ? 'Speaking...' : 'Speak Narrative'}
                  </button>
                  {isSpeaking && (
                    <button
                      onClick={stopSpeaking}
                      style={{
                        padding: '8px 15px',
                        backgroundColor: '#E74C3C',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '5px',
                        cursor: 'pointer',
                      }}
                    >
                      Stop
                    </button>
                  )}
                </div>
              </div>
            )}
          </Section>

          <Section title="Recent Events">
            {kronosData && (
              <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                {kronosData.events.length === 0 ? (
                  <div style={{ color: '#666' }}>No events yet...</div>
                ) : (
                  kronosData.events.map((e) => (
                    <div
                      key={e.id}
                      style={{
                        padding: '5px 10px',
                        marginBottom: '5px',
                        backgroundColor: e.importance >= 70 ? '#2a1a3a' : '#1a1a2a',
                        borderLeft: `3px solid ${getImportanceColor(e.importance)}`,
                        fontSize: '12px',
                      }}
                    >
                      <span style={{ color: getImportanceColor(e.importance) }}>
                        [{e.importance}]
                      </span>{' '}
                      <strong>{e.type}</strong> @ tick {e.tick}
                    </div>
                  ))
                )}
              </div>
            )}
          </Section>

          <Section title="Museum Statistics">
            {kronosData?.museum && (
              <div>
                <InfoRow label="Current Era" value={kronosData.museum.currentEra} />
                <InfoRow label="Legends" value={kronosData.museum.totalLegends} />
                <InfoRow
                  label="Peak Population"
                  value={(kronosData.museum.statistics as Record<string, number>).peakPopulation || 0}
                />
                <InfoRow
                  label="Total Births"
                  value={(kronosData.museum.statistics as Record<string, number>).totalBirths || 0}
                />
              </div>
            )}
          </Section>
        </div>

        {/* Right Column - Deep Zoom */}
        <div>
          <Section title="Deep Zoom">
            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', marginBottom: '5px' }}>Select Anima:</label>
              <select
                value={selectedAnima || ''}
                onChange={(e) => setSelectedAnima(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px',
                  backgroundColor: '#1a1a2e',
                  color: '#e0e0e0',
                  border: '1px solid #333',
                  borderRadius: '5px',
                }}
              >
                {animae.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} (Gen {a.generation}, E: {a.energy.toFixed(1)})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', marginBottom: '5px' }}>Zoom Level:</label>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                {levels.map((level, idx) => (
                  <button
                    key={level}
                    onClick={() => setDeepZoomLevel(level)}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: deepZoomLevel === level ? '#7B68EE' : '#333',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '5px',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    {idx + 1}. {level}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          {deepZoomData && (
            <>
              <Section title={`${deepZoomData.animaName} - ${deepZoomData.level.toUpperCase()}`}>
                <div style={{
                  padding: '15px',
                  backgroundColor: '#1a1a2e',
                  borderRadius: '5px',
                  fontStyle: 'italic',
                  marginBottom: '15px',
                }}>
                  "{deepZoomData.narrative}"
                </div>
                <button
                  onClick={() => speak(deepZoomData.narrative)}
                  disabled={isSpeaking}
                  style={{
                    padding: '8px 15px',
                    backgroundColor: '#27AE60',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '5px',
                    cursor: 'pointer',
                    marginBottom: '15px',
                  }}
                >
                  Speak This Level
                </button>
              </Section>

              <Section title="Visualization Data">
                <pre style={{
                  backgroundColor: '#1a1a2e',
                  padding: '10px',
                  borderRadius: '5px',
                  fontSize: '11px',
                  maxHeight: '300px',
                  overflowY: 'auto',
                  whiteSpace: 'pre-wrap',
                }}>
                  {JSON.stringify(deepZoomData.visualization, null, 2)}
                </pre>
              </Section>
            </>
          )}
        </div>
      </div>

      <div style={{
        marginTop: '30px',
        padding: '15px',
        backgroundColor: '#1a1a1a',
        borderRadius: '5px',
        fontSize: '12px',
        color: '#888',
      }}>
        <strong>API Endpoints:</strong>
        <ul style={{ margin: '10px 0', paddingLeft: '20px' }}>
          <li><code>GET /api/kronos</code> - Director state</li>
          <li><code>GET /api/kronos/deep-zoom/[animaId]?level=...</code> - Deep zoom</li>
          <li><code>GET /api/world</code> - World state</li>
        </ul>
        <div style={{ color: '#4A9FF5' }}>
          Note: Kronos is PURE OBSERVATION - it never affects the simulation!
        </div>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{
      marginBottom: '20px',
      backgroundColor: '#0f0f1a',
      borderRadius: '8px',
      padding: '15px',
      border: '1px solid #222',
    }}>
      <h3 style={{
        color: '#9370DB',
        marginBottom: '15px',
        fontSize: '14px',
        textTransform: 'uppercase',
        letterSpacing: '1px',
      }}>
        {title}
      </h3>
      {children}
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      padding: '5px 0',
      borderBottom: '1px solid #222',
    }}>
      <span style={{ color: '#888' }}>{label}</span>
      <span style={{ color: '#e0e0e0' }}>{value}</span>
    </div>
  )
}

function getImportanceColor(importance: number): string {
  if (importance >= 80) return '#FFD700' // Gold
  if (importance >= 60) return '#9370DB' // Purple
  if (importance >= 40) return '#4A9FF5' // Blue
  return '#27AE60' // Green
}
