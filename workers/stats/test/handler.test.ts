import { beforeEach, describe, expect, it } from 'vitest'
import { d1Store } from '../src/d1-store'
import { handle, ipHash } from '../src/handler'
import type { D1Like, StatsStore } from '../src/store'
import { sqliteD1 } from './sqlite-d1'

const ORIGIN = 'https://irondumpling.github.io'
const ENTRY = 'blog/films/her-review'
const V1 = 'aaaaaaaa-1111-4111-8111-111111111111'
const NOW = Date.UTC(2026, 11, 12, 12)

let db: D1Like
let store: StatsStore
beforeEach(() => {
  db = sqliteD1()
  store = d1Store(db)
})

const opts = { allowedOrigins: [ORIGIN], now: NOW, ip: '1.2.3.4', salt: 'test-salt' }

function req(method: string, path: string, body?: unknown, origin: string | null = ORIGIN): Request {
  const headers: Record<string, string> = {}
  if (origin) headers.Origin = origin
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  return new Request(`https://stats.test${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const call = (r: Request) => handle(r, store, opts)
const visitor = (i: number) => `aaaaaaaa-1111-4111-8111-${String(i).padStart(12, '0')}`

describe('handle', () => {
  it('GET /totals is cacheable for 60 seconds', async () => {
    const res = await call(req('GET', '/totals'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    expect(res.headers.get('Vary')).toBe('Origin')
    expect(await res.json()).toEqual({})
  })

  it('answers CORS preflight only for the allowed origin', async () => {
    const ok = await call(req('OPTIONS', '/reactions'))
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    expect(ok.headers.get('Access-Control-Allow-Methods')).toContain('POST')
    const other = await call(req('OPTIONS', '/reactions', undefined, 'https://evil.example'))
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('refuses requests from another origin', async () => {
    const res = await call(req('POST', '/views', { entry: ENTRY, visitor: V1 }, 'https://evil.example'))
    expect(res.status).toBe(403)
    expect((await store.stats(ENTRY)).views).toBe(0)
  })

  it('POST /views counts and returns the new total', async () => {
    const res = await call(req('POST', '/views', { entry: ENTRY, visitor: V1 }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ views: 1 })
  })

  it('GET /stats returns one entry', async () => {
    await call(req('POST', '/views', { entry: ENTRY, visitor: V1 }))
    const res = await call(req('GET', `/stats?entry=${encodeURIComponent(ENTRY)}`))
    expect(await res.json()).toEqual({ views: 1, reactions: [] })
    expect((await call(req('GET', '/stats?entry=nope'))).status).toBe(400)
  })

  it('POST /reactions on then off', async () => {
    const on = await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: V1, on: true }))
    expect(await on.json()).toEqual({ reactions: [{ emoji: '👍', n: 1 }] })
    const off = await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: V1, on: false }))
    expect(await off.json()).toEqual({ reactions: [] })
  })

  it('one visitor turning an emoji off does not touch another visitor\'s', async () => {
    const other = visitor(2)
    await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: V1, on: true }))
    await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: other, on: true }))
    const off = await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: other, on: false }))
    expect(await off.json()).toEqual({ reactions: [{ emoji: '👍', n: 1 }] })
    const again = await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: other, on: false }))
    expect(await again.json()).toEqual({ reactions: [{ emoji: '👍', n: 1 }] })
  })

  it('rejects bad input with 400', async () => {
    const bad = [
      { entry: 'nope', emoji: '👍', visitor: V1, on: true },
      { entry: ENTRY, emoji: '❤', visitor: V1, on: true },
      { entry: ENTRY, emoji: 'hello', visitor: V1, on: true },
      { entry: ENTRY, emoji: '👍', visitor: 'me', on: true },
      { entry: ENTRY, emoji: '👍', visitor: V1, on: 'yes' },
    ]
    for (const body of bad) expect((await call(req('POST', '/reactions', body))).status).toBe(400)
    expect((await call(req('POST', '/reactions', '{not json'))).status).toBe(400)
    expect((await call(req('POST', '/views', { entry: ENTRY }))).status).toBe(400)
    expect(await store.totals()).toEqual({})
  })

  it('returns 429 once the ip budget is spent and does not write', async () => {
    const react = (i: number) => req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: visitor(i), on: true })
    for (let i = 0; i < 20; i++) expect((await call(react(i))).status).toBe(200)
    const res = await call(react(20))
    expect(res.status).toBe(429)
    expect((await store.stats(ENTRY)).reactions).toEqual([{ emoji: '👍', n: 20 }])
    // Views have their own budget.
    expect((await call(req('POST', '/views', { entry: ENTRY, visitor: V1 }))).status).toBe(200)
  })

  it('counts the same visitor again 30 minutes later', async () => {
    const view = () => req('POST', '/views', { entry: ENTRY, visitor: V1 })
    await call(view())
    expect(await (await call(view())).json()).toEqual({ views: 1 })
    const later = await handle(view(), store, { ...opts, now: NOW + 30 * 60_000 })
    expect(await later.json()).toEqual({ views: 2 })
  })

  it('stores visitors only as a per-entry hash, and reactions only by day', async () => {
    const other = 'blog/films/other'
    await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: V1, on: true }))
    await call(req('POST', '/reactions', { entry: other, emoji: '👍', visitor: V1, on: true }))
    await call(req('POST', '/views', { entry: ENTRY, visitor: V1 }))
    const reactions = (await db.prepare('SELECT entry, visitor, at FROM reactions').all<{ entry: string; visitor: string; at: number }>()).results
    const views = (await db.prepare('SELECT visitor FROM last_views').all<{ visitor: string }>()).results
    for (const r of [...reactions, ...views]) expect(r.visitor).not.toContain(V1)
    expect(reactions[0].visitor).not.toBe(reactions[1].visitor)
    expect(reactions.map((r) => r.at)).toEqual([Date.UTC(2026, 11, 12), Date.UTC(2026, 11, 12)])
    const off = await call(req('POST', '/reactions', { entry: ENTRY, emoji: '👍', visitor: V1, on: false }))
    expect(await off.json()).toEqual({ reactions: [] })
  })

  it('a store failure answers 503 with CORS headers', async () => {
    const broken = { ...store, totals: () => Promise.reject(new Error('D1 quota')) }
    const res = await handle(req('GET', '/totals'), broken, opts)
    expect(res.status).toBe(503)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  })

  it('a failed prune does not fail a write that succeeded', async () => {
    const flaky = { ...store, prune: () => Promise.reject(new Error('busy')) }
    const res = await handle(req('POST', '/views', { entry: ENTRY, visitor: V1 }), flaky, opts)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ views: 1 })
  })

  it('unknown path 404, wrong method 405', async () => {
    expect((await call(req('GET', '/nope'))).status).toBe(404)
    expect((await call(req('POST', '/totals', {}))).status).toBe(405)
    expect((await call(req('GET', '/views'))).status).toBe(405)
  })

  it('ipHash depends on the day', async () => {
    expect(await ipHash('1.2.3.4', 's', '2026-12-12')).not.toBe(await ipHash('1.2.3.4', 's', '2026-12-13'))
    expect(await ipHash('1.2.3.4', 's', '2026-12-12')).toMatch(/^[0-9a-f]{64}$/)
  })
})
