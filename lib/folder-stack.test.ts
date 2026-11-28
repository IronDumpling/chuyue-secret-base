import { describe, it, expect } from 'vitest'
import { hasStack, stackLayout, versionFromHash, versionHash } from './folder-stack'

describe('stackLayout', () => {
  it('has no stack for a single folder', () => {
    expect(hasStack(1)).toBe(false)
    expect(hasStack(2)).toBe(true)
    expect(stackLayout(1, 0)).toEqual({ closed: [], folded: [], edges: 0, above: [], below: [] })
  })

  it('shows every earlier and later folder as a tab while there are few', () => {
    expect(stackLayout(2, 0)).toEqual({ closed: [], folded: [], edges: 0, above: [], below: [1] })
    expect(stackLayout(2, 1)).toEqual({ closed: [], folded: [], edges: 0, above: [0], below: [] })
    expect(stackLayout(5, 2)).toEqual({ closed: [], folded: [], edges: 0, above: [0, 1], below: [3, 4] })
  })

  it('keeps five earlier folders as tabs and folds from the sixth', () => {
    expect(stackLayout(6, 5)).toEqual({ closed: [], folded: [], edges: 0, above: [0, 1, 2, 3, 4], below: [] })
    expect(stackLayout(7, 6)).toEqual({ closed: [], folded: [0, 1, 2, 3, 4], edges: 5, above: [5], below: [] })
  })

  it('never folds the later folders and caps the edges at six', () => {
    const start = stackLayout(24, 0)
    expect(start.above).toEqual([])
    expect(start.below).toHaveLength(23)

    const middle = stackLayout(24, 11)
    expect(middle).toMatchObject({ edges: 6, above: [10] })
    expect(middle.folded).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(middle.below).toEqual([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23])

    const end = stackLayout(24, 23)
    expect(end).toMatchObject({ edges: 6, above: [22], below: [] })
  })

  it('lists every folder as a tab when none is open, without folding', () => {
    expect(stackLayout(3, null)).toEqual({ closed: [0, 1, 2], folded: [], edges: 0, above: [], below: [] })
    expect(stackLayout(24, null).closed).toHaveLength(24)
  })

  it('rejects a folder outside the stack', () => {
    expect(() => stackLayout(3, 3)).toThrow(RangeError)
    expect(() => stackLayout(0, 0)).toThrow(RangeError)
  })
})

describe('version hash', () => {
  it('round-trips #v1… to 0-based indexes', () => {
    expect(versionHash(0)).toBe('#v1')
    expect(versionFromHash('#v1', 4)).toBe(0)
    expect(versionFromHash('#v4', 4)).toBe(3)
  })

  it('ignores hashes that do not name an existing version', () => {
    expect(versionFromHash('', 4)).toBeNull()
    expect(versionFromHash('#v0', 4)).toBeNull()
    expect(versionFromHash('#v5', 4)).toBeNull()
    expect(versionFromHash('#key-features', 4)).toBeNull()
  })
})
