/**
 * VAEL - EmergentAudio Unit Tests
 *
 * Tests soundscape calculations, audio initialization,
 * and weather integration with mocked AudioContext.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ============================================================================
// MOCKS - Web Audio API (must be set before imports)
// ============================================================================

const mockGainNode = () => ({
  gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
  connect: vi.fn().mockReturnThis(),
  disconnect: vi.fn(),
})

const mockCompressorNode = () => ({
  threshold: { value: -24 },
  knee: { value: 30 },
  ratio: { value: 12 },
  attack: { value: 0.003 },
  release: { value: 0.25 },
  connect: vi.fn().mockReturnThis(),
  disconnect: vi.fn(),
})

const mockConvolverNode = () => ({
  buffer: null as AudioBuffer | null,
  connect: vi.fn().mockReturnThis(),
  disconnect: vi.fn(),
})

const mockAudioBufferData = new Float32Array(88200)

class MockAudioContext {
  currentTime = 0
  sampleRate = 44100
  state = 'running'
  destination = { maxChannelCount: 2 }

  createGain = vi.fn().mockImplementation(mockGainNode)
  createOscillator = vi.fn().mockImplementation(() => ({
    type: 'sine',
    frequency: { value: 440, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    detune: { value: 0 },
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }))
  createBiquadFilter = vi.fn().mockImplementation(() => ({
    type: 'lowpass',
    frequency: { value: 1000, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    Q: { value: 1 },
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
  }))
  createStereoPanner = vi.fn().mockImplementation(() => ({
    pan: { value: 0, setValueAtTime: vi.fn() },
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
  }))
  createDynamicsCompressor = vi.fn().mockImplementation(mockCompressorNode)
  createConvolver = vi.fn().mockImplementation(mockConvolverNode)
  createBuffer = vi.fn().mockImplementation(() => ({
    length: 88200,
    sampleRate: 44100,
    numberOfChannels: 2,
    duration: 2,
    getChannelData: vi.fn().mockReturnValue(mockAudioBufferData),
  }))
  resume = vi.fn().mockResolvedValue(undefined)
  close = vi.fn().mockResolvedValue(undefined)
}

// Install before any imports
window.AudioContext = MockAudioContext as any

// ============================================================================
// TESTS - calculateSoundscape (pure function)
// ============================================================================

describe('calculateSoundscape', () => {
  let calculateSoundscape: typeof import('../../audio/useEmergentAudio').calculateSoundscape

  beforeEach(async () => {
    const mod = await import('../../audio/useEmergentAudio')
    calculateSoundscape = mod.calculateSoundscape
  })

  it('should calculate basic soundscape from world info', () => {
    const result = calculateSoundscape({
      tick: 100,
      population: 20,
      cycle: 'day',
    })

    expect(result).toHaveProperty('ambientLevel')
    expect(result).toHaveProperty('cyclePhase')
    expect(result).toHaveProperty('weatherIntensity')
    expect(result).toHaveProperty('populationDensity')
    expect(result).toHaveProperty('emotionalTone')
  })

  describe('cycle phase', () => {
    it('should map dawn to 0.25', () => {
      const result = calculateSoundscape({ tick: 0, population: 10, cycle: 'dawn' })
      expect(result.cyclePhase).toBe(0.25)
    })

    it('should map day to 0.5', () => {
      const result = calculateSoundscape({ tick: 0, population: 10, cycle: 'day' })
      expect(result.cyclePhase).toBe(0.5)
    })

    it('should map dusk to 0.75', () => {
      const result = calculateSoundscape({ tick: 0, population: 10, cycle: 'dusk' })
      expect(result.cyclePhase).toBe(0.75)
    })

    it('should map night to 0', () => {
      const result = calculateSoundscape({ tick: 0, population: 10, cycle: 'night' })
      expect(result.cyclePhase).toBe(0)
    })

    it('should default unknown cycle to 0.5', () => {
      const result = calculateSoundscape({ tick: 0, population: 10, cycle: 'unknown' })
      expect(result.cyclePhase).toBe(0.5)
    })
  })

  describe('population density', () => {
    it('should normalize population to 0-1 range', () => {
      const result = calculateSoundscape({ tick: 0, population: 25, cycle: 'day' })
      expect(result.populationDensity).toBe(0.5) // 25/50
    })

    it('should cap at 1.0 for large populations', () => {
      const result = calculateSoundscape({ tick: 0, population: 100, cycle: 'day' })
      expect(result.populationDensity).toBe(1)
    })

    it('should be 0 for empty world', () => {
      const result = calculateSoundscape({ tick: 0, population: 0, cycle: 'day' })
      expect(result.populationDensity).toBe(0)
    })
  })

  describe('ambient level', () => {
    it('should be higher with more population', () => {
      const sparse = calculateSoundscape({ tick: 0, population: 5, cycle: 'day' })
      const dense = calculateSoundscape({ tick: 0, population: 50, cycle: 'day' })

      expect(dense.ambientLevel).toBeGreaterThan(sparse.ambientLevel)
    })

    it('should have base level of 0.5', () => {
      const result = calculateSoundscape({ tick: 0, population: 0, cycle: 'day' })
      expect(result.ambientLevel).toBe(0.5)
    })
  })

  describe('emotional tone', () => {
    it('should be 0 without animae', () => {
      const result = calculateSoundscape({ tick: 0, population: 0, cycle: 'day' })
      expect(result.emotionalTone).toBe(0)
    })

    it('should be positive for joyful animae', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 2,
        cycle: 'day',
        animae: [
          { id: 'a1', generation: 1, size: 3, hue: 120, energy: 80, emotion: 'joyful', state: 'exploring', position: { x: 10, y: 10 } },
          { id: 'a2', generation: 1, size: 3, hue: 240, energy: 70, emotion: 'peaceful', state: 'resting', position: { x: 20, y: 20 } },
        ],
      })
      expect(result.emotionalTone).toBeGreaterThan(0)
    })

    it('should be negative for distressed animae', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 2,
        cycle: 'day',
        animae: [
          { id: 'a1', generation: 1, size: 3, hue: 0, energy: 20, emotion: 'angry', state: 'fleeing', position: { x: 10, y: 10 } },
          { id: 'a2', generation: 1, size: 3, hue: 30, energy: 30, emotion: 'anxious', state: 'hiding', position: { x: 20, y: 20 } },
        ],
      })
      expect(result.emotionalTone).toBeLessThan(0)
    })

    it('should handle unknown emotions as neutral', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 1,
        cycle: 'day',
        animae: [
          { id: 'a1', generation: 1, size: 3, hue: 0, energy: 50, emotion: 'confused', state: 'idle', position: { x: 10, y: 10 } },
        ],
      })
      expect(result.emotionalTone).toBe(0)
    })
  })

  describe('weather integration', () => {
    it('should have 0 weather intensity without weather data', () => {
      const result = calculateSoundscape({ tick: 0, population: 10, cycle: 'day' })
      expect(result.weatherIntensity).toBe(0)
    })

    it('should have 0 weather intensity for clear weather', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 10,
        cycle: 'day',
        weather: [{ type: 'clear', intensity: 0.5, radius: 100, position: { x: 40, y: 30 } }],
      })
      expect(result.weatherIntensity).toBe(0)
    })

    it('should reflect rain intensity', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 10,
        cycle: 'day',
        weather: [{ type: 'rain', intensity: 0.7, radius: 100, position: { x: 40, y: 30 } }],
      })
      expect(result.weatherIntensity).toBeCloseTo(0.7)
    })

    it('should reflect storm intensity', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 10,
        cycle: 'night',
        weather: [{ type: 'storm', intensity: 1.0, radius: 100, position: { x: 40, y: 30 } }],
      })
      expect(result.weatherIntensity).toBeCloseTo(1.0)
    })

    it('should average multiple weather events', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 10,
        cycle: 'day',
        weather: [
          { type: 'rain', intensity: 0.4, radius: 50, position: { x: 20, y: 20 } },
          { type: 'snow', intensity: 0.6, radius: 50, position: { x: 60, y: 40 } },
        ],
      })
      expect(result.weatherIntensity).toBeCloseTo(0.5)
    })

    it('should cap weather intensity at 1.0', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 10,
        cycle: 'day',
        weather: [
          { type: 'storm', intensity: 1.5, radius: 100, position: { x: 40, y: 30 } },
        ],
      })
      expect(result.weatherIntensity).toBeLessThanOrEqual(1.0)
    })

    it('should ignore clear weather when mixed with other types', () => {
      const result = calculateSoundscape({
        tick: 0,
        population: 10,
        cycle: 'day',
        weather: [
          { type: 'clear', intensity: 0.5, radius: 100, position: { x: 0, y: 0 } },
          { type: 'rain', intensity: 0.8, radius: 50, position: { x: 40, y: 30 } },
        ],
      })
      // Only rain should be counted
      expect(result.weatherIntensity).toBeCloseTo(0.8)
    })
  })
})

// ============================================================================
// TESTS - EmergentAudio class
// ============================================================================

describe('EmergentAudio', () => {
  let getEmergentAudio: typeof import('../../audio/EmergentAudio').getEmergentAudio

  beforeEach(async () => {
    vi.clearAllMocks()
    // Reset singleton by re-importing
    vi.resetModules()
    // Re-install AudioContext mock after resetModules
    window.AudioContext = MockAudioContext as any
    const mod = await import('../../audio/EmergentAudio')
    getEmergentAudio = mod.getEmergentAudio
  })

  describe('singleton', () => {
    it('should return same instance from getEmergentAudio', () => {
      const a = getEmergentAudio()
      const b = getEmergentAudio()
      expect(a).toBe(b)
    })
  })

  describe('initialization', () => {
    it('should initialize with AudioContext', async () => {
      const audio = getEmergentAudio()
      const success = await audio.init()
      expect(success).toBe(true)
    })

    it('should not initialize twice', async () => {
      const audio = getEmergentAudio()
      await audio.init()
      const secondInit = await audio.init()
      expect(secondInit).toBe(true)
    })
  })

  describe('volume control', () => {
    it('should set volume', async () => {
      const audio = getEmergentAudio()
      await audio.init()
      // Should not throw
      audio.setVolume(0.5)
    })

    it('should accept 0 volume (mute)', async () => {
      const audio = getEmergentAudio()
      await audio.init()
      audio.setVolume(0)
    })
  })

  describe('lifecycle', () => {
    it('should stop without error', async () => {
      const audio = getEmergentAudio()
      await audio.init()
      audio.stop()
    })

    it('should handle stop before init', () => {
      const audio = getEmergentAudio()
      audio.stop()
    })
  })
})
