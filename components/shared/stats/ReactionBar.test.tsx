// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithMotion } from '@/test/motion'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { zh } from '@/lib/i18n/dictionaries/zh'
import { EntryStatsProvider } from './EntryStatsProvider'
import ReactionBar from './ReactionBar'
import * as client from '@/lib/stats/client'

vi.mock('@/lib/stats/client', () => ({
  statsEnabled: true,
  getVisitor: vi.fn(),
  readMine: vi.fn(),
  writeMine: vi.fn(),
  fetchStats: vi.fn(),
  postView: vi.fn(),
  postReaction: vi.fn(),
  viewedRecently: vi.fn(() => false),
  markViewed: vi.fn(),
}))
vi.mock('./EmojiPicker', () => ({ default: () => null }))

const ENTRY = 'blog/films/her-review'
const c = vi.mocked(client)
type Counts = { emoji: string; n: number }[]

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => {
  // jsdom has no matchMedia; AnchoredLayer asks it for the breakpoint.
  const noop = () => {}
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }))
  c.getVisitor.mockReturnValue('aaaaaaaa-1111-4111-8111-111111111111')
  c.readMine.mockReturnValue(['❤️'])
  c.fetchStats.mockResolvedValue({ views: 10, reactions: [{ emoji: '👍', n: 2 }, { emoji: '❤️', n: 1 }] })
  c.postView.mockResolvedValue({ ok: true, data: 11 })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function mount() {
  const view = renderWithMotion(
    <LocaleProvider locale="zh" dictionary={zh}>
      <EntryStatsProvider entry={ENTRY}>
        <ReactionBar />
      </EntryStatsProvider>
    </LocaleProvider>,
  )
  await act(async () => {})
  return view
}

const like = () => screen.getByRole('button', { name: /喜欢/ })
const flush = () => act(async () => {})

describe('ReactionBar', () => {
  it('shows the three defaults with names, counts and my reactions pressed', async () => {
    await mount()
    expect(screen.getByRole('group', { name: '表情反应' })).toBeTruthy()
    expect(like().textContent).toContain('2')
    expect(like().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: /看看/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /爱心/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('a tap counts at once, posts, and remembers it', async () => {
    c.postReaction.mockResolvedValue({ ok: true, data: [{ emoji: '👍', n: 3 }, { emoji: '❤️', n: 1 }] })
    await mount()
    fireEvent.click(like())
    expect(like().textContent).toContain('3')
    expect(like().getAttribute('aria-pressed')).toBe('true')
    expect(c.postReaction).toHaveBeenCalledWith(ENTRY, '👍', true)
    expect(c.writeMine).toHaveBeenLastCalledWith(ENTRY, expect.arrayContaining(['👍', '❤️']))
    await flush()
    expect(like().textContent).toContain('3')
  })

  it('two quick taps send on then off, one at a time, and end where they started', async () => {
    const first = deferred<{ ok: true; data: Counts }>()
    c.postReaction
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ ok: true, data: [{ emoji: '👍', n: 2 }, { emoji: '❤️', n: 1 }] })
    await mount()
    fireEvent.click(like())
    fireEvent.click(like())
    expect(c.postReaction).toHaveBeenCalledTimes(1)
    expect(like().getAttribute('aria-pressed')).toBe('false')
    expect(like().textContent).toContain('2')
    await act(async () => first.resolve({ ok: true, data: [{ emoji: '👍', n: 3 }, { emoji: '❤️', n: 1 }] }))
    expect(c.postReaction).toHaveBeenCalledTimes(2)
    expect(c.postReaction.mock.calls.map((call) => call[2])).toEqual([true, false])
    await flush()
    expect(like().getAttribute('aria-pressed')).toBe('false')
    expect(like().textContent).toContain('2')
  })

  it('taps on different emoji are sent one at a time, so counts stay exact', async () => {
    const first = deferred<{ ok: true; data: Counts }>()
    c.postReaction
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ ok: true, data: [{ emoji: '👍', n: 3 }, { emoji: '👀', n: 1 }, { emoji: '❤️', n: 1 }] })
    await mount()
    const look = () => screen.getByRole('button', { name: /看看/ })
    fireEvent.click(like())
    fireEvent.click(look())
    expect(c.postReaction).toHaveBeenCalledTimes(1)
    expect(like().textContent).toContain('3')
    expect(look().textContent).toContain('1')
    await act(async () => first.resolve({ ok: true, data: [{ emoji: '👍', n: 3 }, { emoji: '❤️', n: 1 }] }))
    await flush()
    expect(c.postReaction.mock.calls.map((call) => [call[1], call[2]])).toEqual([['👍', true], ['👀', true]])
    expect(like().textContent).toContain('3')
    expect(look().textContent).toContain('1')
    expect(look().getAttribute('aria-pressed')).toBe('true')
  })

  it('over the limit it rolls back and says so, and other buttons still work', async () => {
    c.postReaction.mockResolvedValueOnce({ ok: false, reason: 'limit' })
    await mount()
    fireEvent.click(like())
    await flush()
    expect(like().getAttribute('aria-pressed')).toBe('false')
    expect(like().textContent).toContain('2')
    expect(screen.getByText('今天的操作太多了，明天再来')).toBeTruthy()
    expect(screen.getByRole('button', { name: /看看/ }).hasAttribute('disabled')).toBe(false)
  })

  it('without a visitor the buttons are disabled and there is no add button', async () => {
    c.getVisitor.mockReturnValue(null)
    await mount()
    expect(like().hasAttribute('disabled')).toBe(true)
    expect(screen.queryByRole('button', { name: '选择其他表情' })).toBeNull()
  })

  it('shows 8 emoji and a +N for the rest', async () => {
    const extra = ['🎬', '🔥', '😂', '🥲', '🙏', '💯', '🎉', '🌙'].map((emoji, i) => ({ emoji, n: 20 - i }))
    c.fetchStats.mockResolvedValue({ views: 1, reactions: extra })
    c.readMine.mockReturnValue([])
    await mount()
    const more = screen.getByRole('button', { name: '+3' })
    expect(screen.queryByRole('button', { name: /🌙/ })).toBeNull()
    fireEvent.click(more)
    expect(screen.getByRole('button', { name: /🌙/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '+3' })).toBeNull()
  })

  it('renders nothing when the stats are unavailable', async () => {
    c.fetchStats.mockResolvedValue(null)
    const { container } = await mount()
    expect(container.innerHTML).toBe('')
  })
})
