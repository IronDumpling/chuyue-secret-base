import { afterEach, describe, expect, it, vi } from 'vitest'
import { expectFolderArrival, folderArrivalPending, takeFolderArrival } from './arrival'

afterEach(() => {
  // Nothing recorded by one test may reach the next.
  takeFolderArrival(null)
  takeFolderArrival('02')
  vi.useRealTimers()
})

describe('folder arrival', () => {
  it('takes an arrival only for the key it was recorded for', () => {
    expectFolderArrival('02', 120)
    expect(takeFolderArrival('03')).toBeNull()
    expect(takeFolderArrival('02')).toEqual({ viewportTop: 120 })
    expect(takeFolderArrival('02')).toBeNull()
  })

  it('takes an arrival recorded for closing (no open folder)', () => {
    expectFolderArrival(null, 40)
    expect(takeFolderArrival('02')).toBeNull()
    expect(takeFolderArrival(null)).toEqual({ viewportTop: 40 })
  })

  it('peeking does not consume', () => {
    expect(folderArrivalPending()).toBe(false)
    expectFolderArrival('02', 120)
    expect(folderArrivalPending()).toBe(true)
    expect(folderArrivalPending()).toBe(true)
    expect(takeFolderArrival('02')).toEqual({ viewportTop: 120 })
    expect(folderArrivalPending()).toBe(false)
  })

  it('an arrival older than 3s is dropped', () => {
    vi.useFakeTimers()
    expectFolderArrival('02', 120)
    vi.advanceTimersByTime(2999)
    expect(folderArrivalPending()).toBe(true)
    vi.advanceTimersByTime(2)
    expect(folderArrivalPending()).toBe(false)
    expect(takeFolderArrival('02')).toBeNull()
  })
})
