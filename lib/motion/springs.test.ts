import { describe, expect, it } from 'vitest'
import { SPRINGS, settleTarget, staggerDelayS } from './springs'

describe('settleTarget', () => {
  it('flips after more than 28px toward the other state', () => {
    expect(settleTarget({ from: 0, offset: 29, velocity: 0 })).toBe(1)
    expect(settleTarget({ from: 1, offset: -29, velocity: 0 })).toBe(0)
  })
  it('springs back from 28px or less', () => {
    expect(settleTarget({ from: 0, offset: 28, velocity: 0 })).toBe(0)
    expect(settleTarget({ from: 1, offset: -10, velocity: 0 })).toBe(1)
  })
  it('never flips when dragged further into the state it is already in', () => {
    expect(settleTarget({ from: 1, offset: 80, velocity: 0 })).toBe(1)
    expect(settleTarget({ from: 0, offset: -80, velocity: 0 })).toBe(0)
  })
  it('lets a flick decide over distance', () => {
    expect(settleTarget({ from: 0, offset: 5, velocity: 301 })).toBe(1)
    expect(settleTarget({ from: 1, offset: -60, velocity: 301 })).toBe(1)
    expect(settleTarget({ from: 1, offset: 0, velocity: -301 })).toBe(0)
  })
})

describe('SPRINGS', () => {
  it('has the agreed springs', () => {
    expect(SPRINGS.snappy).toEqual({ type: 'spring', stiffness: 520, damping: 38.8, mass: 1 })
    expect(SPRINGS.smooth.damping).toBe(31.2)
    expect(SPRINGS.gentle.damping).toBe(21.9)
  })
})

describe('staggerDelayS', () => {
  it('staggers 40ms per item, capped at the 8th', () => {
    expect(staggerDelayS(3)).toBeCloseTo(0.12)
    expect(staggerDelayS(20)).toBeCloseTo(0.32)
  })
})
