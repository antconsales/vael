/**
 * VAEL - Engine Utils Tests
 */

import { describe, it, expect } from 'vitest'
import {
  generateId,
  clamp,
  randomBetween,
  randomInt,
  randomChance,
  distance
} from '../utils'

describe('generateId', () => {
  it('should generate unique IDs', () => {
    const id1 = generateId()
    const id2 = generateId()
    expect(id1).not.toBe(id2)
  })

  it('should generate string IDs', () => {
    const id = generateId()
    expect(typeof id).toBe('string')
    expect(id.length).toBeGreaterThan(0)
  })
})

describe('clamp', () => {
  it('should clamp values below minimum', () => {
    expect(clamp(-5, 0, 10)).toBe(0)
  })

  it('should clamp values above maximum', () => {
    expect(clamp(15, 0, 10)).toBe(10)
  })

  it('should not change values within range', () => {
    expect(clamp(5, 0, 10)).toBe(5)
  })

  it('should handle edge cases', () => {
    expect(clamp(0, 0, 10)).toBe(0)
    expect(clamp(10, 0, 10)).toBe(10)
  })
})

describe('randomBetween', () => {
  it('should return values within range', () => {
    for (let i = 0; i < 100; i++) {
      const val = randomBetween(0, 1)
      expect(val).toBeGreaterThanOrEqual(0)
      expect(val).toBeLessThanOrEqual(1)
    }
  })

  it('should work with negative ranges', () => {
    for (let i = 0; i < 100; i++) {
      const val = randomBetween(-10, -5)
      expect(val).toBeGreaterThanOrEqual(-10)
      expect(val).toBeLessThanOrEqual(-5)
    }
  })
})

describe('randomInt', () => {
  it('should return integers within range', () => {
    for (let i = 0; i < 100; i++) {
      const val = randomInt(0, 10)
      expect(Number.isInteger(val)).toBe(true)
      expect(val).toBeGreaterThanOrEqual(0)
      expect(val).toBeLessThanOrEqual(10)
    }
  })
})

describe('randomChance', () => {
  it('should return boolean', () => {
    const result = randomChance(0.5)
    expect(typeof result).toBe('boolean')
  })

  it('should always return true for probability 1', () => {
    for (let i = 0; i < 10; i++) {
      expect(randomChance(1)).toBe(true)
    }
  })

  it('should always return false for probability 0', () => {
    for (let i = 0; i < 10; i++) {
      expect(randomChance(0)).toBe(false)
    }
  })
})

describe('distance', () => {
  it('should calculate distance between two points', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
  })

  it('should return 0 for same point', () => {
    expect(distance({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(0)
  })

  it('should work with negative coordinates', () => {
    expect(distance({ x: -3, y: -4 }, { x: 0, y: 0 })).toBe(5)
  })
})

