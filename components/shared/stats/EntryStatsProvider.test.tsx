// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EntryStatsProvider, useEntryStats } from './EntryStatsProvider'
import * as client from '@/lib/stats/client'

vi.mock('@/lib/stats/client', () => ({
  statsEnabled: true,
  getVisitor: vi.fn(),
  readMine: vi.fn(() => []),
  writeMine: vi.fn(),
  fetchStats: vi.fn(),
  postView: vi.fn(),
  postReaction: vi.fn(),
  viewedRecently: vi.fn(() => false),
  markViewed: vi.fn(),
}))

const ENTRY = 'blog/films/her-review'
const c = vi.mocked(client)

let seen: ReturnType<typeof useEntryStats> | undefined
function Probe() {
  seen = useEntryStats()
  return null
}

const flush = () => act(async () => {})

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  seen = undefined
  setHidden(false)
  c.getVisitor.mockReturnValue('aaaaaaaa-1111-4111-8111-111111111111')
  c.fetchStats.mockResolvedValue({ views: 4, reactions: [{ emoji: '👍', n: 2 }] })
  c.postView.mockResolvedValue({ ok: true, data: 5 })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

async function mount() {
  render(
    <EntryStatsProvider entry={ENTRY}>
      <Probe />
    </EntryStatsProvider>,
  )
  await flush()
}

describe('EntryStatsProvider', () => {
  it('gives nothing when the stats cannot be loaded', async () => {
    c.fetchStats.mockResolvedValue(null)
    await mount()
    expect(seen).toBeNull()
  })

  it('exposes the loaded views and counts', async () => {
    await mount()
    expect(seen).toMatchObject({ views: 4, counts: [{ emoji: '👍', n: 2 }], mine: [], canReact: true })
  })

  it('sends one view after 3 seconds of visible time', async () => {
    await mount()
    await act(async () => void vi.advanceTimersByTime(2999))
    expect(c.postView).not.toHaveBeenCalled()
    await act(async () => void vi.advanceTimersByTime(1))
    expect(c.postView).toHaveBeenCalledTimes(1)
    expect(c.postView).toHaveBeenCalledWith(ENTRY)
    expect(seen?.views).toBe(5)
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(c.postView).toHaveBeenCalledTimes(1)
  })

  it('does not send a view counted in the last 30 minutes', async () => {
    c.viewedRecently.mockReturnValueOnce(true)
    await mount()
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(c.postView).not.toHaveBeenCalled()
  })

  it('marks the view once it is counted', async () => {
    await mount()
    await act(async () => void vi.advanceTimersByTime(3000))
    expect(c.markViewed).toHaveBeenCalledWith(ENTRY)
  })

  it('pauses the view timer while the page is hidden', async () => {
    await mount()
    await act(async () => void vi.advanceTimersByTime(2000))
    act(() => setHidden(true))
    await act(async () => void vi.advanceTimersByTime(5000))
    expect(c.postView).not.toHaveBeenCalled()
    act(() => setHidden(false))
    await act(async () => void vi.advanceTimersByTime(999))
    expect(c.postView).not.toHaveBeenCalled()
    await act(async () => void vi.advanceTimersByTime(1))
    expect(c.postView).toHaveBeenCalledTimes(1)
  })

  it('without a visitor it can only show numbers', async () => {
    c.getVisitor.mockReturnValue(null)
    await mount()
    expect(seen?.canReact).toBe(false)
    await act(async () => void vi.advanceTimersByTime(10_000))
    expect(c.postView).not.toHaveBeenCalled()
  })
})
