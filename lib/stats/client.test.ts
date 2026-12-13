// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const ENTRY = 'blog/films/her-review'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

async function load(api = 'https://s.test') {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_STATS_API', api)
  return import('./client')
}

const fetchMock = vi.fn()
beforeEach(() => {
  localStorage.clear()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

describe('client', () => {
  it('keeps one visitor id per browser', async () => {
    const c = await load()
    const v = c.getVisitor()
    expect(v).toMatch(UUID)
    expect(c.getVisitor()).toBe(v)
  })

  it('without storage there is no visitor and nothing is sent', async () => {
    const c = await load()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(c.getVisitor()).toBeNull()
    expect(await c.postView(ENTRY)).toEqual({ ok: false, reason: 'error' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('remembers my reactions per entry', async () => {
    const c = await load()
    expect(c.readMine(ENTRY)).toEqual([])
    c.writeMine(ENTRY, ['👍', '🎬'])
    expect(c.readMine(ENTRY)).toEqual(['👍', '🎬'])
    expect(c.readMine('blog/films/other')).toEqual([])
  })

  it('remembers a counted view for 30 minutes', async () => {
    const c = await load()
    const t = Date.UTC(2026, 11, 13, 12)
    expect(c.viewedRecently('blog/films/a', t)).toBe(false)
    c.markViewed('blog/films/a', t)
    expect(c.viewedRecently('blog/films/a', t + 29 * 60_000)).toBe(true)
    expect(c.viewedRecently('blog/films/a', t + 30 * 60_000)).toBe(false)
    expect(c.viewedRecently('blog/films/b', t)).toBe(false)
    // A date left by the old once-a-day rule reads as not recent.
    localStorage.setItem('stats:viewed:blog/films/a', '2026-12-13')
    expect(c.viewedRecently('blog/films/a', t)).toBe(false)
  })

  it('posts a view with the visitor and returns the count', async () => {
    const c = await load()
    fetchMock.mockResolvedValue(ok({ views: 7 }))
    expect(await c.postView(ENTRY)).toEqual({ ok: true, data: 7 })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://s.test/views')
    expect(JSON.parse(init.body)).toEqual({ entry: ENTRY, visitor: c.getVisitor() })
  })

  it('posts a reaction and returns the counts', async () => {
    const c = await load()
    fetchMock.mockResolvedValue(ok({ reactions: [{ emoji: '👍', n: 1 }] }))
    expect(await c.postReaction(ENTRY, '👍', true)).toEqual({ ok: true, data: [{ emoji: '👍', n: 1 }] })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ entry: ENTRY, emoji: '👍', on: true })
  })

  it('maps 429 to limit and network errors to error', async () => {
    const c = await load()
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 429 }))
    expect(await c.postReaction(ENTRY, '👍', true)).toEqual({ ok: false, reason: 'limit' })
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    expect(await c.postView(ENTRY)).toEqual({ ok: false, reason: 'error' })
  })

  it('fetchTotals and fetchStats return null on failure', async () => {
    const c = await load()
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }))
    expect(await c.fetchTotals()).toBeNull()
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    expect(await c.fetchStats(ENTRY)).toBeNull()
  })

  it('fetches stats for one entry', async () => {
    const c = await load()
    fetchMock.mockResolvedValue(ok({ views: 3, reactions: [] }))
    expect(await c.fetchStats(ENTRY)).toEqual({ views: 3, reactions: [] })
    expect(fetchMock.mock.calls[0][0]).toBe(`https://s.test/stats?entry=${encodeURIComponent(ENTRY)}`)
  })

  it('without an API it is disabled and never calls fetch', async () => {
    const c = await load('')
    expect(c.statsEnabled).toBe(false)
    expect(await c.fetchTotals()).toBeNull()
    expect(await c.postView(ENTRY)).toEqual({ ok: false, reason: 'error' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
